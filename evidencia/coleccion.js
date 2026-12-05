// Intercambio con ResearchRabbit (y gestores como Zotero): lectura y escritura
// de colecciones en RIS, BibTeX y CSV.

const limpiar = (s) => String(s || '').replace(/[{}]/g, '').replace(/\\(["'`^~]|[a-z]+\s?)/gi, '').replace(/\s+/g, ' ').trim();
const doiDe = (s) => { const m = /(10\.\d{4,9}\/[^\s"<>]+)/.exec(s || ''); return m ? m[1].replace(/[.,;)]+$/, '') : ''; };

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------
export function leerColeccion(texto, nombre = '') {
  const t = texto.replace(/^﻿/, '');
  if (/^\s*TY\s{1,2}-/m.test(t)) return leerRIS(t);
  if (/@\w+\s*\{/.test(t)) return leerBibTeX(t);
  if (/\.csv$/i.test(nombre) || /^[^\n]*(title|titulo)[^\n]*[,;\t]/i.test(t)) return leerCSV(t);
  throw new Error('Formato no reconocido. Exportá la colección de ResearchRabbit como RIS, BibTeX o CSV.');
}

function leerRIS(t) {
  const items = [];
  let x = null;
  for (const linea of t.split(/\r?\n/)) {
    const m = /^([A-Z][A-Z0-9])\s{1,2}-\s?(.*)$/.exec(linea);
    if (!m) { if (x && x._ult && linea.trim()) x[x._ult] += ' ' + linea.trim(); continue; }
    const [, tag, val] = m;
    if (tag === 'TY') { x = { autores: [], keywords: [], tipo: val.trim() }; continue; }
    if (!x) continue;
    if (tag === 'ER') { items.push(normalizar(x)); x = null; continue; }
    const v = val.trim();
    const set = (k) => { if (!x[k]) x[k] = v; x._ult = k; };
    if (tag === 'TI' || tag === 'T1') set('titulo');
    else if (tag === 'AU' || tag === 'A1') x.autores.push(v);
    else if (tag === 'PY' || tag === 'Y1' || tag === 'DA') { if (!x.anio) x.anio = (/\d{4}/.exec(v) || [''])[0]; }
    else if (['JO', 'JF', 'T2', 'J2'].includes(tag)) set('revista');
    else if (tag === 'DO') x.doi = doiDe(v) || v;
    else if (tag === 'AB' || tag === 'N2') set('resumen');
    else if (tag === 'KW') x.keywords.push(v);
    else if (tag === 'UR' && !x.doi) x.doi = doiDe(v);
    else if (tag === 'AN' && /^\d{1,9}$/.test(v)) x.pmid = v;
    else if ((tag === 'N1' || tag === 'M1') && /pmid:?\s*\d+/i.test(v)) x.pmid = /(\d{1,9})/.exec(v.replace(/^.*pmid/i, ''))[1];
  }
  if (x) items.push(normalizar(x));
  return items;
}

function leerBibTeX(t) {
  const items = [];
  const rx = /@(\w+)\s*\{\s*([^,]*),/g;
  let m;
  const pos = [];
  while ((m = rx.exec(t))) pos.push({ tipo: m[1], ini: m.index, cuerpo: m.index + m[0].length });
  pos.forEach((p, i) => {
    if (/^(comment|preamble|string)$/i.test(p.tipo)) return;
    const cuerpo = t.slice(p.cuerpo, i + 1 < pos.length ? pos[i + 1].ini : t.length);
    const campos = {};
    const rc = /(\w+)\s*=\s*/g;
    let c;
    while ((c = rc.exec(cuerpo))) {
      let j = rc.lastIndex, val = '';
      if (cuerpo[j] === '{') {
        let d = 0, k = j;
        for (; k < cuerpo.length; k++) { if (cuerpo[k] === '{') d++; else if (cuerpo[k] === '}') { d--; if (d === 0) break; } }
        val = cuerpo.slice(j + 1, k); rc.lastIndex = k + 1;
      } else if (cuerpo[j] === '"') {
        const k = cuerpo.indexOf('"', j + 1); val = cuerpo.slice(j + 1, k); rc.lastIndex = k + 1;
      } else { const k = cuerpo.slice(j).search(/[,}\n]/); val = cuerpo.slice(j, j + (k < 0 ? undefined : k)); rc.lastIndex = j + Math.max(k, 0); }
      campos[c[1].toLowerCase()] = val;
    }
    items.push(normalizar({
      tipo: p.tipo,
      titulo: campos.title,
      autores: (campos.author || '').split(/\s+and\s+/i).filter(Boolean),
      anio: (/\d{4}/.exec(campos.year || campos.date || '') || [''])[0],
      revista: campos.journal || campos.journaltitle || campos.booktitle,
      doi: doiDe(campos.doi || campos.url || ''),
      pmid: (/\d{1,9}/.exec(campos.pmid || '') || [''])[0],
      resumen: campos.abstract,
      keywords: (campos.keywords || '').split(/[;,]/).filter(Boolean),
    }));
  });
  return items;
}

function leerCSV(t) {
  const sep = (t.split('\n')[0].match(/;/g) || []).length > (t.split('\n')[0].match(/,/g) || []).length ? ';' : t.split('\n')[0].includes('\t') ? '\t' : ',';
  const filas = [];
  let fila = [], celda = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"' && t[i + 1] === '"') { celda += '"'; i++; } else if (ch === '"') q = false; else celda += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { fila.push(celda); celda = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; fila.push(celda); filas.push(fila); fila = []; celda = ''; }
    else celda += ch;
  }
  if (celda || fila.length) { fila.push(celda); filas.push(fila); }
  const cab = (filas.shift() || []).map((h) => h.toLowerCase().trim());
  const col = (...nombres) => cab.findIndex((h) => nombres.some((n) => h === n || h.includes(n)));
  const iT = col('title', 'titulo'), iA = col('author', 'autor'), iY = col('year', 'año', 'anio', 'publication date', 'date'),
    iJ = col('journal', 'source', 'revista', 'venue'), iD = col('doi'), iP = col('pmid', 'pubmed'), iB = col('abstract', 'resumen');
  if (iT < 0) throw new Error('El CSV no tiene una columna de título.');
  return filas.filter((f) => f[iT]?.trim()).map((f) => normalizar({
    titulo: f[iT], autores: iA >= 0 ? f[iA].split(/;\s*|\s+and\s+/) : [], anio: iY >= 0 ? (/\d{4}/.exec(f[iY]) || [''])[0] : '',
    revista: iJ >= 0 ? f[iJ] : '', doi: iD >= 0 ? doiDe(f[iD]) || f[iD].trim() : '', pmid: iP >= 0 ? (/\d{1,9}/.exec(f[iP]) || [''])[0] : '',
    resumen: iB >= 0 ? f[iB] : '', keywords: [],
  }));
}

function normalizar(x) {
  const aut = (x.autores || []).map(limpiar).filter(Boolean);
  return {
    titulo: limpiar(x.titulo).replace(/\.$/, ''),
    autores: aut.slice(0, 3).join('; ') + (aut.length > 3 ? '; et al.' : ''),
    autoresLista: aut,
    anio: x.anio || '',
    revista: limpiar(x.revista),
    doi: (x.doi || '').trim(),
    pmid: x.pmid || '',
    resumen: limpiar(x.resumen),
    keywords: x.keywords || [],
    pubTypes: [],
  };
}

// ---------------------------------------------------------------------------
// Escritura (para importar en ResearchRabbit, Zotero, Mendeley, EndNote)
// ---------------------------------------------------------------------------
// Cada artículo puede llevar x.nivel ({cebm, jbjs}) y x.disenoNombre: se
// agregan como palabras clave y nota, para que la clasificación viaje con él.
const etiquetas = (x) => [
  x.disenoNombre && `Diseño: ${x.disenoNombre}`,
  x.nivel?.jbjs && x.nivel.jbjs !== '—' && `Nivel JBJS ${x.nivel.jbjs}`,
  x.nivel?.cebm && !['—', '-'].includes(x.nivel.cebm) && `Nivel CEBM ${x.nivel.cebm}`,
  x.validez && `Validez (lectura crítica): ${x.validez}`,
].filter(Boolean);

// "Smith, John; Doe, Ana" (separados por ;) o "Pérez A, Gómez B." (por ,)
function listaAutores(x) {
  if (x.autoresLista?.length) return x.autoresLista;
  const t = String(x.autores || '').replace(/\.$/, '');
  return t.split(t.includes(';') ? /;\s*/ : /,\s*/).map((a) => a.trim()).filter((a) => a && !/et al/i.test(a));
}

export function aRIS(items) {
  return items.map((x) => {
    const L = ['TY  - JOUR'];
    if (x.titulo) L.push('TI  - ' + x.titulo);
    const aut = listaAutores(x);
    aut.forEach((a) => L.push('AU  - ' + a.trim()));
    if (x.anio) L.push('PY  - ' + x.anio);
    if (x.revista) L.push('JO  - ' + x.revista);
    if (x.doi) { L.push('DO  - ' + x.doi); L.push('UR  - https://doi.org/' + x.doi); }
    if (x.pmid) L.push('AN  - ' + x.pmid);
    if (x.resumen) L.push('AB  - ' + x.resumen.replace(/\s+/g, ' '));
    etiquetas(x).forEach((k) => L.push('KW  - ' + k));
    if (x.nota) L.push('N1  - ' + x.nota.replace(/\s+/g, ' '));
    L.push('ER  - ');
    return L.join('\r\n');
  }).join('\r\n\r\n') + '\r\n';
}

export function aBibTeX(items) {
  const usados = new Set();
  const b = (s) => String(s || '').replace(/[{}\\]/g, '');
  return items.map((x, i) => {
    let clave = ((x.autoresLista?.[0] || x.autores || 'art').split(/[\s,;]/)[0].normalize('NFD').replace(/[^\w]/g, '') || 'art') + (x.anio || '') ;
    while (usados.has(clave)) clave += String.fromCharCode(97 + (i % 26));
    usados.add(clave);
    const aut = listaAutores(x);
    const campos = [
      ['title', x.titulo], ['author', aut.join(' and ')], ['year', x.anio], ['journal', x.revista],
      ['doi', x.doi], ['pmid', x.pmid], ['abstract', x.resumen], ['keywords', etiquetas(x).join('; ')], ['note', x.nota],
    ].filter(([, v]) => v);
    return `@article{${clave},\n` + campos.map(([k, v]) => `  ${k} = {${b(v)}}`).join(',\n') + '\n}';
  }).join('\n\n') + '\n';
}

export function descargar(nombre, contenido, tipo = 'text/plain') {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo + ';charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

import {
  DISENOS, PREGUNTAS, CEBM_TEXTO, JBJS_TEXTO, GUIAS, MAPA, GRADE_FACTORES, GRADE_NIVELES, GRADE_TEXTO,
  detectarDiseno, detectarPregunta, niveles, listaPara, evaluarLista, extraerDatos, alertas, norm,
} from './guias.js?v=20270103e';
import { informeMarkdown, dossierMarkdown, comparacionMarkdown, resumenFila, cuestionarioTexto, letraCorrecta, scriptAsistente, datosFormularios } from './exportar.js?v=20270103e';
import * as Biblio from './almacen.js?v=20270103e';
import * as Acceso from './acceso.js?v=20270103e';
import { generarPresentacion } from './presentacion.js?v=20270103e';
import { leerColeccion, aRIS, aBibTeX, descargar } from './coleccion.js?v=20270103e';
import { calcular, resumenParaIA, resultadosMarkdown, ESTADO, pct, num, fmtP } from './resultados.js?v=20270103e';
import { enlazarEn, enlazarMarkdown } from './enlaces.js?v=20270103e';
import { figurasDePDF, aDataURL, figuraDe, esImagenClinica } from './figuras.js?v=20270103e';
import { PLANTILLAS, BLOQUES, plantillaDe, respuestasAuto, sintesis } from './lectura.js?v=20270103e';
import {
  enriquecer, identificar, enlaceDirecto, descargarPDF, buscarArticulo, articuloPMC, pmidDesdeDOI, similaresPubMed, similaresPorConsulta, buscarPubMed,
  analizarConClaude, generarCuestionario, evaluarResultados, preguntasAutor, compararEstudios, NIVELES_CUESTIONARIO, mensajeError,
} from './servicios.js?v=20270103e';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = { key: 'evidencia.apikey', modelo: 'evidencia.modelo', hist: 'evidencia.historial', acceso: 'evidencia.acceso' };

let E = null; // estado del análisis actual
let abortIA = null;
let keySesion = '';

// Acceso con clave: nada de la app funciona hasta ingresar la clave.
await Acceso.desbloquear();
// Ya con la clave: mostrar el acceso a la app en la página principal de este dispositivo.
try { if (localStorage.getItem(LS.acceso) === null) localStorage.setItem(LS.acceso, '1'); } catch { /* sin almacenamiento */ }
// Clave de API recordada: se guarda cifrada con la llave de la clave de acceso.
const LS_KEY_C = 'evidencia.apikey.c';
try {
  const plana = localStorage.getItem(LS.key);
  if (plana) { keySesion = plana; localStorage.setItem(LS_KEY_C, JSON.stringify(await Acceso.cifrar(plana))); localStorage.removeItem(LS.key); }
  else if (localStorage.getItem(LS_KEY_C)) keySesion = await Acceso.descifrar(JSON.parse(localStorage.getItem(LS_KEY_C)));
} catch { /* cifrada con otra clave: se conserva por si se recupera con la clave anterior */ }
const LS_KEY_S = 'evidencia.apikey.s'; // copia cifrada para esta pestaña (la usa el diccionario)
const copiarClaveSesion = (k) => { if (!k) { sessionStorage.removeItem(LS_KEY_S); return; } Acceso.cifrar(k).then((c) => sessionStorage.setItem(LS_KEY_S, JSON.stringify(c))).catch(() => {}); };
copiarClaveSesion(keySesion);
document.getElementById('btn-salir')?.addEventListener('click', () => Acceso.salir());

// ---------------------------------------------------------------------------
// Entrada
// ---------------------------------------------------------------------------
$$('.tabs button').forEach((b) => b.addEventListener('click', () => {
  $$('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
  $$('.tab').forEach((t) => t.classList.toggle('hidden', t.id !== b.dataset.tab));
}));

$('#form-id').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const v = $('#in-id').value.trim();
  if (!v) return;
  await desdeIdentificador(v);
});

// ---------------------------------------------------------------------------
// ResearchRabbit: importar una colección exportada (RIS / BibTeX / CSV)
// ---------------------------------------------------------------------------
let COL = null;

$('#in-col').addEventListener('change', async (ev) => {
  const f = ev.target.files[0];
  ev.target.value = '';
  if (!f) return;
  aviso('');
  try {
    const items = leerColeccion(await f.text(), f.name);
    if (!items.length) return aviso('El archivo no contiene artículos.', 'warn');
    cargando(`Completando datos de ${items.length} artículos…`);
    await enriquecer(items, (n, t) => cargando(`Completando datos en Europe PMC… ${n} de ${t}`));
    items.forEach((x, i) => { clasificar(x, i); x.col = true; });
    COL = { nombre: f.name.replace(/\.(ris|bib|csv|txt)$/i, ''), items, filtro: 'todos', orden: 'nivel' };
    renderColeccion();
    $('#coleccion').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {
    aviso(e.message || String(e));
  } finally { cargando(''); }
});

function clasificar(x, i) {
  x.rank = i;
  const det = detectarDiseno({ pubTypes: x.pubTypes || [], mesh: x.mesh || [], titulo: x.titulo, texto: x.resumen || '' });
  x.disenoId = det.id;
  x.disenoNombre = DISENOS[det.id].nombre;
  x.nivel = niveles(det.id, detectarPregunta(det.id, x.resumen || '', x.titulo));
}

function ordenar(items, orden) {
  if (orden === 'nivel') return [...items].sort((a, b) => (ORDEN_NIVEL[a.disenoId] ?? 99) - (ORDEN_NIVEL[b.disenoId] ?? 99) || a.rank - b.rank);
  if (orden === 'anio') return [...items].sort((a, b) => (+b.anio || 0) - (+a.anio || 0));
  return items;
}

function itemHTML(x) {
  const clave = x.pmid || x.doi || x.titulo;
  return `<li>
    <div class="nv-mini j${esc(String(x.nivel.jbjs).replace(/[^IV].*/, ''))}" data-nivel="${esc(tituloNivel(String(x.nivel.jbjs).replace(/[^IV].*/, ''), String(x.nivel.cebm || '').match(/[1-5]/)?.[0]) + ' Estimado por el tipo de publicación.')}" tabindex="0">${esc(String(x.nivel.jbjs).split('-')[0])}</div>
    <div class="grow">
      <div class="name">${esc(x.titulo)}</div>
      <div class="sub">${esc(x.autores)} · <em>${esc(x.revista)}</em> ${esc(x.anio)}</div>
      <div class="sub"><span class="pill gris">${esc(DISENOS[x.disenoId].nombre)}</span> CEBM ${esc(x.nivel.cebm)}</div>
    </div>
    <div class="acciones">
      ${x.pmid ? `<a class="btn sm" href="https://pubmed.ncbi.nlm.nih.gov/${esc(x.pmid)}/" target="_blank" rel="noopener">PubMed</a>` : x.doi ? `<a class="btn sm" href="https://doi.org/${esc(x.doi)}" target="_blank" rel="noopener">DOI</a>` : ''}
      <button class="btn sm pri" ${x.col ? `data-col="${x.rank}"` : `data-an="${esc(clave)}"`}>Analizar</button>
    </div></li>`;
}

async function analizarItem(x) {
  window.scrollTo({ top: 0, behavior: 'smooth' });
  aviso('');
  cargando('Buscando el artículo…');
  try {
    const art = await buscarArticulo(x.pmid || x.doi || x.titulo);
    let pmc = { texto: '', figuras: [] };
    if (art.pmcid && art.accesoAbierto) { cargando('Descargando texto completo (acceso abierto)…'); pmc = await articuloPMC(art.pmcid).catch(() => pmc); }
    art.texto = pmc.texto;
    iniciar(art, pmc.texto ? 'texto completo (Europe PMC, acceso abierto)' : 'título y resumen', null, pmc.figuras);
  } catch {
    // No está indexado: usar los datos del archivo exportado
    const { col, rank, nivel, disenoId, disenoNombre, ...datos } = x;
    iniciar({ ...datos, texto: '', mesh: datos.mesh || [], pubTypes: datos.pubTypes || [] }, datos.resumen ? 'título y resumen (del archivo importado)' : 'solo el título (del archivo importado)', null);
    aviso('El artículo no se encontró en Europe PMC: se analizó con los datos del archivo. Para un análisis completo subí su PDF.', 'warn');
  } finally { cargando(''); }
}

function renderColeccion() {
  const el = $('#coleccion');
  if (!COL) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const cuenta = {};
  COL.items.forEach((x) => { const k = String(x.nivel.jbjs).replace(/[^IV].*/, '') || '—'; cuenta[k] = (cuenta[k] || 0) + 1; });
  const orden = ['I', 'II', 'III', 'IV', 'V', '—'];
  const total = COL.items.length;
  const items = ordenar(COL.items.filter(FILTROS[COL.filtro][1]), COL.orden);
  el.innerHTML = `
    <h2>Colección de ResearchRabbit — ${esc(COL.nombre)}</h2>
    <p class="sub">${total} artículos. Nivel de evidencia estimado según el tipo de publicación indexado; tocá “Analizar” para la lectura crítica de cada uno.</p>
    <div class="mapa">${orden.filter((k) => cuenta[k]).map((k) => `<div class="j${k}" style="flex:${cuenta[k]}" title="Nivel ${k}: ${cuenta[k]}">${k === '—' ? 's/n' : k} · ${cuenta[k]}</div>`).join('')}</div>
    <div class="row chips">
      ${Object.entries(FILTROS).map(([k, [t, f]]) => `<button class="chip ${COL.filtro === k ? 'on' : ''}" data-cf="${k}">${t} (${COL.items.filter(f).length})</button>`).join('')}
      <select class="i sm" id="col-orden"><option value="nivel" ${COL.orden === 'nivel' ? 'selected' : ''}>Ordenar por nivel de evidencia</option><option value="relevancia" ${COL.orden === 'relevancia' ? 'selected' : ''}>Orden del archivo</option><option value="anio" ${COL.orden === 'anio' ? 'selected' : ''}>Más recientes primero</option></select>
    </div>
    <ul class="list sim">${items.map(itemHTML).join('') || '<li class="sub">Sin artículos para este filtro.</li>'}</ul>
    <div class="row" style="justify-content:flex-end;margin-top:10px">
      <button class="btn sm" id="col-cerrar" type="button">Cerrar colección</button>
      <button class="btn sm" id="col-bib" type="button">Exportar con niveles (BibTeX)</button>
      <button class="btn sm pri" id="col-ris" type="button">Exportar con niveles (RIS)</button>
    </div>`;
  $$('#coleccion [data-cf]').forEach((b) => b.onclick = () => { COL.filtro = b.dataset.cf; renderColeccion(); });
  $('#col-orden').onchange = (e) => { COL.orden = e.target.value; renderColeccion(); };
  $('#col-cerrar').onclick = () => { COL = null; renderColeccion(); };
  $('#col-ris').onclick = () => descargar(`${COL.nombre}-niveles.ris`, aRIS(ordenar(COL.items, 'nivel')), 'application/x-research-info-systems');
  $('#col-bib').onclick = () => descargar(`${COL.nombre}-niveles.bib`, aBibTeX(ordenar(COL.items, 'nivel')), 'application/x-bibtex');
  $$('[data-col]', el).forEach((b) => b.onclick = () => analizarItem(COL.items[+b.dataset.col]));
}

// Artículo analizado, con su clasificación y conclusión, listo para ResearchRabbit
function articuloExportable() {
  const a = E.articulo, nv = niveles(E.disenoId, E.pregunta);
  const lcIA = E.ia?.resultado?.lectura_critica;
  const sx = sintesis(E.lc.clave, E.lc.resp);
  const nota = [lcIA?.veredicto && 'Lectura crítica: ' + lcIA.veredicto, E.lc.conclusion && 'Mi conclusión: ' + E.lc.conclusion].filter(Boolean).join(' | ');
  return { ...a, nivel: nv, disenoNombre: DISENOS[E.disenoId].nombre, validez: sx.validez, nota };
}
const nombreArchivo = (s) => (s || 'articulo').normalize('NFD').replace(/[^\w\s-]/g, '').trim().split(/\s+/).slice(0, 6).join('-').toLowerCase();

$('#form-url').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const v = $('#in-url').value.trim();
  if (!/^https?:\/\//i.test(v)) return aviso('Ingresá un link que empiece con http:// o https://', 'warn');
  desdeURL(v);
});

$('#btn-texto').addEventListener('click', async () => {
  const t = $('#in-texto').value.trim();
  if (t.length < 200) return aviso('Pegá al menos el resumen completo del artículo (más de 200 caracteres).', 'warn');
  await desdeTexto(t, null);
});

$('#in-pdf').addEventListener('change', async (ev) => {
  const f = ev.target.files[0];
  if (!f) return;
  ev.target.value = '';
  await desdePDF(f);
});
const drop = $('#drop');
['dragover', 'dragenter'].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) desdePDF(f); });

function cargando(msg) {
  $('#cargando').classList.toggle('hidden', !msg);
  $('#cargando-txt').textContent = msg || '';
}
function aviso(msg, tipo = 'danger') {
  const el = $('#aviso');
  el.className = 'alert ' + tipo;
  el.textContent = msg;
  el.classList.toggle('hidden', !msg);
  if (msg) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function desdeIdentificador(v) {
  if (identificar(v).tipo === 'url') return desdeURL(v);
  aviso('');
  cargando('Buscando el artículo…');
  try {
    const art = await buscarArticulo(v);
    let pmc = { texto: '', figuras: [] };
    if (art.pmcid && art.accesoAbierto) {
      cargando('Descargando texto completo (acceso abierto)…');
      pmc = await articuloPMC(art.pmcid).catch(() => pmc);
    }
    art.texto = pmc.texto;
    iniciar(art, pmc.texto ? 'texto completo (Europe PMC, acceso abierto)' : 'título y resumen', null, pmc.figuras);
  } catch (e) {
    aviso(e.message || 'No se pudo obtener el artículo.');
  } finally { cargando(''); }
}

// Enlace a un PDF (o a un archivo en Drive/Dropbox, arXiv, medRxiv…)
async function desdeURL(url) {
  aviso('');
  const id = identificar(url);
  const directo = enlaceDirecto(url);
  cargando('Descargando el PDF desde el enlace…');
  let r;
  try { r = await descargarPDF(directo); } finally { cargando(''); }
  if (r.buf) return procesarPDF(r.buf, decodeURIComponent(directo.split(/[?#]/)[0].split('/').pop() || 'articulo').replace(/\.pdf$/i, ''), directo);
  if (r.error && !r.bloqueado) {
    // Puede ser la página del artículo: si tiene DOI, analizar por DOI
    if (id.doi) { await desdeIdentificador(id.doi); return aviso(r.error + ' Se analizó el artículo a partir de su DOI.', 'warn'); }
    return aviso(r.error + ' Descargá el PDF y subilo como archivo.');
  }
  // El sitio no permite descargar desde el navegador: el PDF lo leerá Claude desde el enlace.
  let art = { fuente: 'Enlace', titulo: decodeURIComponent(directo.split(/[?#]/)[0].split('/').pop() || 'Artículo').replace(/\.pdf$/i, ''), autores: '', revista: '', anio: '', doi: '', pmid: '', pmcid: '', resumen: '', texto: '', pubTypes: [], mesh: [] };
  if (id.doi) {
    cargando('Completando datos del artículo por su DOI…');
    try { art = { ...(await buscarArticulo(id.doi)), texto: '' }; } catch { art.doi = id.doi; }
    cargando('');
  }
  art.pdfUrl = directo;
  iniciar(art, art.resumen ? 'resumen (el PDF del enlace lo lee la IA)' : 'enlace al PDF (lo lee la IA)', null);
  const msg = 'El sitio del enlace no permite que el navegador descargue el PDF, así que el análisis automático usa solo ' +
    (art.resumen ? 'el resumen.' : 'el nombre del archivo.') + ' El análisis con IA descarga y lee el PDF completo desde el enlace (si es público). Otra opción: descargalo y subilo como archivo.';
  aviso(msg, 'warn');
  if (apiKey()) correrIA();
}

async function desdeTexto(t, pdfBase64, nombreArchivo, pdfUrl, figuras = []) {
  aviso('');
  // Separar título (primera línea significativa) y resumen aproximado
  const lineas = t.split(/\n/).map((l) => l.trim()).filter(Boolean);
  let titulo = lineas.find((l) => l.length > 25 && l.length < 300 && !/^(doi|https?:|vol|issn|copyright|©|received|accepted|original article|research article|journal)/i.test(l)) || (nombreArchivo || 'Artículo sin título');
  const n = norm(t);
  const iAbs = n.search(/\b(abstract|resumen|summary)\b/);
  let resumen = '';
  if (iAbs >= 0) {
    // El resumen termina en la Introducción (buscada después de los primeros 300 caracteres)
    const rel = n.slice(iAbs + 300).search(/\b(introduction|introduccion)\b/);
    resumen = t.slice(iAbs, rel >= 0 ? Math.min(iAbs + 300 + rel, iAbs + 4000) : iAbs + 3000);
  } else resumen = t.slice(0, 3000);
  const art = { fuente: pdfBase64 ? 'PDF' : 'Texto pegado', titulo, autores: '', revista: '', anio: '', doi: '', pmid: '', pmcid: '', resumen: '', texto: t, pubTypes: [], mesh: [] };
  art.resumenAprox = resumen;
  if (pdfUrl) art.pdfUrl = pdfUrl;
  // Si el texto contiene un DOI, completar metadatos desde Europe PMC
  const doi = /(10\.\d{4,9}\/[^\s"<>]+)/.exec(t);
  if (doi) {
    cargando('Se encontró un DOI: completando metadatos…');
    try {
      const m = await buscarArticulo(doi[1].replace(/[.,;)]+$/, ''));
      Object.assign(art, { titulo: m.titulo || titulo, autores: m.autores, revista: m.revista, anio: m.anio, doi: m.doi, pmid: m.pmid, pmcid: m.pmcid, resumen: m.resumen, pubTypes: m.pubTypes, mesh: m.mesh, keywords: m.keywords, citas: m.citas, accesoAbierto: m.accesoAbierto });
    } catch { /* se sigue solo con el texto */ }
    cargando('');
  }
  iniciar(art, pdfBase64 ? 'PDF completo' : 'texto pegado', pdfBase64, figuras);
}

async function desdePDF(f) {
  if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) return aviso('El archivo debe ser un PDF.');
  await procesarPDF(await f.arrayBuffer(), f.name.replace(/\.pdf$/i, ''), null, f.size);
}

async function procesarPDF(buf, nombre, pdfUrl, tam = buf.byteLength) {
  aviso('');
  cargando('Leyendo el PDF…');
  try {
    const pdfjs = await import('./vendor/pdf.min.js');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.js', import.meta.url).href;
    const doc = await pdfjs.getDocument({ data: buf.slice(0) }).promise;
    const paginas = [];
    for (let i = 1; i <= doc.numPages; i++) {
      cargando(`Leyendo el PDF… página ${i} de ${doc.numPages}`);
      const tc = await (await doc.getPage(i)).getTextContent();
      paginas.push(unirTexto(tc.items));
    }
    const texto = paginas.join('\n\n').normalize('NFKC').replace(/[ \t]+/g, ' ').replace(/-\n(\w)/g, '$1');
    if (texto.replace(/\s/g, '').length < 300) aviso('El PDF parece escaneado (sin texto). El análisis automático será limitado; el análisis con IA sí puede leerlo.', 'warn');
    // Claude acepta PDF de hasta 32 MB por solicitud (el base64 ocupa ~33 % más)
    let b64 = null;
    if (tam < 22 * 1024 * 1024) b64 = await aBase64(buf);
    else if (!pdfUrl) aviso('El PDF supera los 22 MB: el análisis con IA usará el texto extraído en lugar del PDF.', 'warn');
    // Figuras: se recortan de cada página (imágenes y gráficos con su leyenda).
    let figuras = [];
    try { figuras = await figurasDePDF(doc, pdfjs.OPS, (i, n) => cargando(`Buscando las figuras… página ${i} de ${n}`)); } catch (e) { console.warn('No se pudieron extraer las figuras', e); }
    await desdeTexto(texto, b64, nombre, pdfUrl, figuras);
  } catch (e) {
    aviso('No se pudo leer el PDF: ' + (e.message || e));
  } finally { cargando(''); }
}

// Une los fragmentos de texto de una página según su posición: sin espacio si
// están pegados (p. ej., ligaduras "fi", "fl" que el PDF guarda aparte).
function unirTexto(items) {
  const partes = [];
  let prev = null;
  for (const it of items) {
    if (prev) {
      if (prev.hasEOL) partes.push('\n');
      else {
        const fs = Math.hypot(prev.transform[0], prev.transform[1]) || 10;
        const mismaLinea = Math.abs(it.transform[5] - prev.transform[5]) < fs * 0.5;
        const hueco = it.transform[4] - (prev.transform[4] + prev.width);
        partes.push(mismaLinea && hueco < fs * 0.15 && hueco > -fs ? '' : ' ');
      }
    }
    partes.push(it.str);
    prev = it;
  }
  return partes.join('');
}

function aBase64(buf) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = rej;
    r.readAsDataURL(new Blob([buf], { type: 'application/pdf' }));
  });
}

// ---------------------------------------------------------------------------
// Análisis automático
// ---------------------------------------------------------------------------
function iniciar(art, fuenteTexto, pdfBase64, figuras = []) {
  if (abortIA) abortIA.abort();
  if (abortCuest) abortCuest.abort();
  const det = detectarDiseno({ pubTypes: art.pubTypes, mesh: art.mesh, titulo: art.titulo, texto: (art.resumen || '') + '\n' + (art.texto || '') });
  const textoTotal = (art.resumen || '') + '\n' + (art.texto || '');
  E = {
    id: Date.now().toString(36),
    fecha: new Date().toISOString(),
    articulo: art,
    fuenteTexto,
    pdfBase64,
    figuras,
    deteccion: det,
    disenoId: det.id,
    pregunta: detectarPregunta(det.id, textoTotal, art.titulo),
    datos: extraerDatos(textoTotal),
    grade: {},
    ia: null,
    similares: null,
    filtro: 'todos',
    orden: 'relevancia',
  };
  recalcularLista();
  iniciarLectura();
  render();
  cargarSimilares();
  guardarHistorial();
  traerFiguras(E);
  $('#resultado').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function recalcularLista() {
  const guia = MAPA[E.disenoId].guia;
  const a = E.articulo;
  E.guia = guia;
  E.lista = evaluarLista(listaPara(guia), { titulo: a.titulo, resumen: a.resumen || a.resumenAprox || '', texto: a.texto || '' })
    .map(({ rx, ...x }) => x);
}

function iniciarLectura() {
  const a = E.articulo;
  const clave = plantillaDe(E.disenoId);
  if (E.lc?.clave === clave) return;
  E.lc = { clave, resp: respuestasAuto(clave, (a.titulo || '') + '\n' + (a.resumen || a.resumenAprox || '') + '\n' + (a.texto || '')), conclusion: E.lc?.conclusion || '' };
  aplicarIA();
}

// Vuelca las respuestas de la IA en la plantilla (sin pisar lo que corrigió el usuario)
function aplicarIA() {
  const lc = E.ia?.resultado?.lectura_critica;
  if (!lc || E.ia.lcClave !== E.lc.clave) return;
  for (const r of lc.respuestas) {
    const i = r.numero - 1;
    if (E.lc.resp[i] && E.lc.resp[i].fuente !== 'usuario') E.lc.resp[i] = { resp: r.respuesta, fuente: 'ia', evidencia: r.justificacion };
  }
}

const RESP = { si: 'Sí', no: 'No', no_se: 'No sé' };
const VALIDEZ_IA = { alta: 'Alta', moderada: 'Moderada', baja: 'Baja', comprometida: 'Comprometida' };

function renderLectura() {
  const pl = PLANTILLAS[E.lc.clave];
  const sx = sintesis(E.lc.clave, E.lc.resp);
  const lcIA = E.ia?.resultado?.lectura_critica || null;
  const coincide = E.ia?.lcClave === E.lc.clave;
  const cls = { alta: 'g-alta', moderada: 'g-moderada', baja: 'g-baja', muy_baja: 'g-muy_baja', gris: 'g-gris' }[sx.clase];
  let bloque = '';
  const filas = pl.preguntas.map((p, i) => {
    const r = E.lc.resp[i];
    const h = p.bloque !== bloque ? `<tr class="sec"><td colspan="2">${p.bloque}. ${esc(BLOQUES[p.bloque])}</td></tr>` : '';
    bloque = p.bloque;
    const origen = { auto: r.resp === 'si' ? 'detectado en el texto' : '', ia: 'respuesta de la IA', usuario: 'tu respuesta' }[r.fuente];
    return h + `<tr>
      <td><div><b>${i + 1}.</b> ${esc(p.texto)} ${p.elim ? '<span class="pill gris" title="Si la respuesta es No, la validez queda comprometida">eliminatoria</span>' : ''}</div>
        ${p.ayuda ? `<div class="sub">${esc(p.ayuda)}</div>` : ''}
        ${r.evidencia ? `<div class="evid${r.fuente === 'ia' ? ' ia' : ''}">${r.fuente === 'ia' ? '' : '“'}${esc(r.evidencia)}${r.fuente === 'ia' ? '' : '”'}</div>` : ''}
        ${origen ? `<div class="origen">${origen}</div>` : ''}</td>
      <td class="estado"><select class="i est lc-${r.resp}" data-lc="${i}">${Object.entries(RESP).map(([k, v]) => `<option value="${k}" ${k === r.resp ? 'selected' : ''}>${v}</option>`).join('')}</select></td></tr>`;
  }).join('');
  $('#lectura').innerHTML = `
    <h2>Lectura crítica — ${esc(pl.nombre)}</h2>
    <div class="grade-res ${cls}">
      <b>Validez interna: ${esc(sx.validez)}</b> · ${sx.si} de ${sx.total} criterios de validez cumplidos${sx.no ? `, ${sx.no} no cumplidos` : ''}${sx.nose ? `, ${sx.nose} sin determinar` : ''}.
      ${sx.elimNo.length ? `<div>Falla una pregunta eliminatoria: los resultados no son confiables para la práctica clínica.</div>` : ''}
    </div>
    ${lcIA ? `<div class="conclusion"><b>Veredicto (IA, validez ${esc(VALIDEZ_IA[lcIA.validez] || lcIA.validez)}):</b> ${esc(lcIA.veredicto)}
      <div class="sub" style="margin-top:6px"><b>Importancia de los resultados:</b> ${esc(lcIA.importancia_resultados)}</div>
      <div class="sub"><b>Aplicabilidad:</b> ${esc(lcIA.aplicabilidad)}</div></div>` : ''}
    ${lcIA && !coincide ? `<div class="alert info">La IA usó la plantilla “${esc(PLANTILLAS[E.ia.lcClave]?.nombre || E.ia.lcClave)}” porque clasificó el diseño de otra forma. Usá el diseño de la IA (en el análisis con IA) para ver sus respuestas pregunta por pregunta.</div>` : ''}
    ${sx.debiles.length ? `<div class="alert warn"><b>Puntos débiles:</b><ul>${sx.debiles.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${sx.dudas.length && !coincide ? `<div class="alert info"><b>A verificar leyendo el artículo:</b><ul>${sx.dudas.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    <p class="sub">Respondé cada pregunta (Sí / No / No sé). ${coincide ? 'Las respuestas vienen del análisis con IA; corregí las que no compartas.' : apiKey() ? 'Las marcadas “Sí” se detectaron en el texto; el análisis con IA responde todas con su justificación.' : 'Las marcadas “Sí” se detectaron en el texto; el resto requiere tu lectura (o el análisis con IA).'} Plantilla basada en el enfoque CASPe / JBI.</p>
    <table class="tabla">${filas}</table>
    <label class="f" style="margin-top:12px"><span>Mi conclusión de la lectura crítica</span>
      <textarea class="i" id="lc-conclusion" style="min-height:80px" placeholder="¿El estudio es válido? ¿Los resultados son importantes? ¿Cambia mi práctica?">${esc(E.lc.conclusion)}</textarea></label>`;
  $$('#lectura select[data-lc]').forEach((s) => s.onchange = (e) => {
    const i = +e.target.dataset.lc;
    E.lc.resp[i] = { ...E.lc.resp[i], resp: e.target.value, fuente: 'usuario' };
    renderLectura();
    guardarHistorial();
  });
  $('#lc-conclusion').oninput = (e) => { E.lc.conclusion = e.target.value; guardarHistorial(); };
}

function render() {
  $('#resultado').classList.remove('hidden');
  renderFicha();
  bindFicha();
  renderNivel();
  renderLectura();
  renderLista();
  renderAlertas();
  renderGrade();
  renderIA();
  renderSimilares();
}

function renderFicha() {
  const a = E.articulo;
  const links = [
    a.doi && `<a href="https://doi.org/${esc(a.doi)}" target="_blank" rel="noopener">DOI ${esc(a.doi)}</a>`,
    a.pmid && `<a href="https://pubmed.ncbi.nlm.nih.gov/${esc(a.pmid)}/" target="_blank" rel="noopener">PubMed ${esc(a.pmid)}</a>`,
    a.pmcid && `<a href="https://europepmc.org/article/PMC/${esc(a.pmcid)}" target="_blank" rel="noopener">Texto completo ${esc(a.pmcid)}</a>`,
    a.pdfUrl && `<a href="${esc(a.pdfUrl)}" target="_blank" rel="noopener">PDF</a>`,
  ].filter(Boolean).join(' · ');
  const retract = (a.pubTypes || []).some((p) => /retract/i.test(p));
  $('#ficha').innerHTML = `
    <h2>Artículo</h2>
    <div class="titulo-art">${esc(a.titulo)}</div>
    ${a.autores ? `<div class="sub">${esc(a.autores)}</div>` : ''}
    ${a.revista || a.anio ? `<div class="sub"><em>${esc(a.revista)}</em> ${esc(a.anio)}</div>` : ''}
    <div class="sub enlaces">${links}</div>
    <div class="row" style="margin-top:8px">
      <span class="pill">Analizado sobre: ${esc(E.fuenteTexto)}</span>
      ${a.accesoAbierto ? '<span class="pill ok">Acceso abierto</span>' : ''}
      ${a.citas != null ? `<span class="pill">${esc(a.citas)} citas</span>` : ''}
      ${retract ? '<span class="pill danger">RETRACTADO</span>' : ''}
      ${(a.pubTypes || []).filter((p) => !/journal article|research support|english abstract/i.test(p)).slice(0, 4).map((p) => `<span class="pill gris">${esc(p)}</span>`).join('')}
    </div>
    ${E.fuenteTexto === 'título y resumen' ? '<div class="alert warn" style="margin-top:10px">Solo se dispone del resumen: la evaluación de la guía de reporte será parcial. Para un análisis completo subí el PDF o pegá el texto completo.</div>' : ''}
    <div class="row no-print" style="margin-top:10px"><span class="sub">Enviar a ResearchRabbit / Zotero:</span>
      <button class="btn sm" id="exp-art-ris" type="button">RIS</button><button class="btn sm" id="exp-art-bib" type="button">BibTeX</button></div>
    ${figurasHTML()}
    ${a.resumen ? `<details class="resumen"><summary>Ver resumen</summary><p>${esc(a.resumen).replace(/\n/g, '<br>')}</p></details>` : ''}`;
}

// ── Figuras del artículo ────────────────────────────────────────────────────
const figurasVisibles = () => (E.figuras || []).filter((f) => f.src);
function figurasHTML() {
  const fs = figurasVisibles();
  if (!fs.length) return '';
  return `<details class="figuras"><summary>Figuras del artículo (${fs.length})</summary>
    <div class="fig-grid">${fs.map((f) => `<button type="button" class="fig-mini" data-fig="${esc(f.id)}" title="Ampliar"><img src="${esc(f.src)}" alt="${esc(f.etiqueta)}" loading="lazy"><span>${esc(f.etiqueta)}${esImagenClinica(f) ? ' · 🩻' : ''}</span></button>`).join('')}</div>
    <p class="sub" style="margin:6px 0 0">Tocá una figura para ampliarla. Las figuras clave, explicadas, aparecen en el análisis con IA y en la presentación.</p></details>`;
}
// Ventana para ver una figura en grande.
function verFigura(id) {
  const f = (E.figuras || []).find((x) => x.id === id);
  if (!f) return;
  let d = $('#dlg-fig');
  if (!d) { d = document.createElement('dialog'); d.id = 'dlg-fig'; d.className = 'dlg-fig'; document.body.appendChild(d); d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-cerrar]')) d.close(); }); }
  const clave = E.ia?.resultado?.figuras_clave?.find((k) => figuraDe([f], k.etiqueta));
  d.innerHTML = `<div class="fig-dlg"><div class="row" style="justify-content:space-between"><b>${esc(f.etiqueta)}</b><button class="btn sm" type="button" data-cerrar>Cerrar</button></div>
    <img src="${esc(f.src)}" alt="${esc(f.etiqueta)}">
    ${f.leyenda ? `<p class="sub">${esc(f.leyenda)}</p>` : ''}
    ${clave ? `<p><b>Qué muestra:</b> ${esc(clave.que_muestra)}</p><p><b>Por qué importa:</b> ${esc(clave.por_que_importa)}</p>` : ''}</div>`;
  d.showModal();
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-fig]'); if (b && E) verFigura(b.dataset.fig); });
// Figuras de Europe PMC: traerlas como imagen local (para guardarlas y usarlas en las diapositivas).
async function traerFiguras(est) {
  const rem = (est.figuras || []).filter((f) => f.remota && !/^data:/.test(f.src));
  if (!rem.length) return;
  let cambio = false;
  for (const f of rem) { const d = await aDataURL(f.src); if (d) { f.src = d; f.remota = false; cambio = true; } }
  if (cambio && E === est) guardarHistorial();
}
// Preguntas que surgen para el autor del trabajo (como en una entrevista).
function preguntasAutorHTML(r) {
  const pa = (r.preguntas_autor || []).filter((x) => x.pregunta);
  const pc = (r.preguntas_charla || []).filter((x) => x.pregunta);
  const tit = '<h3>🎤 Preguntas para el autor</h3>';
  const boton = (txt) => apiKey() ? `<button class="btn pri" type="button" id="btn-autor">${txt}</button><span id="autor-prog" class="hidden"> <span class="spinner"></span> Pensando las preguntas…</span>` : '';
  if (!pa.length && !pc.length) return apiKey() ? tit + `<p class="sub">Este análisis es anterior a esta sección. La IA puede sugerir las preguntas que le harías al autor en una entrevista: unas sobre las dudas que deja la lectura crítica y otras para una charla abierta.</p>${boton('Sugerir preguntas para el autor')}` : '';
  return tit + `<p class="sub">Lo que le preguntarías si lo tuvieras en una entrevista.</p>
    ${pa.length ? `<h4 class="pa-sub">Para profundizar en el método <span class="sub">· las dudas que deja la lectura crítica</span></h4>
    <ol class="preg-autor">${pa.map((x) => `<li><div class="pa-q">${esc(x.pregunta)}</div>
      ${x.por_que ? `<div class="sub"><b>Por qué surge:</b> ${esc(x.por_que)}</div>` : ''}
      ${x.que_cambiaria ? `<div class="sub"><b>Qué cambiaría la respuesta:</b> ${esc(x.que_cambiaria)}</div>` : ''}</li>`).join('')}</ol>` : ''}
    <h4 class="pa-sub">Para una charla abierta <span class="sub">· que cuente su experiencia</span></h4>
    ${pc.length ? `<ol class="preg-autor charla">${pc.map((x) => `<li><div class="pa-q">${esc(x.pregunta)}</div>
      ${x.para_que ? `<div class="sub"><b>Qué aporta:</b> ${esc(x.para_que)}</div>` : ''}</li>`).join('')}</ol>`
    : `<p class="sub">Preguntas más tranquilas, para conversar: cómo surgió la idea, qué aprendió, qué consejos daría, qué haría distinto.</p><p>${boton('Sugerir preguntas para una charla abierta')}</p>`}
    <p class="no-print"><button class="btn sm" type="button" id="btn-autor-copiar">Copiar preguntas</button></p>`;
}
function enlazarAutor() {
  $('#btn-autor')?.addEventListener('click', async () => {
    const actual = E, r = E.ia.resultado;
    $('#btn-autor').disabled = true; $('#autor-prog').classList.remove('hidden');
    try {
      const n = await conPantalla(() => preguntasAutor({ apiKey: apiKey(), modelo: localStorage.getItem(LS.modelo) || 'claude-opus-5-5', articulo: actual.articulo, analisis: r }));
      if (!r.preguntas_autor?.length) r.preguntas_autor = n.preguntas_autor;
      if (!r.preguntas_charla?.length) r.preguntas_charla = n.preguntas_charla;
      if (!r.preguntas_autor.length && !r.preguntas_charla.length) throw new Error('No se pudieron generar las preguntas. Probá de nuevo.');
      guardarHistorial();
      if (E !== actual) return;
      $('#preg-autor').innerHTML = preguntasAutorHTML(r);
      enlazarAutor();
    } catch (e) {
      if (E !== actual) return;
      $('#btn-autor').disabled = false; $('#autor-prog').classList.add('hidden');
      $('#preg-autor').insertAdjacentHTML('beforeend', `<div class="alert danger">${esc(mensajeError(e))}</div>`);
    }
  });
  $('#btn-autor-copiar')?.addEventListener('click', async () => {
    const pa = E.ia.resultado.preguntas_autor || [], pc = E.ia.resultado.preguntas_charla || [];
    const t = `Preguntas para el autor — ${E.articulo.titulo}\n\n`
      + (pa.length ? 'PARA PROFUNDIZAR EN EL MÉTODO\n\n' + pa.map((x, i) => `${i + 1}. ${x.pregunta}\n   Por qué surge: ${x.por_que}\n   Qué cambiaría la respuesta: ${x.que_cambiaria}`).join('\n\n') : '')
      + (pc.length ? (pa.length ? '\n\n' : '') + 'PARA UNA CHARLA ABIERTA\n\n' + pc.map((x, i) => `${i + 1}. ${x.pregunta}\n   Qué aporta: ${x.para_que}`).join('\n\n') : '');
    try { await navigator.clipboard.writeText(t); aviso('Preguntas copiadas al portapapeles.', 'ok'); setTimeout(() => aviso(''), 2500); } catch { aviso('No se pudo copiar al portapapeles.'); }
  });
}

// Tarjetas de las figuras clave elegidas por la IA.
function figurasClaveHTML(r) {
  const fk = (r.figuras_clave || []).filter((k) => k.etiqueta || k.que_muestra);
  if (!fk.length) return '';
  return `<h3>Figuras clave</h3><div class="fig-clave">${fk.map((k) => {
    const f = figuraDe(E.figuras, k.etiqueta);
    return `<div class="fig-card">${f?.src ? `<button type="button" class="fig-img" data-fig="${esc(f.id)}" title="Ampliar"><img src="${esc(f.src)}" alt="${esc(k.etiqueta)}"></button>` : ''}
      <div><b>${esc(f?.etiqueta || k.etiqueta)}</b>${f?.leyenda ? `<div class="sub fig-ley">${esc(f.leyenda)}</div>` : ''}
      <p><b>Qué muestra:</b> ${esc(k.que_muestra)}</p><p><b>Por qué importa:</b> ${esc(k.por_que_importa)}</p>
      ${f?.src ? '' : '<p class="sub">(La imagen no se pudo recortar del archivo: buscala en el artículo.)</p>'}</div></div>`;
  }).join('')}</div>`;
}

function bindFicha() {
  $('#exp-art-ris').onclick = () => descargar(nombreArchivo(E.articulo.titulo) + '.ris', aRIS([articuloExportable()]), 'application/x-research-info-systems');
  $('#exp-art-bib').onclick = () => descargar(nombreArchivo(E.articulo.titulo) + '.bib', aBibTeX([articuloExportable()]), 'application/x-bibtex');
}

function renderNivel() {
  const nv = niveles(E.disenoId, E.pregunta);
  const d = DISENOS[E.disenoId];
  const m = MAPA[E.disenoId];
  const g = GUIAS[m.guia];
  const datos = E.datos;
  $('#nivel').innerHTML = `
    <h2>Diseño y nivel de evidencia</h2>
    <div class="grid2">
      <label class="f"><span>Diseño del estudio</span>
        <select class="i" id="sel-diseno">${Object.entries(DISENOS).map(([k, v]) => `<option value="${k}" ${k === E.disenoId ? 'selected' : ''}>${esc(v.nombre)}</option>`).join('')}</select></label>
      <label class="f"><span>Tipo de pregunta</span>
        <select class="i" id="sel-pregunta">${Object.entries(PREGUNTAS).map(([k, v]) => `<option value="${k}" ${k === E.pregunta ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
    </div>
    <div class="sub">Detección automática (confianza ${esc(E.deteccion.confianza)}): ${E.deteccion.razones.map(esc).join(' ')} ${E.disenoId !== E.deteccion.id ? '<b>Modificado manualmente.</b>' : ''}</div>
    <div class="niveles">
      <div class="nivel-box"><div class="nivel-num c${esc(nv.cebm)}">${esc(nv.cebm)}</div><div><b>Oxford CEBM 2011</b><br><span class="sub">${esc(CEBM_TEXTO[nv.cebm] || 'No aplica a este diseño')}</span><br><a class="sub" href="glosario.html#escala-cebm2011" target="_blank">¿Qué significa? Ver la escala</a></div></div>
      <div class="nivel-box"><div class="nivel-num j${esc(String(nv.jbjs).replace(/\W.*/, ''))}">${esc(nv.jbjs)}</div><div><b>JBJS / AAOS — ${esc(nv.jbjsTipo)}</b><br><span class="sub">${esc(JBJS_TEXTO[String(nv.jbjs).replace(/[^IV].*/, '')] || 'Sin nivel clínico asignable')}</span><br><a class="sub" href="glosario.html#escala-jbjs" target="_blank">¿Qué significa? Ver la escala</a></div></div>
    </div>
    ${nv.nota ? `<div class="alert info">${esc(nv.nota)}</div>` : ''}
    <div class="sub">El nivel por diseño es un punto de partida: puede bajar por calidad metodológica (riesgo de sesgo, imprecisión, inconsistencia, evidencia indirecta) o subir si el efecto es muy grande.</div>
    <div class="kv">
      <div><span>Guía de reporte</span><b><a href="${esc(g.url)}" target="_blank" rel="noopener">${esc(g.nombre)}</a></b><small>${esc(g.para)}${g.extra ? '. ' + esc(g.extra) : ''}</small></div>
      <div><span>Riesgo de sesgo</span><b>${esc(m.sesgo)}</b></div>
      ${datos.n ? `<div><span>Tamaño muestral (aprox.)</span><b>${esc(datos.n)} ${esc(datos.nUnidad === 'n' ? '' : datos.nUnidad)}</b></div>` : ''}
      ${datos.seguimiento ? `<div><span>Seguimiento</span><b>${esc(datos.seguimiento)}</b></div>` : ''}
      ${datos.nivelDeclarado ? `<div><span>Nivel declarado por los autores</span><b>${esc({ 1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V' }[datos.nivelDeclarado] || datos.nivelDeclarado)}</b>${datos.nivelDeclaradoTipo ? `<small>${esc(datos.nivelDeclaradoTipo)}</small>` : ''}</div>` : ''}
      ${datos.registro ? `<div><span>Registro</span><b>${esc(datos.registro)}</b></div>` : ''}
      ${datos.perdidas ? `<div><span>Pérdidas</span><b>${esc(datos.perdidas)}</b></div>` : ''}
    </div>`;
  $('#sel-diseno').onchange = (e) => { E.disenoId = e.target.value; E.grade = {}; recalcularLista(); iniciarLectura(); render(); guardarHistorial(); };
  $('#sel-pregunta').onchange = (e) => { E.pregunta = e.target.value; renderNivel(); guardarHistorial(); };
}

const ESTADOS = { cumple: 'Cumple', parcial: 'Parcial', no_cumple: 'No cumple', no_aplica: 'N/A', no_determinable: '¿?' };

function puntaje(lista) {
  const ap = lista.filter((x) => x.estado !== 'no_aplica');
  if (!ap.length) return null;
  const pts = ap.reduce((s, x) => s + (x.estado === 'cumple' ? 1 : x.estado === 'parcial' ? 0.5 : 0), 0);
  return Math.round((pts / ap.length) * 100);
}

const sinTextoLocal = () => !(E.articulo.texto || E.articulo.resumen || E.articulo.resumenAprox);

function renderLista() {
  const g = GUIAS[E.guia];
  if (sinTextoLocal()) {
    $('#lista').innerHTML = `<h2>Lista de verificación — ${esc(g.nombre)}</h2><p class="sub">No hay texto disponible en el navegador para revisar la lista automáticamente. El análisis con IA la completa leyendo el PDF desde el enlace.</p>`;
    return;
  }
  const p = puntaje(E.lista);
  let sec = '';
  const filas = E.lista.map((x, i) => {
    const h = x.seccion && x.seccion !== sec ? `<tr class="sec"><td colspan="2">${esc(x.seccion)}</td></tr>` : '';
    sec = x.seccion;
    return h + `<tr>
      <td><div>${esc(x.item)}</div>${x.evidencia ? `<div class="evid">“${esc(x.evidencia)}”</div>` : `<div class="evid nf">No se encontró mención en el texto disponible.</div>`}</td>
      <td class="estado"><select data-i="${i}" class="i est ${x.estado}">${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}" ${k === x.estado ? 'selected' : ''}>${v}</option>`).join('')}</select></td></tr>`;
  }).join('');
  $('#lista').innerHTML = `
    <h2>Lista de verificación — ${esc(g.nombre)}</h2>
    <div class="row">
      <div class="medidor grow"><div style="width:${p ?? 0}%"></div></div>
      <b>${p == null ? '—' : p + ' %'}</b><span class="sub">de ítems reportados</span>
    </div>
    <p class="sub">La búsqueda automática marca “Cumple” si encuentra el ítem mencionado y “¿?” si no lo encuentra. Revisá cada fila y corregí el estado: la detección por palabras clave no juzga la calidad, solo la presencia. Ítems clave seleccionados y abreviados de la guía; consultá la <a href="${esc(g.url)}" target="_blank" rel="noopener">lista oficial completa</a>.</p>
    <table class="tabla">${filas}</table>`;
  $$('#lista select.est').forEach((s) => s.onchange = (e) => {
    E.lista[+e.target.dataset.i].estado = e.target.value;
    renderLista();
    guardarHistorial();
  });
}

function renderAlertas() {
  const a = E.articulo;
  if (sinTextoLocal()) { $('#alertas').innerHTML = '<h2>Señales de alerta</h2><p class="sub">Sin texto disponible para buscar señales de alerta automáticas (ver las alertas del análisis con IA).</p>'; return; }
  const al = alertas({ disenoId: E.disenoId, texto: (a.resumen || '') + '\n' + (a.texto || ''), datos: E.datos, pubTypes: a.pubTypes });
  $('#alertas').innerHTML = `<h2>Señales de alerta</h2>` + (al.length
    ? al.map(([t, m]) => `<div class="alert ${t}">${esc(m)}</div>`).join('')
    : '<p class="sub">No se detectaron señales de alerta automáticas (esto no garantiza ausencia de sesgos).</p>');
}

function renderGrade() {
  const ini = DISENOS[E.disenoId].grade;
  if (!ini) { $('#grade').innerHTML = '<h2>Certeza de la evidencia (GRADE)</h2><p class="sub">GRADE no se aplica a este tipo de publicación.</p>'; return; }
  let idx = GRADE_NIVELES.indexOf(ini);
  for (const f of GRADE_FACTORES) idx += +(E.grade[f.id] || 0);
  idx = Math.max(0, Math.min(3, idx));
  const fin = GRADE_NIVELES[idx];
  const etiqueta = { alta: 'Alta ⊕⊕⊕⊕', moderada: 'Moderada ⊕⊕⊕◯', baja: 'Baja ⊕⊕◯◯', muy_baja: 'Muy baja ⊕◯◯◯' };
  $('#grade').innerHTML = `
    <h2>Certeza de la evidencia (GRADE)</h2>
    <p class="sub">Punto de partida por diseño: <b>${etiqueta[ini]}</b>. Ajustá los factores según tu lectura (o según el análisis con IA).</p>
    <div class="grade-grid">${GRADE_FACTORES.map((f) => `
      <label>${esc(f.nombre)}
        <select class="i" data-g="${f.id}">${(f.tipo === 'baja' ? [[0, 'Sin problema serio'], [-1, 'Serio (−1)'], [-2, 'Muy serio (−2)']] : [[0, 'No'], [1, 'Sí (+1)'], [2, 'Muy grande (+2)']])
          .map(([v, t]) => `<option value="${v}" ${+(E.grade[f.id] || 0) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`).join('')}</div>
    <div class="grade-res g-${fin}"><b>Certeza: ${etiqueta[fin]}</b><br>${esc(GRADE_TEXTO[fin])}</div>
    <p class="sub">Los factores que suben la certeza se aplican solo a estudios observacionales sin otras limitaciones graves.</p>`;
  $$('#grade select').forEach((s) => s.onchange = (e) => { E.grade[e.target.dataset.g] = +e.target.value; renderGrade(); guardarHistorial(); });
}

// ---------------------------------------------------------------------------
// Análisis con Claude
// ---------------------------------------------------------------------------
function apiKey() { return keySesion || ''; }

function renderIA() {
  const el = $('#ia');
  const ia = E.ia;
  if (!ia) {
    el.innerHTML = `<h2>Análisis crítico con IA</h2>
      <p class="sub">Claude lee el artículo completo (PDF o texto), identifica el diseño y el nivel de evidencia con su justificación, completa la lista de la guía de reporte con citas textuales, evalúa el riesgo de sesgo y la certeza GRADE, e interpreta los resultados clínicamente.</p>
      ${apiKey() ? `<button class="btn pri" id="btn-ia">Analizar con Claude</button> <span class="sub">Modelo: ${esc(nombreModelo())}</span>`
        : `<div class="alert info">Requiere una clave de API de Anthropic (se guarda solo en este navegador). <button class="btn sm" id="btn-ia-cfg">Configurar clave</button></div>`}
      <div id="ia-prog" class="hidden"><div class="spinner"></div> <span id="ia-prog-txt">Analizando…</span> <button class="btn sm" id="btn-ia-cancel">Cancelar</button></div>`;
    $('#btn-ia')?.addEventListener('click', correrIA);
    $('#btn-ia-cfg')?.addEventListener('click', abrirConfig);
    renderCuestionario();
    return;
  }
  const r = ia.resultado;
  const J = { bajo: ['ok', 'Bajo'], algunas_preocupaciones: ['warn', 'Algunas preocupaciones'], alto: ['danger', 'Alto'], critico: ['danger', 'Crítico'], no_determinable: ['gris', 'No determinable'] };
  const EF = { baja_uno: '−1', baja_dos: '−2', sube_uno: '+1', sube_dos: '+2', sin_cambio: '0' };
  const CERT = { alta: 'Alta ⊕⊕⊕⊕', moderada: 'Moderada ⊕⊕⊕◯', baja: 'Baja ⊕⊕◯◯', muy_baja: 'Muy baja ⊕◯◯◯', no_aplica: 'No aplica' };
  const p = puntaje(r.checklist);
  const lista = (arr) => arr?.length ? `<ul>${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="sub">—</p>';
  let sec = '';
  el.innerHTML = `
    <h2>Análisis crítico con IA <span class="pill gris">${esc(ia.modelo)}</span></h2>
    <div class="conclusion"><b>Conclusión:</b> ${esc(r.conclusion)}</div>
    <p>${esc(r.resumen)}</p>
    <table class="tabla pico">
      <tr><th>Población</th><td>${esc(r.pico.poblacion)}</td></tr>
      <tr><th>Intervención / exposición</th><td>${esc(r.pico.intervencion_exposicion)}</td></tr>
      <tr><th>Comparador</th><td>${esc(r.pico.comparador)}</td></tr>
      <tr><th>Desenlaces</th><td>${esc(r.pico.desenlaces)}</td></tr>
    </table>
    <div class="niveles">
      <div class="nivel-box"><div class="nivel-num c${esc(String(r.nivel_cebm.nivel).charAt(0))}">${esc(String(r.nivel_cebm.nivel).split(/\s/)[0])}</div><div><b>Oxford CEBM</b> — ${esc(r.diseno)}<br><span class="sub">${esc(r.nivel_cebm.justificacion)}</span></div></div>
      <div class="nivel-box"><div class="nivel-num j${esc(String(r.nivel_jbjs.nivel).replace(/[^IV].*/, ''))}">${esc(String(r.nivel_jbjs.nivel).split(/\s/)[0])}</div><div><b>JBJS — ${esc(r.nivel_jbjs.tipo)}</b><br><span class="sub">${esc(r.nivel_jbjs.justificacion)}</span></div></div>
    </div>
    ${r.diseno_id !== E.disenoId ? `<div class="alert info">La IA clasificó el diseño como <b>${esc(DISENOS[r.diseno_id]?.nombre || r.diseno)}</b>, distinto de la detección automática. <button class="btn sm" id="btn-usar-diseno">Usar este diseño</button></div>` : ''}

    <h3>Resultados clave</h3>
    <table class="tabla">${r.resultados_clave.map((x) => `<tr><td><b>${esc(x.desenlace)}</b><div>${esc(x.resultado)}</div><div class="sub">${esc(x.interpretacion)}</div></td></tr>`).join('') || '<tr><td>—</td></tr>'}</table>
    ${figurasClaveHTML(r)}
    <h3>Análisis estadístico</h3><p>${esc(r.estadistica)}</p>

    <h3>Riesgo de sesgo — ${esc(r.riesgo_sesgo.herramienta)} <span class="pill ${J[r.riesgo_sesgo.global][0]}">Global: ${J[r.riesgo_sesgo.global][1]}</span></h3>
    <table class="tabla">${r.riesgo_sesgo.dominios.map((d) => `<tr><td><b>${esc(d.dominio)}</b><div class="sub">${esc(d.justificacion)}</div></td><td class="estado"><span class="pill ${J[d.juicio][0]}">${J[d.juicio][1]}</span></td></tr>`).join('')}</table>

    <h3>Certeza GRADE: ${CERT[r.grade.certeza_final]}</h3>
    ${r.grade.certeza_final !== 'no_aplica' ? `<p class="sub">Inicial: ${CERT[r.grade.certeza_inicial]}</p>
    <table class="tabla">${r.grade.factores.map((f) => `<tr><td><b>${esc(f.factor)}</b><div class="sub">${esc(f.justificacion)}</div></td><td class="estado"><span class="pill ${f.efecto.startsWith('baja') ? 'warn' : f.efecto.startsWith('sube') ? 'ok' : 'gris'}">${EF[f.efecto]}</span></td></tr>`).join('')}</table>` : ''}

    <h3>Guía de reporte: ${esc(r.guia_reporte.nombre)} — ${p == null ? '' : p + ' % reportado'}</h3>
    <p class="sub">${esc(r.guia_reporte.motivo)}</p>
    <table class="tabla">${r.checklist.map((x) => {
      const h = x.seccion && x.seccion !== sec ? `<tr class="sec"><td colspan="2">${esc(x.seccion)}</td></tr>` : '';
      sec = x.seccion;
      return h + `<tr><td><div>${esc(x.item)}</div>${x.evidencia ? `<div class="evid">“${esc(x.evidencia)}”</div>` : ''}${x.comentario ? `<div class="sub">${esc(x.comentario)}</div>` : ''}</td><td class="estado"><span class="est-tag ${x.estado}">${ESTADOS[x.estado]}</span></td></tr>`;
    }).join('')}</table>

    <div class="grid2">
      <div><h3>Fortalezas</h3>${lista(r.fortalezas)}</div>
      <div><h3>Limitaciones</h3>${lista(r.limitaciones)}</div>
    </div>
    ${r.alertas?.length ? `<h3>Alertas</h3>${r.alertas.map((x) => `<div class="alert warn">${esc(x)}</div>`).join('')}` : ''}
    <h3>Aplicabilidad clínica</h3><p>${esc(r.aplicabilidad_clinica)}</p>
    <div id="preg-autor">${preguntasAutorHTML(r)}</div>
    ${ia.pdfNoAccesible ? '<div class="alert warn">No se pudo descargar el PDF desde el enlace: el análisis se hizo sobre el resumen. Para un análisis completo, descargá el PDF y subilo.</div>' : ''}
    <p class="sub no-print">El análisis con IA puede contener errores: verificá los datos críticos en el artículo original. <button class="btn sm" id="btn-ia-otra">Volver a analizar</button></p>`;
  $('#btn-usar-diseno')?.addEventListener('click', () => {
    E.disenoId = r.diseno_id;
    if (PREGUNTAS[r.tipo_pregunta]) E.pregunta = r.tipo_pregunta;
    E.grade = {};
    recalcularLista();
    iniciarLectura();
    render();
    guardarHistorial();
  });
  enlazarAutor();
  $('#btn-ia-otra')?.addEventListener('click', () => { E.ia = null; renderIA(); correrIA(); });
  renderCuestionario();
}

// ---------------------------------------------------------------------------
// Pretest y postest
// ---------------------------------------------------------------------------
let abortCuest = null;
// ── De dónde sale cada pregunta: citas resaltadas en el texto del artículo ────
// Normaliza para comparar (minúsculas, sin tildes, comillas y guiones unificados,
// espacios colapsados, palabras cortadas con guion al final de línea unidas) y
// guarda, para cada carácter normalizado, su posición en el texto original.
function normalizarConMapa(t) {
  let out = '';
  const map = [];
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (/\s/.test(ch)) {
      if (!out.length || out.endsWith(' ')) continue;
      out += ' '; map.push(i); continue;
    }
    if (ch === '-' && /\p{L}/u.test(t[i - 1] || '') && /\s/.test(t[i + 1] || '')) {
      let j = i + 1;
      while (j < t.length && /\s/.test(t[j])) j++;
      if (/\p{Ll}/u.test(t[j] || '')) { i = j - 1; continue; }
    }
    const n = ch.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .replace(/[“”«»„″]/g, '"').replace(/[‘’´`′]/g, "'").replace(/[‐-―−]/g, '-');
    for (const c of n) { out += c; map.push(i); }
  }
  return { out, map };
}
const normalizarCita = (s) => normalizarConMapa(String(s || '').replace(/^[\s"“”«»'‘’]+|[\s"“”«»'‘’]+$/g, '')).out.trim();

// Busca la cita en el texto: completa, o el tramo más largo antes de unos puntos
// suspensivos, o sus primeras palabras. Devuelve [inicio, fin] en el texto original.
function ubicarCita(N, cita) {
  const c = normalizarCita(cita);
  if (c.split(' ').length < 3) return null;
  const rango = (i, len) => [N.map[i], N.map[i + len - 1] + 1];
  let i = N.out.indexOf(c);
  if (i >= 0) return rango(i, c.length);
  const tramos = c.split(/\s*(?:\.\.\.|…|\[\.\.\.\])\s*/).filter((x) => x.split(' ').length >= 5).sort((a, b) => b.length - a.length);
  for (const t of tramos) { i = N.out.indexOf(t); if (i >= 0) return rango(i, t.length); }
  const pal = c.split(' ');
  for (const n of [14, 10, 7]) {
    if (pal.length <= n) continue;
    const t = pal.slice(0, n).join(' ');
    i = N.out.indexOf(t);
    if (i >= 0) return rango(i, t.length);
  }
  return null;
}

function textoFuente(a) {
  const res = a.resumen || a.resumenAprox || '';
  return [res && 'RESUMEN\n' + res, a.texto && 'TEXTO COMPLETO\n' + a.texto].filter(Boolean).join('\n\n');
}

// Arma el texto con las citas resaltadas. Devuelve { html, ubicadas: Set de ids }.
function textoResaltado(a, c) {
  const texto = textoFuente(a);
  if (!texto) return null;
  const N = normalizarConMapa(texto);
  const rangos = [];
  c.preguntas.forEach((p, i) => ['pre', 'post'].forEach((k) => {
    const r = p[k].cita && ubicarCita(N, p[k].cita);
    if (r) rangos.push({ ini: r[0], fin: r[1], k, n: i + 1, id: `fuente-${k}-${i + 1}` });
  }));
  // segmentos con el conjunto de citas que los cubren (pueden superponerse)
  const cortes = [...new Set([0, texto.length, ...rangos.flatMap((r) => [r.ini, r.fin])])].sort((x, y) => x - y);
  let html = '';
  const abiertas = new Set();
  for (let j = 0; j < cortes.length - 1; j++) {
    const a0 = cortes[j], a1 = cortes[j + 1];
    const cubren = rangos.filter((r) => r.ini <= a0 && r.fin >= a1);
    const trozo = esc(texto.slice(a0, a1));
    if (!cubren.length) { html += trozo; continue; }
    const pre = cubren.some((r) => r.k === 'pre'), post = cubren.some((r) => r.k === 'post');
    const ids = cubren.filter((r) => r.ini === a0 && !abiertas.has(r.id));
    ids.forEach((r) => abiertas.add(r.id));
    const etiquetas = ids.map((r) => `<span class="fancla" id="${r.id}"></span><sup class="fet ${r.k}">${r.k === 'pre' ? 'Pre' : 'Post'} ${r.n}</sup>`).join('');
    html += `<mark class="fuente ${pre && post ? 'ambos' : pre ? 'pre' : 'post'}">${etiquetas}${trozo}</mark>`;
  }
  return { html, ubicadas: new Set(rangos.map((r) => r.id)) };
}

const LS_NIVEL = 'evidencia.cuest.nivel';
const nivelCuest = () => (NIVELES_CUESTIONARIO[localStorage.getItem(LS_NIVEL)] ? localStorage.getItem(LS_NIVEL) : 'basico');
const selectorNivel = () => `<label class="f nivel-cuest"><span>Dificultad (según el público)</span><select class="i" id="cuest-nivel">${Object.entries(NIVELES_CUESTIONARIO).map(([k, v]) => `<option value="${k}"${k === nivelCuest() ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`;
const enlazarNivel = () => { const s = $('#cuest-nivel'); if (s) s.onchange = () => localStorage.setItem(LS_NIVEL, s.value); };
function renderCuestionario() {
  const el = $('#cuestionario');
  if (!el || !E) return;
  const c = E.cuestionario;
  const intro = '<h2>Pretest y postest</h2>';
  if (!c?.preguntas?.length) {
    el.innerHTML = intro + `<p class="sub">5 preguntas simples (de opción múltiple y de verdadero o falso) para tomar antes de presentar el artículo y 5 “gemelas” para después, sobre el diseño, el nivel de evidencia, los resultados, los sesgos y la aplicabilidad. Si el artículo tiene figuras, se suma una 6.ª sobre una imagen del trabajo (radiografía, resonancia…). Se suman a las diapositivas (pretest al principio, postest al final) con las respuestas en las notas.</p>` +
      (!E.ia ? '<div class="alert info">Primero hacé el análisis con IA: las preguntas se arman a partir de él.</div>'
        : !apiKey() ? '<div class="alert info">Requiere la clave de API. <button class="btn sm" id="btn-cuest-cfg">Configurar clave</button></div>'
        : selectorNivel() + `<button class="btn pri" id="btn-cuest">Generar pretest y postest</button>
           <div id="cuest-prog" class="hidden"><div class="spinner"></div> <span id="cuest-prog-txt">Armando las preguntas…</span> <button class="btn sm" id="btn-cuest-cancel">Cancelar</button></div>`);
    $('#btn-cuest')?.addEventListener('click', correrCuestionario);
    enlazarNivel();
    $('#btn-cuest-cfg')?.addEventListener('click', abrirConfig);
    return;
  }
  const ver = el.dataset.ver === '1';
  const TR = textoResaltado(E.articulo, c);
  const bloque = (k, titulo) => `<div><h3>${titulo}</h3><ol class="cuest">${c.preguntas.map((p, i) => {
    const q = p[k];
    const fq = q.figuraId ? (E.figuras || []).find((f) => f.id === q.figuraId && f.src) : null;
    return `<li><div class="cq">${q.vf ? '<span class="pill">V o F</span> ' : ''}${fq ? '<span class="pill">🩻 Imagen</span> ' : ''}${esc(q.enunciado)}</div>${fq ? `<button type="button" class="cfig" data-fig="${esc(fq.id)}" title="Ampliar"><img src="${esc(fq.src)}" alt="${esc(fq.etiqueta)}"><span>${esc(fq.etiqueta)}</span></button>` : ''}<ol class="cop${q.vf ? ' vf' : ''}" type="A">${q.opciones.map((o, j) => `<li class="${ver && j === q.correcta ? 'ok' : ''}">${esc(o)}</li>`).join('')}</ol>${ver ? `<div class="sub cexp"><b>${esc(letraCorrecta(q))}.</b> ${esc(q.explicacion)}</div>` : ''}${TR?.ubicadas.has(`fuente-${k}-${i + 1}`) ? `<button type="button" class="vfuente ${k}" data-fuente="fuente-${k}-${i + 1}">📍 Ver en el texto</button>` : q.cita && ver ? `<div class="sub cexp">Fuente: «${esc(q.cita)}»</div>` : ''}</li>`;
  }).join('')}</ol></div>`;
  el.innerHTML = intro + `<div class="row no-print" style="margin-bottom:6px">
      <label class="row sub" style="gap:6px"><input type="checkbox" id="cuest-ver" ${ver ? 'checked' : ''}> Mostrar respuestas</label>
    </div>
    <div class="grid2">${bloque('pre', 'Pretest')}${bloque('post', 'Postest')}</div>
    <div class="row no-print" style="margin-top:10px">
      <button class="btn" id="btn-cuest-copiar" type="button">Copiar preguntas</button>
      <button class="btn" id="btn-cuest-copiar-r" type="button">Copiar con respuestas</button>
      <button class="btn sm" id="btn-cuest-otra" type="button">Volver a generar</button>
    </div>
    <div class="row no-print" style="margin-top:8px;align-items:flex-end">${selectorNivel()}<span class="sub">Nivel de estas preguntas: <b>${esc(NIVELES_CUESTIONARIO[c.nivel || 'basico'] || '')}</b>. Para cambiarlo, elegí otro y tocá “Volver a generar”.</span></div>
    ${TR ? `<details class="fuentes"${el.dataset.fuentes === '1' ? ' open' : ''}><summary>Texto del artículo con las fuentes de las preguntas resaltadas (${TR.ubicadas.size} de ${c.preguntas.length * 2})</summary>
      <p class="sub"><mark class="fuente pre">Amarillo: pretest</mark> <mark class="fuente post">Verde: postest</mark> <mark class="fuente ambos">las dos</mark>. Tocá “📍 Ver en el texto” en una pregunta para ir a su frase. Si una pregunta no tiene marca, su cita no se encontró textual en el texto (con “Mostrar respuestas” ves la cita).</p>
      <div class="textofuente">${TR.html}</div></details>` : c.preguntas.some((p) => p.pre.cita) ? '<p class="sub">No hay texto del artículo guardado para resaltar las fuentes; con “Mostrar respuestas” ves la cita de cada pregunta.</p>' : ''}
    <div class="meet no-print" id="meet"></div>
    <p class="sub">Cada pregunta del postest evalúa el mismo tema que la del pretest con otra redacción, para comparar cuánto se aprendió. Revisá las preguntas antes de usarlas.</p>`;
  const det = $('details.fuentes', el);
  if (det) det.ontoggle = () => { el.dataset.fuentes = det.open ? '1' : ''; };
  $$('[data-fuente]', el).forEach((b) => b.onclick = () => {
    det.open = true; el.dataset.fuentes = '1';
    const m = document.getElementById(b.dataset.fuente)?.closest('mark');
    if (!m) return;
    m.scrollIntoView({ behavior: 'smooth', block: 'center' });
    m.classList.remove('destello'); void m.offsetWidth; m.classList.add('destello');
  });
  $('#cuest-ver').onchange = (e) => { el.dataset.ver = e.target.checked ? '1' : ''; renderCuestionario(); };
  const copiar = async (conRespuestas) => {
    try { await navigator.clipboard.writeText(cuestionarioTexto(c, { conRespuestas })); aviso('Preguntas copiadas al portapapeles.', 'ok'); setTimeout(() => aviso(''), 2500); }
    catch { aviso('No se pudo copiar al portapapeles.'); }
  };
  $('#btn-cuest-copiar').onclick = () => copiar(false);
  $('#btn-cuest-copiar-r').onclick = () => copiar(true);
  renderMeet();
  enlazarNivel();
  $('#btn-cuest-otra').onclick = () => { if (confirm('¿Reemplazar estas preguntas por otras nuevas?')) { E.cuestionario = null; renderCuestionario(); correrCuestionario(); } };
}

// ── Formularios de Google para el ateneo por Meet ─────────────────────────────
// El asistente (Apps Script instalado una vez como aplicación web en la cuenta
// del usuario) recibe las preguntas y crea los formularios. Su dirección y el
// código de seguridad se guardan cifrados en este dispositivo.
const LS_FORMS = 'evidencia.forms.c';
let FORMS = null; // { url, token }
async function formsConfig() {
  if (FORMS) return FORMS;
  try { const c = localStorage.getItem(LS_FORMS); FORMS = c ? JSON.parse(await Acceso.descifrar(JSON.parse(c))) : { url: '', token: '' }; } catch { FORMS = { url: '', token: '' }; }
  return FORMS;
}
async function formsGuardar(cfg) { FORMS = cfg; localStorage.setItem(LS_FORMS, JSON.stringify(await Acceso.cifrar(JSON.stringify(cfg)))); }
const urlAsistenteValida = (u) => /^https:\/\/script\.google\.com\/(a\/macros\/[^/]+\/|macros\/)s\/[\w-]+\/exec$/.test(u || '');
async function llamarAsistente(cuerpo) {
  const cfg = await formsConfig();
  let r;
  try { r = await fetch(cfg.url, { method: 'POST', body: JSON.stringify({ ...cuerpo, token: cfg.token }) }); }
  catch { throw new Error('No se pudo conectar con el asistente. Revisá que esté implementado como aplicación web con acceso “Cualquier usuario”.'); }
  const t = await r.text();
  let j;
  try { j = JSON.parse(t); } catch { throw new Error('El asistente no respondió bien. Revisá que la implementación sea “Aplicación web” con acceso “Cualquier usuario”.'); }
  // Un asistente de versión anterior no conoce la acción pedida e intenta crear formularios sin datos.
  if (!j.ok && cuerpo.accion === 'resultados' && /reading 'titulo'|undefined/i.test(j.error || '')) throw new Error('Tu asistente de Google es de una versión anterior y no sabe leer las respuestas. Actualizalo: tocá “Configurar el asistente” → “¿Ya lo tenés instalado? Actualizarlo” → “Copiar el código actualizado”; pegalo en tu proyecto de script.google.com en lugar del anterior, guardá y hacé “Implementar → Gestionar implementaciones → ✏️ → Nueva versión → Implementar”.');
  if (!j.ok) throw new Error(j.error || 'El asistente informó un error.');
  return j;
}

async function renderMeet() {
  const el = $('#meet');
  if (!el || !E?.cuestionario) return;
  const c = E.cuestionario, f = c.formularios;
  const cfg = await formsConfig();
  const listo = urlAsistenteValida(cfg.url);
  const enlace = (k, nombre) => `<div class="fenl"><b>${nombre}</b> <a href="${esc(f[k].enlace)}" target="_blank" rel="noopener">${esc(f[k].enlace.replace(/^https?:\/\//, ''))}</a>
    <button class="btn sm" type="button" data-copiar="${esc(f[k].enlace)}">Copiar enlace</button>
    <a class="btn sm" href="${esc(f[k].respuestas)}" target="_blank" rel="noopener">Ver respuestas en vivo</a></div>`;
  el.innerHTML = `<h3>Para el ateneo por Google Meet</h3>` + (f ? `
      <p class="sub">Formularios creados en tu Google Drive con estas preguntas. Pegá el enlace del pretest en el chat al comienzo y el del postest al final.</p>
      ${enlace('pre', 'Pretest')}${enlace('post', 'Postest')}
      <p class="sub">${f.hoja ? `<a href="${esc(f.hoja)}" target="_blank" rel="noopener">Hoja con las respuestas y la comparación pre/post</a> · ` : ''}<button class="btn sm" type="button" id="btn-forms-crear">Crear de nuevo</button></p>
      <p class="sub">Para que no vean las respuestas correctas del pretest al enviarlo: abrí el pretest para editar → <b>Configuración → Cuestionarios</b> → desmarcá “Respuestas correctas”.</p>
      <div id="resultados-ateneo">${resultadosHTML()}</div>`
    : listo ? `<p class="sub">Crea en tu Google Drive dos formularios (pretest y postest) con estas preguntas, la respuesta correcta y el puntaje, y una hoja que compara a cada participante.</p>
      <button class="btn pri" type="button" id="btn-forms-crear">Crear formularios en Google</button>
      <span id="forms-prog" class="hidden"><span class="spinner"></span> Creando los formularios… (unos 20 segundos)</span>`
    : `<p class="sub">Para crear los formularios de Google automáticamente con estas preguntas, primero instalá el asistente en tu cuenta de Google. Se hace <b>una sola vez</b> (unos 5 minutos, mejor desde la computadora).</p>
      <button class="btn pri" type="button" id="btn-forms-config">Instalar el asistente de Google</button>`)
    + (listo ? `<p class="sub"><button class="btn sm" type="button" id="btn-forms-config">Configurar el asistente</button></p>` : '');
  $$('[data-copiar]', el).forEach((b) => b.onclick = async () => {
    try { await navigator.clipboard.writeText(b.dataset.copiar); b.textContent = '¡Copiado!'; setTimeout(() => (b.textContent = 'Copiar enlace'), 1800); } catch { aviso('No se pudo copiar al portapapeles.'); }
  });
  $('#btn-forms-config', el)?.addEventListener('click', abrirForms);
  $('#btn-forms-crear', el)?.addEventListener('click', crearForms);
  enlazarResultados();
}

// ── Resultados del ateneo: evaluación del pretest y postest ───────────────────
const idForm = (u) => (/\/forms\/d\/([\w-]+)/.exec(u || '') || [])[1] || '';
function resultadosHTML() {
  const r = E?.cuestionario?.resultados;
  const boton = `<button class="btn ${r ? 'sm' : 'pri'}" type="button" id="btn-res-traer">${r ? 'Actualizar resultados' : '📊 Traer las respuestas y evaluar'}</button>`;
  if (!r) return `<h3>Resultados del ateneo</h3><p class="sub">Cuando hayan respondido, traé las respuestas de los formularios: la app las corrige, calcula cuánto mejoraron (por participante y por pregunta) y la IA redacta la evaluación y la conclusión. A la IA no se le mandan los nombres.</p>${boton}<span id="res-prog" class="hidden"> <span class="spinner"></span> <span id="res-prog-txt">Trayendo las respuestas…</span></span>`;
  const st = r.stats, ev = r.evaluacion;
  const pr = st.prueba;
  const barra = (v, cls) => `<div class="rbar ${cls}"><span style="width:${v == null ? 0 : Math.round(v * 100)}%"></span><b>${pct(v)}</b></div>`;
  const lista = (a) => a?.length ? `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  return `<h3>Resultados del ateneo</h3>
    <p class="sub">Respuestas al ${fechaCorta(r.fecha)}. ${boton} <button class="btn sm" type="button" id="btn-res-copiar">Copiar resultados</button></p>
    <div class="rcards">
      <div class="rcard"><div class="rnum">${st.nPre} / ${st.nPost}</div><div class="sub">respondieron pretest / postest<br>${st.nPares} hicieron los dos</div></div>
      <div class="rcard"><div class="rnum">${num(st.mediaPre)} → ${num(st.mediaPost)}</div><div class="sub">promedio de respuestas correctas (de ${st.nPreguntas})</div></div>
      <div class="rcard"><div class="rnum ${pr && pr.media > 0 ? 'ok' : ''}">${pr ? (pr.media >= 0 ? '+' : '') + num(pr.media) : '—'}</div><div class="sub">mejora por participante${pr ? `<br>IC 95 % ${num(pr.ic[0])} a ${num(pr.ic[1])} · ${fmtP(pr.p)}` : '<br>(se necesitan 2 o más que hayan hecho los dos)'}</div></div>
      <div class="rcard"><div class="rnum">${st.nPares ? `${st.mejoraron}·${st.igual}·${st.empeoraron}` : '—'}</div><div class="sub">mejoraron · igual · empeoraron${st.ganancia != null ? `<br>ganancia normalizada ${pct(st.ganancia)}` : ''}</div></div>
    </div>
    <table class="tabla rtabla"><thead><tr><th>Pregunta</th><th>Pretest</th><th>Postest</th><th></th></tr></thead><tbody>
      ${st.porPregunta.map((x) => `<tr><td><b>${x.i + 1}.</b> ${esc(x.tema)}${x.figura ? ' 🩻' : ''}</td><td>${barra(x.pre, 'pre')}</td><td>${barra(x.post, 'post')}</td><td><span class="pill ${ESTADO[x.estado][0]}">${ESTADO[x.estado][1]}</span></td></tr>`).join('')}
    </tbody></table>
    <details class="rpart"><summary>Puntaje de cada participante</summary><table class="tabla"><thead><tr><th>Participante</th><th>Pretest</th><th>Postest</th><th>Cambio</th></tr></thead><tbody>
      ${st.participantes.map((p) => `<tr><td>${esc(p.nombre)}</td><td>${p.pre ?? '—'}</td><td>${p.post ?? '—'}</td><td>${p.pre != null && p.post != null ? (p.post - p.pre > 0 ? '+' : '') + (p.post - p.pre) : '—'}</td></tr>`).join('')}
    </tbody></table></details>
    ${ev ? `<div class="reval"><h3>Evaluación</h3><p>${esc(ev.resumen)}</p>
      ${ev.interpretacion_estadistica ? `<div class="gl-int"><b>Cómo leer los números:</b> ${esc(ev.interpretacion_estadistica)}</div>` : ''}
      ${ev.logros?.length ? `<h4>Lo que se aprendió</h4>${lista(ev.logros)}` : ''}
      ${ev.a_reforzar?.length ? `<h4>Para reforzar</h4>${lista(ev.a_reforzar)}` : ''}
      ${ev.recomendaciones?.length ? `<h4>Para el próximo ateneo</h4>${lista(ev.recomendaciones)}` : ''}
      <div class="conclusion"><b>Conclusión:</b> ${esc(ev.conclusion)}</div>
      <p class="sub">Evaluación hecha por IA con los datos agregados (sin nombres): revisala antes de usarla.</p></div>`
    : apiKey() ? `<button class="btn pri" type="button" id="btn-res-ia">Evaluar con IA</button><span id="res-ia-prog" class="hidden"> <span class="spinner"></span> Redactando la evaluación…</span>` : '<p class="sub">Para la evaluación escrita con IA, cargá la clave de API en Configuración.</p>'}`;
}
function enlazarResultados() {
  $('#btn-res-traer')?.addEventListener('click', traerResultados);
  $('#btn-res-ia')?.addEventListener('click', () => evaluarAteneo(E));
  $('#btn-res-copiar')?.addEventListener('click', async () => {
    const r = E.cuestionario.resultados;
    try { await navigator.clipboard.writeText(enlazarMarkdown(resultadosMarkdown(r.stats, r.evaluacion), URL_GLOSARIO)); aviso('Resultados copiados al portapapeles.', 'ok'); setTimeout(() => aviso(''), 2500); }
    catch { aviso('No se pudo copiar al portapapeles.'); }
  });
}
function pintarResultados() { const el = $('#resultados-ateneo'); if (el) { el.innerHTML = resultadosHTML(); enlazarResultados(); } }
async function traerResultados() {
  const actual = E, c = actual.cuestionario, f = c.formularios;
  const prog = $('#res-prog'), b = $('#btn-res-traer');
  b.disabled = true; prog?.classList.remove('hidden');
  try {
    const r = await llamarAsistente({ accion: 'resultados', ids: { pre: idForm(f.pre.editar), post: idForm(f.post.editar) } });
    if (!(r.version >= 3) || !r.resultados) throw new Error('Tu asistente de Google es de una versión anterior y no sabe leer las respuestas. Actualizalo: “Configurar el asistente” → “¿Ya lo tenés instalado? Actualizarlo” → copiá el código, pegalo en tu proyecto y hacé “Gestionar implementaciones → Nueva versión”.');
    const datos = { pre: r.resultados.pre || [], post: r.resultados.post || [] };
    if (!datos.pre.length && !datos.post.length) throw new Error('Todavía no hay respuestas en los formularios.');
    const stats = calcular(c, datos);
    const previa = c.resultados;
    const mismas = previa && previa.stats.nPre === stats.nPre && previa.stats.nPost === stats.nPost && previa.stats.mediaPost === stats.mediaPost && previa.stats.mediaPre === stats.mediaPre;
    c.resultados = { fecha: new Date().toISOString(), stats, evaluacion: mismas ? previa.evaluacion : null };
    if (E !== actual) return;
    guardarHistorial();
    pintarResultados();
    if (!c.resultados.evaluacion && apiKey()) evaluarAteneo(actual);
  } catch (e) {
    if (E !== actual) return;
    b.disabled = false; prog?.classList.add('hidden');
    $('#resultados-ateneo').insertAdjacentHTML('beforeend', `<div class="alert danger">${esc(e.message || e)}</div>`);
  }
}
async function evaluarAteneo(actual) {
  const r = actual.cuestionario?.resultados;
  if (!r) return;
  $('#btn-res-ia')?.classList.add('hidden');
  $('#res-ia-prog')?.classList.remove('hidden');
  try {
    r.evaluacion = await conPantalla(() => evaluarResultados({ apiKey: apiKey(), modelo: localStorage.getItem(LS.modelo) || 'claude-opus-5-5', articulo: { titulo: actual.articulo.titulo }, datos: resumenParaIA(actual.cuestionario, r.stats) }));
    if (E !== actual) return;
    guardarHistorial();
    pintarResultados();
  } catch (e) {
    if (E !== actual) return;
    $('#res-ia-prog')?.classList.add('hidden');
    $('#btn-res-ia')?.classList.remove('hidden');
    $('#resultados-ateneo').insertAdjacentHTML('beforeend', `<div class="alert danger">${esc(mensajeError(e))}</div>`);
  }
}

async function crearForms() {
  if (E.cuestionario.formularios && !confirm('¿Crear otros dos formularios nuevos? Los anteriores quedan en tu Drive.')) return;
  const actual = E;
  const b = $('#btn-forms-crear');
  b.disabled = true;
  $('#forms-prog')?.classList.remove('hidden');
  try {
    const datos = datosFormularios(actual.cuestionario, actual.articulo.titulo, actual.figuras);
    const r = await llamarAsistente({ accion: 'crear', datos });
    actual.cuestionario.formularios = { pre: r.pre, post: r.post, hoja: r.hoja, fecha: new Date().toISOString() };
    if (E === actual) {
      await renderMeet(); guardarHistorial();
      if (!(r.version >= 2) && datos.preguntas.some((p) => p.pre.imagen || p.post.imagen)) $('#meet').insertAdjacentHTML('beforeend', '<div class="alert warn">Los formularios se crearon, pero sin la imagen de la pregunta con figura: tu asistente es de una versión anterior. Para que la próxima vez la imagen aparezca dentro del formulario, actualizalo: <b>Configurar el asistente → Copiar el código actualizado</b>. Mientras tanto, mostrá la figura en pantalla (la pregunta dice cuál es).</div>');
    }
  } catch (e) {
    if (E !== actual) return;
    b.disabled = false;
    $('#forms-prog')?.classList.add('hidden');
    $('#meet').insertAdjacentHTML('beforeend', `<div class="alert danger">${esc(e.message || e)}</div>`);
  }
}

async function abrirForms() {
  const cfg = await formsConfig();
  $('#forms-url').value = cfg.url || '';
  $('#forms-estado').textContent = '';
  $('#dlg-forms').showModal();
}
$('#forms-copiar').onclick = async () => {
  const cfg = await formsConfig();
  // código de seguridad nuevo en cada instalación: solo esta app puede usar el asistente
  const token = Array.from(crypto.getRandomValues(new Uint8Array(24)), (x) => x.toString(16).padStart(2, '0')).join('');
  await formsGuardar({ url: cfg.url, token });
  const codigo = scriptAsistente(token);
  try { await navigator.clipboard.writeText(codigo); $('#forms-estado').textContent = 'Código copiado. Seguí con el paso 2.'; }
  catch { descargar('asistente-formularios.gs.txt', codigo, 'text/plain'); $('#forms-estado').textContent = 'No se pudo copiar: lo descargué en un archivo de texto.'; }
};
$('#forms-actualizar').onclick = async () => {
  const cfg = await formsConfig();
  if (!cfg.token) { $('#forms-estado').textContent = 'Todavía no instalaste el asistente: seguí los pasos de arriba.'; return; }
  const codigo = scriptAsistente(cfg.token); // mismo código de seguridad: la dirección no cambia
  try { await navigator.clipboard.writeText(codigo); $('#forms-estado').textContent = 'Código actualizado copiado. Seguí los pasos para actualizar.'; }
  catch { descargar('asistente-formularios.gs.txt', codigo, 'text/plain'); $('#forms-estado').textContent = 'No se pudo copiar: lo descargué en un archivo de texto.'; }
};
$('#forms-guardar').onclick = async (e) => {
  e.preventDefault();
  const url = $('#forms-url').value.trim();
  const st = $('#forms-estado');
  if (!urlAsistenteValida(url)) { st.textContent = 'La dirección tiene que ser la de la aplicación web: empieza con https://script.google.com/ y termina en /exec.'; return; }
  const cfg = await formsConfig();
  if (!cfg.token) { st.textContent = 'Primero copiá el código del paso 1 e instalalo.'; return; }
  await formsGuardar({ url, token: cfg.token });
  st.textContent = 'Probando la conexión…';
  try {
    await llamarAsistente({ accion: 'probar' });
    st.textContent = '✓ Conectado. Ya podés crear los formularios desde cada lectura.';
    renderMeet();
    setTimeout(() => $('#dlg-forms').close(), 1500);
  } catch (err) { st.textContent = '✗ ' + (err.message || err); }
};

async function correrCuestionario() {
  const key = apiKey();
  if (!key) return abrirConfig();
  if (!E?.ia) return;
  const actual = E;
  $('#btn-cuest')?.classList.add('hidden');
  $('#cuest-prog')?.classList.remove('hidden');
  abortCuest = new AbortController();
  $('#btn-cuest-cancel').onclick = () => abortCuest?.abort();
  const t0 = Date.now();
  const tick = setInterval(() => { const t = $('#cuest-prog-txt'); if (t) t.textContent = `Armando las preguntas… ${Math.round((Date.now() - t0) / 1000)} s`; }, 1000);
  try {
    const c = await conPantalla(() => generarCuestionario({ apiKey: key, modelo: localStorage.getItem(LS.modelo) || 'claude-opus-5-5', articulo: actual.articulo, analisis: actual.ia.resultado, figuras: actual.figuras || [], nivel: nivelCuest(), signal: abortCuest.signal }));
    if (E !== actual) return;
    E.cuestionario = c;
    renderCuestionario();
    guardarHistorial();
  } catch (e) {
    if (E !== actual) return;
    renderCuestionario();
    $('#cuestionario').insertAdjacentHTML('beforeend', `<div class="alert danger">${esc(mensajeError(e))}</div>`);
  } finally {
    clearInterval(tick);
    abortCuest = null;
  }
}

function nombreModelo() {
  const m = localStorage.getItem(LS.modelo) || 'claude-opus-5-5';
  return { 'claude-opus-5-5': 'Claude Opus 5.5', 'claude-sonnet-5-5': 'Claude Sonnet 5.5' }[m] || m;
}

async function correrIA() {
  const key = apiKey();
  if (!key) return abrirConfig();
  const actual = E;
  $('#btn-ia')?.classList.add('hidden');
  $('#ia-prog')?.classList.remove('hidden');
  abortIA = new AbortController();
  $('#btn-ia-cancel').onclick = () => abortIA?.abort();
  const t0 = Date.now();
  const tick = setInterval(() => {
    const s = Math.round((Date.now() - t0) / 1000);
    const txt = $('#ia-prog-txt');
    if (txt && !txt.dataset.chars) txt.textContent = `Leyendo y analizando el artículo… ${s} s`;
  }, 1000);
  try {
    const res = await conPantalla(() => analizarConClaude({
      apiKey: key,
      modelo: localStorage.getItem(LS.modelo) || 'claude-opus-5-5',
      articulo: actual.articulo,
      pdfBase64: actual.pdfBase64,
      figuras: actual.figuras || [],
      plantillas: PLANTILLAS,
      plantillaSugerida: actual.lc.clave,
      signal: abortIA.signal,
      onProgreso: (n) => { const t = $('#ia-prog-txt'); if (t) { t.dataset.chars = n; t.textContent = `Redactando el informe… (${Math.round(n / 1000)} mil caracteres)`; } },
    }));
    if (E !== actual) return;
    E.ia = { ...res, lcClave: res.resultado.lectura_critica.plantilla };
    const r = res.resultado;
    // Sin texto local la detección automática es poco fiable: adoptar el diseño de la IA
    if (!actual.articulo.texto && !actual.articulo.resumen && DISENOS[r.diseno_id]) {
      E.disenoId = r.diseno_id;
      E.deteccion = { id: r.diseno_id, confianza: 'IA', razones: ['Diseño identificado por la IA al leer el PDF.'] };
      if (PREGUNTAS[r.tipo_pregunta]) E.pregunta = r.tipo_pregunta;
      E.grade = {};
      recalcularLista();
      E.lc = null;
      iniciarLectura();
      render();
    } else {
      aplicarIA();
      renderLectura();
      renderIA();
    }
    guardarHistorial();
    // Si no hay PMID, usar la consulta sugerida por la IA para los similares
    if (!E.articulo.pmid && res.resultado.consulta_pubmed) cargarSimilares(res.resultado.consulta_pubmed);
  } catch (e) {
    if (E !== actual) return;
    renderIA();
    $('#ia').insertAdjacentHTML('beforeend', `<div class="alert danger">${esc(mensajeError(e))}</div>`);
  } finally {
    clearInterval(tick);
    abortIA = null;
  }
}

// ---------------------------------------------------------------------------
// Artículos similares
// ---------------------------------------------------------------------------
const STOP = new Set('a an the of in on for and or with without to from by at as is are was were be been vs versus versus study trial patients patient clinical outcomes outcome results analysis comparison evaluation effect effects after before between among using use our new de la el los las del en y o con sin para por un una estudio pacientes resultados'.split(' '));

function consultaLocal(a) {
  if (a.mesh?.length) return a.mesh.slice(0, 4).map((m) => `"${m}"`).join(' AND ');
  const pal = norm(a.titulo).replace(/[^a-z0-9\- ]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w));
  return [...new Set(pal)].slice(0, 6).join(' ');
}

async function cargarSimilares(consultaIA) {
  const actual = E;
  E.similares = { cargando: true, items: [], origen: '' };
  renderSimilares();
  try {
    let pmid = E.articulo.pmid;
    if (!pmid && E.articulo.doi) pmid = await pmidDesdeDOI(E.articulo.doi).catch(() => '');
    let items, origen;
    if (pmid && !consultaIA) {
      items = await similaresPubMed(pmid);
      origen = 'Algoritmo “Artículos similares” de PubMed';
    } else {
      const q = consultaIA || consultaLocal(E.articulo);
      if (consultaIA) {
        items = await buscarPubMed(q).catch(() => []);
        if (!items.length) items = await similaresPorConsulta(q);
        origen = `Búsqueda sugerida por la IA: ${q}`;
      } else {
        items = await similaresPorConsulta(q);
        origen = `Búsqueda por palabras clave del título: ${q}`;
      }
    }
    if (E !== actual) return;
    items.forEach((x, i) => {
      x.rank = i;
      const det = detectarDiseno({ pubTypes: x.pubTypes, titulo: x.titulo });
      x.disenoId = det.id;
      x.nivel = niveles(det.id, detectarPregunta(det.id, '', x.titulo));
    });
    E.similares = { cargando: false, items: items.filter((x) => x.titulo && norm(x.titulo) !== norm(E.articulo.titulo)), origen };
  } catch (e) {
    if (E !== actual) return;
    E.similares = { cargando: false, items: [], origen: '', error: e.message };
  }
  renderSimilares();
}

const FILTROS = {
  todos: ['Todos', () => true],
  rs: ['Revisiones sistemáticas', (x) => ['sr', 'sr_ma_rct'].includes(x.disenoId)],
  eca: ['Ensayos aleatorizados', (x) => x.disenoId === 'rct'],
  guia: ['Guías', (x) => x.disenoId === 'guideline'],
  obs: ['Observacionales', (x) => ['cohort_prosp', 'cohort_retro', 'case_control', 'cross_sectional', 'case_series', 'diag_accuracy', 'prognostic_model', 'nonrand_trial'].includes(x.disenoId)],
};
const ORDEN_NIVEL = { sr_ma_rct: 0, guideline: 1, rct: 2, sr: 3, diag_accuracy: 4, prognostic_model: 5, cohort_prosp: 6, nonrand_trial: 7, cohort_retro: 8, case_control: 9, cross_sectional: 10, case_series: 11, econ: 12, qualitative: 13, narrative_review: 14, case_report: 15, animal: 16, expert_opinion: 17, protocol: 18, qi: 19 };

function renderSimilares() {
  const el = $('#similares');
  const S = E.similares;
  if (!S) { el.innerHTML = ''; return; }
  if (S.cargando) { el.innerHTML = '<h2>Artículos similares</h2><div class="row"><div class="spinner"></div><span class="sub">Buscando…</span></div>'; return; }
  let items = S.items.filter(FILTROS[E.filtro][1]);
  if (E.orden === 'nivel') items = [...items].sort((a, b) => (ORDEN_NIVEL[a.disenoId] ?? 99) - (ORDEN_NIVEL[b.disenoId] ?? 99) || a.rank - b.rank);
  if (E.orden === 'anio') items = [...items].sort((a, b) => (+b.anio || 0) - (+a.anio || 0));
  el.innerHTML = `
    <h2>Artículos similares</h2>
    ${S.error ? `<div class="alert danger">No se pudieron obtener artículos similares: ${esc(S.error)}</div>` : ''}
    <div class="sub">${esc(S.origen)}</div>
    <div class="row chips">
      ${Object.entries(FILTROS).map(([k, [t, f]]) => `<button class="chip ${E.filtro === k ? 'on' : ''}" data-f="${k}">${t} (${S.items.filter(f).length})</button>`).join('')}
      <select class="i sm" id="orden"><option value="relevancia" ${E.orden === 'relevancia' ? 'selected' : ''}>Ordenar por relevancia</option><option value="nivel" ${E.orden === 'nivel' ? 'selected' : ''}>Ordenar por nivel de evidencia</option><option value="anio" ${E.orden === 'anio' ? 'selected' : ''}>Más recientes primero</option></select>
    </div>
    <form class="row" id="form-buscar-sim"><input class="i grow" id="q-sim" placeholder="Refinar búsqueda en PubMed (p. ej.: carpal tunnel release AND randomized)"><button class="btn">Buscar</button></form>
    <ul class="list sim">${items.slice(0, 40).map((x) => `
      <li>
        <div class="nv-mini j${esc(String(x.nivel.jbjs).replace(/[^IV].*/, ''))}" data-nivel="${esc(tituloNivel(String(x.nivel.jbjs).replace(/[^IV].*/, ''), String(x.nivel.cebm || '').match(/[1-5]/)?.[0]) + ' Estimado por el tipo de publicación.')}" tabindex="0">${esc(String(x.nivel.jbjs).split('-')[0])}</div>
        <div class="grow">
          <div class="name">${esc(x.titulo)}</div>
          <div class="sub">${esc(x.autores)} · <em>${esc(x.revista)}</em> ${esc(x.anio)}</div>
          <div class="sub"><span class="pill gris">${esc(DISENOS[x.disenoId].nombre)}</span> CEBM ${esc(x.nivel.cebm)}</div>
        </div>
        <div class="acciones">
          ${x.pmid ? `<a class="btn sm" href="https://pubmed.ncbi.nlm.nih.gov/${esc(x.pmid)}/" target="_blank" rel="noopener">PubMed</a>` : x.doi ? `<a class="btn sm" href="https://doi.org/${esc(x.doi)}" target="_blank" rel="noopener">DOI</a>` : ''}
          <button class="btn sm pri" data-an="${esc(x.pmid ? x.pmid : x.doi)}">Analizar</button>
        </div>
      </li>`).join('') || '<li class="sub">Sin resultados para este filtro.</li>'}</ul>
    <div class="row no-print" style="justify-content:flex-end"><span class="sub">Exportar este artículo y los similares mostrados a ResearchRabbit:</span>
      <button class="btn sm" id="sim-bib" type="button">BibTeX</button><button class="btn sm pri" id="sim-ris" type="button">RIS</button></div>
    <p class="sub">El nivel de cada resultado es una estimación según el tipo de publicación indexado; analizalo para confirmarlo.</p>`;
  const lote = () => [articuloExportable(), ...items.slice(0, 40).map((x) => ({ ...x, disenoNombre: DISENOS[x.disenoId].nombre }))];
  $('#sim-ris').onclick = () => descargar('similares-' + nombreArchivo(E.articulo.titulo) + '.ris', aRIS(lote()), 'application/x-research-info-systems');
  $('#sim-bib').onclick = () => descargar('similares-' + nombreArchivo(E.articulo.titulo) + '.bib', aBibTeX(lote()), 'application/x-bibtex');
  $$('#similares .chip').forEach((b) => b.onclick = () => { E.filtro = b.dataset.f; renderSimilares(); });
  $('#orden').onchange = (e) => { E.orden = e.target.value; renderSimilares(); };
  $$('#similares [data-an]').forEach((b) => b.onclick = () => { $('#in-id').value = b.dataset.an; desdeIdentificador(b.dataset.an); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  $('#form-buscar-sim').onsubmit = async (e) => {
    e.preventDefault();
    const q = $('#q-sim').value.trim();
    if (!q) return;
    const actual = E;
    E.similares = { cargando: true, items: [] };
    renderSimilares();
    try {
      const items = await buscarPubMed(q);
      items.forEach((x, i) => { x.rank = i; const d = detectarDiseno({ pubTypes: x.pubTypes, titulo: x.titulo }); x.disenoId = d.id; x.nivel = niveles(d.id, detectarPregunta(d.id, '', x.titulo)); });
      if (E === actual) E.similares = { cargando: false, items, origen: 'Búsqueda en PubMed: ' + q };
    } catch (err) { if (E === actual) E.similares = { cargando: false, items: [], error: err.message }; }
    renderSimilares();
  };
}

// ---------------------------------------------------------------------------
// Informe, historial y configuración
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Mantener la pantalla encendida mientras la IA trabaja
// ---------------------------------------------------------------------------
// En el iPad, si la pantalla se apaga el navegador congela la pestaña y el
// pedido a la IA se pierde. Mientras haya una tarea en curso pedimos al
// navegador que no apague la pantalla (Wake Lock). Si el navegador no lo
// permite, todo sigue funcionando igual: solo hay que dejar la pantalla prendida.
let wakeLock = null, tareasIA = 0;
async function pedirWakeLock() {
  if (wakeLock || tareasIA <= 0 || document.visibilityState !== 'visible') return;
  try {
    wakeLock = await navigator.wakeLock?.request('screen') || null;
    wakeLock?.addEventListener?.('release', () => { wakeLock = null; });
  } catch { wakeLock = null; } // el navegador no lo permite
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pedirWakeLock(); });
// Envuelve una tarea larga de IA: pantalla encendida mientras dura.
async function conPantalla(fn) {
  tareasIA++;
  pedirWakeLock();
  try { return await fn(); }
  finally {
    if (--tareasIA <= 0) { tareasIA = 0; try { await wakeLock?.release(); } catch { /* ya liberado */ } wakeLock = null; }
  }
}
const AVISO_PANTALLA = 'Dejá esta pestaña abierta: el análisis lo hace tu dispositivo, así que si la cerrás se interrumpe. La pantalla se mantiene encendida sola mientras dura.';

// En el informe, cada término técnico enlaza a su definición en el diccionario publicado.
const URL_GLOSARIO = 'https://cirugiademanosalta.com/evidencia/glosario.html';
function informeTexto() { return enlazarMarkdown(informeMarkdown(E), URL_GLOSARIO); }

// Términos técnicos de las secciones de análisis subrayados, con su definición al tocarlos.
{
  const SECCIONES = ['#nivel', '#lectura', '#lista', '#alertas', '#grade', '#ia', '#cuestionario'];
  let pendiente = false;
  const obs = new MutationObserver(() => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => {
      pendiente = false;
      obs.disconnect();
      try { SECCIONES.forEach((sel) => enlazarEn($(sel))); } catch (e) { console.warn('enlaces al diccionario', e); }
      obs.observe($('#resultado'), { childList: true, subtree: true });
    });
  });
  obs.observe($('#resultado'), { childList: true, subtree: true });
}

$('#btn-diapos').onclick = async (ev) => {
  const b = ev.currentTarget;
  b.disabled = true;
  const txt = b.textContent;
  b.textContent = 'Armando diapositivas…';
  try {
    const items = (E.similares?.items || []).slice();
    // Para seguir leyendo: priorizar los de mayor nivel de evidencia
    items.sort((x, y) => (ORDEN_NIVEL[x.disenoId] ?? 99) - (ORDEN_NIVEL[y.disenoId] ?? 99) || x.rank - y.rank);
    await generarPresentacion(E, { similares: items });
  } catch (e) { aviso('No se pudo generar la presentación: ' + (e.message || e)); }
  finally { b.disabled = false; b.textContent = txt; }
};
$('#btn-notebook').onclick = () => descargar('lectura-critica-' + nombreArchivo(E.articulo.titulo) + '.md', enlazarMarkdown(informeMarkdown(E, { instrucciones: true }), URL_GLOSARIO), 'text/markdown');

$('#btn-imprimir').onclick = () => window.print();
$('#btn-copiar').onclick = async () => {
  try { await navigator.clipboard.writeText(informeTexto()); aviso('Informe copiado al portapapeles.', 'ok'); setTimeout(() => aviso(''), 2500); }
  catch { aviso('No se pudo copiar al portapapeles.'); }
};

// ---------------------------------------------------------------------------
// Mis lecturas: biblioteca guardada en el dispositivo
// ---------------------------------------------------------------------------
let tGuardar = null, pendiente = null;
// Guarda el análisis actual (con una pequeña espera para no guardar en cada tecla).
function guardarHistorial() {
  if (!E) return;
  clearTimeout(tGuardar);
  pendiente = E;
  tGuardar = setTimeout(guardarAhora, 400);
}
async function guardarAhora() {
  clearTimeout(tGuardar);
  const estado = pendiente;
  pendiente = null;
  if (!estado) return;
  try { await Biblio.guardar(estado); } catch (e) { console.warn('No se pudo guardar la lectura', e); }
  renderBiblioteca();
}
// En iPad la pestaña puede cerrarse en cualquier momento: guardar al ocultarse.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') guardarAhora(); });
window.addEventListener('pagehide', () => guardarAhora());

const BIB = { busqueda: '', lista: [], comparar: false, elegidas: [] };
const COLOR_J = { I: 'jI', II: 'jII', III: 'jIII', IV: 'jIV', V: 'jV' };
// Qué dice el recuadro del nivel al pasarle el mouse por encima: qué escala es,
// qué significa ese número y si el estudio es clínico o preclínico.
const JBJS_QUE = {
  I: 'ensayo clínico aleatorizado de alta calidad, o revisión sistemática de ensayos así',
  II: 'ensayo aleatorizado de menor calidad, o estudio de cohorte prospectivo',
  III: 'estudio de cohorte retrospectivo, o de casos y controles',
  IV: 'serie de casos, sin grupo de comparación',
  V: 'opinión de expertos o reporte de un caso',
};
const CEBM_QUE = {
  1: 'revisión sistemática de los mejores diseños',
  2: 'un estudio individual del mejor diseño para esa pregunta',
  3: 'estudio controlado no aleatorizado o de cohorte',
  4: 'serie de casos, casos y controles, o controles históricos',
  5: 'razonamiento a partir de mecanismos: estudios de laboratorio, en animales o en modelos, u opinión',
};
// Un cuadrito de aclaración que sale del recuadro del nivel, en vez de empujar
// el texto de la fila. Sirve con el mouse encima y también al tocarlo.
let globoEl = null, globoDe = null;
function cerrarGlobo() { globoEl?.remove(); globoEl = null; globoDe = null; }
function mostrarGlobo(el, texto) {
  cerrarGlobo();
  if (!texto) return;
  globoDe = el;
  globoEl = document.createElement('div');
  globoEl.className = 'globo';
  globoEl.setAttribute('role', 'tooltip');
  globoEl.textContent = texto;
  document.body.appendChild(globoEl);
  const r = el.getBoundingClientRect(), margen = 8;
  // Sale por abajo y a la derecha del número, con la flechita apuntándolo: así
  // no tapa ni ese número ni el de la fila de abajo, que están todos a la izquierda.
  const aDerecha = innerWidth - (r.right + 6) - margen >= 220;
  let x = aDerecha ? r.right + 6 : margen;
  globoEl.style.maxWidth = `${Math.min(320, innerWidth - x - margen)}px`;
  const g = globoEl.getBoundingClientRect();
  let y = r.bottom + (aDerecha ? 2 : 10), arriba = false;
  if (y + g.height > innerHeight - margen && r.top - g.height - 10 > margen) { y = r.top - g.height - (aDerecha ? 2 : 10); arriba = true; }
  globoEl.classList.toggle('arriba', arriba);
  globoEl.classList.toggle('lado', aDerecha);
  globoEl.style.left = `${Math.round(x)}px`;
  globoEl.style.top = `${Math.round(y)}px`;
  // La flechita apunta al número: desde el costado izquierdo cuando el globo
  // sale a la derecha, o desde arriba cuando sale justo debajo.
  if (aDerecha) globoEl.style.setProperty('--flechaY', `${Math.round(Math.max(12, Math.min(r.top + r.height / 2 - y, g.height - 12)))}px`);
  else {
    const centro = r.left + r.width / 2 - x;
    globoEl.style.setProperty('--flecha', `${Math.round(Math.max(14, Math.min(centro, g.width - 14)))}px`);
  }
}

document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const el = e.target.closest?.('.nv-mini[data-nivel]');
  if (el && el !== globoDe) mostrarGlobo(el, el.dataset.nivel);
  else if (!el && globoEl && !globoEl.dataset.fijo) cerrarGlobo();
});
document.addEventListener('click', (e) => {
  const el = e.target.closest?.('.nv-mini[data-nivel]');
  if (!el) { cerrarGlobo(); return; }
  e.stopPropagation();
  // Con el mouse, el globo ya está abierto por el "pasar por encima": el clic
  // lo deja fijo, y recién el segundo clic lo cierra.
  if (globoDe === el && globoEl?.dataset.fijo) { cerrarGlobo(); return; }
  if (globoDe !== el) mostrarGlobo(el, el.dataset.nivel);
  if (globoEl) globoEl.dataset.fijo = '1';
}, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarGlobo(); });
addEventListener('scroll', cerrarGlobo, true);
addEventListener('resize', cerrarGlobo);

function tituloNivel(j, c) {
  if (j) return `Nivel de evidencia JBJS ${j} (estudio clínico, hecho en pacientes): ${JBJS_QUE[j] || 'nivel clínico asignado por el diseño'}. Cuanto más bajo el número, más fuerte la evidencia: va de I a V.`;
  if (c) return `Nivel de evidencia Oxford CEBM ${c} (estudio preclínico: de laboratorio, en animales o en modelos, no en pacientes): ${CEBM_QUE[c] || ''} No tiene nivel JBJS, porque esa escala es solo para estudios hechos en pacientes.`;
  return 'Sin nivel de evidencia asignado: falta el diseño o el tipo de publicación del estudio.';
}
const fechaCorta = (f) => new Date(f).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });

// Barra de "elegí dos lecturas": se muestra arriba y abajo de la lista, para
// que esté a la vista se haya tocado el botón donde se haya tocado.
function barraComparar(abajo) {
  if (!BIB.comparar) return '';
  const el = (i) => {
    const x = BIB.lista.find((y) => y.id === BIB.elegidas[i]);
    return `<div class="cmp-slot ${x ? 'ok' : ''}"><span class="cmp-tag ${i ? 'b' : 'a'}">${i ? 'B' : 'A'}</span> ${x ? esc(x.articulo?.titulo || 'Sin título') : '<i>tocá una lectura de la lista</i>'}</div>`;
  };
  const listo = BIB.elegidas.length === 2;
  return `<div class="alert info no-print cmp-barra"${abajo ? ' id="cmp-barra-abajo"' : ''}>
    <b>Comparar dos estudios.</b> Tocá dos lecturas de la lista; volvé a tocarlas para desmarcarlas.
    <div class="cmp-slots">${el(0)}${el(1)}</div>
    <div class="row" style="margin-top:8px"><button class="btn sm pri" type="button" data-cmp-ir ${listo ? '' : 'disabled'}>${listo ? 'Comparar las dos elegidas' : `Elegí ${2 - BIB.elegidas.length} más`}</button>
    <button class="btn sm" type="button" data-cmp-no>Cancelar</button></div></div>`;
}

async function renderBiblioteca() {
  const el = $('#biblioteca');
  BIB.lista = await Biblio.listar();
  const nBloq = await Biblio.bloqueadas().catch(() => 0);
  const q = norm(BIB.busqueda.trim());
  const vis = q ? BIB.lista.filter((x) => norm([x.articulo?.titulo, x.articulo?.autores, x.articulo?.revista, x.articulo?.anio, DISENOS[x.disenoId]?.nombre, x.lc?.conclusion].join(' ')).includes(q)) : BIB.lista;
  const n = BIB.lista.length;
  const fila = (x) => {
    const f = resumenFila(x), j = String(f.jbjs || '').replace(/[^IV].*/, '');
    // Sin nivel JBJS (estudios de laboratorio o en animales) se muestra el
    // nivel Oxford CEBM, en vez de un guion que parece un dato que falta.
    const c = (String(f.cebm || '').match(/[1-5]/) || [''])[0];
    const nv = { txt: j || c || '—', cls: j ? COLOR_J[j] || '' : c ? 'jC' : '', tit: tituloNivel(j, c) };
    return `<li data-id="${esc(x.id)}" tabindex="0" role="button" style="cursor:pointer" class="${BIB.comparar && BIB.elegidas.includes(x.id) ? 'elegida' : ''}">
      <div class="nv-mini ${nv.cls}" data-nivel="${esc(nv.tit)}" tabindex="0" role="img" aria-label="${esc(nv.tit)}">${esc(nv.txt)}</div>
      <div class="grow"><div class="name">${esc(x.articulo?.titulo || 'Sin título')}</div>
      <div class="sub">${esc([x.articulo?.revista, x.articulo?.anio].filter(Boolean).join(' '))} · ${esc(f.diseno)} · CEBM ${esc(f.cebm)}${f.validez && f.validez !== '—' ? ' · validez ' + esc(String(f.validez).toLowerCase()) : ''}${x.ia ? ' · <span class="pill">IA</span>' : ''}${x.lc?.conclusion ? ' · <span class="pill ok">con conclusión</span>' : ''}</div>
      <div class="sub">Guardada el ${fechaCorta(x.actualizado || x.fecha)}</div></div>
      ${BIB.comparar ? `<input type="checkbox" class="bib-elegir" data-elegir="${esc(x.id)}" ${BIB.elegidas.includes(x.id) ? 'checked' : ''} aria-label="Elegir para comparar">` : `<button class="btn sm danger" data-del="${esc(x.id)}" type="button" title="Eliminar" aria-label="Eliminar">✕</button>`}</li>`;
  };
  el.innerHTML = `
    <h2>Mis lecturas${n ? ` <span class="pill">${n}</span>` : ''}</h2>
    ${nBloq ? `<div class="alert info">Hay <b>${nBloq} lectura${nBloq > 1 ? 's' : ''} guardada${nBloq > 1 ? 's' : ''} con tu clave anterior</b>: no se borr${nBloq > 1 ? 'aron' : 'ó'}, pero no se ${nBloq > 1 ? 'pueden' : 'puede'} abrir con la clave nueva. <button class="btn sm pri" type="button" id="bib-recuperar">Recuperar con la clave anterior</button></div>` : ''}
    <p class="sub" style="margin:0 0 10px">Cada análisis se guarda solo en este dispositivo, con tus respuestas, tu conclusión, el análisis con IA y el PDF, para reabrirlo cuando quieras. Para no perderlas o pasarlas a otro dispositivo, hacé una <b>copia de seguridad</b> y guardala en Archivos, iCloud o Drive.</p>
    ${n > 3 ? `<input class="i" id="bib-buscar" type="search" placeholder="Buscar por título, autor, revista, diseño o tu conclusión…" value="${esc(BIB.busqueda)}">` : ''}
${barraComparar()}
    <ul class="list" id="bib-lista">${vis.length ? vis.map(fila).join('') : `<li class="sub">${n ? 'Ninguna lectura coincide con la búsqueda.' : 'Todavía no analizaste artículos. Cuando analices uno, va a aparecer acá.'}</li>`}</ul>
    <div class="row" style="margin-top:12px">
      ${n ? `<button class="btn sm pri" id="bib-dossier" type="button" title="Las lecturas mostradas en un solo documento, ordenadas por nivel de evidencia">Dossier para NotebookLM${q ? ' (filtradas)' : ''}</button>
      <button class="btn sm" id="bib-exportar" type="button">Copia de seguridad</button>` : ''}
      <label class="btn sm" style="cursor:pointer">Restaurar copia<input type="file" id="bib-importar" accept=".json,application/json" hidden></label>
      ${n >= 2 && !BIB.comparar ? `<button class="btn sm" id="bib-comparar" type="button" title="La IA compara dos lecturas guardadas: en qué difieren y por qué sus resultados coinciden o parecen opuestos">Comparar dos estudios</button>` : ''}
    </div>
    ${BIB.comparar ? barraComparar(true) : ''}
    <div class="row" style="margin-top:12px">
      <button class="btn sm" id="bib-ateneo" type="button" title="Si perdiste la lectura, la arma de nuevo con las preguntas y las respuestas de los formularios">Recuperar un ateneo desde sus formularios</button>
    </div>`;
  $('#bib-recuperar')?.addEventListener('click', recuperarAnteriores);
  $('#bib-ateneo').onclick = recuperarAteneo;
  const b = $('#bib-buscar');
  if (b) b.oninput = (e) => {
    BIB.busqueda = e.target.value;
    const pos = e.target.selectionStart;
    renderBiblioteca().then(() => { const nb = $('#bib-buscar'); if (nb) { nb.focus(); nb.setSelectionRange(pos, pos); } });
  };
  $('#bib-comparar')?.addEventListener('click', () => { BIB.comparar = true; BIB.elegidas = []; renderBiblioteca().then(() => $('.cmp-barra')?.scrollIntoView({ behavior: 'smooth', block: 'center' })); });
  $$('#biblioteca [data-cmp-no]').forEach((b) => b.onclick = () => { BIB.comparar = false; BIB.elegidas = []; renderBiblioteca(); });
  $$('#biblioteca [data-cmp-ir]').forEach((b) => b.onclick = () => compararElegidas());
  $$('#bib-lista li[data-id]').forEach((li) => {
    li.onclick = (e) => {
      if (e.target.closest('.nv-mini')) return; // lo maneja el globo de aclaración
      if (BIB.comparar) {
        const id = li.dataset.id, i = BIB.elegidas.indexOf(id);
        if (i >= 0) BIB.elegidas.splice(i, 1); else { BIB.elegidas.push(id); if (BIB.elegidas.length > 2) BIB.elegidas.shift(); }
        renderBiblioteca();
        return;
      }
      if (!e.target.closest('[data-del]')) abrirLectura(li.dataset.id);
    };
    li.onkeydown = (e) => { if (e.key === 'Enter') li.onclick(e); };
  });
  $$('#bib-lista [data-del]').forEach((bt) => bt.onclick = async () => {
    const x = BIB.lista.find((y) => y.id === bt.dataset.del);
    if (!confirm(`¿Eliminar la lectura de “${x?.articulo?.titulo || ''}”? No se puede deshacer.`)) return;
    await Biblio.borrar(bt.dataset.del);
    renderBiblioteca();
  });
  if ($('#bib-dossier')) $('#bib-dossier').onclick = async () => {
    const tema = (prompt('Tema del dossier (opcional), p. ej.: "Impactación cubital"', BIB.busqueda) || '').trim();
    await guardarAhora();
    const ids = new Set(vis.map((x) => x.id));
    const lista = (await Biblio.listar()).filter((x) => ids.has(x.id));
    descargar('dossier-' + (nombreArchivo(tema) || 'evidencia') + '.md', dossierMarkdown(lista, tema), 'text/markdown');
  };
  if ($('#bib-exportar')) $('#bib-exportar').onclick = async () => {
    await guardarAhora();
    descargar(`lecturas-criticas-${new Date().toISOString().slice(0, 10)}.json`, await Biblio.exportar(), 'application/json');
  };
  $('#bib-importar').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const r = await Biblio.importar(await f.text());
      aviso(`Copia restaurada: ${r.nuevas} lectura(s) nueva(s)${r.actualizadas ? ` y ${r.actualizadas} actualizada(s)` : ''}.`, 'ok');
    } catch (err) { aviso(err.message); }
    renderBiblioteca();
  };
}

// ── Comparar dos estudios ─────────────────────────────────────────────────────
const LS_COMP = 'evidencia.comparaciones.c';
let COMPS = null;
async function comparaciones() {
  if (COMPS) return COMPS;
  try { const c = localStorage.getItem(LS_COMP); COMPS = c ? JSON.parse(await Acceso.descifrar(JSON.parse(c))) : []; } catch { COMPS = []; }
  return COMPS;
}
async function guardarComparaciones() {
  while (COMPS.length > 30) COMPS.pop();
  try { localStorage.setItem(LS_COMP, JSON.stringify(await Acceso.cifrar(JSON.stringify(COMPS)))); }
  catch { COMPS.pop(); try { localStorage.setItem(LS_COMP, JSON.stringify(await Acceso.cifrar(JSON.stringify(COMPS)))); } catch { /* sin espacio */ } }
}
const citaCorta = (a) => [String(a.autores || '').split(/[,;]/)[0].trim() + (/[,;]/.test(a.autores || '') ? ' et al.' : ''), a.revista, a.anio].filter(Boolean).join(' · ');
function paraComparar(x) {
  const a = x.articulo, ia = x.ia?.resultado, f = resumenFila(x);
  return {
    titulo: a.titulo, autores: a.autores, revista: a.revista, anio: a.anio, doi: a.doi || '',
    diseno: f.diseno, nivel_cebm: f.cebm, nivel_jbjs: f.jbjs, validez: f.validez, certeza_grade: f.grade,
    tipo_de_publicacion: (a.pubTypes || []).join(', '),
    datos_extraidos: x.datos || null,
    resumen_del_articulo: a.resumen || '',
    analisis_critico: ia ? {
      pico: ia.pico, resumen: ia.resumen, resultados_clave: ia.resultados_clave, estadistica: ia.estadistica,
      riesgo_sesgo: ia.riesgo_sesgo || null, grade: ia.grade || null, guia_reporte: ia.guia_reporte || null,
      fortalezas: ia.fortalezas, limitaciones: ia.limitaciones, alertas: ia.alertas,
      aplicabilidad_clinica: ia.aplicabilidad_clinica, conclusion: ia.conclusion,
      lectura_critica: ia.lectura_critica || null, figuras_clave: ia.figuras_clave || null,
    } : null,
    figuras: (x.figuras || []).map((f) => ({ etiqueta: f.etiqueta, leyenda: f.leyenda })).filter((f) => f.leyenda),
    conclusion_del_lector: x.lc?.conclusion || '',
    texto_completo: (a.texto || '').slice(0, 150000),
  };
}
// Qué tiene cargado cada lectura, para ver de dónde sale la comparación.
function queTiene(x) {
  const t = (x.articulo?.texto || '').trim().length;
  const partes = [
    t ? `texto completo (${Math.round(t / 1000)} mil caracteres)` : 'sin texto completo',
    (x.articulo?.resumen || '').trim() ? 'resumen' : 'sin resumen',
    x.ia?.resultado ? 'análisis con IA' : 'sin análisis con IA',
  ];
  if (x.figuras?.length) partes.push(`${x.figuras.length} figuras`);
  return esc('Aporta: ' + partes.join(' · ') + '.');
}

let abortCmp = null;
async function compararElegidas() {
  const el = $('#comparacion');
  const fallo = (msg, detalle) => {
    el.classList.remove('hidden');
    el.innerHTML = `<h2>Comparación de dos estudios</h2><div class="alert danger"><b>No se pudo comparar.</b> ${esc(msg)}</div>
      ${detalle ? `<details class="sub"><summary>Detalle técnico (para pasármelo si no se entiende)</summary><pre style="white-space:pre-wrap">${esc(detalle)}</pre></details>` : ''}
      <div class="row no-print"><button class="btn sm" type="button" id="cmp-cerrar-err">Cerrar</button></div>`;
    $('#cmp-cerrar-err').onclick = () => { el.innerHTML = ''; el.classList.add('hidden'); listaComparaciones(); };
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    listaComparaciones();
  };
  try {
    if (BIB.elegidas.length !== 2) { aviso('Elegí dos lecturas para comparar.'); return; }
    const [ia, ib] = BIB.elegidas;
    if (!apiKey()) {
      BIB.comparar = false; BIB.elegidas = [];
      renderBiblioteca();
      fallo('Para comparar con IA hace falta la clave de API. Cargala en Configuración, arriba a la derecha, y volvé a intentarlo.');
      abrirConfig();
      return;
    }
    BIB.comparar = false; BIB.elegidas = [];
    renderBiblioteca();
    const [xa, xb] = await Promise.all([Biblio.obtener(ia), Biblio.obtener(ib)]);
    if (!xa || !xb) { fallo('No se pudieron abrir las dos lecturas elegidas.'); return; }
    const ref = (x) => ({ id: x.id, titulo: x.articulo.titulo, cita: citaCorta(x.articulo), doi: x.articulo.doi || '', diseno: resumenFila(x).diseno });
    const sinTexto = [xa, xb].filter((x) => !(x.articulo.texto || '').trim()).map((x) => x.articulo.titulo);
    el.classList.remove('hidden');
    el.innerHTML = `<h2>Comparación de dos estudios</h2>
      <div class="cmp-ab"><div><span class="cmp-tag a">A</span> ${esc(xa.articulo.titulo)}<div class="sub">${queTiene(xa)}</div></div><div><span class="cmp-tag b">B</span> ${esc(xb.articulo.titulo)}<div class="sub">${queTiene(xb)}</div></div></div>
      ${sinTexto.length ? `<div class="alert warn">Sin el texto completo de ${sinTexto.length === 2 ? 'los dos artículos' : '“' + esc(sinTexto[0]) + '”'}: la comparación se va a hacer con el resumen y el análisis crítico, así que va a tener menos detalle. Para la mejor comparación, reabrí esa lectura, subí el PDF y volvé a analizarla.</div>` : ''}
      <p><span class="spinner"></span> <span id="cmp-prog">Leyendo los dos estudios…</span> <button class="btn sm" type="button" id="cmp-cancelar">Cancelar</button></p>
      <p class="sub">${esc(AVISO_PANTALLA)}</p>`;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    await pendienteGuardar({ a: ia, b: ib, ta: xa.articulo.titulo, tb: xb.articulo.titulo, fecha: Date.now() });
    abortCmp = new AbortController();
    $('#cmp-cancelar').onclick = () => abortCmp?.abort();
    const t0 = Date.now();
    const reloj = setInterval(() => {
      const p = $('#cmp-prog');
      if (!p) return;
      const seg = Math.round((Date.now() - t0) / 1000), n = Number(p.dataset.chars || 0);
      p.textContent = n ? `Escribiendo la comparación… (${Math.round(n / 1000)} mil caracteres · ${seg} s)` : `Leyendo los dos estudios… (${seg} s)`;
    }, 1000);
    let r;
    try {
      r = await conPantalla(() => compararEstudios({
        apiKey: apiKey(), modelo: localStorage.getItem(LS.modelo) || 'claude-opus-5-5',
        a: paraComparar(xa), b: paraComparar(xb), signal: abortCmp.signal,
        onProgreso: (n) => { const p = $('#cmp-prog'); if (p) p.dataset.chars = n; },
      }));
    } finally { clearInterval(reloj); abortCmp = null; }
    const cmp = { id: Date.now().toString(36), fecha: new Date().toISOString(), a: ref(xa), b: ref(xb), resultado: r };
    (await comparaciones()).unshift(cmp);
    await guardarComparaciones();
    await pendienteGuardar(null);
    mostrarComparacion(cmp);
  } catch (e) {
    console.warn('comparación', e);
    await pendienteGuardar(null);
    if (e?.name === 'AbortError' || /cancelad/i.test(e?.message || '')) { el.innerHTML = ''; el.classList.add('hidden'); listaComparaciones(); return; }
    fallo(mensajeError(e), [e?.name, e?.status, e?.message, e?.error && JSON.stringify(e.error), 'A — ' + queTiene(xa), 'B — ' + queTiene(xb)].filter(Boolean).join('\n'));
  }
}

// Si la pestaña se cerró o se congeló en mitad de una comparación, al volver se
// ofrece retomarla (el pedido a la IA no sobrevive: hay que rehacerlo).
const LS_CMP_PEND = 'evidencia.cmp.pendiente';
async function pendienteGuardar(x) {
  try { if (!x) localStorage.removeItem(LS_CMP_PEND); else localStorage.setItem(LS_CMP_PEND, JSON.stringify(await Acceso.cifrar(JSON.stringify(x)))); } catch { /* sin espacio */ }
}
async function pendienteLeer() {
  try {
    const c = localStorage.getItem(LS_CMP_PEND);
    if (!c) return null;
    const x = JSON.parse(await Acceso.descifrar(JSON.parse(c)));
    if (Date.now() - (x.fecha || 0) > 24 * 3600 * 1000) { await pendienteGuardar(null); return null; }
    return x;
  } catch { return null; }
}
async function avisoPendiente() {
  const x = await pendienteLeer();
  const el = $('#comparacion');
  if (!x || $('#cmp-copiar')) return;
  el.classList.remove('hidden');
  el.insertAdjacentHTML('afterbegin', `<div class="alert warn no-print" id="cmp-pend">Quedó una comparación sin terminar (se cerró o se suspendió la pantalla): <b>${esc(x.ta)}</b> y <b>${esc(x.tb)}</b>. <button class="btn sm pri" type="button" id="cmp-pend-si">Retomarla</button> <button class="btn sm" type="button" id="cmp-pend-no">Descartar</button></div>`);
  $('#cmp-pend-si').onclick = () => { BIB.elegidas = [x.a, x.b]; $('#cmp-pend').remove(); compararElegidas(); };
  $('#cmp-pend-no').onclick = async () => { await pendienteGuardar(null); $('#cmp-pend').remove(); listaComparaciones(); };
}
function mostrarComparacion(cmp) {
  const el = $('#comparacion'), r = cmp.resultado;
  const lista = (arr) => arr?.length ? `<ul>${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  const cab = (k, x) => `<div><span class="cmp-tag ${k}">${k.toUpperCase()}</span> <b>${esc(x.titulo)}</b><div class="sub">${esc([x.cita, x.diseno].filter(Boolean).join(' · '))}${x.doi ? ` · <a href="https://doi.org/${esc(x.doi)}" target="_blank" rel="noopener">DOI</a>` : ''}</div></div>`;
  el.classList.remove('hidden');
  el.innerHTML = `<h2>Comparación de dos estudios</h2>
    <div class="cmp-ab">${cab('a', cmp.a)}${cab('b', cmp.b)}</div>
    <p>${esc(r.resumen)}</p>
    ${r.relacion ? `<div class="gl-int"><b>Relación entre los resultados:</b> ${esc(r.relacion)}</div>` : ''}
    <h3>Punto por punto</h3>
    <div class="cmp-scroll"><table class="tabla cmp-tabla"><thead><tr><th>Aspecto</th><th><span class="cmp-tag a">A</span></th><th><span class="cmp-tag b">B</span></th></tr></thead><tbody>
      ${r.tabla.map((x) => `<tr><td><b>${esc(x.aspecto)}</b></td><td>${esc(x.a)}</td><td>${esc(x.b)}</td></tr>`).join('')}
    </tbody></table></div>
    ${r.coincidencias?.length ? `<h3>En qué coinciden</h3>${lista(r.coincidencias)}` : ''}
    ${r.diferencias_clave?.length ? `<h3>Por qué difieren los resultados</h3><ol class="cmp-dif">${r.diferencias_clave.map((x) => `<li><b>${esc(x.diferencia)}</b><div class="sub">${esc(x.por_que_importa)}</div></li>`).join('')}</ol>` : ''}
    ${r.reconciliacion ? `<h3>Cómo se explican los dos juntos</h3><div class="reval" style="padding:12px 16px"><p style="margin:0">${esc(r.reconciliacion)}</p></div>` : ''}
    ${r.cual_pesa_mas ? `<h3>¿Cuál pesa más?</h3><p>${esc(r.cual_pesa_mas)}</p>` : ''}
    <div class="conclusion"><b>Conclusión:</b> ${esc(r.conclusion)}</div>
    ${r.aplicacion_practica ? `<h3>En la práctica</h3><p>${esc(r.aplicacion_practica)}</p>` : ''}
    ${r.no_se_puede_concluir?.length ? `<h3>Lo que NO se puede concluir</h3>${lista(r.no_se_puede_concluir)}` : ''}
    ${r.que_falta?.length ? `<h3>Qué falta investigar</h3>${lista(r.que_falta)}` : ''}
    ${r.preguntas_ateneo?.length ? `<h3>Preguntas para el ateneo</h3><ol>${r.preguntas_ateneo.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
    <p class="sub">Comparación hecha con IA el ${fechaCorta(cmp.fecha)}: puede contener errores, verificá los datos en los artículos originales.</p>
    <div class="row no-print"><button class="btn sm pri" type="button" id="cmp-copiar">Copiar comparación</button>
      <button class="btn sm" type="button" id="cmp-md">Exportar para NotebookLM</button>
      <button class="btn sm" type="button" id="cmp-abrir-a">Abrir A</button><button class="btn sm" type="button" id="cmp-abrir-b">Abrir B</button>
      <button class="btn sm" type="button" id="cmp-cerrar">Cerrar</button></div>
    <div id="cmp-guardadas"></div>`;
  const md = () => enlazarMarkdown(comparacionMarkdown(cmp), URL_GLOSARIO);
  $('#cmp-copiar').onclick = async () => { try { await navigator.clipboard.writeText(md()); aviso('Comparación copiada al portapapeles.', 'ok'); setTimeout(() => aviso(''), 2500); } catch { aviso('No se pudo copiar al portapapeles.'); } };
  $('#cmp-md').onclick = () => descargar('comparacion-' + nombreArchivo(cmp.a.titulo).slice(0, 40) + '-vs-' + nombreArchivo(cmp.b.titulo).slice(0, 40) + '.md', md(), 'text/markdown');
  $('#cmp-abrir-a').onclick = () => abrirLectura(cmp.a.id);
  $('#cmp-abrir-b').onclick = () => abrirLectura(cmp.b.id);
  $('#cmp-cerrar').onclick = () => { el.innerHTML = ''; listaComparaciones(); };
  try { enlazarEn(el); } catch { /* sin enlaces */ }
  listaComparaciones();
}
// Comparaciones guardadas en este dispositivo.
async function listaComparaciones() {
  const l = await comparaciones();
  const el = $('#comparacion');
  let cont = $('#cmp-guardadas');
  if (!cont) {
    // Si la sección ya muestra algo (una comparación, un error, el aviso de
    // retomar), no se toca: esconderla acá borraba el mensaje de error.
    if (!l.length) { if (!el.innerHTML.trim()) el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.insertAdjacentHTML('beforeend', '<div id="cmp-guardadas"></div>');
    cont = $('#cmp-guardadas');
  }
  cont.innerHTML = l.length ? `<h3>Comparaciones guardadas</h3><ul class="list">${l.map((c) => `<li data-cmp="${esc(c.id)}" tabindex="0" role="button" style="cursor:pointer"><div class="grow"><div class="name"><span class="cmp-tag a">A</span> ${esc(c.a.titulo)}</div><div class="name"><span class="cmp-tag b">B</span> ${esc(c.b.titulo)}</div><div class="sub">${fechaCorta(c.fecha)}</div></div><button class="btn sm danger" type="button" data-cmp-del="${esc(c.id)}" aria-label="Eliminar">✕</button></li>`).join('')}</ul>` : '';
  $$('#cmp-guardadas li[data-cmp]').forEach((li) => {
    li.onclick = async (e) => {
      if (e.target.closest('[data-cmp-del]')) {
        if (!confirm('¿Eliminar esta comparación?')) return;
        COMPS = l.filter((c) => c.id !== li.dataset.cmp);
        await guardarComparaciones();
        if (!$('#cmp-copiar')) { $('#comparacion').innerHTML = ''; }
        listaComparaciones();
        return;
      }
      mostrarComparacion(l.find((c) => c.id === li.dataset.cmp));
      $('#comparacion').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    li.onkeydown = (e) => { if (e.key === 'Enter') li.onclick(e); };
  });
}
listaComparaciones().then(avisoPendiente);

// Lecturas guardadas con la clave anterior: se abren con esa clave y se vuelven a guardar con la nueva.
async function recuperarAnteriores() {
  const clave = await pedirClaveAnterior();
  if (!clave) return;
  const llave = await Acceso.llaveAnterior(clave);
  if (!llave) { aviso('Esa no es la clave anterior. Probá de nuevo.'); return; }
  const n = await Biblio.recuperar(llave);
  // También la configuración del asistente de Google y la clave de API, si eran de esa clave.
  for (const k of [LS_FORMS, LS_KEY_C]) {
    const v = localStorage.getItem(k);
    if (!v) continue;
    try { await Acceso.descifrar(JSON.parse(v)); continue; } catch { /* de otra clave */ }
    try { const t = await Acceso.descifrarCon(llave, JSON.parse(v)); localStorage.setItem(k, JSON.stringify(await Acceso.cifrar(t))); if (k === LS_FORMS) FORMS = null; else if (!keySesion) { keySesion = t; copiarClaveSesion(t); } } catch { /* no */ }
  }
  aviso(`Listo: se recuperaron ${n} lectura${n === 1 ? '' : 's'}.`, 'ok');
  renderBiblioteca();
}
function pedirClaveAnterior() {
  return new Promise((res) => {
    const d = document.createElement('dialog');
    d.innerHTML = `<form method="dialog" style="min-width:min(420px,85vw)"><h3 style="margin-top:0">Clave anterior</h3>
      <p class="sub">Escribí la clave de acceso que usabas antes. Se usa solo en este dispositivo para abrir las lecturas viejas y guardarlas con la clave nueva.</p>
      <input class="i" type="password" id="ca-clave" autocomplete="current-password" style="width:100%">
      <div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn" value="">Cancelar</button><button class="btn pri" value="ok">Recuperar</button></div></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => { const v = d.returnValue === 'ok' ? d.querySelector('#ca-clave').value : ''; d.remove(); res(v); });
    d.showModal();
  });
}

// Arma una lectura nueva con las preguntas y las respuestas de los formularios de un ateneo.
async function recuperarAteneo() {
  const cfg = await formsConfig();
  if (!urlAsistenteValida(cfg.url)) { aviso('Primero instalá el asistente de Google: abrí cualquier artículo → “Pretest y postest” → “Instalar el asistente de Google”.'); return; }
  const pre = idForm(prompt('Pegá el enlace para EDITAR el formulario del PRETEST.\n(En Google Forms o en Drive, abrilo: es la dirección que termina en /edit)') || '');
  if (!pre) { aviso('Ese enlace no es de un formulario para editar (docs.google.com/forms/d/…/edit).'); return; }
  const post = idForm(prompt('Ahora el enlace para EDITAR el formulario del POSTEST (termina en /edit).') || '');
  if (!post) { aviso('Ese enlace no es de un formulario para editar (docs.google.com/forms/d/…/edit).'); return; }
  aviso('Leyendo los formularios…', 'info');
  let r;
  try { r = await llamarAsistente({ accion: 'resultados', ids: { pre, post } }); }
  catch (e) { aviso(mensajeError(e)); return; }
  const info = r.resultados?.info;
  if (!(r.version >= 4) || !info) { aviso('Tu asistente de Google es de una versión anterior. Actualizalo (Configurar el asistente → “¿Ya lo tenés instalado? Actualizarlo”) y probá de nuevo.'); return; }
  const limpiar = (t) => String(t || '').replace(/^\s*\d+\.\s*/, '').replace(/^Verdadero o falso:\s*/i, '').replace(/^\[[^\]]*en pantalla\]\s*/i, '');
  const preg = (x) => ({ enunciado: limpiar(x.titulo), opciones: x.opciones, correcta: Math.max(0, x.correcta), vf: /^\s*\d+\.\s*Verdadero o falso/i.test(x.titulo), explicacion: '', cita: '', figura: /figura/i.test(x.titulo) ? (/\[([^\]]*)\]/.exec(x.titulo) || [])[1] || 'Figura' : '' });
  const n = Math.min(info.pre.preguntas.length, info.post.preguntas.length);
  if (!n) { aviso('No encontré preguntas de opción múltiple en esos formularios.'); return; }
  const preguntas = Array.from({ length: n }, (_, i) => {
    const a = preg(info.pre.preguntas[i]), b = preg(info.post.preguntas[i]);
    const tema = a.enunciado.length > 70 ? a.enunciado.slice(0, 67).replace(/\s+\S*$/, '') + '…' : a.enunciado;
    return { tema, tipo: a.vf ? 'verdadero_falso' : 'multiple', pre: a, post: b };
  });
  const titulo = String(info.pre.titulo || '').split(' · ').slice(1).join(' · ') || info.pre.titulo || 'Ateneo';
  const ed = (id) => `https://docs.google.com/forms/d/${id}/edit`;
  iniciar({ titulo, autores: '', revista: '', anio: '', resumen: '', texto: '' }, 'Ateneo recuperado desde sus formularios de Google (sin el artículo: cargalo de nuevo para analizarlo)', null, []);
  const c = { preguntas, nivel: '', fecha: new Date().toISOString(), recuperado: true,
    formularios: { pre: { editar: ed(pre), enlace: info.pre.enlace || ed(pre), respuestas: ed(pre) + '#responses' }, post: { editar: ed(post), enlace: info.post.enlace || ed(post), respuestas: ed(post) + '#responses' }, hoja: info.pre.hoja || '' } };
  const datos = { pre: r.resultados.pre || [], post: r.resultados.post || [] };
  if (datos.pre.length || datos.post.length) c.resultados = { fecha: new Date().toISOString(), stats: calcular(c, datos), evaluacion: null };
  E.cuestionario = c;
  guardarHistorial();
  render();
  aviso('');
  $('#meet')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (c.resultados && apiKey()) evaluarAteneo(E);
}

async function abrirLectura(id) {
  const x = await Biblio.obtener(id);
  if (!x) return;
  if (abortIA) abortIA.abort();
  E = { ...x, similares: null };
  if (!E.lc) iniciarLectura();
  if (E.articulo.textoLargo && !E.articulo.texto && !E.pdfBase64 && !/texto no guardado/.test(E.fuenteTexto || '')) E.fuenteTexto += ' (texto no guardado: volvé a cargarlo para re-analizar con IA)';
  render();
  cargarSimilares();
  $('#resultado').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('#btn-hist').onclick = () => $('#biblioteca').scrollIntoView({ behavior: 'smooth', block: 'start' });

(async () => {
  try { await Biblio.migrar(); } catch { /* sin historial anterior */ }
  renderBiblioteca();
})();

function abrirConfig() {
  $('#cfg-key').value = apiKey();
  $('#cfg-recordar').checked = !!localStorage.getItem(LS_KEY_C);
  $('#cfg-acceso').checked = localStorage.getItem(LS.acceso) === '1';
  $('#cfg-modelo').value = localStorage.getItem(LS.modelo) || 'claude-opus-5-5';
  $('#dlg-cfg').showModal();
}
$('#btn-cfg').onclick = abrirConfig;
$('#cfg-guardar').onclick = (e) => {
  e.preventDefault();
  const k = $('#cfg-key').value.trim();
  keySesion = k;
  copiarClaveSesion(k);
  if ($('#cfg-recordar').checked && k) Acceso.cifrar(k).then((c) => localStorage.setItem(LS_KEY_C, JSON.stringify(c))); else localStorage.removeItem(LS_KEY_C);
  localStorage.setItem(LS.modelo, $('#cfg-modelo').value);
  localStorage.setItem(LS.acceso, $('#cfg-acceso').checked ? '1' : '0');
  $('#dlg-cfg').close();
  if (E && !E.ia) renderIA();
};
$('#cfg-borrar').onclick = (e) => {
  e.preventDefault();
  keySesion = '';
  copiarClaveSesion('');
  localStorage.removeItem(LS.key);
  localStorage.removeItem(LS_KEY_C);
  $('#cfg-key').value = '';
  if (E && !E.ia) renderIA();
};
$$('dialog .cerrar').forEach((b) => b.onclick = () => b.closest('dialog').close());

// Abrir directo con ?doi=… o ?pmid=…
const qp = new URLSearchParams(location.search);
const inicial = qp.get('doi') || qp.get('pmid') || qp.get('q');
if (inicial) { $('#in-id').value = inicial; desdeIdentificador(inicial); }

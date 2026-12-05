// Figuras del artículo: se recortan del PDF (imágenes y gráficos de cada página,
// con su leyenda "Figura N") o se toman de Europe PMC (acceso abierto).
// Cada figura: { id, num, etiqueta, leyenda, pagina, src (data:image/jpeg… o URL) }.

const RE_LEYENDA = /^\s*(fig(?:ure|ura)?s?\.?|figs?\.)\s*(\d{1,2})\b/i;
const MAX_FIGURAS = 14;
const ANCHO_MAX = 1400;

// Número de figura a partir de una etiqueta ("Figura 2", "Fig. 2", "Figure 2B").
export function numFigura(t) {
  const m = /(?:fig(?:ure|ura)?s?\.?|figs?\.)\s*(\d{1,2})/i.exec(String(t || '')) || /^\s*(\d{1,2})\b/.exec(String(t || ''));
  return m ? Number(m[1]) : 0;
}

const mult = (a, b) => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];
const unir = (a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
const cerca = (a, b, g) => a.x0 - g < b.x1 && b.x0 - g < a.x1 && a.y0 - g < b.y1 && b.y0 - g < a.y1;
const solapaX = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);

// Rectángulos de las imágenes de la página (en coordenadas del viewport, y hacia abajo).
async function cajasImagenes(page, vp, OPS) {
  const ol = await page.getOperatorList();
  const pila = [];
  let ctm = [1, 0, 0, 1, 0, 0];
  const cajas = [];
  for (let i = 0; i < ol.fnArray.length; i++) {
    const fn = ol.fnArray[i];
    if (fn === OPS.save) pila.push(ctm);
    else if (fn === OPS.restore) ctm = pila.pop() || [1, 0, 0, 1, 0, 0];
    else if (fn === OPS.transform) ctm = mult(ctm, ol.argsArray[i]);
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintJpegXObject) {
      const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => vp.convertToViewportPoint(ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]));
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      cajas.push({ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
    }
  }
  return cajas;
}

// Líneas de texto de la página, con su posición (viewport) y tamaño de letra.
function lineasDeTexto(items, vp) {
  const lineas = [];
  let act = null;
  for (const it of items) {
    if (!it.str && !it.hasEOL) continue;
    const [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]);
    const fs = Math.hypot(it.transform[2], it.transform[3]) * vp.scale || 10;
    const w = (it.width || 0) * vp.scale;
    if (act && Math.abs(act.base - y) < fs * 0.5 && x - act.x1 < fs * 3) {
      act.texto += (x - act.x1 > fs * 0.15 ? ' ' : '') + it.str;
      act.x1 = Math.max(act.x1, x + w);
      act.fs = Math.max(act.fs, fs);
    } else {
      if (act) lineas.push(act);
      act = { texto: it.str, x0: x, x1: x + w, base: y, fs };
    }
    if (it.hasEOL && act) { lineas.push(act); act = null; }
  }
  if (act) lineas.push(act);
  return lineas.filter((l) => l.texto.trim()).map((l) => ({ ...l, texto: l.texto.trim(), y0: l.base - l.fs, y1: l.base + l.fs * 0.25 }));
}

// Texto de la leyenda: la línea "Fig. N …" y las siguientes, hasta un salto.
function leyendaDesde(lineas, k) {
  const partes = [lineas[k].texto];
  let prev = lineas[k];
  for (let j = k + 1; j < lineas.length && partes.join(' ').length < 600; j++) {
    const l = lineas[j];
    if (l.y0 - prev.y1 > prev.fs * 1.2 || l.y0 < prev.y0 || solapaX(l, lineas[k]) < 0 || RE_LEYENDA.test(l.texto)) break;
    partes.push(l.texto);
    prev = l;
  }
  return { texto: partes.join(' ').replace(/-\s+(\w)/g, '$1').replace(/\s+/g, ' ').trim(), fin: prev };
}

function recortar(canvas, caja, escala) {
  const pad = 4;
  const x = Math.max(0, Math.floor(caja.x0 * escala) - pad), y = Math.max(0, Math.floor(caja.y0 * escala) - pad);
  const w = Math.min(canvas.width - x, Math.ceil((caja.x1 - caja.x0) * escala) + pad * 2), h = Math.min(canvas.height - y, Math.ceil((caja.y1 - caja.y0) * escala) + pad * 2);
  const f = Math.min(1, ANCHO_MAX / w);
  const c = document.createElement('canvas');
  c.width = Math.round(w * f); c.height = Math.round(h * f);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(canvas, x, y, w, h, 0, 0, c.width, c.height);
  return { src: c.toDataURL('image/jpeg', 0.85), ancho: c.width, alto: c.height };
}

// Recorre el PDF y devuelve las figuras encontradas.
export async function figurasDePDF(doc, OPS, onProgreso) {
  const figs = [];
  const vistas = new Set();
  for (let p = 1; p <= doc.numPages && figs.length < MAX_FIGURAS; p++) {
    onProgreso?.(p, doc.numPages);
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const W = vp.width, H = vp.height;
    let cajas = (await cajasImagenes(page, vp, OPS).catch(() => []))
      .map((c) => ({ x0: Math.max(0, c.x0), y0: Math.max(0, c.y0), x1: Math.min(W, c.x1), y1: Math.min(H, c.y1) }))
      .filter((c) => {
        const w = c.x1 - c.x0, h = c.y1 - c.y0;
        return w > W * 0.12 && h > H * 0.06 && w * h > W * H * 0.025 && w * h < W * H * 0.85;
      });
    // Unir paneles contiguos (A, B, C…) en una sola figura.
    for (let cambio = true; cambio;) {
      cambio = false;
      for (let i = 0; i < cajas.length && !cambio; i++) for (let j = i + 1; j < cajas.length && !cambio; j++) {
        if (cerca(cajas[i], cajas[j], W * 0.03)) { cajas[i] = unir(cajas[i], cajas[j]); cajas.splice(j, 1); cambio = true; }
      }
    }
    const lineas = lineasDeTexto((await page.getTextContent()).items, vp);
    const leyendas = lineas.map((l, k) => (RE_LEYENDA.test(l.texto) && l.x0 - Math.min(...lineas.map((m) => m.x0)) < W * 0.6 ? k : -1)).filter((k) => k >= 0)
      .map((k) => ({ k, linea: lineas[k], num: Number(RE_LEYENDA.exec(lineas[k].texto)[2]), ...leyendaDesde(lineas, k) }))
      // Descartar menciones en el texto ("…como muestra la Fig. 2…"): la leyenda empieza la línea y tiene más que el número
      .filter((l) => l.texto.length > 12 && !vistas.has(l.num));
    // Asignar cada imagen a la leyenda más cercana debajo (o arriba) de ella.
    const asign = new Map();
    cajas.forEach((c) => {
      let mejor = null, dist = Infinity;
      leyendas.forEach((l) => {
        if (solapaX(c, l.linea) < Math.min(c.x1 - c.x0, l.linea.x1 - l.linea.x0) * 0.3) return;
        const d = l.linea.y0 >= c.y1 - 2 ? l.linea.y0 - c.y1 : c.y0 >= l.fin.y1 - 2 ? (c.y0 - l.fin.y1) * 1.5 : Infinity;
        if (d < H * 0.2 && d < dist) { dist = d; mejor = l; }
      });
      const k = mejor ? 'L' + mejor.k : 'C' + asign.size;
      asign.set(k, { caja: asign.get(k) ? unir(asign.get(k).caja, c) : c, ley: mejor });
    });
    // Leyendas sin imagen (gráficos vectoriales): recortar la zona libre de texto de cuerpo sobre la leyenda.
    const tams = lineas.filter((l) => l.texto.length > 40).map((l) => l.fs).sort((a, b) => a - b);
    const cuerpo = tams[Math.floor(tams.length / 2)] || 10;
    const esCuerpo = (l) => l.texto.length >= 35 && l.fs >= cuerpo * 0.85 && !RE_LEYENDA.test(l.texto);
    const xs0 = Math.min(...lineas.map((l) => l.x0)), xs1 = Math.max(...lineas.map((l) => l.x1));
    leyendas.forEach((l) => {
      if (asign.has('L' + l.k)) return;
      const techo = (x0, x1) => Math.max(H * 0.05, ...lineas.filter((m) => m.y1 <= l.linea.y0 + 1 && esCuerpo(m) && solapaX(m, { x0, x1 }) > 5).map((m) => m.y1));
      const ancho = { x0: xs0, x1: xs1 };
      const col = l.linea.x0 > W * 0.45 ? { x0: W * 0.5, x1: xs1 } : { x0: xs0, x1: Math.max(l.linea.x1, W * 0.5) };
      let r = null;
      const tA = techo(ancho.x0, ancho.x1);
      if (l.linea.y0 - tA > H * 0.12) r = { ...ancho, y0: tA + 2, y1: l.linea.y0 - 2 };
      else {
        const tC = techo(col.x0, col.x1);
        if (l.linea.y0 - tC > H * 0.12) r = { ...col, y0: tC + 2, y1: l.linea.y0 - 2 };
      }
      if (r) asign.set('L' + l.k, { caja: r, ley: l });
    });
    if (!asign.size) continue;
    const escala = Math.min(2.5, 1800 / W);
    const canvas = document.createElement('canvas');
    const vpr = page.getViewport({ scale: escala });
    canvas.width = Math.ceil(vpr.width); canvas.height = Math.ceil(vpr.height);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vpr }).promise;
    [...asign.values()].sort((a, b) => a.caja.y0 - b.caja.y0 || a.caja.x0 - b.caja.x0).forEach(({ caja, ley }) => {
      if (figs.length >= MAX_FIGURAS) return;
      if (ley) vistas.add(ley.num);
      figs.push({
        id: 'f' + (figs.length + 1), num: ley?.num || 0, pagina: p,
        etiqueta: ley ? `Figura ${ley.num}` : `Imagen (pág. ${p})`,
        leyenda: ley ? ley.texto.replace(RE_LEYENDA, '').replace(/^[\s.:|—–-]+/, '') : '',
        ...recortar(canvas, caja, escala),
      });
    });
    canvas.width = canvas.height = 0;
  }
  return figs;
}

// Figuras de Europe PMC a partir del XML del texto completo (JATS).
export function figurasDeXML(xml, pmcid) {
  return [...xml.querySelectorAll('fig')].map((f, i) => {
    const g = f.querySelector('graphic');
    const href = g?.getAttribute('xlink:href') || g?.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '';
    if (!href) return null;
    const label = f.querySelector('label')?.textContent.trim() || '';
    const cap = (f.querySelector('caption')?.textContent || '').replace(/\s+/g, ' ').trim();
    const num = numFigura(label) || i + 1;
    const archivo = /\.(jpe?g|png|gif)$/i.test(href) ? href : href.replace(/\.(tiff?|eps)$/i, '') + '.jpg';
    return { id: 'f' + (i + 1), num, pagina: 0, etiqueta: `Figura ${num}`, leyenda: cap, src: `https://europepmc.org/articles/${pmcid}/bin/${archivo}`, remota: true };
  }).filter(Boolean).slice(0, MAX_FIGURAS);
}

// Intenta traer una imagen remota como data URL (para guardarla y ponerla en las diapositivas).
export async function aDataURL(url) {
  try {
    const r = await fetch(url);
    if (!r.ok || !/^image\//.test(r.headers.get('content-type') || '')) return null;
    const b = await r.blob();
    return await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => res(null); fr.readAsDataURL(b); });
  } catch { return null; }
}

// ¿Es una imagen clínica (radiografía, resonancia, tomografía, ecografía, foto quirúrgica)?
const RE_CLINICA = /radiogra|x-?ray|rx\b|\bmri\b|magnetic resonance|resonancia|t[12]-weighted|\bct\b|computed tomograph|tomogra|ultraso|ecogra|sonogra|fluorosc|radioscop|arthroscop|artroscop|intra-?operat|intraoperat|clinical photo|fotograf|photograph/i;
export const esImagenClinica = (f) => RE_CLINICA.test(f?.leyenda || '');
// Primero las imágenes clínicas, después el resto (manteniendo el orden del artículo).
export const priorizarClinicas = (figs) => [...(figs || [])].sort((a, b) => esImagenClinica(b) - esImagenClinica(a));

// Figura del artículo que corresponde a una figura clave elegida por la IA.
export function figuraDe(figs, etiqueta) {
  const n = numFigura(etiqueta);
  return n ? (figs || []).find((f) => f.num === n) || null : null;
}

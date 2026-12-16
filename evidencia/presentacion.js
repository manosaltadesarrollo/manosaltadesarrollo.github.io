// Genera una presentación PowerPoint (.pptx) con la lectura crítica de un
// artículo, lista para un ateneo o journal club. Usa PptxGenJS (vendor/).
import { DISENOS, PREGUNTAS, GUIAS, CEBM_TEXTO, JBJS_TEXTO, niveles, alertas, norm } from './guias.js?v=20261216c';
import { PLANTILLAS, BLOQUES, sintesis } from './lectura.js?v=20261216c';
import { pct, num as numR, fmtP } from './resultados.js?v=20261216c';
import { terminosEn } from './enlaces.js?v=20261216c';
import { figuraDe, priorizarClinicas } from './figuras.js?v=20261216c';

const C = { pri: '694997', pri2: 'F0EBF6', acc: 'DA5D30', ink: '1F1A2B', muted: '6B6478', line: 'E6E1EE', bg: 'FFFFFF', ok: '067647', ok2: 'E7F6EC', warn: '93370D', warn2: 'FFF4E5', danger: 'B42318', danger2: 'FDECEA', gris2: 'F1F0F4' };
const NIVEL_COLOR = { 1: '067647', 2: '3B8A3E', 3: 'B7791F', 4: 'C4532A', 5: 'B42318', I: '067647', II: '3B8A3E', III: 'B7791F', IV: 'C4532A', V: 'B42318' };
const RESP = { si: ['Sí', C.ok, C.ok2], no: ['No', C.danger, C.danger2], no_se: ['No sé', C.muted, C.gris2] };
const JUICIO = { bajo: ['Bajo', C.ok, C.ok2], algunas_preocupaciones: ['Algunas preocupaciones', C.warn, C.warn2], alto: ['Alto', C.danger, C.danger2], critico: ['Crítico', C.danger, C.danger2], no_determinable: ['No determinable', C.muted, C.gris2] };
const CERT = { alta: ['Alta', '⊕⊕⊕⊕', C.ok], moderada: ['Moderada', '⊕⊕⊕◯', '3B8A3E'], baja: ['Baja', '⊕⊕◯◯', C.warn], muy_baja: ['Muy baja', '⊕◯◯◯', C.danger] };
const FONT = 'Calibri';

const corto = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };

let cargaLib = null;
function cargarLib() {
  if (window.PptxGenJS) return Promise.resolve(window.PptxGenJS);
  cargaLib ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = new URL('./vendor/pptxgen.bundle.js', import.meta.url).href;
    s.onload = () => res(window.PptxGenJS);
    s.onerror = () => rej(new Error('No se pudo cargar el generador de presentaciones.'));
    document.head.appendChild(s);
  });
  return cargaLib;
}

// Identidad visual de M.A.No (carpeta marca/), incrustada como data URL.
// Proporción ancho/alto de cada imagen, para no deformarlas.
const MARCA = {
  logo: ['logo-color.png', 1049 / 230], blanco: ['logo-blanco.png', 1079 / 229], iso: ['isotipo.png', 1025 / 1097],
  fondo: ['fondo.jpg', 16 / 9], cruz: ['cruz.png', 1], check: ['check.png', 358 / 377], cuidado: ['cuidado.png', 360 / 353],
  web: ['web.png', 1], whatsapp: ['whatsapp.png', 271 / 281], mail: ['mail.png', 330 / 247], instagram: ['instagram.png', 1],
  flecha: ['flecha.png', 311 / 384], mano: ['mano.png', 200 / 357], movimiento: ['movimiento.png', 385 / 362],
};
// Si se completa instagram (p. ej. '@usuario'), aparece en la diapositiva de cierre.
const CONTACTO = { web: 'cirugiademanosalta.com', whatsapp: '+54 9 387 551-5111', mail: 'cirugiademanosalta@gmail.com', instagram: '@drjuarezcesca' };
async function cargarImagen(ruta) {
  try {
    const r = await fetch(new URL(ruta, import.meta.url));
    if (!r.ok) return null;
    let b = await r.blob();
    if (!b.type.startsWith('image/')) b = new Blob([b], { type: ruta.endsWith('.jpg') ? 'image/jpeg' : 'image/png' });
    return await new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = () => res(null); f.readAsDataURL(b); });
  } catch { return null; }
}
async function cargarMarca() {
  const datos = await Promise.all(Object.values(MARCA).map(([f]) => cargarImagen('./marca/' + f)));
  return Object.fromEntries(Object.keys(MARCA).map((k, i) => [k, datos[i]]));
}

// Tamaño en píxeles de una imagen (data URL), para no deformarla.
const medidas = (src) => new Promise((res) => { const im = new Image(); im.onload = () => res([im.naturalWidth, im.naturalHeight]); im.onerror = () => res(null); im.src = src; });

// Extrae una sección del resumen estructurado (p. ej., "Results")
function seccionResumen(resumen, nombres, siguientes) {
  const n = norm(resumen);
  const i = n.search(new RegExp('\\b(' + nombres + ')\\b[:.\\s]'));
  if (i < 0) return '';
  const resto = n.slice(i + 8);
  const j = resto.search(new RegExp('\\b(' + siguientes + ')\\b[:.\\s]'));
  return resumen.slice(i, j >= 0 ? i + 8 + j : i + 900).replace(/^\S+[:.]?\s*/, '').trim();
}

export async function generarPresentacion(E, { similares = [] } = {}) {
  const [PptxGenJS, M] = await Promise.all([cargarLib(), cargarMarca()]);
  // imagen de la marca con alto h (el ancho sale de su proporción)
  const img = (s, k, x, y, h) => { if (M[k]) s.addImage({ data: M[k], x, y, w: h * MARCA[k][1], h }); return h * MARCA[k][1]; };
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13,33 × 7,5 in
  pptx.title = 'Lectura crítica: ' + (E.articulo.titulo || '');
  pptx.subject = 'Lectura crítica de artículo científico';
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };

  const a = E.articulo;
  const ia = E.ia?.resultado || null;
  const nv = niveles(E.disenoId, E.pregunta);
  const d = DISENOS[E.disenoId];
  const pl = PLANTILLAS[E.lc.clave];
  const sx = sintesis(E.lc.clave, E.lc.resp);
  const lcIA = ia?.lectura_critica || null;
  const coincide = E.ia?.lcClave === E.lc.clave;
  const cita = corto([a.autores && a.autores.split(/[,;]/)[0] + ' et al.', a.revista, a.anio].filter(Boolean).join(' · '), 90);
  let num = 0;

  pptx.defineSlideMaster({
    title: 'BASE',
    background: { color: C.bg },
    objects: [
      { rect: { x: 0, y: 0, w: 13.33, h: 0.12, fill: { color: C.acc } } },
      { rect: { x: 0, y: 7.1, w: 13.33, h: 0.4, fill: { color: C.pri2 } } },
      ...(M.logo ? [{ image: { x: 10.75, y: 7.16, w: 0.28 * MARCA.logo[1], h: 0.28, data: M.logo } }] : []),
    ],
  });

  // icono: ícono de la marca arriba a la derecha
  const nueva = (titulo, etiqueta, icono) => {
    const s = pptx.addSlide({ masterName: 'BASE' });
    num++;
    if (etiqueta && M.cruz) img(s, 'cruz', 0.6, 0.33, 0.26);
    if (etiqueta) s.addText(etiqueta.toUpperCase(), { x: M.cruz ? 0.95 : 0.6, y: 0.32, w: 9, h: 0.3, fontSize: 12, bold: true, color: C.acc, charSpacing: 2, fontFace: FONT });
    const conIcono = icono && M[icono];
    if (conIcono) img(s, icono, 12.75 - 0.85 * MARCA[icono][1], 0.4, 0.85);
    s.addText(titulo, { x: 0.6, y: 0.6, w: conIcono ? 11.2 : 12.1, h: 0.8, fontSize: 30, bold: true, color: C.pri, fontFace: FONT, valign: 'top' });
    s.addText(cita, { x: 0.6, y: 7.12, w: 10, h: 0.35, fontSize: 11, color: C.muted, fontFace: FONT, valign: 'middle' });
    s.addText(String(num), { x: 12.2, y: 7.12, w: 0.6, h: 0.35, fontSize: 11, color: C.muted, align: 'right', fontFace: FONT, valign: 'middle' });
    return s;
  };
  const vineta = (items, op = {}) => items.filter(Boolean).map((t, i, arr) => ({ text: t, options: { bullet: { indent: 18 }, breakLine: i < arr.length - 1, paraSpaceAfter: 6, ...op } }));
  const caja = (s, x, y, w, h, fill, line) => s.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: fill }, line: { color: line || fill, width: 1 }, rectRadius: 0.08 });

  // Pretest / postest: una diapositiva por pregunta, respuesta en las notas
  const cuest = E.cuestionario?.preguntas?.length ? E.cuestionario.preguntas : null;
  const LETRA = 'ABCD';
  const DIM = {};
  for (const f of E.figuras || []) if (/^data:image\//.test(f.src || '')) DIM[f.id] = f.ancho && f.alto ? [f.ancho, f.alto] : await medidas(f.src);
  const preguntas = (k, nombre) => cuest.forEach((p, i) => {
    const q = p[k];
    const s = nueva(`Pregunta ${i + 1} de ${cuest.length}` + (q.vf ? ' · Verdadero o falso' : ''), nombre + (p.tema ? ' · ' + corto(p.tema, 60) : ''));
    const fq = q.figuraId ? (E.figuras || []).find((f) => f.id === q.figuraId && DIM[f.id]) : null;
    if (fq) {
      // Imagen a la izquierda, enunciado y opciones a la derecha.
      const [iw, ih] = DIM[fq.id], bw = 6.1, bh = 5.3, r = Math.min(bw / iw, bh / ih);
      s.addImage({ data: fq.src, x: 0.6 + (bw - iw * r) / 2, y: 1.55 + (bh - ih * r) / 2, w: iw * r, h: ih * r, altText: fq.etiqueta });
      s.addText(fq.etiqueta, { x: 0.6, y: 6.75, w: bw, h: 0.3, fontSize: 11, color: C.muted, fontFace: FONT });
      s.addText(corto(q.enunciado, 260), { x: 6.95, y: 1.5, w: 5.75, h: 1.7, fontSize: q.enunciado.length > 150 ? 17 : 20, bold: true, color: C.ink, valign: 'middle', fontFace: FONT });
      const ops = q.vf ? ['Verdadero', 'Falso'] : q.opciones.slice(0, 4);
      const col = [C.pri, C.acc, '4A3370', 'B7791F'];
      const alto = q.vf ? 1.4 : 0.85, paso = alto + 0.15;
      ops.forEach((o, j) => {
        const y = 3.35 + j * paso;
        caja(s, 6.95, y, 5.75, alto, C.gris2);
        s.addShape(pptx.shapes.OVAL, { x: 7.1, y: y + (alto - 0.6) / 2, w: 0.6, h: 0.6, fill: { color: col[j] }, line: { color: col[j] } });
        s.addText(q.vf ? o[0] : LETRA[j], { x: 7.1, y: y + (alto - 0.6) / 2, w: 0.6, h: 0.6, fontSize: 18, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', fontFace: FONT });
        s.addText(corto(o, 110), { x: 7.85, y, w: 4.75, h: alto, fontSize: q.vf ? 22 : o.length > 70 ? 13 : 15, bold: !!q.vf, color: C.ink, valign: 'middle', fontFace: FONT });
      });
      s.addNotes(`Respuesta correcta: ${q.vf ? q.opciones[q.correcta] : LETRA[q.correcta] + ') ' + q.opciones[q.correcta]}\n${q.explicacion}${q.cita ? `\nFuente: «${q.cita}»` : ''}\n${fq.etiqueta}${fq.leyenda ? ': ' + fq.leyenda : ''}`);
      return;
    }
    s.addText(corto(q.enunciado, 320), { x: 0.6, y: 1.5, w: 12.1, h: 1.45, fontSize: q.enunciado.length > 200 ? 20 : 24, bold: true, color: C.ink, valign: 'middle', fontFace: FONT });
    const col = [C.pri, C.acc, '4A3370', 'B7791F'];
    if (q.vf) {
      ['Verdadero', 'Falso'].forEach((o, j) => {
        const x = 0.6 + j * 6.15, y = 3.6;
        caja(s, x, y, 5.95, 2.2, C.gris2);
        s.addShape(pptx.shapes.OVAL, { x: x + 0.45, y: y + 0.55, w: 1.1, h: 1.1, fill: { color: j ? C.acc : C.pri }, line: { color: j ? C.acc : C.pri } });
        s.addText(o[0], { x: x + 0.45, y: y + 0.55, w: 1.1, h: 1.1, fontSize: 36, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', fontFace: FONT });
        s.addText(o, { x: x + 1.85, y, w: 3.9, h: 2.2, fontSize: 30, bold: true, color: C.ink, valign: 'middle', fontFace: FONT });
      });
      s.addNotes(`Respuesta correcta: ${q.opciones[q.correcta]}\n${q.explicacion}${q.cita ? `\nFuente: «${q.cita}»` : ''}`);
      return;
    }
    q.opciones.slice(0, 4).forEach((o, j) => {
      const x = 0.6 + (j % 2) * 6.15, y = 3.15 + Math.floor(j / 2) * 1.85;
      caja(s, x, y, 5.95, 1.65, C.gris2);
      s.addShape(pptx.shapes.OVAL, { x: x + 0.2, y: y + 0.45, w: 0.75, h: 0.75, fill: { color: col[j] }, line: { color: col[j] } });
      s.addText(LETRA[j], { x: x + 0.2, y: y + 0.45, w: 0.75, h: 0.75, fontSize: 24, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', fontFace: FONT });
      s.addText(corto(o, 160), { x: x + 1.1, y, w: 4.7, h: 1.65, fontSize: o.length > 110 ? 15 : 18, color: C.ink, valign: 'middle', fontFace: FONT });
    });
    s.addNotes(`Respuesta correcta: ${LETRA[q.correcta]}) ${q.opciones[q.correcta]}\n${q.explicacion}${q.cita ? `\nFuente: «${q.cita}»` : ''}`);
  });

  // 1. Portada -----------------------------------------------------------------
  {
    const s = pptx.addSlide();
    num++;
    if (M.fondo) s.background = { data: M.fondo }; else s.background = { color: C.pri };
    s.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x: 0.55, y: 0.55, w: 8.6, h: 6.4, fill: { color: 'FFFFFF', transparency: 4 }, line: { color: 'FFFFFF' }, rectRadius: 0.15 });
    img(s, 'logo', 0.95, 0.9, 0.5);
    s.addText('LECTURA CRÍTICA', { x: 0.95, y: 1.6, w: 7.8, h: 0.35, fontSize: 14, bold: true, color: C.acc, charSpacing: 4, fontFace: FONT });
    const t = a.titulo || 'Artículo';
    const fs = t.length > 160 ? 22 : t.length > 100 ? 25 : t.length > 60 ? 28 : 32;
    // alto aproximado del título (caracteres por línea según el tamaño) para subir los autores
    const lineas = Math.min(6, Math.ceil(t.length / (7.8 * 72 / (fs * 0.52))));
    const hT = Math.min(2.4, lineas * fs * 1.2 / 72 + 0.15);
    s.addText(t, { x: 0.95, y: 2.0, w: 7.8, h: hT, fontSize: fs, bold: true, color: C.pri, fontFace: FONT, valign: 'top', fit: 'shrink' });
    s.addText([
      { text: corto(a.autores, 140), options: { breakLine: true } },
      { text: [a.revista, a.anio].filter(Boolean).join(' · '), options: { italic: true, breakLine: true } },
      { text: a.doi ? 'doi: ' + a.doi : a.pmid ? 'PMID ' + a.pmid : '' },
    ], { x: 0.95, y: Math.min(4.45, 2.0 + hT + 0.3), w: 7.8, h: 1.1, fontSize: 14, color: C.muted, fontFace: FONT, valign: 'top' });
    const chip = (x, txt, col) => {
      s.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x, y: 5.7, w: 2.45, h: 0.55, fill: { color: col }, rectRadius: 0.1, line: { color: col } });
      s.addText(txt, { x, y: 5.7, w: 2.45, h: 0.55, fontSize: 13, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', fontFace: FONT });
    };
    chip(0.95, corto(d.nombre.length > 22 ? d.nombre.split(/[/(]/)[0] : d.nombre, 22), '4A3370');
    if (nv.cebm && !['—', '-'].includes(nv.cebm)) chip(3.55, 'Oxford CEBM ' + nv.cebm, NIVEL_COLOR[nv.cebm] || '8A8494');
    if (nv.jbjs && nv.jbjs !== '—') chip(6.15, 'JBJS ' + nv.jbjs, NIVEL_COLOR[String(nv.jbjs).replace(/[^IV].*/, '')] || '8A8494');
    s.addText(new Date().toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }), { x: 0.95, y: 6.4, w: 7.8, h: 0.35, fontSize: 11, color: C.muted, fontFace: FONT });
    if (M.iso) img(s, 'iso', 9.15 + (4.18 - 3.4 * MARCA.iso[1]) / 2, 2.05, 3.4);
  }

  if (cuest) preguntas('pre', 'Pretest');

  // 2. Pregunta -----------------------------------------------------------------
  {
    const s = nueva('La pregunta del estudio', 'Contexto', 'mano');
    if (ia?.pico) {
      const filas = [['Población', ia.pico.poblacion], ['Intervención / exposición', ia.pico.intervencion_exposicion], ['Comparador', ia.pico.comparador], ['Desenlaces', ia.pico.desenlaces]];
      filas.forEach(([k, v], i) => {
        const y = 1.65 + i * 1.3;
        caja(s, 0.6, y, 0.95, 1.1, [C.pri, C.acc, '4A3370', 'B7791F'][i]);
        s.addText('PICO'[i], { x: 0.6, y, w: 0.95, h: 1.1, fontSize: 36, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', fontFace: FONT });
        s.addText([{ text: k, options: { bold: true, color: C.pri, breakLine: true, fontSize: 15 } }, { text: corto(v, 230), options: { fontSize: 16, color: C.ink } }], { x: 1.75, y, w: 11, h: 1.1, valign: 'middle', fontFace: FONT });
      });
    } else {
      const obj = (a.resumen || a.resumenAprox || '').split(/(?<=\.)\s+/).find((x) => /\b(aim|objective|purpose|we (sought|investigated|evaluated|compared)|this study|objetivo|proposito)\b/i.test(x));
      s.addText([
        { text: 'Tipo de pregunta: ', options: { bold: true, color: C.pri } }, { text: PREGUNTAS[E.pregunta], options: { breakLine: true } },
        { text: ' ', options: { breakLine: true } },
        { text: obj ? corto(obj, 420) : 'Completar la pregunta PICO del estudio (población, intervención, comparador, desenlaces).', options: { italic: !!obj } },
      ], { x: 0.6, y: 1.7, w: 12.1, h: 4.6, fontSize: 22, color: C.ink, valign: 'top', fontFace: FONT });
    }
    if (ia?.resumen) s.addNotes(ia.resumen);
  }

  // 3. Diseño y métodos -----------------------------------------------------------
  {
    const s = nueva('Diseño y métodos', 'Cómo se hizo');
    const dat = E.datos || {};
    const fichas = [
      ['Diseño', d.nombre],
      ['Pregunta', PREGUNTAS[E.pregunta]],
      dat.n && ['Muestra (aprox.)', `${dat.n} ${dat.nUnidad === 'n' ? '' : dat.nUnidad}`],
      dat.seguimiento && ['Seguimiento', dat.seguimiento],
      dat.registro && ['Registro', dat.registro],
      dat.nivelDeclarado && ['Nivel declarado por los autores', ({ 1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V' }[dat.nivelDeclarado] || dat.nivelDeclarado) + (dat.nivelDeclaradoTipo ? ' · ' + dat.nivelDeclaradoTipo : '')],
      ['Guía de reporte', GUIAS[E.guia]?.nombre],
    ].filter(Boolean);
    fichas.forEach(([k, v], i) => {
      const col = i % 2, fil = Math.floor(i / 2);
      const x = 0.6 + col * 6.15, y = 1.65 + fil * 1.2;
      caja(s, x, y, 5.95, 1.0, C.gris2);
      s.addText([{ text: k.toUpperCase(), options: { fontSize: 11, bold: true, color: C.muted, breakLine: true, charSpacing: 1 } }, { text: corto(v, 80), options: { fontSize: 18, bold: true, color: C.ink } }],
        { x: x + 0.2, y, w: 5.6, h: 1.0, valign: 'middle', fontFace: FONT });
    });
    if (ia?.estadistica) s.addNotes('Análisis estadístico: ' + ia.estadistica);
  }

  // 4. Nivel de evidencia ---------------------------------------------------------
  {
    const s = nueva('Nivel de evidencia', 'Clasificación');
    const bloque = (x, sistema, val, desc, just) => {
      const color = NIVEL_COLOR[String(val).replace(/[^IV1-5].*/, '')] || '8A8494';
      caja(s, x, 1.7, 1.9, 1.9, color);
      s.addText(String(val).split(/\s/)[0], { x, y: 1.7, w: 1.9, h: 1.9, fontSize: 60, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', fontFace: FONT });
      s.addText([{ text: sistema, options: { bold: true, fontSize: 20, color: C.ink, breakLine: true } }, { text: desc || '', options: { fontSize: 14, color: C.muted, breakLine: !!just } }, ...(just ? [{ text: corto(just, 220), options: { fontSize: 13, color: C.ink, italic: true } }] : [])],
        { x: x + 2.1, y: 1.6, w: 3.9, h: 2.2, valign: 'middle', fontFace: FONT });
    };
    const cebm = ia?.nivel_cebm?.nivel || nv.cebm, jbjs = ia?.nivel_jbjs?.nivel || nv.jbjs;
    bloque(0.6, 'Oxford CEBM 2011', cebm, CEBM_TEXTO[String(cebm).charAt(0)] || 'No aplica', ia?.nivel_cebm?.justificacion);
    bloque(6.9, 'JBJS · ' + (ia?.nivel_jbjs?.tipo || nv.jbjsTipo), jbjs, JBJS_TEXTO[String(jbjs).replace(/[^IV].*/, '')] || 'Sin nivel clínico', ia?.nivel_jbjs?.justificacion);
    // GRADE
    const g = ia?.grade?.certeza_final && ia.grade.certeza_final !== 'no_aplica' ? ia.grade.certeza_final : null;
    const gl = g ? CERT[g] : null;
    caja(s, 0.6, 4.2, 12.1, 1.35, gl ? 'FFFFFF' : C.gris2, gl ? gl[2] : C.line);
    s.addText(gl ? [
      { text: 'Certeza de la evidencia (GRADE): ', options: { bold: true, color: C.ink } },
      { text: `${gl[0]}  ${gl[1]}`, options: { bold: true, color: gl[2] } },
    ] : [{ text: 'Certeza GRADE de partida por diseño: ', options: { bold: true } }, { text: d.grade ? CERT[d.grade][0] + '  ' + CERT[d.grade][1] : 'no aplica', options: { bold: true, color: C.pri } }],
    { x: 0.85, y: 4.2, w: 11.6, h: 1.35, fontSize: 22, valign: 'middle', fontFace: FONT });
    if (nv.nota) s.addText(corto(nv.nota, 260), { x: 0.6, y: 5.75, w: 12.1, h: 1.1, fontSize: 14, color: C.muted, italic: true, fontFace: FONT, valign: 'top' });
    if (ia?.grade?.factores?.length) s.addNotes('GRADE: ' + ia.grade.factores.map((f) => `${f.factor} (${f.efecto.replace('_', ' ')}): ${f.justificacion}`).join(' | '));
  }

  // 5. Resultados -------------------------------------------------------------------
  {
    const s = nueva('Resultados principales', 'Qué encontraron');
    if (ia?.resultados_clave?.length) {
      const filas = [[
        { text: 'Desenlace', options: { bold: true, color: 'FFFFFF', fill: { color: C.pri } } },
        { text: 'Resultado', options: { bold: true, color: 'FFFFFF', fill: { color: C.pri } } },
        { text: 'Interpretación', options: { bold: true, color: 'FFFFFF', fill: { color: C.pri } } },
      ], ...ia.resultados_clave.slice(0, 6).map((r, i) => [r.desenlace, r.resultado, r.interpretacion].map((t) => ({ text: corto(t, 170), options: { fill: { color: i % 2 ? 'FFFFFF' : C.gris2 } } })))];
      const largo = ia.resultados_clave.slice(0, 6).reduce((n, r) => n + (r.resultado + r.interpretacion).length, 0);
      s.addTable(filas, { x: 0.6, y: 1.6, w: 12.1, colW: [2.9, 4.3, 4.9], fontSize: largo > 900 ? 12 : 14, fontFace: FONT, color: C.ink, border: { type: 'solid', color: C.line, pt: 1 }, valign: 'middle', margin: 0.08 });
    } else {
      const res = seccionResumen(a.resumen || a.resumenAprox || '', 'results?|resultados|findings', 'conclusions?|conclusiones|level of evidence|discussion|interpretation');
      s.addText(res ? corto(res, 900) : 'Agregar los resultados principales (magnitud del efecto con IC 95 %).', { x: 0.6, y: 1.7, w: 12.1, h: 5.1, fontSize: res.length > 600 ? 16 : 19, color: C.ink, valign: 'top', fontFace: FONT });
      if (res) s.addNotes('Texto tomado de la sección de resultados del resumen.');
    }
  }

  // 5b. Figuras clave del artículo ------------------------------------------------------
  {
    const figs = (E.figuras || []).filter((f) => /^data:image\//.test(f.src || ''));
    const elegidas = ia?.figuras_clave?.length
      ? ia.figuras_clave.map((k) => ({ k, f: figuraDe(figs, k.etiqueta) })).filter((x) => x.f).slice(0, 5)
      : priorizarClinicas(figs.filter((f) => f.num)).slice(0, 3).map((f) => ({ k: null, f }));
    for (const { k, f } of elegidas) {
      const dim = (f.ancho && f.alto ? [f.ancho, f.alto] : await medidas(f.src));
      if (!dim) continue;
      const s = nueva(f.etiqueta, k ? 'Figura clave' : 'Figura del artículo');
      const bw = 7.6, bh = 5.25, r = Math.min(bw / dim[0], bh / dim[1]);
      const w = dim[0] * r, h = dim[1] * r;
      s.addShape(pptx.shapes.RECTANGLE, { x: 0.6, y: 1.55, w: bw, h: bh, fill: { color: 'FFFFFF' }, line: { color: C.line, width: 1 } });
      s.addImage({ data: f.src, x: 0.6 + (bw - w) / 2, y: 1.55 + (bh - h) / 2, w, h, altText: f.leyenda || f.etiqueta });
      const txt = k ? [
        { text: 'Qué muestra', options: { bold: true, color: C.pri, fontSize: 16, breakLine: true } },
        { text: corto(k.que_muestra, 300), options: { fontSize: 15, breakLine: true, paraSpaceAfter: 10 } },
        { text: 'Por qué importa', options: { bold: true, color: C.acc, fontSize: 16, breakLine: true } },
        { text: corto(k.por_que_importa, 300), options: { fontSize: 15 } },
      ] : [{ text: corto(f.leyenda || '', 520), options: { fontSize: 15 } }];
      s.addText(txt, { x: 8.5, y: 1.55, w: 4.2, h: 5.25, fontFace: FONT, color: C.ink, valign: 'top', margin: 0.05 });
      s.addNotes([f.etiqueta + (f.leyenda ? ': ' + f.leyenda : ''), f.pagina ? `Página ${f.pagina} del PDF.` : ''].filter(Boolean).join('\n'));
    }
  }

  // 6-7. Lectura crítica --------------------------------------------------------------
  const tablaPreguntas = (s, idx, y0) => {
    const filas = idx.map((i) => {
      const p = pl.preguntas[i], r = E.lc.resp[i], [txt, col, fondo] = RESP[r.resp];
      const just = r.fuente === 'ia' || r.fuente === 'usuario' ? r.evidencia : '';
      return [
        { text: [{ text: `${i + 1}. ${p.texto}`, options: { bold: true, breakLine: !!just } }, ...(just ? [{ text: corto(just, 150), options: { fontSize: 11, color: C.muted } }] : [])], options: { fill: { color: 'FFFFFF' } } },
        { text: txt, options: { bold: true, color: col, fill: { color: fondo }, align: 'center' } },
      ];
    });
    const conJust = filas.some((f) => f[0].text.length > 1);
    s.addTable(filas, { x: 0.6, y: y0, w: 12.1, colW: [10.4, 1.7], fontSize: idx.length > 6 || conJust ? 13 : 15, fontFace: FONT, color: C.ink, border: { type: 'solid', color: C.line, pt: 1 }, valign: 'middle', margin: 0.07 });
  };
  {
    const s = nueva(BLOQUES.A, 'Lectura crítica · ' + pl.nombre);
    const idxA = pl.preguntas.map((p, i) => (p.bloque === 'A' ? i : -1)).filter((i) => i >= 0);
    tablaPreguntas(s, idxA, 1.55);
    const colorV = { alta: C.ok, moderada: '3B8A3E', baja: C.warn, muy_baja: C.danger, gris: C.muted }[sx.clase];
    s.addText([{ text: 'Validez interna: ', options: { bold: true, color: C.ink } }, { text: sx.validez, options: { bold: true, color: colorV } },
      { text: `   (${sx.si} de ${sx.total} criterios cumplidos)`, options: { color: C.muted, fontSize: 14 } }],
    { x: 0.6, y: 6.45, w: 12.1, h: 0.55, fontSize: 20, fontFace: FONT, valign: 'middle' });
  }
  {
    const idxBC = pl.preguntas.map((p, i) => (p.bloque !== 'A' ? i : -1)).filter((i) => i >= 0);
    if (idxBC.length) {
      const s = nueva(BLOQUES.B.replace('?', '') + ' y ' + BLOQUES.C.charAt(1).toLowerCase() + BLOQUES.C.slice(2), 'Lectura crítica · ' + pl.nombre, 'movimiento');
      tablaPreguntas(s, idxBC, 1.55);
    }
  }

  // 8. Riesgo de sesgo (IA) --------------------------------------------------------------
  if (ia?.riesgo_sesgo?.dominios?.length) {
    const rs = ia.riesgo_sesgo;
    const s = nueva('Riesgo de sesgo · ' + corto(rs.herramienta, 40), 'Calidad metodológica');
    const filas = rs.dominios.slice(0, 8).map((dm) => {
      const [t, col, fondo] = JUICIO[dm.juicio] || JUICIO.no_determinable;
      return [{ text: [{ text: dm.dominio, options: { bold: true, breakLine: true } }, { text: corto(dm.justificacion, 160), options: { fontSize: 11, color: C.muted } }] }, { text: t, options: { bold: true, color: col, fill: { color: fondo }, align: 'center' } }];
    });
    s.addTable(filas, { x: 0.6, y: 1.55, w: 12.1, colW: [9.6, 2.5], fontSize: 13, fontFace: FONT, color: C.ink, border: { type: 'solid', color: C.line, pt: 1 }, valign: 'middle', margin: 0.07 });
    const [t, col] = JUICIO[rs.global] || JUICIO.no_determinable;
    s.addText([{ text: 'Riesgo global: ', options: { bold: true } }, { text: t, options: { bold: true, color: col } }], { x: 0.6, y: 6.45, w: 12.1, h: 0.55, fontSize: 20, fontFace: FONT });
  }

  // 9. Fortalezas y limitaciones ---------------------------------------------------------
  {
    const fort = ia?.fortalezas?.length ? ia.fortalezas : pl.preguntas.map((p, i) => (E.lc.resp[i].resp === 'si' && p.bloque === 'A' ? p.texto.replace(/^¿|\?$/g, '') : null)).filter(Boolean);
    const lim = ia?.limitaciones?.length ? ia.limitaciones : sx.debiles.map((x) => x.replace(/^¿|\?$/g, '') + ': no');
    if (fort.length || lim.length) {
      const s = nueva('Fortalezas y limitaciones', 'Balance');
      [[fort, 'Fortalezas', C.ok, C.ok2, 0.6], [lim, 'Limitaciones', C.danger, C.danger2, 6.75]].forEach(([arr, tit, col, fondo, x]) => {
        caja(s, x, 1.6, 5.95, 0.6, fondo);
        const ic = tit === 'Fortalezas' && M.check ? img(s, 'check', x + 0.2, 1.7, 0.4) + 0.15 : 0;
        s.addText(tit, { x: x + 0.2 + ic, y: 1.6, w: 5.6 - ic, h: 0.6, fontSize: 20, bold: true, color: col, valign: 'middle', fontFace: FONT });
        const items = arr.slice(0, 6).map((t) => corto(t, 140));
        const total = items.join('').length;
        s.addText(items.length ? vineta(items) : 'Sin datos', { x, y: 2.35, w: 5.95, h: 4.55, fontSize: total > 600 ? 13 : total > 380 ? 15 : 17, color: C.ink, valign: 'top', fontFace: FONT });
      });
    }
  }

  // 10. Señales de alerta ----------------------------------------------------------------
  {
    const loc = (a.texto || a.resumen || a.resumenAprox) ? alertas({ disenoId: E.disenoId, texto: (a.resumen || a.resumenAprox || '') + '\n' + (a.texto || ''), datos: E.datos || {}, pubTypes: a.pubTypes }) : [];
    const lista = [...(ia?.alertas || []).map((t) => ['warn', t]), ...loc.filter(([tipo]) => tipo !== 'info' || !ia)];
    if (lista.length) {
      const s = nueva('Señales de alerta', 'Para tener en cuenta');
      const items = lista.slice(0, 7);
      const fs = items.reduce((n, [, t]) => n + t.length, 0) > 750 ? 13 : 16;
      let y = 1.6;
      const alto = Math.min(0.85, 5.3 / items.length);
      items.forEach(([tipo, t]) => {
        const [col, fondo] = tipo === 'danger' ? [C.danger, C.danger2] : tipo === 'warn' ? [C.warn, C.warn2] : [C.pri, C.pri2];
        caja(s, 0.6, y, 12.1, alto - 0.1, fondo);
        s.addText([{ text: '⚠  ', options: { color: col, bold: true } }, { text: corto(t, 230), options: { color: C.ink } }], { x: 0.8, y, w: 11.8, h: alto - 0.1, fontSize: fs, valign: 'middle', fontFace: FONT });
        y += alto;
      });
    }
  }

  // 11. Calidad del reporte ----------------------------------------------------------------
  if (E.lista?.length && (a.texto || a.resumen || a.resumenAprox)) {
    const g = GUIAS[E.guia];
    const ap = E.lista.filter((x) => x.estado !== 'no_aplica');
    const pct = ap.length ? Math.round(ap.reduce((n, x) => n + (x.estado === 'cumple' ? 1 : x.estado === 'parcial' ? 0.5 : 0), 0) / ap.length * 100) : 0;
    const faltan = E.lista.filter((x) => ['no_cumple', 'no_determinable'].includes(x.estado)).map((x) => x.item);
    const s = nueva('Calidad del reporte · ' + g.nombre, 'Guía de reporte');
    s.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x: 0.6, y: 1.75, w: 9.6, h: 0.45, fill: { color: C.gris2 }, line: { color: C.gris2 }, rectRadius: 0.2 });
    if (pct > 0) s.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x: 0.6, y: 1.75, w: Math.max(0.3, 9.6 * pct / 100), h: 0.45, fill: { color: pct >= 75 ? C.ok : pct >= 50 ? 'B7791F' : C.danger }, line: { color: 'FFFFFF', width: 0 }, rectRadius: 0.2 });
    s.addText(`${pct} %`, { x: 10.4, y: 1.55, w: 2.3, h: 0.85, fontSize: 36, bold: true, color: C.pri, fontFace: FONT });
    s.addText('de los ítems clave reportados', { x: 0.6, y: 2.3, w: 9, h: 0.4, fontSize: 14, color: C.muted, fontFace: FONT });
    if (faltan.length) {
      s.addText('No reportado o no encontrado:', { x: 0.6, y: 2.95, w: 12, h: 0.45, fontSize: 18, bold: true, color: C.ink, fontFace: FONT });
      s.addText(vineta(faltan.slice(0, 8).map((t) => corto(t, 110))), { x: 0.6, y: 3.45, w: 12.1, h: 3.4, fontSize: faltan.length > 5 ? 14 : 16, color: C.ink, valign: 'top', fontFace: FONT });
    }
    s.addNotes('Ítems clave seleccionados y abreviados de ' + g.nombre + '. Consultar la lista oficial completa en la red EQUATOR.');
  }

  // 12. Conclusión ---------------------------------------------------------------------------
  {
    const s = nueva('Conclusión', '¿Cambia mi práctica?', 'cuidado');
    const partes = [];
    const veredicto = (coincide || lcIA) ? lcIA?.veredicto : '';
    const principal = veredicto || ia?.conclusion || E.lc.conclusion || `Validez interna ${sx.validez.toLowerCase()} (${sx.si} de ${sx.total} criterios). Completar la conclusión de la lectura crítica.`;
    caja(s, 0.6, 1.6, 12.1, 2.35, C.pri2, C.pri);
    s.addShape(pptx.shapes.RECTANGLE, { x: 0.6, y: 1.6, w: 0.12, h: 2.35, fill: { color: C.pri }, line: { color: C.pri } });
    s.addText(corto(principal, 420), { x: 0.95, y: 1.65, w: 11.6, h: 2.25, fontSize: principal.length > 300 ? 18 : 22, bold: true, color: C.ink, valign: 'middle', fontFace: FONT });
    if (lcIA?.importancia_resultados) partes.push(['Importancia de los resultados', lcIA.importancia_resultados]);
    if (ia?.aplicabilidad_clinica || lcIA?.aplicabilidad) partes.push(['Aplicabilidad', ia?.aplicabilidad_clinica || lcIA.aplicabilidad]);
    if (E.lc.conclusion && E.lc.conclusion !== principal) partes.push(['Mi conclusión', E.lc.conclusion]);
    let y = 4.15;
    const h = partes.length ? Math.min(1.45, 2.8 / partes.length) : 0;
    partes.forEach(([k, v]) => {
      s.addText([{ text: k + ': ', options: { bold: true, color: C.pri } }, { text: corto(v, 300), options: { color: C.ink } }], { x: 0.6, y, w: 12.1, h, fontSize: 15, valign: 'top', fontFace: FONT });
      y += h;
    });
  }

  // 12a. Preguntas para el autor ---------------------------------------------------------------
  if (ia?.preguntas_autor?.length) {
    const pa = ia.preguntas_autor.slice(0, 5);
    const s = nueva('Preguntas para el autor', 'Si lo tuviéramos en una entrevista');
    const alto = Math.min(5.3 / pa.length, 1.75);
    pa.forEach((x, i) => {
      const y = 1.55 + i * alto;
      s.addShape(pptx.shapes.OVAL, { x: 0.6, y: y + 0.05, w: 0.5, h: 0.5, fill: { color: C.pri }, line: { color: C.pri } });
      s.addText(String(i + 1), { x: 0.6, y: y + 0.05, w: 0.5, h: 0.5, fontSize: 16, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', fontFace: FONT, margin: 0 });
      const chico = pa.length > 4 ? 11 : pa.length > 3 ? 12 : 14;
      s.addText([{ text: corto(x.pregunta, 220), options: { bold: true, color: C.ink, breakLine: true } },
        { text: 'Por qué surge: ', options: { bold: true, fontSize: chico, color: C.pri } }, { text: corto(x.por_que, 200), options: { fontSize: chico, color: C.muted, breakLine: true } },
        { text: 'Qué cambiaría la respuesta: ', options: { bold: true, fontSize: chico, color: C.acc } }, { text: corto(x.que_cambiaria, 200), options: { fontSize: chico, color: C.muted } }],
        { x: 1.3, y, w: 11.4, h: alto - 0.08, fontSize: pa.length > 4 ? 15 : 17, valign: 'top', fontFace: FONT, margin: 0.03 });
    });
    s.addNotes(pa.map((x, i) => `${i + 1}. ${x.pregunta}\nPor qué surge: ${x.por_que}\nQué cambiaría la respuesta: ${x.que_cambiaria}`).join('\n\n'));
  }
  if (ia?.preguntas_charla?.length) {
    const pc = ia.preguntas_charla.slice(0, 5);
    const s = nueva('Charla con el autor', 'Preguntas para conversar');
    const alto = Math.min(5.3 / pc.length, 1.4);
    pc.forEach((x, i) => {
      const y = 1.55 + i * alto;
      s.addShape(pptx.shapes.OVAL, { x: 0.6, y: y + 0.05, w: 0.5, h: 0.5, fill: { color: C.acc }, line: { color: C.acc } });
      s.addText(String(i + 1), { x: 0.6, y: y + 0.05, w: 0.5, h: 0.5, fontSize: 16, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', fontFace: FONT, margin: 0 });
      s.addText([{ text: corto(x.pregunta, 220), options: { bold: true, color: C.ink, breakLine: true } },
        { text: corto(x.para_que, 200), options: { fontSize: pc.length > 4 ? 12 : 14, color: C.muted } }],
        { x: 1.3, y, w: 11.4, h: alto - 0.08, fontSize: pc.length > 4 ? 16 : 18, valign: 'top', fontFace: FONT, margin: 0.03 });
    });
    s.addNotes(pc.map((x, i) => `${i + 1}. ${x.pregunta}\nQué aporta: ${x.para_que}`).join('\n\n'));
  }

  if (cuest) {
    preguntas('post', 'Postest');
    const s = nueva('Respuestas', 'Pretest y postest', 'check');
    const cab = (t) => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: C.pri }, align: 'center' } });
    const filas = [[{ text: 'Tema', options: { bold: true, color: 'FFFFFF', fill: { color: C.pri } } }, cab('Pretest'), cab('Postest')],
      ...cuest.map((p, i) => [{ text: `${i + 1}. ${corto(p.tema, 110)}`, options: { fill: { color: i % 2 ? 'FFFFFF' : C.gris2 } } },
        ...['pre', 'post'].map((k) => ({ text: p[k].vf ? ['V', 'F'][p[k].correcta] : LETRA[p[k].correcta], options: { bold: true, color: C.ok, align: 'center', fill: { color: i % 2 ? 'FFFFFF' : C.gris2 } } }))])];
    s.addTable(filas, { x: 0.6, y: 1.6, w: 12.1, colW: [8.9, 1.6, 1.6], fontSize: 18, fontFace: FONT, color: C.ink, border: { type: 'solid', color: C.line, pt: 1 }, valign: 'middle', margin: 0.1, rowH: 0.75 });
    const res = E.cuestionario.resultados;
    if (res) {
      // Resultados: gráfico de aciertos por pregunta y números principales
      const st = res.stats, pr = st.prueba;
      const r1 = nueva('Resultados del pretest y postest', 'Cuánto aprendimos', 'check');
      r1.addChart(pptx.charts.BAR, [
        { name: 'Pretest', labels: st.porPregunta.map((x) => `${x.i + 1}. ${corto(x.tema, 28)}`), values: st.porPregunta.map((x) => Math.round((x.pre || 0) * 100)) },
        { name: 'Postest', labels: st.porPregunta.map((x) => `${x.i + 1}. ${corto(x.tema, 28)}`), values: st.porPregunta.map((x) => Math.round((x.post || 0) * 100)) },
      ], { x: 0.6, y: 1.5, w: 7.6, h: 5.4, barDir: 'bar', barGrouping: 'clustered', chartColors: ['E9C46A', '57A773'], showLegend: true, legendPos: 'b', legendFontSize: 12,
        showValue: true, dataLabelFontSize: 10, dataLabelFormatCode: '0"%"', valAxisMaxVal: 100, valAxisMinVal: 0, valAxisHidden: true, valGridLine: { style: 'none' }, catAxisLabelFontSize: 12, catAxisOrientation: 'maxMin',
        showTitle: true, title: '% de respuestas correctas por pregunta', titleFontSize: 14, catAxisLabelFontFace: FONT, legendFontFace: FONT, titleFontFace: FONT });
      const dato = (y, grande, chico, col = C.pri) => {
        r1.addText(grande, { x: 8.5, y, w: 4.2, h: 0.65, fontSize: 30, bold: true, color: col, fontFace: FONT, margin: 0 });
        r1.addText(chico, { x: 8.5, y: y + 0.62, w: 4.2, h: 0.55, fontSize: 13, color: C.muted, fontFace: FONT, margin: 0, valign: 'top' });
      };
      dato(1.6, `${st.nPre} / ${st.nPost}`, `respondieron pretest / postest (${st.nPares} los dos)`);
      dato(2.95, `${numR(st.mediaPre)} → ${numR(st.mediaPost)}`, `promedio de correctas (de ${st.nPreguntas})`);
      if (pr) dato(4.3, `${pr.media >= 0 ? '+' : ''}${numR(pr.media)}`, `mejora por participante · IC 95 % ${numR(pr.ic[0])} a ${numR(pr.ic[1])} · ${fmtP(pr.p)}`, pr.media > 0 ? C.ok : C.pri);
      if (st.ganancia != null) dato(5.65, pct(st.ganancia), 'ganancia normalizada (de lo que les faltaba saber)');
      r1.addNotes('Prueba t pareada sobre los participantes que hicieron los dos tests. ' + (res.evaluacion?.interpretacion_estadistica || ''));
      if (res.evaluacion) {
        const ev = res.evaluacion;
        const r2 = nueva('Evaluación del ateneo', 'Conclusión', 'cuidado');
        caja(r2, 0.6, 1.55, 12.1, 1.35, C.pri2, C.pri);
        r2.addText(corto(ev.conclusion, 300), { x: 0.85, y: 1.6, w: 11.7, h: 1.25, fontSize: 18, bold: true, color: C.ink, valign: 'middle', fontFace: FONT });
        const col = (x, titulo, items, color) => {
          r2.addText(titulo, { x, y: 3.15, w: 5.9, h: 0.45, fontSize: 17, bold: true, color, fontFace: FONT });
          r2.addText(vineta((items || []).slice(0, 4).map((t) => corto(t, 170))), { x, y: 3.6, w: 5.9, h: 3.3, fontSize: 14, color: C.ink, valign: 'top', fontFace: FONT });
        };
        col(0.6, 'Lo que se aprendió', ev.logros, C.ok);
        col(6.8, 'Para reforzar', ev.a_reforzar, C.acc);
        r2.addNotes([ev.resumen, ...(ev.recomendaciones || []).map((x) => '• ' + x)].join('\n'));
      }
    }
    s.addNotes(cuest.map((p, i) => `${i + 1}. Pretest ${p.pre.vf ? p.pre.opciones[p.pre.correcta] : LETRA[p.pre.correcta]}: ${p.pre.explicacion} | Postest ${p.post.vf ? p.post.opciones[p.post.correcta] : LETRA[p.post.correcta]}: ${p.post.explicacion}`).join('\n'));
  }

  // 12b. Términos para entender el análisis ---------------------------------------------------
  if (ia) {
    const texto = [ia.resumen, ...(ia.resultados_clave || []).flatMap((r) => [r.desenlace, r.resultado, r.interpretacion]), ia.estadistica,
      ia.riesgo_sesgo?.herramienta, ...(ia.limitaciones || []), ia.conclusion].join(' \n ');
    const terms = terminosEn(texto, 8);
    if (terms.length >= 2) {
      const s = nueva('Términos para entender este análisis', 'Glosario');
      const primera = (d) => { const m = /^.*?[.;](?=\s|$)/.exec(d); return corto(m ? m[0] : d, 190); };
      s.addTable(terms.map((x, i) => [
        { text: x.t + (x.s ? ` (${corto(x.s.split(/,\s*/)[0], 20)})` : ''), options: { bold: true, color: C.pri, fill: { color: i % 2 ? 'FFFFFF' : C.gris2 } } },
        { text: primera(x.d), options: { fill: { color: i % 2 ? 'FFFFFF' : C.gris2 } } },
      ]), { x: 0.6, y: 1.55, w: 12.1, colW: [3.6, 8.5], fontSize: terms.length > 6 ? 13 : 15, fontFace: FONT, color: C.ink, border: { type: 'solid', color: C.line, pt: 1 }, valign: 'middle', margin: 0.08 });
      s.addNotes(terms.map((x) => `${x.t}: ${x.d}${x.i ? ' Cómo interpretarlo: ' + x.i : ''}`).join('\n\n') + '\n\nDiccionario completo: cirugiademanosalta.com/evidencia/glosario.html');
    }
  }

  // 13. Para seguir leyendo ------------------------------------------------------------------
  const sim = similares.filter((x) => x.titulo).slice(0, 5);
  if (sim.length) {
    const s = nueva('Para seguir leyendo', 'Evidencia relacionada', 'flecha');
    sim.forEach((x, i) => {
      const y = 1.6 + i * 1.05;
      const j = String(x.nivel?.jbjs || '—').replace(/[^IV].*/, '') || '—';
      caja(s, 0.6, y, 0.85, 0.85, NIVEL_COLOR[j] || '8A8494');
      s.addText(j, { x: 0.6, y, w: 0.85, h: 0.85, fontSize: 20, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', fontFace: FONT });
      s.addText([
        { text: corto(x.titulo, 150), options: { bold: true, color: C.ink, breakLine: true } },
        { text: `${DISENOS[x.disenoId]?.nombre || ''} · ${corto(x.revista, 40)} ${x.anio || ''}${x.pmid ? ' · PMID ' + x.pmid : x.doi ? ' · doi ' + x.doi : ''}`, options: { color: C.muted, fontSize: 12 } },
      ], { x: 1.6, y: y - 0.05, w: 11.1, h: 0.95, fontSize: 15, valign: 'middle', fontFace: FONT });
    });
    s.addNotes('Nivel JBJS estimado según el tipo de publicación indexado; confirmar con la lectura de cada artículo.');
  }

  // Cierre: referencia completa
  {
    const s = nueva('Referencia', 'Fuente');
    s.addText([
      { text: [a.autores, a.titulo + '.', a.revista, a.anio].filter(Boolean).join(' ') + (a.doi ? ` doi:${a.doi}` : '') + (a.pmid ? ` PMID ${a.pmid}` : ''), options: { breakLine: true } },
      { text: ' ', options: { breakLine: true } },
      { text: 'Niveles de evidencia: Oxford CEBM 2011 y JBJS. Lectura crítica basada en el enfoque CASPe / JBI. Guías de reporte: red EQUATOR.', options: { fontSize: 13, color: C.muted, breakLine: true } },
      ...(E.ia ? [{ text: 'Análisis asistido por IA: verificar los datos críticos en el artículo original.', options: { fontSize: 13, color: C.muted } }] : []),
    ], { x: 0.6, y: 1.7, w: 12.1, h: 4.8, fontSize: 18, color: C.ink, valign: 'top', fontFace: FONT });
  }

  // Cierre con la marca y el contacto
  if (M.logo) {
    const s = pptx.addSlide();
    num++;
    if (M.fondo) s.background = { data: M.fondo }; else s.background = { color: C.pri2 };
    s.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x: 2.67, y: 0.9, w: 8, h: 5.7, fill: { color: 'FFFFFF', transparency: 4 }, line: { color: 'FFFFFF' }, rectRadius: 0.15 });
    img(s, 'logo', (13.33 - 1.15 * MARCA.logo[1]) / 2, 1.4, 1.15);
    s.addText('Cirugía de Mano · Salta', { x: 2.67, y: 2.8, w: 8, h: 0.55, fontSize: 24, bold: true, color: C.pri, align: 'center', fontFace: FONT });
    const filas = ['web', 'whatsapp', 'mail', 'instagram'].filter((k) => CONTACTO[k]).map((k) => [k, CONTACTO[k]]);
    filas.forEach(([k, txt], i) => {
      const y = 3.6 + i * (filas.length > 3 ? 0.47 : 0.6);
      if (M[k]) img(s, k, 4.55 + (0.42 - 0.38 * MARCA[k][1]) / 2, y + 0.04, 0.38);
      s.addText(txt, { x: 5.15, y, w: 4.8, h: 0.46, fontSize: 17, color: C.ink, valign: 'middle', fontFace: FONT });
    });
    s.addText('¿Preguntas?', { x: 2.67, y: 5.65, w: 8, h: 0.55, fontSize: 22, bold: true, color: C.acc, align: 'center', fontFace: FONT });
  }

  const nombre = 'lectura-critica-' + (a.titulo || 'articulo').normalize('NFD').replace(/[^\w\s-]/g, '').trim().split(/\s+/).slice(0, 6).join('-').toLowerCase() + '.pptx';
  await pptx.writeFile({ fileName: nombre });
  return nombre;
}

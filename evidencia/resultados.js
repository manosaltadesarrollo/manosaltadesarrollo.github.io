// Resultados del pretest y postest: corrige las respuestas de los formularios de
// Google con las respuestas correctas de la app y calcula la mejora (por
// participante y por pregunta), con una prueba t pareada.

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// ── Distribución t de Student ───────────────────────────────────────────────
function lgamma(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const k of c) ser += k / ++y;
  return -tmp + Math.log(2.5066282746310005 * ser / x);
}
function betacf(a, b, x) {
  let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < 1e-30) d = 1e-30;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 200; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 3e-12) break;
  }
  return h;
}
function betai(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
}
// p bilateral para un estadístico t con gl grados de libertad
export const pT = (t, gl) => betai(gl / 2, 0.5, gl / (gl + t * t));
// valor crítico t (bilateral, 95 %)
export function tCritico(gl, alfa = 0.05) {
  let lo = 0, hi = 100;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (pT(m, gl) > alfa) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

// ── Corrección ──────────────────────────────────────────────────────────────
// Título de la pregunta en el formulario: "3. Verdadero o falso: …" → índice 2
const indiceDe = (titulo) => { const m = /^\s*(\d+)\./.exec(titulo || ''); return m ? Number(m[1]) - 1 : -1; };

function corregir(c, k, respuestas) {
  // Si alguien respondió más de una vez, vale la última respuesta.
  const porNombre = new Map();
  [...(respuestas || [])].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).forEach((r) => {
    const n = norm(r.nombre) || 'anónimo ' + porNombre.size;
    const aciertos = c.preguntas.map((p, i) => {
      const q = p[k];
      const titulo = Object.keys(r.respuestas || {}).find((t) => indiceDe(t) === i);
      if (!titulo) return null; // sin respuesta
      return norm(r.respuestas[titulo]) === norm(q.opciones[q.correcta]);
    });
    porNombre.set(n, { nombre: String(r.nombre || '').trim() || 'Sin nombre', aciertos, puntaje: aciertos.filter(Boolean).length });
  });
  return porNombre;
}

const media = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const desvio = (a) => { if (a.length < 2) return NaN; const m = media(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };

// datos = { pre: [{nombre, fecha, respuestas: {titulo: texto}}], post: [...] }
export function calcular(c, datos) {
  const n = c.preguntas.length;
  const pre = corregir(c, 'pre', datos.pre), post = corregir(c, 'post', datos.post);
  const participantes = [...new Set([...pre.keys(), ...post.keys()])].map((k) => ({
    nombre: (pre.get(k) || post.get(k)).nombre,
    pre: pre.get(k)?.puntaje ?? null,
    post: post.get(k)?.puntaje ?? null,
  })).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const pares = participantes.filter((p) => p.pre != null && p.post != null);
  const dif = pares.map((p) => p.post - p.pre);
  let prueba = null;
  if (pares.length >= 2) {
    const m = media(dif), de = desvio(dif), gl = pares.length - 1, ee = de / Math.sqrt(pares.length);
    if (ee > 0) {
      const t = m / ee, tc = tCritico(gl);
      prueba = { media: m, de, gl, t, p: pT(Math.abs(t), gl), ic: [m - tc * ee, m + tc * ee], dz: m / de };
    } else prueba = { media: m, de: 0, gl, t: null, p: m === 0 ? 1 : 0, ic: [m, m], dz: null };
  }
  // Ganancia normalizada de Hake: cuánto de lo que les faltaba aprendieron
  const ganancias = pares.filter((p) => p.pre < n).map((p) => (p.post - p.pre) / (n - p.pre));
  const porPregunta = c.preguntas.map((p, i) => {
    const tasa = (mapa) => { const v = [...mapa.values()].map((x) => x.aciertos[i]).filter((x) => x != null); return v.length ? v.filter(Boolean).length / v.length : null; };
    const a = tasa(pre), b = tasa(post);
    let estado = 'sin_datos';
    if (a != null && b != null) {
      if (b >= 0.8 && b - a >= 0.2) estado = 'aprendido';
      else if (a >= 0.8 && b >= 0.8) estado = 'ya_sabido';
      else if (b < 0.6) estado = 'reforzar';
      else if (b - a < 0) estado = 'empeoro';
      else estado = 'mejoro_parcial';
    }
    return { i, tema: p.tema, pre: a, post: b, cambio: a != null && b != null ? b - a : null, estado, figura: !!(p.pre.figura || p.post.figura) };
  });
  return {
    nPreguntas: n,
    nPre: pre.size, nPost: post.size, nPares: pares.length,
    mediaPre: media([...pre.values()].map((x) => x.puntaje)), mediaPost: media([...post.values()].map((x) => x.puntaje)),
    mejoraron: dif.filter((d) => d > 0).length, igual: dif.filter((d) => d === 0).length, empeoraron: dif.filter((d) => d < 0).length,
    ganancia: ganancias.length ? media(ganancias) : null,
    prueba, porPregunta, participantes,
  };
}

export const ESTADO = {
  aprendido: ['ok', 'Aprendido'],
  ya_sabido: ['gris', 'Ya lo sabían'],
  mejoro_parcial: ['warn', 'Mejoró en parte'],
  reforzar: ['danger', 'Reforzar'],
  empeoro: ['danger', 'Empeoró'],
  sin_datos: ['gris', 'Sin datos'],
};

const pct = (x) => (x == null || Number.isNaN(x) ? '—' : Math.round(x * 100) + ' %');
const num = (x, d = 1) => (x == null || Number.isNaN(x) ? '—' : x.toFixed(d).replace('.', ','));
export const fmtP = (p) => (p == null ? '—' : p < 0.001 ? 'p < 0,001' : 'p = ' + p.toFixed(p < 0.01 ? 3 : 2).replace('.', ','));
export { pct, num };

// Resumen agregado (sin nombres) para la IA y el informe.
export function resumenParaIA(c, st) {
  return {
    preguntas_por_test: st.nPreguntas,
    respondieron_pretest: st.nPre, respondieron_postest: st.nPost, pareados: st.nPares,
    promedio_pretest: Number(num(st.mediaPre, 2).replace(',', '.')), promedio_postest: Number(num(st.mediaPost, 2).replace(',', '.')),
    mejoraron: st.mejoraron, igual: st.igual, empeoraron: st.empeoraron,
    ganancia_normalizada: st.ganancia == null ? null : Math.round(st.ganancia * 100) / 100,
    prueba_t_pareada: st.prueba && { diferencia_media: +st.prueba.media.toFixed(2), ic95: st.prueba.ic.map((x) => +x.toFixed(2)), p: st.prueba.p == null ? null : +st.prueba.p.toFixed(4), d_de_cohen: st.prueba.dz == null ? null : +st.prueba.dz.toFixed(2) },
    por_pregunta: st.porPregunta.map((x) => ({
      numero: x.i + 1, tema: x.tema, con_imagen: x.figura,
      pretest: { enunciado: c.preguntas[x.i].pre.enunciado, correcta: c.preguntas[x.i].pre.opciones[c.preguntas[x.i].pre.correcta], aciertos: pct(x.pre) },
      postest: { enunciado: c.preguntas[x.i].post.enunciado, correcta: c.preguntas[x.i].post.opciones[c.preguntas[x.i].post.correcta], aciertos: pct(x.post) },
      categoria: ESTADO[x.estado][1],
    })),
  };
}

// Texto (Markdown) de los resultados y la evaluación.
export function resultadosMarkdown(st, ev, h = '##') {
  const L = [`${h} Resultados del pretest y postest`, ''];
  L.push(`- Respondieron: ${st.nPre} el pretest y ${st.nPost} el postest (${st.nPares} con ambos).`);
  L.push(`- Promedio: ${num(st.mediaPre)} de ${st.nPreguntas} en el pretest y ${num(st.mediaPost)} de ${st.nPreguntas} en el postest.`);
  if (st.prueba) L.push(`- Mejora promedio por participante: ${st.prueba.media >= 0 ? '+' : ''}${num(st.prueba.media)} respuestas correctas (IC 95 % ${num(st.prueba.ic[0])} a ${num(st.prueba.ic[1])}; ${fmtP(st.prueba.p)}, prueba t pareada).`);
  if (st.nPares) L.push(`- Mejoraron ${st.mejoraron}, quedaron igual ${st.igual} y empeoraron ${st.empeoraron}.`);
  if (st.ganancia != null) L.push(`- Ganancia normalizada: ${pct(st.ganancia)} de lo que les faltaba saber.`);
  L.push('', '| # | Tema | Pretest | Postest | Cambio | |', '|---|---|---|---|---|---|');
  st.porPregunta.forEach((x) => L.push(`| ${x.i + 1} | ${x.tema} | ${pct(x.pre)} | ${pct(x.post)} | ${x.cambio == null ? '—' : (x.cambio >= 0 ? '+' : '') + Math.round(x.cambio * 100) + ' pp'} | ${ESTADO[x.estado][1]} |`));
  if (ev) {
    L.push('', `${h}# Evaluación`, '', ev.resumen, '');
    if (ev.interpretacion_estadistica) L.push(`**Cómo leer los números:** ${ev.interpretacion_estadistica}`, '');
    if (ev.logros?.length) L.push('**Lo que se aprendió:**', ...ev.logros.map((x) => '- ' + x), '');
    if (ev.a_reforzar?.length) L.push('**Para reforzar:**', ...ev.a_reforzar.map((x) => '- ' + x), '');
    if (ev.recomendaciones?.length) L.push('**Para el próximo ateneo:**', ...ev.recomendaciones.map((x) => '- ' + x), '');
    L.push(`**Conclusión:** ${ev.conclusion}`);
  }
  return L.join('\n');
}

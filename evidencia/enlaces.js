// Enlaces al diccionario: subraya los términos técnicos (OR, IC 95 %, valor p,
// curva ROC, sensibilidad, sesgos…) en los textos de la app. Al tocarlos se abre
// la definición del diccionario, con ejemplo y cómo interpretarla.
import { TERMINOS, CATEGORIAS } from './glosario.js?v=20261211b';

const base = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const slug = (s) => base(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const URL_GLOSARIO = 'glosario.html';

// Siglas ambiguas o palabras demasiado comunes que no se enlazan solas.
const NO_ENLAZAR = new Set(['s', 'e', 'ma', 'ra', 'rs', 'sr', 'de', 'dm', 'md', 'coi', 'gpc', 'riesgo', 'chance', 'momio', 'poder', 'power', 'beta', 'alfa',
  'seguimiento', 'interaccion', 'aplicabilidad', 'retraccion', 'guideline', 'effect size', 'de intervencion', 'cohort study', 'case series', 'case report', 'imputacion multiple',
  'emparejamiento', 'gaussiana', 'tasa de eventos', 'multivariado', 'calidad de la evidencia']);
// Formas frecuentes en los textos que no figuran como sinónimos.
const EXTRA = {
  'Intervalo de confianza': ['IC 95 %', 'IC 95%', 'IC del 95 %', 'IC del 95%', 'IC95%', 'IC95', 'intervalos de confianza', 'IC'],
  'Valor p': ['p < 0,05', 'p<0,05', 'p < 0.05', 'p<0.05', 'valores p', 'estadísticamente significativ[oa]s?', 'significación estadística', 'no significativ[oa]s?'],
  'Odds ratio': ['ORs', 'odds ratios'],
  'Riesgo relativo': ['riesgos relativos'],
  'Hazard ratio': ['hazard ratios'],
  'Curva ROC': ['ROC', 'curvas ROC'],
  'Área bajo la curva': ['AUC', 'área bajo la curva ROC'],
  'Regresión logística': ['regresión logística múltiple', 'regresión logística multivariable'],
  'Análisis multivariable': ['multivariable', 'multivariante', 'regresión múltiple'],
  'Medida ajustada': ['ajustado por', 'ORa', 'OR ajustado'],
  'Potencia estadística': ['potencia', 'poder estadístico', 'subpotenciado'],
  'Error tipo II': ['error beta'],
  'Diferencia mínima clínicamente importante': ['DMCI', 'MCID', 'diferencia mínima clínicamente relevante', 'mínima diferencia clínicamente importante'],
  'Sensibilidad': ['sensibilidades'],
  'Especificidad': ['especificidades'],
  'Comparaciones múltiples': ['comparaciones múltiples', 'multiplicidad'],
  'Análisis de supervivencia': ['Kaplan-Meier', 'regresión de Cox', 'log-rank'],
  'Confiabilidad y concordancia': ['kappa', 'ICC', 'concordancia interobservador', 'confiabilidad'],
  'Confusión': ['confusores', 'confusor', 'factores de confusión', 'factor de confusión', 'variables de confusión'],
  'Análisis por intención de tratar': ['intención de tratar', 'ITT'],
};

const PRIORIDAD = ['efecto', 'estadistica', 'diagnostico', 'sesgos', 'revisiones', 'ensayos', 'desenlaces', 'niveles', 'herramientas', 'disenos', 'mbe'];
const POR_ID = new Map();
let REGEX = null;
const FORMAS = new Map(); // forma (base) → { id, exacta (sigla, distingue mayúsculas) }

function preparar() {
  if (REGEX) return;
  const formas = [];
  const agregar = (forma, x, regex = false) => {
    const f = forma.trim();
    if (!f || NO_ENLAZAR.has(base(f))) return;
    const sigla = !regex && /^[A-Z0-9][A-Za-z0-9²+−-]{0,6}$/.test(f) && /[A-Z]{2}/.test(f);
    if (!sigla && !regex && f.length < 4) return;
    const k = regex ? 're:' + f : sigla ? f : base(f);
    if (FORMAS.has(k)) return;
    FORMAS.set(k, { id: x.id, sigla, regex });
    formas.push({ f, k, sigla, regex });
  };
  const ordenados = [...TERMINOS].sort((a, b) => PRIORIDAD.indexOf(a.c) - PRIORIDAD.indexOf(b.c));
  for (const x0 of ordenados) {
    const x = { ...x0, id: 't-' + slug(x0.t) };
    POR_ID.set(x.id, x);
    agregar(x.t, x);
    (x.s || '').split(/,\s*/).forEach((s) => agregar(s, x));
    (EXTRA[x.t] || []).forEach((s) => agregar(s, x, /[[\]?]/.test(s)));
  }
  // Más largas primero: "odds ratio ajustado" antes que "odds ratio".
  formas.sort((a, b) => b.f.length - a.f.length);
  const patron = (x) => x.regex ? x.f : x.f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  REGEX = new RegExp(`(?<![\\p{L}\\p{N}])(?:${formas.map(patron).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
}

function terminoDe(m) {
  if (FORMAS.has(m) && FORMAS.get(m).sigla) return FORMAS.get(m).id;
  const b = base(m).replace(/\s+/g, ' ');
  const f = FORMAS.get(b);
  if (f && !f.sigla) return f.id;
  for (const [k, v] of FORMAS) if (v.regex && new RegExp('^(?:' + k.slice(3) + ')$', 'iu').test(m)) return v.id;
  return null; // sigla con otras mayúsculas (p. ej. "or" en inglés)
}

const EXCLUIR = 'a,button,h1,h2,textarea,input,select,option,label,mark,script,style,.evid:not(.ia),.textofuente,.fig-mini,.no-gl,.est-tag,.pill,code';
const BLOQUE = 'p,li,td,th,.conclusion,.alert,.cexp,.cq,.fig-card,div';

// Recorre el contenedor y convierte en enlaces la primera aparición de cada término por bloque.
export function enlazarEn(raiz) {
  if (!raiz) return;
  preparar();
  const usados = new WeakMap();
  const tw = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.nodeValue.trim().length > 1 && !n.parentElement.closest(EXCLUIR) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  const nodos = [];
  while (tw.nextNode()) nodos.push(tw.currentNode);
  for (const n of nodos) {
    const t = n.nodeValue;
    REGEX.lastIndex = 0;
    if (!REGEX.test(t)) continue;
    const bloque = n.parentElement.closest(BLOQUE) || raiz;
    if (!usados.has(bloque)) usados.set(bloque, new Set());
    const ya = usados.get(bloque);
    const frag = document.createDocumentFragment();
    let ult = 0, cambio = false;
    REGEX.lastIndex = 0;
    for (const m of t.matchAll(REGEX)) {
      const id = terminoDe(m[0]);
      if (!id || ya.has(id)) continue;
      ya.add(id);
      frag.append(t.slice(ult, m.index));
      const a = document.createElement('a');
      a.className = 'gl';
      a.href = `${URL_GLOSARIO}#${id}`;
      a.dataset.gl = id;
      a.textContent = m[0];
      a.title = 'Ver la definición';
      frag.append(a);
      ult = m.index + m[0].length;
      cambio = true;
    }
    if (!cambio) continue;
    frag.append(t.slice(ult));
    n.replaceWith(frag);
  }
}

// Ventana con la definición.
function mostrar(id) {
  const x = POR_ID.get(id);
  if (!x) return;
  let d = document.getElementById('dlg-gl');
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'dlg-gl';
    d.className = 'dlg-gl';
    document.body.appendChild(d);
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-cerrar]')) d.close(); });
  }
  d.innerHTML = `<div class="gl-caja">
    <div class="row" style="justify-content:space-between;align-items:flex-start;gap:10px">
      <div><div class="gl-cat">${esc(CATEGORIAS[x.c] || '')}</div><h3 style="margin:2px 0 0">${esc(x.t)}</h3>${x.s ? `<div class="sub">${esc(x.s)}</div>` : ''}</div>
      <button class="btn sm" type="button" data-cerrar>Cerrar</button>
    </div>
    <p>${esc(x.d)}</p>
    ${x.e ? `<div class="gl-ej"><b>Ejemplo:</b> ${esc(x.e)}</div>` : ''}
    ${x.i ? `<div class="gl-int"><b>Cómo interpretarlo:</b> ${esc(x.i)}</div>` : ''}
    ${x.o ? `<p class="sub"><b>Ojo:</b> ${esc(x.o)}</p>` : ''}
    <p style="margin:12px 0 0"><a href="${URL_GLOSARIO}#${esc(id)}" target="_blank" data-dicc>Ver en el diccionario →</a></p>
  </div>`;
  d.showModal();
}
document.addEventListener('click', (e) => {
  // "Ver en el diccionario": abrir con referencia a esta pestaña para pasarle la sesión.
  const v = e.target.closest('a[data-dicc]');
  if (v && !e.metaKey && !e.ctrlKey) { e.preventDefault(); window.open(v.href, '_blank'); return; }
  const a = e.target.closest('a.gl[data-gl]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  mostrar(a.dataset.gl);
});

// Términos usados en un texto (para el informe y las diapositivas).
export function terminosEn(texto, max = 12) {
  preparar();
  const ids = [];
  for (const m of String(texto || '').matchAll(REGEX)) {
    const id = terminoDe(m[0]);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids.slice(0, max).map((id) => POR_ID.get(id));
}

// Markdown: la primera aparición de cada término enlaza al diccionario publicado.
export function enlazarMarkdown(md, urlBase) {
  preparar();
  const ya = new Set();
  return md.split('\n').map((linea) => {
    if (/^#|^\s*$|^>/.test(linea)) return linea;
    // no tocar enlaces ni texto entre comillas « » (citas textuales)
    return linea.split(/(\[[^\]]*\]\([^)]*\)|«[^»]*»|“[^”]*”)/).map((parte, i) => (i % 2 ? parte : parte.replace(REGEX, (m) => {
      const id = terminoDe(m);
      if (!id || ya.has(id)) return m;
      ya.add(id);
      return `[${m}](${urlBase}#${id})`;
    }))).join('');
  }).join('\n');
}

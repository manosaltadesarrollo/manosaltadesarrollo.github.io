import { CATEGORIAS, TERMINOS, ESCALAS } from './glosario.js?v=20261209c';
import * as Acceso from './acceso.js?v=20261209c';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const base = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const slug = (s) => base(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const letra = (t) => base(t)[0].toUpperCase();

const textoTablas = (x) => (x.x || []).map((t) => [t.t, ...(t.h || []), ...t.f.flat()].join(' ')).join(' ');
const TODOS = TERMINOS.map((x) => ({ ...x, id: 't-' + slug(x.t), _b: base([x.t, x.s, x.d, x.e, x.o, x.i, textoTablas(x)].join(' ')) }))
  .sort((a, b) => a.t.localeCompare(b.t, 'es'));
const porNombre = new Map();
TODOS.forEach((x) => { porNombre.set(base(x.t), x); (x.s || '').split(/,\s*/).forEach((s) => s && !porNombre.has(base(s)) && porNombre.set(base(s), x)); });

// ── Vistas ───────────────────────────────────────────────────────────────────
function vista(nombre) {
  document.querySelectorAll('[data-vista]').forEach((b) => b.classList.toggle('on', b.dataset.vista === nombre));
  ['terminos', 'escalas', 'repaso', 'preguntar'].forEach((v) => $('#v-' + v).classList.toggle('hidden', v !== nombre));
  if (nombre === 'repaso') siguiente();
  if (nombre === 'preguntar') setTimeout(() => $('#ia-q').focus(), 50);
}
document.querySelectorAll('[data-vista]').forEach((b) => b.addEventListener('click', () => { vista(b.dataset.vista); history.replaceState(null, '', '#' + b.dataset.vista); }));

// ── Términos ─────────────────────────────────────────────────────────────────
let cat = '';
function resaltar(texto, q) {
  const t = esc(texto);
  if (!q) return t;
  const b = base(t);
  const out = [];
  let i = 0, j;
  while ((j = b.indexOf(q, i)) >= 0) { out.push(t.slice(i, j), '<mark>', t.slice(j, j + q.length), '</mark>'); i = j + q.length; }
  out.push(t.slice(i));
  return out.join('');
}
function verTambien(v) {
  return v.split(/;\s*/).map((n) => { const x = porNombre.get(base(n)); return x ? `<a href="#${x.id}">${esc(x.t)}</a>` : esc(n); }).join(' · ');
}
function tablasHTML(x, q) {
  return (x.x || []).map((t) => `<div class="estr"><div class="estr-t">${resaltar(t.t, q)}</div><div class="tabla-wrap"><table class="mini">
    ${t.h ? `<thead><tr>${t.h.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>` : ''}
    <tbody>${t.f.map((f) => `<tr>${f.map((c) => `<td>${resaltar(c, q)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`).join('');
}
function tarjetaHTML(x, q) {
  return `<article class="term" id="${x.id}">
    <div class="cat">${esc(CATEGORIAS[x.c])}</div>
    <h3>${resaltar(x.t, q)}${x.s ? `<span class="sig">${resaltar(x.s, q)}</span>` : ''}</h3>
    <p>${resaltar(x.d, q)}</p>
    ${tablasHTML(x, q)}
    ${x.i ? `<div class="interp"><b>Cómo interpretarlo:</b> ${resaltar(x.i, q)}</div>` : ''}
    ${x.e ? `<div class="ej"><b>Ejemplo:</b> ${resaltar(x.e, q)}</div>` : ''}
    ${x.o ? `<div class="ojo"><b>Ojo:</b> ${resaltar(x.o, q)}</div>` : ''}
    ${x.v ? `<div class="ver">Ver también: ${verTambien(x.v)}</div>` : ''}
    <button type="button" class="preg no-print" data-preguntar="${esc(x.t)}">💬 Preguntar a la IA sobre esto</button>
  </article>`;
}
function renderTerminos() {
  const q = base($('#buscar').value.trim());
  const lista = TODOS.filter((x) => (!cat || x.c === cat) && (!q || x._b.includes(q)));
  // con búsqueda: primero los que coinciden en el nombre
  if (q) lista.sort((a, b) => (base(a.t + ' ' + a.s).includes(q) ? 0 : 1) - (base(b.t + ' ' + b.s).includes(q) ? 0 : 1));
  $('#cuenta').textContent = `${lista.length} de ${TODOS.length} términos`;
  const letras = new Set(lista.map((x) => letra(x.t)));
  $('#az').innerHTML = q ? '' : 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'.split('').map((l) => letras.has(l) ? `<a href="#L-${l}">${l}</a>` : `<span>${l}</span>`).join('');
  let html = '', ult = '';
  lista.forEach((x) => {
    if (!q) { const l = letra(x.t); if (l !== ult) { ult = l; html += `<h2 class="grupo" id="L-${l}">${l}</h2>`; } }
    html += tarjetaHTML(x, q);
  });
  if (q && !lista.length) html = `<div class="card">No encontré “${esc($('#buscar').value)}”. Probá con otra palabra o con la sigla.</div>`;
  $('#lista').innerHTML = html;
}
$('#cats').innerHTML = `<button class="chip on" data-cat="">Todas</button>` + Object.entries(CATEGORIAS).map(([k, v]) => `<button class="chip" data-cat="${k}">${esc(v)}</button>`).join('');
$('#cats').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]'); if (!b) return;
  cat = b.dataset.cat;
  $('#cats').querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b));
  renderTerminos();
});
$('#buscar').addEventListener('input', renderTerminos);

// ── Escalas ──────────────────────────────────────────────────────────────────
function celdaNivel(v) {
  const m = /^(I{1,3}|IV|V|[1-5])\b/.exec(v);
  return `<td${m ? ` class="n${m[1]}"` : ''}>${esc(v)}</td>`;
}
$('#indice-escalas').innerHTML = ESCALAS.map((e) => `<a href="#escala-${e.id}">${esc(e.nombre)}</a>`).join('');
$('#escalas').innerHTML = ESCALAS.map((e) => `<section class="card escala" id="escala-${e.id}">
  <h3>${esc(e.nombre)}</h3><div class="sub">${esc(e.sub)}</div>
  <p>${esc(e.intro)}</p>
  <div class="tabla-wrap"><table><thead><tr>${e.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
  <tbody>${e.filas.map((f) => `<tr>${celdaNivel(f[0])}${f.slice(1).map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  ${e.extra ? `<div class="tabla-wrap"><table><tbody>${e.extra.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table></div>` : ''}
  ${e.nota ? `<p class="sub">${esc(e.nota)}</p>` : ''}
</section>`).join('');

// ── Repaso (tarjetas) ────────────────────────────────────────────────────────
const CLAVE = 'evidencia.glosario.repaso';
let prog = {};
try { prog = JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch { prog = {}; }
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(prog)); } catch { /* sin almacenamiento */ } };
let actual = null, abierta = false, previo = null;

$('#rep-cat').innerHTML = `<option value="">Todas las categorías</option>` + Object.entries(CATEGORIAS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
function mazo() { return TODOS.filter((x) => !$('#rep-cat').value || x.c === $('#rep-cat').value); }
function siguiente() {
  const m = mazo();
  const pend = m.filter((x) => prog[x.id] !== 'si');
  const fuente = $('#rep-pend').checked ? m.filter((x) => prog[x.id] === 'no') : pend.length ? pend : m;
  const sabidos = m.filter((x) => prog[x.id] === 'si').length;
  $('#rep-barra').style.width = (m.length ? sabidos / m.length * 100 : 0) + '%';
  $('#rep-estado').textContent = `${sabidos} de ${m.length} sabidos` + (pend.length ? '' : ' — ¡completaste esta categoría!');
  if (!fuente.length) { actual = null; $('#tarjeta').innerHTML = '<div class="tt">Nada para repasar acá</div><div class="pista">Desmarcá “Solo los que me cuesta” o elegí otra categoría.</div>'; return; }
  // prioriza los marcados para repasar; evita repetir la misma tarjeta
  const opciones = fuente.length > 1 ? fuente.filter((x) => x !== previo) : fuente;
  const peso = opciones.flatMap((x) => prog[x.id] === 'no' ? [x, x, x] : [x]);
  actual = peso[Math.floor(Math.random() * peso.length)];
  previo = actual;
  abierta = false;
  pintar();
}
function pintar() {
  const x = actual; if (!x) return;
  $('#tarjeta').innerHTML = `<div class="tt">${esc(x.t)}</div>${x.s ? `<div class="ts">${esc(x.s)}</div>` : ''}
    ${abierta ? `<div class="td"><p>${esc(x.d)}</p>${x.e ? `<p class="sub"><b>Ejemplo:</b> ${esc(x.e)}</p>` : ''}${x.o ? `<p class="sub"><b>Ojo:</b> ${esc(x.o)}</p>` : ''}${tablasHTML(x, '')}${x.i ? `<p class="sub"><b>Cómo interpretarlo:</b> ${esc(x.i)}</p>` : ''}</div>`
      : `<div class="pista">${esc(CATEGORIAS[x.c])}<br>¿Lo podés definir? Tocá para ver la respuesta.</div>`}`;
}
const voltear = () => { if (actual) { abierta = !abierta; pintar(); } };
$('#tarjeta').addEventListener('click', voltear);
$('#tarjeta').addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); voltear(); } });
const marcar = (v) => { if (actual) { prog[actual.id] = v; guardar(); } siguiente(); };
$('#rep-si').addEventListener('click', () => marcar('si'));
$('#rep-no').addEventListener('click', () => marcar('no'));
$('#rep-cat').addEventListener('change', siguiente);
$('#rep-pend').addEventListener('change', siguiente);
$('#rep-reset').addEventListener('click', () => { if (confirm('¿Borrar tu progreso de repaso?')) { prog = {}; guardar(); siguiente(); } });

// ── Preguntar a la IA ────────────────────────────────────────────────────────
// Usa la clave de API guardada por la app (cifrada con la llave de la sesión).
// Solo funciona si en esta pestaña se ingresó a la app con la clave de acceso.
const CHAT = [];
let abortar = null;
async function claveApi() {
  if (!(Acceso.hayLlave() || (await Acceso.restaurarSesion()))) return { error: 'sesion' };
  const c = localStorage.getItem('evidencia.apikey.c') || sessionStorage.getItem('evidencia.apikey.s');
  if (!c) return { error: 'clave' };
  try { return { clave: await Acceso.descifrar(JSON.parse(c)) }; } catch { return { error: 'clave' }; }
}
// Términos del diccionario relacionados con la pregunta (para darle contexto a la IA).
function relacionados(q) {
  const pal = base(q).split(/[^a-z0-9²+-]+/).filter((w) => w.length > 2);
  const pts = TODOS.map((x) => {
    const nom = base(x.t + ' ' + (x.s || ''));
    let n = 0;
    pal.forEach((w) => { if (nom.includes(w)) n += 5; else if (x._b.includes(w)) n += 1; });
    return [n, x];
  }).filter(([n]) => n > 1).sort((a, b) => b[0] - a[0]).slice(0, 6).map(([, x]) => x);
  return pal.length ? pts : [];
}
const fichaTermino = (x) => [`### ${x.t}${x.s ? ' (' + x.s + ')' : ''}`, x.d, x.o && 'Ojo: ' + x.o, x.i && 'Cómo interpretarlo: ' + x.i,
  ...(x.x || []).map((t) => `${t.t}:\n` + t.f.map((f) => '- ' + f.filter(Boolean).join(': ')).join('\n'))].filter(Boolean).join('\n');

const SISTEMA_GLOSARIO = `Sos docente de medicina basada en la evidencia y lectura crítica para residentes de ortopedia y traumatología (algunos interesados en cirugía de mano). Respondés preguntas del diccionario de evidencia científica de la app.

Cómo responder:
- En español rioplatense (voseo), claro y didáctico, para un residente de traumatología general.
- Empezá por la respuesta directa en 1-2 frases. Después explicá con un ejemplo concreto de traumatología o cirugía de mano (puede ser hipotético; aclaralo).
- Cuando la pregunta sea sobre una escala, herramienta o medida, incluí siempre una sección breve "Cómo interpretarlo" (qué significa el resultado en la práctica) y, si corresponde, "Errores frecuentes".
- Usá la información del diccionario que se te da como referencia principal. No inventes datos, puntos de corte ni citas; si algo no tiene un valor oficial o no estás seguro, decilo.
- Breve: hasta 300 palabras salvo que pidan más detalle. Formato simple: párrafos cortos, **negritas** para lo clave, listas con "- " y subtítulos con "### ". Sin tablas.`;

function mdAHtml(t) {
  const lineas = esc(t).split('\n');
  let html = '', lista = null;
  const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>');
  const cerrar = () => { if (lista) { html += `</${lista}>`; lista = null; } };
  lineas.forEach((l) => {
    let m;
    if ((m = /^\s*#{1,4}\s+(.*)/.exec(l))) { cerrar(); html += `<h4>${inline(m[1])}</h4>`; }
    else if ((m = /^\s*[-•*]\s+(.*)/.exec(l))) { if (lista !== 'ul') { cerrar(); html += '<ul>'; lista = 'ul'; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = /^\s*\d+[.)]\s+(.*)/.exec(l))) { if (lista !== 'ol') { cerrar(); html += '<ol>'; lista = 'ol'; } html += `<li>${inline(m[1])}</li>`; }
    else if (!l.trim()) cerrar();
    else { cerrar(); html += `<p>${inline(l)}</p>`; }
  });
  cerrar();
  return html;
}

function pintarChat() {
  $('#ia-chat').innerHTML = CHAT.map((m) => m.role === 'user'
    ? `<div class="msg yo">${esc(m.content)}</div>`
    : `<div class="msg ia">${mdAHtml(m.content) || '<span class="sub">Pensando…</span>'}${m.terminos?.length ? `<div class="ver">Del diccionario: ${m.terminos.map((x) => `<a href="#${x.id}">${esc(x.t)}</a>`).join(' · ')}</div>` : ''}</div>`).join('');
  $('#ia-vacio').classList.toggle('hidden', CHAT.length > 0);
  $('#ia-borrar').classList.toggle('hidden', !CHAT.length);
}

async function preguntar(q) {
  q = q.trim();
  if (!q || abortar) return;
  const k = await claveApi();
  if (k.error) {
    $('#ia-estado').innerHTML = k.error === 'sesion'
      ? 'Para preguntar, primero <a href="./">ingresá a la app de Lectura crítica</a> con tu clave y volvé con el botón “Diccionario” (en la misma pestaña).'
      : 'Falta la clave de API de Anthropic: cargala en la app (Configuración) y marcá “Recordar en este dispositivo”.';
    return;
  }
  $('#ia-estado').textContent = '';
  const rel = relacionados(q + ' ' + (CHAT.filter((m) => m.role === 'user').slice(-1)[0]?.content || ''));
  CHAT.push({ role: 'user', content: q }, { role: 'assistant', content: '', terminos: rel });
  $('#ia-q').value = '';
  pintarChat();
  const resp = CHAT[CHAT.length - 1];
  const enviar = $('#ia-enviar');
  enviar.textContent = 'Detener';
  abortar = new AbortController();
  try {
    const { default: Anthropic } = await import('./vendor/anthropic.min.js');
    const client = new Anthropic({ apiKey: k.clave, dangerouslyAllowBrowser: true });
    const historia = CHAT.slice(0, -1).slice(-8).map((m) => ({ role: m.role, content: m.content }));
    const ctx = rel.length ? `<diccionario>\n${rel.map(fichaTermino).join('\n\n')}\n</diccionario>\n\n` : '';
    historia[historia.length - 1] = { role: 'user', content: ctx + 'Pregunta: ' + q };
    const stream = client.messages.stream({ model: localStorage.getItem('evidencia.modelo') || 'claude-opus-5-5', max_tokens: 2500, system: SISTEMA_GLOSARIO, messages: historia }, { signal: abortar.signal });
    stream.on('text', (t) => { resp.content += t; pintarChat(); });
    await stream.finalMessage();
  } catch (e) {
    if (e?.name !== 'AbortError' && !/abort/i.test(e?.message || '')) resp.content += (resp.content ? '\n\n' : '') + '⚠️ No se pudo obtener la respuesta: ' + (e?.status === 401 ? 'la clave de API no es válida.' : e?.message || e);
    if (!resp.content) resp.content = '(Detenido)';
  } finally {
    abortar = null;
    enviar.textContent = 'Preguntar';
    pintarChat();
    try { sessionStorage.setItem('evidencia.glosario.chat', JSON.stringify(CHAT.map(({ role, content }) => ({ role, content })))); } catch { /* nada */ }
  }
}
$('#ia-form').addEventListener('submit', (e) => { e.preventDefault(); if (abortar) abortar.abort(); else preguntar($('#ia-q').value); });
$('#ia-q').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#ia-form').requestSubmit(); } });
$('#ia-borrar').addEventListener('click', () => { CHAT.length = 0; sessionStorage.removeItem('evidencia.glosario.chat'); pintarChat(); });
$('#ia-ejemplos').addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (b) { $('#ia-q').value = b.dataset.q; $('#ia-q').focus(); } });
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-preguntar]');
  if (!b) return;
  vista('preguntar'); history.replaceState(null, '', '#preguntar');
  $('#ia-q').value = `Explicame ${b.dataset.preguntar} con un ejemplo de traumatología y cómo interpreto su resultado.`;
  $('#ia-q').focus();
});
try { (JSON.parse(sessionStorage.getItem('evidencia.glosario.chat')) || []).forEach((m) => CHAT.push(m)); } catch { /* nada */ }
pintarChat();

// Si esta pestaña se abrió desde la app, tomar su sesión enseguida (para el chat con la IA).
if (!Acceso.hayLlave()) Acceso.restaurarSesion().catch(() => {});
// ── Inicio ───────────────────────────────────────────────────────────────────
renderTerminos();
function irAlHash() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h === 'escalas' || h.startsWith('escala-')) { vista('escalas'); if (h !== 'escalas') document.getElementById(h)?.scrollIntoView(); }
  else if (h === 'repaso') vista('repaso');
  else if (h === 'preguntar') vista('preguntar');
  else if (h === 'terminos') vista('terminos');
  else if (h.startsWith('t-') || h.startsWith('L-')) {
    if ($('#v-terminos').classList.contains('hidden')) vista('terminos');
    if (!document.getElementById(h) && ($('#buscar').value || cat)) { $('#buscar').value = ''; cat = ''; $('#cats').querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', !c.dataset.cat)); renderTerminos(); }
    // permite enlazar por nombre aproximado: glosario.html#t-odds-ratio
    const el = document.getElementById(h) || (h.startsWith('t-') && document.getElementById('t-' + slug(porNombre.get(base(h.slice(2).replace(/-/g, ' ')))?.t || '')));
    el?.scrollIntoView();
  }
}
window.addEventListener('hashchange', irAlHash);
irAlHash();

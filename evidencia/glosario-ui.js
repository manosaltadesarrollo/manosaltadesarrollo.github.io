import { CATEGORIAS, TERMINOS, ESCALAS } from './glosario.js?v=20261205l';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const base = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const slug = (s) => base(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const letra = (t) => base(t)[0].toUpperCase();

const textoTablas = (x) => (x.x || []).map((t) => [t.t, ...(t.h || []), ...t.f.flat()].join(' ')).join(' ');
const TODOS = TERMINOS.map((x) => ({ ...x, id: 't-' + slug(x.t), _b: base([x.t, x.s, x.d, x.e, x.o, textoTablas(x)].join(' ')) }))
  .sort((a, b) => a.t.localeCompare(b.t, 'es'));
const porNombre = new Map();
TODOS.forEach((x) => { porNombre.set(base(x.t), x); (x.s || '').split(/,\s*/).forEach((s) => s && !porNombre.has(base(s)) && porNombre.set(base(s), x)); });

// ── Vistas ───────────────────────────────────────────────────────────────────
function vista(nombre) {
  document.querySelectorAll('[data-vista]').forEach((b) => b.classList.toggle('on', b.dataset.vista === nombre));
  ['terminos', 'escalas', 'repaso'].forEach((v) => $('#v-' + v).classList.toggle('hidden', v !== nombre));
  if (nombre === 'repaso') siguiente();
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
    ${x.e ? `<div class="ej"><b>Ejemplo:</b> ${resaltar(x.e, q)}</div>` : ''}
    ${x.o ? `<div class="ojo"><b>Ojo:</b> ${resaltar(x.o, q)}</div>` : ''}
    ${x.v ? `<div class="ver">Ver también: ${verTambien(x.v)}</div>` : ''}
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
    ${abierta ? `<div class="td"><p>${esc(x.d)}</p>${x.e ? `<p class="sub"><b>Ejemplo:</b> ${esc(x.e)}</p>` : ''}${x.o ? `<p class="sub"><b>Ojo:</b> ${esc(x.o)}</p>` : ''}${tablasHTML(x, '')}</div>`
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

// ── Inicio ───────────────────────────────────────────────────────────────────
renderTerminos();
function irAlHash() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h === 'escalas' || h.startsWith('escala-')) { vista('escalas'); if (h !== 'escalas') document.getElementById(h)?.scrollIntoView(); }
  else if (h === 'repaso') vista('repaso');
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

// Biblioteca de lecturas guardadas en el dispositivo (IndexedDB), cifradas con
// la llave derivada de la clave de acceso (AES-GCM, ver acceso.js).
// Guarda cada análisis completo (incluido el texto) y, aparte, el PDF, para
// poder reabrirlo y volver a analizarlo con IA. Si IndexedDB no está
// disponible, usa localStorage (sin PDF).
import { cifrar, descifrar, descifrarCon } from './acceso.js?v=20261211c';

const DB = 'evidencia', V = 1, LECT = 'lecturas', PDFS = 'pdfs';
const LS_VIEJO = 'evidencia.historial';
const LS_RESPALDO = 'evidencia.biblioteca';
const MAX_PDF = 25 * 1024 * 1024; // caracteres base64 (~19 MB de PDF)

let dbP = null;
function abrir() {
  if (!('indexedDB' in window)) return Promise.resolve(null);
  dbP ||= new Promise((res) => {
    const rq = indexedDB.open(DB, V);
    rq.onupgradeneeded = () => {
      const db = rq.result;
      if (!db.objectStoreNames.contains(LECT)) db.createObjectStore(LECT, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(PDFS)) db.createObjectStore(PDFS);
    };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => res(null);
    rq.onblocked = () => res(null);
  });
  return dbP;
}
const prom = (rq) => new Promise((res, rej) => { rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
async function tx(store, modo, fn) {
  const db = await abrir();
  if (!db) return null;
  const t = db.transaction(store, modo);
  const r = await fn(t.objectStore(store));
  await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  return r;
}

// Respaldo en localStorage (si no hay IndexedDB)
const lsLeer = () => { try { return JSON.parse(localStorage.getItem(LS_RESPALDO) || '[]'); } catch { return []; } };
const lsEscribir = (l) => { try { localStorage.setItem(LS_RESPALDO, JSON.stringify(l)); return true; } catch { return false; } };

// Registro guardado: { id, actualizado, cif: {iv, c} }. Los registros sin cifrar
// (de antes de la clave) se leen igual y se cifran al guardarlos de nuevo.
async function sellar(snap) { return { id: snap.id, actualizado: snap.actualizado || snap.fecha || '', cif: await cifrar(JSON.stringify(snap)) }; }
async function abrirRegistro(r) {
  if (!r) return null;
  if (!r.cif) return r.articulo ? r : null;
  try { return JSON.parse(await descifrar(r.cif)); } catch { return null; } // cifrado con otra clave
}
async function escribir(snap) {
  const reg = await sellar(snap);
  const db = await abrir();
  if (db) await tx(LECT, 'readwrite', (s) => prom(s.put(reg)));
  else {
    const l = [reg, ...lsLeer().filter((x) => x.id !== reg.id)];
    while (l.length && !lsEscribir(l)) l.pop();
  }
}

// Pide al navegador que no borre los datos (Safari los borra tras 7 días sin uso si no).
let persistido = null;
export async function pedirPersistencia() {
  if (persistido !== null) return persistido;
  try { persistido = navigator.storage?.persist ? await navigator.storage.persist() : false; } catch { persistido = false; }
  return persistido;
}

export async function listar() {
  const db = await abrir();
  const regs = (db ? await tx(LECT, 'readonly', (s) => prom(s.getAll())) : lsLeer()) || [];
  const l = [];
  for (const r of regs) {
    const x = await abrirRegistro(r);
    if (!x) continue;
    if (!r.cif) escribir(x).catch(() => {}); // cifrar los registros anteriores
    l.push(x);
  }
  return l.sort((a, b) => (b.actualizado || b.fecha || '').localeCompare(a.actualizado || a.fecha || ''));
}

export async function obtener(id) {
  const db = await abrir();
  if (!db) return abrirRegistro(lsLeer().find((x) => x.id === id));
  const x = await abrirRegistro(await tx(LECT, 'readonly', (s) => prom(s.get(id))));
  if (!x) return null;
  let pdf = await tx(PDFS, 'readonly', (s) => prom(s.get(id)));
  if (pdf && typeof pdf === 'object') { try { pdf = await descifrar(pdf); } catch { pdf = null; } }
  if (x.figuras?.some((f) => !f.src)) {
    try {
      const fg = await tx(PDFS, 'readonly', (s) => prom(s.get(id + '#figuras')));
      const srcs = fg ? JSON.parse(await descifrar(fg)) : {};
      x.figuras = x.figuras.map((f) => ({ ...f, src: f.src || srcs[f.id] || '' }));
    } catch { /* sin imágenes */ }
  }
  return { ...x, pdfBase64: pdf || null };
}

const FIRMAS = new Map(); // figuras ya guardadas (para no reescribirlas en cada cambio)
// Guarda el estado de un análisis (sin los similares, que se recargan).
export async function guardar(estado) {
  const { pdfBase64, similares, figuras, ...resto } = estado;
  // Las imágenes (data:) se guardan aparte para que la lista de lecturas siga siendo liviana.
  const locales = (figuras || []).filter((f) => /^data:/.test(f.src || ''));
  const snap = JSON.parse(JSON.stringify({ ...resto, ...(figuras ? { figuras: figuras.map((f) => ({ ...f, src: /^data:/.test(f.src || '') ? '' : f.src })) } : {}), actualizado: new Date().toISOString() }));
  const db = await abrir();
  if (!db) {
    snap.articulo = { ...snap.articulo, textoLargo: (snap.articulo.texto || '').length, texto: '' };
    await escribir(snap);
    return { ok: true, sinPdf: true };
  }
  await escribir(snap);
  const firma = locales.map((f) => f.id + ':' + f.src.length).join('|');
  if (firma && FIRMAS.get(snap.id) !== firma) {
    try { const c = await cifrar(JSON.stringify(Object.fromEntries(locales.map((f) => [f.id, f.src])))); await tx(PDFS, 'readwrite', (s) => prom(s.put(c, snap.id + '#figuras'))); FIRMAS.set(snap.id, firma); } catch { /* sin espacio */ }
  }
  let pdfGuardado = false;
  if (pdfBase64 && pdfBase64.length <= MAX_PDF) {
    try { const c = await cifrar(pdfBase64); await tx(PDFS, 'readwrite', (s) => prom(s.put(c, snap.id))); pdfGuardado = true; } catch { /* sin espacio para el PDF */ }
  }
  pedirPersistencia();
  return { ok: true, pdfGuardado };
}

export async function borrar(id) {
  const db = await abrir();
  if (!db) { lsEscribir(lsLeer().filter((x) => x.id !== id)); return; }
  await tx(LECT, 'readwrite', (s) => prom(s.delete(id)));
  await tx(PDFS, 'readwrite', (s) => prom(s.delete(id)));
  await tx(PDFS, 'readwrite', (s) => prom(s.delete(id + '#figuras')));
}

// Migra el historial anterior (localStorage) una sola vez.
export async function migrar() {
  const viejo = localStorage.getItem(LS_VIEJO);
  if (!viejo) return 0;
  let l = [];
  try { l = JSON.parse(viejo) || []; } catch { l = []; }
  const existentes = new Set((await listar()).map((x) => x.id));
  let n = 0;
  for (const x of l) if (x?.id && x.articulo && !existentes.has(x.id)) { await escribir({ ...x, actualizado: x.fecha }); n++; }
  localStorage.removeItem(LS_VIEJO);
  return n;
}

// Copia de seguridad: todas las lecturas (con su texto) en un archivo JSON sin
// cifrar, para poder restaurarla en cualquier dispositivo. Los PDF no se incluyen.
export async function exportar() {
  const lecturas = await listar();
  return JSON.stringify({ app: 'evidencia-lectura-critica', version: 1, fecha: new Date().toISOString(), lecturas }, null, 1);
}

// Restaura una copia: agrega las lecturas nuevas y actualiza las que en el archivo son más recientes.
export async function importar(texto) {
  let j;
  try { j = JSON.parse(texto); } catch { throw new Error('El archivo no es una copia de seguridad válida.'); }
  const l = Array.isArray(j) ? j : j?.lecturas;
  if (!Array.isArray(l)) throw new Error('El archivo no es una copia de seguridad de esta app.');
  const actuales = new Map((await listar()).map((x) => [x.id, x]));
  let nuevas = 0, actualizadas = 0;
  for (const x of l) {
    if (!x?.id || !x.articulo) continue;
    const y = actuales.get(x.id);
    if (y && (y.actualizado || y.fecha || '') >= (x.actualizado || x.fecha || '')) continue;
    await escribir(x);
    y ? actualizadas++ : nuevas++;
  }
  return { nuevas, actualizadas };
}

// Lecturas guardadas con otra clave (no se pueden abrir con la actual).
export async function bloqueadas() {
  const db = await abrir();
  const regs = (db ? await tx(LECT, 'readonly', (s) => prom(s.getAll())) : lsLeer()) || [];
  let n = 0;
  for (const r of regs) if (r?.cif && !(await abrirRegistro(r))) n++;
  return n;
}
// Las vuelve a cifrar con la clave actual, usando la llave de la clave anterior.
export async function recuperar(llave) {
  const db = await abrir();
  let n = 0;
  const regs = (db ? await tx(LECT, 'readonly', (s) => prom(s.getAll())) : lsLeer()) || [];
  for (const r of regs) {
    if (!r?.cif || (await abrirRegistro(r))) continue;
    let x;
    try { x = JSON.parse(await descifrarCon(llave, r.cif)); } catch { continue; }
    await escribir(x);
    n++;
  }
  if (db) {
    const claves = (await tx(PDFS, 'readonly', (s) => prom(s.getAllKeys()))) || [];
    for (const k of claves) {
      const v = await tx(PDFS, 'readonly', (s) => prom(s.get(k)));
      if (!v || typeof v !== 'object' || !v.iv) continue;
      try { await descifrar(v); continue; } catch { /* de otra clave */ }
      try { const t = await descifrarCon(llave, v); const c = await cifrar(t); await tx(PDFS, 'readwrite', (s) => prom(s.put(c, k))); } catch { /* no es de esa clave */ }
    }
  }
  return n;
}

export async function espacio() {
  try { const e = await navigator.storage?.estimate?.(); return e ? { usado: e.usage, total: e.quota } : null; } catch { return null; }
}

// Acceso con clave a la app de lectura crítica.
//
// En el código se guarda solo un verificador de la clave (PBKDF2-SHA-256), nunca
// la clave. De la misma derivación sale la llave AES-GCM con la que se cifran las
// lecturas guardadas y la clave de API en el dispositivo.
//
// Mientras VERIFICADOR esté vacío, la app pide crear la clave y muestra el código
// "v1$…" que hay que copiar acá. Una vez publicado, solo vale esa clave (para
// cambiarla: vaciar VERIFICADOR, crear la nueva y publicar su código; antes hacer
// una copia de seguridad de las lecturas, porque se cifran con la clave).
export const VERIFICADOR = 'v1$600000$SyMXlH51rJ7clG+N0En0HQ==$Db1JMH7JM6qZZpMxnBXTW+IgeFM+CxZzCTzmgARGZZM=';

// Verificadores de claves anteriores: permiten recuperar lo guardado con ellas
// si la persona recuerda la clave vieja. Al cambiar la clave, agregar acá la anterior.
const ANTERIORES = ['v1$600000$VJQ1nvqzAd3qUdprV9chiw==$dkD9C2sIEzaW0Nj44iB/mi5dC1hkpmg1P2axyyi2WhA='];

const ITER = 600000;
const SES = 'evidencia.sesion';          // llave de la sesión (solo esta pestaña)
const INTENTOS = 'evidencia.intentos';   // { n, hasta }
const LOCAL = 'evidencia.verificador';   // verificador creado en este dispositivo (antes de publicarlo)

const enc = new TextEncoder();
// Por partes: con datos grandes (PDF, figuras) el operador ... desborda la pila.
const b64 = (buf) => {
  const u = new Uint8Array(buf);
  let t = '';
  for (let i = 0; i < u.length; i += 0x8000) t += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(t);
};
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

let LLAVE = null; // CryptoKey AES-GCM de la sesión

async function derivar(clave, sal, iter = ITER) {
  const base = await crypto.subtle.importKey('raw', enc.encode(clave.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iter }, base, 512));
  return { verif: bits.slice(0, 32), llave: bits.slice(32) };
}
const iguales = (a, b) => a.length === b.length && a.reduce((d, x, i) => d | (x ^ b[i]), 0) === 0;

function verificadorActivo() { return VERIFICADOR || localStorage.getItem(LOCAL) || ''; }

async function comprobar(clave) {
  const [v, iter, sal, hash] = verificadorActivo().split('$');
  if (v !== 'v1') return null;
  const d = await derivar(clave, deB64(sal), +iter);
  return iguales(d.verif, deB64(hash)) ? d.llave : null;
}

async function crearVerificador(clave) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const d = await derivar(clave, sal);
  return { codigo: `v1$${ITER}$${b64(sal)}$${b64(d.verif)}`, llave: d.llave };
}

async function activar(raw) {
  LLAVE = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  try { sessionStorage.setItem(SES, b64(raw)); } catch { /* sin almacenamiento de sesión */ }
  compartirSesion();
}

// ── Sesión entre pestañas ──────────────────────────────────────────────────
// La sesión vale por pestaña. Cuando se abre otra pestaña del sitio (p. ej. el
// diccionario desde un enlace), le pide la sesión a las pestañas ya abiertas
// (mismo sitio, mismo navegador): así no hay que volver a ingresar la clave.
const CANAL = 'evidencia.sesion';
const API_S = 'evidencia.apikey.s';
let canal = null;
function compartirSesion() {
  if (canal || !('BroadcastChannel' in window)) return;
  canal = new BroadcastChannel(CANAL);
  canal.onmessage = (e) => {
    if (e.data?.salir === true) { try { sessionStorage.removeItem(SES); sessionStorage.removeItem(API_S); } catch { /* nada */ } location.reload(); return; }
    if (e.data?.pide !== true) return;
    const ses = sessionStorage.getItem(SES);
    if (ses) canal.postMessage({ ses, api: sessionStorage.getItem(API_S) || '' });
  };
}
function pedirSesion(espera = 600) {
  if (!('BroadcastChannel' in window)) return Promise.resolve(null);
  return new Promise((res) => {
    const c = new BroadcastChannel(CANAL);
    const fin = (v) => { clearTimeout(t); c.close(); res(v); };
    const t = setTimeout(() => fin(null), espera);
    c.onmessage = (e) => { if (e.data?.ses) fin(e.data); };
    c.postMessage({ pide: true });
  });
}
// Pestaña abierta desde la app (window.open): leer la sesión directamente de la que la abrió.
function sesionDelOpener() {
  try {
    const o = window.opener;
    if (!o || o.location.origin !== location.origin) return null;
    const ses = o.sessionStorage.getItem(SES);
    return ses ? { ses, api: o.sessionStorage.getItem(API_S) || '' } : null;
  } catch { return null; }
}
async function sesionDeOtraPestana() {
  if (!verificadorActivo()) return false;
  const r = sesionDelOpener() || await pedirSesion(1500);
  if (!r) return false;
  try {
    await activar(deB64(r.ses));
    if (r.api) sessionStorage.setItem(API_S, r.api);
    return true;
  } catch { return false; }
}

// ── Cifrado ─────────────────────────────────────────────────────────────────
export async function cifrar(texto) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, LLAVE, enc.encode(texto));
  return { iv: b64(iv), c: b64(c) };
}
export async function descifrar(x) {
  const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(x.iv) }, LLAVE, deB64(x.c));
  return new TextDecoder().decode(p);
}
export const hayLlave = () => !!LLAVE;
// Llave de una clave anterior (null si la clave no coincide con ninguna).
export async function llaveAnterior(clave) {
  for (const ver of ANTERIORES) {
    const [v, iter, sal, hash] = ver.split('$');
    if (v !== 'v1') continue;
    const d = await derivar(clave, deB64(sal), +iter);
    if (iguales(d.verif, deB64(hash))) return crypto.subtle.importKey('raw', d.llave, 'AES-GCM', false, ['decrypt']);
  }
  return null;
}
export async function descifrarCon(llave, x) {
  const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(x.iv) }, llave, deB64(x.c));
  return new TextDecoder().decode(p);
}
// Recupera la llave si en esta pestaña ya se ingresó con la clave (sin mostrar la pantalla de acceso).
export async function restaurarSesion() {
  const ses = sessionStorage.getItem(SES);
  if (!verificadorActivo()) return false;
  if (!ses) return sesionDeOtraPestana();
  try { await activar(deB64(ses)); return true; } catch { return false; }
}

// Salir cierra la sesión en todas las pestañas del sitio.
export function salir() {
  try { sessionStorage.removeItem(SES); sessionStorage.removeItem(API_S); } catch { /* nada */ }
  try { const c = new BroadcastChannel(CANAL); c.postMessage({ salir: true }); c.close(); } catch { /* sin canal */ }
  location.reload();
}

// ── Pantalla de acceso ──────────────────────────────────────────────────────
const AVISO = `<div class="cand-aviso"><b>⚠️ Área privada.</b> Esta herramienta es de uso exclusivo del Dr. Fernando Juarez Cesca y no está destinada a pacientes ni al público. Si no sos el titular, no intentes ingresar y volvé a la <a href="/">página principal</a>.</div>`;

function estadoIntentos() { try { return JSON.parse(localStorage.getItem(INTENTOS)) || { n: 0, hasta: 0 }; } catch { return { n: 0, hasta: 0 }; } }

// Muestra la pantalla de acceso y resuelve cuando la clave es correcta.
export async function desbloquear() {
  const el = document.getElementById('candado');
  // ¿Sesión ya abierta en esta pestaña?
  const ses = sessionStorage.getItem(SES);
  if (ses && verificadorActivo()) {
    try { await activar(deB64(ses)); el.remove(); return; } catch { sessionStorage.removeItem(SES); }
  }
  // ¿Sesión abierta en otra pestaña del sitio?
  if (await sesionDeOtraPestana()) { el.remove(); return; }
  if (!verificadorActivo()) await pantallaCrear(el);
  else await pantallaIngresar(el);
  el.remove();
}

function pantallaIngresar(el) {
  return new Promise((res) => {
    el.innerHTML = `<form class="cand-caja" autocomplete="on">
      <img src="marca/logo-color.png" alt="M.A.No" class="cand-logo">
      <div class="cand-ico">🔒</div>
      <h1>Lectura crítica de artículos</h1>
      ${AVISO}
      <input type="text" name="username" value="lectura-critica" autocomplete="username" hidden>
      <label class="f"><span>Clave</span><input class="i" id="cand-clave" type="password" autocomplete="current-password" required autofocus></label>
      <div class="alert danger hidden" id="cand-err"></div>
      <button class="btn pri" id="cand-ok" type="submit" style="width:100%">Ingresar</button>
      <p class="sub" style="text-align:center;margin:10px 0 0"><a href="#" id="cand-olvide">¿Olvidaste la clave?</a></p>
    </form>`;
    el.querySelector('#cand-olvide').onclick = (e) => { e.preventDefault(); pantallaNueva(el, () => pantallaIngresar(el).then(res)); };
    const form = el.querySelector('form'), err = el.querySelector('#cand-err'), bt = el.querySelector('#cand-ok');
    const mostrar = (m) => { err.textContent = m; err.classList.toggle('hidden', !m); };
    let reloj = null;
    const revisarBloqueo = () => {
      const st = estadoIntentos(), falta = Math.ceil((st.hasta - Date.now()) / 1000);
      clearTimeout(reloj);
      if (falta > 0) {
        bt.disabled = true;
        mostrar(`Demasiados intentos fallidos. Esperá ${falta >= 60 ? Math.ceil(falta / 60) + ' min' : falta + ' s'} para volver a intentar.`);
        reloj = setTimeout(revisarBloqueo, 1000);
        return true;
      }
      bt.disabled = false;
      return false;
    };
    revisarBloqueo();
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (revisarBloqueo()) return;
      bt.disabled = true; bt.textContent = 'Verificando…'; mostrar('');
      const raw = await comprobar(el.querySelector('#cand-clave').value);
      bt.textContent = 'Ingresar';
      if (raw) {
        localStorage.removeItem(INTENTOS);
        await activar(raw);
        res();
        return;
      }
      const st = estadoIntentos();
      st.n++;
      if (st.n >= 5) st.hasta = Date.now() + Math.min(60 * 60, 30 * 2 ** (st.n - 5)) * 1000;
      localStorage.setItem(INTENTOS, JSON.stringify(st));
      el.querySelector('#cand-clave').value = '';
      if (!revisarBloqueo()) { bt.disabled = false; mostrar(`Clave incorrecta.${st.n >= 3 ? ' Después de 5 intentos fallidos el acceso se bloquea temporalmente.' : ''}`); }
    };
  });
}

// Clave olvidada: genera el código de una clave nueva para publicarlo. NO da acceso:
// la clave anterior sigue siendo la única válida hasta que se publique el código nuevo.
function pantallaNueva(el, volver) {
  el.innerHTML = `<form class="cand-caja" autocomplete="off">
    <img src="marca/logo-color.png" alt="M.A.No" class="cand-logo">
    <div class="cand-ico">🔑</div>
    <h1>Clave nueva</h1>
    ${AVISO}
    <p class="sub">La clave anterior no se puede recuperar. Elegí una nueva (al menos 10 caracteres) y mandale a Claude el código que aparece: cuando lo publique, la nueva clave reemplaza a la anterior.</p>
    <div class="alert warn">Las lecturas guardadas en este dispositivo están cifradas con la clave anterior: con la nueva no se van a poder abrir (las copias de seguridad .json sí se restauran). También vas a tener que volver a cargar la clave de API y reinstalar el asistente de Google.</div>
    <label class="f"><span>Clave nueva</span><input class="i" id="cand-n1" type="password" autocomplete="new-password" minlength="10" required autofocus></label>
    <label class="f"><span>Repetila</span><input class="i" id="cand-n2" type="password" autocomplete="new-password" minlength="10" required></label>
    <div class="alert danger hidden" id="cand-err"></div>
    <button class="btn pri" type="submit" style="width:100%">Generar el código</button>
    <p class="sub" style="text-align:center;margin:10px 0 0"><a href="#" id="cand-volver">Volver</a></p>
  </form>`;
  const form = el.querySelector('form'), err = el.querySelector('#cand-err');
  el.querySelector('#cand-volver').onclick = (e) => { e.preventDefault(); volver(); };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const c1 = el.querySelector('#cand-n1').value, c2 = el.querySelector('#cand-n2').value;
    if (c1.length < 10) { err.textContent = 'La clave tiene que tener al menos 10 caracteres.'; err.classList.remove('hidden'); return; }
    if (c1 !== c2) { err.textContent = 'Las dos claves no coinciden.'; err.classList.remove('hidden'); return; }
    form.querySelector('button').disabled = true; form.querySelector('button').textContent = 'Generando…';
    const { codigo } = await crearVerificador(c1);
    el.innerHTML = `<div class="cand-caja">
      <div class="cand-ico">📋</div>
      <h1>Código de la clave nueva</h1>
      <p>Mandale a Claude este código. Es una huella cifrada: <b>no contiene tu clave</b>. Cuando esté publicado, recargá la página e ingresá con la clave nueva.</p>
      <textarea class="i" readonly rows="3" id="cand-codigo" style="font-family:monospace;font-size:13px;min-height:0">${codigo}</textarea>
      <div class="row" style="margin-top:10px"><button class="btn pri" id="cand-copiar" type="button">Copiar código</button><button class="btn" id="cand-volver2" type="button">Volver</button></div>
    </div>`;
    el.querySelector('#cand-copiar').onclick = async () => { try { await navigator.clipboard.writeText(codigo); el.querySelector('#cand-copiar').textContent = 'Copiado ✓'; } catch { el.querySelector('#cand-codigo').select(); } };
    el.querySelector('#cand-volver2').onclick = volver;
  };
}

function pantallaCrear(el) {
  return new Promise((res) => {
    el.innerHTML = `<form class="cand-caja" autocomplete="on">
      <img src="marca/logo-color.png" alt="M.A.No" class="cand-logo">
      <div class="cand-ico">🔑</div>
      <h1>Crear la clave de acceso</h1>
      ${AVISO}
      <p class="sub">Elegí una clave de al menos 10 caracteres que no uses en otro lado (no la de tu correo ni la del banco). Si la olvidás, las lecturas guardadas cifradas no se pueden recuperar (las copias de seguridad sí).</p>
      <input type="text" name="username" value="lectura-critica" autocomplete="username" hidden>
      <label class="f"><span>Clave nueva</span><input class="i" id="cand-c1" type="password" autocomplete="new-password" minlength="10" required autofocus></label>
      <label class="f"><span>Repetila</span><input class="i" id="cand-c2" type="password" autocomplete="new-password" minlength="10" required></label>
      <div class="alert danger hidden" id="cand-err"></div>
      <button class="btn pri" type="submit" style="width:100%">Crear clave</button>
    </form>`;
    const form = el.querySelector('form'), err = el.querySelector('#cand-err');
    form.onsubmit = async (e) => {
      e.preventDefault();
      const c1 = el.querySelector('#cand-c1').value, c2 = el.querySelector('#cand-c2').value;
      if (c1.length < 10) { err.textContent = 'La clave tiene que tener al menos 10 caracteres.'; err.classList.remove('hidden'); return; }
      if (c1 !== c2) { err.textContent = 'Las dos claves no coinciden.'; err.classList.remove('hidden'); return; }
      form.querySelector('button').disabled = true; form.querySelector('button').textContent = 'Creando…';
      const { codigo, llave } = await crearVerificador(c1);
      localStorage.setItem(LOCAL, codigo);
      el.innerHTML = `<div class="cand-caja">
        <div class="cand-ico">✅</div>
        <h1>Clave creada</h1>
        <p>Ya funciona en este dispositivo. Para que <b>sea la única clave válida en todos lados</b> (y nadie pueda crear otra), mandale a Claude este código. Es una huella cifrada: <b>no contiene tu clave</b>.</p>
        <textarea class="i" readonly rows="3" id="cand-codigo" style="font-family:monospace;font-size:13px;min-height:0">${codigo}</textarea>
        <div class="row" style="margin-top:10px"><button class="btn" id="cand-copiar" type="button">Copiar código</button><button class="btn pri" id="cand-seguir" type="button">Entrar a la app</button></div>
      </div>`;
      el.querySelector('#cand-copiar').onclick = async () => { try { await navigator.clipboard.writeText(codigo); el.querySelector('#cand-copiar').textContent = 'Copiado ✓'; } catch { el.querySelector('#cand-codigo').select(); } };
      el.querySelector('#cand-seguir').onclick = async () => {
        await activar(llave);
        res();
      };
    };
  });
}

/* Capa interactiva de cirugiademanosalta.com (sin dependencias).
   1) Portada en escena: al bajar, la silueta del doctor baja y se acomoda,
      las fotos vuelan en profundidad y las afecciones orbitan alrededor.
   2) En el resto de la página: aparición suave al bajar y tarjetas 3D.
   No cambia textos ni datos de la web. */
(function () {
  "use strict";
  var reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finoPuntero = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var raf = window.requestAnimationFrame.bind(window);
  var WHATSAPP = "https://wa.me/5493875515111";

  function lim(v, a, b) { return v < a ? a : v > b ? b : v; }
  function tramo(p, a, b) { return lim((p - a) / (b - a), 0, 1); }
  function suave(t) { return 1 - Math.pow(1 - t, 3); }
  function vaiven(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function crear(tag, clase, html) {
    var e = document.createElement(tag);
    if (clase) e.className = clase;
    if (html) e.innerHTML = html;
    return e;
  }
  function irA(ruta) {
    history.pushState(null, "", ruta);
    window.dispatchEvent(new PopStateEvent("popstate"));
    window.scrollTo(0, 0);
  }

  /* ---------- barra de avance ---------- */
  var barra = crear("div");
  barra.id = "mi-progreso";
  document.body.appendChild(barra);

  /* ---------- escena de portada ---------- */
  var FOTOS = [
    { src: "/images/foto-congreso.webp", x: -34, y: -18, r: 14, d: 0 },
    { src: "/images/foto-atril.webp", x: 33, y: -22, r: -12, d: .06 },
    { src: "/images/foto-lab.webp", x: -30, y: 22, r: 10, d: .12 },
    { src: "/images/foto-uca.webp", x: 31, y: 20, r: -9, d: .18 },
    { src: "/images/foto-selfie.webp", x: 0, y: -30, r: 4, d: .24 },
    { src: "/images/foto-uca2.webp", x: -6, y: 28, r: -5, d: .30 }
  ];
  var AFECCIONES = [
    { txt: "Mano", img: "/images/afeccion-mano.png" },
    { txt: "Muñeca", img: "/images/afeccion-muñeca.png" },
    { txt: "Codo", img: "/images/afeccion-codo.png" },
    { txt: "Hombro", img: "/images/afeccion-hombro.png" }
  ];
  var NOMBRE = "Dr. Fernando Juarez Cesca";

  var esc = null, piezas = null;

  function armarEscena() {
    esc = crear("section");
    esc.id = "mi-escena";
    esc.setAttribute("aria-label", "Presentación del Dr. Fernando Juarez Cesca");
    var st = crear("div", "mi-escenario");
    esc.appendChild(st);

    var g1 = crear("div", "mi-gigante uno", "Cirugía de la mano · Cirugía de la mano ·");
    var g2 = crear("div", "mi-gigante dos", "Muñeca · Codo · Hombro · Muñeca · Codo ·");
    g1.setAttribute("aria-hidden", "true"); g2.setAttribute("aria-hidden", "true");
    st.appendChild(g1); st.appendChild(g2);

    var aro = crear("div", "mi-aro"), sol = crear("div", "mi-sol");
    st.appendChild(aro); st.appendChild(sol);

    var mundo = crear("div", "mi-mundo");
    var fotos = FOTOS.map(function (f) {
      var el = crear("div", "mi-foto", '<img alt="" loading="lazy" decoding="async" src="' + f.src + '">');
      mundo.appendChild(el);
      return el;
    });
    st.appendChild(mundo);

    var polvo = crear("div", "mi-polvo");
    var cant = window.innerWidth < 760 ? 12 : 26;
    for (var i = 0; i < cant; i++) {
      var s = crear("span");
      s.style.left = (Math.random() * 100).toFixed(1) + "%";
      s.style.animationDuration = (8 + Math.random() * 10).toFixed(1) + "s";
      s.style.animationDelay = (-Math.random() * 18).toFixed(1) + "s";
      var t = (2 + Math.random() * 4).toFixed(1) + "px";
      s.style.width = t; s.style.height = t;
      polvo.appendChild(s);
    }
    st.appendChild(polvo);

    var fer = crear("div", "mi-fer", '<img alt="Dr. Fernando Juarez Cesca" src="/images/fer-silueta.webp" decoding="async">');
    st.appendChild(fer);

    var chips = AFECCIONES.map(function (a) {
      var c = crear("a", "mi-chip", '<img alt="" src="' + a.img + '"><span>' + a.txt + "</span>");
      c.href = "/afecciones";
      c.addEventListener("click", function (ev) { ev.preventDefault(); irA("/afecciones"); });
      st.appendChild(c);
      return c;
    });

    var tit = crear("div", "mi-titulos");
    var quien = crear("p", "mi-quien", "Cirujano de mano y miembro superior · Salta");
    var h = crear("p", "mi-nombre");
    h.setAttribute("aria-label", NOMBRE);
    var letras = [];
    NOMBRE.split("").forEach(function (ch) {
      var l = crear("span", ch === " " ? "mi-espacio" : "mi-letra");
      l.setAttribute("aria-hidden", "true");
      if (ch !== " ") { l.textContent = ch; letras.push(l); }
      h.appendChild(l);
    });
    tit.appendChild(quien); tit.appendChild(h);
    st.appendChild(tit);

    var frase = crear("p", "mi-frase", "Cuidando tus manos, <em>devolviendo tu bienestar.</em>");
    st.appendChild(frase);

    var accion = crear("div", "mi-accion");
    accion.innerHTML = "<p>Consultas y cirugías de mano, muñeca, codo y hombro en Salta.</p>";
    var turno = crear("a", "mi-turno", "Solicitá tu turno <span aria-hidden=\"true\">→</span>");
    turno.href = WHATSAPP; turno.target = "_blank"; turno.rel = "noopener noreferrer";
    var conoce = crear("a", "mi-conoce", "Conocé más ↓");
    conoce.href = "#cards";
    conoce.addEventListener("click", function (ev) {
      ev.preventDefault();
      window.scrollTo({ top: esc.offsetTop + esc.offsetHeight - 40, behavior: reducido ? "auto" : "smooth" });
    });
    accion.appendChild(turno); accion.appendChild(conoce);
    st.appendChild(accion);

    var baja = crear("div", "mi-baja", "<i></i><span>Bajá</span>");
    st.appendChild(baja);
    var velo = crear("div", "mi-velo");
    st.appendChild(velo);

    var root = document.getElementById("root");
    document.body.insertBefore(esc, root || document.body.firstChild);

    piezas = { st: st, g1: g1, g2: g2, aro: aro, sol: sol, fotos: fotos, fer: fer, chips: chips,
      tit: tit, letras: letras, frase: frase, accion: accion, baja: baja, velo: velo };

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) pedir(); })
        .observe(esc);
    }
    st.addEventListener("pointermove", function (ev) {
      if (!finoPuntero) return;
      obj.x = ev.clientX / window.innerWidth * 2 - 1;
      obj.y = ev.clientY / window.innerHeight * 2 - 1;
      pedir();
    }, { passive: true });
    st.addEventListener("pointerleave", function () { obj.x = 0; obj.y = 0; pedir(); });
  }

  var visible = true, obj = { x: 0, y: 0 }, cur = { x: 0, y: 0 }, pedido = false, t0 = performance.now();
  function pedir() { if (!pedido) { pedido = true; raf(cuadro); } }

  function cuadro(ahora) {
    pedido = false;
    if (!esc || !document.body.classList.contains("mi-con-escena")) return;
    var P = piezas, vw = window.innerWidth, vh = window.innerHeight, chico = vw < 760;
    var alto = esc.offsetHeight - vh;
    var p = reducido ? 0.6 : lim((window.scrollY - esc.offsetTop) / (alto || 1), 0, 1);
    var t = ((ahora || performance.now()) - t0) / 1000;

    cur.x += (obj.x - cur.x) * .08; cur.y += (obj.y - cur.y) * .08;
    var mx = finoPuntero ? cur.x : Math.sin(t * .6) * .35, my = finoPuntero ? cur.y : Math.cos(t * .5) * .2;
    P.st.style.setProperty("--mx", (50 + mx * 30).toFixed(1) + "%");
    P.st.style.setProperty("--my", (40 + my * 25).toFixed(1) + "%");

    // textos gigantes que se cruzan
    P.g1.style.transform = "translate3d(" + (-p * 45 - mx * 2).toFixed(2) + "vw,0,0)";
    P.g2.style.transform = "translate3d(" + (-45 + p * 45 - mx * 3).toFixed(2) + "vw,0,0)";

    // sol y aro
    var entra = suave(tramo(p, 0, .3));
    P.sol.style.transform = "translate3d(" + (mx * -10).toFixed(1) + "px," + (my * -6).toFixed(1) + "px,0) scale(" + (.55 + entra * .45).toFixed(3) + ")";
    P.aro.style.transform = "rotate(" + (p * 220 + t * 4).toFixed(1) + "deg) scale(" + (.7 + entra * .3).toFixed(3) + ")";

    // la silueta baja desde arriba y se acomoda
    var baja = suave(tramo(p, 0, .32));
    var sale = vaiven(tramo(p, .86, 1));
    var ty = (1 - baja) * -92 + Math.sin(t * 1.4) * .6;
    var esc1 = 1.12 - baja * .12 + sale * .35;
    var giroY = mx * 9, giroX = -my * 4;
    P.fer.style.transform = "translate3d(0," + ty.toFixed(2) + "vh,0) rotateX(" + giroX.toFixed(2) + "deg) rotateY(" + giroY.toFixed(2) + "deg) scale(" + esc1.toFixed(3) + ")";
    P.fer.style.opacity = (1 - sale * .9).toFixed(3);

    // nombre letra por letra
    var nl = P.letras.length;
    for (var i = 0; i < nl; i++) {
      var k = suave(tramo(p, i / nl * .14, i / nl * .14 + .1));
      if (p < .002) k = suave(lim((t - .2 - i * .035) / .5, 0, 1)); // entrada al cargar
      P.letras[i].style.transform = "translate3d(0," + ((1 - k) * -70).toFixed(1) + "px,0) rotateX(" + ((1 - k) * 90).toFixed(1) + "deg)";
      P.letras[i].style.opacity = k.toFixed(3);
    }
    var titSale = suave(tramo(p, .36, .48));
    P.tit.style.transform = "translate3d(" + (mx * -14).toFixed(1) + "px," + (titSale * -60).toFixed(1) + "px,0)";
    P.tit.style.opacity = (1 - titSale).toFixed(3);

    // fotos que vuelan hacia la cámara
    for (var j = 0; j < P.fotos.length; j++) {
      var f = FOTOS[j];
      var q = tramo(p, .18 + f.d, .62 + f.d);
      var z = -2600 + q * 3300;
      var op = tramo(q, 0, .2) * (1 - tramo(q, .8, 1));
      var sx = chico ? f.x * 1.15 : f.x;
      P.fotos[j].style.transform = "translate3d(" + (sx + mx * -2 * (q + .3)).toFixed(2) + "vw," + (f.y + my * -2).toFixed(2) + "vh," + z.toFixed(0) + "px) rotateY(" + (f.r + mx * 6).toFixed(1) + "deg) rotateZ(" + (f.r * -.3).toFixed(1) + "deg)";
      P.fotos[j].style.opacity = op.toFixed(3);
    }

    // afecciones en órbita (pasan por delante y por detrás)
    var orb = tramo(p, .38, .5) * (1 - tramo(p, .88, .96));
    var rx = chico ? vw * .40 : Math.min(vw * .19, 270), ry = chico ? vh * .07 : vh * .06;
    for (var c = 0; c < P.chips.length; c++) {
      var ang = c / P.chips.length * Math.PI * 2 + p * Math.PI * 2.2 + t * .25;
      var px = Math.cos(ang) * rx, py = Math.sin(ang) * ry, frente = Math.sin(ang);
      var sc = .82 + (frente + 1) * .14;
      var ch = P.chips[c];
      ch.style.transform = "translate3d(calc(-50% + " + px.toFixed(1) + "px)," + py.toFixed(1) + "px,0) scale(" + sc.toFixed(3) + ")";
      ch.style.opacity = (orb * (.55 + (frente + 1) * .225)).toFixed(3);
      ch.style.zIndex = frente > 0 ? 6 : 4;
      ch.style.pointerEvents = orb > .5 ? "auto" : "none";
    }

    // frase y botón
    var fIn = suave(tramo(p, .44, .56)) * (1 - tramo(p, .9, .97));
    P.frase.style.opacity = fIn.toFixed(3);
    P.frase.style.transform = "translate3d(" + ((1 - fIn) * -50 + mx * 8).toFixed(1) + "px," + (my * 6).toFixed(1) + "px,0)";
    var aIn = suave(tramo(p, .54, .66)) * (1 - tramo(p, .92, .99));
    P.accion.style.opacity = aIn.toFixed(3);
    P.accion.style.transform = "translate3d(" + ((1 - aIn) * 50 + mx * 8).toFixed(1) + "px,0,0)";
    P.accion.style.pointerEvents = aIn > .5 ? "auto" : "none";

    P.baja.style.opacity = (1 - tramo(p, 0, .08)).toFixed(3);
    P.velo.style.opacity = tramo(p, .88, 1).toFixed(3);

    var quieto = Math.abs(obj.x - cur.x) < .002 && Math.abs(obj.y - cur.y) < .002;
    if (visible && !reducido && (!finoPuntero || !quieto || p < .5)) pedir();
  }

  /* ---------- resto de la página ---------- */
  var observador = !reducido && "IntersectionObserver" in window ? new IntersectionObserver(function (entradas) {
    entradas.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add("mi-in"); observador.unobserve(e.target); }
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: .12 }) : null;

  var SELECTORES = [
    "#novedades-section article > a",
    "#novedades-section article > div > a",
    "#contact-info > span",
    "footer > *",
    "main section:not(#about-section) h2:not(.bg-tangerine)",
    "main section:not(#about-section) article > a",
    "main section:not(#about-section) li",
    "[data-entende]",
    "[data-mano] a"
  ].join(",");

  function revelar() {
    if (!observador) return;
    var grupo = new Map();
    document.querySelectorAll(SELECTORES).forEach(function (el) {
      if (el.dataset.miRev) return;
      if (el.closest("#cards, #slogan-btn-container, #contact-details > img, header, #mi-escena")) return;
      if (el.style.transform || el.style.opacity) return; // la web ya lo anima
      el.dataset.miRev = "1";
      var n = grupo.get(el.parentElement) || 0;
      grupo.set(el.parentElement, n + 1);
      el.style.setProperty("--mi-retraso", Math.min(n, 6) * 90 + "ms");
      el.classList.add("mi-rev");
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * .92 && r.bottom > 0) raf(function () { raf(function () { el.classList.add("mi-in"); }); });
      else observador.observe(el);
    });
  }

  function inclinar(el, maxGrados) {
    if (!finoPuntero || reducido || el.dataset.mi3d) return;
    el.dataset.mi3d = "1";
    el.classList.add("mi-3d");
    if (getComputedStyle(el).position === "static") el.style.position = "relative";
    var reflejo = crear("span", "mi-reflejo");
    el.appendChild(reflejo);
    el.addEventListener("pointermove", function (ev) {
      var r = el.getBoundingClientRect();
      var px = (ev.clientX - r.left) / r.width, py = (ev.clientY - r.top) / r.height;
      var rx = (.5 - py) * maxGrados, ry = (px - .5) * maxGrados, ang = Math.sqrt(rx * rx + ry * ry);
      el.classList.add("mi-sobre");
      el.style.rotate = ang > .01 ? (rx / ang).toFixed(3) + " " + (ry / ang).toFixed(3) + " 0 " + ang.toFixed(2) + "deg" : "";
      reflejo.style.setProperty("--rx", (px * 100).toFixed(1) + "%");
      reflejo.style.setProperty("--ry", (py * 100).toFixed(1) + "%");
    });
    el.addEventListener("pointerleave", function () { el.classList.remove("mi-sobre"); el.style.rotate = ""; });
  }

  /* ---------- aplicar en cada página (la web es de una sola página) ---------- */
  function enPortada() { return /^\/(index\.html)?$/.test(location.pathname); }
  function alScroll() {
    var alto = document.documentElement.scrollHeight - window.innerHeight;
    barra.style.transform = "scaleX(" + (alto > 0 ? Math.min(1, window.scrollY / alto) : 0) + ")";
    if (esc) pedir();
  }
  function aplicar() {
    var portada = enPortada();
    if (portada && !esc) armarEscena();
    document.body.classList.toggle("mi-con-escena", portada);
    revelar();
    document.querySelectorAll("#cards > div").forEach(function (d) { inclinar(d, 12); });
    document.querySelectorAll("#novedades-section article a").forEach(function (a) { inclinar(a, 10); });
    alScroll();
  }
  var programado = false;
  function programar() {
    if (programado) return;
    programado = true;
    setTimeout(function () { programado = false; aplicar(); }, 60);
  }
  window.addEventListener("scroll", alScroll, { passive: true });
  window.addEventListener("resize", alScroll);
  new MutationObserver(programar).observe(document.getElementById("root") || document.body, { childList: true, subtree: true });
  window.addEventListener("popstate", programar);
  aplicar();
})();

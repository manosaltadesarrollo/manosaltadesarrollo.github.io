/* Capa interactiva de cirugiademanosalta.com (sin dependencias).
   Suma movimiento encima de la web existente; no cambia textos ni datos. */
(function () {
  "use strict";
  var reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finoPuntero = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var raf = window.requestAnimationFrame.bind(window);

  /* ---------- barra de progreso y encabezado ---------- */
  var barra = document.createElement("div");
  barra.id = "mi-progreso";
  document.body.appendChild(barra);

  var ultimoY = -1, pendiente = false;
  function alScroll() {
    pendiente = false;
    var y = window.scrollY || 0;
    if (y === ultimoY) return;
    ultimoY = y;
    var alto = document.documentElement.scrollHeight - window.innerHeight;
    barra.style.transform = "scaleX(" + (alto > 0 ? Math.min(1, y / alto) : 0) + ")";
    document.body.classList.toggle("mi-bajando", y > 12);
    if (reducido) return;
    var car = document.getElementById("carousel-container");
    if (car) car.style.translate = "0 " + Math.round(y * 0.35) + "px";
    var foto = document.querySelector("#contact-details > img");
    if (foto) {
      var r = foto.getBoundingClientRect();
      var c = (r.top + r.height / 2 - window.innerHeight / 2) / window.innerHeight;
      foto.style.translate = "0 " + Math.round(c * -30) + "px";
    }
  }
  window.addEventListener("scroll", function () {
    if (!pendiente) { pendiente = true; raf(alScroll); }
  }, { passive: true });
  window.addEventListener("resize", function () { ultimoY = -1; alScroll(); });

  /* ---------- aparición al hacer scroll ---------- */
  var observador = "IntersectionObserver" in window ? new IntersectionObserver(function (entradas) {
    entradas.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add("mi-in"); observador.unobserve(e.target); }
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }) : null;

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

  function revelar(raiz) {
    if (reducido || !observador) return;
    var lista = raiz.querySelectorAll(SELECTORES);
    var grupo = new Map();
    lista.forEach(function (el) {
      if (el.dataset.miRev) return;
      if (el.closest("#cards, #slogan-btn-container, #contact-details > img, header")) return;
      // Si la web ya anima este elemento, se respeta su animación
      if (el.style.transform || el.style.opacity) return;
      el.dataset.miRev = "1";
      var padre = el.parentElement;
      var n = grupo.get(padre) || 0;
      grupo.set(padre, n + 1);
      el.style.setProperty("--mi-retraso", Math.min(n, 6) * 90 + "ms");
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.92 && r.bottom > 0) {
        // ya está a la vista: aparece igual, con una entrada suave
        el.classList.add("mi-rev");
        raf(function () { raf(function () { el.classList.add("mi-in"); }); });
      } else {
        el.classList.add("mi-rev");
        observador.observe(el);
      }
    });
  }

  /* ---------- inclinación 3D con reflejo ---------- */
  function inclinar(el, maxGrados) {
    if (!finoPuntero || reducido || el.dataset.mi3d) return;
    el.dataset.mi3d = "1";
    el.classList.add("mi-3d");
    if (getComputedStyle(el).position === "static") el.style.position = "relative";
    var reflejo = document.createElement("span");
    reflejo.className = "mi-reflejo";
    el.appendChild(reflejo);
    el.addEventListener("pointermove", function (ev) {
      var r = el.getBoundingClientRect();
      var px = (ev.clientX - r.left) / r.width, py = (ev.clientY - r.top) / r.height;
      var rx = (0.5 - py) * maxGrados, ry = (px - 0.5) * maxGrados;
      var ang = Math.sqrt(rx * rx + ry * ry);
      el.classList.add("mi-sobre");
      el.style.rotate = ang > 0.01 ? (rx / ang).toFixed(3) + " " + (ry / ang).toFixed(3) + " 0 " + ang.toFixed(2) + "deg" : "";
      reflejo.style.setProperty("--gx", (px * 100).toFixed(1) + "%");
      reflejo.style.setProperty("--gy", (py * 100).toFixed(1) + "%");
    });
    el.addEventListener("pointerleave", function () {
      el.classList.remove("mi-sobre");
      el.style.rotate = "";
    });
  }

  /* ---------- portada ---------- */
  function portada() {
    var car = document.getElementById("carousel-container");
    if (car && !car.dataset.miListo && !reducido) {
      car.dataset.miListo = "1";
      var aurora = document.createElement("span");
      aurora.className = "mi-aurora";
      car.appendChild(aurora);
      var part = document.createElement("span");
      part.className = "mi-particulas";
      var cant = window.innerWidth < 768 ? 10 : 22;
      for (var i = 0; i < cant; i++) {
        var p = document.createElement("i");
        p.style.left = (Math.random() * 100).toFixed(1) + "%";
        p.style.setProperty("--t", (3 + Math.random() * 6).toFixed(1) + "px");
        p.style.setProperty("--d", (9 + Math.random() * 10).toFixed(1) + "s");
        p.style.setProperty("--r", (-Math.random() * 18).toFixed(1) + "s");
        p.style.setProperty("--x", ((Math.random() - 0.5) * 120).toFixed(0) + "px");
        part.appendChild(p);
      }
      car.appendChild(part);
    }

    var h1 = document.querySelector("#slogan-btn-container h1");
    if (h1 && !h1.dataset.miListo && !reducido && h1.childNodes.length === 1 && h1.firstChild.nodeType === 3) {
      h1.dataset.miListo = "1";
      var texto = h1.textContent;
      h1.setAttribute("aria-label", texto);
      h1.textContent = "";
      texto.split(" ").forEach(function (pal, i, arr) {
        var s = document.createElement("span");
        s.className = "mi-palabra";
        s.setAttribute("aria-hidden", "true");
        s.style.setProperty("--i", i);
        s.textContent = pal;
        h1.appendChild(s);
        if (i < arr.length - 1) h1.appendChild(document.createTextNode(" "));
      });
    }

    var tarjetas = document.getElementById("cards");
    if (tarjetas) {
      Array.prototype.forEach.call(tarjetas.children, function (c) {
        if (c.tagName === "DIV") inclinar(c, 14);
      });
      if (!tarjetas.querySelector("aside.mi-logo3d") && !reducido) {
        var logo = document.createElement("aside");
        logo.className = "mi-logo3d";
        logo.setAttribute("aria-hidden", "true");
        var capas = "";
        for (var k = 0; k < 14; k++) {
          var luz = k === 13 ? 1 : 0.55 + k * 0.03;
          capas += '<img src="/images/mano-iso.png" alt="" style="transform:translateZ(' + (k - 7) * 1.2 +
            'px);filter:brightness(' + luz.toFixed(2) + ')">';
        }
        logo.innerHTML = '<span class="mi-flota"><span class="mi-gira">' + capas + '</span></span><span class="mi-sombra"></span>';
        tarjetas.appendChild(logo);
        animarLogo(logo.querySelector(".mi-gira"));
      }
    }

    // Botón "Solicitá tu turno": lo acerca un poco al puntero (efecto imán)
    var btn = document.querySelector("#slogan-btn-container button");
    if (btn && !btn.dataset.miIman && finoPuntero && !reducido) {
      btn.dataset.miIman = "1";
      btn.addEventListener("pointermove", function (ev) {
        var r = btn.getBoundingClientRect();
        var dx = ev.clientX - (r.left + r.width / 2), dy = ev.clientY - (r.top + r.height / 2);
        btn.style.translate = (dx * 0.25).toFixed(1) + "px " + (dy * 0.35).toFixed(1) + "px";
      });
      btn.addEventListener("pointerleave", function () { btn.style.translate = ""; });
    }
  }

  var giro = { x: 0, y: 0, auto: 0 };
  var logoAnimando = null;
  function animarLogo(el) {
    logoAnimando = el;
    if (animarLogo.corriendo) return;
    animarLogo.corriendo = true;
    (function paso() {
      if (logoAnimando && document.body.contains(logoAnimando)) {
        giro.auto += 0.35;
        var oscila = Math.sin(giro.auto / 40) * 25;
        logoAnimando.style.transform = "rotateX(" + (giro.y * -18).toFixed(2) + "deg) rotateY(" +
          (oscila + giro.x * 35).toFixed(2) + "deg)";
      }
      raf(paso);
    })();
  }

  /* ---------- profundidad con el mouse en la portada y luz ---------- */
  if (finoPuntero && !reducido) {
    var luz = document.createElement("div");
    luz.id = "mi-luz";
    document.body.appendChild(luz);
    var mx = 0, my = 0, lx = 0, ly = 0, moviendo = false;
    window.addEventListener("pointermove", function (ev) {
      mx = ev.clientX; my = ev.clientY;
      giro.x = mx / window.innerWidth - 0.5;
      giro.y = my / window.innerHeight - 0.5;
      document.body.classList.add("mi-puntero");
      if (!moviendo) { moviendo = true; raf(moverLuz); }
    }, { passive: true });
    document.addEventListener("pointerleave", function () { document.body.classList.remove("mi-puntero"); });
    function moverLuz() {
      lx += (mx - lx) * 0.18; ly += (my - ly) * 0.18;
      luz.style.transform = "translate(" + lx.toFixed(1) + "px," + ly.toFixed(1) + "px)";
      var slogan = document.getElementById("slogan-btn-container");
      if (slogan && window.scrollY < window.innerHeight) {
        slogan.style.translate = (giro.x * -16).toFixed(1) + "px " + (giro.y * -10).toFixed(1) + "px";
        var aur = document.querySelector(".mi-aurora");
        if (aur) {
          aur.style.setProperty("--mi-mx", (30 + giro.x * 40).toFixed(1) + "%");
          aur.style.setProperty("--mi-my", (40 + giro.y * 40).toFixed(1) + "%");
        }
      }
      if (Math.abs(mx - lx) > 0.5 || Math.abs(my - ly) > 0.5) raf(moverLuz); else moviendo = false;
    }
  }

  /* ---------- aplicar en cada página (la web es de una sola página) ---------- */
  var rutaAnterior = location.pathname;
  function aplicar() {
    portada();
    revelar(document);
    document.querySelectorAll("#novedades-section article a").forEach(function (a) { inclinar(a, 10); });
    if (location.pathname !== rutaAnterior) {
      rutaAnterior = location.pathname;
      var main = document.querySelector("main");
      if (main && !reducido) {
        main.classList.remove("mi-entra");
        void main.offsetWidth;
        main.classList.add("mi-entra");
      }
    }
    ultimoY = -1;
    alScroll();
  }
  var programado = false;
  function programar() {
    if (programado) return;
    programado = true;
    setTimeout(function () { programado = false; aplicar(); }, 80);
  }
  new MutationObserver(programar).observe(document.getElementById("root") || document.body, { childList: true, subtree: true });
  window.addEventListener("popstate", programar);
  aplicar();
})();

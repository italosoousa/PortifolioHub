/* =========================================================
   Italo Sousa — Portfólio v2
   Canvas de partículas que muda de forma com o scroll,
   GSAP + ScrollTrigger para as animações e Lenis para o scroll suave.
   ========================================================= */
(() => {
  "use strict";

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const hasGsap = typeof window.gsap !== "undefined" && typeof window.ScrollTrigger !== "undefined";
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));

  if (reduced) document.documentElement.classList.add("reduced");

  /* ---------- utilidades ---------- */
  const yearEl = $("[data-year]");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  const clockEl = $("[data-clock]");
  const tickClock = () => {
    if (!clockEl) return;
    const t = new Intl.DateTimeFormat("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    }).format(new Date());
    clockEl.textContent = `${t} em Brasília`;
  };
  tickClock();
  setInterval(tickClock, 30000);

  // divide texto em letras ou palavras, mantendo espaços
  function split(el, mode) {
    const text = el.textContent;
    el.setAttribute("aria-label", text);
    el.textContent = "";
    const parts = mode === "chars" ? Array.from(text) : text.split(/(\s+)/);
    parts.forEach((p) => {
      if (/^\s+$/.test(p)) {
        el.appendChild(document.createTextNode(p));
        return;
      }
      const s = document.createElement("span");
      s.className = mode === "chars" ? "char" : "word";
      s.textContent = p;
      s.setAttribute("aria-hidden", "true");
      el.appendChild(s);
    });
    return $$(mode === "chars" ? ".char" : ".word", el);
  }

  /* =========================================================
     CAMPO DE PARTÍCULAS (canvas 2D com projeção 3D)
     ========================================================= */
  const canvas = $("#field");
  const ctx = canvas.getContext("2d");
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const isSmall = () => window.innerWidth < 760;
  const N = isSmall() ? 900 : 1600;
  let W = 0;
  let H = 0;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  resize();

  // ---- formas (todas normalizadas em torno de raio ~1) ----
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);

  function sphere() {
    const out = new Float32Array(N * 3);
    const g = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = g * i;
      out.set([Math.cos(th) * r, y, Math.sin(th) * r], i * 3);
    }
    return out;
  }

  function torus() {
    const out = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const u = (i / N) * TAU * 1;
      const v = ((i * 37) % N) / N * TAU;
      const R = 0.78;
      const r = 0.3;
      out.set([(R + r * Math.cos(v)) * Math.cos(u), r * Math.sin(v), (R + r * Math.cos(v)) * Math.sin(u)], i * 3);
    }
    return out;
  }

  function helix() {
    const out = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const strand = i % 2;
      const t = i / N;
      const a = t * TAU * 4 + strand * Math.PI;
      const rung = i % 9 === 0;
      const rr = rung ? rand(-0.45, 0.45) : 0.45;
      out.set([Math.cos(a) * rr, (t - 0.5) * 2.6, Math.sin(a) * rr], i * 3);
    }
    return out;
  }

  function cube() {
    const out = new Float32Array(N * 3);
    const s = Math.round(Math.cbrt(N));
    for (let i = 0; i < N; i++) {
      const x = i % s;
      const y = Math.floor(i / s) % s;
      const z = Math.floor(i / (s * s)) % s;
      const f = (n) => (n / (s - 1) - 0.5) * 1.35;
      out.set([f(x), f(y), f(z)], i * 3);
    }
    return out;
  }

  function atom() {
    const out = new Float32Array(N * 3);
    const rings = 3;
    for (let i = 0; i < N; i++) {
      if (i < N * 0.12) {
        const p = [rand(-1, 1), rand(-1, 1), rand(-1, 1)];
        const l = Math.hypot(...p) || 1;
        const k = 0.22 * Math.cbrt(Math.random());
        out.set([(p[0] / l) * k, (p[1] / l) * k, (p[2] / l) * k], i * 3);
        continue;
      }
      const ring = i % rings;
      const a = Math.random() * TAU;
      const r = 1 + rand(-0.03, 0.03);
      let x = Math.cos(a) * r;
      let y = Math.sin(a) * r * 0.35;
      let z = 0;
      const tilt = (ring / rings) * Math.PI;
      const cx = x * Math.cos(tilt) - z * Math.sin(tilt);
      const cz = x * Math.sin(tilt) + z * Math.cos(tilt);
      out.set([cx, y, cz], i * 3);
    }
    return out;
  }

  function wave() {
    const out = new Float32Array(N * 3);
    const s = Math.round(Math.sqrt(N));
    for (let i = 0; i < N; i++) {
      const gx = (i % s) / (s - 1) - 0.5;
      const gz = Math.floor(i / s) / (s - 1) - 0.5;
      out.set([gx * 2.6, 0, gz * 2.6], i * 3);
    }
    return out;
  }

  function galaxy() {
    const out = new Float32Array(N * 3);
    const arms = 4;
    for (let i = 0; i < N; i++) {
      const arm = i % arms;
      const d = Math.pow(Math.random(), 0.6) * 1.25;
      const a = d * 3.2 + (arm / arms) * TAU + rand(-0.25, 0.25);
      out.set([Math.cos(a) * d, rand(-0.06, 0.06) * (1.3 - d), Math.sin(a) * d], i * 3);
    }
    return out;
  }

  // forma, posição na tela (fração da largura), escala, inclinação
  const SHAPES = [
    { pts: sphere(), cx: 0.72, cy: 0.5, scale: 0.3, tilt: 0.2 },  // hero
    { pts: torus(), cx: 0.28, cy: 0.5, scale: 0.3, tilt: 1.1 },   // sobre
    { pts: helix(), cx: 0.84, cy: 0.5, scale: 0.3, tilt: 0.25 },  // experiência
    { pts: cube(), cx: 0.5, cy: 0.5, scale: 0.34, tilt: 0.55 },   // projetos
    { pts: atom(), cx: 0.78, cy: 0.42, scale: 0.3, tilt: 0.35 },  // stack
    { pts: wave(), cx: 0.5, cy: 0.62, scale: 0.42, tilt: 0.42 },  // formação / certificados
    { pts: galaxy(), cx: 0.5, cy: 0.5, scale: 0.46, tilt: 1.05 }, // contato
  ];

  // cor de cada partícula (violeta → rosa → turquesa)
  const palette = [
    [167, 139, 250],
    [240, 171, 252],
    [94, 234, 212],
  ];
  const colors = new Array(N);
  const sizes = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const t = (i / N) * (palette.length - 1);
    const k = Math.floor(t);
    const f = t - k;
    const a = palette[k];
    const b = palette[Math.min(k + 1, palette.length - 1)];
    colors[i] = `${Math.round(a[0] + (b[0] - a[0]) * f)},${Math.round(a[1] + (b[1] - a[1]) * f)},${Math.round(a[2] + (b[2] - a[2]) * f)}`;
    sizes[i] = rand(0.9, 2.3);
  }

  // âncoras: cada seção com data-shape
  let anchors = [];
  function computeAnchors() {
    anchors = $$("[data-shape]").map((el) => ({
      y: el.getBoundingClientRect().top + window.scrollY - H * 0.55,
      shape: Number(el.dataset.shape),
    }));
    anchors.sort((a, b) => a.y - b.y);
  }

  const smooth = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;

  function morphState(y) {
    if (!anchors.length) return { a: 0, b: 0, t: 0 };
    if (y <= anchors[0].y) return { a: anchors[0].shape, b: anchors[0].shape, t: 0 };
    for (let i = 0; i < anchors.length - 1; i++) {
      const A = anchors[i];
      const B = anchors[i + 1];
      if (y < B.y) {
        const raw = (y - A.y) / Math.max(1, B.y - A.y);
        // segura a forma na maior parte da seção e transforma perto da próxima
        const t = smooth(Math.min(1, Math.max(0, (raw - 0.45) / 0.55)));
        return { a: A.shape, b: B.shape, t };
      }
    }
    const last = anchors[anchors.length - 1].shape;
    return { a: last, b: last, t: 0 };
  }

  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  window.addEventListener("pointermove", (e) => {
    mouse.x = (e.clientX / W - 0.5) * 2;
    mouse.y = (e.clientY / H - 0.5) * 2;
  });

  let rotY = 0;
  let scrollVel = 0;
  let lastScroll = window.scrollY;
  let fieldAlpha = 0;

  function draw(time) {
    const y = window.scrollY;
    scrollVel = lerp(scrollVel, y - lastScroll, 0.1);
    lastScroll = y;

    mouse.sx = lerp(mouse.sx, mouse.x, 0.05);
    mouse.sy = lerp(mouse.sy, mouse.y, 0.05);
    rotY += 0.0025 + Math.abs(scrollVel) * 0.0009;
    fieldAlpha = lerp(fieldAlpha, 1, 0.02);

    const { a, b, t } = morphState(y);
    const SA = SHAPES[a];
    const SB = SHAPES[b];
    const small = isSmall();
    const cx = (small ? 0.5 : lerp(SA.cx, SB.cx, t)) * W;
    const cy = lerp(SA.cy, SB.cy, t) * H;
    const scale = lerp(SA.scale, SB.scale, t) * Math.min(W, H * 1.4) * (small ? 1.25 : 1);
    const tilt = lerp(SA.tilt, SB.tilt, t) + mouse.sy * 0.25;
    const ry = rotY + mouse.sx * 0.5;
    const cosY = Math.cos(ry);
    const sinY = Math.sin(ry);
    const cosX = Math.cos(tilt);
    const sinX = Math.sin(tilt);
    const pa = SA.pts;
    const pb = SB.pts;
    const isWaveA = a === 5;
    const isWaveB = b === 5;
    const time01 = time * 0.001;
    const baseAlpha = (small ? 0.55 : 1) * fieldAlpha;

    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";

    for (let i = 0; i < N; i++) {
      const j = i * 3;
      // atraso por partícula: a transformação "escorre" pela forma
      const d = Math.min(1, Math.max(0, t * 1.35 - (i / N) * 0.35));
      const e = smooth(d);
      let x = lerp(pa[j], pb[j], e);
      let yy = lerp(pa[j + 1], pb[j + 1], e);
      let z = lerp(pa[j + 2], pb[j + 2], e);

      // a onda se mexe de verdade
      if (isWaveA || isWaveB) {
        const w = Math.sin(x * 3 + time01 * 1.4) * 0.12 + Math.cos(z * 4 + time01) * 0.1;
        yy += w * (isWaveA && isWaveB ? 1 : isWaveB ? e : 1 - e);
      }
      // respiração leve
      const br = 1 + Math.sin(time01 * 0.8 + i * 0.01) * 0.015;
      x *= br; yy *= br; z *= br;

      // rotação Y e X
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;
      const y1 = yy * cosX - z1 * sinX;
      const z2 = yy * sinX + z1 * cosX;

      const persp = 2.6 / (2.6 + z2);
      const px = cx + x1 * scale * persp;
      const py = cy + y1 * scale * persp;
      if (px < -10 || px > W + 10 || py < -10 || py > H + 10) continue;

      const depth = (z2 + 1.4) / 2.8; // 0 perto, 1 longe
      const alpha = baseAlpha * (1 - depth * 0.75);
      const s = sizes[i] * persp;
      ctx.fillStyle = `rgba(${colors[i]},${alpha.toFixed(3)})`;
      ctx.fillRect(px, py, s, s);
    }
    ctx.globalCompositeOperation = "source-over";
  }

  let rafId = 0;
  function loop(time) {
    draw(time);
    rafId = requestAnimationFrame(loop);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(rafId);
    else if (!reduced) rafId = requestAnimationFrame(loop);
  });

  window.addEventListener("resize", () => {
    resize();
    computeAnchors();
    if (reduced) draw(0);
  });

  computeAnchors();
  if (reduced) {
    fieldAlpha = 1;
    draw(0);
  } else {
    rafId = requestAnimationFrame(loop);
  }

  /* =========================================================
     SEM GSAP (CDN fora do ar): mostra tudo e encerra
     ========================================================= */
  const preloader = $(".preloader");
  if (!hasGsap || reduced) {
    if (preloader) preloader.remove();
    document.body.classList.remove("is-loading");
    $$(".about__photo-frame").forEach((el) => (el.style.clipPath = "none"));
    $$(".scrub-text").forEach((el) => (el.style.opacity = 1));
    $$("[data-to]").forEach((el) => (el.textContent = el.dataset.to + (el.dataset.suffix || "")));
    setupTerminal();
    setupNav(null);
    return;
  }

  const { gsap, ScrollTrigger } = window;
  gsap.registerPlugin(ScrollTrigger);

  /* ---------- scroll suave ---------- */
  let lenis = null;
  if (typeof window.Lenis !== "undefined") {
    lenis = new window.Lenis({ lerp: 0.1, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    lenis.stop();
  }

  ScrollTrigger.addEventListener("refresh", computeAnchors);

  /* ---------- preparar textos ---------- */
  const heroChars = $$(".hero__title .split").flatMap((el) => split(el, "chars"));
  $$(".split-words").forEach((el) => split(el, "words"));
  const scrubWords = $$(".scrub-text").flatMap((el) => split(el, "words"));

  gsap.set(heroChars, { yPercent: 110, rotate: 6 });
  gsap.set(".hero__dot", { scale: 0 });
  gsap.set(".reveal-up", { y: 30, opacity: 0 });
  gsap.set(".hero__roles", { opacity: 0, y: 20 });
  gsap.set(".hero__meta span", { opacity: 0, y: 10 });

  /* ---------- preloader ---------- */
  const countEl = $("[data-count]");
  const counter = { v: 0 };
  const pre = gsap.timeline({ onComplete: intro });
  pre
    .to(counter, {
      v: 100,
      duration: 1.6,
      ease: "power2.inOut",
      onUpdate: () => (countEl.textContent = Math.round(counter.v)),
    })
    .to(".preloader__bar span", { width: "100%", duration: 1.6, ease: "power2.inOut" }, 0)
    .to(".preloader__inner", { y: -40, opacity: 0, duration: 0.5, ease: "power2.in" })
    .to(preloader, { clipPath: "inset(0 0 100% 0)", duration: 0.9, ease: "expo.inOut" }, "-=0.15");

  function intro() {
    preloader.remove();
    document.body.classList.remove("is-loading");
    if (lenis) lenis.start();

    const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
    tl.to(".hero__status", { y: 0, opacity: 1, duration: 1 }, 0.05)
      .to(heroChars, { yPercent: 0, rotate: 0, duration: 1.4, stagger: 0.04 }, 0.1)
      .to(".hero__dot", { scale: 1, duration: 0.8, ease: "back.out(3)" }, 0.7)
      .to(".hero__roles", { opacity: 1, y: 0, duration: 1 }, 0.6)
      .to(".hero__lead, .hero__actions", { y: 0, opacity: 1, duration: 1, stagger: 0.1 }, 0.75)
      .to(".hero__meta span", { opacity: 1, y: 0, duration: 0.8, stagger: 0.08 }, 0.95);

    startRotator();
    ScrollTrigger.refresh();
  }

  /* ---------- rotator do hero ---------- */
  function startRotator() {
    const items = $$(".rotator span");
    gsap.set(items, { y: 0, yPercent: 110, visibility: "visible" });
    const tl = gsap.timeline({ repeat: -1 });
    items.forEach((el) => {
      tl.fromTo(el, { yPercent: 110 }, { yPercent: 0, duration: 0.7, ease: "expo.out" })
        .to(el, { yPercent: -110, duration: 0.6, ease: "expo.in" }, "+=1.8");
    });
  }

  /* ---------- hero parallax ao sair ---------- */
  gsap.to(".hero__title", {
    yPercent: -30,
    opacity: 0.15,
    ease: "none",
    scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true },
  });

  /* ---------- barra de progresso ---------- */
  gsap.to(".progress span", {
    scaleX: 1,
    ease: "none",
    scrollTrigger: { trigger: document.body, start: "top top", end: "bottom bottom", scrub: 0.3 },
  });

  /* ---------- títulos de seção ---------- */
  $$(".section__title, .contact__title").forEach((title) => {
    const words = $$(".word", title);
    const em = $$("em", title);
    gsap.from([...words, ...em], {
      yPercent: 120,
      opacity: 0,
      rotate: 4,
      duration: 1.2,
      ease: "expo.out",
      stagger: 0.06,
      scrollTrigger: { trigger: title, start: "top 85%" },
    });
  });

  $$(".eyebrow, .section__sub, .sub-title").forEach((el) => {
    gsap.from(el, {
      y: 20,
      opacity: 0,
      duration: 1,
      ease: "power3.out",
      scrollTrigger: { trigger: el, start: "top 90%" },
    });
  });

  /* ---------- sobre ---------- */
  gsap.to(".about__photo-frame", {
    clipPath: "inset(0 0 0% 0 round 28px)",
    duration: 1.6,
    ease: "expo.inOut",
    scrollTrigger: { trigger: ".about__photo", start: "top 80%" },
  });
  gsap.fromTo(
    ".about__photo-frame img",
    { yPercent: -10 },
    { yPercent: 5, ease: "none", scrollTrigger: { trigger: ".about__photo", start: "top bottom", end: "bottom top", scrub: true } }
  );
  gsap.from(".about__orbit span", {
    scale: 0,
    duration: 1,
    ease: "back.out(2)",
    stagger: 0.12,
    scrollTrigger: { trigger: ".about__photo", start: "top 70%" },
  });

  gsap.to(scrubWords, {
    opacity: 1,
    stagger: 0.05,
    ease: "none",
    scrollTrigger: { trigger: ".scrub-text", start: "top 80%", end: "bottom 45%", scrub: true },
  });

  gsap.from(".mini-card", {
    x: 40,
    opacity: 0,
    duration: 1,
    ease: "expo.out",
    stagger: 0.1,
    scrollTrigger: { trigger: ".about__cards", start: "top 85%" },
  });

  /* ---------- contadores ---------- */
  $$("[data-to]").forEach((el) => {
    const to = Number(el.dataset.to);
    const suffix = el.dataset.suffix || "";
    const from = to > 1000 ? 1990 : 0;
    const o = { v: from };
    el.textContent = from + suffix;
    gsap.to(o, {
      v: to,
      duration: 2,
      ease: "power3.out",
      onUpdate: () => (el.textContent = Math.round(o.v) + suffix),
      scrollTrigger: { trigger: el, start: "top 88%" },
    });
  });
  gsap.from(".stat", {
    y: 40,
    opacity: 0,
    duration: 1,
    ease: "expo.out",
    stagger: 0.1,
    scrollTrigger: { trigger: ".stats", start: "top 88%" },
  });

  /* ---------- marquee com velocidade do scroll ---------- */
  const track = $(".marquee__track");
  if (track) {
    track.innerHTML += track.innerHTML; // duplica para loop infinito
    let x = 0;
    let dir = -1;
    let boost = 0;
    ScrollTrigger.create({
      trigger: ".marquee",
      start: "top bottom",
      end: "bottom top",
      onUpdate: (self) => {
        dir = self.direction === 1 ? -1 : 1;
        boost = Math.min(Math.abs(self.getVelocity()) / 200, 12);
      },
    });
    gsap.ticker.add(() => {
      const half = track.scrollWidth / 2;
      boost *= 0.94;
      x += dir * (0.8 + boost);
      if (x <= -half) x += half;
      if (x > 0) x -= half;
      gsap.set(track, { x });
    });
  }

  /* ---------- timeline da experiência ---------- */
  gsap.to(".timeline__line span", {
    scaleY: 1,
    ease: "none",
    scrollTrigger: { trigger: ".timeline", start: "top 65%", end: "bottom 65%", scrub: true },
  });

  $$(".job").forEach((job) => {
    const card = $(".job__card", job);
    const node = $(".job__node", job);
    const tl = gsap.timeline({ scrollTrigger: { trigger: job, start: "top 82%" } });
    tl.from(node, { scale: 0, duration: 0.8, ease: "back.out(2.5)" })
      .from(card, { x: 60, opacity: 0, duration: 1.1, ease: "expo.out" }, 0.05)
      .from($$(".job__list li, .chips li, details", card), {
        y: 14,
        opacity: 0,
        duration: 0.6,
        stagger: 0.035,
        ease: "power2.out",
      }, 0.35);
  });

  /* ---------- startup: barra que nunca termina ---------- */
  const pctEl = $("[data-stealth-pct]");
  const bar = $(".stealth__track span");
  if (pctEl && bar) {
    const p = { v: 0 };
    const render = () => {
      pctEl.textContent = Math.round(p.v) + "%";
      bar.style.width = p.v + "%";
    };
    const tl = gsap.timeline({ paused: true, onUpdate: render });
    tl.to(p, { v: 68, duration: 2.4, ease: "power3.out", onUpdate: render })
      .to(p, { v: 74, duration: 3, ease: "sine.inOut", yoyo: true, repeat: -1, onUpdate: render });
    ScrollTrigger.create({ trigger: ".job--stealth", start: "top 80%", once: true, onEnter: () => tl.play() });
  }
  setupTerminal();

  /* ---------- projetos: scroll horizontal ---------- */
  const mm = gsap.matchMedia();
  mm.add("(min-width: 641px)", () => {
    const hTrack = $(".hscroll__track");
    const dist = () => hTrack.scrollWidth - window.innerWidth;
    const tween = gsap.to(hTrack, {
      x: () => -dist(),
      ease: "none",
      scrollTrigger: {
        trigger: ".hscroll",
        start: "top top",
        end: () => "+=" + dist(),
        pin: true,
        scrub: 1,
        invalidateOnRefresh: true,
        anticipatePin: 1,
      },
    });

    $$(".pcard").forEach((card) => {
      gsap.fromTo(
        card,
        { rotateY: -18, scale: 0.9, opacity: 0.35 },
        {
          rotateY: 0,
          scale: 1,
          opacity: 1,
          ease: "power2.out",
          scrollTrigger: {
            trigger: card,
            containerAnimation: tween,
            start: "left 100%",
            end: "left 55%",
            scrub: true,
          },
        }
      );
      gsap.fromTo(
        $(".viz", card),
        { xPercent: 18 },
        {
          xPercent: -18,
          ease: "none",
          scrollTrigger: { trigger: card, containerAnimation: tween, start: "left right", end: "right left", scrub: true },
        }
      );
    });
  });

  mm.add("(max-width: 640px)", () => {
    gsap.from(".pcard", {
      y: 40,
      opacity: 0,
      duration: 1,
      stagger: 0.08,
      ease: "expo.out",
      scrollTrigger: { trigger: ".hscroll", start: "top 85%" },
    });
  });

  ScrollTrigger.batch(".repo", {
    start: "top 90%",
    onEnter: (els) =>
      gsap.from(els, { y: 50, opacity: 0, scale: 0.96, duration: 1, ease: "expo.out", stagger: 0.07 }),
  });

  /* ---------- stack ---------- */
  ScrollTrigger.batch(".bento__item", {
    start: "top 88%",
    onEnter: (els) =>
      gsap.from(els, { y: 60, opacity: 0, rotateX: -12, duration: 1.2, ease: "expo.out", stagger: 0.08 }),
  });

  $$(".meter span").forEach((m) => {
    gsap.from(m, {
      scaleX: 0,
      duration: 1.6,
      ease: "expo.out",
      scrollTrigger: { trigger: m, start: "top 92%" },
    });
  });

  /* ---------- formação / certificados ---------- */
  ScrollTrigger.batch(".edu, .cert", {
    start: "top 90%",
    onEnter: (els) => gsap.from(els, { y: 50, opacity: 0, duration: 1, ease: "expo.out", stagger: 0.1 }),
  });

  /* ---------- contato ---------- */
  gsap.from(".contact__mail, .contact__social a", {
    y: 30,
    opacity: 0,
    duration: 1,
    ease: "expo.out",
    stagger: 0.07,
    scrollTrigger: { trigger: ".contact__mail", start: "top 92%" },
  });

  /* ---------- nav ---------- */
  setupNav(lenis);

  /* ---------- interações de mouse ---------- */
  if (finePointer) {
    // cursor
    const dot = $(".cursor__dot");
    const ring = $(".cursor__ring");
    const cursor = $(".cursor");
    const dx = gsap.quickTo(dot, "x", { duration: 0.1 });
    const dy = gsap.quickTo(dot, "y", { duration: 0.1 });
    const rx = gsap.quickTo(ring, "x", { duration: 0.45, ease: "power3" });
    const ry = gsap.quickTo(ring, "y", { duration: 0.45, ease: "power3" });
    window.addEventListener("pointermove", (e) => {
      dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY);
    });
    $$("a, button, summary, .chips li").forEach((el) => {
      el.addEventListener("pointerenter", () => cursor.classList.add("is-hover"));
      el.addEventListener("pointerleave", () => cursor.classList.remove("is-hover"));
    });

    // magnético
    $$(".magnetic").forEach((el) => {
      const qx = gsap.quickTo(el, "x", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
      const qy = gsap.quickTo(el, "y", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        qx((e.clientX - r.left - r.width / 2) * 0.3);
        qy((e.clientY - r.top - r.height / 2) * 0.3);
      });
      el.addEventListener("pointerleave", () => { qx(0); qy(0); });
    });

    // spotlight
    $$(".spotlight").forEach((el) => {
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - r.left}px`);
        el.style.setProperty("--my", `${e.clientY - r.top}px`);
      });
    });

    // tilt 3D
    $$(".tilt, .pcard, .bento__item").forEach((el) => {
      const rxq = gsap.quickTo(el, "rotationX", { duration: 0.8, ease: "power3" });
      const ryq = gsap.quickTo(el, "rotationY", { duration: 0.8, ease: "power3" });
      gsap.set(el, { transformPerspective: 900 });
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        rxq(-py * 8);
        ryq(px * 10);
      });
      el.addEventListener("pointerleave", () => { rxq(0); ryq(0); });
    });
  }

  window.addEventListener("load", () => ScrollTrigger.refresh());

  /* =========================================================
     funções compartilhadas
     ========================================================= */
  function setupTerminal() {
    const term = $("[data-terminal]");
    if (!term) return;
    const script = [
      ["$ ", "git init startup", "c-acc"],
      ["", "  repositório criado", "c-dim"],
      ["$ ", "npm run build --stealth", "c-acc"],
      ["", "  ████████████ confidencial", "c-dim"],
      ["$ ", "deploy --quando=estiver-pronto", "c-acc"],
      ["", "  ✓ carregando o futuro", "c-ok"],
    ];
    if (reduced) {
      term.innerHTML = script
        .map(([p, txt, cls]) => `<span class="${p ? "" : cls}">${p}${txt}</span>`)
        .join("\n");
      return;
    }
    let started = false;
    const run = async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      for (;;) {
        term.innerHTML = "";
        for (const [prompt, text, cls] of script) {
          const line = document.createElement("span");
          line.className = prompt ? "" : cls;
          term.appendChild(line);
          const caret = document.createElement("span");
          caret.className = "caret";
          if (prompt) {
            line.innerHTML = `<span class="c-ok">${prompt}</span>`;
            const cmd = document.createElement("span");
            cmd.className = cls;
            line.appendChild(cmd);
            line.appendChild(caret);
            for (const ch of text) {
              cmd.textContent += ch;
              await sleep(38 + Math.random() * 50);
            }
            await sleep(350);
          } else {
            line.textContent = text;
            await sleep(500);
          }
          caret.remove();
          term.appendChild(document.createTextNode("\n"));
        }
        const c = document.createElement("span");
        c.className = "caret";
        term.appendChild(c);
        await sleep(3200);
      }
    };
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !started) {
        started = true;
        run();
      }
    });
    io.observe(term);
  }

  function setupNav(lenisInstance) {
    const nav = $(".nav");
    const links = $$(".nav__links a");
    const pill = $(".nav__pill");
    const burger = $(".nav__burger");
    const menu = $(".mobile-menu");

    const go = (e) => {
      const href = e.currentTarget.getAttribute("href");
      if (!href || !href.startsWith("#")) return;
      const target = href === "#top" ? 0 : $(href);
      if (target === null) return;
      e.preventDefault();
      closeMenu();
      if (lenisInstance) lenisInstance.scrollTo(target, { offset: href === "#top" ? 0 : -20, duration: 1.6 });
      else if (target === 0) window.scrollTo({ top: 0, behavior: "smooth" });
      else target.scrollIntoView({ behavior: "smooth" });
    };
    $$('a[href^="#"]').forEach((a) => a.addEventListener("click", go));

    function closeMenu() {
      if (!menu) return;
      menu.classList.remove("is-open");
      menu.setAttribute("aria-hidden", "true");
      burger.setAttribute("aria-expanded", "false");
      if (lenisInstance) lenisInstance.start();
    }
    if (burger) {
      burger.addEventListener("click", () => {
        const open = !menu.classList.contains("is-open");
        menu.classList.toggle("is-open", open);
        menu.setAttribute("aria-hidden", String(!open));
        burger.setAttribute("aria-expanded", String(open));
        if (lenisInstance) open ? lenisInstance.stop() : lenisInstance.start();
      });
    }

    const movePill = (a) => {
      if (!a) { pill.style.opacity = 0; return; }
      pill.style.left = a.offsetLeft + "px";
      pill.style.width = a.offsetWidth + "px";
      pill.style.opacity = 1;
    };

    const sections = links.map((a) => $(a.getAttribute("href"))).filter(Boolean);
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (nav) nav.classList.toggle("is-hidden", y > last && y > 400);
      last = y;
      let current = null;
      sections.forEach((s, i) => {
        if (s.getBoundingClientRect().top < window.innerHeight * 0.4) current = links[i];
      });
      links.forEach((l) => l.classList.toggle("is-active", l === current));
      movePill(current);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }
})();

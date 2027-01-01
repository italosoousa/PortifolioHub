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

  // tradução (i18n.js); sem ele, o site segue em português
  const i18n = window.I18N || { lang: "pt", t: (s) => s, dyn: () => null, onChange: () => {} };

  const clockEl = $("[data-clock]");
  const tickClock = () => {
    if (!clockEl) return;
    const t = new Intl.DateTimeFormat(i18n.lang === "en" ? "en-GB" : "pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    }).format(new Date());
    clockEl.textContent = `${t} ${i18n.dyn("clock") || "em Brasília"}`;
  };
  tickClock();
  setInterval(tickClock, 30000);

  i18n.onChange(() => {
    tickClock();
    window.dispatchEvent(new Event("scroll")); // reposiciona a pílula do menu
  });

  // divide texto em letras ou palavras, mantendo espaços
  function split(el, mode) {
    el.querySelector(":scope > .sr-only")?.remove();
    const text = el.dataset.pt ? i18n.t(el.dataset.pt) : el.textContent;
    el.dataset.split = mode;
    el.textContent = "";
    // leitores de tela ignoram aria-label em <span>/<p>: o texto inteiro vai numa cópia
    // invisível e as palavras/letras animadas ficam escondidas deles
    const sr = document.createElement("span");
    sr.className = "sr-only";
    sr.textContent = text;
    el.appendChild(sr);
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
     UNIVERSO
     - #stars: céu estrelado em 3 camadas com parallax, cintilação,
       estrelas cadentes, constelações em volta do cursor e
       "dobra espacial" (as estrelas viram riscos quando o scroll acelera)
     - #field: corpo celeste feito de partículas, com luz e sombra,
       que vira outro astro a cada seção
     ========================================================= */
  const canvas = $("#field");
  const ctx = canvas.getContext("2d");
  const starCanvas = $("#stars");
  const sctx = starCanvas.getContext("2d");
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const isSmall = () => window.innerWidth < 760;
  const N = isSmall() ? 1500 : 3000;
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const smooth = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  let W = 0;
  let H = 0;

  // estado compartilhado com as animações GSAP mais abaixo
  const space = { warp: 0 };

  /* ---------------- céu estrelado ---------------- */
  const STAR_COLORS = ["255,255,255", "205,215,255", "255,238,214", "222,228,240", "200,236,236"];
  const PARALLAX = [0.04, 0.1, 0.22];
  let stars = [];

  function buildStars() {
    const density = isSmall() ? 2400 : 1500;
    const count = Math.round((W * H) / density);
    stars = Array.from({ length: count }, () => {
      const l = Math.random();
      const z = l < 0.68 ? 0 : l < 0.94 ? 1 : 2;
      return {
        x: Math.random() * W,
        y: Math.random() * H,
        z,
        r: [0.6, 1, 1.5][z] * rand(0.7, 1.3),
        tw: rand(0.4, 2.2),
        ph: rand(0, TAU),
        c: STAR_COLORS[(Math.random() * STAR_COLORS.length) | 0],
        a: [0.45, 0.7, 0.95][z] * rand(0.55, 1),
        sx: 0,
        sy: 0,
      };
    });
  }

  let lastW = 0;
  function resize() {
    // no celular a barra de endereço some/aparece ao rolar e dispara resize só de altura:
    // nesse caso não sorteia as estrelas de novo (o céu "pulava")
    const onlyBarMoved = !finePointer && lastW === window.innerWidth && Math.abs(window.innerHeight - H) < 160;
    lastW = window.innerWidth;
    W = window.innerWidth;
    H = window.innerHeight;
    [canvas, starCanvas].forEach((c) => {
      c.width = W * DPR;
      c.height = H * DPR;
    });
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (!onlyBarMoved) buildStars();
  }
  resize();

  const mouse = { x: 0, y: 0, sx: 0, sy: 0, px: -999, py: -999, inside: false };
  const dust = [];
  window.addEventListener("pointermove", (e) => {
    mouse.x = (e.clientX / W - 0.5) * 2;
    mouse.y = (e.clientY / H - 0.5) * 2;
    mouse.px = e.clientX;
    mouse.py = e.clientY;
    mouse.inside = true;
    if (finePointer && !reduced && dust.length < 90) {
      dust.push({
        x: e.clientX,
        y: e.clientY,
        vx: rand(-0.35, 0.35),
        vy: rand(-0.2, 0.5),
        life: 1,
        r: rand(0.6, 1.8),
        c: STAR_COLORS[(Math.random() * STAR_COLORS.length) | 0],
      });
    }
  });
  document.addEventListener("pointerleave", () => (mouse.inside = false));

  const shooting = [];
  let nextShoot = 1800;

  function drawStars(time, dt, vel) {
    sctx.clearRect(0, 0, W, H);
    const y = window.scrollY;
    const speed = Math.min(Math.abs(vel), 90);
    const dir = vel >= 0 ? 1 : -1;
    const warp = space.warp;
    const cx = W / 2;
    const cy = H / 2;
    const t = time * 0.001;

    for (const s of stars) {
      let sy = (s.y - y * PARALLAX[s.z]) % H;
      if (sy < 0) sy += H;
      const sx = s.x - mouse.sx * 8 * (s.z + 1);
      s.sx = sx;
      s.sy = sy;
      const a = s.a * (0.6 + 0.4 * Math.sin(t * s.tw + s.ph));
      const streak = speed * PARALLAX[s.z] * 5;

      if (warp > 0.02) {
        // salto no hiperespaço: riscos saindo do centro
        const k = warp * 0.45 * (s.z + 1);
        sctx.strokeStyle = `rgba(${s.c},${Math.min(1, a + warp * 0.6).toFixed(3)})`;
        sctx.lineWidth = s.r;
        sctx.beginPath();
        sctx.moveTo(sx, sy);
        sctx.lineTo(sx + (sx - cx) * k, sy + (sy - cy) * k);
        sctx.stroke();
      } else if (streak > 1.2) {
        sctx.strokeStyle = `rgba(${s.c},${a.toFixed(3)})`;
        sctx.lineWidth = s.r;
        sctx.beginPath();
        sctx.moveTo(sx, sy);
        sctx.lineTo(sx, sy + streak * dir);
        sctx.stroke();
      } else if (s.z === 2) {
        sctx.fillStyle = `rgba(${s.c},${a.toFixed(3)})`;
        sctx.beginPath();
        sctx.arc(sx, sy, s.r, 0, TAU);
        sctx.fill();
        // brilho em cruz das estrelas mais próximas
        sctx.fillStyle = `rgba(${s.c},${(a * 0.22).toFixed(3)})`;
        sctx.fillRect(sx - s.r * 4, sy - 0.4, s.r * 8, 0.8);
        sctx.fillRect(sx - 0.4, sy - s.r * 4, 0.8, s.r * 8);
      } else {
        sctx.fillStyle = `rgba(${s.c},${a.toFixed(3)})`;
        sctx.fillRect(sx, sy, s.r, s.r);
      }
    }

    // constelações: liga as estrelas próximas do cursor
    if (finePointer && mouse.inside && warp < 0.02) {
      const near = [];
      for (const s of stars) {
        if (s.z === 0) continue;
        const d = Math.hypot(s.sx - mouse.px, s.sy - mouse.py);
        if (d < 170) near.push(s);
        if (near.length > 14) break;
      }
      sctx.lineWidth = 0.6;
      for (let i = 0; i < near.length; i++) {
        for (let j = i + 1; j < near.length; j++) {
          const d = Math.hypot(near[i].sx - near[j].sx, near[i].sy - near[j].sy);
          if (d > 120) continue;
          sctx.strokeStyle = `rgba(225,230,240,${(0.3 * (1 - d / 120)).toFixed(3)})`;
          sctx.beginPath();
          sctx.moveTo(near[i].sx, near[i].sy);
          sctx.lineTo(near[j].sx, near[j].sy);
          sctx.stroke();
        }
      }
    }

    // estrelas cadentes
    nextShoot -= dt;
    if (nextShoot <= 0 && warp < 0.02) {
      nextShoot = rand(2600, 6500);
      const sp = rand(10, 16);
      shooting.push({ x: rand(W * 0.3, W * 1.05), y: rand(-30, H * 0.35), vx: -sp, vy: sp * rand(0.35, 0.6), life: 1 });
    }
    for (let i = shooting.length - 1; i >= 0; i--) {
      const m = shooting[i];
      m.x += m.vx;
      m.y += m.vy;
      m.life -= 0.014;
      if (m.life <= 0) {
        shooting.splice(i, 1);
        continue;
      }
      const tx = m.x - m.vx * 14;
      const ty = m.y - m.vy * 14;
      const g = sctx.createLinearGradient(m.x, m.y, tx, ty);
      g.addColorStop(0, `rgba(255,255,255,${m.life.toFixed(3)})`);
      g.addColorStop(0.3, `rgba(205,222,255,${(m.life * 0.5).toFixed(3)})`);
      g.addColorStop(1, "rgba(205,222,255,0)");
      sctx.strokeStyle = g;
      sctx.lineWidth = 1.6;
      sctx.beginPath();
      sctx.moveTo(m.x, m.y);
      sctx.lineTo(tx, ty);
      sctx.stroke();
      sctx.fillStyle = `rgba(255,255,255,${m.life.toFixed(3)})`;
      sctx.beginPath();
      sctx.arc(m.x, m.y, 1.6, 0, TAU);
      sctx.fill();
    }

    // poeira estelar que sai do cursor
    for (let i = dust.length - 1; i >= 0; i--) {
      const p = dust[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.022;
      if (p.life <= 0) {
        dust.splice(i, 1);
        continue;
      }
      sctx.fillStyle = `rgba(${p.c},${(p.life * 0.9).toFixed(3)})`;
      sctx.beginPath();
      sctx.arc(p.x, p.y, p.r * p.life, 0, TAU);
      sctx.fill();
    }
  }

  /* ---------------- astros em partículas ---------------- */
  // cada forma guarda posição, cor, normal (para a luz) e quanto a luz afeta o ponto
  function makeShape(fill, preRotZ = 0) {
    const P = new Float32Array(N * 3);
    const C = new Float32Array(N * 3);
    const NR = new Float32Array(N * 3);
    const L = new Float32Array(N);
    let k = 0;
    const cz = Math.cos(preRotZ);
    const sz = Math.sin(preRotZ);
    const add = (x, y, z, c, lit = 0, nx = 0, ny = 0, nz = 0) => {
      if (k >= N) return;
      const j = k * 3;
      P[j] = x * cz - y * sz;
      P[j + 1] = x * sz + y * cz;
      P[j + 2] = z;
      NR[j] = nx * cz - ny * sz;
      NR[j + 1] = nx * sz + ny * cz;
      NR[j + 2] = nz;
      C[j] = c[0];
      C[j + 1] = c[1];
      C[j + 2] = c[2];
      L[k] = lit;
      k++;
    };
    fill(add);
    // completa o que faltar repetindo pontos já criados
    const filled = Math.max(1, k);
    while (k < N) {
      const src = ((Math.random() * filled) | 0) * 3;
      const j = k * 3;
      for (let q = 0; q < 3; q++) {
        P[j + q] = P[src + q];
        C[j + q] = C[src + q];
        NR[j + q] = NR[src + q];
      }
      L[k] = L[src / 3];
      k++;
    }
    return { P, C, NR, L };
  }

  // pontos espalhados na superfície de uma esfera
  function ball(add, n, r, ox, oy, oz, color, lit = 1) {
    const g = Math.PI * (3 - Math.sqrt(5));
    const off = Math.random() * TAU;
    for (let i = 0; i < n; i++) {
      const y = 1 - ((i + 0.5) / n) * 2;
      const rr = Math.sqrt(1 - y * y);
      const th = g * i + off;
      const nx = Math.cos(th) * rr;
      const nz = Math.sin(th) * rr;
      add(ox + nx * r, oy + y * r, oz + nz * r, color(nx, y, nz, th), lit, nx, y, nz);
    }
  }

  function ring(add, n, r0, r1, color, lit = 0, thick = 0.012, gap) {
    for (let i = 0; i < n; i++) {
      let r = rand(r0, r1);
      if (gap && r > gap[0] && r < gap[1]) r = Math.random() < 0.5 ? gap[0] - rand(0, 0.03) : gap[1] + rand(0, 0.03);
      const a = Math.random() * TAU;
      add(Math.cos(a) * r, rand(-thick, thick), Math.sin(a) * r, color(r, a), lit, 0, 1, 0);
    }
  }

  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const VIOLET = [96, 106, 132];
  const LAVENDER = [200, 206, 220];
  const PINK = [214, 190, 176];
  const CREAM = [236, 228, 214];
  const TEAL = [94, 234, 212];
  const BLUE = [52, 88, 150];
  const AMBER = [255, 196, 120];
  const GREY = [190, 190, 215];

  // 0. hero: gigante gasoso com anéis
  const ringedPlanet = makeShape((add) => {
    ball(add, Math.round(N * 0.55), 0.68, 0, 0, 0, (x, y, z, th) => {
      const b = Math.sin(y * 11 + Math.sin(th * 3) * 0.5) * 0.5 + 0.5;
      const b2 = Math.sin(y * 4.5 + 1) * 0.5 + 0.5;
      return mix(mix(VIOLET, PINK, b), CREAM, b2 * 0.45);
    });
    ring(add, Math.round(N * 0.45), 0.92, 1.42, (r) => mix(CREAM, AMBER, (r - 0.92) / 0.5 * 0.7), 0.2, 0.008, [1.17, 1.22]);
  }, -0.38);

  // 1. sobre: planeta azul com lua e órbita
  const earthMoon = makeShape((add) => {
    ball(add, Math.round(N * 0.62), 0.66, -0.15, 0, 0, (x, y, z, th) => {
      const land = Math.sin(x * 5.2 + Math.cos(y * 4)) * Math.cos(z * 4.4 + y * 2) > 0.18;
      const ice = Math.abs(y) > 0.86;
      return ice ? [235, 240, 255] : land ? TEAL : BLUE;
    });
    ball(add, Math.round(N * 0.1), 0.74, -0.15, 0, 0, () => [150, 220, 255], 0); // atmosfera
    ball(add, Math.round(N * 0.12), 0.15, 1.05, 0.22, 0.35, () => GREY);       // lua
    for (let i = 0, n = Math.round(N * 0.16); i < n; i++) {
      const a = (i / n) * TAU;
      add(-0.15 + Math.cos(a) * 1.25, 0.22 * Math.sin(a + 0.6) * 0.3 + 0.1, Math.sin(a) * 1.25, [130, 136, 160], 0, 0, 1, 0);
    }
  }, 0.2);

  // 2. experiência: sistema solar
  const solarSystem = makeShape((add) => {
    ball(add, Math.round(N * 0.2), 0.2, 0, 0, 0, (x, y) => mix([255, 236, 190], AMBER, Math.abs(y)), 0);
    const orbits = [0.42, 0.66, 0.92, 1.2];
    const planets = [
      { c: TEAL, r: 0.06 },
      { c: PINK, r: 0.08 },
      { c: VIOLET, r: 0.11 },
      { c: AMBER, r: 0.07 },
    ];
    orbits.forEach((R, i) => {
      ring(add, Math.round(N * 0.1), R - 0.006, R + 0.006, () => [120, 126, 148], 0, 0.004);
      const a = i * 1.9 + 0.6;
      ball(add, Math.round(N * 0.06), planets[i].r, Math.cos(a) * R, 0, Math.sin(a) * R, () => planets[i].c);
    });
  });

  // 3. projetos: cinturão de asteroides
  const asteroids = makeShape((add) => {
    const rocks = 46;
    const per = Math.floor(N / rocks);
    // cada rocha nasce como uma esfera unitária; a posição e o formato irregular vêm em shapeAsteroids()
    for (let k = 0; k < rocks; k++) {
      const tint = mix(GREY, [k % 3 ? 150 : 120, 140, k % 2 ? 160 : 135], rand(0.1, 0.45));
      ball(add, per, 1, 0, 0, 0, () => tint);
    }
  });

  // 4. stack: planeta com luas em órbitas inclinadas
  const moonSystem = makeShape((add) => {
    ball(add, Math.round(N * 0.34), 0.32, 0, 0, 0, (x, y) => mix(VIOLET, PINK, y * 0.5 + 0.5));
    const tilts = [0, 1.05, 2.1];
    const cols = [TEAL, PINK, LAVENDER];
    tilts.forEach((tl, i) => {
      const n = Math.round(N * 0.17);
      for (let q = 0; q < n; q++) {
        const a = (q / n) * TAU;
        const x = Math.cos(a) * 1;
        const y = Math.sin(a) * 0.32;
        add(x * Math.cos(tl), y, x * Math.sin(tl), mix(cols[i], [110, 114, 135], 0.55), 0, 0, 1, 0);
      }
      const a = i * 2.3 + 0.4;
      const mx = Math.cos(a);
      const my = Math.sin(a) * 0.32;
      ball(add, Math.round(N * 0.05), 0.07, mx * Math.cos(tl), my, mx * Math.sin(tl), () => cols[i]);
    });
  }, 0.3);

  // 5. formação: horizonte de um planeta gigante nascendo embaixo da tela
  const horizon = makeShape((add) => {
    ball(add, Math.round(N * 0.82), 1, 0, 0, 0, (x, y, z, th) => {
      const b = Math.sin(y * 16 + Math.sin(th * 4) * 0.8) * 0.5 + 0.5;
      return mix(mix([44, 52, 70], VIOLET, b), TEAL, Math.max(0, y) * 0.3);
    });
    ball(add, Math.round(N * 0.18), 1.045, 0, 0, 0, () => [160, 230, 255], 0); // brilho da atmosfera
  });

  // 6. contato: galáxia espiral
  const galaxy = makeShape((add) => {
    const arms = 4;
    for (let i = 0; i < N; i++) {
      const core = i < N * 0.16;
      const d = core ? Math.pow(Math.random(), 2) * 0.22 : Math.pow(Math.random(), 0.6) * 1.3;
      const arm = i % arms;
      const a = d * 3.4 + (arm / arms) * TAU + rand(-0.28, 0.28);
      const c = core ? mix([255, 245, 225], AMBER, Math.random() * 0.5) : mix(mix(PINK, VIOLET, d / 1.3), TEAL, Math.random() < 0.18 ? 0.7 : 0);
      add(Math.cos(a) * d, rand(-0.05, 0.05) * (1.4 - d), Math.sin(a) * d, c, 0, 0, 1, 0);
    }
  });

  // deformação dos asteroides (rochas irregulares) — feita aqui para manter makeShape simples
  (function shapeAsteroids() {
    const s = asteroids;
    const rocks = 46;
    const per = Math.floor(N / rocks);
    for (let k = 0; k < rocks; k++) {
      const a = rand(0, TAU);
      const R = rand(0.75, 1.45);
      const ox = Math.cos(a) * R;
      const oz = Math.sin(a) * R;
      const oy = rand(-0.12, 0.12);
      const size = rand(0.03, 0.11);
      const lx = rand(0.7, 1.35);
      const ly = rand(0.6, 1.1);
      const lz = rand(0.7, 1.35);
      for (let q = 0; q < per; q++) {
        const j = (k * per + q) * 3;
        s.P[j] = ox + s.NR[j] * size * lx;
        s.P[j + 1] = oy + s.NR[j + 1] * size * ly;
        s.P[j + 2] = oz + s.NR[j + 2] * size * lz;
      }
    }
    // poeira fina do cinturão no que sobrou
    for (let i = rocks * per; i < N; i++) {
      const a = rand(0, TAU);
      const R = rand(0.7, 1.5);
      const j = i * 3;
      s.P[j] = Math.cos(a) * R;
      s.P[j + 1] = rand(-0.05, 0.05);
      s.P[j + 2] = Math.sin(a) * R;
      s.L[i] = 0;
      s.C[j] = 140; s.C[j + 1] = 140; s.C[j + 2] = 155;
    }
  })();

  // forma, posição na tela, escala, inclinação; fit "max" mede pela maior dimensão da tela
  const SHAPES = [
    { ...ringedPlanet, cx: 0.72, cy: 0.5, scale: 0.3, tilt: 0.32, glow: [220, 214, 200, 0.1, 1.05] },   // hero
    { ...earthMoon, cx: 0.3, cy: 0.5, scale: 0.3, tilt: 0.28, glow: [94, 190, 255, 0.16, 1.0] },        // sobre
    { ...solarSystem, cx: 0.8, cy: 0.5, scale: 0.3, tilt: 0.95, glow: [255, 190, 110, 0.3, 0.5] },     // experiência
    { ...asteroids, cx: 0.5, cy: 0.52, scale: 0.42, tilt: 0.42, glow: [200, 205, 220, 0.03, 1.4] },    // projetos
    { ...moonSystem, cx: 0.78, cy: 0.42, scale: 0.3, tilt: 0.3, glow: [200, 210, 230, 0.1, 0.6] },     // stack
    { ...horizon, cx: 0.5, cy: 1.5, scale: 0.62, tilt: 0.18, fit: "max", glow: [94, 234, 212, 0.12, 1.25] }, // formação / certificados
    { ...galaxy, cx: 0.5, cy: 0.5, scale: 0.46, tilt: 1.08, glow: [255, 220, 180, 0.22, 0.55] },      // contato
  ];

  // planetas só de pontos, em branco e cinza: sem discos sólidos, sem brilho colorido
  SHAPES.forEach((S) => {
    S.bodies = [];
    S.glow = [0, 0, 0, 0, 1];
    for (let j = 0; j < S.C.length; j += 3) {
      const lum = S.C[j] * 0.3 + S.C[j + 1] * 0.59 + S.C[j + 2] * 0.11;
      const v = 150 + lum * 0.42;
      S.C[j] = v;
      S.C[j + 1] = v;
      S.C[j + 2] = Math.min(255, v + 6);
    }
  });

  const sizes = new Float32Array(N);
  for (let i = 0; i < N; i++) sizes[i] = rand(0.9, 2.1);

  // luz vindo de cima, da esquerda e da frente
  const LX = -0.55;
  const LY = -0.5;
  const LZ = -0.67;

  // âncoras: cada seção com data-shape
  let anchors = [];
  function computeAnchors() {
    anchors = $$("[data-shape]").map((el) => ({
      y: el.getBoundingClientRect().top + window.scrollY - H * 0.55,
      shape: Number(el.dataset.shape),
    }));
    anchors.sort((a, b) => a.y - b.y);
  }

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

  let rotY = 0;
  let scrollVel = 0;
  let lastScroll = window.scrollY;
  let fieldAlpha = 0;
  let lastTime = 0;

  function draw(time) {
    const dt = lastTime ? Math.min(64, time - lastTime) : 16;
    lastTime = time;
    const y = window.scrollY;
    scrollVel = lerp(scrollVel, y - lastScroll, 0.12);
    lastScroll = y;

    mouse.sx = lerp(mouse.sx, mouse.x, 0.05);
    mouse.sy = lerp(mouse.sy, mouse.y, 0.05);
    rotY += 0.0022 + Math.abs(scrollVel) * 0.0008 + space.warp * 0.02;
    fieldAlpha = lerp(fieldAlpha, 1, 0.02);

    drawStars(time, dt, scrollVel);

    const { a, b, t } = morphState(y);
    const SA = SHAPES[a];
    const SB = SHAPES[b];
    const small = isSmall();
    const base = (S) => (S.fit === "max" ? Math.max(W, H) : Math.min(W, H * 1.4) * (small ? 1.25 : 1));
    const cx = (small ? 0.5 : lerp(SA.cx, SB.cx, t)) * W;
    const cy = lerp(SA.cy, SB.cy, t) * H;
    const scale = lerp(SA.scale * base(SA), SB.scale * base(SB), t);
    const tilt = lerp(SA.tilt, SB.tilt, t) + mouse.sy * 0.2;
    const ry = rotY + mouse.sx * 0.45;
    const cosY = Math.cos(ry);
    const sinY = Math.sin(ry);
    const cosX = Math.cos(tilt);
    const sinX = Math.sin(tilt);
    const t01 = time * 0.001;
    const baseAlpha = (small ? 0.6 : 1) * fieldAlpha;

    ctx.clearRect(0, 0, W, H);

    // brilho de atmosfera atrás do astro
    const GA = SA.glow;
    const GB = SB.glow;
    const gr = lerp(GA[4], GB[4], t) * scale;
    const ga = lerp(GA[3], GB[3], t) * fieldAlpha * (small ? 0.7 : 1);
    if (gr > 1 && ga > 0.01) {
      const gc = [0, 1, 2].map((q) => lerp(GA[q], GB[q], t) | 0).join(",");
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, gr);
      grad.addColorStop(0, `rgba(${gc},${ga.toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(${gc},${(ga * 0.45).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${gc},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(cx - gr, cy - gr, gr * 2, gr * 2);
    }

    // corpos sólidos: os de A somem na 1ª metade da transição, os de B surgem na 2ª
    const project = (bd, alpha) => {
      const x1 = bd.x * cosY - bd.z * sinY;
      const z1 = bd.x * sinY + bd.z * cosY;
      const y1 = bd.y * cosX - z1 * sinX;
      const z2 = bd.y * sinX + z1 * cosX;
      const ps = 2.6 / (2.6 + z2);
      return { x: cx + x1 * scale * ps, y: cy + y1 * scale * ps, z: z2, R: bd.r * scale * ps, c: bd.c, emit: bd.emit, alpha };
    };
    const aA = (1 - smooth(Math.min(1, t * 2))) * fieldAlpha;
    const aB = smooth(Math.max(0, t * 2 - 1)) * fieldAlpha;
    const solids = [];
    if (aA > 0.01) SA.bodies.forEach((bd) => solids.push(project(bd, aA)));
    if (aB > 0.01 && b !== a) SB.bodies.forEach((bd) => solids.push(project(bd, aB)));
    solids.sort((p, q) => q.z - p.z);
    for (const bd of solids) {
      if (bd.R < 0.5) continue;
      const [r0, g0, b0] = bd.c;
      let grad;
      if (bd.emit) {
        grad = ctx.createRadialGradient(bd.x, bd.y, 0, bd.x, bd.y, bd.R);
        grad.addColorStop(0, `rgba(255,250,235,${bd.alpha})`);
        grad.addColorStop(0.6, `rgba(${r0},${g0},${b0},${bd.alpha})`);
        grad.addColorStop(1, `rgba(${r0},${(g0 * 0.6) | 0},${(b0 * 0.4) | 0},${bd.alpha * 0.9})`);
      } else {
        grad = ctx.createRadialGradient(bd.x + LX * bd.R * 0.55, bd.y + LY * bd.R * 0.55, bd.R * 0.04, bd.x, bd.y, bd.R);
        grad.addColorStop(0, `rgba(${Math.min(255, r0 * 1.6) | 0},${Math.min(255, g0 * 1.6) | 0},${Math.min(255, b0 * 1.5) | 0},${bd.alpha * 0.95})`);
        grad.addColorStop(0.5, `rgba(${(r0 * 0.55) | 0},${(g0 * 0.55) | 0},${(b0 * 0.6) | 0},${bd.alpha})`);
        grad.addColorStop(0.85, `rgba(${(r0 * 0.14) | 0},${(g0 * 0.12) | 0},${(b0 * 0.2) | 0},${bd.alpha})`);
        grad.addColorStop(1, `rgba(6,5,16,${bd.alpha})`);
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bd.x, bd.y, bd.R, 0, TAU);
      ctx.fill();
      // borda iluminada (atmosfera)
      if (!bd.emit && bd.R > 6) {
        ctx.strokeStyle = `rgba(${Math.min(255, r0 + 110)},${Math.min(255, g0 + 110)},${Math.min(255, b0 + 110)},${(bd.alpha * 0.2).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, bd.R * 0.025);
        ctx.beginPath();
        ctx.arc(bd.x, bd.y, bd.R, Math.PI * 0.85, Math.PI * 1.75);
        ctx.stroke();
      }
    }

    ctx.globalCompositeOperation = "lighter";

    for (let i = 0; i < N; i++) {
      const j = i * 3;
      // atraso por partícula: a transformação "escorre" pela forma
      const d = Math.min(1, Math.max(0, t * 1.35 - (i / N) * 0.35));
      const e = smooth(d);
      let x = lerp(SA.P[j], SB.P[j], e);
      let yy = lerp(SA.P[j + 1], SB.P[j + 1], e);
      let z = lerp(SA.P[j + 2], SB.P[j + 2], e);
      const br = 1 + Math.sin(t01 * 0.8 + i * 0.01) * 0.008;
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

      // luz: gira a normal junto com o ponto
      const lit = lerp(SA.L[i], SB.L[i], e);
      let shade = 1;
      let occl = 1;
      if (lit > 0.01) {
        const nx0 = lerp(SA.NR[j], SB.NR[j], e);
        const ny0 = lerp(SA.NR[j + 1], SB.NR[j + 1], e);
        const nz0 = lerp(SA.NR[j + 2], SB.NR[j + 2], e);
        const nx = nx0 * cosY - nz0 * sinY;
        const nz1 = nx0 * sinY + nz0 * cosY;
        const ny = ny0 * cosX - nz1 * sinX;
        const nz = ny0 * sinX + nz1 * cosX;
        const diff = Math.max(0, nx * LX + ny * LY + nz * LZ);
        shade = 1 - lit + lit * (0.16 + 1.35 * diff);
        // lado de trás do planeta fica escondido
        if (nz > 0.1) occl = 1 - lit * 0.85;
      }

      // partícula atrás de um planeta sólido fica escondida
      for (let q = 0; q < solids.length; q++) {
        const bd = solids[q];
        if (z2 > bd.z + 0.02) {
          const ddx = px - bd.x;
          const ddy = py - bd.y;
          if (ddx * ddx + ddy * ddy < bd.R * bd.R * 0.96) occl *= 1 - bd.alpha;
        }
      }

      const depth = (z2 + 1.4) / 2.8;
      const alpha = baseAlpha * (1 - depth * 0.6) * occl;
      if (alpha < 0.02) continue;
      const r = Math.min(255, lerp(SA.C[j], SB.C[j], e) * shade) | 0;
      const g = Math.min(255, lerp(SA.C[j + 1], SB.C[j + 1], e) * shade) | 0;
      const bl = Math.min(255, lerp(SA.C[j + 2], SB.C[j + 2], e) * shade) | 0;
      const s = sizes[i] * persp;
      ctx.fillStyle = `rgba(${r},${g},${bl},${alpha.toFixed(3)})`;
      ctx.fillRect(px, py, s, s);
    }
    ctx.globalCompositeOperation = "source-over";
  }

  let rafId = 0;
  function loop(time) {
    draw(time);
    rafId = requestAnimationFrame(loop);
  }

  // sempre cancela antes de agendar: se a página abrir numa aba em segundo plano,
  // não nascem dois loops (o planeta girava com o dobro da velocidade)
  document.addEventListener("visibilitychange", () => {
    cancelAnimationFrame(rafId);
    if (!document.hidden && !reduced) {
      lastTime = 0;
      rafId = requestAnimationFrame(loop);
    }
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
    document.documentElement.classList.add("sem-pin"); // o carrossel de projetos rola de lado (style.css)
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
  $$(".scrub-text").forEach((el) => split(el, "words"));

  gsap.set(heroChars, { yPercent: 110, rotate: 6 });
  gsap.set(".hero__dot", { scale: 0 });
  gsap.set(".reveal-up", { y: 30, opacity: 0 });
  gsap.set(".hero__roles", { opacity: 0, y: 20 });
  gsap.set(".hero__meta span", { opacity: 0, y: 10 });

  /* ---------- preloader ---------- */
  const countEl = $("[data-count]");
  const counter = { v: 100 };
  const pre = gsap.timeline();
  pre
    .to(counter, {
      v: 0,
      duration: 1.6,
      ease: "power2.inOut",
      onUpdate: () => (countEl.textContent = String(Math.round(counter.v)).padStart(3, "0")),
    })
    .to(".preloader__bar span", { width: "100%", duration: 1.6, ease: "power2.inOut" }, 0)
    .to(".preloader__inner", { scale: 0.6, opacity: 0, duration: 0.45, ease: "power2.in" })
    // decolagem: salto no hiperespaço enquanto a cortina se abre
    .to(space, { warp: 1, duration: 0.5, ease: "power2.in" }, "<")
    .to(preloader, { opacity: 0, duration: 0.6, ease: "power2.out" }, "-=0.1")
    .call(intro)
    .to(space, { warp: 0, duration: 1.3, ease: "expo.out" }, "<");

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

  /* ---------- títulos de seção e texto do "sobre" ----------
     montados numa função para poder refazer quando o idioma muda */
  let textTweens = [];
  function buildTextAnimations() {
    textTweens.forEach((tw) => {
      if (tw.scrollTrigger) tw.scrollTrigger.kill();
      tw.revert();
    });
    textTweens = [];

    $$(".section__title, .contact__title").forEach((title) => {
      const words = $$(".word", title);
      const em = $$("em", title);
      textTweens.push(gsap.from([...words, ...em], {
        yPercent: 120,
        opacity: 0,
        rotate: 4,
        duration: 1.2,
        ease: "expo.out",
        stagger: 0.06,
        scrollTrigger: { trigger: title, start: "top 85%" },
      }));
    });

    textTweens.push(gsap.to($$(".scrub-text .word"), {
      opacity: 1,
      stagger: 0.05,
      ease: "none",
      scrollTrigger: { trigger: ".scrub-text", start: "top 80%", end: "bottom 45%", scrub: true },
    }));
  }
  buildTextAnimations();

  i18n.onChange(() => {
    $$(".split-words, .scrub-text").forEach((el) => split(el, "words"));
    buildTextAnimations();
    ScrollTrigger.refresh();
    // títulos que já passaram ficam prontos: sem isso o título na tela sumia e entrava de novo
    textTweens.forEach((tw) => {
      const st = tw.scrollTrigger;
      if (st && !st.vars.scrub && window.scrollY >= st.start) tw.progress(1);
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
  // A foto começa a se abrir assim que a borda dela aparece e já mostra conteúdo no primeiro
  // quadro (power3.out). Antes era expo.inOut a partir de 80% da tela: a foto ficava ~1,5 s
  // invisível e depois surgia de uma vez. O recorte inicial é posto aqui, não no CSS, para a
  // foto não sumir se o JS falhar.
  gsap.fromTo(
    ".about__photo-frame",
    { clipPath: "inset(0 0 100% 0 round 28px)" },
    {
      clipPath: "inset(0 0 0% 0 round 28px)",
      duration: 1.1,
      ease: "power3.out",
      scrollTrigger: { trigger: ".about__photo", start: "top 98%", once: true },
    }
  );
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

  // batch cria a animação só quando o cartão entra na tela e limpa o deslocamento no fim:
  // assim nenhum refresh do ScrollTrigger deixa o cartão parado fora do lugar
  ScrollTrigger.batch(".mini-card", {
    start: "top 90%",
    once: true,
    onEnter: (els) =>
      gsap.from(els, { y: 24, opacity: 0, duration: 1, ease: "expo.out", stagger: 0.1, clearProps: "transform,opacity" }),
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
    let freio = 1;
    let half = track.scrollWidth / 2;
    let visible = false;
    // correnteza de estrelas atrás dos planetas (planets.js)
    const stream = window.PLANETS && window.PLANETS.createStream
      ? window.PLANETS.createStream($(".marquee"), track)
      : null;
    window.addEventListener("resize", () => (half = track.scrollWidth / 2));
    ScrollTrigger.create({
      trigger: ".marquee",
      start: "top bottom",
      end: "bottom top",
      onToggle: (self) => (visible = self.isActive),
      onRefresh: () => {
        half = track.scrollWidth / 2;
        if (stream) stream.resize();
      },
      onUpdate: (self) => {
        dir = self.direction === 1 ? -1 : 1;
        boost = Math.min(Math.abs(self.getVelocity()) / 200, 12);
      },
    });
    gsap.ticker.add(() => {
      if (!visible) return;
      boost *= 0.94;
      // um planeta em foco freia a faixa (vitrine.js marca a classe)
      freio += ((track.classList.contains("tem-foco") ? 0 : 1) - freio) * 0.08;
      const vel = dir * (0.8 + boost) * freio;
      x += vel;
      if (x <= -half) x += half;
      if (x > 0) x -= half;
      gsap.set(track, { x });
      if (stream) stream.step(vel, x);
    });
  }

  /* ---------- timeline da experiência ---------- */
  const lineEl = $(".timeline__line");
  gsap.to(".timeline__line span", {
    scaleY: 1,
    ease: "none",
    scrollTrigger: {
      trigger: ".timeline",
      start: "top 65%",
      end: "bottom 65%",
      scrub: true,
      // o cometa vai na ponta da linha
      onUpdate: (self) => {
        lineEl.style.setProperty("--p", self.progress.toFixed(4));
        lineEl.style.setProperty("--on", self.progress > 0.002 && self.progress < 0.998 ? 1 : 0);
      },
    },
  });

  /* ---------- nebulosas acompanham o scroll ---------- */
  // as nebulosas estão desligadas no CSS (display: none): só gasta o ticker se estiverem à vista
  const nebula = $(".nebula");
  if (nebula && getComputedStyle(nebula).display !== "none") {
    gsap.ticker.add(() => nebula.style.setProperty("--scroll", window.scrollY.toFixed(0)));
  }

  $$(".job").forEach((job) => {
    const card = $(".job__card", job);
    const node = $(".job__node", job);
    const tl = gsap.timeline({ scrollTrigger: { trigger: job, start: "top 82%" } });
    tl.from(node, { scale: 0, duration: 0.8, ease: "back.out(2.5)" })
      .from(card, { x: 60, opacity: 0, duration: 1.1, ease: "expo.out" }, 0.05);
    // o cartão da startup não tem lista: sem este teste o GSAP avisa "target not found"
    const items = $$(".job__list li, .chips li, details", card);
    if (items.length) {
      tl.from(items, { y: 14, opacity: 0, duration: 0.6, stagger: 0.035, ease: "power2.out" }, 0.35);
    }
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
      // no tween (e não no ScrollTrigger): o contador segue o trilho, que anda com atraso (scrub)
      onUpdate: () => projectsHud(-gsap.getProperty(hTrack, "x"), dist()),
    });

    // teclado: o foco num cartão fora da tela fazia o navegador rolar o .hscroll de lado e o
    // trilho ficava deslocado dali em diante. A rolagem lateral é desfeita e a página vai até
    // o ponto em que o cartão focado fica no meio da tela.
    const hWrap = $(".hscroll");
    const semRolagem = () => {
      if (hWrap.scrollLeft) hWrap.scrollLeft = 0;
      if (hWrap.scrollTop) hWrap.scrollTop = 0;
    };
    const aoFocar = (e) => {
      semRolagem();
      const card = e.target.closest(".pcard, .hscroll__end");
      const st = tween.scrollTrigger;
      if (!card || !st) return;
      const r = card.getBoundingClientRect();
      if (r.left >= 0 && r.right <= window.innerWidth) return;
      const noTrilho = r.left - hTrack.getBoundingClientRect().left;
      const alvo = st.start + Math.min(dist(), Math.max(0, noTrilho - (window.innerWidth - r.width) / 2));
      if (lenis) lenis.scrollTo(alvo, { duration: 0.6 });
      else window.scrollTo(0, alvo);
    };
    hWrap.addEventListener("scroll", semRolagem);
    hWrap.addEventListener("focusin", aoFocar);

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
      // o print desliza dentro da moldura enquanto o cartão cruza a tela
      const shot = $(".pcard__visual--shot > img", card);
      if (shot)
        gsap.fromTo(
          shot,
          { xPercent: 4, scale: 1.1 },
          {
            xPercent: -4,
            scale: 1.1,
            ease: "none",
            scrollTrigger: { trigger: card, containerAnimation: tween, start: "left right", end: "right left", scrub: true },
          }
        );
      // os números do cartão contam até o valor quando ele entra
      countStats(card, { trigger: card, containerAnimation: tween, start: "left 85%", once: true });
    });

    // tela que encolhe para o layout de celular: lá o carrossel rola de lado por conta própria
    return () => {
      hWrap.removeEventListener("scroll", semRolagem);
      hWrap.removeEventListener("focusin", aoFocar);
    };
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
    $$(".pcard").forEach((card) => countStats(card, { trigger: card, start: "top 85%", once: true }));
  });

  // "1.000+" e "45+" sobem de zero; textos como "RLS" ficam como estão
  function countStats(card, trigger) {
    $$(".pcard__stats strong", card).forEach((el) => {
      const m = el.textContent.trim().match(/^(\d[\d.,]*)(\D*)$/);
      if (!m) return;
      const sep = m[1].match(/[.,]/);
      const end = Number(m[1].replace(/[.,]/g, ""));
      const o = { v: 0 };
      const fmt = (n) => (sep ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep[0]) : String(n)) + m[2];
      gsap.to(o, {
        v: end,
        duration: 1.4,
        ease: "power3.out",
        scrollTrigger: trigger,
        onUpdate: () => (el.textContent = fmt(Math.round(o.v))),
        onComplete: () => (el.textContent = fmt(end)),
      });
    });
  }

  // once + clearProps: a animação não reinicia no meio (deixando o cartão meio apagado)
  // e não sobra transform inline que anule o hover
  ScrollTrigger.batch(".prow", {
    start: "top 92%",
    once: true,
    onEnter: (els) =>
      gsap.from(els, { y: 24, opacity: 0, duration: 0.8, ease: "expo.out", stagger: 0.05, clearProps: "transform,opacity" }),
  });

  /* ---------- stack ---------- */
  ScrollTrigger.batch(".bento__item", {
    start: "top 88%",
    once: true,
    onEnter: (els) =>
      gsap.from(els, { y: 60, opacity: 0, rotateX: -12, duration: 1.2, ease: "expo.out", stagger: 0.08, clearProps: "transform,opacity" }),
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
    once: true,
    onEnter: (els) =>
      gsap.from(els, { y: 50, opacity: 0, duration: 1, ease: "expo.out", stagger: 0.1, clearProps: "transform,opacity" }),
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

  /* ---------- sites no ar ---------- */
  const faixa = $(".sites__faixa-trilho");
  if (faixa) {
    gsap.fromTo(faixa, { xPercent: -4 }, {
      xPercent: -50,
      ease: "none",
      scrollTrigger: { trigger: ".sites__faixa", start: "top bottom", end: "bottom top", scrub: 0.6 },
    });
  }

  $$(".site").forEach((site) => {
    const lado = site.classList.contains("site--inverso") ? -1 : 1;
    const modelo = $(".site__modelo", site);
    const letras = split($(".site__nome", site), "chars");
    // uma só entrada por cartão: a janela sobe e o print se abre; o texto vem em seguida
    gsap.timeline({ defaults: { ease: "expo.out" }, scrollTrigger: { trigger: site, start: "top 78%", once: true } })
      .from($(".site__palco", site), { y: 70, opacity: 0, duration: 1.2 })
      .fromTo($(".site__print", site), { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 1.3, ease: "expo.inOut" }, 0.1)
      .from(modelo, { scale: 0.5, opacity: 0, duration: 1.1, ease: "back.out(1.6)" }, 0.6)
      .from($(".site__tipo", site), { y: 16, opacity: 0, duration: 0.8 }, 0.15)
      .from(letras, { yPercent: 115, rotate: 6, duration: 1, stagger: 0.045 }, 0.2)
      .from($(".site__resumo", site), { y: 20, opacity: 0, duration: 0.9 }, 0.4)
      .from($$(".site__pontos li", site), { x: 28 * lado, opacity: 0, duration: 0.8, stagger: 0.08 }, 0.5)
      .from($$(".chips li", site), { y: 12, opacity: 0, duration: 0.6, stagger: 0.05, clearProps: "transform,opacity" }, 0.75)
      .from($(".site__abrir", site), { y: 16, opacity: 0, duration: 0.8, clearProps: "transform,opacity" }, 0.85);
    // o modelo flutua mais rápido que a janela enquanto a página rola
    gsap.fromTo(modelo, { y: 50 }, {
      y: -50,
      ease: "none",
      scrollTrigger: { trigger: site, start: "top bottom", end: "bottom top", scrub: true },
    });
  });

  gsap.from(".sites__chamada > *", {
    y: 30,
    opacity: 0,
    duration: 1,
    ease: "expo.out",
    stagger: 0.1,
    clearProps: "transform,opacity",
    scrollTrigger: { trigger: ".sites__chamada", start: "top 88%" },
  });

  /* ---------- modelos 3D: chegam com a seção e saem com o início ---------- */
  $$(".section__modelo").forEach((el) => {
    gsap.from(el, {
      scale: 0.5,
      opacity: 0,
      rotate: -20,
      duration: 1.4,
      ease: "back.out(1.4)",
      scrollTrigger: { trigger: el, start: "top 92%" },
    });
  });
  gsap.to(".hero__modelo", {
    yPercent: -28,
    opacity: 0,
    ease: "none",
    scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true },
  });

  /* ---------- o traço dos rótulos se desenha ---------- */
  $$(".eyebrow").forEach((el) => {
    gsap.fromTo(el, { "--traco": 0 }, {
      "--traco": 1,
      duration: 1.2,
      ease: "expo.out",
      scrollTrigger: { trigger: el, start: "top 90%" },
    });
  });

  /* ---------- rodapé ---------- */
  gsap.from(".footer > *", {
    y: 20,
    opacity: 0,
    duration: 0.9,
    ease: "expo.out",
    stagger: 0.08,
    clearProps: "transform,opacity",
    scrollTrigger: { trigger: ".footer", start: "top 98%" },
  });

  /* ---------- faíscas no clique ---------- */
  window.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    for (let i = 0; i < 7; i++) {
      const faisca = document.createElement("span");
      faisca.className = "faisca";
      // dentro de uma janela aberta (dialog) só o que está nela aparece por cima
      (e.target.closest("dialog[open]") || document.body).appendChild(faisca);
      const angulo = (i / 7) * Math.PI * 2 + Math.random() * 0.6;
      const alcance = 24 + Math.random() * 30;
      gsap.fromTo(faisca, { x: e.clientX, y: e.clientY, scale: 1, rotate: 0 }, {
        x: e.clientX + Math.cos(angulo) * alcance,
        y: e.clientY + Math.sin(angulo) * alcance,
        scale: 0,
        rotate: 120,
        duration: 0.65,
        ease: "expo.out",
        onComplete: () => faisca.remove(),
      });
    }
  });

  /* ---------- interações de mouse ---------- */
  if (finePointer) {
    // as letras do nome pulam quando o ponteiro passa por elas
    heroChars.forEach((letra) => {
      letra.addEventListener("pointerenter", () => {
        gsap.fromTo(letra, { yPercent: 0 }, { yPercent: -14, duration: 0.22, ease: "power2.out", yoyo: true, repeat: 1, overwrite: "auto" });
      });
    });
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

  // os títulos foram criados antes da seção fixa de projetos (pin): ordena pela posição na
  // página para que os de baixo contem o espaço do pin e animem quando aparecem na tela
  ScrollTrigger.sort();
  ScrollTrigger.refresh();
  window.addEventListener("load", () => ScrollTrigger.refresh());

  /* =========================================================
     funções compartilhadas
     ========================================================= */
  function setupTerminal() {
    const term = $("[data-terminal]");
    if (!term) return;
    // texto no idioma atual (lido de novo a cada volta do terminal)
    const getScript = () => {
      const [created, secret, deploy, loading] = i18n.dyn("terminal") ||
        ["repositório criado", "████████████ confidencial", "deploy --quando=estiver-pronto", "✓ carregando o futuro"];
      return [
        ["$ ", "git init startup", "c-acc"],
        ["", `  ${created}`, "c-dim"],
        ["$ ", "npm run build --stealth", "c-acc"],
        ["", `  ${secret}`, "c-dim"],
        ["$ ", deploy, "c-acc"],
        ["", `  ${loading}`, "c-ok"],
      ];
    };
    if (reduced) {
      const renderStatic = () => {
        term.innerHTML = getScript()
          .map(([p, txt, cls]) => `<span class="${p ? "" : cls}">${p}${txt}</span>`)
          .join("\n");
      };
      renderStatic();
      i18n.onChange(renderStatic);
      return;
    }
    let started = false;
    let gen = 0; // muda quando o idioma muda: o laço antigo para e um novo começa
    const run = async (myGen) => {
      const sleep = (ms) =>
        new Promise((r) => setTimeout(r, ms)).then(() => {
          if (myGen !== gen) throw new Error("idioma mudou");
        });
      for (;;) {
        term.innerHTML = "";
        for (const [prompt, text, cls] of getScript()) {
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
        run(gen).catch(() => {});
      }
    });
    io.observe(term);
    i18n.onChange(() => {
      if (!started) return;
      gen++;
      run(gen).catch(() => {});
    });
  }

  /* ---------- projetos: contador do carrossel, cartão clicável e filtro da lista ---------- */
  // pos = quanto o trilho já andou; max = o quanto ele pode andar
  function projectsHud(pos, max) {
    const now = $("[data-hud-now]");
    const bar = $("[data-hud-bar]");
    if (!now || !bar) return;
    const cards = $$(".pcard");
    if (!cards.length) return;
    const p = max > 0 ? Math.min(1, Math.max(0, pos / max)) : 0;
    // ponto de referência: começa no centro do 1º cartão e termina no centro do último
    const first = cards[0].offsetLeft + cards[0].offsetWidth / 2;
    const last = cards[cards.length - 1];
    const mid = pos + first + (last.offsetLeft + last.offsetWidth / 2 - max - first) * p;
    let best = 0;
    let bestD = Infinity;
    cards.forEach((c, i) => {
      const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
      if (d < bestD) { bestD = d; best = i; }
    });
    const txt = String(best + 1).padStart(2, "0");
    if (now.textContent !== txt) {
      now.textContent = txt;
      now.classList.remove("is-tick");
      void now.offsetWidth; // reinicia a animação do número
      now.classList.add("is-tick");
    }
    bar.style.setProperty("--p", p.toFixed(4));
    cards.forEach((c, i) => c.classList.toggle("is-current", i === best));
  }

  function setupProjects() {
    const total = $("[data-hud-total]");
    if (total) total.textContent = String($$(".pcard").length).padStart(2, "0");

    // celular (e desktop sem GSAP): o carrossel rola de lado e o contador acompanha
    const view = $(".hscroll__view");
    if (view) {
      const sync = () => projectsHud(view.scrollLeft, view.scrollWidth - view.clientWidth);
      view.addEventListener("scroll", sync, { passive: true });
      sync();
    }

    // carrossel sem fixar (movimento reduzido ou sem GSAP): com o mouse dá para arrastar de lado
    if (view && document.documentElement.classList.contains("sem-pin")) {
      let inicio = null;
      let arrastou = false;
      view.addEventListener("pointerdown", (e) => {
        if (e.pointerType !== "mouse" || e.button !== 0) return;
        inicio = { x: e.clientX, left: view.scrollLeft };
        arrastou = false;
      });
      window.addEventListener("pointermove", (e) => {
        if (!inicio) return;
        const dx = e.clientX - inicio.x;
        if (Math.abs(dx) > 6) arrastou = true;
        if (arrastou) view.scrollLeft = inicio.left - dx;
      });
      window.addEventListener("pointerup", () => (inicio = null));
      view.addEventListener("dragstart", (e) => e.preventDefault());
      // o clique que encerra um arrasto não abre o cartão
      view.addEventListener("click", (e) => {
        if (!arrastou) return;
        arrastou = false;
        e.stopPropagation();
        e.preventDefault();
      }, true);
    }

    // o cartão inteiro abre os detalhes (links e o próprio botão seguem funcionando)
    $$(".pcard").forEach((card) => {
      const btn = $("[data-open-project]", card);
      if (!btn) return;
      card.addEventListener("click", (e) => {
        if (!e.target.closest("a, button")) btn.click();
      });
    });

    // filtro da lista "Outros projetos"
    const rows = $$(".prow");
    const buttons = $$(".pfilter [data-filter]");
    buttons.forEach((b) => {
      const n = b.dataset.filter === "todos" ? rows.length : rows.filter((r) => r.dataset.group === b.dataset.filter).length;
      const count = document.createElement("span");
      count.className = "pfilter__n";
      count.textContent = n;
      b.appendChild(count);
      b.addEventListener("click", () => {
        if (b.getAttribute("aria-pressed") === "true") return;
        buttons.forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
        const shown = [];
        rows.forEach((r) => {
          const on = b.dataset.filter === "todos" || r.dataset.group === b.dataset.filter;
          r.hidden = !on;
          if (on) shown.push(r);
        });
        if (hasGsap && !reduced) {
          window.gsap.fromTo(
            shown,
            { y: 14, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.5, ease: "expo.out", stagger: 0.035, overwrite: true, clearProps: "transform,opacity" }
          );
          window.ScrollTrigger.refresh(); // a lista mudou de altura: o que vem abaixo mudou de lugar
        }
      });
    });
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
      // "voltar à órbita inicial" faz a viagem pelo hiperespaço
      if (e.currentTarget.hasAttribute("data-warp") && !reduced && window.gsap) {
        window.gsap.timeline()
          .to(space, { warp: 1, duration: 0.6, ease: "power2.in" })
          .to(space, { warp: 0, duration: 1.2, ease: "expo.out" }, "+=1");
      }
      if (lenisInstance) lenisInstance.scrollTo(target, { offset: href === "#top" ? 0 : -20, duration: 1.6 });
      else if (target === 0) window.scrollTo({ top: 0, behavior: "smooth" });
      else target.scrollIntoView({ behavior: "smooth" });
      // teclado (Enter no link): o foco vai junto para a seção, e o Tab seguinte continua dali
      if (e.detail === 0 && target && target.focus) {
        if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
        target.focus({ preventScroll: true });
      }
    };
    $$('a[href^="#"]').forEach((a) => a.addEventListener("click", go));

    const isOpen = () => !!menu && menu.classList.contains("is-open");
    function setMenu(open) {
      if (!menu || !burger) return;
      // não esconde (aria-hidden) um menu com o foco dentro: o link clicado perde o foco antes
      if (!open && menu.contains(document.activeElement)) document.activeElement.blur();
      menu.classList.toggle("is-open", open);
      menu.setAttribute("aria-hidden", String(!open));
      burger.setAttribute("aria-expanded", String(open));
      document.documentElement.classList.toggle("menu-open", open);
      if (lenisInstance) open ? lenisInstance.stop() : lenisInstance.start();
    }
    function closeMenu() {
      if (isOpen()) setMenu(false);
    }
    if (burger && menu) {
      burger.setAttribute("aria-controls", "mobile-menu");
      menu.id = "mobile-menu";
      menu.setAttribute("data-lenis-prevent", ""); // deixa o menu rolar sozinho quando não cabe
      burger.addEventListener("click", () => {
        const open = !isOpen();
        setMenu(open);
        if (open) setTimeout(() => $("a", menu)?.focus({ preventScroll: true }), 50);
      });
      // Esc fecha e devolve o foco ao botão
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && isOpen()) {
          setMenu(false);
          burger.focus();
        }
      });
      // tela que cresce para o layout de desktop (iPad girando) esconde o botão: fecha o menu
      const wide = window.matchMedia("(min-width: 1021px)");
      const onWide = () => wide.matches && closeMenu();
      wide.addEventListener ? wide.addEventListener("change", onWide) : wide.addListener(onWide);
    }

    setupProjects();

    /* ---------- janela de detalhes dos projetos (<dialog>) ---------- */
    $$("[data-open-project]").forEach((btn) => {
      const dlg = document.getElementById("project-" + btn.dataset.openProject);
      if (!dlg || typeof dlg.showModal !== "function") return;
      btn.addEventListener("click", () => {
        dlg.showModal();
        dlg.scrollTop = 0;
        document.documentElement.classList.add("modal-open");
        if (lenisInstance) lenisInstance.stop();
      });
      // clique no fundo escuro (fora da caixa) fecha
      dlg.addEventListener("click", (e) => {
        if (e.target === dlg) dlg.close();
      });
      $$("[data-close-project]", dlg).forEach((b) => b.addEventListener("click", () => dlg.close()));
      // "close" cobre o botão, o Esc e o clique fora
      dlg.addEventListener("close", () => {
        document.documentElement.classList.remove("modal-open");
        if (lenisInstance && !isOpen()) lenisInstance.start();
        btn.focus({ preventScroll: true });
      });
    });

    const movePill = (a) => {
      if (!a) { pill.style.opacity = 0; return; }
      pill.style.left = a.offsetLeft + "px";
      pill.style.width = a.offsetWidth + "px";
      pill.style.opacity = 1;
    };

    const sections = links.map((a) => $(a.getAttribute("href"))).filter(Boolean);
    const contato = $("#contato");
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (nav) {
        nav.classList.toggle("is-hidden", y > last && y > 400);
        nav.classList.toggle("is-scrolled", y > 40);
        // anel em volta do mascote: quanto da página já foi lida
        const max = document.documentElement.scrollHeight - window.innerHeight;
        nav.style.setProperty("--sp", max > 0 ? Math.min(1, y / max).toFixed(4) : 0);
      }
      last = y;
      let current = null;
      sections.forEach((s, i) => {
        if (s.getBoundingClientRect().top < window.innerHeight * 0.4) current = links[i];
      });
      // no contato nenhum item fica marcado (ele não está na lista; é o botão ao lado)
      if (contato && contato.getBoundingClientRect().top < window.innerHeight * 0.4) current = null;
      links.forEach((l) => l.classList.toggle("is-active", l === current));
      movePill(current);
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    // luz que segue o mouse dentro da barra
    if (nav) {
      nav.addEventListener("pointermove", (e) => {
        const r = nav.getBoundingClientRect();
        nav.style.setProperty("--mx", `${e.clientX - r.left}px`);
        nav.style.setProperty("--my", `${e.clientY - r.top}px`);
      });
    }

    // a pílula depende da largura dos links: recalcula quando a tela ou a fonte mudam
    window.addEventListener("resize", () => movePill(links.find((l) => l.classList.contains("is-active"))));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(onScroll);
    i18n.onChange(() => requestAnimationFrame(onScroll));
    onScroll();
  }
})();

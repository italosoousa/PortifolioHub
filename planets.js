/* =========================================================
   Planetas do carrossel de tecnologias
   Cada tecnologia é um planeta pequeno desenhado em SVG: superfície que gira
   (desenhada uma vez e repetida lado a lado), nuvens em outra velocidade,
   sombra de esfera, brilho de atmosfera, anéis e luas.
   O HTML tem <span class="tech" data-planet="docker">; este arquivo põe o
   planeta dentro. Sem ele, o carrossel continua mostrando só os nomes.
   ========================================================= */
(() => {
  "use strict";

  const R = 40; // raio do planeta (viewBox -60..60)
  const P = 80; // largura de uma volta da superfície (= diâmetro)

  /* ---------- gerador de formas orgânicas (sempre igual: usa semente) ---------- */
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const f = (n) => Math.round(n * 100) / 100;

  // contorno fechado e suave (Catmull-Rom → Bézier) em volta de (cx, cy)
  function blob(rand, cx, cy, rx, ry, n = 9, jitter = 0.35) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const k = 1 - jitter / 2 + rand() * jitter;
      pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += `C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(p2[0])},${f(p2[1])}`;
    }
    return d + "Z";
  }

  // faixa com bordas onduladas que emenda certinho a cada volta (P)
  function band(y, h, amp, waves, phase = 0, amp2 = amp) {
    const steps = 32;
    const k = (waves * Math.PI * 2) / P;
    let top = "", bot = "";
    for (let i = 0; i <= steps; i++) {
      const x = -P / 2 + (i / steps) * P;
      top += `${i ? "L" : "M"}${f(x)},${f(y + Math.sin(x * k + phase) * amp)}`;
    }
    for (let i = steps; i >= 0; i--) {
      const x = -P / 2 + (i / steps) * P;
      bot += `L${f(x)},${f(y + h + Math.sin(x * k + phase + 1.7) * amp2)}`;
    }
    return top + bot + "Z";
  }

  // linha ondulada (rachaduras, rios de lava, correntes)
  function squiggle(rand, x0, y0, len, angle, bend = 6, n = 6) {
    let d = `M${f(x0)},${f(y0)}`;
    let x = x0, y = y0, a = angle;
    for (let i = 0; i < n; i++) {
      a += (rand() - 0.5) * 0.9;
      const s = len / n;
      const cx = x + Math.cos(a) * s * 0.5 + (rand() - 0.5) * bend;
      const cy = y + Math.sin(a) * s * 0.5 + (rand() - 0.5) * bend;
      x += Math.cos(a) * s;
      y += Math.sin(a) * s;
      d += `Q${f(cx)},${f(cy)} ${f(x)},${f(y)}`;
    }
    return d;
  }

  // cratera com borda clara do lado da luz (luz vem de cima à esquerda)
  function crater(cx, cy, r, dark, light, op = 1) {
    return `<g opacity="${op}">
      <circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${dark}" opacity=".55"/>
      <circle cx="${f(cx + r * 0.18)}" cy="${f(cy + r * 0.18)}" r="${f(r * 0.78)}" fill="${dark}" opacity=".5"/>
      <path d="M${f(cx - r)},${f(cy)}A${f(r)},${f(r)} 0 0 1 ${f(cx)},${f(cy - r)}" stroke="${light}" stroke-width="${f(Math.max(0.35, r * 0.22))}" fill="none" opacity=".6" stroke-linecap="round"/>
      <path d="M${f(cx)},${f(cy + r)}A${f(r)},${f(r)} 0 0 0 ${f(cx + r)},${f(cy)}" stroke="${light}" stroke-width="${f(Math.max(0.3, r * 0.15))}" fill="none" opacity=".35" stroke-linecap="round"/>
    </g>`;
  }

  // espiral de ciclone
  function cyclone(cx, cy, r, color, op, turns = 2.2) {
    let d = "";
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = t * turns * Math.PI * 2;
      const rr = r * (0.12 + t * 0.88);
      d += `${i ? "L" : "M"}${f(cx + Math.cos(a) * rr)},${f(cy + Math.sin(a) * rr * 0.7)}`;
    }
    return `<path d="${d}" stroke="${color}" stroke-width="${f(r * 0.32)}" fill="none" stroke-linecap="round" opacity="${op}"/>
      <circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * 0.2)}" fill="${color}" opacity="${op}"/>`;
  }

  /* ---------- os planetas ---------- */
  const PLANETS = {
    // Docker = Terra: oceano azul do Docker, continentes, calotas, nuvens e a Lua
    docker: {
      atm: 0.55,
      base: ["#3b93f0", "#1560c4", "#062a66"],
      glow: "#5fb4ff",
      tilt: -18,
      spin: 46,
      cloudSpin: 30,
      surface(r) {
        let s = "";
        const lands = [[-24, -8, 13, 17], [-2, 14, 9, 11], [14, -14, 15, 10], [30, 10, 8, 12], [-36, 22, 6, 5]];
        // fossas escuras no oceano
        for (let i = 0; i < 5; i++) {
          s += `<path d="${blob(r, -40 + i * 18, -20 + r() * 40, 9, 6, 9, 0.5)}" fill="#0a3a8a" opacity=".35"/>`;
        }
        lands.forEach(([x, y, rx, ry]) => {
          s += `<path d="${blob(r, x, y, rx * 1.18, ry * 1.18, 10, 0.4)}" fill="#5aa8ee" opacity=".45"/>`;
        });
        lands.forEach(([x, y, rx, ry]) => {
          s += `<path d="${blob(r, x, y, rx, ry, 16, 0.6)}" fill="#3f8a3c"/>`;
          s += `<path d="${blob(r, x + rx * 0.2, y + ry * 0.15, rx * 0.55, ry * 0.45, 8, 0.5)}" fill="#a88b4e" opacity=".85"/>`;
          s += `<path d="${blob(r, x - rx * 0.25, y - ry * 0.3, rx * 0.35, ry * 0.3, 7, 0.5)}" fill="#2d6b2d" opacity=".9"/>`;
        });
        return s;
      },
      clouds(r) {
        let s = "";
        for (let i = 0; i < 9; i++) {
          const x = -40 + i * 9 + r() * 4;
          const y = -30 + r() * 60;
          s += `<path d="${blob(r, x, y, 7 + r() * 6, 1.6 + r() * 1.8, 8, 0.5)}" fill="#fff" opacity="${f(0.55 + r() * 0.3)}"/>`;
        }
        s += cyclone(18, -22, 6, "#fff", 0.7);
        return s;
      },
      caps: `<ellipse cx="0" cy="-39" rx="24" ry="7" fill="#f4f8ff" opacity=".92"/>
             <ellipse cx="0" cy="39" rx="28" ry="8" fill="#f4f8ff" opacity=".95"/>`,
      moons: [{ x: 50, y: -30, r: 5, c: ["#e6e6e6", "#8a8a8a"] }],
    },

    // Playwright = Vênus: nuvens grossas de ácido, amarelo-creme, sem ver o chão
    playwright: {
      atm: 0.5,
      base: ["#f6dc9c", "#d8a552", "#7a4e1a"],
      glow: "#ffd98a",
      glowStrength: 0.55,
      tilt: 3,
      spin: 70,
      cloudSpin: 40,
      surface(r) {
        let s = "";
        const cols = ["#f8e6b5", "#c98d3c", "#fbe9bf", "#b97a2e", "#f1d28d", "#d9a24f"];
        for (let i = 0; i < 9; i++) {
          s += `<path d="${band(-40 + i * 9, 6 + r() * 4, 1.5 + r() * 2.2, 2 + ((r() * 2) | 0), r() * 6)}" fill="${cols[i % cols.length]}" opacity="${f(0.3 + r() * 0.3)}"/>`;
        }
        // os "Y" de nuvem típicos de Vênus
        for (let i = 0; i < 4; i++) {
          const x = -36 + i * 20, y = -4 + r() * 8;
          s += `<path d="M${x},${y} q 10,-14 22,-18 M${x},${y} q 10,14 22,18" stroke="#fff3d4" stroke-width="3" fill="none" opacity=".16" stroke-linecap="round"/>`;
        }
        return s;
      },
      clouds(r) {
        let s = "";
        for (let i = 0; i < 7; i++) {
          s += `<path d="${blob(r, -40 + i * 12, -28 + r() * 56, 9 + r() * 6, 2 + r() * 2, 9, 0.6)}" fill="#fff8e6" opacity="${f(0.22 + r() * 0.2)}"/>`;
        }
        return s;
      },
    },

    // Redis = Marte: vermelho do Redis, regiões escuras, cânion, crateras, calota
    redis: {
      atm: 0.25,
      base: ["#ef7448", "#c2401c", "#521407"],
      glow: "#ff8a66",
      tilt: -25,
      spin: 52,
      surface(r) {
        let s = "";
        [[-22, 6, 14, 8], [10, -10, 12, 6], [28, 14, 10, 7], [-34, -18, 7, 5]].forEach(([x, y, rx, ry]) => {
          s += `<path d="${blob(r, x, y, rx, ry, 10, 0.55)}" fill="#6a1f0c" opacity=".55"/>`;
        });
        [[0, 20, 12, 5], [-10, -24, 10, 4]].forEach(([x, y, rx, ry]) => {
          s += `<path d="${blob(r, x, y, rx, ry, 9, 0.5)}" fill="#f5a070" opacity=".4"/>`;
        });
        // Valles Marineris
        s += `<path d="${squiggle(r, -30, -2, 46, 0.05, 4, 7)}" stroke="#4a1206" stroke-width="1.6" fill="none" opacity=".75" stroke-linecap="round"/>`;
        s += `<path d="${squiggle(r, -30, -1, 46, 0.05, 4, 7)}" stroke="#ff9d73" stroke-width=".5" fill="none" opacity=".45"/>`;
        for (let i = 0; i < 10; i++) {
          s += crater(-38 + r() * 76, -32 + r() * 64, 1.2 + r() * 3.2, "#5a1808", "#ffb08c", 0.85);
        }
        // vulcão (Olympus Mons)
        s += `<circle cx="24" cy="-20" r="5" fill="#d96a3e" opacity=".7"/><circle cx="24" cy="-20" r="1.6" fill="#7a2a12" opacity=".8"/>`;
        return s;
      },
      caps: `<ellipse cx="0" cy="-39" rx="16" ry="5" fill="#fff4ee" opacity=".9"/>`,
      moons: [
        { x: 52, y: 22, r: 2.4, c: ["#b9a08c", "#5c4a3c"] },
        { x: -52, y: -26, r: 1.7, c: ["#a8927e", "#4d3e33"] },
      ],
    },

    // Python: gigante gasoso nas cores do Python, com uma grande mancha
    python: {
      atm: 0.3,
      base: ["#5a8fc4", "#306998", "#0f2a47"],
      glow: "#7fb6ff",
      tilt: 4,
      spin: 34,
      surface(r) {
        let s = "";
        const bands = [
          [-40, 7, "#ffe873", 0.75], [-31, 5, "#4b8bbe", 0.7], [-24, 8, "#ffd43b", 0.85],
          [-14, 4, "#306998", 0.8], [-8, 9, "#f2c23a", 0.7], [3, 5, "#3f7cb2", 0.8],
          [10, 8, "#ffd43b", 0.8], [20, 5, "#2b5b8a", 0.85], [27, 7, "#ffe48a", 0.6], [35, 6, "#4b8bbe", 0.7],
        ];
        bands.forEach(([y, h, c, o]) => {
          s += `<path d="${band(y, h, 0.8 + r() * 1.4, 3 + ((r() * 3) | 0), r() * 6, 0.8 + r() * 1.4)}" fill="${c}" opacity="${o}"/>`;
        });
        // turbulência fina nas bordas das faixas
        for (let i = 0; i < 14; i++) {
          s += `<path d="${blob(r, -40 + r() * 80, -34 + r() * 68, 3 + r() * 4, 0.8 + r() * 0.8, 7, 0.6)}" fill="${r() > 0.5 ? "#fff6c8" : "#1f4f7d"}" opacity=".45"/>`;
        }
        // grande mancha
        s += `<ellipse cx="12" cy="14" rx="9" ry="5" fill="#e8892a" opacity=".9"/>
              <ellipse cx="12" cy="14" rx="6.2" ry="3.3" fill="#ffd43b" opacity=".85"/>
              <ellipse cx="11" cy="13.6" rx="3" ry="1.5" fill="#fff1b3" opacity=".7"/>`;
        s += `<ellipse cx="-22" cy="-17" rx="3" ry="1.6" fill="#fff" opacity=".7"/><ellipse cx="-30" cy="-16.5" rx="2" ry="1.1" fill="#fff" opacity=".6"/>`;
        return s;
      },
    },

    // PostgreSQL = Netuno: azul do Postgres, mancha escura e nuvens altas
    postgresql: {
      atm: 0.45,
      base: ["#6aa2d6", "#336791", "#0b2140"],
      glow: "#6aaef0",
      tilt: -28,
      spin: 40,
      cloudSpin: 26,
      surface(r) {
        let s = "";
        [[-30, 10, "#4f87bd"], [-12, 6, "#2a5a88"], [6, 9, "#5b95cc"], [22, 7, "#27527c"]].forEach(([y, h, c]) => {
          s += `<path d="${band(y, h, 1, 2, r() * 6)}" fill="${c}" opacity=".45"/>`;
        });
        s += `<ellipse cx="-8" cy="8" rx="9" ry="5" fill="#0a2547" opacity=".85"/>
              <ellipse cx="-9" cy="7.4" rx="5.5" ry="2.6" fill="#08203f" opacity=".9"/>`;
        s += `<ellipse cx="22" cy="-16" rx="4" ry="2.4" fill="#0f2d55" opacity=".7"/>`;
        return s;
      },
      clouds(r) {
        let s = `<path d="${blob(r, -6, 1.5, 7, 1.3, 8, 0.4)}" fill="#e8f4ff" opacity=".85"/>`;
        for (let i = 0; i < 6; i++) {
          s += `<path d="${blob(r, -40 + i * 14 + r() * 4, -28 + r() * 56, 5 + r() * 5, 0.8 + r() * 0.8, 7, 0.5)}" fill="#f2f9ff" opacity="${f(0.5 + r() * 0.35)}"/>`;
        }
        return s;
      },
    },

    // TypeScript = Urano: azul claro e liso, deitado de lado, com anéis em pé
    typescript: {
      atm: 0.4,
      base: ["#9cc9f5", "#3178c6", "#0c2f5c"],
      glow: "#8cc4ff",
      tilt: 82,
      spin: 60,
      surface(r) {
        let s = "";
        for (let i = 0; i < 6; i++) {
          s += `<path d="${band(-34 + i * 12, 5, 0.6, 1, r() * 6)}" fill="${i % 2 ? "#bfe0ff" : "#2a6bb3"}" opacity=".18"/>`;
        }
        s += `<ellipse cx="-14" cy="-6" rx="3.4" ry="1.5" fill="#e6f3ff" opacity=".5"/>`;
        return s;
      },
      caps: `<ellipse cx="0" cy="-37" rx="30" ry="9" fill="#d8ecff" opacity=".35"/>`,
      rings: [{ rx: 55, ry: 10, angle: 78, color: "#d4e9ff", bands: [[1, 0.55, 0.9], [0.94, 0.35, 0.5], [0.86, 0.25, 0.6]] }],
    },

    // React: planeta escuro com faixas ciano e três anéis cruzados, como o átomo do logo
    react: {
      atm: 0.35,
      base: ["#2d3b4b", "#1a232e", "#05080c"],
      glow: "#61dafb",
      tilt: -8,
      spin: 30,
      surface(r) {
        let s = "";
        for (let i = 0; i < 8; i++) {
          s += `<path d="${band(-36 + i * 10, 1.2 + r() * 2.2, 1 + r(), 2 + ((r() * 3) | 0), r() * 6)}" fill="#61dafb" opacity="${f(0.18 + r() * 0.3)}"/>`;
        }
        s += cyclone(-14, 10, 5.5, "#9ee9ff", 0.55, 2);
        return s;
      },
      rings: [0, 60, -60].map((a) => ({ rx: 56, ry: 18, angle: a, color: "#61dafb", line: true })),
      electrons: true,
    },

    // Next.js = Lua: preto e branco, mares escuros e muitas crateras
    nextjs: {
      atm: 0,
      base: ["#e6e6e6", "#9a9a9a", "#2a2a2a"],
      glow: "#ffffff",
      glowStrength: 0.25,
      tilt: 0,
      spin: 80,
      surface(r) {
        let s = "";
        [[-20, -8, 14, 10], [6, 6, 10, 8], [20, -16, 8, 6], [-4, 22, 9, 5]].forEach(([x, y, rx, ry]) => {
          s += `<path d="${blob(r, x, y, rx, ry, 11, 0.5)}" fill="#4a4a4a" opacity=".55"/>`;
        });
        for (let i = 0; i < 18; i++) {
          s += crater(-39 + r() * 78, -34 + r() * 68, 0.8 + r() * 3.4, "#3a3a3a", "#ffffff", 0.9);
        }
        // cratera com raios (Tycho)
        let rays = "";
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + r() * 0.4;
          const L = 10 + r() * 14;
          rays += `M28,20 L${f(28 + Math.cos(a) * L)},${f(20 + Math.sin(a) * L)} `;
        }
        s += `<path d="${rays}" stroke="#fff" stroke-width=".6" opacity=".28"/>` + crater(28, 20, 2.6, "#555", "#fff", 1);
        return s;
      },
    },

    // Supabase: mundo verde de tempestades, com auroras
    supabase: {
      atm: 0.45,
      base: ["#6ff0b4", "#3ecf8e", "#0b4a30"],
      glow: "#3ecf8e",
      glowStrength: 0.5,
      tilt: 12,
      spin: 38,
      cloudSpin: 24,
      surface(r) {
        let s = "";
        const cols = ["#249361", "#8af0c0", "#1a7a4f", "#b6ffdc", "#2fb87a"];
        for (let i = 0; i < 8; i++) {
          s += `<path d="${band(-40 + i * 10, 4 + r() * 4, 1.4 + r() * 1.5, 2 + ((r() * 3) | 0), r() * 6)}" fill="${cols[i % cols.length]}" opacity="${f(0.3 + r() * 0.3)}"/>`;
        }
        s += cyclone(-16, -10, 8, "#d9fff0", 0.55, 2.4);
        s += `<ellipse cx="18" cy="16" rx="6" ry="3" fill="#0f5c3b" opacity=".7"/>`;
        return s;
      },
      clouds(r) {
        let s = "";
        for (let i = 0; i < 6; i++) {
          s += `<path d="${blob(r, -40 + i * 14, -30 + r() * 60, 6 + r() * 6, 1.2 + r(), 8, 0.5)}" fill="#effff7" opacity="${f(0.3 + r() * 0.3)}"/>`;
        }
        return s;
      },
      aurora: "#7dffc6",
    },

    // Astro: mundo de lava roxo e laranja, com um anel de poeira
    astro: {
      atm: 0.4,
      base: ["#5b2a8c", "#2a0f4a", "#0a0318"],
      glow: "#bc52ee",
      glowStrength: 0.5,
      tilt: -14,
      spin: 44,
      surface(r) {
        let s = "";
        [[-24, -12, 12, 9], [8, 10, 14, 8], [26, -18, 8, 6], [-30, 22, 8, 6]].forEach(([x, y, rx, ry]) => {
          s += `<path d="${blob(r, x, y, rx, ry, 10, 0.5)}" fill="#bc52ee" opacity=".35"/>`;
        });
        for (let i = 0; i < 6; i++) {
          const d = squiggle(r, -40 + r() * 80, -34 + r() * 68, 18 + r() * 16, r() * Math.PI * 2, 5, 5);
          s += `<path d="${d}" stroke="#ff5d01" stroke-width="2.6" fill="none" opacity=".25" stroke-linecap="round"/>
                <path d="${d}" stroke="#ff8a3d" stroke-width="1" fill="none" opacity=".95" stroke-linecap="round"/>
                <path d="${d}" stroke="#ffe0a0" stroke-width=".35" fill="none" opacity=".9" stroke-linecap="round"/>`;
        }
        for (let i = 0; i < 5; i++) {
          const x = -36 + r() * 72, y = -30 + r() * 60, rr = 1 + r() * 1.6;
          s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rr * 2.4)}" fill="#ff5d01" opacity=".25"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(rr)}" fill="#ffd27a"/>`;
        }
        return s;
      },
      rings: [{ rx: 56, ry: 11, angle: -14, color: "#ff9a5c", bands: [[1, 0.45, 1.2], [0.9, 0.3, 1.8], [0.8, 0.5, 0.7]], grad: ["#ff5d01", "#bc52ee"] }],
    },

    // FastAPI: planeta oceano verde-água, arquipélagos e um furacão
    fastapi: {
      atm: 0.4,
      base: ["#3cc9b6", "#009688", "#002e29"],
      glow: "#4de0cf",
      tilt: -10,
      spin: 50,
      cloudSpin: 28,
      surface(r) {
        let s = "";
        for (let i = 0; i < 12; i++) {
          const x = -38 + r() * 76, y = -30 + r() * 60, rx = 1.5 + r() * 4;
          s += `<path d="${blob(r, x, y, rx * 1.6, rx * 1.2, 8, 0.4)}" fill="#5fe3d0" opacity=".35"/>`;
          s += `<path d="${blob(r, x, y, rx, rx * 0.7, 8, 0.5)}" fill="#e9dca6"/>`;
          s += `<path d="${blob(r, x + rx * 0.1, y, rx * 0.55, rx * 0.4, 6, 0.5)}" fill="#2f8f5b" opacity=".9"/>`;
        }
        return s;
      },
      clouds(r) {
        let s = cyclone(10, 4, 9, "#ffffff", 0.75, 2.6);
        for (let i = 0; i < 6; i++) {
          s += `<path d="${blob(r, -40 + i * 14, -32 + r() * 64, 5 + r() * 5, 1.2 + r(), 8, 0.5)}" fill="#fff" opacity="${f(0.4 + r() * 0.3)}"/>`;
        }
        return s;
      },
      caps: `<ellipse cx="0" cy="-39" rx="20" ry="6" fill="#eafffb" opacity=".85"/>`,
    },

    // MCP: lua de gelo (tipo Europa), branca, com rachaduras ferrugem
    mcp: {
      atm: 0.12,
      base: ["#f4f7fb", "#b9c4d2", "#3d4756"],
      glow: "#d4e6ff",
      glowStrength: 0.3,
      tilt: 6,
      spin: 64,
      surface(r) {
        let s = "";
        [[-18, 10, 12, 8], [16, -12, 10, 7], [30, 18, 7, 5]].forEach(([x, y, rx, ry]) => {
          s += `<path d="${blob(r, x, y, rx, ry, 10, 0.55)}" fill="#a99a8a" opacity=".35"/>`;
        });
        for (let i = 0; i < 11; i++) {
          const d = squiggle(r, -40 + r() * 80, -36 + r() * 72, 22 + r() * 30, r() * Math.PI * 2, 3, 6);
          s += `<path d="${d}" stroke="#8a4f34" stroke-width="${f(0.5 + r() * 0.9)}" fill="none" opacity=".6" stroke-linecap="round"/>`;
        }
        for (let i = 0; i < 4; i++) s += crater(-36 + r() * 72, -30 + r() * 60, 0.8 + r() * 1.5, "#7d8796", "#fff", 0.8);
        return s;
      },
    },
  };

  /* ---------- montagem ---------- */
  const SVGNS = "http://www.w3.org/2000/svg";
  let defsReady = false;

  // tudo que é compartilhado fica num SVG escondido no fim da página
  function buildDefs() {
    if (defsReady) return;
    defsReady = true;
    let defs = `
      <clipPath id="pl-clip"><circle r="${R}"/></clipPath>
      <clipPath id="pl-front"><rect x="-70" y="0" width="140" height="70"/></clipPath>
      <clipPath id="pl-back"><rect x="-70" y="-70" width="140" height="70"/></clipPath>
      <radialGradient id="pl-shade" gradientUnits="userSpaceOnUse" cx="-16" cy="-18" r="66">
        <stop offset="0" stop-color="#fff" stop-opacity=".16"/>
        <stop offset=".32" stop-color="#000" stop-opacity="0"/>
        <stop offset=".62" stop-color="#000" stop-opacity=".42"/>
        <stop offset=".82" stop-color="#000" stop-opacity=".82"/>
        <stop offset="1" stop-color="#000" stop-opacity=".95"/>
      </radialGradient>
      <radialGradient id="pl-spec" gradientUnits="userSpaceOnUse" cx="-17" cy="-19" r="20">
        <stop offset="0" stop-color="#fff" stop-opacity=".32"/>
        <stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="pl-moon-shade" cx=".35" cy=".3" r=".8">
        <stop offset="0" stop-color="#fff" stop-opacity=".1"/>
        <stop offset=".55" stop-color="#000" stop-opacity="0"/>
        <stop offset="1" stop-color="#000" stop-opacity=".85"/>
      </radialGradient>`;

    Object.entries(PLANETS).forEach(([key, p]) => {
      const [c0, c1, c2] = p.base;
      const g = p.glowStrength ?? 0.4;
      defs += `
        <radialGradient id="pl-base-${key}" gradientUnits="userSpaceOnUse" cx="-12" cy="-14" r="58">
          <stop offset="0" stop-color="${c0}"/><stop offset=".55" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/>
        </radialGradient>
        <radialGradient id="pl-glow-${key}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="58">
          <stop offset=".62" stop-color="${p.glow}" stop-opacity="${g}"/>
          <stop offset=".72" stop-color="${p.glow}" stop-opacity="${f(g * 0.35)}"/>
          <stop offset="1" stop-color="${p.glow}" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="pl-atm-${key}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${R}">
          <stop offset=".74" stop-color="${p.glow}" stop-opacity="0"/>
          <stop offset=".92" stop-color="${p.glow}" stop-opacity="${f((p.atm ?? 0.3) * 0.6)}"/>
          <stop offset="1" stop-color="${p.glow}" stop-opacity="${p.atm ?? 0.3}"/>
        </radialGradient>
        <linearGradient id="pl-rim-${key}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="${p.glow}" stop-opacity=".95"/>
          <stop offset=".55" stop-color="${p.glow}" stop-opacity=".15"/>
          <stop offset="1" stop-color="${p.glow}" stop-opacity="0"/>
        </linearGradient>`;
      const r = rng(key.split("").reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));
      defs += `<g id="pl-surf-${key}">${p.surface(r)}</g>`;
      if (p.clouds) defs += `<g id="pl-cloud-${key}">${p.clouds(r)}</g>`;
      (p.rings || []).forEach((ring, i) => {
        if (ring.grad) {
          defs += `<linearGradient id="pl-ring-${key}-${i}" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="${ring.grad[0]}"/><stop offset="1" stop-color="${ring.grad[1]}"/></linearGradient>`;
        }
      });
    });

    const holder = document.createElementNS(SVGNS, "svg");
    holder.setAttribute("aria-hidden", "true");
    holder.setAttribute("width", "0");
    holder.setAttribute("height", "0");
    holder.style.position = "absolute";
    holder.innerHTML = `<defs>${defs}</defs>`;
    document.body.appendChild(holder);
  }

  function ringSvg(key, ring, i, half) {
    const clip = half === "back" ? "pl-back" : "pl-front";
    const stroke = ring.grad ? `url(#pl-ring-${key}-${i})` : ring.color;
    let body = "";
    if (ring.line) {
      // anel fino com brilho, como as órbitas do átomo do React
      body = `<ellipse rx="${ring.rx}" ry="${ring.ry}" fill="none" stroke="${stroke}" stroke-width="4" opacity=".12"/>
              <ellipse rx="${ring.rx}" ry="${ring.ry}" fill="none" stroke="${stroke}" stroke-width="1.3" opacity=".9"/>`;
    } else {
      // anel largo feito de várias faixas com opacidades diferentes (as divisões do anel)
      ring.bands.forEach(([scale, op, w]) => {
        body += `<ellipse rx="${f(ring.rx * scale)}" ry="${f(ring.ry * scale)}" fill="none" stroke="${stroke}" stroke-width="${w}" opacity="${op}"/>`;
      });
    }
    return `<g transform="rotate(${ring.angle})"><g clip-path="url(#${clip})"${half === "back" ? ' opacity=".55"' : ""}>${body}</g></g>`;
  }

  function planetSvg(key) {
    const p = PLANETS[key];
    if (!p) return "";
    const rings = p.rings || [];
    const spin = (id, dur) =>
      `<g class="pl-spin" style="animation-duration:${dur}s">
        <use href="#${id}" x="${-P}"/><use href="#${id}"/><use href="#${id}" x="${P}"/>
      </g>`;
    const moons = (p.moons || [])
      .map(
        (m) => `<circle cx="${m.x}" cy="${m.y}" r="${m.r}" fill="${m.c[0]}"/>
          <circle cx="${f(m.x + m.r * 0.25)}" cy="${f(m.y - m.r * 0.1)}" r="${f(m.r * 0.3)}" fill="${m.c[1]}" opacity=".5"/>
          <circle cx="${m.x}" cy="${m.y}" r="${m.r}" fill="url(#pl-moon-shade)"/>`
      )
      .join("");
    const electrons = p.electrons
      ? [0, 60, -60]
          // um elétron passeando em cada órbita
          .map(
            (a, i) => `<g transform="rotate(${a})"><circle class="pl-electron" r="2" fill="#d6f7ff">
              <animateMotion dur="${4 + i * 0.7}s" begin="${-i * 1.3}s" repeatCount="indefinite"
                path="M56,0 A56,18 0 1,1 -56,0 A56,18 0 1,1 56,0"/></circle></g>`
          )
          .join("")
      : "";
    const aurora = p.aurora
      ? `<ellipse cx="0" cy="-35" rx="20" ry="5" fill="none" stroke="${p.aurora}" stroke-width="2.4" opacity=".55"/>
         <ellipse cx="0" cy="-37" rx="14" ry="3.4" fill="none" stroke="${p.aurora}" stroke-width="1.2" opacity=".7"/>`
      : "";

    return `<svg class="planet" viewBox="-60 -60 120 120" aria-hidden="true" focusable="false">
      <circle r="58" fill="url(#pl-glow-${key})"/>
      ${rings.map((ring, i) => ringSvg(key, ring, i, "back")).join("")}
      <g clip-path="url(#pl-clip)">
        <circle r="${R}" fill="url(#pl-base-${key})"/>
        <g transform="rotate(${p.tilt || 0})">
          ${spin(`pl-surf-${key}`, p.spin || 40)}
          ${p.caps || ""}
          ${p.clouds ? spin(`pl-cloud-${key}`, p.cloudSpin || 28) : ""}
          ${aurora}
        </g>
        <circle r="${R}" fill="url(#pl-atm-${key})"/>
        <circle r="${R}" fill="url(#pl-shade)"/>
        <circle r="${R}" fill="url(#pl-spec)"/>
      </g>
      <circle r="${R - 0.4}" fill="none" stroke="url(#pl-rim-${key})" stroke-width="1.1"/>
      ${rings.map((ring, i) => ringSvg(key, ring, i, "front")).join("")}
      ${electrons}
      ${moons}
    </svg>`;
  }

  function mount() {
    const items = document.querySelectorAll(".tech[data-planet]");
    if (!items.length) return;
    buildDefs();
    items.forEach((el) => {
      if (el.querySelector(".planet")) return;
      el.insertAdjacentHTML("afterbegin", planetSvg(el.dataset.planet));
    });

    // pausa o giro quando o carrossel sai da tela (economiza bateria)
    const marquee = document.querySelector(".marquee");
    if (marquee && "IntersectionObserver" in window) {
      new IntersectionObserver((entries) => {
        marquee.classList.toggle("is-off", !entries[0].isIntersecting);
      }).observe(marquee);
    }
  }

  /* ---------- correnteza de estrelas ----------
     Um canvas atrás dos planetas com estrelas correndo na mesma direção do carrossel,
     mais densas no meio da faixa, em velocidades diferentes (umas passam os planetas,
     outras ficam para trás). Cada planeta solta um rastro de poeira na cor dele.
     O main.js chama step(vel, trackX) a cada quadro; vel = px por quadro do carrossel. */
  function createStream(marquee, track) {
    const canvas = document.createElement("canvas");
    canvas.className = "marquee__stream";
    canvas.setAttribute("aria-hidden", "true");
    marquee.prepend(canvas);
    const ctx = canvas.getContext("2d");
    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    const COLORS = ["255,255,255", "205,225,255", "225,210,255", "255,236,210", "190,240,255"];
    let w = 0, h = 0, stars = [], dust = [], anchors = [];

    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; // ~ -1..1, concentrado no meio

    function makeStar(x) {
      const z = 0.35 + Math.random() * 1.25; // profundidade: define velocidade, tamanho e brilho
      return {
        x: x ?? Math.random() * w,
        y: h / 2 + gauss() * h * 0.36,
        z,
        s: 0.35 + z * 0.55,
        a: 0.4 + Math.random() * 0.6,
        tw: Math.random() * Math.PI * 2,
        c: COLORS[(Math.random() * COLORS.length) | 0],
      };
    }

    function resize() {
      w = marquee.clientWidth;
      h = marquee.clientHeight;
      canvas.width = w * DPR;
      canvas.height = h * DPR;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      const n = Math.round(Math.min(700, w / 1.9));
      stars = Array.from({ length: n }, () => makeStar());
      // centro de cada planeta em relação ao trilho, e a cor do rastro
      anchors = Array.from(track.querySelectorAll(".tech[data-planet]")).map((el) => {
        // medidas sem transformações (o carrossel é girado e escalado): offset* e o CSS
        const svg = el.querySelector(".planet");
        const p = PLANETS[el.dataset.planet];
        const size = svg ? parseFloat(getComputedStyle(svg).height) || 70 : 70;
        return {
          // o trilho é posicionado (fica na frente do canvas), então offset* é relativo a ele
          // o nome vem antes e o planeta fica à direita (flex row-reverse)
          ox: el.offsetLeft + el.offsetWidth - size / 2,
          oy: track.offsetTop + el.offsetTop + el.offsetHeight / 2,
          r: size / 3, // o planeta ocupa 2/3 da caixa do SVG
          rgb: hexToRgb(p ? p.glow : "#ffffff"),
        };
      });
    }

    function hexToRgb(hex) {
      const v = parseInt(hex.slice(1), 16);
      return `${(v >> 16) & 255},${(v >> 8) & 255},${v & 255}`;
    }

    let t = 0;
    function step(vel, trackX) {
      if (!w) return;
      t += 1;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      const mid = h / 2;
      const dirSign = vel < 0 ? -1 : 1;

      // estrelas da correnteza: rastro curto atrás de cada uma, proporcional à velocidade
      for (const s of stars) {
        const dx = vel * (0.45 + s.z * 0.95);
        s.x += dx;
        if (s.x < -20) Object.assign(s, makeStar(w + 10 + Math.random() * 20));
        else if (s.x > w + 20) Object.assign(s, makeStar(-10 - Math.random() * 20));
        const edge = Math.min(1, Math.abs(s.y - mid) / (h / 2));
        const alpha = s.a * (1 - edge * edge) * (0.65 + 0.35 * Math.sin(t * 0.05 + s.tw));
        if (alpha <= 0.02) continue;
        const len = Math.min(26, Math.abs(dx) * (2.2 + s.z * 2.5)) + s.s;
        // risco em duas partes (cabeça forte, cauda fraca): parece degradê sem custar um por estrela
        ctx.lineWidth = s.s;
        ctx.strokeStyle = `rgba(${s.c},${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - dirSign * len * 0.4, s.y);
        ctx.stroke();
        ctx.strokeStyle = `rgba(${s.c},${(alpha * 0.35).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(s.x - dirSign * len * 0.4, s.y);
        ctx.lineTo(s.x - dirSign * len, s.y);
        ctx.stroke();
        if (s.z > 1.15) {
          // as mais próximas ganham um ponto de luz na cabeça
          ctx.fillStyle = `rgba(${s.c},${(alpha * 0.9).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.s * 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // rastro de cada planeta: poeira na cor dele, que solta do lado de trás e fica para trás
      for (const a of anchors) {
        const px = trackX + a.ox;
        if (px > w + a.r * 4 || px < -a.r * 4) continue;
        if (dust.length < 1400) {
          for (let k = 0; k < 3; k++) {
            const ang = (Math.random() - 0.5) * Math.PI * 0.9;
            dust.push({
              x: px - dirSign * Math.cos(ang) * a.r * 0.8,
              y: a.oy + Math.sin(ang) * a.r * 0.95,
              // quase parada: o planeta vai embora e a poeira desenha a cauda atrás dele
              vx: vel * (0.05 + Math.random() * 0.2),
              vy: (Math.random() - 0.5) * 0.22 + Math.sin(ang) * 0.12,
              life: 0,
              max: 60 + Math.random() * 80,
              s: 0.5 + Math.random() * 1.3,
              rgb: Math.random() < 0.7 ? a.rgb : "255,255,255",
            });
          }
        }
      }

      for (let i = dust.length - 1; i >= 0; i--) {
        const d = dust[i];
        d.life += 1;
        d.x += d.vx;
        d.y += d.vy;
        const k = d.life / d.max;
        if (k >= 1 || d.x < -10 || d.x > w + 10) {
          dust.splice(i, 1);
          continue;
        }
        const alpha = Math.min(1, k * 8) * 0.9 * (1 - k) * (1 - k * 0.3);
        ctx.fillStyle = `rgba(${d.rgb},${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.s * (1 - k * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
    }

    resize();
    window.addEventListener("resize", resize);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);
    return { step, resize };
  }

  mount();
  window.PLANETS = { svg: planetSvg, list: Object.keys(PLANETS), createStream };
})();

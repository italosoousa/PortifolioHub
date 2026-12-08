/* =========================================================
   Mascote (a logo do Italo): bicho peludo preto de rosto branco.
   Mesmo desenho do app de finanças. Respira, pisca, segue o ponteiro
   com os olhos e pula quando tocado.

   Uso no HTML: <span data-mascote="feliz" data-tamanho="64" data-segue data-pula></span>
   Humores: feliz, contente, preocupado, surpreso, dormindo.
   Também cria o guia flutuante que comenta cada seção.
   ========================================================= */
(() => {
  "use strict";

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const i18n = window.I18N || { lang: "pt", onChange: () => {} };
  const NS = "http://www.w3.org/2000/svg";

  const CORPO =
    "M46 74 C28 92 28 104 28 120 L28 158 C28 166 36 170 44 170 L44 184 Q44 190 50 190 L106 190 Q112 190 112 184 L112 176 Q116 168 121 176 L121 184 Q121 190 127 190 L180 190 Q186 190 186 184 L186 170 L188 170 C196 170 202 166 202 158 L202 120 C202 100 194 84 180 72 C168 52 62 52 46 74 Z";
  const CABELO =
    "M46 74 Q46 66 38 62 Q50 60 56 62 Q52 52 46 46 Q60 46 68 52 Q68 40 64 32 Q78 34 86 44 Q90 34 96 28 Q104 32 110 40 Q116 30 126 28 Q132 34 134 42 Q142 34 156 34 Q160 42 160 50 Q168 46 182 48 Q176 54 174 62 Q182 62 192 64 Q186 68 180 72 L180 84 L46 84 Z";
  const CARA =
    "M115 68 C106 54 90 50 78 54 C64 58 60 72 62 86 C65 108 88 122 115 122 C142 122 165 108 168 86 C170 72 166 58 152 54 C140 50 124 54 115 68 Z";

  function olhos(humor) {
    const abertos = humor === "feliz" || humor === "preocupado" || humor === "surpreso";
    if (abertos) {
      const g = humor === "surpreso";
      const rx = g ? 9.5 : 8;
      const ry = g ? 12 : 11;
      const sobrancelhas =
        humor === "preocupado"
          ? '<path class="mascote__traco" d="M88 64 L104 68"/><path class="mascote__traco" d="M142 64 L126 68"/>'
          : "";
      return `${sobrancelhas}<ellipse class="mascote__olho" cx="97" cy="80" rx="${rx}" ry="${ry}"/><ellipse class="mascote__olho" cx="133" cy="80" rx="${rx}" ry="${ry}"/>`;
    }
    if (humor === "contente")
      return '<path class="mascote__traco" d="M89 83 Q97 72 105 83"/><path class="mascote__traco" d="M125 83 Q133 72 141 83"/>';
    return '<path class="mascote__traco" d="M89 80 Q97 87 105 80"/><path class="mascote__traco" d="M125 80 Q133 87 141 80"/>';
  }

  function boca(humor) {
    switch (humor) {
      case "contente":
        return '<path class="mascote__cheio" d="M96 100 Q115 120 134 100 Q115 106 96 100 Z"/>';
      case "preocupado":
        return '<path class="mascote__traco" d="M100 108 Q107 102 115 107 Q123 112 130 106"/>';
      case "surpreso":
        return '<ellipse class="mascote__cheio" cx="115" cy="106" rx="5.5" ry="7"/>';
      case "dormindo":
        return '<ellipse class="mascote__cheio" cx="115" cy="106" rx="4" ry="3.5"/>';
      default:
        return '<path class="mascote__traco" d="M97 101 Q115 113 133 101"/>';
    }
  }

  function desenho(humor) {
    const bochechas =
      humor === "contente"
        ? '<ellipse class="mascote__bochecha" cx="80" cy="98" rx="7" ry="4"/><ellipse class="mascote__bochecha" cx="150" cy="98" rx="7" ry="4"/>'
        : "";
    const zzz = humor === "dormindo" ? '<g class="mascote__zzz"><text x="176" y="52">z</text><text x="188" y="36">z</text></g>' : "";
    return `<g class="mascote__tudo"><g class="mascote__corpo">
      <path class="mascote__pelo" d="${CORPO}"/>
      <path class="mascote__pelo mascote__cabelo" d="${CABELO}"/>
      <path class="mascote__braco" d="M66 128 C68 148 64 162 44 170"/>
      <path class="mascote__braco" d="M164 128 C162 148 166 162 186 170"/>
      <g class="mascote__rosto"><path class="mascote__cara" d="${CARA}"/>
        <g class="mascote__olhos">${olhos(humor)}</g>${boca(humor)}${bochechas}</g>
      <g transform="translate(186 112)"><g class="mascote__aceno">
        <path class="mascote__pelo" d="M-12 0 L-12 42 Q-12 52 0 52 Q12 52 12 42 L12 0 Q12 -12 0 -12 Q-12 -12 -12 0 Z"/>
        <path class="mascote__dedos" d="M-5 44 L-5 50 M3 45 L3 51"/>
      </g></g>
    </g>${zzz}</g>`;
  }

  /* ---------- instâncias ---------- */
  const seguidores = new Set();

  function criar(alvo, opcoes = {}) {
    const tamanho = Number(opcoes.tamanho || alvo.dataset.tamanho || 64);
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "22 18 188 178");
    svg.setAttribute("width", tamanho);
    svg.setAttribute("height", Math.round((tamanho * 178) / 188));
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.classList.add("mascote");
    alvo.appendChild(svg);

    const m = {
      svg,
      humor: "",
      mudar(humor) {
        if (humor === m.humor) return;
        m.humor = humor;
        svg.setAttribute("class", `mascote mascote--${humor}${pula ? " is-tocavel" : ""}`);
        svg.innerHTML = desenho(humor);
      },
      acenar() {
        if (reduced) return;
        svg.classList.remove("is-acenando");
        void svg.getBoundingClientRect();
        svg.classList.add("is-acenando");
      },
      pular() {
        if (reduced) return;
        svg.classList.remove("is-pulando");
        void svg.getBoundingClientRect();
        svg.classList.add("is-pulando");
      },
    };
    const pula = opcoes.pula ?? alvo.hasAttribute("data-pula");
    m.mudar(opcoes.humor || alvo.dataset.mascote || "feliz");
    svg.addEventListener("animationend", (e) => {
      if (e.animationName === "mascote-pulo") svg.classList.remove("is-pulando");
      if (e.animationName === "mascote-aceno") svg.classList.remove("is-acenando");
    });
    if (pula) {
      svg.addEventListener("pointerenter", m.pular);
      svg.addEventListener("pointerdown", m.pular);
    }
    if (opcoes.segue ?? alvo.hasAttribute("data-segue")) seguidores.add(m);

    // pisca de vez em quando
    if (!reduced) {
      const piscar = () => {
        setTimeout(() => {
          svg.classList.add("is-piscando");
          setTimeout(() => svg.classList.remove("is-piscando"), 150);
          piscar();
        }, 2200 + Math.random() * 4200);
      };
      piscar();
    }
    return m;
  }

  function olhar(m, dx, dy) {
    m.svg.querySelector(".mascote__olhos")?.setAttribute("transform", `translate(${dx.toFixed(2)} ${dy.toFixed(2)})`);
    m.svg.querySelector(".mascote__rosto")?.setAttribute("transform", `translate(${(dx * 0.35).toFixed(2)} ${(dy * 0.3).toFixed(2)})`);
  }

  // um só ouvinte para todos que seguem o ponteiro; parados, olham em volta
  if (!reduced) {
    let quadro = 0;
    let ocioso;
    const passear = () => {
      clearTimeout(ocioso);
      ocioso = setTimeout(() => {
        seguidores.forEach((m) => olhar(m, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 5));
        passear();
      }, 2600 + Math.random() * 2600);
    };
    addEventListener(
      "pointermove",
      (e) => {
        cancelAnimationFrame(quadro);
        quadro = requestAnimationFrame(() => {
          seguidores.forEach((m) => {
            const r = m.svg.getBoundingClientRect();
            if (!r.width) return;
            const vx = e.clientX - (r.left + r.width / 2);
            const vy = e.clientY - (r.top + r.height * 0.4);
            const d = Math.hypot(vx, vy) || 1;
            const forca = Math.min(1, d / 260);
            olhar(m, (vx / d) * 5 * forca, (vy / d) * 3.5 * forca);
          });
        });
        passear();
      },
      { passive: true },
    );
    passear();
  }

  const naTela = new IntersectionObserver(
    (entradas) => entradas.forEach((e) => e.isIntersecting && e.target._mascote?.acenar()),
    { threshold: 0.6 },
  );
  document.querySelectorAll("[data-mascote]").forEach((el) => {
    const m = criar(el);
    if (el.hasAttribute("data-acena")) {
      el._mascote = m;
      naTela.observe(el);
      el.addEventListener("click", () => m.acenar());
    }
  });

  /* ---------- guia flutuante: comenta a seção que está na tela ---------- */
  const FALAS = {
    pt: {
      top: ["feliz", "Oi! Eu sou o mascote do Italo."],
      sobre: ["contente", "Esse aí é o Italo. Eu sou a logo dele."],
      experiencia: ["surpreso", "Muita estrada até aqui!"],
      projetos: ["feliz", "Clica num projeto: tem print de verdade."],
      habilidades: ["contente", "A caixa de ferramentas dele."],
      formacao: ["feliz", "Sempre estudando."],
      certificados: ["feliz", "Sempre estudando."],
      topo: "Clique para voltar ao topo",
    },
    en: {
      top: ["feliz", "Hi! I'm Italo's mascot."],
      sobre: ["contente", "That's Italo. I'm his logo."],
      experiencia: ["surpreso", "Quite a journey so far!"],
      projetos: ["feliz", "Click a project: real screenshots inside."],
      habilidades: ["contente", "His toolbox."],
      formacao: ["feliz", "Always learning."],
      certificados: ["feliz", "Always learning."],
      topo: "Click to go back to the top",
    },
  };

  const guia = document.createElement("button");
  guia.type = "button";
  guia.className = "guia";
  guia.innerHTML = '<span class="guia__balao" aria-live="polite"></span><span class="guia__bicho"></span>';
  document.body.appendChild(guia);
  const balao = guia.querySelector(".guia__balao");
  const bicho = criar(guia.querySelector(".guia__bicho"), { tamanho: 68, segue: true, humor: "feliz" });

  let secaoAtual = "top";
  let calarBalao;
  function falar(secao, forcar) {
    const falas = FALAS[i18n.lang === "en" ? "en" : "pt"];
    guia.setAttribute("aria-label", falas.topo);
    const fala = falas[secao];
    if (!fala || (secao === secaoAtual && !forcar)) return;
    secaoAtual = secao;
    bicho.mudar(fala[0]);
    balao.textContent = fala[1];
    guia.classList.add("is-falando");
    if (secao === "top") bicho.acenar();
    else bicho.pular();
    clearTimeout(calarBalao);
    calarBalao = setTimeout(() => guia.classList.remove("is-falando"), 4200);
  }

  // aparece depois do preloader; some no contato (lá tem um mascote grande)
  const aparecer = () => {
    guia.classList.add("is-visivel");
    setTimeout(() => falar("top", true), 500);
  };
  if (document.body.classList.contains("is-loading")) {
    new MutationObserver((_, obs) => {
      if (!document.body.classList.contains("is-loading")) {
        obs.disconnect();
        setTimeout(aparecer, 900);
      }
    }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  } else aparecer();

  const secoes = ["sobre", "experiencia", "projetos", "habilidades", "formacao", "certificados", "contato"]
    .map((id) => document.getElementById(id))
    .filter(Boolean);
  const visiveis = new Map();
  const io = new IntersectionObserver(
    (entradas) => {
      entradas.forEach((e) => visiveis.set(e.target.id, e.isIntersecting));
      const ativa = secoes.find((s) => visiveis.get(s.id));
      guia.classList.toggle("is-escondido", !!visiveis.get("contato"));
      if (ativa && ativa.id !== "contato") falar(ativa.id);
      else if (!ativa && scrollY < innerHeight * 0.5) falar("top");
    },
    { rootMargin: "-45% 0px -45% 0px" },
  );
  secoes.forEach((s) => io.observe(s));

  // clique: volta ao topo pelo mesmo "warp" do rodapé
  guia.addEventListener("click", () => {
    const warp = document.querySelector("a[data-warp]");
    if (warp) warp.click();
    else scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  });

  let acenouAgora = 0;
  guia.addEventListener("pointerenter", () => {
    if (Date.now() - acenouAgora < 2500) return;
    acenouAgora = Date.now();
    bicho.acenar();
  });

  i18n.onChange(() => falar(secaoAtual, true));

  window.Mascote = { criar };
})();

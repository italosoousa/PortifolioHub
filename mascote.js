/* =========================================================
   Mascote (a logo do Italo): bicho peludo preto de rosto branco.
   Desenho vetorial iluminado como um boneco 3D: luz principal de cima à
   esquerda, contraluz verde-água à direita, luz rebatida por baixo, brilho
   especular, sombra dos braços e do rosto no corpo, rosto com espessura e
   sombra no chão. Ao olhar para os lados as camadas andam em velocidades
   diferentes (o brilho fica parado, o rosto vira, o olho de fora afina),
   o que dá a sensação de volume girando.
   Animação com física: molas para o olhar, a respiração e o "squash &
   stretch" do pulo; topete e braços com movimento secundário; o corpo
   reage à velocidade do scroll. Um só requestAnimationFrame para todos.

   Uso no HTML: <span data-mascote="feliz" data-tamanho="64" data-segue data-pula></span>
   data-saltita: fica pulando sem parar (preloader).
   data-acena: acena com o braço direito ao aparecer na tela e ao clique.
   Humores: feliz, contente, preocupado, surpreso, dormindo.
   Também cria o guia flutuante que comenta cada seção.
   ========================================================= */
(() => {
  "use strict";

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const i18n = window.I18N || { lang: "pt", onChange: () => {} };
  const NS = "http://www.w3.org/2000/svg";

  /* ---------- formas (viewBox 22 18 188 178, centro x = 115) ---------- */
  const CORPO =
    "M115 44 C162 44 197 60 203 94 C207 117 197 135 181 150 C171 160 166 172 160 182 C152 188 135 189 115 189 C95 189 78 188 70 182 C64 172 59 160 49 150 C33 135 23 117 27 94 C33 60 68 44 115 44 Z";
  const TOPETE =
    "M76 66 C68 54 58 49 47 49 C57 40 72 39 83 45 C80 32 87 22 98 15 C100 28 106 35 113 39 C116 26 127 17 142 15 C136 26 136 35 140 43 C148 35 161 32 174 36 C165 42 161 49 161 58 C170 58 179 62 186 69 C173 69 163 71 154 76 Z";
  const BRACO_ESQ = "M47 94 C28 96 13 112 13 132 C13 146 19 156 21 166 C21 179 32 186 43 182 C54 178 55 165 51 154 C48 144 54 133 58 119 C61 108 57 98 47 94 Z";
  const BRACO_DIR = "M183 94 C202 96 217 112 217 132 C217 146 211 156 209 166 C209 179 198 186 187 182 C176 178 175 165 179 154 C182 144 176 133 172 119 C169 108 173 98 183 94 Z";
  const CARA =
    "M115 72 C107 58 90 54 78 60 C64 67 62 84 66 98 C72 118 92 130 115 130 C138 130 158 118 164 98 C168 84 166 67 152 60 C140 54 123 58 115 72 Z";

  const OLHO = { esq: [98, 89], dir: [132, 89] };
  const BOCAS = {
    feliz: { d: "M100 106 Q116 111 131 103 Q128 119 114 119 Q103 118 100 106 Z" },
    contente: { d: "M96 104 Q115 110 134 104 Q132 124 115 124 Q98 124 96 104 Z" },
  };

  // gradientes e recortes, uma vez por página: todos os SVG usam url(#...)
  function definicoes() {
    if (document.getElementById("mascote-defs")) return;
    const defs = document.createElementNS(NS, "svg");
    defs.id = "mascote-defs";
    defs.setAttribute("aria-hidden", "true");
    defs.setAttribute("width", "0");
    defs.setAttribute("height", "0");
    defs.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    const clips = Object.entries(BOCAS)
      .map(([k, b]) => `<clipPath id="m-boca-${k}"><path d="${b.d}"/></clipPath>`)
      .join("");
    defs.innerHTML = `<defs>
      <radialGradient id="m-pelo" cx=".38" cy=".24" r=".86" fx=".3" fy=".13">
        <stop offset="0" stop-color="#5b5b70"/><stop offset=".2" stop-color="#33333f"/><stop offset=".52" stop-color="#15151b"/><stop offset="1" stop-color="#030304"/>
      </radialGradient>
      <radialGradient id="m-topete" cx=".3" cy=".3" r=".95">
        <stop offset="0" stop-color="#4a4a5c"/><stop offset=".45" stop-color="#1c1c24"/><stop offset="1" stop-color="#060608"/>
      </radialGradient>
      <radialGradient id="m-membro" cx=".36" cy=".2" r=".95" fx=".3" fy=".12">
        <stop offset="0" stop-color="#474757"/><stop offset=".4" stop-color="#1b1b23"/><stop offset="1" stop-color="#040405"/>
      </radialGradient>
      <linearGradient id="m-borda" x1="0" y1="0" x2=".35" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity=".4"/><stop offset=".45" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="m-contraluz" cx=".24" cy=".42" r=".8">
        <stop offset=".78" stop-color="#5eead4" stop-opacity="0"/><stop offset=".92" stop-color="#5eead4" stop-opacity=".3"/><stop offset="1" stop-color="#a7f3e6" stop-opacity=".75"/>
      </radialGradient>
      <radialGradient id="m-rebote" cx=".5" cy=".1" r=".95">
        <stop offset=".82" stop-color="#818cf8" stop-opacity="0"/><stop offset="1" stop-color="#818cf8" stop-opacity=".42"/>
      </radialGradient>
      <radialGradient id="m-brilho" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="m-brilho-vivo" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#fff" stop-opacity=".8"/><stop offset=".55" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="m-oclusao" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#000" stop-opacity=".7"/><stop offset=".6" stop-color="#000" stop-opacity=".35"/><stop offset="1" stop-color="#000" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="m-cara" cx=".36" cy=".26" r=".9">
        <stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#f7f4ee"/><stop offset=".85" stop-color="#ddd6c8"/><stop offset="1" stop-color="#c4bcab"/>
      </radialGradient>
      <linearGradient id="m-cara-borda" x1="0" y1="0" x2="0" y2="1">
        <stop offset=".4" stop-color="#b3ab9b"/><stop offset="1" stop-color="#7d766a"/>
      </linearGradient>
      <linearGradient id="m-cara-sombra" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#1b1b2e" stop-opacity=".42"/><stop offset=".55" stop-color="#1b1b2e" stop-opacity=".1"/><stop offset="1" stop-color="#1b1b2e" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="m-bochecha" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#ff8fa3" stop-opacity=".5"/><stop offset="1" stop-color="#ff8fa3" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="m-olho" cx=".4" cy=".3" r=".8">
        <stop offset="0" stop-color="#3d3d52"/><stop offset=".5" stop-color="#12121a"/><stop offset="1" stop-color="#000"/>
      </radialGradient>
      <radialGradient id="m-poca" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#5eead4" stop-opacity=".3"/><stop offset=".5" stop-color="#5eead4" stop-opacity=".1"/><stop offset="1" stop-color="#5eead4" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="m-sombra" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#000" stop-opacity=".85"/><stop offset=".6" stop-color="#000" stop-opacity=".5"/><stop offset="1" stop-color="#000" stop-opacity="0"/>
      </radialGradient>
      <clipPath id="m-clip-corpo"><path d="${CORPO}"/></clipPath>
      <clipPath id="m-clip-cara"><path d="${CARA}"/></clipPath>
      <radialGradient id="m-contraluz-braco" cx=".1" cy=".4" r=".95">
        <stop offset=".7" stop-color="#5eead4" stop-opacity="0"/><stop offset=".9" stop-color="#5eead4" stop-opacity=".32"/><stop offset="1" stop-color="#a7f3e6" stop-opacity=".7"/>
      </radialGradient>
      ${clips}
    </defs>`;
    document.body.prepend(defs);
  }

  // olho como uma esfera polida: sombra da órbita, reflexo da luz principal (em cima, à esquerda),
  // reflexo menor do outro lado e a luz verde-água rebatida na parte de baixo
  function olhoAberto(lado, rx, ry) {
    const [cx, cy] = OLHO[lado];
    const n = (v) => v.toFixed(2);
    return `<g class="mascote__olho" data-cx="${cx}" data-cy="${cy}" data-lado="${lado === "esq" ? -1 : 1}">
      <ellipse class="mascote__orbita" cx="${cx}" cy="${cy + 1.8}" rx="${rx + 1.3}" ry="${ry + 1.3}"/>
      <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#m-olho)"/>
      <path class="mascote__iris" d="M${n(cx - rx * 0.6)} ${n(cy + ry * 0.42)} Q${cx} ${n(cy + ry * 1.02)} ${n(cx + rx * 0.6)} ${n(cy + ry * 0.42)}"/>
      <ellipse class="mascote__reflexo" cx="${n(cx - rx * 0.3)}" cy="${n(cy - ry * 0.38)}" rx="${n(rx * 0.36)}" ry="${n(ry * 0.3)}" transform="rotate(-20 ${n(cx - rx * 0.3)} ${n(cy - ry * 0.38)})"/>
      <circle class="mascote__reflexo mascote__reflexo--2" cx="${n(cx + rx * 0.36)}" cy="${n(cy + ry * 0.3)}" r="${n(rx * 0.14)}"/>
    </g>`;
  }

  function olhos(humor) {
    if (humor === "feliz") return olhoAberto("esq", 8, 9.5) + olhoAberto("dir", 8, 9.5);
    if (humor === "surpreso") return olhoAberto("esq", 9, 11.5) + olhoAberto("dir", 9, 11.5);
    if (humor === "preocupado") return olhoAberto("esq", 8, 10) + olhoAberto("dir", 8, 10);
    if (humor === "contente")
      return '<path class="mascote__traco" d="M90 92 Q98 81 106 92"/><path class="mascote__traco" d="M124 92 Q132 81 140 92"/>';
    return '<path class="mascote__traco" d="M90 89 Q98 95 106 89"/><path class="mascote__traco" d="M124 89 Q132 95 140 89"/>';
  }

  function sobrancelhas(humor) {
    const g = "mascote__traco mascote__traco--sobrancelha";
    if (humor === "preocupado")
      return `<path class="${g}" d="M87 76 Q97 72 107 78"/><path class="${g}" d="M143 76 Q133 72 123 78"/>`;
    if (humor === "surpreso")
      return `<path class="${g}" d="M87 70 Q97 63 107 68"/><path class="${g}" d="M143 70 Q133 63 123 68"/>`;
    if (humor === "feliz")
      return `<path class="${g}" d="M86 75 Q96 70 107 76"/><path class="${g}" d="M144 73 Q134 69 123 75"/>`;
    if (humor === "contente")
      return `<path class="${g}" d="M87 74 Q97 70 107 74"/><path class="${g}" d="M143 74 Q133 70 123 74"/>`;
    return "";
  }

  function boca(humor) {
    const b = BOCAS[humor];
    if (b) {
      const lingua = humor === "feliz" ? 'cx="114" cy="120.5" rx="10" ry="5.5"' : 'cx="115" cy="126" rx="11" ry="6.5"';
      return `<path class="mascote__boca" d="${b.d}"/><ellipse class="mascote__lingua" clip-path="url(#m-boca-${humor})" ${lingua}/><rect class="mascote__dentes" clip-path="url(#m-boca-${humor})" x="94" y="98" width="44" height="15"/>`;
    }
    switch (humor) {
      case "preocupado":
        return '<path class="mascote__traco" d="M102 115 Q108 109 115 114 Q122 119 128 113"/>';
      case "surpreso":
        return '<ellipse class="mascote__boca" cx="115" cy="114" rx="6" ry="8"/>';
      default:
        return '<ellipse class="mascote__boca" cx="115" cy="113" rx="4" ry="3.2"/>';
    }
  }

  const MUSCULO = "M78 136 Q96 148 113 139 M117 139 Q134 148 152 136 M115 150 L115 172";

  function desenho(humor) {
    const zzz = humor === "dormindo" ? '<g class="mascote__zzz"><text x="176" y="58">z</text><text x="190" y="40">z</text></g>' : "";
    return `<g class="mascote__chao">
        <ellipse class="mascote__poca" cx="115" cy="194" rx="96" ry="10"/>
        <ellipse class="mascote__sombra" data-p="sombra" cx="115" cy="194.5" rx="64" ry="6.5"/>
      </g>
      <g class="mascote__tudo">
      <g data-p="pe-esq"><ellipse class="mascote__pe" cx="95" cy="187" rx="21" ry="11"/><ellipse class="mascote__pe-luz" cx="88" cy="181.5" rx="10" ry="3"/></g>
      <g data-p="pe-dir"><ellipse class="mascote__pe" cx="135" cy="187" rx="21" ry="11"/><ellipse class="mascote__pe-luz" cx="128" cy="181.5" rx="10" ry="3"/></g>
      <g class="mascote__corpo" data-p="corpo">
        <g data-p="topete">
          <path class="mascote__pelo mascote__pelo--topete" d="${TOPETE}"/>
          <path class="mascote__fio" d="M52 47 C60 42 71 41 80 46 M86 45 C84 35 89 26 97 19 M117 38 C120 28 128 21 138 18 M144 43 C151 37 160 35 169 36"/>
        </g>
        <path class="mascote__pelo mascote__pelo--corpo" d="${CORPO}"/>
        <g clip-path="url(#m-clip-corpo)">
          <path class="mascote__rebote" d="${CORPO}"/>
          <path class="mascote__contraluz" d="${CORPO}"/>
          <ellipse class="mascote__oclusao" cx="117" cy="126" rx="64" ry="27"/>
          <g data-p="luz">
            <ellipse class="mascote__brilho" cx="54" cy="80" rx="19" ry="34" transform="rotate(24 54 80)"/>
            <ellipse class="mascote__brilho mascote__brilho--vivo" cx="47" cy="76" rx="4.6" ry="12" transform="rotate(24 47 76)"/>
            <ellipse class="mascote__brilho" cx="150" cy="52" rx="30" ry="7" transform="rotate(12 150 52)"/>
          </g>
          <path class="mascote__sombra-braco" data-p="sombra-esq" d="${BRACO_ESQ}"/>
          <path class="mascote__sombra-braco" data-p="sombra-dir" d="${BRACO_DIR}"/>
        </g>
        <path class="mascote__musculo mascote__musculo--sombra" d="${MUSCULO}"/>
        <path class="mascote__musculo" d="${MUSCULO}" transform="translate(0 1.8)"/>
        <g data-p="braco-esq">
          <path class="mascote__membro" d="${BRACO_ESQ}"/>
          <path class="mascote__rebote" d="${BRACO_ESQ}"/>
          <path class="mascote__fio mascote__fio--braco" d="M40 100 C27 104 18.5 117 18.5 131 C18.5 142 22 151 24.5 160"/>
          <path class="mascote__musculo" d="M22 144 Q33 137 46 143"/>
        </g>
        <g data-p="braco-dir">
          <path class="mascote__membro" d="${BRACO_DIR}"/>
          <path class="mascote__rebote" d="${BRACO_DIR}"/>
          <path class="mascote__contraluz mascote__contraluz--braco" d="${BRACO_DIR}"/>
          <path class="mascote__musculo" d="M208 144 Q197 137 184 143"/>
        </g>
        <g data-p="rosto">
          <path class="mascote__cara-borda" d="${CARA}" transform="translate(0 3)"/>
          <path class="mascote__cara" d="${CARA}"/>
          <g clip-path="url(#m-clip-cara)">
            <rect class="mascote__cara-sombra" x="60" y="52" width="110" height="46"/>
            <ellipse class="mascote__bochecha" cx="80" cy="106" rx="13" ry="8"/>
            <ellipse class="mascote__bochecha" cx="150" cy="106" rx="13" ry="8"/>
          </g>
          <g data-p="olhos">${sobrancelhas(humor)}${olhos(humor)}</g>
          ${boca(humor)}
        </g>
      </g>${zzz}</g>`;
  }

  /* ---------- física ---------- */
  const mola = (s, alvo, k, c, dt) => {
    s.v += (k * (alvo - s.x) - c * s.v) * dt;
    s.x += s.v * dt;
  };
  const GRAVIDADE = 1500;
  let vento = 0; // velocidade do scroll, de -1 (subindo) a 1 (descendo)
  const ACENO_DURA = 1.9;
  const BASE_Y = 190;

  const instancias = new Set();
  const naTela = new WeakMap();
  const ioTela =
    "IntersectionObserver" in window
      ? new IntersectionObserver((es) => es.forEach((e) => naTela.set(e.target, e.isIntersecting)), { rootMargin: "60px" })
      : null;

  function criar(alvo, opcoes = {}) {
    definicoes();
    const tamanho = Number(opcoes.tamanho || alvo.dataset.tamanho || 64);
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "8 14 214 182");
    svg.setAttribute("width", tamanho);
    svg.setAttribute("height", Math.round((tamanho * 182) / 214));
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.classList.add("mascote");
    alvo.appendChild(svg);

    const pula = opcoes.pula ?? alvo.hasAttribute("data-pula");
    const m = {
      svg,
      humor: "",
      partes: {},
      segue: opcoes.segue ?? alvo.hasAttribute("data-segue"),
      saltita: opcoes.saltita ?? alvo.hasAttribute("data-saltita"),
      fase: Math.random() * 10,
      olhar: { x: { x: 0, v: 0 }, y: { x: 0, v: 0 }, ax: 0, ay: 0 },
      pulo: { y: 0, v: 0, antes: 0, forca: 0 },
      squash: { x: 0, v: 0 },
      topete: { x: 0, v: 0 },
      aceno: { t: -1 },
      vento: { x: 0, v: 0 },
      ocio: 5 + Math.random() * 6,
      piscar: { t: -1, proximo: 1.5 + Math.random() * 3, duplo: false },
      mudar(humor) {
        if (humor === m.humor) return;
        if (m.humor && !reduced) m.squash.v += 2.2; // troca de humor: um "pop"
        m.humor = humor;
        svg.setAttribute("class", `mascote mascote--${humor}${pula ? " is-tocavel" : ""}`);
        svg.innerHTML = desenho(humor);
        m.partes = {};
        svg.querySelectorAll("[data-p]").forEach((el) => (m.partes[el.dataset.p] = el));
        m.partes.tudo = svg.querySelector(".mascote__tudo");
        m.olhosAbertos = [...svg.querySelectorAll(".mascote__olho")];
        if (reduced) desenharQuadro(m, 0, 0);
      },
      acenar() {
        if (reduced) return;
        if (m.aceno.t < 0 || m.aceno.t > 1.4) m.aceno.t = 0;
      },
      pular(forca = 1) {
        if (reduced) return;
        const p = m.pulo;
        if (p.y > 2 || p.antes > 0) return; // já está no ar
        p.antes = 0.1;
        p.forca = forca;
      },
    };
    m.mudar(opcoes.humor || alvo.dataset.mascote || "feliz");
    if (pula) {
      svg.addEventListener("pointerenter", () => m.pular());
      svg.addEventListener("pointerdown", () => m.pular(1.15));
    }
    if (ioTela) ioTela.observe(svg);
    instancias.add(m);
    return m;
  }

  function transforma(el, valor) {
    if (el) el.setAttribute("transform", valor);
  }

  function desenharQuadro(m, t, dt) {
    const P = m.partes;
    const lx = m.olhar.x.x;
    const ly = m.olhar.y.x;
    const respira = Math.sin(t * 1.75 + m.fase) * (m.humor === "dormindo" ? 1.4 : 1);
    const p = m.pulo;
    const w = Math.max(-1, Math.min(1, m.vento.x)); // scroll: + descendo, - subindo
    const q = m.squash.x + w * 0.035;

    // corpo inteiro: pulo + squash & stretch, com o pé como pivô
    const sy = 1 + q;
    const sx = 1 - q * 0.55;
    transforma(P.tudo, `translate(0 ${(-p.y).toFixed(2)}) translate(115 ${BASE_Y}) scale(${sx.toFixed(4)} ${sy.toFixed(4)}) translate(-115 -${BASE_Y})`);

    // sombra no chão: encolhe e clareia quando ele sobe
    const alto = Math.min(1, p.y / 70);
    transforma(P.sombra, `translate(115 194.5) scale(${(1 - alto * 0.45 - q * 0.5).toFixed(3)} ${(1 - alto * 0.3).toFixed(3)}) translate(-115 -194.5)`);
    if (P.sombra) P.sombra.setAttribute("opacity", (1 - alto * 0.6).toFixed(3));

    // respiração e inclinação na direção do olhar
    const rsy = 1 + respira * 0.018;
    const rsx = 1 - respira * 0.009;
    transforma(P.corpo, `translate(115 186) rotate(${(lx * 2.4).toFixed(3)}) scale(${rsx.toFixed(4)} ${rsy.toFixed(4)}) translate(-115 -186)`);

    // volume: o brilho fica preso à luz, então anda ao contrário do rosto
    transforma(P.luz, `translate(${(-lx * 7).toFixed(2)} ${(-ly * 4).toFixed(2)})`);

    // rosto gira sobre o corpo: anda mais que ele e estreita um pouco na borda
    const vira = 1 - Math.abs(lx) * 0.05;
    transforma(P.rosto, `translate(${(lx * 5.6).toFixed(2)} ${(ly * 3.4 + respira * 0.5).toFixed(2)}) translate(115 95) scale(${vira.toFixed(4)} 1) translate(-115 -95)`);
    transforma(P.olhos, `translate(${(lx * 3).toFixed(2)} ${(ly * 2.2 + w * 1.2).toFixed(2)})`);

    // topete: atrasa em relação ao corpo (movimento secundário) e estica com o vento
    const ondula = Math.sin(t * 1.3 + m.fase) * 1.6;
    transforma(P.topete, `translate(${(lx * 2.4).toFixed(2)} 0) translate(115 62) rotate(${(ondula - lx * 3 + m.topete.x).toFixed(3)}) scale(1 ${(1 - m.topete.x * 0.012 + w * 0.16).toFixed(4)}) translate(-115 -62)`);

    // braços balançam em contrafase; no ar (e no vento do scroll) sobem
    const ar = Math.min(1, p.y / 26);
    const sopro = Math.max(0, w) * 34 + Math.min(0, w) * 6;
    const balanco = Math.sin(t * 1.75 + m.fase - 0.6) * 2.5;
    const anguloEsq = balanco + ar * 28 - m.squash.x * 30 + lx * 3 + sopro;
    let anguloDir = -balanco - ar * 28 + m.squash.x * 30 + lx * 3 - sopro;
    const a = m.aceno.t;
    if (a >= 0) {
      const sobe = Math.min(1, a / 0.32);
      const desce = Math.max(0, Math.min(1, (a - ACENO_DURA + 0.42) / 0.42));
      const e = 1 - Math.pow(1 - sobe, 3) - (desce * desce * (3 - 2 * desce));
      const vaiVem = Math.sin((a - 0.32) * 13) * 17 * Math.min(1, Math.max(0, (a - 0.2) / 0.2));
      anguloDir = anguloDir * (1 - e) + e * (-148 + vaiVem);
    }
    // o braço do lado para onde ele vira fica um pouco menor (mais longe)
    const giroEsq = `translate(48 104) rotate(${anguloEsq.toFixed(2)}) scale(${(1 + lx * 0.045).toFixed(4)}) translate(-48 -104)`;
    const giroDir = `translate(182 104) rotate(${anguloDir.toFixed(2)}) scale(${(1 - lx * 0.045).toFixed(4)}) translate(-182 -104)`;
    transforma(P["braco-esq"], giroEsq);
    transforma(P["braco-dir"], giroDir);
    // sombra de cada braço no corpo: mesma pose, deslocada para longe da luz
    transforma(P["sombra-esq"], `translate(6 5) ${giroEsq}`);
    transforma(P["sombra-dir"], `translate(-3 6) ${giroDir}`);

    // pés: no ar ficam um pouco abertos
    transforma(P["pe-esq"], `rotate(${(ar * 8).toFixed(2)} 95 187)`);
    transforma(P["pe-dir"], `rotate(${(-ar * 8).toFixed(2)} 135 187)`);

    // piscar: fecha rápido, abre devagar
    let fecha = 0;
    if (m.piscar.t >= 0) {
      const k = m.piscar.t / 0.17;
      fecha = k < 0.4 ? k / 0.4 : 1 - (k - 0.4) / 0.6;
      fecha = Math.max(0, Math.min(1, fecha));
    }
    const olhoSy = 1 - fecha * 0.92 + (p.y > 2 ? 0.06 : 0) + Math.abs(w) * 0.08;
    m.olhosAbertos.forEach((o) => {
      const cx = o.dataset.cx;
      const cy = o.dataset.cy;
      // o olho do lado para onde ele olha chega perto da borda e afina
      const olhoSx = 1 - 0.16 * Math.max(0, Number(o.dataset.lado) * lx);
      transforma(o, `translate(${cx} ${cy}) scale(${olhoSx.toFixed(3)} ${olhoSy.toFixed(3)}) translate(-${cx} -${cy})`);
    });
  }

  function passo(m, t, dt) {
    // olhar: mola subamortecida (um pouco de "overshoot" natural)
    mola(m.olhar.x, m.olhar.ax, 90, 13, dt);
    mola(m.olhar.y, m.olhar.ay, 90, 13, dt);

    // pulo: antecipação (agacha), impulso, gravidade e aterrissagem
    const p = m.pulo;
    let alvoSquash = 0;
    if (p.antes > 0) {
      p.antes -= dt;
      alvoSquash = -0.13 * p.forca;
      if (p.antes <= 0) {
        p.v = 330 * p.forca;
        m.squash.v += 3.2 * p.forca;
        m.topete.v -= 60;
      }
    }
    if (p.v !== 0 || p.y > 0) {
      p.v -= GRAVIDADE * dt;
      p.y += p.v * dt;
      if (p.y <= 0) {
        const impacto = Math.min(1.2, -p.v / 330);
        p.y = 0;
        p.v = 0;
        m.squash.v -= 3.6 * impacto;
        m.topete.v += 90 * impacto;
      }
    }
    // no ar: estica na subida e na descida, neutro no topo
    if (p.y > 0) alvoSquash = Math.min(0.09, Math.abs(p.v) / 3600);
    mola(m.squash, alvoSquash, 420, 15, dt);
    mola(m.topete, 0, 160, 7, dt);

    // saltitar sem parar (preloader)
    if (m.saltita && p.y === 0 && p.antes <= 0 && Math.abs(m.squash.x) < 0.02 && Math.abs(m.squash.v) < 0.4) {
      m.pular(0.72);
      p.antes = 0.05;
    }

    // aceno
    if (m.aceno.t >= 0 && (m.aceno.t += dt) > ACENO_DURA) m.aceno.t = -1;

    // vento do scroll: o corpo segue com atraso e o topete leva um tranco
    const antesVento = m.vento.x;
    mola(m.vento, vento, 120, 14, dt);
    m.topete.v += (m.vento.x - antesVento) * 420;

    // parado há um tempo: se mexe sozinho (pulinho, aceno ou uma olhada)
    if (m.segue && !m.saltita && (m.ocio -= dt) <= 0) {
      m.ocio = 7 + Math.random() * 9;
      const sorte = Math.random();
      if (sorte < 0.4) m.pular(0.6);
      else if (sorte < 0.7) m.acenar();
      else {
        m.olhar.ax = Math.random() < 0.5 ? -1 : 1;
        m.olhar.ay = -0.3;
      }
    }

    // piscar (só quem está de olho aberto), às vezes duas vezes
    const b = m.piscar;
    if (m.olhosAbertos.length) {
      if (b.t >= 0) {
        b.t += dt;
        if (b.t > 0.17) {
          b.t = -1;
          if (b.duplo) {
            b.duplo = false;
            b.proximo = 0.08;
          } else b.proximo = 2 + Math.random() * 4;
        }
      } else if ((b.proximo -= dt) <= 0) {
        b.t = 0;
        b.duplo = Math.random() < 0.22;
      }
    }
    desenharQuadro(m, t, dt);
  }

  if (!reduced) {
    let antes = performance.now();
    const loop = (agora) => {
      const dt = Math.min(1 / 30, (agora - antes) / 1000);
      antes = agora;
      const t = agora / 1000;
      vento *= Math.pow(0.02, dt); // sem scroll, o vento morre em menos de um segundo
      if (!document.hidden)
        instancias.forEach((m) => {
          if (!m.svg.isConnected) return instancias.delete(m);
          if (naTela.get(m.svg) === false) return;
          passo(m, t, dt);
        });
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);

    // velocidade do scroll (px/s), normalizada
    let ultimoY = scrollY;
    let ultimoT = performance.now();
    addEventListener(
      "scroll",
      () => {
        const agora = performance.now();
        const dt = Math.max(8, agora - ultimoT);
        const v = ((scrollY - ultimoY) / dt) * 1000;
        ultimoY = scrollY;
        ultimoT = agora;
        const alvo = Math.max(-1, Math.min(1, v / 2600));
        if (Math.abs(alvo) > Math.abs(vento)) vento = alvo;
      },
      { passive: true },
    );

    // um só ouvinte para todos que seguem o ponteiro; parados, olham em volta
    let ocioso;
    const passear = () => {
      clearTimeout(ocioso);
      ocioso = setTimeout(() => {
        instancias.forEach((m) => {
          if (!m.segue) return;
          m.olhar.ax = (Math.random() - 0.5) * 1.6;
          m.olhar.ay = (Math.random() - 0.5) * 1.1;
        });
        passear();
      }, 2400 + Math.random() * 2400);
    };
    addEventListener(
      "pointermove",
      (e) => {
        instancias.forEach((m) => {
          if (!m.segue) return;
          const r = m.svg.getBoundingClientRect();
          if (!r.width) return;
          const vx = e.clientX - (r.left + r.width / 2);
          const vy = e.clientY - (r.top + r.height * 0.42);
          const d = Math.hypot(vx, vy) || 1;
          const forca = Math.min(1, d / 220);
          m.olhar.ax = (vx / d) * forca;
          m.olhar.ay = (vy / d) * forca;
        });
        passear();
      },
      { passive: true },
    );
    passear();
  }

  const observaAceno =
    "IntersectionObserver" in window
      ? new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target._mascote?.acenar()), { threshold: 0.6 })
      : null;
  document.querySelectorAll("[data-mascote]").forEach((el) => {
    const m = criar(el);
    if (el.hasAttribute("data-acena")) {
      el._mascote = m;
      observaAceno?.observe(el);
      el.addEventListener("click", () => m.acenar());
      el.style.cursor = "pointer";
    }
  });

  /* ---------- guia flutuante: comenta a seção que está na tela ---------- */
  const FALAS = {
    pt: {
      top: ["feliz", "Oi! Eu sou o mascote do Italo."],
      sites: ["surpreso", "Esses quatro estão no ar. Abre um!"],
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
      sites: ["surpreso", "These four are live. Open one!"],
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
  const bicho = criar(guia.querySelector(".guia__bicho"), { tamanho: 100, segue: true, humor: "feliz" });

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

  const secoes = ["sites", "sobre", "experiencia", "projetos", "habilidades", "formacao", "certificados", "contato"]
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

  // carrossel de projetos ocupando a tela: em janela baixa o guia ficaria em cima do
  // "Ver detalhes" dos cartões, então ele sai (o CSS decide a partir de que altura)
  const carrossel = document.querySelector(".hscroll");
  if (carrossel) {
    new IntersectionObserver(([e]) => guia.classList.toggle("no-carrossel", e.intersectionRatio >= 0.8), {
      threshold: [0.8],
    }).observe(carrossel);
  }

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

  // as instâncias ficam à mostra para o cena3d.js vestir as grandes com o modelo 3D
  window.Mascote = { criar, instancias };
})();

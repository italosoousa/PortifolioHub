/* Palco dos projetos: monta a moldura (janela ou celular) em volta dos prints de cada
   cartão e troca de tela sozinho enquanto o cartão está visível. */
(() => {
  const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cria = (tag, classe) => {
    const e = document.createElement(tag);
    e.className = classe;
    return e;
  };

  document.querySelectorAll(".palco").forEach((palco, ordem) => {
    const telas = [...palco.querySelectorAll(":scope > img:not(.palco__celular)")];
    if (!telas.length) return;
    const celular = palco.classList.contains("palco--celular");

    const janela = cria("div", "palco__janela");
    const area = cria("div", "palco__telas");
    let legenda = null;
    let conta = null;
    if (!celular) {
      const barra = cria("div", "palco__barra");
      barra.innerHTML = '<span class="palco__bolas" aria-hidden="true"><i></i><i></i><i></i></span>';
      legenda = cria("span", "palco__legenda");
      conta = cria("span", "palco__conta");
      barra.append(legenda, conta);
      janela.append(barra);
    }
    janela.append(area);
    palco.prepend(janela);
    telas.forEach((t) => area.append(t));

    // celular: dois aparelhos de fundo mostram as telas seguintes
    if (celular) {
      ["esq", "dir"].forEach((lado, i) => {
        const base = telas[(i + 1) % telas.length];
        const copia = cria("img", "palco__lado palco__lado--" + lado);
        copia.src = base.currentSrc || base.src;
        copia.alt = "";
        copia.setAttribute("aria-hidden", "true");
        copia.loading = "lazy";
        palco.insertBefore(copia, janela);
      });
    }

    const pontos = cria("div", "palco__pontos");
    const botoes = telas.map((_, i) => {
      const b = cria("button", "palco__ponto");
      b.type = "button";
      b.addEventListener("click", (e) => {
        e.stopPropagation(); // o clique no cartão abre os detalhes; aqui só troca a tela
        mostrar(i);
        agendar();
      });
      pontos.append(b);
      return b;
    });
    if (telas.length > 1) palco.append(pontos);

    let atual = 0;
    let relogio = 0;
    let visivel = false;

    function mostrar(i) {
      atual = (i + telas.length) % telas.length;
      telas.forEach((t, n) => t.classList.toggle("is-on", n === atual));
      botoes.forEach((b, n) => {
        b.classList.toggle("is-on", n === atual);
        // nome do botão para leitor de tela: o que a tela mostra e a posição dela
        b.setAttribute("aria-label", (telas[n].alt ? telas[n].alt + " · " : "") + (n + 1) + " / " + telas.length);
        if (n === atual) b.setAttribute("aria-current", "true");
        else b.removeAttribute("aria-current");
      });
      // legenda curta (data-legenda) onde o texto alternativo não cabe na barra da janela
      if (legenda) legenda.textContent = telas[atual].dataset.legenda || telas[atual].alt;
      if (conta) conta.textContent = atual + 1 + "/" + telas.length;
    }

    function agendar() {
      clearInterval(relogio);
      if (reduz || !visivel || telas.length < 2) return;
      relogio = setInterval(() => mostrar(atual + 1), 3400 + (ordem % 3) * 350);
    }

    // a tradução troca o alt das imagens: a legenda acompanha
    new MutationObserver(() => mostrar(atual)).observe(area, { subtree: true, attributes: true, attributeFilter: ["alt", "data-legenda"] });

    new IntersectionObserver(
      ([e]) => {
        visivel = e.isIntersecting;
        agendar();
      },
      { threshold: 0.35 }
    ).observe(palco);

    mostrar(0);
  });
})();

/* Planetas das tecnologias: o planeta em foco cresce, a faixa freia e aparece onde eu uso. */
(() => {
  const faixa = document.querySelector(".marquee__track");
  if (!faixa) return;
  let solta = 0;
  const focar = (tech) => {
    faixa.querySelectorAll(".tech.is-foco").forEach((t) => t !== tech && t.classList.remove("is-foco"));
    if (tech) tech.classList.add("is-foco");
    faixa.classList.toggle("tem-foco", Boolean(tech));
  };
  faixa.addEventListener("pointerover", (e) => {
    if (e.pointerType === "touch") return;
    const tech = e.target.closest(".tech");
    if (tech) focar(tech);
  });
  faixa.addEventListener("pointerleave", () => focar(null));
  // no toque: um toque foca, e a faixa volta a andar sozinha depois
  faixa.addEventListener("click", (e) => {
    const tech = e.target.closest(".tech");
    if (!tech) return;
    focar(tech);
    clearTimeout(solta);
    solta = setTimeout(() => focar(null), 3200);
  });
})();

/* Trajetória: trilho lateral com um ponto por experiência; o cartão da vez fica em destaque. */
(() => {
  const linha = document.querySelector(".timeline");
  const cargos = [...document.querySelectorAll(".timeline .job")];
  if (!linha || cargos.length < 2) return;
  const trilho = document.createElement("nav");
  trilho.className = "trilho";
  const botoes = cargos.map((cargo) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "trilho__ponto";
    const rotulo = document.createElement("span");
    b.append(rotulo);
    b._rotulo = rotulo;
    b.addEventListener("click", () => cargo.scrollIntoView({ behavior: "smooth", block: "center" }));
    trilho.append(b);
    return b;
  });
  document.body.append(trilho);
  const rotular = () => {
    trilho.setAttribute("aria-label", document.documentElement.lang === "en" ? "Career path" : "Trajetória");
    cargos.forEach((cargo, i) => {
      const texto = (cargo.querySelector(".job__role")?.textContent || "").trim();
      botoes[i]._rotulo.textContent = texto;
      botoes[i].setAttribute("aria-label", texto);
    });
  };
  rotular();
  new MutationObserver(rotular).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  let marcado = false;
  const atualizar = () => {
    marcado = false;
    const meio = innerHeight / 2;
    const caixa = linha.getBoundingClientRect();
    const dentro = caixa.top < meio && caixa.bottom > meio;
    trilho.classList.toggle("is-on", dentro);
    linha.classList.toggle("tem-ativa", dentro);
    let melhor = -1;
    let perto = Infinity;
    cargos.forEach((cargo, i) => {
      const r = cargo.getBoundingClientRect();
      const d = Math.abs((r.top + r.bottom) / 2 - meio);
      if (d < perto) {
        perto = d;
        melhor = i;
      }
    });
    cargos.forEach((cargo, i) => cargo.classList.toggle("is-ativa", dentro && i === melhor));
    botoes.forEach((b, i) => b.classList.toggle("is-on", i === melhor));
  };
  const pedir = () => {
    if (marcado) return;
    marcado = true;
    requestAnimationFrame(atualizar);
  };
  addEventListener("scroll", pedir, { passive: true });
  addEventListener("resize", pedir);
  atualizar();
})();

/* Terminal do Claude Code: as linhas vão sendo digitadas, em volta, enquanto está na tela. */
(() => {
  const corpo = document.querySelector("[data-term]");
  if (!corpo) return;
  const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduz) return; // sem movimento: o terminal fica com todas as linhas à mostra
  // O texto original vai para um trecho escondido, que a tradução continua atualizando;
  // o que aparece é digitado em outro. Antes a digitação trocava o nó de texto e a linha
  // ficava presa no idioma em que a página abriu.
  const linhas = [...corpo.querySelectorAll("p")].map((p) => {
    const fonte = document.createElement("span");
    fonte.hidden = true;
    while (p.firstChild) fonte.append(p.firstChild);
    const tela = document.createElement("span");
    tela.textContent = fonte.textContent;
    p.append(fonte, tela);
    return { p, fonte, tela };
  });
  corpo.classList.add("is-vivo");
  let vez = 0;
  let visivel = false;
  let rodando = false;
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  async function rodar() {
    if (rodando) return;
    rodando = true;
    while (visivel) {
      const minha = ++vez;
      linhas.forEach((l) => l.p.classList.remove("is-on", "is-digitando"));
      for (const l of linhas) {
        if (!visivel || minha !== vez) break;
        const texto = l.fonte.textContent; // lido na hora: a tradução pode ter mudado
        l.p.classList.add("is-on");
        if (l.p.classList.contains("term__cmd")) {
          l.p.classList.add("is-digitando");
          for (let i = 0; i <= texto.length && visivel; i++) {
            l.tela.textContent = texto.slice(0, i);
            await espera(26);
          }
          l.p.classList.remove("is-digitando");
          await espera(420);
        } else {
          await espera(900);
        }
        l.tela.textContent = texto;
      }
      linhas.forEach((l) => (l.tela.textContent = l.fonte.textContent));
      await espera(2600);
    }
    rodando = false;
  }
  new IntersectionObserver(
    ([e]) => {
      visivel = e.isIntersecting;
      if (visivel) rodar();
    },
    { threshold: 0.4 }
  ).observe(corpo);
})();

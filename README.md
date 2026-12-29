# 🪐 portfolioHUB

Meu portfólio pessoal: quem eu sou, o que construí e onde trabalhei, com um tema de espaço animado pelo scroll.

🔗 **[italomadeira.com.br](https://italomadeira.com.br)** · também em inglês: [italomadeira.com.br/?lang=en](https://italomadeira.com.br/?lang=en)

O projeto nasceu em 2025 na disciplina **Bootcamp I**, como uma página simples em HTML e CSS. Em 2026 ganhou a versão 2: visual novo, animações em toda a página e o conteúdo atualizado para a fase atual — CTO da B.stories, empreendedor e engenheiro de software.

---

## ✨ O que tem no site

| Seção | Conteúdo |
|---|---|
| **Início** | Nome, frases que se alternam (CTO, engenheiro, empreendedor…) e um planeta com anéis feito de partículas |
| **Sobre** | Foto, trajetória e números da carreira |
| **Experiência** | Linha do tempo: a startup em andamento, CTO da B.stories, consultoria em automação e IA, estágio na ABR Telecom e técnico de TI |
| **Projetos** | Sete destaques em carrossel (com prints e janela de detalhes) e uma lista com filtro para os outros: empresas, pessoais e faculdade. Os privados aparecem descritos, sem link |
| **Stack** | Backend, frontend, DevOps, IA no desenvolvimento, automação e idiomas |
| **Formação** | Engenharia de Software no UniCEUB e o Elwood College, na Austrália |
| **Certificados** | Alura, Udemy e Acknowledge Education |
| **Contato** | E-mail, LinkedIn, GitHub e Instagram |

### Animações

- **Céu estrelado** em três camadas com parallax, cintilação, estrelas cadentes e constelações que se formam em volta do cursor.
- **Um astro por seção**, feito de partículas com luz e sombra: planeta com anéis, planeta com lua, sistema solar, cinturão de asteroides, luas em órbita, horizonte de um planeta gigante e uma galáxia. Ele se transforma no próximo conforme você rola.
- **Salto no hiperespaço** na entrada do site (depois da contagem "Preparando o lançamento") e no link "Voltar à órbita inicial".
- Estrelas que viram riscos quando o scroll acelera.
- Cometa que desce pela linha do tempo, projetos em scroll horizontal (com contador, print que desliza na moldura e números que contam), texto que acende palavra por palavra, contadores, cursor magnético e cards com inclinação 3D.
- **Mascote** desenhado em vetor com luz de boneco 3D (luz principal, contraluz, sombra no chão): segue o cursor girando o rosto, pula, acena, se mexe sozinho quando fica parado e reage à velocidade do scroll.
- Quem usa "reduzir movimento" no sistema vê a página sem animações.

---

## 🛠️ Tecnologias

- **HTML, CSS e JavaScript** puros, sem etapa de build
- **Canvas 2D** para o céu e os astros (projeção 3D feita à mão)
- **[GSAP](https://gsap.com) + ScrollTrigger** para as animações ligadas ao scroll
- **[Lenis](https://github.com/darkroomengineering/lenis)** para o scroll suave
- **GitHub Pages** com domínio próprio e HTTPS

As bibliotecas vêm de CDN. Se o CDN falhar, o site continua mostrando todo o conteúdo, só sem as animações.

---

## 📁 Estrutura

```
index.html   conteúdo do site (em português)
style.css    visual e layout
main.js      céu, astros, animações e navegação
i18n.js      versão em inglês e o botão PT · EN
mascote.js   desenho e física do mascote, e o guia que comenta cada seção
planets.js   planetas do carrossel de tecnologias (um por tecnologia)
images/      foto e logos
Documents/   slides de habilidades em PDF
CNAME        domínio do GitHub Pages
```

---

## 💻 Rodar no computador

```bash
python3 -m http.server 8765
```

Depois é só abrir http://localhost:8765.

## ✏️ Como atualizar o conteúdo

1. Edite o texto em português no `index.html`.
2. Atualize a tradução no `i18n.js`. A chave de cada tradução é o texto em português, então um texto alterado no HTML precisa da chave nova lá também; sem ela, o texto fica em português na versão em inglês.
3. Faça o commit e o push para a `main`. O GitHub Pages publica sozinho em cerca de um minuto.

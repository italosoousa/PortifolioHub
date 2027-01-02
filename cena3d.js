/* =========================================================
   Modelos 3D do portfólio (Three.js).

   Um só motor WebGL desenha todos os modelos. Cada modelo tem um lugar na
   página (um elemento com data-modelo, ou o próprio mascote) e um <canvas>
   2D ali dentro: a cada quadro o motor desenha a cena numa área de trabalho
   e copia a imagem para esse canvas. Assim os modelos rolam junto com a
   página, ficam atrás ou na frente do que for preciso e o navegador só
   precisa de um contexto WebGL.

   As formas vêm prontas do Blender: um arquivo GLB por modelo, na pasta
   modelos/, gerado por scripts/modelos3d.py. Cada arquivo só é baixado quando
   o lugar dele chega perto da tela. Aqui fica o que se mexe: luzes, clarões,
   chamas, janelas que acendem. As peças animadas são achadas pelo nome do nó
   (ex.: "medalhao", "chegando") e os materiais que acendem, pelo nome do material.

   Se um GLB não carregar, aquele modelo é montado em código pelo
   cena3d-reserva.js, que só é baixado nesse caso.

   O mascote 3D não tem física própria: ele lê as molas do mascote.js
   (olhar, pulo, aceno, topete, vento do scroll) e posa de acordo. Se o
   Three.js não carregar, o desenho vetorial continua no lugar.
   ========================================================= */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const reduzido = matchMedia("(prefers-reduced-motion: reduce)").matches;
const AREA = 1024; // lado, em pixels, da área de trabalho do motor
const AGUA = 0x5eead4; // o verde-água do site
const VIOLETA = 0x818cf8;

function iniciar() {
  let motor;
  try {
    motor = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    return; // sem WebGL: a página segue como era
  }
  motor.setPixelRatio(1);
  motor.setSize(AREA, AREA, false);
  motor.setScissorTest(true);
  motor.setClearColor(0x000000, 0);
  motor.outputColorSpace = THREE.SRGBColorSpace;
  motor.toneMapping = THREE.ACESFilmicToneMapping;
  motor.toneMappingExposure = 1.1;

  const pmrem = new THREE.PMREMGenerator(motor);
  const ambiente = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  /* ---------- estado da página ---------- */
  const ponteiro = { x: innerWidth / 2, y: innerHeight / 2 };
  addEventListener("pointermove", (e) => ((ponteiro.x = e.clientX), (ponteiro.y = e.clientY)), { passive: true });
  let vento = 0; // velocidade do scroll, de -1 a 1
  let ultimoY = scrollY;
  let ultimoT = performance.now();
  addEventListener(
    "scroll",
    () => {
      const agora = performance.now();
      const v = ((scrollY - ultimoY) / Math.max(8, agora - ultimoT)) * 1000;
      ultimoY = scrollY;
      ultimoT = agora;
      const alvo = THREE.MathUtils.clamp(v / 2600, -1, 1);
      if (Math.abs(alvo) > Math.abs(vento)) vento = alvo;
    },
    { passive: true },
  );

  /* ---------- vistas: um modelo num lugar da página ---------- */
  const vistas = [];
  const observador = new IntersectionObserver(
    (entradas) =>
      entradas.forEach((e) => {
        const vista = e.target._vista;
        if (!vista) return;
        vista.naTela = e.isIntersecting;
        if (vista.naTela) vista.sujo = true;
      }),
    { rootMargin: "120px" },
  );

  function luzes(cena) {
    const principal = new THREE.DirectionalLight(0xfff3e2, 2.6);
    principal.position.set(-3, 5, 6);
    const contra = new THREE.DirectionalLight(AGUA, 3);
    contra.position.set(5, 2.5, -5);
    const rebote = new THREE.DirectionalLight(VIOLETA, 1.4);
    rebote.position.set(-3, -4, 2);
    cena.add(new THREE.HemisphereLight(0xc7cbff, 0x08080f, 0.5), principal, contra, rebote);
  }

  function criarVista(canvas, montar, fov = 28) {
    const cena = new THREE.Scene();
    cena.environment = ambiente;
    cena.environmentIntensity = 0.55;
    luzes(cena);
    const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 100);
    const vista = { canvas, ctx: canvas.getContext("2d"), cena, camera, naTela: false, sujo: true, passo: null, px: 0, py: 0, dentro: false };
    vista.passo = montar(vista);
    canvas._vista = vista;
    observador.observe(canvas);
    vistas.push(vista);
    return vista;
  }

  const mat = (cor, rugosidade = 0.5, metal = 0, mais = {}) =>
    new THREE.MeshStandardMaterial({ color: cor, roughness: rugosidade, metalness: metal, ...mais });
  const brilho = (cor, forca = 1) => new THREE.MeshStandardMaterial({ color: cor, emissive: cor, emissiveIntensity: forca, roughness: 0.4 });
  const malha = (geometria, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometria, material);
    m.position.set(x, y, z);
    return m;
  };
  /** Textura redonda que some nas bordas: serve de clarão e de sombra no chão. */
  function mancha(cor) {
    const tela = document.createElement("canvas");
    tela.width = tela.height = 128;
    const ctx = tela.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, cor);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const textura = new THREE.CanvasTexture(tela);
    textura.colorSpace = THREE.SRGBColorSpace;
    return textura;
  }

  /* ---------- arquivos do Blender ---------- */
  const carregador = new GLTFLoader();
  const carregar = (nome) => carregador.loadAsync(new URL(`modelos/${nome}.glb`, import.meta.url).href).then((arquivo) => arquivo.scene);
  /** Acha um nó pelo nome. Se o arquivo veio sem ele, a montagem para e entra o modelo de reserva. */
  function peca(raiz, nome) {
    const no = raiz.getObjectByName(nome);
    if (!no) throw new Error(`modelo sem a peça "${nome}"`);
    return no;
  }
  /** Põe outro material em todas as malhas que usam o material com esse nome. */
  function trocar(raiz, nome, material) {
    // a sombra de contato vem na cor dos vértices: as malhas que a têm usam uma cópia que sabe disso.
    // (quem anima o material devolvido deve usá-lo num modelo em que todas as malhas são do mesmo tipo)
    let comCor = null;
    const alvos = [];
    raiz.traverse((o) => o.material?.name === nome && alvos.push(o));
    if (!alvos.length) throw new Error(`modelo sem o material "${nome}"`);
    const todasComCor = alvos.every((o) => o.geometry.attributes.color);
    for (const o of alvos) {
      if (!o.geometry.attributes.color) o.material = material;
      else if (todasComCor) {
        material.vertexColors = true;
        o.material = material;
      } else {
        comCor ||= Object.assign(material.clone(), { vertexColors: true, userData: material.userData });
        o.material = comCor;
      }
    }
    return material;
  }

  /* =========================================================
     FOGUETE: dá voltas em torno do planeta do início, com o mascote na janela
     ========================================================= */
  function foguete(vista, glb) {
    const { cena, camera } = vista;
    camera.position.set(0, 0, 12);
    const nave = new THREE.Group();
    peca(glb, "nave");
    nave.add(glb); // casco, ponta, frisos, bocal, aro da vigia e aletas

    // janela com o mascote olhando para fora
    const tela = document.createElement("canvas");
    tela.width = tela.height = 160;
    const c = tela.getContext("2d");
    c.fillStyle = "#0c1420";
    c.fillRect(0, 0, 160, 160);
    c.fillStyle = "#15151c";
    c.beginPath();
    c.ellipse(80, 104, 62, 56, 0, 0, Math.PI * 2);
    c.fill();
    c.setTransform(1.15, 0, 0, 1.15, 80 - 115 * 1.15, 96 - 95 * 1.15);
    c.fillStyle = "#f6f3ec";
    c.fill(new Path2D("M115 72 C107 58 90 54 78 60 C64 67 62 84 66 98 C72 118 92 130 115 130 C138 130 158 118 164 98 C168 84 166 67 152 60 C140 54 123 58 115 72 Z"));
    c.fillStyle = "#0b0b10";
    for (const x of [98, 132]) {
      c.beginPath();
      c.ellipse(x, 89, 8, 9.5, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.fill(new Path2D("M100 106 Q116 111 131 103 Q128 119 114 119 Q103 118 100 106 Z"));
    const rosto = new THREE.CanvasTexture(tela);
    rosto.colorSpace = THREE.SRGBColorSpace;
    const vidro = malha(new THREE.CircleGeometry(0.2, 32), new THREE.MeshStandardMaterial({ map: rosto, roughness: 0.15, metalness: 0.1 }), 0, 0.55, 0.417);
    vidro.rotation.x = -0.12;
    nave.add(vidro);

    // chama: dois cones de luz e um clarão
    const fogo = new THREE.Group();
    fogo.position.y = -1.22;
    const chama = (raio, altura, cor, opacidade) => {
      const g = new THREE.ConeGeometry(raio, altura, 24, 1, true);
      g.translate(0, -altura / 2, 0);
      g.rotateX(Math.PI);
      g.translate(0, -altura, 0);
      return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: opacidade, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    };
    const fora = chama(0.24, 1.1, AGUA, 0.55);
    const dentro = chama(0.13, 0.7, 0xffffff, 0.9);
    const clarao = new THREE.Sprite(new THREE.SpriteMaterial({ map: mancha("rgba(94,234,212,0.9)"), blending: THREE.AdditiveBlending, depthWrite: false }));
    clarao.scale.setScalar(1.5);
    clarao.position.y = -0.25;
    fogo.add(fora, dentro, clarao);
    nave.add(fogo);
    nave.scale.setScalar(0.6);
    cena.add(nave);

    // rastro de faíscas que fica para trás
    const TOTAL = 90;
    const pontos = new Float32Array(TOTAL * 3);
    const cores = new Float32Array(TOTAL * 3);
    const idade = new Float32Array(TOTAL).fill(9);
    const deriva = Array.from({ length: TOTAL }, () => new THREE.Vector3());
    const rastroGeo = new THREE.BufferGeometry();
    rastroGeo.setAttribute("position", new THREE.BufferAttribute(pontos, 3));
    rastroGeo.setAttribute("color", new THREE.BufferAttribute(cores, 3));
    const rastro = new THREE.Points(rastroGeo, new THREE.PointsMaterial({ size: 0.13, map: mancha("rgba(255,255,255,1)"), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    cena.add(rastro);
    let proxima = 0;
    let acumulado = 0;

    const pos = new THREE.Vector3();
    const frente = new THREE.Vector3();
    const cima = new THREE.Vector3(0, 1, 0);
    const lugar = (a, alvo) => alvo.set(Math.cos(a) * 1.9, Math.sin(a) * 0.75 + Math.sin(a * 2) * 0.2, Math.sin(a) * 1.3);
    let volta = 0.6;

    return (t, dt) => {
      const pressa = Math.abs(vento);
      volta += dt * (0.5 + pressa * 2.2);
      lugar(volta, pos);
      lugar(volta + 0.02, frente).sub(pos).normalize();
      nave.position.copy(pos);
      nave.quaternion.setFromUnitVectors(cima, frente);
      nave.rotateY(Math.sin(t * 0.7) * 0.35);
      const pulso = 0.85 + Math.sin(t * 38) * 0.08 + Math.sin(t * 23) * 0.07 + pressa * 1.3;
      fora.scale.set(1, pulso, 1);
      dentro.scale.set(1, pulso * 0.95, 1);
      clarao.scale.setScalar(1.3 + pulso * 0.5);
      // a cena inclina um pouco com o ponteiro
      cena.rotation.y += (vista.px * 0.22 - cena.rotation.y) * 0.06;
      cena.rotation.x += (vista.py * 0.14 - cena.rotation.x) * 0.06;

      acumulado += dt * (26 + pressa * 60);
      while (acumulado > 1) {
        acumulado -= 1;
        const i = proxima++ % TOTAL;
        idade[i] = 0;
        pontos[i * 3] = pos.x - frente.x * 1.0 + (Math.random() - 0.5) * 0.1;
        pontos[i * 3 + 1] = pos.y - frente.y * 1.0 + (Math.random() - 0.5) * 0.1;
        pontos[i * 3 + 2] = pos.z - frente.z * 1.0 + (Math.random() - 0.5) * 0.1;
        deriva[i].copy(frente).multiplyScalar(-0.9).add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.35));
      }
      for (let i = 0; i < TOTAL; i++) {
        idade[i] += dt;
        const vida = Math.max(0, 1 - idade[i] / 1.3);
        pontos[i * 3] += deriva[i].x * dt;
        pontos[i * 3 + 1] += deriva[i].y * dt;
        pontos[i * 3 + 2] += deriva[i].z * dt;
        cores[i * 3] = vida * vida * 0.55;
        cores[i * 3 + 1] = vida * vida;
        cores[i * 3 + 2] = vida * vida * 0.9;
      }
      rastroGeo.attributes.position.needsUpdate = true;
      rastroGeo.attributes.color.needsUpdate = true;
    };
  }

  /* =========================================================
     SATÉLITE: painéis solares, antena e uma luz que pisca
     ========================================================= */
  function satelite(vista, glb) {
    const { cena, camera } = vista;
    camera.position.set(0, 0, 12);
    const g = new THREE.Group();
    g.add(glb); // corpo, antena, mastro e as duas asas de painéis
    const asas = [peca(glb, "asa_esq"), peca(glb, "asa_dir")];
    const luz = trocar(glb, "luz", brilho(AGUA, 2));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: mancha("rgba(94,234,212,0.9)"), blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.set(0.25, 1.17, -0.3);
    g.add(halo);
    g.rotation.set(0.5, -0.6, 0.25);
    cena.add(g);

    return (t) => {
      // gira devagar e acompanha a rolagem da página
      const rolagem = scrollY * 0.0016;
      g.rotation.y = -0.6 + t * 0.18 + rolagem;
      g.rotation.x = 0.5 + Math.sin(t * 0.4) * 0.12 + vista.py * 0.2;
      g.rotation.z = 0.25 + vista.px * 0.2;
      g.position.y = Math.sin(t * 0.8) * 0.12;
      asas.forEach((asa, i) => (asa.rotation.x = Math.sin(t * 0.5 + i) * 0.25));
      const pisca = (Math.sin(t * 3.2) > 0.72 ? 1 : 0.12);
      luz.emissiveIntensity = 0.4 + pisca * 3;
      halo.scale.setScalar(0.25 + pisca * 0.55);
    };
  }

  /* =========================================================
     PRÉDIO (Alba): as janelas vão acendendo
     ========================================================= */
  function predio(vista, glb) {
    const { cena, camera } = vista;
    camera.position.set(0, 0.7, 8.3);
    camera.lookAt(0, 0.4, 0);
    const g = new THREE.Group();
    g.add(glb); // prédio, sacadas, cobertura, portaria e jardim
    // cada vidro é um nó (janela_00, janela_01...) e ganha o seu material, para acender sozinho
    const janelas = [];
    glb.traverse((o) => {
      if (!o.isMesh || !o.name.startsWith("janela_")) return;
      o.material = new THREE.MeshStandardMaterial({ color: 0x1b2836, emissive: 0xf2a93b, emissiveIntensity: 0, roughness: 0.2, metalness: 0.3 });
      janelas.push({ m: o.material, alvo: 0, agora: 0 });
    });
    if (!janelas.length) throw new Error("modelo sem as janelas");
    g.scale.setScalar(0.92);
    cena.add(g);
    let proxima = 0;

    return (t, dt) => {
      g.rotation.y = -0.55 + Math.sin(t * 0.35) * 0.45 + vista.px * 0.5 + (vista.dentro ? Math.sin(t * 2) * 0.05 : 0);
      g.rotation.x = 0.08 + vista.py * 0.12;
      g.position.y = Math.sin(t * 0.9) * 0.05;
      // de tempos em tempos uma janela acende ou apaga
      if (t > proxima) {
        proxima = t + 0.16 + Math.random() * 0.3;
        const j = janelas[Math.floor(Math.random() * janelas.length)];
        j.alvo = j.alvo ? 0 : 1;
        // a maioria fica acesa
        if (janelas.filter((x) => x.alvo).length < janelas.length * 0.55) j.alvo = 1;
      }
      for (const j of janelas) {
        j.agora += (j.alvo - j.agora) * Math.min(1, dt * 6);
        j.m.emissiveIntensity = j.agora * 1.5;
      }
    };
  }

  /* =========================================================
     CASA SOLAR (Solvia): o sol passa e os painéis brilham
     ========================================================= */
  function casaSolar(vista, glb) {
    const { cena, camera } = vista;
    camera.position.set(0, 1.0, 8);
    camera.lookAt(0, 0.15, 0);
    const g = new THREE.Group();
    g.add(glb); // casa, telhado, placas, porta, janelas e jardim
    // as células das placas brilham mais quando o sol está alto
    const placaMat = trocar(glb, "placa", new THREE.MeshStandardMaterial({ color: 0x1f3a8a, roughness: 0.18, metalness: 0.7, emissive: 0x3b6cff, emissiveIntensity: 0.2 }));
    g.scale.setScalar(0.9);
    cena.add(g);
    // o sol descreve um arco por cima da casa
    const sol = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 18), new THREE.MeshBasicMaterial({ color: 0xffc93c }));
    const coroa = new THREE.Sprite(new THREE.SpriteMaterial({ map: mancha("rgba(255,201,60,0.9)"), blending: THREE.AdditiveBlending, depthWrite: false }));
    coroa.scale.setScalar(1.3);
    const luzDoSol = new THREE.PointLight(0xffd27a, 14, 8);
    sol.add(coroa, luzDoSol);
    cena.add(sol);

    return (t) => {
      g.rotation.y = -0.5 + Math.sin(t * 0.3) * 0.4 + vista.px * 0.5;
      g.rotation.x = 0.1 + vista.py * 0.12;
      const a = (t * 0.45) % (Math.PI * 2);
      sol.position.set(Math.cos(a) * 1.75, 0.75 + Math.sin(a) * 1.05, 0.9 + Math.sin(a) * 0.6);
      const alto = Math.max(0, Math.sin(a));
      placaMat.emissiveIntensity = 0.15 + alto * 1.3;
      sol.visible = Math.sin(a) > -0.75;
    };
  }

  /* =========================================================
     LÂMPADA (Ampera): acende, com a corrente correndo em volta
     ========================================================= */
  function lampada(vista, glb) {
    const { cena, camera } = vista;
    camera.position.set(0, 0.1, 7.2);
    const g = new THREE.Group();
    g.add(glb); // bulbo, soquete com rosca, pé de vidro, fios e filamento
    trocar(glb, "vidro", new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1 }));
    trocar(glb, "haste", new THREE.MeshStandardMaterial({ color: 0xdde6f0, roughness: 0.1, transparent: true, opacity: 0.4, depthWrite: false }));
    peca(glb, "bulbo").renderOrder = 2;
    const filamento = trocar(glb, "filamento", brilho(0xffc21c, 2));
    const clarao = new THREE.Sprite(new THREE.SpriteMaterial({ map: mancha("rgba(255,205,70,0.95)"), blending: THREE.AdditiveBlending, depthWrite: false }));
    clarao.position.y = 0.3;
    const luz = new THREE.PointLight(0xffc21c, 0, 6);
    luz.position.y = 0.3;
    g.add(clarao, luz);
    // elétrons em duas órbitas
    const eletrons = [];
    const azul = brilho(0x4f7cff, 2.4);
    for (let i = 0; i < 2; i++) {
      const anel = new THREE.Group();
      anel.rotation.set(1.15 + i * 0.5, 0, i ? -0.5 : 0.5);
      const trilho = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.008, 6, 90), new THREE.MeshBasicMaterial({ color: 0x4f7cff, transparent: true, opacity: 0.35 }));
      anel.add(trilho);
      for (let k = 0; k < 3; k++) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), azul);
        anel.add(e);
        eletrons.push({ e, fase: (k / 3) * Math.PI * 2, giro: i ? -1 : 1 });
      }
      g.add(anel);
    }
    g.scale.setScalar(0.82);
    g.rotation.z = 0.18;
    cena.add(g);

    return (t) => {
      g.rotation.y = t * 0.3 + vista.px * 0.6;
      g.rotation.x = vista.py * 0.2;
      g.position.y = 0.1 + Math.sin(t * 0.9) * 0.08;
      // ciclo: apagada, pisca duas vezes, acesa
      const ciclo = t % 6;
      let forca = 1;
      if (ciclo < 0.7) forca = 0.04;
      else if (ciclo < 1.3) forca = Math.sin(ciclo * 40) > 0 ? 0.9 : 0.1;
      forca *= 0.9 + Math.sin(t * 9) * 0.06;
      if (vista.dentro) forca = Math.max(forca, 1.15);
      filamento.emissiveIntensity = 0.15 + forca * 3;
      clarao.scale.setScalar(0.4 + forca * 2.6);
      clarao.material.opacity = 0.15 + forca * 0.7;
      luz.intensity = forca * 9;
      for (const { e, fase, giro } of eletrons) {
        const a = fase + t * 1.7 * giro;
        e.position.set(Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0);
      }
    };
  }

  /* =========================================================
     CAIXAS (Duna): a pilha do estoque, com uma caixa chegando e o leitor passando
     ========================================================= */
  function caixas(vista, glb) {
    const { cena, camera } = vista;
    camera.position.set(0, 0.9, 8.4);
    camera.lookAt(0, 0.1, 0);
    const g = new THREE.Group();
    g.add(glb); // a pilha no palete e a caixa que chega
    const chegando = peca(glb, "chegando");
    chegando.rotation.y = 0.25;
    // feixe do leitor
    const feixe = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.018, 0.018), brilho(0xff5a3c, 2.6));
    feixe.position.z = 0.62;
    const clarao = new THREE.Sprite(new THREE.SpriteMaterial({ map: mancha("rgba(255,110,70,0.8)"), blending: THREE.AdditiveBlending, depthWrite: false }));
    clarao.scale.set(3.4, 0.5, 1);
    clarao.position.z = 0.7;
    g.add(feixe, clarao);
    g.scale.setScalar(0.92);
    cena.add(g);

    const suave = (x) => 1 - Math.pow(1 - x, 3);
    return (t) => {
      g.rotation.y = -0.45 + Math.sin(t * 0.35) * 0.35 + vista.px * 0.6;
      g.rotation.x = 0.06 + vista.py * 0.2;
      g.position.y = 0.15 + Math.sin(t * 0.9) * 0.05;
      // ciclo: a caixa desce, pousa na pilha, fica e sai por cima
      const ciclo = (t * (vista.dentro ? 1.5 : 1)) % 6;
      let y = 0.62;
      let escala = 1;
      if (ciclo < 1.1) {
        const k = suave(ciclo / 1.1);
        y = 2.6 - k * 1.98;
        escala = 0.6 + k * 0.4;
      } else if (ciclo < 1.4) {
        y = 0.62 + Math.sin(((ciclo - 1.1) / 0.3) * Math.PI) * 0.06; // quique ao pousar
      } else if (ciclo > 5.2) {
        const k = (ciclo - 5.2) / 0.8;
        y = 0.62 + k * k * 2;
        escala = 1 - k * 0.4;
      }
      chegando.position.set(0.5, y, 0.06);
      chegando.scale.setScalar(escala);
      // o leitor varre a pilha de cima a baixo
      const varre = (Math.sin(t * 1.6) + 1) / 2;
      feixe.position.y = clarao.position.y = -1.1 + varre * 1.9;
      clarao.material.opacity = 0.35 + Math.sin(t * 7) * 0.08;
    };
  }

  /* =========================================================
     FRASCO (B.stories): perfume lapidado, com a correntinha e o medalhão, e brilhos em volta
     ========================================================= */
  function frasco(vista, glb) {
    const { cena, camera } = vista;
    camera.position.set(0, 0.5, 8.4);
    camera.lookAt(0, 0, 0);
    const g = new THREE.Group();
    g.add(glb); // vidro lapidado, perfume, miolo, tampa canelada, corrente, medalhão com o B e pedestal
    // Estes materiais ficam fora do tom escuro do site (corViva): o âmbar e o dourado são a cor do frasco.
    const viva = { userData: { corViva: true } };
    // Vidro em duas passadas, porque a transparência apaga junto o brilho:
    // 1) a parede clara, quase invisível, desenhada por dentro e por fora;
    const parede = trocar(glb, "vidro", new THREE.MeshPhysicalMaterial({ color: 0xfff1e0, roughness: 0.05, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false, ...viva }));
    // 2) só os reflexos, somados por cima: cada faceta espelha um pedaço diferente do ambiente e as quinas acendem.
    const reflexo = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.04, envMapIntensity: 2.4, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false, ...viva });
    const fundo = reflexo.clone(); // as facetas de trás, vistas através do frasco, mais fracas
    fundo.side = THREE.BackSide;
    fundo.opacity = 0.1;
    fundo.userData = viva.userData;
    glb.traverse((o) => {
      if (o.material !== parede) return;
      o.renderOrder = 3;
      for (const [material, ordem] of [[fundo, 1], [reflexo, 4]]) {
        const casca = new THREE.Mesh(o.geometry, material);
        casca.renderOrder = ordem;
        o.add(casca);
      }
    });
    // perfume: lapidado como o vidro, um pouco translúcido, com o miolo liso e escuro aparecendo no centro
    const perfume = trocar(glb, "liquido", new THREE.MeshPhysicalMaterial({ color: 0x9a4204, roughness: 0.1, metalness: 0.4, emissive: 0x8a3e03, emissiveIntensity: 0.5, envMapIntensity: 1.8, transparent: true, opacity: 0.9, ...viva }));
    peca(glb, "perfume").renderOrder = 2;
    perfume.depthWrite = false;
    // a pedra da tampa tem a cor do perfume, mas é opaca
    const pedra = peca(glb, "pedra");
    pedra.traverse((o) => o.isMesh && (o.material = new THREE.MeshPhysicalMaterial({ color: 0x8a3a06, roughness: 0.08, metalness: 0.3, emissive: 0x6a2402, emissiveIntensity: 0.5, envMapIntensity: 2, ...viva })));
    trocar(glb, "miolo", mat(0x3a1403, 0.4, 0, { emissive: 0x2a0c01, emissiveIntensity: 0.4, ...viva }));
    trocar(glb, "ouro", mat(0xd9a84e, 0.24, 1, { emissive: 0x7a4c08, emissiveIntensity: 0.18, envMapIntensity: 2.2, ...viva }));
    const medalhao = peca(glb, "medalhao");
    // luz quente atrás do frasco (fora do grupo, para não passar na frente ao girar) e brilhos em volta
    const clarao = new THREE.Sprite(new THREE.SpriteMaterial({ map: mancha("rgba(255,190,110,0.55)"), blending: THREE.AdditiveBlending, depthWrite: false }));
    clarao.scale.setScalar(4.2);
    clarao.position.set(0, 0, -1.6);
    cena.add(clarao);
    const brilhos = [];
    for (let i = 0; i < 9; i++) {
      const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: mancha("rgba(255,225,170,0.9)"), blending: THREE.AdditiveBlending, depthWrite: false }));
      const tam = 0.12 + (i % 3) * 0.07;
      b.scale.setScalar(tam);
      brilhos.push({ b, raio: 1.7 + (i % 4) * 0.22, fase: (i / 9) * Math.PI * 2, altura: -1.1 + (i * 0.37) % 2.6, vel: 0.35 + (i % 3) * 0.12 });
      g.add(b);
    }
    g.scale.setScalar(0.8);
    cena.add(g);

    return (t) => {
      g.rotation.y = t * (vista.dentro ? 0.9 : 0.45) + vista.px * 0.8;
      g.rotation.x = 0.05 + vista.py * 0.2;
      g.position.y = -0.18 + Math.sin(t * 0.9) * 0.06;
      medalhao.rotation.z = Math.sin(t * 1.4) * 0.16;
      clarao.material.opacity = 0.34 + Math.sin(t * 1.3) * 0.08;
      for (const { b, raio, fase, altura, vel } of brilhos) {
        const a = fase + t * vel;
        b.position.set(Math.cos(a) * raio, altura + Math.sin(t * 0.8 + fase) * 0.15, Math.sin(a) * raio);
        b.material.opacity = 0.45 + Math.sin(t * 2.2 + fase * 3) * 0.35;
      }
    };
  }

  /* =========================================================
     MEDALHA (certificados)
     ========================================================= */
  function medalha(vista, glb) {
    const { cena, camera } = vista;
    camera.position.set(0, 0, 8);
    const g = new THREE.Group();
    peca(glb, "disco");
    g.add(glb); // disco com aro e pontinhos, estrela lapidada e a fita em V
    g.position.y = -0.45;
    cena.add(g);
    return (t) => {
      // com movimento reduzido o quadro é um só: a medalha fica quase de frente, não de perfil
      g.rotation.y = (reduzido ? 0.4 : t * 0.9) + vista.px * 0.8;
      g.rotation.z = Math.sin(t * 1.1) * 0.08;
      g.position.y = -0.45 + Math.sin(t * 1.3) * 0.06;
    };
  }

  /* =========================================================
     MASCOTE 3D: pelo preto aveludado, rosto branco com volume
     Medidas tiradas do desenho vetorial (1 unidade = 88 do viewBox, chão em y = 0).
     ========================================================= */
  const U = 88;
  const CARA = "M115 72 C107 58 90 54 78 60 C64 67 62 84 66 98 C72 118 92 130 115 130 C138 130 158 118 164 98 C168 84 166 67 152 60 C140 54 123 58 115 72 Z";
  const ROSTO = {
    feliz: { olho: [8, 9.5], sobrancelhas: ["M86 75 Q96 70 107 76", "M144 73 Q134 69 123 75"], boca: "M100 106 Q116 111 131 103 Q128 119 114 119 Q103 118 100 106 Z", lingua: [114, 120.5, 10, 5.5] },
    contente: { arcos: ["M90 92 Q98 81 106 92", "M124 92 Q132 81 140 92"], sobrancelhas: ["M87 74 Q97 70 107 74", "M143 74 Q133 70 123 74"], boca: "M96 104 Q115 110 134 104 Q132 124 115 124 Q98 124 96 104 Z", lingua: [115, 126, 11, 6.5] },
    surpreso: { olho: [9, 11.5], sobrancelhas: ["M87 70 Q97 63 107 68", "M143 70 Q133 63 123 68"], oval: [115, 114, 6, 8] },
    preocupado: { olho: [8, 10], sobrancelhas: ["M87 76 Q97 72 107 78", "M143 76 Q133 72 123 78"], traco: "M102 115 Q108 109 115 114 Q122 119 128 113" },
    dormindo: { arcos: ["M90 89 Q98 95 106 89", "M124 89 Q132 95 140 89"], oval: [115, 113, 4, 3.2] },
  };
  // região do rosto no desenho: é ela que vira a textura
  const R = { x0: 55, y0: 46, l: 120, a: 96, px: 8 };

  // superfície do corpo: uma esfera "quadrada" (superelipse), mais larga em cima
  const perfilDoCorpo = (yn) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(yn), 2.6)), 1 / 2.6) * (1 + 0.08 * yn);
  const CY = 0.86;
  const AY = 0.82;
  const FUNDO = 0.86;
  const naFrente = (x, y) => {
    const raio = perfilDoCorpo(THREE.MathUtils.clamp((y - CY) / AY, -1, 1));
    return FUNDO * Math.sqrt(Math.max(0, raio * raio - x * x));
  };

  function mascote(vista, m) {
    const { cena, camera } = vista;
    cena.environmentIntensity = 0.4;
    const tudo = new THREE.Group();
    const corpo = new THREE.Group(); // gira com o olhar
    tudo.add(corpo);
    cena.add(tudo);

    const pelo = new THREE.MeshPhysicalMaterial({ color: 0x101016, roughness: 0.7, sheen: 1, sheenColor: 0x5d5d7c, sheenRoughness: 0.5 });
    const peloEscuro = new THREE.MeshPhysicalMaterial({ color: 0x0b0b10, roughness: 0.6, sheen: 1, sheenColor: 0x55556e, sheenRoughness: 0.5 });

    // tronco
    const tronco = new THREE.SphereGeometry(1, 72, 56);
    const p = tronco.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const raio = Math.hypot(p.getX(i), p.getZ(i)) || 1;
      const novo = perfilDoCorpo(y);
      p.setXYZ(i, (p.getX(i) / raio) * novo, CY + y * AY, (p.getZ(i) / raio) * novo * FUNDO);
    }
    tronco.computeVertexNormals();
    corpo.add(new THREE.Mesh(tronco, pelo));

    // pelagem: centenas de tufos pequenos espetados para fora dão o contorno felpudo do desenho
    let semente = 7;
    const sorte = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
    const tufo = new THREE.ConeGeometry(0.075, 0.14, 6);
    tufo.translate(0, 0.045, 0);
    const TUFOS = 1700;
    const pelagem = new THREE.InstancedMesh(tufo, pelo, TUFOS);
    const molde = new THREE.Object3D();
    const paraCima = new THREE.Vector3(0, 1, 0);
    const normal = new THREE.Vector3();
    let postos = 0;
    for (let i = 0; i < TUFOS; i++) {
      const yn = 1 - (2 * (i + 0.5)) / TUFOS;
      const giro = i * 2.39996;
      const raio = perfilDoCorpo(yn);
      const x = Math.cos(giro) * raio;
      const z = Math.sin(giro) * raio * FUNDO;
      const y = CY + yn * AY;
      const noRosto = z > 0.1 && Math.abs(x) < 0.64 && y > 0.62 && y < 1.6;
      if (noRosto || y < 0.16) continue;
      normal.set(x, (y - CY) * 1.15, z / (FUNDO * FUNDO)).normalize();
      molde.position.set(x, y, z).addScaledVector(normal, -0.03);
      molde.quaternion.setFromUnitVectors(paraCima, normal);
      molde.rotateX((sorte() - 0.5) * 1.0);
      molde.rotateZ((sorte() - 0.5) * 1.0);
      molde.scale.setScalar(0.65 + sorte() * 0.75);
      molde.updateMatrix();
      pelagem.setMatrixAt(postos++, molde.matrix);
    }
    pelagem.count = postos;
    corpo.add(pelagem);

    // topete: cinco mechas apontando para onde apontam no desenho
    const topete = new THREE.Group();
    topete.position.set(0, 1.48, 0);
    for (const [tx, ty, z, grossura] of [[-0.86, 1.74, 0.04, 0.24], [-0.5, 2.0, -0.08, 0.26], [-0.14, 2.16, 0.12, 0.3], [0.3, 2.12, 0, 0.3], [0.66, 1.94, 0.1, 0.26], [0.92, 1.62, -0.02, 0.22]]) {
      const base = new THREE.Vector3(tx * 0.55, -0.12, z * 0.5);
      const ponta = new THREE.Vector3(tx, ty - 1.48, z);
      const comprimento = ponta.distanceTo(base) + 0.25;
      const mecha = new THREE.ConeGeometry(grossura, comprimento, 18, 6);
      // curva a mecha um pouco para o lado, como cabelo
      const q = mecha.attributes.position;
      for (let i = 0; i < q.count; i++) {
        const k = (q.getY(i) + comprimento / 2) / comprimento;
        q.setX(i, q.getX(i) + Math.sin(k * 1.4) * 0.09 * Math.sign(tx || 1));
      }
      mecha.computeVertexNormals();
      const malhaDaMecha = new THREE.Mesh(mecha, pelo);
      malhaDaMecha.position.copy(base).lerp(ponta, 0.5).sub(ponta.clone().sub(base).normalize().multiplyScalar(0.12));
      malhaDaMecha.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ponta.clone().sub(base).normalize());
      malhaDaMecha.scale.z = 0.75;
      topete.add(malhaDaMecha);
    }
    corpo.add(topete);

    // braços: ombro como pivô, mão redonda na ponta
    const bracos = {};
    for (const lado of [-1, 1]) {
      const ombro = new THREE.Group();
      ombro.position.set(lado * 0.82, 0.98, 0.22);
      const membro = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.3, 8, 20), peloEscuro);
      membro.position.set(lado * 0.07, -0.28, 0);
      membro.rotation.z = lado * 0.22;
      membro.scale.z = 0.85;
      const mao = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 18), peloEscuro);
      mao.position.set(lado * 0.14, -0.6, 0.03);
      mao.scale.set(1, 1.05, 0.9);
      ombro.add(membro, mao);
      corpo.add(ombro);
      bracos[lado] = ombro;
    }

    // pés: ficam no chão, fora do grupo que gira
    const pes = {};
    for (const lado of [-1, 1]) {
      const pe = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), peloEscuro);
      pe.scale.set(0.27, 0.14, 0.34);
      pe.position.set(lado * 0.25, 0.12, 0.3);
      tudo.add(pe);
      pes[lado] = pe;
    }

    // rosto: uma placa colada na frente do corpo, com a expressão pintada
    const tela = document.createElement("canvas");
    tela.width = R.l * R.px;
    tela.height = R.a * R.px;
    const c = tela.getContext("2d");
    const pintura = new THREE.CanvasTexture(tela);
    pintura.colorSpace = THREE.SRGBColorSpace;
    pintura.anisotropy = 4;
    const placa = new THREE.PlaneGeometry(R.l / U, R.a / U, 48, 40);
    const centroX = (R.x0 + R.l / 2 - 115) / U;
    const centroY = (190 - (R.y0 + R.a / 2)) / U;
    placa.translate(centroX, centroY, 0);
    const pp = placa.attributes.position;
    for (let i = 0; i < pp.count; i++) pp.setZ(i, naFrente(pp.getX(i), pp.getY(i)) + 0.035);
    placa.computeVertexNormals();
    const cara = new THREE.Mesh(placa, new THREE.MeshStandardMaterial({ map: pintura, transparent: true, roughness: 0.5, depthWrite: false }));
    cara.renderOrder = 1;
    corpo.add(cara);

    function pintar(humor) {
      const r = ROSTO[humor] || ROSTO.feliz;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, tela.width, tela.height);
      c.setTransform(R.px, 0, 0, R.px, -R.x0 * R.px, -R.y0 * R.px);
      const forma = new Path2D(CARA);
      // espessura: a mesma forma, um pouco abaixo e mais escura
      c.save();
      c.translate(0, 3.2);
      c.fillStyle = "#8f887b";
      c.fill(forma);
      c.restore();
      const creme = c.createRadialGradient(100, 76, 4, 115, 95, 62);
      creme.addColorStop(0, "#ffffff");
      creme.addColorStop(0.55, "#f7f4ee");
      creme.addColorStop(1, "#d8d1c2");
      c.fillStyle = creme;
      c.fill(forma);
      c.save();
      c.clip(forma);
      const sombra = c.createLinearGradient(0, 52, 0, 98);
      sombra.addColorStop(0, "rgba(27,27,46,0.4)");
      sombra.addColorStop(1, "rgba(27,27,46,0)");
      c.fillStyle = sombra;
      c.fillRect(60, 52, 110, 46);
      for (const x of [80, 150]) {
        const rosa = c.createRadialGradient(x, 106, 0, x, 106, 13);
        rosa.addColorStop(0, "rgba(255,143,163,0.55)");
        rosa.addColorStop(1, "rgba(255,143,163,0)");
        c.fillStyle = rosa;
        c.fillRect(x - 14, 96, 28, 20);
      }
      c.restore();
      c.lineCap = "round";
      c.lineJoin = "round";
      c.strokeStyle = "#16161c";
      c.lineWidth = 5.6;
      for (const d of r.sobrancelhas || []) c.stroke(new Path2D(d));
      c.lineWidth = 4.2;
      for (const d of r.arcos || []) c.stroke(new Path2D(d));
      if (r.traco) c.stroke(new Path2D(r.traco));
      if (r.oval) {
        c.fillStyle = "#1a0f14";
        c.beginPath();
        c.ellipse(...r.oval, 0, 0, Math.PI * 2);
        c.fill();
      }
      if (r.boca) {
        const boca = new Path2D(r.boca);
        c.fillStyle = "#1a0f14";
        c.fill(boca);
        c.save();
        c.clip(boca);
        c.fillStyle = "#e2687c";
        c.beginPath();
        c.ellipse(...r.lingua, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#f6f3ec";
        c.fillRect(94, 98, 44, 15);
        c.restore();
      }
      pintura.needsUpdate = true;
    }

    // olhos: duas contas pretas polidas, que piscam
    const conta = new THREE.MeshPhysicalMaterial({ color: 0x08080c, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 });
    const reflexo = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const olhos = [];
    for (const lado of [-1, 1]) {
      const olho = new THREE.Group();
      const x = (lado * 17) / U;
      const y = (190 - 89) / U;
      olho.position.set(x, y, naFrente(x, y) + 0.05);
      const globo = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), conta);
      const luzinha = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), reflexo);
      const luzinha2 = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), reflexo);
      olho.add(globo, luzinha, luzinha2);
      corpo.add(olho);
      olhos.push({ olho, globo, luzinha, luzinha2, lado, x, y });
    }

    // sombra no chão
    const sombra = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9), new THREE.MeshBasicMaterial({ map: mancha("rgba(0,0,0,0.75)"), transparent: true, depthWrite: false }));
    sombra.rotation.x = -Math.PI / 2;
    sombra.position.y = 0.005;
    cena.add(sombra);
    const poca = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.3), new THREE.MeshBasicMaterial({ map: mancha("rgba(94,234,212,0.28)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    poca.rotation.x = -Math.PI / 2;
    cena.add(poca);

    let humor = "";
    const grau = Math.PI / 180;
    const DURA = 1.9;

    // enquadra de modo que o chão e a escala batam com o desenho vetorial que ele cobre
    vista.enquadrar = (alturaDoMundo, base) => {
      const d = alturaDoMundo / (2 * Math.tan((camera.fov * grau) / 2));
      camera.position.set(0, base + alturaDoMundo / 2, d);
      camera.lookAt(0, base + alturaDoMundo / 2, 0);
      camera.near = Math.max(0.1, d - 6);
      camera.far = d + 6;
      camera.updateProjectionMatrix();
    };

    return (t) => {
      if (m.humor !== humor) {
        humor = m.humor;
        pintar(humor);
        const r = ROSTO[humor] || ROSTO.feliz;
        olhos.forEach(({ olho, globo, luzinha, luzinha2 }) => {
          olho.visible = !!r.olho;
          if (!r.olho) return;
          const [rx, ry] = r.olho;
          globo.scale.set(rx / U, ry / U, 0.045);
          luzinha.position.set((-rx * 0.3) / U, (ry * 0.38) / U, 0.04);
          luzinha2.position.set((rx * 0.36) / U, (-ry * 0.3) / U, 0.04);
        });
      }
      const lx = m.olhar.x.x;
      const ly = m.olhar.y.x;
      const respira = Math.sin(t * 1.75 + m.fase) * (humor === "dormindo" ? 1.4 : 1);
      const w = THREE.MathUtils.clamp(m.vento.x, -1, 1);
      const q = m.squash.x + w * 0.035;
      const salto = m.pulo.y / U;

      // pulo com "squash & stretch", com o pé como pivô
      tudo.position.y = salto;
      tudo.scale.set(1 - q * 0.55, 1 + q, 1 - q * 0.55);
      // o corpo inteiro vira para onde ele olha: é aqui que o 3D aparece
      corpo.rotation.y = lx * 0.62;
      corpo.rotation.x = ly * 0.34 + w * 0.08;
      corpo.rotation.z = -lx * 0.05;
      corpo.scale.set(1 - respira * 0.009, 1 + respira * 0.018, 1 - respira * 0.009);

      topete.rotation.z = -(Math.sin(t * 1.3 + m.fase) * 1.6 - lx * 3 + m.topete.x) * grau * 1.4;
      topete.rotation.x = -w * 0.35;
      topete.scale.y = 1 - m.topete.x * 0.012 + w * 0.16;

      const ar = Math.min(1, m.pulo.y / 26);
      const sopro = Math.max(0, w) * 34 + Math.min(0, w) * 6;
      const balanco = Math.sin(t * 1.75 + m.fase - 0.6) * 2.5;
      const esq = balanco + ar * 28 - m.squash.x * 30 + sopro;
      let dir = -balanco - ar * 28 + m.squash.x * 30 - sopro;
      let frente = 0;
      const a = m.aceno.t;
      if (a >= 0) {
        const sobe = Math.min(1, a / 0.32);
        const desce = THREE.MathUtils.clamp((a - DURA + 0.42) / 0.42, 0, 1);
        const e = 1 - Math.pow(1 - sobe, 3) - desce * desce * (3 - 2 * desce);
        const vaiVem = Math.sin((a - 0.32) * 13) * 17 * THREE.MathUtils.clamp((a - 0.2) / 0.2, 0, 1);
        dir = dir * (1 - e) + e * (-148 + vaiVem);
        frente = e * 0.35;
      }
      bracos[-1].rotation.z = -esq * grau;
      bracos[1].rotation.z = -dir * grau;
      bracos[1].rotation.x = -frente;
      bracos[-1].rotation.x = Math.sin(t * 1.75 + m.fase) * 0.05;

      pes[-1].rotation.z = -ar * 8 * grau;
      pes[1].rotation.z = ar * 8 * grau;
      pes[-1].position.y = pes[1].position.y = 0.12 - ar * 0.04;

      let fecha = 0;
      if (m.piscar.t >= 0) {
        const k = m.piscar.t / 0.17;
        fecha = THREE.MathUtils.clamp(k < 0.4 ? k / 0.4 : 1 - (k - 0.4) / 0.6, 0, 1);
      }
      const abertura = 1 - fecha * 0.92 + (m.pulo.y > 2 ? 0.06 : 0) + Math.abs(w) * 0.08;
      for (const o of olhos) {
        // as pupilas correm um pouco na direção do olhar
        const x = o.x + lx * 0.035;
        const y = o.y - ly * 0.03;
        o.olho.position.set(x, y, naFrente(x, y) + 0.05);
        o.olho.scale.y = abertura;
        o.luzinha.visible = o.luzinha2.visible = abertura > 0.35;
      }

      const alto = Math.min(1, m.pulo.y / 70);
      sombra.scale.set(1 - alto * 0.45 - q * 0.5, 1 - alto * 0.3, 1);
      sombra.material.opacity = 1 - alto * 0.6;
    };
  }

  /* =========================================================
     NÚCLEO (stack): pedra escura facetada com anéis finos e pontos de luz em órbita
     ========================================================= */
  function nucleo(vista, glb) {
    const { cena, camera } = vista;
    camera.position.set(0, 0, 9);
    const g = new THREE.Group();
    g.add(glb); // pedra facetada com filetes de luz nas quinas e três anéis, cada um com o seu ponto
    const pedra = peca(glb, "pedra");
    const brasa = new THREE.Sprite(new THREE.SpriteMaterial({ map: mancha("rgba(150,120,255,0.55)"), transparent: true, depthWrite: false }));
    brasa.scale.setScalar(4.2);
    g.add(brasa);
    const aneis = [0, 1, 2].map((i) => {
      const anel = peca(glb, `anel_${i}`);
      anel.rotation.set(1.2 + i * 0.5, i * 0.9, 0);
      return anel;
    });
    cena.add(g);
    return (t) => {
      pedra.rotation.y = t * 0.25;
      pedra.rotation.x = Math.sin(t * 0.3) * 0.3;
      aneis.forEach((anel, i) => (anel.rotation.z = t * (0.5 + i * 0.22) * (i % 2 ? -1 : 1)));
      g.rotation.x = vista.py * 0.3;
      g.rotation.y = vista.px * 0.4;
      g.position.y = Math.sin(t * 0.8) * 0.1;
      brasa.material.opacity = 0.55 + Math.sin(t * 1.6) * 0.2 + (vista.dentro ? 0.25 : 0);
    };
  }

  /** Tom escuro: tira cor e luz dos materiais para os modelos não brigarem com o fundo do site. */
  function escurecer(cena) {
    const hsl = { h: 0, s: 0, l: 0 };
    const vistos = new Set();
    cena.traverse((o) => {
      const m = o.material;
      if (!m || !m.isMeshStandardMaterial || vistos.has(m) || m.userData.corViva) return;
      vistos.add(m);
      m.color.getHSL(hsl);
      m.color.setHSL(hsl.h, hsl.s * 0.42, Math.min(hsl.l * 0.62, 0.5));
      if (!m.transparent) m.metalness = Math.max(m.metalness, 0.4);
      if (m.emissiveIntensity > 0 && m.emissive) {
        m.emissive.getHSL(hsl);
        m.emissive.setHSL(hsl.h, hsl.s * 0.8, hsl.l);
      }
    });
    cena.environmentIntensity = 0.4;
  }

  /* ---------- monta as vistas ---------- */
  const MODELOS = { foguete, satelite, nucleo, predio, "casa-solar": casaSolar, lampada, caixas, frasco, medalha };

  function montarLugar(lugar, montar, semTomEscuro) {
    const canvas = document.createElement("canvas");
    canvas.className = "modelo3d";
    canvas.setAttribute("aria-hidden", "true");
    // se a montagem quebrar no meio, nada fica para trás: a vista só entra na lista depois de pronta
    const vista = criarVista(canvas, montar);
    if (!semTomEscuro) escurecer(vista.cena);
    lugar.appendChild(canvas);
    // quem reage ao passar do mouse é o cartão em volta, quando houver
    const area = lugar.closest("[data-modelo-area]") || lugar;
    area.addEventListener("pointerenter", () => (vista.dentro = true));
    area.addEventListener("pointerleave", () => (vista.dentro = false));
    if (area.matches(":hover")) vista.dentro = true;
    lugar.classList.add("is-pronto");
  }
  // Reserva: se o GLB de um modelo não vier ou vier quebrado, entra o modelo feito em código
  // (cena3d-reserva.js), só para aquele lugar. O arquivo é pedido uma vez, e só nesse caso.
  let reserva;
  const modelosDeReserva = () =>
    (reserva ||= import("./cena3d-reserva.js").then((m) => m.default({ mat, brilho, malha, mancha, vento: () => vento, AGUA, VIOLETA })));
  // cada arquivo só é pedido quando o lugar dele chega perto da tela
  const espera = new IntersectionObserver(
    (entradas) =>
      entradas.forEach((e) => {
        if (!e.isIntersecting) return;
        espera.unobserve(e.target);
        const lugar = e.target;
        const nome = lugar.dataset.modelo;
        carregar(nome)
          .then((glb) => montarLugar(lugar, (v) => MODELOS[nome](v, glb), nome === "nucleo"))
          .catch(() => modelosDeReserva().then((feitos) => montarLugar(lugar, feitos[nome], nome === "nucleo")))
          .catch(() => {}); // sem GLB e sem reserva: o lugar fica vazio, como acontece sem WebGL
      }),
    { rootMargin: "900px" },
  );
  document.querySelectorAll("[data-modelo]").forEach((lugar) => {
    if (MODELOS[lugar.dataset.modelo]) espera.observe(lugar);
  });

  // o mascote 3D cobre o desenho vetorial onde ele é grande o bastante para valer a pena
  const instancias = window.Mascote?.instancias;
  // com menos movimento o desenho vetorial fica: ele já sabe ficar parado
  if (instancias && !reduzido) {
    const SOBRA = { lados: 0.3, cima: 0.85, baixo: 0.12 };
    instancias.forEach((m) => {
      const svg = m.svg;
      const dono = svg.parentElement;
      if (!dono || Number(svg.getAttribute("width")) < 90) return;
      if (getComputedStyle(dono).position === "static") dono.style.position = "relative";
      const canvas = document.createElement("canvas");
      canvas.className = "mascote3d";
      canvas.setAttribute("aria-hidden", "true");
      dono.appendChild(canvas);
      const vista = criarVista(canvas, (v) => mascote(v, m), 20);
      const ajustar = () => {
        const s = svg.getBoundingClientRect();
        const d = dono.getBoundingClientRect();
        if (!s.width) return;
        const largura = s.width * (1 + SOBRA.lados * 2);
        const altura = s.height * (1 + SOBRA.cima + SOBRA.baixo);
        canvas.style.width = `${largura}px`;
        canvas.style.height = `${altura}px`;
        canvas.style.left = `${s.left - d.left - s.width * SOBRA.lados}px`;
        canvas.style.top = `${s.top - d.top - s.height * SOBRA.cima}px`;
        // o viewBox do desenho vai de y = 14 a 196, com o chão em 190
        const porPixel = 182 / U / s.height;
        vista.enquadrar(altura * porPixel, -6 / U - s.height * SOBRA.baixo * porPixel);
        vista.sujo = true;
      };
      ajustar();
      new ResizeObserver(ajustar).observe(dono);
      addEventListener("resize", ajustar);
      svg.classList.add("is-3d");
    });
  }

  /* ---------- um quadro: desenha cada vista que está na tela ---------- */
  let antes = performance.now();
  function quadro() {
    const agora = performance.now();
    const dt = Math.min(1 / 20, (agora - antes) / 1000);
    antes = agora;
    vento *= Math.pow(0.02, dt);
    if (document.hidden) return;
    const t = agora / 1000;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    for (const v of vistas) {
      if (!v.naTela || (reduzido && !v.sujo)) continue;
      const larguraCss = v.canvas.clientWidth;
      const alturaCss = v.canvas.clientHeight;
      if (!larguraCss || !alturaCss) continue;
      const escala = Math.min(dpr, AREA / larguraCss, AREA / alturaCss);
      const l = Math.round(larguraCss * escala);
      const a = Math.round(alturaCss * escala);
      if (v.canvas.width !== l || v.canvas.height !== a) {
        v.canvas.width = l;
        v.canvas.height = a;
        v.camera.aspect = l / a;
        v.camera.updateProjectionMatrix();
      }
      // posição do ponteiro em relação ao centro da vista, de -1 a 1
      const r = v.canvas.getBoundingClientRect();
      v.px = THREE.MathUtils.clamp((ponteiro.x - (r.left + r.width / 2)) / innerWidth, -1, 1);
      v.py = THREE.MathUtils.clamp((ponteiro.y - (r.top + r.height / 2)) / innerHeight, -1, 1);
      v.passo?.(reduzido ? 2 : t, reduzido ? 0 : dt);
      motor.setViewport(0, 0, l, a);
      motor.setScissor(0, 0, l, a);
      motor.clear();
      motor.render(v.cena, v.camera);
      v.ctx.clearRect(0, 0, l, a);
      v.ctx.drawImage(motor.domElement, 0, AREA - a, l, a, 0, 0, l, a);
      v.sujo = false;
    }
  }
  // no mesmo relógio do GSAP e do scroll suave, para o modelo não atrasar em relação à página
  if (window.gsap) window.gsap.ticker.add(quadro);
  else {
    const laco = () => {
      quadro();
      requestAnimationFrame(laco);
    };
    requestAnimationFrame(laco);
  }
  document.documentElement.classList.add("tem-3d");
}

iniciar();

/* =========================================================
   Modelos 3D de reserva, feitos em código com formas simples do Three.js.

   O caminho normal usa os arquivos do Blender (modelos/*.glb, ver cena3d.js).
   Este arquivo só é baixado quando um deles não vem (rede, 404, arquivo
   inválido ou sem um nó esperado): aí aquele modelo, e só ele, é montado aqui,
   com as mesmas animações (janelas que acendem, feixe das caixas, sol e placas,
   lâmpada, argola do frasco, anéis do núcleo, chama do foguete).
   São os modelos que o site usava antes dos GLB.

   O cena3d.js entrega as ferramentas que os dois lados usam (materiais, malha,
   mancha de luz, cores do site e a leitura do vento do scroll).
   ========================================================= */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export default function modelosDeReserva({ mat, brilho, malha, mancha, vento, AGUA, VIOLETA }) {
  const torno = (pontos, segmentos = 40) =>
    new THREE.LatheGeometry(new THREE.SplineCurve(pontos.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(36), segmentos);

  /* =========================================================
     FOGUETE: dá voltas em torno do planeta do início, com o mascote na janela
     ========================================================= */
  function foguete(vista) {
    const { cena, camera } = vista;
    camera.position.set(0, 0, 12);
    const nave = new THREE.Group();
    const esmalte = mat(0xf4f1ea, 0.3, 0.1);
    const agua = mat(AGUA, 0.35, 0.2);
    const escuro = mat(0x16161d, 0.4, 0.7);

    const casco = [
      [0.001, 1.6], [0.1, 1.5], [0.24, 1.25], [0.36, 0.9], [0.43, 0.45], [0.45, 0], [0.43, -0.45], [0.36, -0.85], [0.3, -1],
    ];
    const corpo = new THREE.Mesh(torno(casco), esmalte);
    // a ponta tem a cor do site: a mesma curva, só do alto
    const ponta = new THREE.Mesh(torno([[0.001, 1.605], [0.102, 1.505], [0.244, 1.255], [0.3, 1.1], [0.325, 1.02]]), agua);
    const faixa = malha(new THREE.TorusGeometry(0.452, 0.028, 10, 48), agua, 0, -0.05, 0);
    faixa.rotation.x = Math.PI / 2;
    const bocal = malha(new THREE.CylinderGeometry(0.2, 0.3, 0.26, 28, 1, true), escuro, 0, -1.12, 0);
    bocal.material.side = THREE.DoubleSide;
    nave.add(corpo, ponta, faixa, bocal);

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
    const vidro = malha(new THREE.CircleGeometry(0.2, 32), new THREE.MeshStandardMaterial({ map: rosto, roughness: 0.15, metalness: 0.1 }), 0, 0.55, 0.415);
    vidro.rotation.x = -0.12;
    const aro = malha(new THREE.TorusGeometry(0.21, 0.04, 12, 40), escuro, 0, 0.55, 0.42);
    aro.rotation.x = -0.12;
    nave.add(vidro, aro);

    // três aletas
    const perfil = new THREE.Shape();
    perfil.moveTo(0, 0.5);
    perfil.quadraticCurveTo(0.5, 0.1, 0.56, -0.62);
    perfil.lineTo(0.2, -0.42);
    perfil.lineTo(0, -0.42);
    const aleta = new THREE.ExtrudeGeometry(perfil, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3 });
    aleta.translate(0.34, -0.55, -0.03);
    for (let i = 0; i < 3; i++) {
      const a = new THREE.Mesh(aleta, agua);
      a.rotation.y = (i / 3) * Math.PI * 2 + Math.PI / 2;
      nave.add(a);
    }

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
      const pressa = Math.abs(vento());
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
  function satelite(vista) {
    const { cena, camera } = vista;
    camera.position.set(0, 0, 12);
    const g = new THREE.Group();
    const ouro = mat(0xd9b872, 0.32, 0.9);
    const cinza = mat(0x2a2a35, 0.45, 0.8);
    g.add(new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.9, 1.2, 4, 0.08), ouro));
    g.add(malha(new RoundedBoxGeometry(0.96, 0.2, 1.26, 3, 0.04), cinza, 0, 0, 0));

    const tela = document.createElement("canvas");
    tela.width = 256;
    tela.height = 128;
    const c = tela.getContext("2d");
    c.fillStyle = "#0b1730";
    c.fillRect(0, 0, 256, 128);
    for (let x = 0; x < 8; x++)
      for (let y = 0; y < 4; y++) {
        c.fillStyle = (x + y) % 2 ? "#12305c" : "#0f2850";
        c.fillRect(x * 32 + 2, y * 32 + 2, 28, 28);
      }
    c.strokeStyle = "rgba(94,234,212,0.55)";
    c.lineWidth = 1.5;
    for (let x = 0; x <= 8; x++) c.strokeRect(x * 32, 0, 0.01, 128);
    for (let y = 0; y <= 4; y++) c.strokeRect(0, y * 32, 256, 0.01);
    const celulas = new THREE.CanvasTexture(tela);
    celulas.colorSpace = THREE.SRGBColorSpace;
    const painelMat = new THREE.MeshStandardMaterial({ map: celulas, roughness: 0.25, metalness: 0.6, emissive: 0x0b2a4a, emissiveIntensity: 0.6 });
    const asas = [];
    for (const lado of [-1, 1]) {
      const asa = new THREE.Group();
      asa.position.x = lado * 0.5;
      asa.add(malha(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 10).rotateZ(Math.PI / 2), cinza, lado * 0.25, 0, 0));
      asa.add(malha(new THREE.BoxGeometry(1.9, 0.03, 0.85), painelMat, lado * 1.45, 0, 0));
      asa.add(malha(new THREE.BoxGeometry(1.94, 0.02, 0.89), cinza, lado * 1.45, -0.02, 0));
      asas.push(asa);
      g.add(asa);
    }
    // antena parabólica na frente
    const prato = new THREE.Mesh(torno([[0.001, 0], [0.2, 0.03], [0.4, 0.12], [0.55, 0.28]]), mat(0xf4f1ea, 0.35, 0.2, { side: THREE.DoubleSide }));
    prato.rotation.x = Math.PI / 2;
    prato.position.z = 0.62;
    g.add(prato, malha(new THREE.CylinderGeometry(0.015, 0.015, 0.4, 8).rotateX(Math.PI / 2), cinza, 0, 0, 0.84));
    g.add(malha(new THREE.SphereGeometry(0.05, 12, 10), ouro, 0, 0, 1.04));
    // mastro com a luz
    g.add(malha(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 8), cinza, 0.25, 0.8, -0.3));
    const luz = brilho(AGUA, 2);
    g.add(malha(new THREE.SphereGeometry(0.05, 12, 10), luz, 0.25, 1.17, -0.3));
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
  function predio(vista) {
    const { cena, camera } = vista;
    camera.position.set(0, 0.7, 8.3);
    camera.lookAt(0, 0.4, 0);
    const g = new THREE.Group();
    const reboco = mat(0xf4f3ee, 0.75);
    const zinco = mat(0x2a323b, 0.5, 0.3);
    g.add(malha(new RoundedBoxGeometry(1.7, 2.6, 1.15, 3, 0.04), reboco, 0, 0.35, 0));
    g.add(malha(new THREE.BoxGeometry(1.8, 0.07, 1.25), zinco, 0, 1.68, 0));
    g.add(malha(new THREE.BoxGeometry(0.6, 0.22, 0.5), reboco, 0.3, 1.82, -0.1));
    const janelas = [];
    const vidroApagado = 0x1b2836;
    for (let andar = 0; andar < 6; andar++) {
      const y = -0.72 + andar * 0.41;
      // sacada do lado direito, com guarda-corpo
      g.add(malha(new THREE.BoxGeometry(0.86, 0.035, 0.26), reboco, 0.38, y - 0.14, 0.68));
      g.add(malha(new THREE.BoxGeometry(0.86, 0.11, 0.015), mat(0xbfd3dc, 0.1, 0.2, { transparent: true, opacity: 0.45 }), 0.38, y - 0.07, 0.8));
      for (const [x, largura] of [[-0.55, 0.3], [0.2, 0.36], [0.6, 0.28]]) {
        const m = new THREE.MeshStandardMaterial({ color: vidroApagado, emissive: 0xf2a93b, emissiveIntensity: 0, roughness: 0.2, metalness: 0.3 });
        g.add(malha(new THREE.BoxGeometry(largura, 0.26, 0.02), m, x, y, 0.58));
        janelas.push({ m, alvo: 0, agora: 0 });
      }
      for (const z of [-0.25, 0.25]) {
        const m = new THREE.MeshStandardMaterial({ color: vidroApagado, emissive: 0xf2a93b, emissiveIntensity: 0, roughness: 0.2, metalness: 0.3 });
        g.add(malha(new THREE.BoxGeometry(0.02, 0.26, 0.26), m, -0.855, y, z));
        janelas.push({ m, alvo: 0, agora: 0 });
      }
    }
    // térreo, jardim e árvores
    g.add(malha(new THREE.BoxGeometry(0.5, 0.3, 0.3), zinco, -0.1, -0.83, 0.62));
    g.add(malha(new THREE.CylinderGeometry(1.75, 1.75, 0.1, 48), mat(0x1d3a29, 0.9), 0, -1.0, 0));
    const folha = mat(0x2b5a3c, 0.85);
    for (const [x, z, porte] of [[-1.25, 0.6, 1], [1.2, 0.85, 0.8], [1.3, -0.5, 1.1]]) {
      g.add(malha(new THREE.CylinderGeometry(0.03, 0.045, 0.4 * porte, 8), mat(0x5b4636, 0.9), x, -0.95 + 0.2 * porte, z));
      g.add(malha(new THREE.IcosahedronGeometry(0.26 * porte, 1), folha, x, -0.95 + 0.5 * porte, z));
    }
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
  function casaSolar(vista) {
    const { cena, camera } = vista;
    camera.position.set(0, 1.0, 8);
    camera.lookAt(0, 0.15, 0);
    const g = new THREE.Group();
    const parede = mat(0xf2efe8, 0.8);
    g.add(malha(new THREE.BoxGeometry(2.1, 0.95, 1.4), parede, 0, -0.25, 0));
    // telhado de duas águas
    const empena = new THREE.Shape();
    empena.moveTo(-0.85, 0);
    empena.lineTo(0, 0.62);
    empena.lineTo(0.85, 0);
    const telhado = new THREE.ExtrudeGeometry(empena, { depth: 2.3, bevelEnabled: false });
    telhado.rotateY(Math.PI / 2);
    telhado.translate(-1.15, 0.22, 0);
    g.add(new THREE.Mesh(telhado, mat(0x2b2a3f, 0.6, 0.1)));
    // placas na água da frente
    const inclinacao = Math.atan2(0.62, 0.85);
    const placaMat = new THREE.MeshStandardMaterial({ color: 0x1f3a8a, roughness: 0.18, metalness: 0.7, emissive: 0x3b6cff, emissiveIntensity: 0.2 });
    const placas = new THREE.Group();
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++) placas.add(malha(new THREE.BoxGeometry(0.4, 0.025, 0.36), placaMat, -0.66 + i * 0.44, 0, -0.2 + j * 0.4));
    placas.rotation.x = inclinacao;
    placas.position.set(0, 0.56, 0.43);
    g.add(placas);
    g.add(malha(new THREE.BoxGeometry(0.3, 0.55, 0.03), mat(0xc96a2b, 0.6), 0.25, -0.45, 0.71));
    const vidro = mat(0x9fd4f2, 0.15, 0.3, { emissive: 0xffd27a, emissiveIntensity: 0.35 });
    g.add(malha(new THREE.BoxGeometry(0.5, 0.36, 0.03), vidro, -0.5, -0.2, 0.71), malha(new THREE.BoxGeometry(0.34, 0.3, 0.03), vidro, 0.75, -0.2, 0.71));
    g.add(malha(new THREE.CylinderGeometry(1.9, 1.9, 0.1, 48), mat(0x2f6b3c, 0.9), 0, -0.77, 0));
    for (const [x, z] of [[-1.35, 0.7], [1.4, 0.5], [-1.2, -0.7]]) {
      g.add(malha(new THREE.CylinderGeometry(0.035, 0.05, 0.36, 8), mat(0x5b4636, 0.9), x, -0.55, z));
      g.add(malha(new THREE.IcosahedronGeometry(0.28, 1), mat(0x3f8a4d, 0.85), x, -0.2, z));
    }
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
  function lampada(vista) {
    const { cena, camera } = vista;
    camera.position.set(0, 0.1, 7.2);
    const g = new THREE.Group();
    const bulbo = new THREE.Mesh(
      torno([[0.001, 1.25], [0.45, 1.16], [0.8, 0.85], [0.92, 0.42], [0.82, -0.02], [0.55, -0.4], [0.38, -0.66], [0.36, -0.8]]),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1 }),
    );
    bulbo.renderOrder = 2;
    const rosca = mat(0xb9bcc6, 0.3, 0.95);
    g.add(malha(new THREE.CylinderGeometry(0.37, 0.33, 0.5, 28), rosca, 0, -1.04, 0));
    for (let i = 0; i < 4; i++) {
      const fio = malha(new THREE.TorusGeometry(0.365 - i * 0.008, 0.035, 8, 32), rosca, 0, -0.87 - i * 0.115, 0);
      fio.rotation.x = Math.PI / 2 + 0.08;
      g.add(fio);
    }
    g.add(malha(new THREE.SphereGeometry(0.16, 16, 12), mat(0x16161d, 0.5, 0.6), 0, -1.32, 0));
    // filamento
    const curva = new THREE.CatmullRomCurve3(
      [[-0.16, -0.7], [-0.2, -0.05], [-0.3, 0.35], [-0.15, 0.25], [0, 0.45], [0.15, 0.25], [0.3, 0.35], [0.2, -0.05], [0.16, -0.7]].map(([x, y]) => new THREE.Vector3(x, y, 0)),
    );
    const filamento = brilho(0xffc21c, 2);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curva, 80, 0.025, 8), filamento));
    const clarao = new THREE.Sprite(new THREE.SpriteMaterial({ map: mancha("rgba(255,205,70,0.95)"), blending: THREE.AdditiveBlending, depthWrite: false }));
    clarao.position.y = 0.3;
    const luz = new THREE.PointLight(0xffc21c, 0, 6);
    luz.position.y = 0.3;
    g.add(bulbo, clarao, luz);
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
  function caixas(vista) {
    const { cena, camera } = vista;
    camera.position.set(0, 0.9, 8.4);
    camera.lookAt(0, 0.1, 0);
    const g = new THREE.Group();
    const papelao = mat(0xc99a62, 0.85);
    const papelaoClaro = mat(0xd9b07c, 0.85);
    const fita = mat(0xf1e6d2, 0.6);
    const tinta = mat(0x2a2118, 0.7);
    const caixa = (l, a, p, material = papelao) => {
      const c = new THREE.Group();
      c.add(malha(new RoundedBoxGeometry(l, a, p, 2, 0.03), material));
      c.add(malha(new THREE.BoxGeometry(l * 0.2, 0.012, p + 0.012), fita, 0, a / 2, 0)); // fita por cima
      c.add(malha(new THREE.BoxGeometry(l * 0.2, a * 0.3, 0.012), fita, 0, a * 0.35, p / 2)); // e descendo na frente
      // etiqueta com código de barras
      c.add(malha(new THREE.BoxGeometry(l * 0.34, a * 0.3, 0.012), fita, l * 0.24, -a * 0.18, p / 2));
      for (let i = 0; i < 6; i++) {
        c.add(malha(new THREE.BoxGeometry(i % 2 ? 0.012 : 0.022, a * 0.2, 0.014), tinta, l * 0.24 - l * 0.12 + i * l * 0.048, -a * 0.18, p / 2 + 0.004));
      }
      return c;
    };
    const baseA = caixa(1.25, 0.95, 1.05);
    baseA.position.set(-0.7, -0.75, 0);
    baseA.rotation.y = 0.12;
    const baseB = caixa(1.1, 0.8, 1, papelaoClaro);
    baseB.position.set(0.62, -0.825, 0.1);
    baseB.rotation.y = -0.2;
    const meio = caixa(1, 0.7, 0.9, papelaoClaro);
    meio.position.set(-0.45, 0.08, 0.02);
    meio.rotation.y = -0.1;
    const chegando = caixa(0.8, 0.6, 0.75);
    chegando.rotation.y = 0.25;
    // palete
    const madeira = mat(0x8a6238, 0.9);
    for (const x of [-1.1, 0, 1.1]) g.add(malha(new THREE.BoxGeometry(0.22, 0.12, 1.5), madeira, x, -1.35, 0));
    for (const z of [-0.6, 0, 0.6]) g.add(malha(new THREE.BoxGeometry(2.7, 0.06, 0.3), madeira, 0, -1.26, z));
    // feixe do leitor
    const feixe = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.018, 0.018), brilho(0xff5a3c, 2.6));
    feixe.position.z = 0.62;
    const clarao = new THREE.Sprite(new THREE.SpriteMaterial({ map: mancha("rgba(255,110,70,0.8)"), blending: THREE.AdditiveBlending, depthWrite: false }));
    clarao.scale.set(3.4, 0.5, 1);
    clarao.position.z = 0.7;
    g.add(baseA, baseB, meio, chegando, feixe, clarao);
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
     FRASCO (B.stories): perfume lapidado, com a argola no gargalo e brilhos em volta
     ========================================================= */
  function frasco(vista) {
    const { cena, camera } = vista;
    camera.position.set(0, 0.5, 8.4);
    camera.lookAt(0, 0, 0);
    const g = new THREE.Group();
    // o tom escuro do site tira a cor dos materiais; o dourado e o âmbar vêm da luz própria (emissive)
    const ouro = mat(0x9a7020, 0.4, 0.25, { emissive: 0x7a4c08, emissiveIntensity: 0.3 });
    // corpo de vidro: perfil torneado com poucos lados, para as faces ficarem retas como num lapidado
    const perfil = [[0.02, -1.45], [0.5, -1.4], [1.18, -0.35], [1.3, 0.05], [0.95, 0.75], [0.36, 1.05], [0.34, 1.2]].map(([x, y]) => new THREE.Vector2(x, y));
    const vidro = new THREE.MeshPhysicalMaterial({ color: 0xffd9a0, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.14, depthWrite: false, flatShading: true });
    g.add(malha(new THREE.LatheGeometry(perfil, 8), vidro));
    // o perfume, um pouco menor que o vidro e sem chegar ao gargalo
    const liquido = [[0.02, -1.32], [0.44, -1.28], [1.04, -0.32], [1.14, 0.02], [0.9, 0.5], [0.02, 0.5]].map(([x, y]) => new THREE.Vector2(x, y));
    g.add(malha(new THREE.LatheGeometry(liquido, 8), mat(0x4a2203, 0.45, 0, { emissive: 0xa04a04, emissiveIntensity: 0.42, flatShading: true })));
    // gargalo, colar e tampa dourados
    g.add(malha(new THREE.CylinderGeometry(0.4, 0.4, 0.14, 32), ouro, 0, 1.24, 0));
    g.add(malha(new THREE.CylinderGeometry(0.46, 0.46, 0.95, 40), ouro, 0, 1.8, 0));
    // argola pendurada no gargalo
    const argola = new THREE.Group();
    argola.add(malha(new THREE.TorusGeometry(0.3, 0.045, 12, 40), ouro, 0, -0.62, 0));
    argola.add(malha(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), ouro, 0, -0.16, 0));
    argola.children[0].scale.set(0.72, 1, 1);
    argola.position.set(0, 1.18, 0.5);
    g.add(argola);
    // pedestal
    g.add(malha(new THREE.CylinderGeometry(1.35, 1.45, 0.12, 48), mat(0x5a1f2a, 0.5), 0, -1.56, 0));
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
    g.scale.setScalar(0.86);
    cena.add(g);

    return (t) => {
      g.rotation.y = t * (vista.dentro ? 0.9 : 0.45) + vista.px * 0.8;
      g.rotation.x = 0.05 + vista.py * 0.2;
      g.position.y = 0.05 + Math.sin(t * 0.9) * 0.06;
      argola.rotation.z = Math.sin(t * 1.4) * 0.16;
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
  function medalha(vista) {
    const { cena, camera } = vista;
    camera.position.set(0, 0, 8);
    const g = new THREE.Group();
    const ouro = mat(0xe3bf6a, 0.25, 1);
    const disco = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.12, 64).rotateX(Math.PI / 2), ouro);
    const borda = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.07, 14, 64), ouro);
    const estrela = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.26 : 0.6;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      estrela[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
    }
    const relevo = new THREE.ExtrudeGeometry(estrela, { depth: 0.2, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 });
    relevo.translate(0, 0, -0.1);
    g.add(disco, borda, new THREE.Mesh(relevo, mat(0xfff0c2, 0.2, 1)));
    // fita em V
    for (const [lado, cor] of [[-1, AGUA], [1, VIOLETA]]) {
      const fita = malha(new THREE.BoxGeometry(0.42, 1.5, 0.04), mat(cor, 0.6), lado * 0.34, 1.55, -0.02);
      fita.rotation.z = lado * 0.42;
      g.add(fita);
    }
    g.position.y = -0.45;
    cena.add(g);
    return (t, dt) => {
      // com movimento reduzido o quadro é um só: a medalha fica quase de frente, não de perfil
      g.rotation.y = (dt === 0 ? 0.4 : t * 0.9) + vista.px * 0.8;
      g.rotation.z = Math.sin(t * 1.1) * 0.08;
      g.position.y = -0.45 + Math.sin(t * 1.3) * 0.06;
    };
  }

  /* =========================================================
     NÚCLEO (stack): pedra escura facetada com anéis finos e pontos de luz em órbita
     ========================================================= */
  function nucleo(vista) {
    const { cena, camera } = vista;
    camera.position.set(0, 0, 9);
    const g = new THREE.Group();
    const pedra = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.15, 1),
      new THREE.MeshStandardMaterial({ color: 0x15151e, roughness: 0.28, metalness: 0.9, flatShading: true }),
    );
    const arestas = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.19, 1)),
      new THREE.LineBasicMaterial({ color: VIOLETA, transparent: true, opacity: 0.35 }),
    );
    g.add(pedra, arestas);
    const brasa = new THREE.Sprite(new THREE.SpriteMaterial({ map: mancha("rgba(150,120,255,0.55)"), transparent: true, depthWrite: false }));
    brasa.scale.setScalar(4.2);
    g.add(brasa);
    const aneis = [1.75, 2.15, 2.6].map((raio, i) => {
      const anel = new THREE.Group();
      anel.add(new THREE.Mesh(new THREE.TorusGeometry(raio, 0.012, 8, 120), mat(0x8f93b8, 0.4, 0.9)));
      const ponto = malha(new THREE.SphereGeometry(0.075, 16, 12), brilho(i === 1 ? AGUA : VIOLETA, 2.4), raio, 0, 0);
      anel.add(ponto);
      anel.rotation.set(1.2 + i * 0.5, i * 0.9, 0);
      g.add(anel);
      return anel;
    });
    cena.add(g);
    return (t) => {
      pedra.rotation.y = arestas.rotation.y = t * 0.25;
      pedra.rotation.x = arestas.rotation.x = Math.sin(t * 0.3) * 0.3;
      aneis.forEach((anel, i) => (anel.rotation.z = t * (0.5 + i * 0.22) * (i % 2 ? -1 : 1)));
      g.rotation.x = vista.py * 0.3;
      g.rotation.y = vista.px * 0.4;
      g.position.y = Math.sin(t * 0.8) * 0.1;
      brasa.material.opacity = 0.55 + Math.sin(t * 1.6) * 0.2 + (vista.dentro ? 0.25 : 0);
    };
  }


  return { foguete, satelite, nucleo, predio, "casa-solar": casaSolar, lampada, caixas, frasco, medalha };
}

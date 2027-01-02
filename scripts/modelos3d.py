# =========================================================
#  Modelos 3D do portfólio, feitos no Blender e gravados em GLB.
#
#  Para regerar todos (na raiz do projeto):
#      blender -b -P scripts/modelos3d.py
#  Só alguns:
#      blender -b -P scripts/modelos3d.py -- --so frasco,caixas
#
#  Sai um arquivo por modelo em modelos/<nome>.glb (sem Draco, sem textura).
#  No fim cada arquivo é regravado com normais e cores em inteiros, para pesar
#  menos (o total fica perto de 1,2 MB).
#  O cena3d.js carrega cada um quando o lugar dele chega perto da tela e cuida
#  do que se mexe: luzes, clarões, chamas, janelas que acendem. As peças que o
#  site anima saem como nós com nome fixo (ex.: "medalhao", "chegando",
#  "janela_07", "anel_1") e os materiais que ele troca ou acende também têm
#  nome fixo (ex.: "vidro", "liquido", "placa", "filamento", "luz").
#
#  Convenções:
#  - As medidas são as mesmas do Three.js: Y para cima, Z para a frente. O
#    arquivo é exportado sem a troca de eixos do Blender (export_yup=False),
#    então o que está escrito aqui é o que chega ao site.
#  - Cantos: chanfro de verdade na malha + normais pesadas pela área da face,
#    que é o que faz a quina pegar luz sem arredondar as faces planas.
#  - Sombra de contato: oclusão de ambiente calculada por raios e guardada na
#    cor de cada vértice (o Three multiplica pela cor do material).
#
#  Feito com o Blender 5.3. A API muda entre versões: se algo quebrar, o erro
#  aparece no terminal.
# =========================================================
import math
import os
import sys
from math import cos, pi, radians, sin, tau

import json
import struct

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "modelos")

AGUA = 0x5EEAD4  # o verde-água do site
VIOLETA = 0x818CF8


# ---------------------------------------------------------
#  Materiais
# ---------------------------------------------------------
def _linear(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def cor(hexa):
    """Cor 0xRRGGBB (sRGB, como no CSS) no espaço linear que o Blender usa."""
    return (_linear((hexa >> 16) & 255), _linear((hexa >> 8) & 255), _linear(hexa & 255), 1.0)


def material(nome, hexa, rugosidade=0.5, metal=0.0, emissao=None, forca=1.0, alfa=1.0):
    m = bpy.data.materials.get(nome)
    if m:
        return m
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = cor(hexa)
    b.inputs["Roughness"].default_value = rugosidade
    b.inputs["Metallic"].default_value = metal
    if emissao is not None:
        b.inputs["Emission Color"].default_value = cor(emissao)
        b.inputs["Emission Strength"].default_value = forca
    if alfa < 1:
        b.inputs["Alpha"].default_value = alfa
    return m


# ---------------------------------------------------------
#  Curvas
# ---------------------------------------------------------
def curva(pontos, passos=8, antes=None):
    """Passa uma curva suave (Catmull-Rom) pelos pontos; serve para 2D e 3D.
    antes: ponto imaginário antes do primeiro, para acertar a direção da saída."""
    pts = [Vector(p) for p in pontos]
    n = len(pts)
    saida = []
    for i in range(n - 1):
        p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, n - 1)]
        if i == 0 and antes is not None:
            p0 = Vector(antes)
        for k in range(passos):
            t = k / passos
            saida.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    saida.append(pts[-1])
    return [tuple(p) for p in saida]


def cortar(perfil, y):
    """Divide um perfil (de cima para baixo) na altura y; devolve (acima, abaixo)."""
    for i in range(len(perfil) - 1):
        (r0, y0), (r1, y1) = perfil[i], perfil[i + 1]
        if y0 >= y >= y1 and y0 != y1:
            k = (y0 - y) / (y0 - y1)
            meio = (r0 + (r1 - r0) * k, y)
            return perfil[: i + 1] + [meio], [meio] + perfil[i + 1 :]
    raise ValueError("altura fora do perfil")


def rot(rx=0.0, ry=0.0, rz=0.0):
    """Mesma ordem do Three.js (XYZ): Rx · Ry · Rz."""
    return Matrix.Rotation(rx, 4, "X") @ Matrix.Rotation(ry, 4, "Y") @ Matrix.Rotation(rz, 4, "Z")


def mover(x=0.0, y=0.0, z=0.0):
    return Matrix.Translation((x, y, z))


# ---------------------------------------------------------
#  Peça: um nó do GLB, montado de várias formas simples
# ---------------------------------------------------------
PECAS = []


class Peca:
    def __init__(self, nome, pai=None, pos=(0, 0, 0), angulo=50, ao=True, oclui=True):
        self.nome = nome
        self.pai = pai
        self.pos = pos
        self.angulo = angulo  # acima deste ângulo a aresta fica viva
        self.ao = ao  # True: oclusão com a cena toda; "propria": só com ela mesma; False: sem
        self.oclui = oclui  # faz sombra nas outras peças?
        self.tinta = None  # função (posição) -> fator de cor, para degradês
        self.bm = bmesh.new()
        self.mats = []
        self.base = Matrix.Identity(4)  # transformação aplicada a tudo o que for somado
        self.ob = None
        PECAS.append(self)

    def em(self, M):
        """with peca.em(M): ... — tudo o que for somado dentro fica no sistema de eixos M."""
        peca = self

        class _Em:
            def __enter__(self):
                self.antes = peca.base
                peca.base = peca.base @ M

            def __exit__(self, *_):
                peca.base = self.antes

        return _Em()

    # --- interno ---
    def _indice(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def _junta(self, t, m, pos=(0, 0, 0), r=None, esc=None):
        """Soma a malha temporária t à peça, já no lugar."""
        M = self.base @ Matrix.Translation(pos) @ (r or Matrix.Identity(4))
        if esc:
            M = M @ Matrix.Diagonal((*esc, 1))
        bmesh.ops.transform(t, matrix=M, verts=t.verts)
        if m is not None:
            i = self._indice(m)
            for f in t.faces:
                f.material_index = i
        me = bpy.data.meshes.new("tmp")
        t.to_mesh(me)
        t.free()
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)

    @staticmethod
    def _chanfrar(t, largura, seg=1, angulo=25):
        if largura <= 0:
            return []
        arestas = [e for e in t.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > radians(angulo)]
        if not arestas:
            return []
        r = bmesh.ops.bevel(t, geom=arestas, offset=largura, offset_type="OFFSET", segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True)
        return r["faces"]

    # --- formas ---
    def caixa(self, l, a, p, pos=(0, 0, 0), r=None, m=None, ch=0.0, seg=1, div=None):
        """Caixa de largura l (x), altura a (y) e profundidade p (z). div: tamanho máximo de aresta (malha mais fina para a oclusão)."""
        t = bmesh.new()
        bmesh.ops.create_cube(t, size=1.0)
        bmesh.ops.scale(t, vec=(l, a, p), verts=t.verts)
        if div:
            for cortes in sorted({math.ceil(e.calc_length() / div) - 1 for e in t.edges}, reverse=True):
                if cortes < 1:
                    continue
                alvo = [e for e in t.edges if math.ceil(e.calc_length() / div) - 1 == cortes and e.calc_length() > div]
                if alvo:
                    bmesh.ops.subdivide_edges(t, edges=alvo, cuts=cortes, use_grid_fill=True)
        if ch > 0:
            self._chanfrar(t, min(ch, 0.45 * min(l, a, p)), seg, 60)
        self._junta(t, m, pos, r)

    def torno(self, perfil, seg=32, m=None, pos=(0, 0, 0), r=None, esc=None, laco=False, ch=0.0, ondas=None):
        """Gira o perfil [(raio, y), ...] em volta do eixo Y. As faces saem viradas para fora.
        ondas = (quantas, altura, y0, y1): frisos verticais entre y0 e y1."""
        t = bmesh.new()
        n = len(perfil)
        aneis = []
        for raio, y in perfil:
            if raio < 1e-6:
                aneis.append([t.verts.new((0, y, 0))])
                continue
            anel = []
            for j in range(seg):
                a = tau * j / seg
                rr = raio
                if ondas and ondas[2] <= y <= ondas[3]:
                    rr += ondas[1] * cos(ondas[0] * a)
                anel.append(t.verts.new((rr * cos(a), y, rr * sin(a))))
            aneis.append(anel)
        # sentido do perfil: fechado pelo eixo, horário = de cima para baixo por fora
        poli = list(perfil) if laco else list(perfil) + [(0, perfil[-1][1]), (0, perfil[0][1])]
        area = sum(poli[i][0] * poli[(i + 1) % len(poli)][1] - poli[(i + 1) % len(poli)][0] * poli[i][1] for i in range(len(poli)))
        inverter = area > 0
        for i in range(n if laco else n - 1):
            A, B = aneis[i], aneis[(i + 1) % n]
            if len(A) == 1 and len(B) == 1:
                continue
            for j in range(seg):
                k = (j + 1) % seg
                if len(A) == 1:
                    face = [A[0], B[k], B[j]]
                elif len(B) == 1:
                    face = [A[j], A[k], B[0]]
                else:
                    face = [A[j], A[k], B[k], B[j]]
                t.faces.new(face[::-1] if inverter else face)
        if ch > 0:
            self._chanfrar(t, ch, 1, 20)
        self._junta(t, m, pos, r, esc)

    def cilindro(self, r_topo, r_base, h, pos=(0, 0, 0), r=None, m=None, seg=28, ch=0.0):
        """Cilindro (ou tronco de cone) de pé no eixo Y, com as bordas chanfradas."""
        c = min(ch, 0.45 * h, 0.9 * min(r_topo, r_base))
        if c > 0:
            perfil = [(0, h / 2), (r_topo - c, h / 2), (r_topo, h / 2 - c), (r_base, -h / 2 + c), (r_base - c, -h / 2), (0, -h / 2)]
        else:
            perfil = [(0, h / 2), (r_topo, h / 2), (r_base, -h / 2), (0, -h / 2)]
        self.torno(perfil, seg, m, pos, r)

    def toro(self, R, raio, pos=(0, 0, 0), r=None, m=None, seg=48, lados=10, esc=None):
        """Anel deitado (eixo Y). Para ficar de pé como o TorusGeometry do Three, r=rot(pi/2)."""
        perfil = [(R + raio * cos(tau * i / lados), raio * sin(tau * i / lados)) for i in range(lados)]
        self.torno(perfil, seg, m, pos, r, esc, laco=True)

    def esfera(self, raio, pos=(0, 0, 0), m=None, esc=None, sub=2, r=None):
        t = bmesh.new()
        bmesh.ops.create_icosphere(t, subdivisions=sub, radius=raio)
        self._junta(t, m, pos, r, esc)

    def bola(self, raio, pos=(0, 0, 0), m=None, esc=None, u=20, v=12):
        """Esfera de paralelos e meridianos, com os polos no eixo Y."""
        perfil = [(raio * sin(pi * i / v), raio * cos(pi * i / v)) for i in range(v + 1)]
        perfil[0], perfil[-1] = (0, raio), (0, -raio)
        self.torno(perfil, u, m, pos, None, esc)

    def extrusao(self, contorno, prof, pos=(0, 0, 0), r=None, m=None, ch=0.0, seg=1, esc=None):
        """Contorno [(x, y), ...] no plano XY, com espessura prof no eixo Z (centrada)."""
        t = bmesh.new()
        f = t.faces.new([t.verts.new((x, y, -prof / 2)) for x, y in contorno])
        novos = bmesh.ops.extrude_face_region(t, geom=[f])["geom"]
        bmesh.ops.translate(t, vec=(0, 0, prof), verts=[v for v in novos if isinstance(v, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        if ch > 0:
            self._chanfrar(t, ch, seg, 25)
        self._junta(t, m, pos, r, esc)

    def tubo(self, pontos, raio, lados=8, m=None, pos=(0, 0, 0), r=None, fechado=False):
        """Tubo redondo ao longo de uma linha de pontos 3D."""
        pts = [Vector(p) for p in pontos]
        n = len(pts)
        t = bmesh.new()
        aneis = []
        normal = None
        for i, p in enumerate(pts):
            if fechado:
                d = (pts[(i + 1) % n] - pts[i - 1]).normalized()
            else:
                d = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
            if normal is None:
                normal = d.orthogonal().normalized()
            else:
                normal = (normal - d * normal.dot(d)).normalized()
            lado = d.cross(normal)
            aneis.append([t.verts.new(p + (normal * cos(tau * j / lados) + lado * sin(tau * j / lados)) * raio) for j in range(lados)])
        for i in range(n if fechado else n - 1):
            A, B = aneis[i], aneis[(i + 1) % n]
            for j in range(lados):
                k = (j + 1) % lados
                t.faces.new([A[j], A[k], B[k], B[j]])
        if not fechado:
            t.faces.new(aneis[0][::-1])
            t.faces.new(aneis[-1])
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        self._junta(t, m, pos, r)

    def superficie(self, ponto, nu, nv, m=None, inverter=False):
        """Malha de uma função ponto(u, v) -> (x, y, z), fechada em u (volta completa)."""
        t = bmesh.new()
        grade = [[t.verts.new(ponto(i / nu, j / nv)) for i in range(nu)] for j in range(nv + 1)]
        for j in range(nv):
            for i in range(nu):
                k = (i + 1) % nu
                face = [grade[j][i], grade[j][k], grade[j + 1][k], grade[j + 1][i]]
                t.faces.new(face[::-1] if inverter else face)
        self._junta(t, m)

    def lapidado(self, aneis, lados=8, m=None, ch=0.0, nivel=None):
        """Sólido lapidado: anéis (y, raio, giro em frações de um lado) ligados por facetas triangulares.
        nivel: corta tudo o que passa dessa altura (o nível do perfume)."""
        t = bmesh.new()
        pontos = [[t.verts.new((sin((i + giro) / lados * tau) * raio, y, cos((i + giro) / lados * tau) * raio)) for i in range(lados)] for y, raio, giro in aneis]
        for k in range(len(pontos) - 1):
            baixo, cima = pontos[k], pontos[k + 1]
            adiantado = aneis[k + 1][2] >= aneis[k][2]
            for i in range(lados):
                j = (i + 1) % lados
                if adiantado:
                    t.faces.new((baixo[i], baixo[j], cima[i]))
                    t.faces.new((baixo[j], cima[j], cima[i]))
                else:
                    t.faces.new((baixo[i], baixo[j], cima[j]))
                    t.faces.new((baixo[i], cima[j], cima[i]))
        t.faces.new(pontos[0])
        t.faces.new(pontos[-1])
        if nivel is not None:
            corte = bmesh.ops.bisect_plane(t, geom=t.verts[:] + t.edges[:] + t.faces[:], plane_co=(0, nivel, 0), plane_no=(0, 1, 0), clear_outer=True)
            bmesh.ops.edgeloop_fill(t, edges=[e for e in corte["geom_cut"] if isinstance(e, bmesh.types.BMEdge)])
        bmesh.ops.recalc_face_normals(t, faces=t.faces[:])
        if ch > 0:
            self._chanfrar(t, ch, 1, 6)
        self._junta(t, m)

    def letra(self, texto, tamanho, prof, pos=(0, 0, 0), r=None, m=None):
        """Letra em relevo, de frente para +Z, centrada em pos."""
        dados = bpy.data.curves.new("letra", "FONT")
        dados.body = texto
        dados.align_x = "CENTER"
        dados.align_y = "CENTER"
        dados.size = tamanho
        dados.extrude = prof
        dados.resolution_u = 3
        ob = bpy.data.objects.new("letra", dados)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        t = bmesh.new()
        t.from_mesh(me)
        bpy.data.meshes.remove(me)
        bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.curves.remove(dados)
        self._junta(t, m, pos, r)

    # --- fecha a peça: vira objeto do Blender ---
    def pronto(self):
        me = bpy.data.meshes.new(self.nome)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        for p in me.polygons:
            p.use_smooth = True
        me.set_sharp_from_angle(angle=radians(self.angulo))
        ob = bpy.data.objects.new(self.nome, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.location = self.pos
        if self.pai:
            ob.parent = self.pai.ob
        # normais pesadas pela área: a face grande fica plana e o chanfro faz a curva
        mod = ob.modifiers.new("normais", "WEIGHTED_NORMAL")
        mod.keep_sharp = True
        mod.weight = 60
        mod.mode = "FACE_AREA"
        bpy.context.view_layer.update()
        nova = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        nova.name = self.nome
        ob.modifiers.clear()
        ob.data = nova
        bpy.data.meshes.remove(me)
        self.ob = ob
        return self


def instancia(nome, peca, pai=None, pos=(0, 0, 0), r=None):
    """Outro nó com a mesma malha de uma peça já pronta (não pesa de novo no arquivo)."""
    ob = bpy.data.objects.new(nome, peca.ob.data)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = pos
    if r is not None:
        ob.rotation_euler = r.to_euler()
    if pai:
        ob.parent = pai.ob
    return ob


# ---------------------------------------------------------
#  Oclusão de ambiente na cor dos vértices
# ---------------------------------------------------------
def _direcoes(n):
    """n direções espalhadas no hemisfério +Z, mais juntas perto do alto."""
    d = []
    for i in range(n):
        u = (i + 0.5) / n
        a = i * 2.399963
        raio = math.sqrt(u)
        d.append(Vector((raio * cos(a), raio * sin(a), math.sqrt(1 - u))))
    return d


def _arvore(objetos):
    verts, polis = [], []
    for ob in objetos:
        M = ob.matrix_world
        base = len(verts)
        verts += [M @ v.co for v in ob.data.vertices]
        polis += [[base + i for i in p.vertices] for p in ob.data.polygons]
    return BVHTree.FromPolygons(verts, polis) if polis else None


def assar_oclusao(alcance=0.55, amostras=36, forca=0.85, minimo=0.22):
    bpy.context.view_layer.update()
    todos = _arvore([p.ob for p in PECAS if p.oclui])
    dirs = _direcoes(amostras)
    for p in PECAS:
        if not p.ao and not p.tinta:
            continue
        arvore = _arvore([p.ob]) if p.ao == "propria" else todos
        me = p.ob.data
        M = p.ob.matrix_world
        N = M.to_3x3().inverted_safe().transposed()
        atributo = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        for v in me.vertices:
            valor = 1.0
            pos = M @ v.co
            if p.ao and arvore:
                n = (N @ v.normal).normalized()
                eixo = n.orthogonal().normalized()
                outro = n.cross(eixo)
                origem = pos + n * 0.006
                tapado = 0.0
                for d in dirs:
                    raio = eixo * d.x + outro * d.y + n * d.z
                    _, _, _, dist = arvore.ray_cast(origem, raio, alcance)
                    if dist is not None:
                        tapado += 1 - dist / alcance
                valor = max(minimo, 1 - forca * tapado / amostras * 1.6)
            c = (valor, valor, valor)
            if p.tinta:
                f = p.tinta(pos)
                c = (valor * f[0], valor * f[1], valor * f[2])
            atributo.data[v.index].color = (*c, 1.0)
        me.color_attributes.active_color = atributo
        me.color_attributes.render_color_index = 0


# ---------------------------------------------------------
#  Peças que se repetem
# ---------------------------------------------------------
def arvore(p, x, z, chao, porte, m_tronco, m_folha, raio=0.26):
    """Árvore baixinha: tronco e uma copa de bolas juntas."""
    p.cilindro(0.028 * porte, 0.045 * porte, 0.44 * porte, (x, chao + 0.22 * porte, z), m=m_tronco, seg=8)
    cy = chao + 0.5 * porte
    R = raio * porte
    p.bola(R, (x, cy, z), m_folha, (1, 0.92, 1), u=12, v=7)
    for i, (dx, dy, dz, k) in enumerate([(0.55, -0.18, 0.2, 0.68), (-0.5, -0.1, 0.35, 0.62), (-0.1, -0.2, -0.55, 0.66), (0.1, 0.5, 0.05, 0.6)]):
        p.bola(R * k, (x + dx * R, cy + dy * R, z + dz * R), m_folha, u=9, v=5)


def terreno(p, raio, topo, m_grama, m_terra, passo=0.16):
    """Disco de chão, com anéis bastantes para a sombra de contato aparecer."""
    aneis = [(0, topo)] + [(raio * i / round(raio / passo), topo) for i in range(1, round(raio / passo))]
    p.torno(aneis + [(raio - 0.02, topo), (raio, topo - 0.018)], 44, m_grama)
    p.torno([(raio, topo - 0.018), (raio + 0.012, topo - 0.05), (raio + 0.012, topo - 0.1), (raio - 0.03, topo - 0.12), (0, topo - 0.12)], 44, m_terra)


# ---------------------------------------------------------
#  FOGUETE
# ---------------------------------------------------------
def foguete():
    esmalte = material("esmalte", 0xF4F1EA, 0.3, 0.1)
    agua = material("agua", AGUA, 0.35, 0.2)
    escuro = material("escuro", 0x16161D, 0.4, 0.7)
    aco = material("aco", 0x9AA0AD, 0.3, 0.85)

    p = Peca("nave")
    casco = curva([(0.0, 1.6), (0.1, 1.5), (0.24, 1.25), (0.36, 0.9), (0.43, 0.45), (0.45, 0), (0.43, -0.45), (0.36, -0.85), (0.3, -1.0)], 4)
    ponta, corpo = cortar(casco, 1.02)
    p.torno(ponta, 32, agua)
    p.torno(corpo + [(0.0, -1.0)], 32, esmalte)
    # frisos: onde a ponta encontra o corpo, a faixa do meio e o anel do motor
    p.toro(ponta[-1][0] + 0.004, 0.016, (0, 1.02, 0), m=aco, seg=32, lados=6)
    p.toro(0.452, 0.03, (0, -0.05, 0), m=agua, seg=32, lados=8)
    p.toro(0.352, 0.018, (0, -0.88, 0), m=aco, seg=32, lados=6)
    # bocal em sino, com parede
    p.torno([(0.2, -0.97), (0.205, -1.06), (0.25, -1.17), (0.3, -1.25), (0.312, -1.26), (0.3, -1.275), (0.27, -1.25), (0.22, -1.17), (0.15, -1.06), (0.0, -1.03)], 24, escuro)
    # vigia: aro com parafusos (o vidro com o rosto do mascote é posto pelo site)
    M = mover(0, 0.55, 0.42) @ rot(pi / 2 - 0.12)
    p.toro(0.21, 0.042, m=escuro, seg=28, lados=8, r=M)
    p.toro(0.262, 0.012, m=aco, seg=28, lados=5, r=M)
    for i in range(8):
        a = tau * i / 8
        p.esfera(0.016, tuple(M @ Vector((0.21 * cos(a), 0.038, 0.21 * sin(a)))), aco, sub=1)
    # três aletas
    perfil = [(0, 0.5)]
    for k in range(1, 9):
        t = k / 8
        perfil.append(((2 * (1 - t) * t) * 0.5 + t * t * 0.56, (1 - t) ** 2 * 0.5 + 2 * (1 - t) * t * 0.1 + t * t * -0.62))
    perfil += [(0.47, -0.66), (0.2, -0.42), (0, -0.42)]
    for i in range(3):
        R = rot(0, (i / 3) * tau + pi / 2)
        p.extrusao(perfil, 0.07, tuple(R @ Vector((0.34, -0.55, 0))), R, agua, ch=0.022)
    p.pronto()


# ---------------------------------------------------------
#  SATÉLITE
# ---------------------------------------------------------
def satelite():
    ouro = material("ouro", 0xD9B872, 0.32, 0.9)
    cinza = material("cinza", 0x2A2A35, 0.45, 0.8)
    branco = material("branco", 0xF4F1EA, 0.35, 0.2)
    celula = material("celula", 0x12305C, 0.25, 0.6, emissao=0x0B2A4A, forca=0.6)
    luz = material("luz", AGUA, 0.4, 0, emissao=AGUA, forca=2)

    c = Peca("corpo")
    c.caixa(0.9, 0.9, 1.2, m=ouro, ch=0.06, seg=2)
    c.caixa(0.96, 0.2, 1.26, m=cinza, ch=0.03)
    for lado in (-1, 1):  # tampas de inspeção e radiador
        c.caixa(0.012, 0.22, 0.5, (lado * 0.452, 0.28, 0.05), m=cinza, ch=0.004)
        c.caixa(0.5, 0.012, 0.6, (0, lado * 0.452, -0.1), m=cinza, ch=0.004)
    for x, y in ((-0.25, -0.25), (0.25, -0.25), (-0.25, 0.25), (0.25, 0.25)):  # bocais atrás
        c.torno([(0.04, 0.0), (0.075, -0.1), (0.082, -0.1), (0.05, 0.0)], 14, cinza, (x, y, -0.6), rot(pi / 2))
    # antena parabólica com parede, alimentador e três hastes
    prato = curva([(0.0, 0.0), (0.2, 0.03), (0.4, 0.12), (0.55, 0.28)], 5)
    c.torno(prato + [(0.565, 0.285), (0.56, 0.265)] + [(r, y - 0.022) for r, y in prato[::-1][1:]], 32, branco, (0, 0, 0.62), rot(pi / 2))
    c.cilindro(0.016, 0.016, 0.42, (0, 0, 0.84), rot(pi / 2), cinza, 8)
    c.bola(0.05, (0, 0, 1.05), ouro, u=14, v=8)
    for i in range(3):
        a = tau * i / 3 + 0.5
        c.tubo([(0.5 * cos(a), 0.5 * sin(a), 0.86), (0.03 * cos(a), 0.03 * sin(a), 1.04)], 0.008, 5, cinza)
    # mastro da luz
    c.cilindro(0.012, 0.014, 0.7, (0.25, 0.8, -0.3), m=cinza, seg=8)
    c.pronto()
    Peca("luz", ao=False, oclui=False).bola(0.05, (0.25, 1.17, -0.3), luz, u=14, v=8)
    PECAS[-1].pronto()

    for nome, lado in (("asa_esq", -1), ("asa_dir", 1)):
        a = Peca(nome, pos=(lado * 0.5, 0, 0))
        a.cilindro(0.03, 0.03, 0.5, (lado * 0.25, 0, 0), rot(0, 0, pi / 2), cinza, 10)
        a.caixa(1.94, 0.022, 0.89, (lado * 1.45, -0.012, 0), m=cinza, ch=0.006)
        for i in range(6):
            for j in range(3):
                a.caixa(0.3, 0.012, 0.264, (lado * 1.45 - 0.79 + i * 0.316, 0.004, -0.28 + j * 0.28), m=celula)
        # garfo que segura o painel
        for z in (-0.3, 0.3):
            a.tubo([(lado * 0.3, 0, 0), (lado * 0.5, -0.012, z)], 0.012, 5, cinza)
        a.pronto()


# ---------------------------------------------------------
#  NÚCLEO (stack)
# ---------------------------------------------------------
def nucleo():
    pedra = material("pedra", 0x15151E, 0.28, 0.9)
    aresta = material("aresta", 0x23213C, 0.35, 0.6, emissao=VIOLETA, forca=0.18)
    anel = material("anel", 0x8F93B8, 0.4, 0.9)
    luzes = [material("luz_violeta", VIOLETA, 0.4, 0, emissao=VIOLETA, forca=2.4), material("luz_agua", AGUA, 0.4, 0, emissao=AGUA, forca=2.4)]

    p = Peca("pedra", ao=False, angulo=60)
    t = bmesh.new()
    bmesh.ops.create_icosphere(t, subdivisions=2, radius=1.17)
    i_aresta = p._indice(aresta)
    i_pedra = p._indice(pedra)
    for f in t.faces:
        f.material_index = i_pedra
    # as quinas viram filetes que acendem em violeta
    for f in bmesh.ops.bevel(t, geom=t.edges[:], offset=0.011, offset_type="OFFSET", segments=1, profile=0.5, affect="EDGES")["faces"]:
        f.material_index = i_aresta
    p._junta(t, None)
    p.pronto()

    for i, raio in enumerate((1.75, 2.15, 2.6)):
        a = Peca(f"anel_{i}", ao=False)
        a.toro(raio, 0.013, m=anel, seg=96, lados=5, r=rot(pi / 2))
        a.bola(0.078, (raio, 0, 0), luzes[1 if i == 1 else 0], u=14, v=8)
        a.toro(0.125, 0.007, (raio, 0, 0), rot(pi / 2), anel, 20, 4)
        a.pronto()


# ---------------------------------------------------------
#  PRÉDIO (Alba)
# ---------------------------------------------------------
def predio():
    reboco = material("reboco", 0xF4F3EE, 0.75)
    laje = material("laje", 0xD9D6CC, 0.8)
    zinco = material("zinco", 0x2A323B, 0.5, 0.3)
    janela = material("janela", 0x1B2836, 0.2, 0.3, emissao=0xF2A93B, forca=0.0)
    guarda = material("guarda", 0xBFD3DC, 0.1, 0.2, alfa=0.45)
    grama = material("grama", 0x1D3A29, 0.9)
    terra = material("terra", 0x2A2A24, 0.9)
    folha = material("folha", 0x2B5A3C, 0.85)
    tronco = material("tronco", 0x5B4636, 0.9)
    pedra = material("pedra", 0xBDB8AA, 0.85)
    porta = material("porta", 0x1B2836, 0.2, 0.3, emissao=0xF2A93B, forca=1.2)
    farol = material("farol", 0xFF5A4A, 0.4, 0, emissao=0xFF3A2A, forca=2.5)

    ANDARES = 6
    base_y = -0.95
    pe = 0.41  # pé-direito
    y_andar = lambda i: -0.72 + i * pe  # centro das janelas

    p = Peca("predio")
    # corpo: um bloco por andar, com a laje aparecendo entre eles
    p.caixa(1.7, 0.03, 1.15, (0, base_y + 0.015, 0), m=laje)
    for i in range(ANDARES):
        p.caixa(1.7, pe - 0.03, 1.15, (0, y_andar(i), 0), m=reboco, ch=0.006, div=0.3)
        p.caixa(1.75, 0.034, 1.2, (0, y_andar(i) + pe / 2, 0), m=laje, ch=0.006, div=0.6)
    topo = y_andar(ANDARES - 1) + pe / 2 + 0.017
    p.caixa(1.7, 1.65 - topo, 1.15, (0, (1.65 + topo) / 2, 0), m=reboco, ch=0.006)
    # cobertura: laje, platibanda, casa de máquinas, caixa d'água e antena
    p.caixa(1.8, 0.07, 1.25, (0, 1.68, 0), m=zinco, ch=0.01)
    for x, z, l, pr in ((0, 0.61, 1.8, 0.03), (0, -0.61, 1.8, 0.03), (0.885, 0, 0.03, 1.19), (-0.885, 0, 0.03, 1.19)):
        p.caixa(l, 0.08, pr, (x, 1.75, z), m=zinco, ch=0.005)
    p.caixa(0.6, 0.22, 0.5, (0.3, 1.82, -0.1), m=reboco, ch=0.01)
    p.caixa(0.66, 0.025, 0.56, (0.3, 1.94, -0.1), m=zinco, ch=0.006)
    p.caixa(0.14, 0.12, 0.012, (0.3, 1.8, 0.151), m=zinco)
    p.cilindro(0.13, 0.13, 0.2, (-0.42, 1.815, -0.15), m=laje, seg=20, ch=0.012)
    p.cilindro(0.135, 0.135, 0.02, (-0.42, 1.925, -0.15), m=zinco, seg=20)
    p.cilindro(0.006, 0.008, 0.5, (0.52, 2.2, -0.28), m=zinco, seg=6)
    p.esfera(0.022, (0.52, 2.46, -0.28), farol, sub=1)

    frente = 0.575
    lado = 0.85
    vaos_frente = [(-0.55, 0.3), (0.2, 0.36), (0.6, 0.28)]

    def caixilho(larg, alt, M, peitoril):
        """Moldura escura saltada da parede, com um montante no meio e o peitoril. O vidro vai por cima, como nó à parte."""
        with p.em(M):
            p.caixa(larg + 0.034, alt + 0.034, 0.02, (0, 0, 0.0), m=zinco)
            p.caixa(0.012, alt, 0.008, (0, 0, 0.02), m=zinco)
            if peitoril:
                p.caixa(larg + 0.08, 0.016, 0.05, (0, -alt / 2 - 0.025, 0.02), m=laje)

    for i in range(ANDARES):
        y = y_andar(i)
        # sacada à direita: laje, guarda-corpo de vidro e corrimão
        p.caixa(0.86, 0.035, 0.26, (0.38, y - 0.14, 0.68), m=laje, ch=0.006)
        p.caixa(0.86, 0.13, 0.01, (0.38, y - 0.06, 0.8), m=guarda)
        p.caixa(0.88, 0.012, 0.022, (0.38, y + 0.011, 0.8), m=zinco)
        for x in (-0.045, 0.805):
            p.caixa(0.01, 0.13, 0.22, (x, y - 0.06, 0.69), m=guarda)
            p.caixa(0.016, 0.012, 0.24, (x, y + 0.011, 0.69), m=zinco)
        for x, larg in vaos_frente:
            caixilho(larg, 0.26, mover(x, y, frente), x < 0)
        for s in (-1, 1):
            for z in (-0.25, 0.25):
                caixilho(0.26, 0.26, mover(s * lado, y, z) @ rot(0, s * pi / 2), True)
    # portaria: marquise, dois pilares, degrau e caminho
    p.caixa(0.4, 0.03, 0.34, (-0.225, -0.585, 0.72), m=zinco, ch=0.006)
    for x in (-0.4, -0.05):
        p.cilindro(0.012, 0.012, 0.35, (x, -0.775, 0.86), m=zinco, seg=8)
    p.caixa(0.26, 0.31, 0.012, (-0.225, -0.77, frente + 0.004), m=porta)
    p.caixa(0.012, 0.31, 0.02, (-0.225, -0.77, frente + 0.008), m=zinco)
    p.caixa(0.44, 0.02, 0.3, (-0.225, -0.94, 0.72), m=pedra, ch=0.004)
    p.caixa(0.3, 0.012, 0.86, (-0.225, -0.946, 1.25), m=pedra, div=0.2)
    # jardim
    terreno(p, 1.75, base_y, grama, terra)
    for x, z, porte in ((-1.25, 0.6, 1), (1.2, 0.85, 0.8), (1.3, -0.5, 1.1)):
        arvore(p, x, z, base_y, porte, tronco, folha)
    for x, z, k in ((-0.75, 0.68, 1), (-0.52, 0.7, 0.8), (0.98, 0.3, 0.9), (-1.0, -0.2, 1), (-1.0, 0.25, 0.8)):
        p.esfera(0.1 * k, (x, base_y + 0.05 * k, z), folha, (1.2, 0.8, 1), sub=1)
    p.pronto()

    # vidros das janelas: um nó cada, para o site acender um a um
    moldes = {}

    def vidro(larg):
        if larg not in moldes:
            v = Peca(f"vidro_{int(larg * 100)}", ao=False, oclui=False)
            v.caixa(larg, 0.26, 0.006, m=janela)
            moldes[larg] = v.pronto()
        return moldes[larg]

    n = 0
    for i in range(ANDARES):
        y = y_andar(i)
        for x, larg in vaos_frente:
            instancia(f"janela_{n:02d}", vidro(larg), pos=(x, y, frente + 0.012))
            n += 1
        for s in (-1, 1):
            for z in (-0.25, 0.25):
                instancia(f"janela_{n:02d}", vidro(0.26), pos=(s * (lado + 0.012), y, z), r=rot(0, pi / 2))
                n += 1
    # os moldes ficam fora do arquivo: só as instâncias com nome janela_NN
    for v in moldes.values():
        bpy.context.scene.collection.objects.unlink(v.ob)
        PECAS.remove(v)


# ---------------------------------------------------------
#  CASA SOLAR (Solvia)
# ---------------------------------------------------------
def casa():
    parede = material("parede", 0xF2EFE8, 0.8)
    rodape = material("rodape", 0x8C8A86, 0.85)
    telhado = material("telhado", 0x2B2A3F, 0.6, 0.1)
    placa = material("placa", 0x1F3A8A, 0.18, 0.7, emissao=0x3B6CFF, forca=0.2)
    moldura = material("moldura", 0xC9CED6, 0.35, 0.8)
    porta = material("porta", 0xC96A2B, 0.6)
    branco = material("caixilho", 0xE9E5DB, 0.6)
    vidro = material("vidro_casa", 0x9FD4F2, 0.15, 0.3, emissao=0xFFD27A, forca=0.35)
    grama = material("grama", 0x2F6B3C, 0.9)
    terra = material("terra", 0x3A3228, 0.9)
    folha = material("folha", 0x3F8A4D, 0.85)
    tronco = material("tronco", 0x5B4636, 0.9)
    pedra = material("pedra", 0xCFC8B8, 0.85)
    tijolo = material("tijolo", 0xB5654A, 0.8)
    latao = material("latao", 0xD9B872, 0.3, 0.9)
    led = material("led", 0x5EEAD4, 0.4, 0, emissao=AGUA, forca=2.5)

    chao = -0.72
    k = 0.62 / 0.85  # caimento do telhado
    incl = math.atan2(0.62, 0.85)
    cume = 0.84

    p = Peca("casa")
    p.caixa(2.1, 0.95, 1.4, (0, -0.25, 0), m=parede, ch=0.008, div=0.24)
    p.caixa(2.14, 0.09, 1.44, (0, chao + 0.045, 0), m=rodape, ch=0.008, div=0.3)
    # empena (o triângulo de parede debaixo do telhado), ao longo da casa toda
    sob = cume - 0.06
    p.extrusao([(-0.7, 0.22), (0.7, 0.22), (0.7, sob - k * 0.7), (0, sob), (-0.7, sob - k * 0.7)], 2.1, r=rot(0, pi / 2), m=parede)
    # duas águas com espessura e beiral, cumeeira e frisos de telha metálica
    vao = math.hypot(0.85, 0.62) + 0.05
    for s in (1, -1):
        R = rot(s * incl)
        meio = Vector((0, cume, 0)) + R @ Vector((0, -0.028, s * (vao / 2 - 0.02)))
        p.caixa(2.3, 0.056, vao, tuple(meio), R, telhado, ch=0.008, div=0.3)
        for i in range(11):
            x = -1.1 + i * 0.22
            p.caixa(0.014, 0.014, vao - 0.04, tuple(Vector((x, cume, 0)) + R @ Vector((0, 0.007, s * (vao / 2 - 0.02)))), R, telhado)
        # calha
        p.cilindro(0.026, 0.026, 2.3, (0, 0.205, s * 0.89), rot(0, 0, pi / 2), moldura, 10)
    p.cilindro(0.034, 0.034, 2.32, (0, cume + 0.004, 0), rot(0, 0, pi / 2), telhado, 10)
    p.tubo([(1.02, 0.2, 0.89), (1.02, 0.1, 0.73), (1.02, chao + 0.05, 0.73)], 0.018, 6, moldura)
    # chaminé na água de trás
    p.caixa(0.2, 0.44, 0.2, (-0.6, 0.72, -0.36), m=tijolo, ch=0.008)
    p.caixa(0.25, 0.035, 0.25, (-0.6, 0.955, -0.36), m=rodape, ch=0.008)

    # placas solares na água da frente: moldura de alumínio e células separadas
    M = mover(0, 0.56, 0.43) @ rot(incl)
    for i in range(4):
        for j in range(2):
            with p.em(M @ mover(-0.66 + i * 0.44, 0, -0.2 + j * 0.4)):
                p.caixa(0.4, 0.025, 0.36, m=moldura, ch=0.004)
                for a in range(3):
                    for b in range(2):
                        p.caixa(0.118, 0.006, 0.164, (-0.124 + a * 0.124, 0.0125, -0.086 + b * 0.172), m=placa)

    # porta com almofadas, maçaneta, degrau e luz
    p.caixa(0.37, 0.6, 0.03, (0.25, -0.425, 0.705), m=branco, ch=0.006)
    p.caixa(0.29, 0.54, 0.03, (0.25, -0.455, 0.716), m=porta, ch=0.006)
    for y in (-0.33, -0.58):
        p.caixa(0.2, 0.2, 0.012, (0.25, y, 0.733), m=porta, ch=0.005)
    p.esfera(0.018, (0.36, -0.47, 0.745), latao, sub=1)
    p.caixa(0.5, 0.045, 0.2, (0.25, chao + 0.022, 0.8), m=pedra, ch=0.008)
    p.caixa(0.05, 0.05, 0.03, (0.25, -0.07, 0.715), m=vidro, ch=0.006)

    def janela(larg, alt, M):
        e = 0.026
        with p.em(M):
            p.caixa(larg, alt, 0.012, (0, 0, 0.006), m=vidro)
            for dx, dy, l, a in ((0, alt / 2, larg + e, e), (0, -alt / 2, larg + e, e), (-larg / 2, 0, e, alt), (larg / 2, 0, e, alt)):
                p.caixa(l, a, 0.034, (dx, dy, 0.012), m=branco)
            p.caixa(0.014, alt, 0.02, (0, 0, 0.012), m=branco)
            p.caixa(larg, 0.014, 0.02, (0, 0, 0.012), m=branco)
            p.caixa(larg + 0.1, 0.022, 0.06, (0, -alt / 2 - 0.022, 0.025), m=pedra, ch=0.004)

    janela(0.5, 0.36, mover(-0.5, -0.2, 0.7))
    janela(0.34, 0.3, mover(0.75, -0.2, 0.7))
    for s in (-1, 1):
        janela(0.44, 0.3, mover(s * 1.05, -0.2, 0) @ rot(0, s * pi / 2))
        p.cilindro(0.075, 0.075, 0.02, (s * 1.052, 0.42, 0), rot(0, 0, pi / 2), branco, 16)
        p.cilindro(0.055, 0.055, 0.03, (s * 1.052, 0.42, 0), rot(0, 0, pi / 2), telhado, 16)
    # inversor na parede, com a luzinha ligada
    p.caixa(0.11, 0.15, 0.04, (-0.05, -0.2, 0.72), m=moldura, ch=0.008)
    p.esfera(0.01, (-0.05, -0.17, 0.742), led, sub=1)

    terreno(p, 1.9, chao, grama, terra)
    p.caixa(0.3, 0.012, 0.9, (0.25, chao + 0.005, 1.33), m=pedra, div=0.2)
    for x, z, porte in ((-1.35, 0.7, 0.85), (1.4, 0.5, 0.9), (-1.2, -0.7, 0.95)):
        arvore(p, x, z, chao, porte, tronco, folha, raio=0.3)
    for x, z, s in ((-0.5, 0.82, 1), (-0.78, 0.8, 0.8), (0.8, 0.8, 0.9), (1.2, -0.1, 1)):
        p.esfera(0.11 * s, (x, chao + 0.06 * s, z), folha, (1.25, 0.8, 1), sub=1)
    p.pronto()


# ---------------------------------------------------------
#  LÂMPADA (Ampera)
# ---------------------------------------------------------
def lampada():
    vidro = material("vidro", 0xFFFFFF, 0.04, 0, alfa=0.34)
    rosca = material("rosca", 0xB9BCC6, 0.3, 0.95)
    isolante = material("isolante", 0x16161D, 0.35, 0.6)
    contato = material("contato", 0xC9A45A, 0.35, 0.9)
    haste = material("haste", 0xDDE6F0, 0.1, 0, alfa=0.45)
    fio = material("fio", 0x8A8D96, 0.4, 0.9)
    filamento = material("filamento", 0xFFC21C, 0.4, 0, emissao=0xFFC21C, forca=2)

    b = Peca("bulbo", ao=False, oclui=False)
    b.torno(curva([(0.0, 1.25), (0.45, 1.16), (0.8, 0.85), (0.92, 0.42), (0.82, -0.02), (0.55, -0.4), (0.38, -0.66), (0.36, -0.8)], 4, antes=(-0.45, 1.16)), 40, vidro)
    b.pronto()

    s = Peca("soquete")
    # colar, rosca em hélice de verdade, isolante e o contato de baixo
    s.torno([(0.0, -0.78), (0.345, -0.78), (0.385, -0.795), (0.39, -0.83), (0.385, -0.865), (0.36, -0.885)], 40, rosca)
    y0, y1, passo = -0.885, -1.25, 0.082

    def helice(u, v):
        y = y0 + (y1 - y0) * v
        borda = min(1.0, v / 0.1, (1 - v) / 0.1)
        raio = 0.352 - 0.03 * v + 0.022 * borda * cos(tau * (y0 - y) / passo - tau * u)
        return (raio * cos(tau * u), y, raio * sin(tau * u))

    s.superficie(helice, 36, 34, rosca)
    s.torno([(0.322, -1.25), (0.3, -1.275), (0.0, -1.275)], 40, rosca)
    s.torno([(0.3, -1.272), (0.29, -1.29), (0.19, -1.37), (0.13, -1.4), (0.0, -1.4)], 32, isolante)
    s.torno([(0.13, -1.398), (0.12, -1.425), (0.08, -1.45), (0.0, -1.455)], 24, contato)
    s.pronto()

    # pé de vidro que segura o filamento
    h = Peca("haste", ao=False, oclui=False)
    h.torno(curva([(0.21, -0.8), (0.12, -0.62), (0.07, -0.45), (0.055, -0.2)], 4) + [(0.075, -0.15), (0.07, -0.1), (0.0, -0.08)], 20, haste)
    h.pronto()

    # a coroa acende; as pernas são fios finos que descem para dentro do pé de vidro
    linha = curva([(-0.16, -0.7, 0), (-0.2, -0.05, 0), (-0.3, 0.35, 0), (-0.15, 0.25, 0), (0, 0.45, 0), (0.15, 0.25, 0), (0.3, 0.35, 0), (0.2, -0.05, 0), (0.16, -0.7, 0)], 7)
    f = Peca("filamento", ao=False, oclui=False)
    f.tubo(linha[7:-7], 0.026, 7, filamento)
    f.pronto()
    a = Peca("fios", ao=False, oclui=False)
    a.tubo(linha[:8], 0.011, 5, fio)
    a.tubo(linha[-8:], 0.011, 5, fio)
    a.pronto()


# ---------------------------------------------------------
#  CAIXAS (Duna)
# ---------------------------------------------------------
def caixas():
    papelao = material("papelao", 0xC99A62, 0.85)
    claro = material("papelao_claro", 0xD9B07C, 0.85)
    fita = material("fita", 0xF1E6D2, 0.45)
    etiqueta = material("etiqueta", 0xF6F1E6, 0.6)
    tinta = material("tinta", 0x2A2118, 0.7)
    vinco = material("vinco", 0x6B4A28, 0.9)
    madeira = material("madeira", 0x8A6238, 0.9)
    madeira2 = material("madeira_escura", 0x77522D, 0.9)

    seta = [(-0.08, 0), (0.08, 0), (0.08, 0.55), (0.26, 0.55), (0, 1), (-0.26, 0.55), (-0.08, 0.55)]

    def caixa(p, l, a, pr, M, m):
        p.base = M
        p.caixa(l, a, pr, m=m, ch=0.022, div=0.3)
        # abas de cima: o vinco onde elas se encontram e a sombra das duas de baixo
        p.caixa(l - 0.05, 0.004, 0.012, (0, a / 2, 0), m=vinco)
        for s in (-1, 1):
            p.caixa(0.008, 0.004, pr - 0.05, (s * l * 0.27, a / 2, 0), m=vinco)
        # fita: por cima, descendo na frente e atrás
        p.caixa(l - 0.01, 0.006, pr * 0.16, (0, a / 2 + 0.002, 0), m=fita)
        for s in (-1, 1):
            p.caixa(0.006, a * 0.28, pr * 0.16, (s * (l / 2 + 0.002), a / 2 - a * 0.14, 0), m=fita)
        # etiqueta com código de barras
        ex, ey = l * 0.24, -a * 0.18
        p.caixa(l * 0.34, a * 0.3, 0.006, (ex, ey, pr / 2 + 0.002), m=etiqueta)
        larguras = [0.022, 0.01, 0.016, 0.008, 0.024, 0.01, 0.014, 0.02]
        x = ex - l * 0.13
        for w in larguras:
            w *= l
            p.caixa(w * 0.8, a * 0.17, 0.004, (x + w / 2, ey + a * 0.025, pr / 2 + 0.006), m=tinta)
            x += w + l * 0.012
        p.caixa(l * 0.24, a * 0.022, 0.004, (ex, ey - a * 0.1, pr / 2 + 0.006), m=tinta)
        # "este lado para cima": duas setas e o traço
        e = a * 0.24
        for dx in (-0.09, 0.09):
            p.extrusao(seta, 0.004, (-l * 0.27 + dx * e * 1.6, -a * 0.02, pr / 2 + 0.003), m=tinta, esc=(e, e, 1))
        p.caixa(e * 0.8, e * 0.1, 0.004, (-l * 0.27, -a * 0.02 - e * 0.18, pr / 2 + 0.003), m=tinta)
        # alça vazada nas laterais
        for s in (-1, 1):
            p.extrusao([(0.1 * cos(t), 0.032 * sin(t)) for t in [tau * i / 14 for i in range(14)]], 0.004, (s * (l / 2 + 0.001), a * 0.16, 0), rot(0, pi / 2), tinta, esc=(pr * 1.3, 1.1, 1))
        p.base = Matrix.Identity(4)

    p = Peca("pilha")
    caixa(p, 1.25, 0.95, 1.05, mover(-0.7, -0.75, 0) @ rot(0, 0.12), papelao)
    caixa(p, 1.1, 0.8, 1.0, mover(0.62, -0.825, 0.1) @ rot(0, -0.2), claro)
    caixa(p, 1.0, 0.7, 0.9, mover(-0.45, 0.08, 0.02) @ rot(0, -0.1), claro)
    # palete: tábuas de cima, travessas, tocos e tábuas de baixo
    for z in (-0.62, -0.31, 0, 0.31, 0.62):
        p.caixa(2.7, 0.05, 0.25, (0, -1.25, z), m=madeira, ch=0.01, div=0.3)
    for x in (-1.15, 0, 1.15):
        p.caixa(0.22, 0.04, 1.49, (x, -1.295, 0), m=madeira2, ch=0.008)
        for z in (-0.62, 0, 0.62):
            p.caixa(0.22, 0.13, 0.25, (x, -1.38, z), m=madeira, ch=0.01)
    for z in (-0.62, 0, 0.62):
        p.caixa(2.7, 0.04, 0.25, (0, -1.465, z), m=madeira2, ch=0.008)
    p.pronto()

    # a caixa que chega: nó à parte, o site move e muda o tamanho
    c = Peca("chegando", ao="propria", oclui=False)
    caixa(c, 0.8, 0.6, 0.75, Matrix.Identity(4), papelao)
    c.pronto()


# ---------------------------------------------------------
#  FRASCO (B.stories)
# ---------------------------------------------------------
def frasco():
    """O mesmo frasco da capa do site da B.stories (bstories-vitrine/scripts/frasco_blender.py),
    com as medidas de lá: altura do Three = altura de lá - 1,45 (o pedestal fica em y = -1,45)."""
    B = -1.45
    ouro = material("ouro", 0xD9A84E, 0.25, 1.0, emissao=0x7A4C08, forca=0.2)
    vidro = material("vidro", 0xFFF1E0, 0.05, 0, alfa=0.12)
    liquido = material("liquido", 0x9A4A0C, 0.12, 0.2, emissao=0x7A3203, forca=0.35)
    miolo = material("miolo", 0x3A1403, 0.4, 0, emissao=0x2A0C01, forca=0.3)
    esmalte = material("esmalte", 0x2A1408, 0.25, 0.3)
    pedestal = material("pedestal", 0x5A1F2A, 0.35, 0.3)

    # vidro lapidado: oito lados, anéis girados de meio lado para as facetas saírem em triângulo, quinas chanfradas
    fora = [(0, 0.30, 0), (0.10, 0.40, 0), (1.25, 1.02, 0.5), (1.95, 1.18, 0), (2.32, 0.86, 0.5), (2.52, 0.38, 0), (2.64, 0.34, 0)]
    v = Peca("vidro", ao=False, oclui=False, angulo=30)
    v.lapidado([(y + B, r, g) for y, r, g in fora], 8, vidro, ch=0.014)
    v.pronto()
    # perfume: a mesma lapidação, um pouco para dentro (a parede de vidro fica clara em volta), até o nível
    dentro = [(0.30, 0.16, 0), (0.42, 0.30, 0), (1.25, 0.88, 0.5), (1.93, 1.03, 0), (2.28, 0.74, 0.5)]
    l = Peca("perfume", ao=False, oclui=False, angulo=4)
    l.lapidado([(y + B, r, g) for y, r, g in dentro], 8, liquido, nivel=2.16 + B)
    # cada vértice ganha um tom: as facetas ficam umas claras, outras fundas, como a luz quebrada dentro do vidro
    def tom(pos):
        k = (sin(pos.x * 12.9898 + pos.y * 78.233 + pos.z * 37.719) * 43758.5453) % 1.0
        f = 0.35 + 1.25 * k * k
        return (f, f * (0.85 + 0.15 * k), f * 0.8)

    l.tinta = tom
    l.pronto()
    # miolo: um volume liso e mais escuro no centro, que dá a cor funda onde o perfume é mais grosso
    c = Peca("miolo", ao=False, oclui=False)
    c.torno([(0.0, 2.0 + B)] + curva([(0.42, 1.95 + B), (0.62, 1.7 + B), (0.5, 1.2 + B), (0.26, 0.75 + B), (0.1, 0.52 + B)], 4) + [(0.0, 0.5 + B)], 20, miolo)
    c.pronto()

    m = Peca("metais", ao=False)
    # gola, anel e a volta da corrente
    m.cilindro(0.37, 0.37, 0.16, (0, 2.68 + B, 0), m=ouro, seg=40, ch=0.02)
    m.cilindro(0.42, 0.42, 0.05, (0, 2.765 + B, 0), m=ouro, seg=40, ch=0.015)
    m.toro(0.392, 0.013, (0, 2.665 + B, 0), m=ouro, seg=40, lados=5)
    # tampa canelada com friso embaixo e em cima e um rebaixo no topo
    tampa = [(0.0, 3.715), (0.345, 3.715), (0.36, 3.74), (0.44, 3.74), (0.465, 3.715), (0.465, 3.645), (0.45, 3.63), (0.45, 3.595), (0.46, 3.58), (0.46, 2.95), (0.45, 2.935), (0.45, 2.90), (0.465, 2.885), (0.465, 2.815), (0.445, 2.80), (0.0, 2.80)]
    m.torno([(r, y + B) for r, y in tampa], 112, ouro, ondas=(28, -0.014, 2.94 + B, 3.59 + B))
    m.pronto()
    # pedra lapidada no topo da tampa, da cor do perfume
    g = Peca("pedra", ao=False, angulo=4)
    g.lapidado([(3.70 + B, 0.31, 0), (3.775 + B, 0.31, 0), (3.835 + B, 0.20, 0.5), (3.85 + B, 0.19, 0.5)], 8, liquido)
    g.pronto()

    # correntinha: sai da gola, desce pelo ombro do frasco e segura o medalhão
    k = Peca("corrente", ao=False)
    caminho = [Vector(q) for q in curva([(0, 2.66 + B, 0.425), (0, 2.53 + B, 0.66), (0, 2.33 + B, 0.98), (0, 2.07 + B, 1.245), (0, 1.86 + B, 1.285), (0, 1.745 + B, 1.275)], 10)]
    soma = [0.0]
    for a, b in zip(caminho, caminho[1:]):
        soma.append(soma[-1] + (b - a).length)
    n_elos = int(soma[-1] / 0.07)
    for e in range(n_elos + 1):
        alvo = e * soma[-1] / n_elos
        i = min(max(i for i, d in enumerate(soma) if d <= alvo + 1e-9), len(caminho) - 2)
        onde = caminho[i].lerp(caminho[i + 1], (alvo - soma[i]) / max(soma[i + 1] - soma[i], 1e-9))
        rumo = (caminho[i + 1] - caminho[i]).normalized()
        eixo = Vector((1, 0, 0)) if e % 2 else rumo.cross(Vector((1, 0, 0))).normalized()
        R = Matrix((rumo, eixo, rumo.cross(eixo))).transposed().to_4x4()
        k.toro(0.036, 0.0095, tuple(onde), R, ouro, 10, 5, esc=(1.45, 1, 1))
    k.pronto()

    # medalhão redondo com a letra B: nó à parte, pendurado no fim da corrente; o site balança este nó
    fim = caminho[-1]
    d = Peca("medalhao", pos=tuple(fim), ao=False)
    d.toro(0.045, 0.011, (0, -0.01, 0), rot(pi / 2), ouro, 14, 5)
    with d.em(mover(0, -0.245, 0) @ rot(pi / 2)):
        d.torno([(0.0, 0.022), (0.172, 0.022), (0.185, 0.03), (0.205, 0.03), (0.215, 0.018), (0.215, -0.018), (0.205, -0.03), (0.185, -0.03), (0.172, -0.022), (0.0, -0.022)], 40, ouro)
        d.cilindro(0.172, 0.172, 0.05, m=esmalte, seg=40)
    d.letra("B", 0.27, 0.008, (0.005, -0.245, 0.026), m=ouro)
    d.pronto()

    # pedestal com filete dourado na borda
    p = Peca("pedestal")
    aneis = [(1.2 * i / 6, B) for i in range(7)]
    p.torno(aneis + [(1.22, B), (1.25, B - 0.03), (1.25, B - 0.11), (1.22, B - 0.14), (0.0, B - 0.14)], 56, pedestal)
    p.toro(1.252, 0.014, (0, B - 0.045, 0), m=ouro, seg=56, lados=5)
    p.pronto()


# ---------------------------------------------------------
#  MEDALHA (certificados)
# ---------------------------------------------------------
def medalha():
    ouro = material("ouro", 0xE3BF6A, 0.25, 1)
    claro = material("ouro_claro", 0xFFF0C2, 0.2, 1)
    fitas = {-1: material("fita_agua", AGUA, 0.6), 1: material("fita_violeta", VIOLETA, 0.6)}
    listra = material("listra", 0xF4F1EA, 0.6)

    d = Peca("disco")
    meio = [(0.0, 0.045), (0.68, 0.045), (0.7, 0.06), (0.74, 0.06), (0.76, 0.045), (0.83, 0.045), (0.86, 0.08), (0.93, 0.086), (0.972, 0.06), (0.985, 0.025)]
    d.torno(meio + [(r, -y) for r, y in meio[::-1]], 72, ouro, r=rot(pi / 2))
    # pontinhos em volta, dos dois lados
    for i in range(36):
        a = tau * i / 36
        for s in (-1, 1):
            d.esfera(0.02, (0.795 * cos(a), 0.795 * sin(a), s * 0.047), ouro, (1, 1, 0.7), sub=1)
    # alça de cima e as duas barras por onde a fita passa
    d.toro(0.1, 0.026, (0, 1.03, 0), rot(pi / 2), ouro, 20, 8)
    for s in (-1, 1):
        R = rot(0, 0, s * 0.42)
        d.cilindro(0.03, 0.03, 0.5, tuple(Vector((s * 0.34, 1.55, -0.02)) + R @ Vector((0, -0.75, 0))), R @ rot(0, 0, pi / 2), ouro, 12, 0.008)
    d.pronto()

    # estrela lapidada, em relevo dos dois lados
    e = Peca("estrela", angulo=8)
    pts = [((0.26 if i % 2 else 0.62) * cos(tau * i / 10 + pi / 2), (0.26 if i % 2 else 0.62) * sin(tau * i / 10 + pi / 2)) for i in range(10)]
    t = bmesh.new()
    for s in (1, -1):
        topo = t.verts.new((0, 0, s * 0.15))
        borda = [t.verts.new((x, y, s * 0.04)) for x, y in pts]
        for i in range(10):
            face = [topo, borda[i], borda[(i + 1) % 10]]
            t.faces.new(face if s > 0 else face[::-1])
    e._junta(t, claro)
    e.pronto()

    # fita em V: duas tiras com listra no meio
    f = Peca("fita")
    for s in (-1, 1):
        with f.em(mover(s * 0.34, 1.55, -0.02) @ rot(0, 0, s * 0.42)):
            f.caixa(0.42, 1.5, 0.03, m=fitas[s], ch=0.006, div=0.4)
            for z in (-1, 1):
                f.caixa(0.07, 1.49, 0.004, (0, 0, z * 0.016), m=listra)
                for x in (-0.18, 0.18):
                    f.caixa(0.016, 1.49, 0.004, (x, 0, z * 0.016), m=listra)
    f.pronto()


def enxugar(caminho):
    """Regrava o GLB com as normais em inteiros de 16 bits e a cor dos vértices em 8 bits.
    O Three.js lê isso direto (extensão KHR_mesh_quantization), sem decodificador à parte."""
    dados = open(caminho, "rb").read()
    tam = struct.unpack_from("<I", dados, 12)[0]
    j = json.loads(dados[20 : 20 + tam])
    bruto = dados[20 + tam + 8 :]
    primitivas = [p for m in j["meshes"] for p in m["primitives"]]
    normais = {p["attributes"]["NORMAL"] for p in primitivas if "NORMAL" in p["attributes"]}
    cores = {p["attributes"]["COLOR_0"] for p in primitivas if "COLOR_0" in p["attributes"]}
    tipos = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    novo = bytearray()
    vistas = []
    for i, ac in enumerate(j["accessors"]):
        v = j["bufferViews"][ac["bufferView"]]
        assert "byteStride" not in v, "o exportador não devia intercalar atributos"
        n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[ac["type"]]
        a = np.frombuffer(bruto, dtype=tipos[ac["componentType"]], count=ac["count"] * n, offset=v.get("byteOffset", 0) + ac.get("byteOffset", 0)).reshape(-1, n)
        vista = {"buffer": 0, "byteOffset": len(novo)}
        if "target" in v:
            vista["target"] = v["target"]
        if i in normais and ac["componentType"] == 5126:
            q = np.zeros((len(a), 4), dtype=np.int16)  # 3 valores + 1 de enchimento: cada normal começa num múltiplo de 4 bytes
            q[:, :3] = np.round(np.clip(a, -1, 1) * 32767)
            a = q
            ac["componentType"] = 5122
            ac["normalized"] = True
            vista["byteStride"] = 8
        elif i in cores and ac["componentType"] == 5123:
            a = np.round(a / 257).astype(np.uint8)
            ac["componentType"] = 5121
        corpo = a.tobytes()
        vista["byteLength"] = len(corpo)
        novo += corpo + b"\0" * (-len(corpo) % 4)
        vistas.append(vista)
        ac["bufferView"] = len(vistas) - 1
        ac.pop("byteOffset", None)
    j["bufferViews"] = vistas
    j["buffers"] = [{"byteLength": len(novo)}]
    for chave in ("extensionsUsed", "extensionsRequired"):
        j[chave] = sorted(set(j.get(chave, [])) | {"KHR_mesh_quantization"})
    texto = json.dumps(j, separators=(",", ":")).encode()
    texto += b" " * (-len(texto) % 4)
    with open(caminho, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(texto) + 8 + len(novo)))
        f.write(struct.pack("<I4s", len(texto), b"JSON") + texto)
        f.write(struct.pack("<I4s", len(novo), b"BIN\0") + bytes(novo))


MODELOS = {"foguete": foguete, "satelite": satelite, "nucleo": nucleo, "predio": predio, "casa-solar": casa, "lampada": lampada, "caixas": caixas, "frasco": frasco, "medalha": medalha}


def limpar():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for grupo in (bpy.data.meshes, bpy.data.materials):
        for item in list(grupo):
            grupo.remove(item)
    PECAS.clear()


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    so = args[args.index("--so") + 1].split(",") if "--so" in args else list(MODELOS)
    os.makedirs(SAIDA, exist_ok=True)
    total = 0
    for nome in so:
        limpar()
        MODELOS[nome]()
        assar_oclusao()
        caminho = os.path.join(SAIDA, f"{nome}.glb")
        bpy.ops.export_scene.gltf(
            filepath=caminho,
            export_format="GLB",
            export_yup=False,
            export_apply=False,
            export_texcoords=False,
            export_vertex_color="ACTIVE",
            export_all_vertex_colors=False,
            export_animations=False,
            export_cameras=False,
            export_lights=False,
            export_skins=False,
            export_morph=False,
            export_extras=False,
        )
        enxugar(caminho)
        verts = sum(len(o.data.vertices) for o in bpy.data.objects if o.type == "MESH")
        peso = os.path.getsize(caminho)
        total += peso
        print(f"MODELO {nome}: {verts} vértices, {peso / 1024:.0f} KB")
    print(f"TOTAL: {total / 1024:.0f} KB")


main()

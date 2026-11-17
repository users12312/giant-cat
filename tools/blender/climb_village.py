# 오르기 시작 풀밭 소품(climb_props_build.py 가 불러 씀). 단위 = m(나 = 키 약 1.4m), 바닥 = y 0, 위 +y.
#  cv_bush 꽃 덤불 · cv_flowers 작은 꽃 무더기 · cv_fence 나무 울타리 한 칸(+x 로 2.4m) · cv_lamp 가로등 · cv_sign 길 안내 팻말 · cv_rock 둥근 돌 · cv_grass 풀 한 포기
import bpy, math
from mathutils import Vector
import cosmetics_lib as L
from cosmetics_lib import E, lin, mix, norm

TAU = math.pi * 2


def _ring(n, off=0.0):
    return [off + i * TAU / n for i in range(n)]


def _shine(c, n, k=0.2, d=(-0.3, 0.8, 0.5)):
    s = max(0.0, n.dot(norm(d)))
    return mix(c, Vector((1, 1, 1)), k * s ** 6)


def _mk(name, el, tris, col, res=0.03):
    return L.paint(L.reduce(L.meta(name, el, res=res), tris), col)


def bush():
    leaf = [E((0, 0.55, 0), 0.62), E((0.55, 0.42, 0.1), 0.48), E((-0.5, 0.45, -0.05), 0.5), E((0.1, 0.4, 0.5), 0.45), E((-0.05, 0.42, -0.5), 0.45), E((0.15, 0.95, 0.05), 0.4)]
    fl = []
    for i, (x, y, z) in enumerate(((0.3, 1.05, 0.45), (-0.45, 0.85, 0.42), (0.7, 0.7, 0.35), (-0.2, 1.2, -0.1), (0.05, 0.62, 0.86), (-0.75, 0.6, -0.2))):
        fl.append(E((x, y, z), 0.1))
    return [_mk('vbL', leaf, 190, lambda p, n: _shine(mix(lin('#4f9a46'), lin('#8ed06a'), p.y / 1.3), n, 0.15)),
            _mk('vbF', fl, 48, lambda p, n: _shine(lin('#ff9fbe'), n, 0.4), res=0.012)]


def flowers():
    leaf = [E((0, 0.08, 0), (0.42, 0.14, 0.42)), E((0.2, 0.1, 0.18), 0.14), E((-0.22, 0.1, 0.1), 0.14)]
    heads, mids = [], []
    for i, a in enumerate(_ring(5, 0.4)):
        r = 0.22 + 0.06 * (i % 2)
        p = (math.cos(a) * r, 0.3 + 0.08 * (i % 3), math.sin(a) * r)
        heads.append(E(p, (0.11, 0.05, 0.11)))
        mids.append(E((p[0], p[1] + 0.035, p[2]), 0.04))
    cols = ['#fff6ea', '#ffd84a', '#ff9fbe']
    return [_mk('vfL', leaf, 50, lambda p, n: mix(lin('#4f9a46'), lin('#8ed06a'), p.y / 0.25)),
            _mk('vfH', heads, 70, lambda p, n: _shine(lin(cols[int((math.atan2(p.z, p.x) + 4) * 0.8) % 3]), n, 0.3), res=0.01),
            _mk('vfM', mids, 24, lambda p, n: lin('#f3a52a'), res=0.008)]


def fence():
    wood = []
    for x in (0.2, 1.2, 2.2):
        wood.append(E((x, 0.55, 0), 0.09, ax=(0, 1, 0), cap=0.5))
        wood.append(E((x, 1.08, 0), (0.11, 0.08, 0.06)))
    rails = [E((1.2, y, 0.06), 0.06, ax=(1, 0, 0), cap=1.15) for y in (0.38, 0.78)]
    return [_mk('vwP', wood, 110, lambda p, n: _shine(mix(lin('#d9b07a'), lin('#f6e3c3'), p.y / 1.1), n, 0.15), res=0.018),
            _mk('vwR', rails, 40, lambda p, n: lin('#e2bf8e'), res=0.018)]


def lamp():
    post = [E((0, 1.25, 0), 0.07, ax=(0, 1, 0), cap=1.2), E((0, 0.08, 0), (0.22, 0.1, 0.22))]
    cap = [E((0, 2.88, 0), (0.28, 0.1, 0.28)), E((0, 2.98, 0), 0.07)]
    glob = [E((0, 2.62, 0), (0.22, 0.26, 0.22))]
    return [_mk('vlP', post, 70, lambda p, n: _shine(lin('#4d6b5a'), n, 0.3), res=0.02),
            _mk('vlC', cap, 40, lambda p, n: _shine(lin('#3f5a4b'), n, 0.3), res=0.015),
            _mk('vlG', glob, 50, lambda p, n: mix(lin('#ffd776'), lin('#fff6d8'), n.y * 0.5 + 0.5), res=0.015)]


def sign():
    post = [E((0, 0.7, 0), 0.08, ax=(0, 1, 0), cap=0.7)]
    board = [E((0.0, 1.45, 0.05), (0.5, 0.2, 0.06)), E((0.48, 1.45, 0.05), (0.2, 0.2, 0.06), ax=(0.7, 0.7, 0))]
    arrow = [E((0.0, 1.45, 0.12), 0.035, ax=(1, 0, 0), cap=0.25), E((0.3, 1.5, 0.12), 0.035, ax=(-0.7, 0.7, 0), cap=0.08), E((0.3, 1.4, 0.12), 0.035, ax=(-0.7, -0.7, 0), cap=0.08)]
    return [_mk('vsP', post, 36, lambda p, n: lin('#9a6a3e'), res=0.02),
            _mk('vsB', board, 60, lambda p, n: _shine(lin('#f2d3a0'), n, 0.2), res=0.015),
            _mk('vsA', arrow, 36, lambda p, n: lin('#c0563c'), res=0.008)]


def rock():
    el = [E((0, 0.18, 0), (0.42, 0.26, 0.36)), E((0.32, 0.12, 0.15), (0.24, 0.16, 0.22)), E((-0.25, 0.1, -0.12), 0.18)]
    return [_mk('vr', el, 60, lambda p, n: _shine(mix(lin('#a99d8e'), lin('#ddd3c4'), p.y / 0.45), n, 0.25), res=0.02)]


def grass():
    import bmesh
    from cosmetics_lib import G
    bm = bmesh.new()
    for i, a in enumerate(_ring(5, 0.3)):
        h = 0.32 + 0.1 * (i % 3) / 2
        lean = Vector((math.cos(a), 0, math.sin(a))) * 0.1
        b = Vector((math.cos(a), 0, math.sin(a))) * 0.04
        s = Vector((-math.sin(a), 0, math.cos(a))) * 0.045
        v0, v1 = bm.verts.new(G(*(b - s))), bm.verts.new(G(*(b + s)))
        v2 = bm.verts.new(G(*(b + lean + Vector((0, h, 0)))))
        bm.faces.new((v0, v1, v2))
    me = bpy.data.meshes.new('vg'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('vg', me); bpy.context.scene.collection.objects.link(ob)
    L.smooth(ob)
    return [L.paint(ob, lambda p, n: mix(lin('#5ea34d'), lin('#a6db7a'), p.y / 0.4))]


VILLAGE = [('cv_bush', bush, 0.5), ('cv_flowers', flowers, 0.2), ('cv_fence', fence, 0.3), ('cv_lamp', lamp, 0.3),
           ('cv_sign', sign, 0.3), ('cv_rock', rock, 0.3), ('cv_grass', grass, 0.05)]

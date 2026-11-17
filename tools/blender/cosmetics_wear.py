# 목·등 꾸미기 모델(cosmetics_build.py 가 불러 씀): 방울 목걸이 · 작은 배낭. (목도리·천사 날개는 만들어 봤으나 소시지·손 모양처럼 보여 뺐다 — 11-18)
# 좌표·단위(게임 기준 위 +y · 앞 +z):
#  cos_collar : 몸 둘레 고리. 고리 축 = +y, 앞 = +z, 고리 반지름 = 1(몸 반지름 단위). 게임이 몸 단면을 재서 각도마다 반지름을 맞춤(바깥으로 밀기만, 모양은 그대로)
#  cos_pack  : 등에 닿는 면 가운데 원점, 바깥(등에서 멀어지는 쪽) = +z, 위 +y, 키 약 1
import bpy, bmesh, math
from mathutils import Vector, Matrix
import cosmetics_lib as L
from cosmetics_lib import E, G, lin, mix, norm

TAU = math.pi * 2


def _ring(n, off=0.0):
    return [off + i * TAU / n for i in range(n)]


def _shine(c, n, k=0.25, d=(-0.35, 0.65, 0.68)):
    s = max(0.0, n.dot(norm(d)))
    return mix(c, Vector((1, 1, 1)), k * s ** 6)


def _torus(name, R, r, at, normal, segs=(16, 6)):
    bm = bmesh.new()
    nn = norm(normal)
    a = norm(Vector((0, 1, 0)).cross(nn)) if abs(nn.y) < 0.9 else Vector((1, 0, 0))
    b = nn.cross(a)
    rows = []
    for i in range(segs[0]):
        u = i * TAU / segs[0]
        c = Vector(at) + (a * math.cos(u) + b * math.sin(u)) * R
        out = norm(c - Vector(at))
        rows.append([bm.verts.new(G(*(c + (out * math.cos(v) + nn * math.sin(v)) * r))) for v in _ring(segs[1])])
    for i in range(segs[0]):
        for j in range(segs[1]):
            i2, j2 = (i + 1) % segs[0], (j + 1) % segs[1]
            bm.faces.new((rows[i][j], rows[i2][j], rows[i2][j2], rows[i][j2]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    L.smooth(ob)
    return ob


def _band(r, semi, n=30, y=0.0):
    out = []
    for a in _ring(n):
        d, t = Vector((math.sin(a), 0, math.cos(a))), Vector((math.cos(a), 0, -math.sin(a)))
        out.append(E(d * r + Vector((0, y, 0)), semi, ax=t, up=d))
    return out


# ── 방울 목걸이: 빨간 가죽 띠(위아래 테가 살짝 진함) + 앞에 금방울(가운데 줄·아래 틈·작은 구멍) + 방울 고리
def collar():
    band = L.meta('clB', _band(1.0, (0.12, 0.12, 0.06), n=52), res=0.012)
    bc = Vector((0, -0.2, 1.2))
    bell = L.meta('clG', [E(bc, 0.2), E(bc + Vector((0, 0.08, -0.01)), 0.155),
                          E(bc + Vector((0, -0.14, 0.12)), (0.13, 0.026, 0.07), neg=True),
                          E(bc + Vector((0, -0.09, 0.19)), 0.04, neg=True)], res=0.008)
    loop = _torus('clL', 0.055, 0.02, bc + Vector((0, 0.2, -0.02)), (0, 0, 1))
    red = lin('#e3404c')

    def bandc(p, n):
        e = abs(p.y) / 0.12
        return _shine(mix(red, lin('#a82634'), (e - 0.55) / 0.45), n, 0.3)

    def bellc(p, n):
        q = p - bc
        c = mix(lin('#e09a18'), lin('#ffd84a'), n.y * 0.5 + 0.5)
        c = mix(c, lin('#b8740e'), 1 - min(1.0, abs(q.y + 0.005) / 0.02))  # 가운데 줄
        return _shine(c, n, 0.7)
    return [L.paint(L.reduce(band, 620), bandc), L.paint(L.reduce(bell, 380), bellc),
            L.paint(loop, lambda p, n: _shine(lin('#f2b632'), n, 0.5))]


# ── 작은 배낭: 둥근 상자 몸통(하늘색) + 위를 덮고 앞으로 내려온 뚜껑(진한 파랑) + 금 똑딱이 + 크림색 앞주머니 + 손잡이 고리
def pack():
    body = L.meta('pkB', [E((0, 0, 0.2), 0.14, cube=(0.3, 0.36, 0.13))], res=0.012)
    flap = L.meta('pkF', [E((0, 0.42, 0.2), 0.07, cube=(0.33, 0.035, 0.17)), E((0, 0.3, 0.42), 0.07, cube=(0.27, 0.12, 0.012))], res=0.01)
    clasp = L.meta('pkC', [E((0, 0.18, 0.49), 0.05, cube=(0.03, 0.02, 0.008))], res=0.006)
    pocket = L.meta('pkP', [E((0, -0.17, 0.4), 0.08, cube=(0.18, 0.09, 0.03))], res=0.008)
    handle = _torus('pkH', 0.09, 0.024, (0, 0.5, 0.17), (0, 0, 1))
    return [L.paint(L.reduce(body, 420), lambda p, n: _shine(mix(lin('#2f86b4'), lin('#5ab6e0'), (p.y + 0.4) / 0.8), n, 0.25)),
            L.paint(L.reduce(flap, 320), lambda p, n: _shine(mix(lin('#1f5f8c'), lin('#2f78a8'), n.y * 0.5 + 0.5), n, 0.3)),
            L.paint(L.reduce(clasp, 80), lambda p, n: _shine(lin('#ffc93c'), n, 0.6)),
            L.paint(L.reduce(pocket, 220), lambda p, n: _shine(mix(lin('#f0d3a4'), lin('#fff3dc'), n.z * 0.5 + 0.5), n, 0.2)),
            L.paint(handle, lambda p, n: lin('#1f5f8c'))]


WEAR = [('cos_collar', collar, 0.3), ('cos_pack', pack, 0.35)]

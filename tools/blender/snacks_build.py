# 간식 배달 모델(docs/배달-설계.md 3장): 기본 간식(발바닥 쿠키) · 생선 · 황금 생선 + 거대 고양이 '벌린 입'(입안 덮개) → _원본모델/snacks/snacks.glb → (gltfpack) public/models/snacks.glb
# 사용: sh tools/blender/build_snacks.sh  (블렌더 배경 실행, 무작위 없음 — 다시 돌려도 같은 결과)
# 만드는 법은 오르기 발판(climb_props_build.py)·꾸미기와 같은 점토 결: 메타볼 → 메시 줄이기 → 꼭짓점 색 → 빛 가림(AO) 굽기.
# 좌표(게임 기준, m): 위 +y · 앞 +z. 간식은 바닥 y 0 에 놓임(등에 쌓을 때 높이 = 모델 키).
# 게임 쪽: lab/climb/climbSnackView.ts(간식 인스턴싱) · lab/climb/climbMouth.ts(입: 위 가장자리 y 0, 아래로 1 — 벌린 만큼 y 로 늘림)
import bpy, sys, os, math
from mathutils import Vector
sys.path.insert(0, os.path.dirname(__file__))
import cosmetics_lib as L
from cosmetics_lib import E, lin, mix, norm

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
WORK = os.path.join(ROOT, '_원본모델', 'snacks')
os.makedirs(WORK, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
TAU = math.pi * 2


def V(*a):
    return Vector(a)


def shine(c, n, k=0.25, d=(-0.3, 0.8, 0.5)):
    s = max(0.0, n.dot(norm(d)))
    return mix(c, Vector((1, 1, 1)), k * s ** 6)


def mk(name, elems, tris, col, res=0.012):
    ob = L.meta(name, elems, res=res)
    L.reduce(ob, tris)
    return L.paint(ob, col)


def ground(obs):
    """가장 낮은 점을 y 0 에"""
    lo = min(L.unG(v.co).y for o in obs for v in o.data.vertices)
    for o in obs:
        for v in o.data.vertices:
            p = L.unG(v.co); p.y -= lo; v.co = L.G(*p)
        o.data.update()
    return obs


# ── 기본 간식: 통통한 발바닥 쿠키. 노릇한 쿠키(가장자리·바닥은 더 구움) + 윗면에 분홍 발바닥(큰 볼록 하나 + 발가락 넷)
def cookie():
    R, H = 0.27, 0.12
    body = [E((0, H, 0), (R, H, R)), E((0, H * 1.35, 0), (R * 0.78, H, R * 0.78))]
    tan, toast, light = lin('#f7c97c'), lin('#d08d45'), lin('#ffe9b8')

    def col(p, n):
        rr = math.hypot(p.x, p.z) / R
        c = mix(light, tan, min(1, rr * 1.1))  # 가운데 밝고
        c = mix(c, toast, max(0.0, (rr - 0.75) / 0.3) * 0.7 + max(0.0, (H * 0.8 - p.y) / (H * 0.8)) * 0.6)  # 가장자리·바닥 구움
        return shine(c, n, 0.18)
    ck = mk('sn_ck', body, 150, col, res=0.014)
    top = max(L.unG(v.co).y for v in ck.data.vertices)
    pink = lin('#ff9fb0')
    pad = [E((0, top - 0.014, 0.045), (0.105, 0.032, 0.085)), E((0, top - 0.014, 0.075), (0.085, 0.03, 0.06))]
    toes = [E((math.sin(a) * 0.15, top - 0.03 * abs(math.sin(a)) - 0.012, -math.cos(a) * 0.14 + 0.03), (0.042, 0.026, 0.048)) for a in (-1.0, -0.34, 0.34, 1.0)]
    pp = mk('sn_ckp', pad, 48, lambda p, n: shine(pink, n, 0.35), res=0.008)
    tt = [mk('sn_ckt%d' % i, [e], 20, lambda p, n: shine(pink, n, 0.35), res=0.008) for i, e in enumerate(toes)]
    return ground([ck, pp] + tt)


# ── 생선: 통통한 물고기(누워 있음, 머리 +x). 등 진하고 배 밝게 + 꼬리지느러미 + 등지느러미 + 동그란 눈(양쪽)
def fish(name, back, belly, fin, eye='#3b2626', glow=0.0):
    el = [E((0.05, 0.13, 0), (0.2, 0.13, 0.15)), E((0.14, 0.125, 0), (0.13, 0.12, 0.135)), E((-0.12, 0.12, 0), (0.12, 0.09, 0.1))]
    el += [E((-0.24, 0.12, 0.0), (0.05, 0.04, 0.05))]
    cb, cl, cf = lin(back), lin(belly), lin(fin)

    def col(p, n):
        t = max(0.0, min(1.0, (p.y - 0.06) / 0.16))
        c = mix(cl, cb, t * t * (3 - 2 * t))
        return shine(c, n, 0.3 + glow)
    body = mk(name + '_b', el, 170, col, res=0.012)
    # 꼬리지느러미: 두 갈래 통통 잎
    tail = [E((-0.3, 0.16, 0.0), (0.07, 0.08, 0.035), ax=(1, 0.9, 0), up=(0, 0, 1)), E((-0.3, 0.08, 0.0), (0.07, 0.08, 0.035), ax=(1, -0.9, 0), up=(0, 0, 1)),
            E((-0.37, 0.215, 0.0), (0.06, 0.06, 0.03)), E((-0.37, 0.025, 0.0), (0.06, 0.06, 0.03))]
    tl = mk(name + '_t', tail, 60, lambda p, n: shine(mix(cf, cb, 0.25), n, 0.3 + glow), res=0.01)
    dorsal = mk(name + '_d', [E((0.0, 0.255, 0), (0.08, 0.045, 0.022), ax=(1, 0.3, 0), up=(0, 0, 1))], 24, lambda p, n: shine(cf, n, 0.3 + glow), res=0.01)
    eyes = [mk(name + '_e%d' % i, [E((0.2, 0.155, s * 0.122), (0.04, 0.045, 0.03), ax=(1, 0, 0), up=(0, 0, s))], 24, lambda p, n: shine(lin(eye), n, 0.2), res=0.006) for i, s in enumerate((1, -1))]
    hi = [mk(name + '_h%d' % i, [E((0.212, 0.172, s * 0.145), 0.013)], 8, lambda p, n: lin('#ffffff'), res=0.004) for i, s in enumerate((1, -1))]
    blush = [mk(name + '_k%d' % i, [E((0.15, 0.1, s * 0.13), (0.03, 0.018, 0.008), ax=(1, 0, 0), up=(0, 0, s))], 10, lambda p, n: lin('#ff9db0'), res=0.005) for i, s in enumerate((1, -1))]
    return ground([body, tl, dorsal] + eyes + hi + blush)


# ── 벌린 입(입안 덮개): 고양이 얼굴 앞에 붙여 벌린 만큼 아래로 늘림. 위 가장자리 y 0 · 아래 y -1 · 폭 x -0.5~0.5 · 앞 +z(오목하게 들어감)
#    진한 입술 테 → 안은 짙은 장밋빛(안쪽일수록 어둡게) · 아래에 분홍 혀 · 위 양 끝에 작은 송곳니
def mouth():
    import bmesh
    NU, NV = 22, 8
    lip, inner, deep = lin('#4a2a26'), lin('#9c3f4c'), lin('#4a1622')
    bm = bmesh.new()
    rows = []
    def edge(a):  # 둘레: 위는 납작(가운데 살짝 들어감 = 인중), 아래는 둥글게
        x = math.sin(a) * 0.5
        y = -0.5 - math.cos(a) * 0.5
        if y > -0.25:
            y = -0.25 + (y + 0.25) * 0.55 - 0.03 * math.exp(-(x / 0.08) ** 2)
        return x, y
    for i in range(NU):
        a = i * TAU / NU
        ex, ey = edge(a)
        row = []
        for j in range(1, NV + 1):
            k = j / NV
            x, y = ex * k, -0.45 + (ey + 0.45) * k
            z = -0.12 * (1 - k * k)  # 가운데 깊이
            row.append(bm.verts.new(L.G(x, y, z)))
        rows.append(row)
    c = bm.verts.new(L.G(0, -0.45, -0.12))
    for i in range(NU):
        i2 = (i + 1) % NU
        bm.faces.new((c, rows[i][0], rows[i2][0]))
        for j in range(NV - 1):
            bm.faces.new((rows[i][j], rows[i][j + 1], rows[i2][j + 1], rows[i2][j]))
    me = bpy.data.meshes.new('sn_mouth_c'); bm.to_mesh(me); bm.free()
    cav = bpy.data.objects.new('sn_mouth_c', me); bpy.context.scene.collection.objects.link(cav)
    L.smooth(cav)

    def col(p, n):
        # 둘레까지 비율(대략): 가운데(0,-0.45) 기준
        r = min(1.0, math.hypot(p.x / 0.5, (p.y + 0.45) / 0.5))
        c = mix(deep, inner, min(1, r * 1.3))
        return mix(c, lip, max(0.0, (r - 0.82) / 0.18))
    L.paint(cav, col)
    # 입술 테(두툼한 고리): 둘레를 따라 작은 공을 이어 붙인 점토 띠
    bm2 = bmesh.new(); NR, SR, rr = 36, 8, 0.05
    ring_ = []
    for i in range(NR):
        a = i * TAU / NR
        ex, ey = edge(a); fx, fy = edge(a + 0.01)
        tx, ty = fx - ex, fy - ey; tl_ = math.hypot(tx, ty) or 1; nx, ny = ty / tl_, -tx / tl_  # 바깥 방향
        ring_.append([bm2.verts.new(L.G(ex + nx * rr * 0.3 + nx * math.cos(b) * rr, ey + ny * rr * 0.3 + ny * math.cos(b) * rr, 0.01 + math.sin(b) * rr * 0.8)) for b in [k * TAU / SR for k in range(SR)]])
    for i in range(NR):
        i2 = (i + 1) % NR
        for j in range(SR):
            j2 = (j + 1) % SR
            bm2.faces.new((ring_[i][j], ring_[i2][j], ring_[i2][j2], ring_[i][j2]))
    me2 = bpy.data.meshes.new('sn_mouth_r'); bm2.to_mesh(me2); bm2.free()
    rm = bpy.data.objects.new('sn_mouth_r', me2); bpy.context.scene.collection.objects.link(rm)
    L.smooth(rm); L.paint(rm, lambda p, n: shine(lip, n, 0.12))
    tongue = mk('sn_mouth_t', [E((0, -0.78, -0.04), (0.27, 0.09, 0.1)), E((0, -0.68, -0.06), (0.22, 0.1, 0.08))], 120,
                lambda p, n: shine(mix(lin('#e97a8c'), lin('#ffb0bd'), max(0.0, n.y)), n, 0.3), res=0.012)
    fangs = []
    for s in (1, -1):
        fangs.append(mk('sn_mouth_f%d' % (s > 0), [E((s * 0.3, -0.3, 0.0), 0.04), E((s * 0.295, -0.36, 0.0), 0.03), E((s * 0.29, -0.41, 0.0), 0.016)], 30,
                        lambda p, n: shine(lin('#fff6ea'), n, 0.4), res=0.006))
    parts = [cav, rm, tongue] + fangs
    for o in parts:  # 고양이 주둥이 둥근 면을 따라 양옆을 뒤로 감쌈(옆에서 봐도 얼굴에 붙어 보이게)
        for v in o.data.vertices:
            p = L.unG(v.co); p.z -= 0.55 * (2 * p.x) ** 2; v.co = L.G(*p)
        o.data.update()
    return parts


ITEMS = [('sn_basic', cookie, 0.12), ('sn_fish', lambda: fish('sn_fish', '#6f9cc6', '#eef3f6', '#9cc4e6'), 0.12),
         ('sn_gold', lambda: fish('sn_gold', '#f0a51c', '#fff0a8', '#ffd24a', eye='#5a3412', glow=0.15), 0.12), ('sn_mouth', mouth, 0.25)]
LO = 60  # 먼 간식(발판 위, 카메라에서 멀 때): 실루엣·색만
done = []
for name, make, ao in ITEMS:
    ob = L.join(name, make())
    L.bake_ao(ob, ao)
    done.append(ob)
    print('ITEM', name, L.tris(ob), 'tris', [round(x, 3) for x in ob.dimensions])
    if name != 'sn_mouth':
        lo = ob.copy(); lo.data = ob.data.copy(); lo.name = name + '_lo'; lo.data.name = name + '_lo'
        bpy.context.scene.collection.objects.link(lo)
        L.reduce(lo, LO)
        done.append(lo)
        print('ITEM', lo.name, L.tris(lo), 'tris')
L.export(done, os.path.join(WORK, 'snacks.glb'))

# 간식 배달 모델(docs/배달-설계.md 3장): 기본 간식(발바닥 쿠키) · 생선 · 황금 생선 + 거대 고양이 혀(먹고 나서 입가 핥기) → _원본모델/snacks/snacks.glb → (gltfpack) public/models/snacks.glb
# 사용: sh tools/blender/build_snacks.sh  (블렌더 배경 실행, 무작위 없음 — 다시 돌려도 같은 결과)
# 만드는 법은 오르기 발판(climb_props_build.py)·꾸미기와 같은 점토 결: 메타볼 → 메시 줄이기 → 꼭짓점 색 → 빛 가림(AO) 굽기.
# 좌표(게임 기준, m): 위 +y · 앞 +z. 간식은 바닥 y 0 에 놓임(등에 쌓을 때 높이 = 모델 키).
# 게임 쪽: lab/climb/climbSnack.ts(간식 인스턴싱) · lab/climb/climbMouth.ts(혀: 뿌리 z 0 → 끝 z 1)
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


# ── 고양이 혀(먹고 나서 입가를 한 번 핥음): 뿌리 z 0 → 끝 z 1(앞), 폭 x ±0.5, 납작하고 끝이 둥글며 살짝 위로 말림.
#    윗면 가운데 골(조금 진함) · 끝은 밝은 분홍 · 아래·옆은 조금 진한 분홍. 게임은 뿌리를 입선 안쪽에 두고 앞으로 내밀었다 위로 쓸어 올림(lab/climb/climbMouth.ts)
def tongue():
    import bmesh
    NU, NV = 16, 18
    top, side, tip, groove = lin('#f4889a'), lin('#d9667c'), lin('#ffb2c0'), lin('#d86a80')
    bm = bmesh.new()
    rows = []
    def wid(u):  # 폭(반): 뿌리 조금 좁고 가운데 넓고 끝은 둥글게 닫힘
        if u < 0.45:
            return 0.5 * (0.82 + 0.18 * u / 0.45)
        k = (u - 0.45) / 0.55
        return 0.5 * math.sqrt(max(0.0, 1 - k ** 2.2))
    for i in range(NU + 1):
        u = i / NU
        w = max(0.012, wid(u)); t = 0.12 * (1 - 0.45 * u)
        curl = 0.16 * u ** 3  # 끝이 살짝 위로
        row = []
        for j in range(NV):
            a = j * TAU / NV
            x, y = math.cos(a) * w, math.sin(a) * t
            if y > 0:
                y *= 0.75 - 0.35 * math.exp(-(x / max(0.05, w * 0.22)) ** 2)  # 윗면 납작 + 가운데 골
            row.append(bm.verts.new(L.G(x, y + curl, u)))
        rows.append(row)
    for i in range(NU):
        for j in range(NV):
            j2 = (j + 1) % NV
            bm.faces.new((rows[i][j], rows[i][j2], rows[i + 1][j2], rows[i + 1][j]))
    bm.faces.new(rows[0][::-1])
    me = bpy.data.meshes.new('sn_tongue_m'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('sn_tongue_m', me); bpy.context.scene.collection.objects.link(ob)
    L.smooth(ob)
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.view_layer.objects:
        o.select_set(o == ob)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')

    def col(p, n):
        c = mix(side, top, max(0.0, n.y) ** 0.7)
        if n.y > 0.3:
            c = mix(c, groove, math.exp(-(p.x / 0.05) ** 2) * 0.55 * min(1, p.z / 0.3))
        c = mix(c, tip, max(0.0, (p.z - 0.6) / 0.4) * 0.8)
        return shine(c, n, 0.35)
    L.paint(ob, col)
    return [ob]


ITEMS = [('sn_basic', cookie, 0.12), ('sn_fish', lambda: fish('sn_fish', '#6f9cc6', '#eef3f6', '#9cc4e6'), 0.12),
         ('sn_gold', lambda: fish('sn_gold', '#f0a51c', '#fff0a8', '#ffd24a', eye='#5a3412', glow=0.15), 0.12), ('sn_tongue', tongue, 0)]  # 혀는 얇아 빛 가림을 구우면 속이 어두워짐 → 안 구움
LO = 60  # 먼 간식(발판 위, 카메라에서 멀 때): 실루엣·색만
done = []
for name, make, ao in ITEMS:
    ob = L.join(name, make())
    if ao > 0:
        L.bake_ao(ob, ao)
    done.append(ob)
    print('ITEM', name, L.tris(ob), 'tris', [round(x, 3) for x in ob.dimensions])
    if name != 'sn_tongue':
        lo = ob.copy(); lo.data = ob.data.copy(); lo.name = name + '_lo'; lo.data.name = name + '_lo'
        bpy.context.scene.collection.objects.link(lo)
        L.reduce(lo, LO)
        done.append(lo)
        print('ITEM', lo.name, L.tris(lo), 'tris')
L.export(done, os.path.join(WORK, 'snacks.glb'))

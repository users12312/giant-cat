# 오르기 발판 3D 모델 만들기(털 뭉치 방석·방울·리본·털실 공·발바닥 방석·구름·목줄·수염 그네·깃발 방석·깃발·귀끝 별·선물 털실)
# + 시작 풀밭 소품(climb_village.py) → _원본모델/climb/climb-props.glb → (gltfpack) public/models/climb-props.glb
# 사용: sh tools/blender/build_climb_props.sh  (블렌더 배경 실행, 다시 돌리면 같은 결과 — 무작위 없음)
# 만드는 법은 꾸미기(cosmetics_build.py)와 같음: 메타볼(말랑한 점토 덩어리) → 윗면 부드럽게 눌러 평평하게 → 메시 줄이기 → 꼭짓점 색 → 빛 가림(AO) 굽기.
# 좌표(게임 기준): 위 +y · 바깥(고양이 털에서 멀어지는 쪽) +z. 크기 1 = 발판 반지름. 밟는 윗면 = y 0(가운데 둘레 반지름 약 0.85~1 이 평평).
# 게임 쪽: lab/climb/climbProps.ts(불러오기·인스턴싱) · lab/climb/climbHolds.ts(종류 → 모델)
import bpy, sys, os, math
from mathutils import Vector
sys.path.insert(0, os.path.dirname(__file__))
import cosmetics_lib as L
from cosmetics_lib import E, G, lin, mix, norm

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
WORK = os.path.join(ROOT, '_원본모델', 'climb')
os.makedirs(WORK, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
TAU = math.pi * 2
RES = 0.022  # 메타볼 촘촘함(크기 약 2 짜리 물건)


def ring(n, off=0.0):
    return [off + i * TAU / n for i in range(n)]


def V(*a):
    return Vector(a)


def grad(stops):
    cs = [(t, lin(h)) for t, h in stops]

    def f(t):
        if t <= cs[0][0]:
            return cs[0][1].copy()
        for (t0, c0), (t1, c1) in zip(cs, cs[1:]):
            if t <= t1:
                return mix(c0, c1, (t - t0) / (t1 - t0))
        return cs[-1][1].copy()
    return f


def shine(c, n, k=0.22, d=(-0.3, 0.8, 0.5)):
    s = max(0.0, n.dot(norm(d)))
    return mix(c, Vector((1, 1, 1)), k * s ** 6)


def press(ob, top=0.0, soft=0.12):
    """윗면을 부드럽게 눌러 평평하게: top - soft 위의 점은 top 에 다가가게(tanh). 그 뒤 가장 높은 점 = top"""
    y0 = top - soft
    for v in ob.data.vertices:
        p = L.unG(v.co)
        if p.y > y0:
            p.y = y0 + soft * math.tanh((p.y - y0) / soft)
        v.co = G(*p)
    hi = max(L.unG(v.co).y for v in ob.data.vertices)
    for v in ob.data.vertices:
        p = L.unG(v.co); p.y += top - hi; v.co = G(*p)
    ob.data.update()
    return ob


def lock(base, d, length, r0, droop=0.55, n=4, curl=0.0):
    """털 한 가닥 다발: base 에서 d 방향으로 뻗으며 아래로 처지고 끝이 가늘어짐(공 n 개가 녹아 붙어 물방울 모양)"""
    d = norm(d)
    side = norm(d.cross(V(0, 1, 0))) if abs(d.y) < 0.9 else V(1, 0, 0)
    out = []
    for k in range(n):
        t = k / (n - 1)
        p = base + d * (length * t) + V(0, -droop * t * t, 0) + side * (curl * t * t)
        out.append(E(tuple(p), max(0.09, r0 * (1 - t * 0.6))))
    return out


def mk(name, elems, tris, col, top=None, soft=0.12, res=RES):
    ob = L.meta(name, elems, res=res)
    if top is not None:
        press(ob, top, soft)
    L.reduce(ob, tris)
    return L.paint(ob, col)


def tube(name, pts, radii, sides=6, col=None):
    """점들을 잇는 굵기가 바뀌는 관(수염·막대). 끝은 둥근 공으로 막지 않고 좁힘"""
    import bmesh
    bm = bmesh.new()
    rows = []
    for i, p in enumerate(pts):
        a = norm(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)])
        u = norm(a.cross(V(0, 1, 0))) if abs(a.y) < 0.95 else V(1, 0, 0)
        w = a.cross(u)
        rows.append([bm.verts.new(G(*(p + (u * math.cos(s) + w * math.sin(s)) * radii[i]))) for s in ring(sides)])
    for i in range(len(rows) - 1):
        for j in range(sides):
            j2 = (j + 1) % sides
            bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][j2], rows[i][j2]))
    bm.faces.new(rows[-1][::-1])
    bm.faces.new(rows[0])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    L.smooth(ob)
    return L.paint(ob, col) if col else ob


def torus(name, R, r, normal, sy=1.0, segs=(18, 5), cy=0.0):
    import bmesh
    bm = bmesh.new()
    nn = norm(normal)
    a = norm(V(0, 1, 0).cross(nn)) if abs(nn.y) < 0.9 else V(1, 0, 0)
    b = nn.cross(a)
    rows = []
    for i in range(segs[0]):
        u = i * TAU / segs[0]
        c = (a * math.cos(u) + b * math.sin(u)) * R
        o = norm(c)
        row = []
        for v in ring(segs[1]):
            p = c + (o * math.cos(v) + nn * math.sin(v)) * r
            row.append(bm.verts.new(G(p.x, p.y * sy + cy, p.z)))
        rows.append(row)
    for i in range(segs[0]):
        for j in range(segs[1]):
            i2, j2 = (i + 1) % segs[0], (j + 1) % segs[1]
            bm.faces.new((rows[i][j], rows[i2][j], rows[i2][j2], rows[i][j2]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    L.smooth(ob)
    return ob


def spiky(name, dirs, base, K=0.04, W=0.55, sub=5, swirl=0.0, round_=False):
    """솜털 덩어리(꾸미기 솜털 끝과 같은 방법): 타원 공에서 끝이 뾰족한 털 다발이 뻗어 나옴.
    dirs = [(방향, 길이)], base = (가로 반지름, 세로 반지름, 가운데 y). 다발끼리 부드러운 최댓값으로 이어 골이 또렷. swirl = 끝이 둘레 방향으로 쓸림"""
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    ds = [(norm(d), l) for d, l in dirs]
    for v in bm.verts:
        d = L.unG(v.co).normalized()
        acc = 0.0
        for a, l in ds:
            ph = math.acos(max(-1.0, min(1.0, d.dot(a))))
            q = max(0.0, 1 - ph / W)
            f = math.sqrt(max(0.0, 1 - (1 - q) ** 2)) if round_ else 0.6 * (1 - (1 - q) ** 2) + 0.4 * q * q
            acc += math.exp(l * f / K)
        h = K * math.log(acc / len(ds) + 1e-9) if acc > 0 else 0.0
        h = max(0.0, h)
        p = V(d.x * base[0], d.y * base[1] + base[2], d.z * base[0]) + d * h
        if swirl and h > 0:  # 끝으로 갈수록 둘레 방향으로 쓸림
            t = norm(V(-d.z, 0, d.x)); p += t * swirl * h * h
        v.co = G(*p)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    L.smooth(ob)
    return ob


# ── 털 뭉치 방석: 몽실한 크림 솜뭉치(윗면은 둥근 솜 혹 여럿이 부드럽게 눌린 언덕 — 컵케이크처럼 평평한 뚜껑이 아니게)
#    + 둘레·아래로 뻗은 털 다발(길이·높이·쓸림을 섞어 종이컵 주름처럼 고르지 않게, 끝은 고양이 털빛 생강색)
def tuft():
    dirs = []
    for i, a in enumerate(ring(7, 0.3)):  # 윗면 솜 혹(눌려서 둥근 언덕이 됨)
        dirs.append((V(math.cos(a) * 0.55, 1.0, math.sin(a) * 0.55), 0.2 + 0.06 * ((i * 3) % 4) / 3))
    dirs.append((V(0, 1, 0), 0.22))
    for i, a in enumerate(ring(12, 0.1)):  # 둘레(높이를 엇갈림)
        dirs.append((V(math.cos(a), 0.12 - 0.3 * ((i * 5) % 3) / 2, math.sin(a)), 0.36 + 0.16 * ((i * 7) % 4) / 3))
    for i, a in enumerate(ring(9, 0.45)):  # 아래로 처진 다발
        dirs.append((V(math.cos(a), -0.75 - 0.25 * (i % 2), math.sin(a)), 0.34 + 0.1 * ((i * 5) % 3) / 2))
    for a in ring(4, 0.9):
        dirs.append((V(math.cos(a), -1.6, math.sin(a)), 0.26))
    B = (0.68, 0.62, -0.3)
    ob = spiky('tuft', dirs, B, K=0.04, W=0.5, swirl=0.6)
    press(ob, 0.0, 0.26)  # 넓게 부드럽게 눌러 둥근 윗면
    L.reduce(ob, 1150)
    g = grad([(0.0, '#fff4e2'), (0.12, '#fde3c0'), (0.3, '#f6bd80'), (0.5, '#e08a45')])

    def col(p, n):
        h = Vector((p.x / B[0], (p.y - B[2]) / B[1], p.z / B[0])).length - 1  # 털 다발이 뻗은 정도(가운데 0 → 끝)
        h = max(0.0, h) * 0.6 if p.y < -0.16 else 0.0  # 윗면은 크림(경계를 낮춰 컵 테두리 띠가 안 생기게)
        return shine(g(h), n, 0.16)
    return [L.paint(ob, col)]


# ── 금 방울: 통통한 금방울(가운데 띠 + 아래 틈) + 위를 지나는 빨간 목줄 한 토막(금 징 둘). 윗면 = 목줄·방울 꼭대기
def bell():
    gold = [E((0, -0.9, 0), (1.0, 0.92, 1.0))]
    gold.append(E((0, -1.78, 0.12), 0.12, ax=(1, 0, 0), cap=0.42, neg=True))
    for s in (-1, 1):
        gold.append(E((s * 0.5, -1.72, 0.12), 0.17, neg=True))
    strap = []
    for k in range(13):
        th = -1.3 + 2.6 * k / 12
        p = V(math.sin(th) * 1.04, -0.9 + math.cos(th) * 0.97, 0)
        t = V(math.cos(th), -math.sin(th), 0)
        strap.append(E(tuple(p), (0.17, 0.085, 0.33), ax=tuple(t), up=(0, 0, 1)))
    stud = [E((s * 0.52, -0.01, 0.0), 0.085) for s in (-1, 1)]
    gg = grad([(-1.9, '#b8700f'), (-1.2, '#f0a524'), (-0.6, '#ffd24a'), (0.0, '#ffe791')])
    ob = mk('bellG', gold, 620, lambda p, n: shine(gg(p.y), n, 0.55))
    seam = torus('bellR', 1.005, 0.06, V(0, 1, 0), segs=(24, 4), cy=-1.0)
    L.paint(seam, lambda p, n: shine(lin('#e09a1e'), n, 0.4))
    st = mk('bellS', strap, 260, lambda p, n: shine(mix(lin('#c8343c'), lin('#ef5a5a'), n.y * 0.5 + 0.5), n, 0.2))
    sd = mk('bellD', stud, 80, lambda p, n: shine(lin('#ffd24a'), n, 0.6))
    press(ob, -0.03, 0.1); press(st, 0.0, 0.08)
    return [ob, seam, st, sd]


# ── 리본 발판: 통통한 분홍 나비 리본이 누워 있음(고리 둘 = 밟는 곳, 가운데 매듭, 앞으로 늘어진 끈 둘) + 아래 둥근 공단 방석
def ribbon():
    lp, kn, tl, pad = [], [], [], []
    for s in (-1, 1):
        lp.append(E((s * 0.52, -0.05, 0), (0.6, 0.3, 0.7), ax=(s, 0, 0)))
        lp.append(E((s * 0.88, -0.05, 0), (0.28, 0.27, 0.5), ax=(s, 0, 0)))
        lp.append(E((s * 0.62, 0.18, 0), (0.26, 0.06, 0.32), ax=(s, 0, 0), neg=True))  # 고리 안쪽 접힘
    kn.append(E((0, 0.02, 0), (0.25, 0.3, 0.36)))
    pad.append(E((0, -0.42, 0), (0.92, 0.2, 0.92)))
    g = grad([(0.0, '#ec5f8f'), (0.6, '#ff8fb5'), (1.1, '#ffc0d4')])
    parts = [
        mk('ribL', lp, 520, lambda p, n: shine(g(abs(p.x)), n, 0.3), top=0.0, soft=0.12),
        mk('ribK', kn, 110, lambda p, n: shine(lin('#e04a7c'), n, 0.3), top=0.0, soft=0.08),
    ] + [strip('ribT%d' % (s > 0), lambda u, s=s: V(s * (0.12 + 0.62 * u), -0.1 - 0.26 * u + 0.06 * math.sin(u * math.pi), 0.34 + 0.46 * u), 0.2, 0.05, (0.95, 1.15), lambda p, n: shine(lin('#f2709c'), n, 0.2)) for s in (-1, 1)] + [  # 끈 둘: 방석 위로 옆·앞으로 펼쳐 누움(아래로 늘어지면 비스듬히 볼 때 다리처럼 보였다)
        mk('ribP', pad, 200, lambda p, n: mix(lin('#ffd3e1'), lin('#f7a9c3'), -p.y * 1.4), top=-0.3, soft=0.06),
    ]
    return parts


def strip(name, path, w, th, wtaper, col, nu=8):
    """천 띠(리본 끈): path(u 0~1) 를 따라 폭 w(끝은 wtaper 배) · 두께 th, 끝은 V 로 파임"""
    def at(u, v):
        p = path(u)
        a = norm(path(min(1, u + 0.02)) - path(max(0, u - 0.02)))
        side = norm(a.cross(V(0, 0, 1)) if abs(a.z) < 0.9 else a.cross(V(0, 1, 0)))
        ww = w * (wtaper[0] + (wtaper[1] - wtaper[0]) * u)
        cut = 0.12 * (1 - abs(v)) if u > 0.999 else 0.0  # 끝 V
        return tuple(path(u - cut) + side * ww * v) if cut else tuple(p + side * ww * v)
    ob = L.grid_mesh(name, nu, 2, lambda u, v: at(u, v * 2 - 1))
    L.apply_mods(ob, [('SOLIDIFY', dict(thickness=th, offset=0.0))])
    L.smooth(ob)
    return L.paint(ob, col)


# ── 털실 공: 분홍 공(윗면 눌림) + 실 감긴 띠 셋(가운데 밝고 가장자리 어두운 결) + 풀린 실 끝 한 가닥
def yarn(base='#ff8fb8', hi='#ffc2d8', lo='#d95b8c', name='yarn'):
    ball = mk(name + 'B', [E((0, -0.62, 0), (1.0, 0.82, 1.0))], 300, lambda p, n: lin(base))
    bands = []
    for k, nv in enumerate(((0.15, 0.3, 1.0), (1.0, 0.45, -0.25), (-0.6, 0.7, -0.75), (0.7, -0.2, 0.7), (-0.9, 0.1, 0.35))):
        t = torus(name + 'T%d' % k, 0.985, 0.06, V(*nv), sy=0.82, segs=(16, 4), cy=-0.62)
        L.paint(t, lambda p, n, k=k: mix(lin(lo), lin(hi), 0.55 + 0.45 * n.dot(norm(V(p.x, (p.y + 0.62) / 0.82, p.z)))))
        bands.append(t)
    pts = [V(0.55, -1.15, 0.72), V(0.9, -1.25, 0.95), V(1.25, -1.3, 0.9), V(1.45, -1.32, 0.6)]
    tail = tube(name + 'S', pts, [0.07, 0.065, 0.06, 0.05], sides=5, col=lambda p, n: lin(hi))
    out = [ball] + bands + [tail]
    for o in out:
        press(o, 0.0, 0.1)
    return out


# ── 발바닥 방석: 크림 방석 + 분홍 젤리(큰 볼록 하나 + 발가락 넷, 바깥 +z 쪽을 향함)
def paw():
    cush = [E((0, -0.2, 0), (0.98, 0.45, 0.98))]
    for a in ring(14, 0.1):
        cush.append(E((math.cos(a) * 0.86, -0.38, math.sin(a) * 0.86), 0.24))
    pads = [E((0, 0.0, -0.18), (0.36, 0.12, 0.28)), E((-0.16, 0.0, -0.3), (0.2, 0.11, 0.18)), E((0.16, 0.0, -0.3), (0.2, 0.11, 0.18))]
    for a in (-0.95, -0.33, 0.33, 0.95):
        pads.append(E((math.sin(a) * 0.5, 0.0, 0.18 + math.cos(a) * 0.3), (0.13, 0.1, 0.15)))
    gc = grad([(-0.7, '#efc391'), (-0.3, '#fbe3c4'), (0.0, '#fff6e8')])
    return [mk('pawC', cush, 640, lambda p, n: shine(gc(p.y), n, 0.15), top=-0.03, soft=0.12),
            mk('pawP', pads, 360, lambda p, n: shine(mix(lin('#f27a9d'), lin('#ffb0c6'), n.y), n, 0.5), top=0.0, soft=0.04)]


# ── 구름 방석: 뭉게 덩이 여럿(윗면 눌림), 위는 하얗고 아래는 연보라
def cloud():
    dirs = [(V(math.cos(a), 0.05, math.sin(a)), 0.32 + 0.1 * (i % 3) / 2) for i, a in enumerate(ring(9, 0.2))]
    dirs += [(V(math.cos(a), -0.7, math.sin(a)), 0.3) for a in ring(6, 0.5)]
    dirs += [(V(math.cos(a), -2.5, math.sin(a)), 0.22) for a in ring(3, 0.1)]
    B = (0.72, 0.52, -0.3)
    ob = spiky('cloud', dirs, B, K=0.05, W=0.62, sub=4, round_=True)
    press(ob, 0.0, 0.1)
    L.reduce(ob, 900)
    g = grad([(-1.0, '#b9c3ef'), (-0.5, '#e6eafc'), (-0.15, '#ffffff')])
    return [L.paint(ob, lambda p, n: shine(g(p.y), n, 0.1))]


# ── 목줄 마디: 고양이 목을 따라 휜 빨간 가죽 띠 토막(위 = 밟는 곳) + 바깥면 금 징 셋 + 아래 하트 이름표
def collar():
    band, studs, tag = [], [], []
    for k in range(11):
        th = -0.62 + 1.24 * k / 10
        p = V(math.sin(th) * 1.8, -0.36, -(1.8 - math.cos(th) * 1.8))
        t = V(math.cos(th), 0, -math.sin(th))
        band.append(E(tuple(p), (0.22, 0.58, 0.4), ax=tuple(t), up=(0, 1, 0)))
        if k in (1, 3, 7, 9):
            o = V(math.sin(th), 0, math.cos(th))
            studs.append(E(tuple(p + o * 0.56 + V(0, -0.02, 0)), 0.11))
    # 하트 이름표: 띠 아래 가장자리 바깥면에 붙임(고리가 띠에 걸리고 하트 윗부분이 띠와 겹침 — 떠 보이지 않게)
    tag += [E((-0.11, -1.0, 0.42), 0.14), E((0.11, -1.0, 0.42), 0.14), E((0, -1.15, 0.42), (0.13, 0.15, 0.08))]
    tag.append(E((0, -0.84, 0.4), 0.08))

    def leather(p, n):
        y = p.y
        c = mix(lin('#a8232f'), lin('#e24b4f'), (y + 0.8) * 1.0)
        if abs(y + 0.12) < 0.05 or abs(y + 0.6) < 0.05:  # 바느질 선(위·아래 가장자리 안쪽)
            c = mix(c, lin('#ffd9c0'), 0.55)
        return shine(c, n, 0.18)
    return [mk('colB', band, 600, leather, top=0.0, soft=0.1),
            mk('colS', studs, 160, lambda p, n: shine(lin('#ffd24a'), n, 0.6)),
            mk('colT', tag, 140, lambda p, n: shine(lin('#ffc93c'), n, 0.55))]


# ── 수염 그네: 하얀 솜 받침 + 고양이 쪽(-z)으로 뻗은 가늘어지는 수염 한 가닥
def whisker():
    pad = [E((0, -0.18, 0), (0.85, 0.32, 0.85))] + [E((math.cos(a) * 0.68, -0.3, math.sin(a) * 0.68), 0.28) for a in ring(8, 0.2)]
    pts = [V(0, -0.3, -0.5), V(0, -0.24, -1.4), V(0, -0.1, -2.4), V(0, 0.12, -3.4), V(0, 0.38, -4.2)]
    return [mk('whP', pad, 480, lambda p, n: shine(mix(lin('#e6e2da'), lin('#ffffff'), p.y + 0.9), n, 0.1), top=0.0, soft=0.1),
            tube('whR', pts, [0.13, 0.11, 0.085, 0.06, 0.035], sides=6, col=lambda p, n: lin('#f7f2e8'))]


# ── 깃발 방석: 통통한 민트 방석(가운데 금 단추로 눌림, 둘레 크림 테)
def rest():
    cush = [E((0, -0.2, 0), (1.0, 0.44, 1.0))]
    for a in ring(4, math.pi / 4):
        cush.append(E((math.cos(a) * 0.48, 0.2, math.sin(a) * 0.48), 0.2, neg=True))
    cush.append(E((0, 0.2, 0), 0.22, neg=True))
    pipe = torus('restP', 0.99, 0.07, V(0, 1, 0), segs=(26, 5), cy=-0.24)
    L.paint(pipe, lambda p, n: lin('#fff3df'))
    btn = mk('restB', [E((0, 0.0, 0), (0.13, 0.08, 0.13))], 60, lambda p, n: shine(lin('#ffcf4a'), n, 0.5))
    g = grad([(-0.65, '#5fb294'), (-0.3, '#8fd6b9'), (0.0, '#bff0da')])
    c = mk('restC', cush, 760, lambda p, n: shine(g(p.y), n, 0.15), top=0.0, soft=0.12)
    press(btn, -0.02, 0.03)
    return [c, pipe, btn]


# ── 받침 털 기둥(깃발 방석 밑, 단위 높이 1: 윗면 y 0 → 바닥 y -1, 반지름 약 0.6): 방석과 털 사이가 뜬 곳(꼬리 뿌리)에만 게임이 길이를 맞춰 세움.
#    위는 방석 밑 크림, 아래로 갈수록 고양이 털빛 생강색, 바닥은 털에 녹아드는 솜 자락
def seat():
    col = [E((0, -0.1, 0), (0.6, 0.2, 0.6)), E((0, -0.4, 0), (0.5, 0.26, 0.5)), E((0, -0.7, 0), (0.54, 0.24, 0.54)), E((0, -0.92, 0), (0.66, 0.14, 0.66))]
    col += [E((math.cos(a) * 0.62, -0.95, math.sin(a) * 0.62), 0.16) for a in ring(8, 0.2)]
    gs = grad([(-1.0, '#c9773c'), (-0.55, '#e7a66a'), (-0.1, '#f6e1c4')])
    ob = mk('seat', col, 320, lambda p, n: shine(gs(p.y), n, 0.08))
    hi = max(L.unG(v.co).y for v in ob.data.vertices); lo = min(L.unG(v.co).y for v in ob.data.vertices)
    for v in ob.data.vertices:  # 높이를 정확히 0 ~ -1 로
        p = L.unG(v.co); p.y = (p.y - hi) / (hi - lo); v.co = G(*p)
    ob.data.update()
    return [ob]


# ── 깃발(쉬는 발판에 꽂음, 단위 m): 나무 막대 + 금 꼭지 · 깃(따로: 게임이 색을 입힘 — 안 닿음 산호, 닿음 금빛)
def flagpole():
    pole = tube('fpP', [V(0, 0, 0), V(0, 1.4, 0), V(0, 2.8, 0)], [0.075, 0.07, 0.062], sides=6, col=lambda p, n: mix(lin('#7a4626'), lin('#b47b48'), p.y / 2.8))
    knob = mk('fpK', [E((0, 2.88, 0), 0.15)], 80, lambda p, n: shine(lin('#ffd24a'), n, 0.6), res=0.01)
    return [pole, knob]


def flagcloth():
    def sheet(u, v):
        x = 0.06 + u * 1.25
        h = 0.36 * (1 - u) ** 0.9 + 0.05
        y = 2.48 - 0.1 * u + v * h
        z = 0.08 * math.sin(u * math.pi * 1.6) * (0.3 + u)
        return (x, y, z)
    sh = L.grid_mesh('fc', 7, 2, lambda u, v: sheet(u, v * 2 - 1))
    L.apply_mods(sh, [('SOLIDIFY', dict(thickness=0.06, offset=0.0))])
    L.smooth(sh)
    # 발자국 수(크림, 양면): 깃 가운데쯤
    paw = []
    for side in (1, -1):
        cx, cy = 0.45, 2.44
        z = 0.08 * math.sin(0.31 * math.pi * 1.6) * (0.3 + 0.31) + side * 0.04
        paw.append(E((cx, cy - 0.04, z), (0.1, 0.085, 0.025), ax=(1, 0, 0), up=(0, 0, side)))
        for bx, by in ((-0.11, 0.06), (-0.04, 0.12), (0.04, 0.12), (0.11, 0.06)):
            paw.append(E((cx + bx, cy + by, z), (0.035, 0.042, 0.02), ax=(1, 0, 0), up=(0, 0, side)))
    return [L.paint(L.reduce(sh, 380), lambda p, n: lin('#ffffff')),
            mk('fcP', paw, 70, lambda p, n: lin('#8a5a3a'), res=0.012)]


# ── 귀끝 별: 통통한 금별이 누워 있음(윗면 눌림), 가운데 밝고 끝이 진함
def star():
    el = [E((0, -0.2, 0), (0.5, 0.36, 0.5))]
    for a in ring(5, math.pi / 2):
        d = V(math.cos(a), 0, math.sin(a))
        el += [E(tuple(d * 0.38 + V(0, -0.22, 0)), (0.36, 0.3, 0.3), ax=tuple(d), up=(0, 1, 0)), E(tuple(d * 0.72 + V(0, -0.26, 0)), (0.26, 0.22, 0.2), ax=tuple(d), up=(0, 1, 0)),
               E(tuple(d * 1.02 + V(0, -0.28, 0)), 0.13)]
    g = grad([(0.0, '#fff6b8'), (0.4, '#ffdc4a'), (1.0, '#f6a81a')])
    return [mk('star', el, 820, lambda p, n: shine(g(Vector((p.x, p.z)).length), n, 0.45), top=0.0, soft=0.1)]


from climb_village import VILLAGE
ITEMS = [('cp_tuft', tuft, 0.5), ('cp_bell', bell, 0.6), ('cp_ribbon', ribbon, 0.5), ('cp_yarn', yarn, 0.5),
         ('cp_gift', lambda: yarn('#ffbf3a', '#ffe48a', '#d9851a', 'gift'), 0.5),
         ('cp_paw', paw, 0.5), ('cp_cloud', cloud, 0.6), ('cp_collar', collar, 0.5), ('cp_whisker', whisker, 0.4),
         ('cp_rest', rest, 0.5), ('cp_seat', seat, 0.4), ('cp_flagpole', flagpole, 0.3), ('cp_flagcloth', flagcloth, 0.2), ('cp_star', star, 0.4)] + VILLAGE
LO = 180  # 중간 거리용 가벼운 단계(cp_*_lo): 발판만, 삼각형 약 이만큼
FAR = 64  # 먼 거리용(cp_*_far, 25m 밖): 실루엣·꼭짓점 색만 남긴 아주 가벼운 단계
done = []
for name, make, ao in ITEMS:
    ob = L.join(name, make())
    L.bake_ao(ob, ao)
    done.append(ob)
    print('ITEM', name, L.tris(ob), 'tris', [round(x, 2) for x in ob.dimensions])
    if name.startswith('cp_') and not name.startswith('cp_flag') and name != 'cp_seat':
        lo = ob.copy(); lo.data = ob.data.copy(); lo.name = name + '_lo'; lo.data.name = name + '_lo'
        bpy.context.scene.collection.objects.link(lo)
        L.reduce(lo, LO)
        done.append(lo)
        print('ITEM', lo.name, L.tris(lo), 'tris')
        far = lo.copy(); far.data = lo.data.copy(); far.name = name + '_far'; far.data.name = name + '_far'
        bpy.context.scene.collection.objects.link(far)
        L.reduce(far, FAR)
        done.append(far)
        print('ITEM', far.name, L.tris(far), 'tris')
L.export(done, os.path.join(WORK, 'climb-props.glb'))

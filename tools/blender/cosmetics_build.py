# 꾸미기 보상 3D 모델 만들기(꽃·귀 리본·작은 왕관·개척자 깃발·꼬리 리본·솜털 끝·별빛 끝 + 목·등은 cosmetics_wear.py) → _원본모델/cosmetics/cosmetics.glb → (gltfpack) public/models/cosmetics.glb
# 사용: sh tools/blender/build_cosmetics.sh  (블렌더 배경 실행, 다시 돌리면 같은 결과 — 무작위 없음)
# 만드는 법: 메타볼(말랑한 점토 덩어리)을 겹쳐 모양을 잡고 → 메시로 바꿔 삼각형을 줄이고 → 꼭짓점 색(부위별 그러데이션) → 빛 가림(AO) 굽기.
#  고양이(점토·툰)와 같은 결: 각진 곳 없이 둥글고 통통하게. 재질은 게임이 꼭짓점 색 + 부드러운 램버트(soften)로 그림.
# 물건마다 자기 좌표(게임 기준 위 +y · 앞 +z)와 크기 단위가 있고, 게임(src/miner/cat2Cos.ts)이 고양이 모델을 재서 맞춰 붙인다.
#  cos_flower : 꽃 가운데 원점, 앞(+z)을 봄, 지름 약 1          cos_bow   : 매듭 원점, 앞(+z), 폭 약 1, 꼬리 끈은 아래(-y)
#  cos_crown  : 바닥 가운데 원점, 위 +y, 바닥 지름 약 1          cos_flag  : 막대 아래 끝 원점, 막대 +y 길이 1, 깃은 +x 로 뻗음
#  cos_tailbow: 꼬리 축 = +y, 단위 = 꼬리 반지름(띠 안쪽 ≈ 0.93), 리본은 +z 쪽 위에
#  cos_fluff  : 꼬리 끝점 원점, 꼬리 방향 +y, 단위 = 꼬리 끝 반지름   cos_star  : 별 가운데 원점, 앞(+z), 지름 약 1
import bpy, bmesh, sys, os, math
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(__file__))
import cosmetics_lib as L
from cosmetics_lib import E, G, lin, mix, norm

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
WORK = os.path.join(ROOT, '_원본모델', 'cosmetics')
os.makedirs(WORK, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
TAU = math.pi * 2


def ring(n, off=0.0):
    return [off + i * TAU / n for i in range(n)]


def grad(stops):
    """[(t, '#hex'), ...] → t 를 받는 색 함수"""
    cs = [(t, lin(h)) for t, h in stops]

    def f(t):
        if t <= cs[0][0]:
            return cs[0][1].copy()
        for (t0, c0), (t1, c1) in zip(cs, cs[1:]):
            if t <= t1:
                return mix(c0, c1, (t - t0) / (t1 - t0))
        return cs[-1][1].copy()
    return f


def shine(c, n, k=0.25, d=(-0.35, 0.65, 0.68)):
    """위·앞에서 오는 빛을 받는 면만 살짝 밝게(점토 위 은은한 윤기)"""
    s = max(0.0, n.dot(norm(d)))
    return mix(c, Vector((1, 1, 1)), k * s ** 6)


# ── 꽃: 뒤 꽃잎 다섯(진분홍, 끝이 살짝 파임) + 앞 꽃잎 다섯(연분홍, 엇갈림) + 노란 가운데(꽃술 오돌토돌) + 잎 둘
def flower():
    back, front, cen, leaf = [], [], [], []
    for a in ring(5, math.pi / 2):
        d = Vector((math.cos(a), math.sin(a), 0))
        back.append(E(d * 0.25 + Vector((0, 0, -0.03)), (0.235, 0.17, 0.06), ax=d + Vector((0, 0, 0.3)), up=(0, 0, 1)))
        back.append(E(d * 0.5 + Vector((0, 0, 0.12)), 0.05, neg=True))
        b = Vector((math.cos(a + math.pi / 5), math.sin(a + math.pi / 5), 0))
        front.append(E(b * 0.165 + Vector((0, 0, 0.05)), (0.165, 0.12, 0.045), ax=b + Vector((0, 0, 0.45)), up=(0, 0, 1)))
        front.append(E(b * 0.34 + Vector((0, 0, 0.16)), 0.04, neg=True))
    cen.append(E((0, 0, 0.1), (0.115, 0.115, 0.075)))
    for a in ring(9, 0.2):
        cen.append(E((math.cos(a) * 0.085, math.sin(a) * 0.085, 0.13), 0.03))
    for a in (math.radians(-62), math.radians(-118)):
        d = Vector((math.cos(a), math.sin(a), 0))
        leaf.append(E(d * 0.37 + Vector((0, 0, -0.07)), (0.17, 0.085, 0.03), ax=d + Vector((0, 0, 0.15))))
        leaf.append(E(d * 0.52 + Vector((0, 0, -0.05)), 0.035))
    gb = grad([(0.05, '#e2477a'), (0.3, '#f46f98'), (0.5, '#ffb0c8')])
    gf = grad([(0.05, '#ff7ea7'), (0.22, '#ffb5cc'), (0.36, '#fff2f6')])
    gl = grad([(0.25, '#3f8f45'), (0.55, '#86cf68')])
    parts = [
        L.paint(L.reduce(L.meta('flA', back), 420), lambda p, n: shine(gb(Vector((p.x, p.y)).length), n)),
        L.paint(L.reduce(L.meta('flB', front), 330), lambda p, n: shine(gf(Vector((p.x, p.y)).length), n)),
        L.paint(L.reduce(L.meta('flC', cen), 200), lambda p, n: shine(mix(lin('#ffd84a'), lin('#f08a1c'), (Vector((p.x, p.y)).length - 0.04) / 0.07), n, 0.4)),
        L.paint(L.reduce(L.meta('flL', leaf), 110), lambda p, n: gl(Vector((p.x, p.y)).length)),
    ]
    return parts


# ── 리본 매듭: 통통한 고리 둘(앞에 접힌 홈) + 가운데 매듭 + 아래로 늘어진 끈 둘(끝이 V 로 파임)
def bow(pre, loop, loop_hi, knot, tail, tails=True):
    lp, kn, tl = [], [], []
    for s in (-1, 1):
        lp.append(E((s * 0.25, 0.05, 0), (0.225, 0.165, 0.09), ax=(s, 0.32, 0)))
        lp.append(E((s * 0.1, 0.02, 0), 0.085))
        lp.append(E((s * 0.27, 0.065, 0.085), (0.12, 0.055, 0.04), ax=(s, 0.32, 0), neg=True))
        lp.append(E((s * 0.27, 0.065, -0.085), (0.1, 0.045, 0.035), ax=(s, 0.32, 0), neg=True))
        tl.append(E((s * 0.07, -0.12, 0.0), (0.12, 0.062, 0.032), ax=(s * 0.35, -1, 0)))
        tl.append(E((s * 0.15, -0.27, -0.015), (0.1, 0.068, 0.03), ax=(s * 0.55, -1, 0.15)))
        tl.append(E((s * 0.21, -0.385, -0.02), 0.05, neg=True))
    kn.append(E((0, 0.03, 0.035), (0.095, 0.11, 0.085), ax=(1, 0, 0)))
    gl, gt = grad([(0.05, loop), (0.42, loop_hi)]), grad([(0.1, tail), (0.4, loop_hi)])
    return [
        L.paint(L.reduce(L.meta(pre + 'L', lp), 470), lambda p, n: shine(gl(abs(p.x)), n)),
        L.paint(L.reduce(L.meta(pre + 'K', kn), 130), lambda p, n: shine(lin(knot), n, 0.3)),
    ] + ([L.paint(L.reduce(L.meta(pre + 'T', tl), 220), lambda p, n: shine(gt(-p.y), n))] if tails else [])


# ── 작은 왕관: 금 띠(아래 테 도톰) + 둥근 뾰족 다섯 + 끝 진주 + 띠 보석(앞 빨강·옆 파랑)
def crown():
    gold, pearl, red, blue = [], [], [], []
    R = 0.42
    for a in ring(18):
        d, t = Vector((math.sin(a), 0, math.cos(a))), Vector((math.cos(a), 0, -math.sin(a)))
        gold.append(E(d * R + Vector((0, 0.13, 0)), (0.1, 0.1, 0.05), ax=t, up=d))
        gold.append(E(d * (R + 0.02) + Vector((0, 0.035, 0)), (0.1, 0.05, 0.06), ax=t, up=d))
    for i, a in enumerate(ring(5)):
        d, t = Vector((math.sin(a), 0, math.cos(a))), Vector((math.cos(a), 0, -math.sin(a)))
        gold.append(E(d * R + Vector((0, 0.25, 0)), (0.1, 0.085, 0.05), ax=t, up=d))
        gold.append(E(d * (R + 0.01) + Vector((0, 0.34, 0)), (0.065, 0.07, 0.045), ax=t, up=d))
        gold.append(E(d * (R + 0.02) + Vector((0, 0.41, 0)), 0.04))
        pearl.append(E(d * (R + 0.025) + Vector((0, 0.475, 0)), 0.052))
        g = red if i == 0 else blue
        if i in (0, 1, 4):
            k = 1.0 if i == 0 else 0.72
            g.append(E(d * (R + 0.045) + Vector((0, 0.13, 0)), (0.07 * k, 0.08 * k, 0.04), ax=t, up=d))
    gg = grad([(0.0, '#c97c0e'), (0.12, '#f3ae22'), (0.3, '#ffd24a'), (0.46, '#ffe68f')])

    def gem(c0, c1):
        return lambda p, n: shine(mix(lin(c0), lin(c1), n.y * 0.5 + 0.5), n, 0.75)
    return [
        L.paint(L.reduce(L.meta('crG', gold), 880), lambda p, n: shine(gg(p.y), n, 0.35)),
        L.paint(L.reduce(L.meta('crP', pearl), 200), lambda p, n: shine(mix(lin('#f0d8de'), lin('#fffaf2'), n.y * 0.5 + 0.5), n, 0.5)),
        L.paint(L.reduce(L.meta('crR', red), 90), gem('#a8142c', '#ff5a6e')),
        L.paint(L.reduce(L.meta('crB', blue), 130), gem('#1c5bb8', '#69b8ff')),
    ]


# ── 개척자 깃발: 나무 막대 + 금 꼭지 + 물결진 초록 삼각 깃(가장자리 둥글게) + 크림색 발자국 수(양면) + 바느질 땀
FLAG_L = 0.54


def flag_sheet(u, v):
    """깃 가운데 판(u 0 막대 ~ 1 끝, v -1 아래 ~ 1 위) → 게임 좌표"""
    x = 0.025 + u * FLAG_L
    h = 0.2 * (1 - u) ** 0.95 + 0.012
    y = 0.77 - 0.06 * u + v * h
    z = 0.045 * math.sin(u * math.pi * 1.5) * (0.25 + u) - 0.012 * v * u
    return (x, y, z)


def flag_frame(u, v):
    p = Vector(flag_sheet(u, v))
    tu = norm(Vector(flag_sheet(u + 0.01, v)) - p)
    tv = norm(Vector(flag_sheet(u, v + 0.01)) - p)
    return p, tu, tv, norm(tu.cross(tv))


def flag():
    TH = 0.03
    pole = L.meta('fgP', [E((0, 0.5, 0), 0.026, ax=(0, 1, 0), cap=0.5)])
    knob = L.meta('fgF', [E((0, 1.0, 0), 0.05)])
    sheet = L.grid_mesh('fgS', 8, 4, lambda u, v: flag_sheet(u * 0.985, v * 2 - 1))
    L.apply_mods(sheet, [('SOLIDIFY', dict(thickness=TH, offset=0.0)), ('SUBSURF', dict(levels=2, render_levels=2))])
    paw, st = [], []
    for side in (1, -1):
        p, tu, tv, nn = flag_frame(0.3, 0.0)
        N = nn * side
        X = tu * side

        def at(x, y, z=0.0):
            return p + X * x + tv * y + N * (TH / 2 + z)
        paw.append(E(at(0, -0.025, 0.002), (0.05, 0.042, 0.011), ax=X, up=N))
        for bx, by in ((-0.058, 0.03), (-0.021, 0.06), (0.021, 0.06), (0.058, 0.03)):
            paw.append(E(at(bx, by, 0.002), (0.019, 0.023, 0.009), ax=X, up=N))
        for v in (0.78, -0.78):
            for u in (0.1, 0.24, 0.38, 0.52, 0.66):
                q, a, _, m = flag_frame(u, v)
                st.append((q + m * side * (TH / 2 + 0.002), a, m * side))
    pawm = L.meta('fgE', paw)
    bm = bmesh.new()
    for q, a, m in st:
        s = bmesh.ops.create_uvsphere(bm, u_segments=6, v_segments=3, radius=1.0)
        b = norm(m.cross(a))
        M = Matrix((G(*a) * 0.026, G(*b) * 0.008, G(*m) * 0.006)).transposed().to_4x4()
        M.translation = G(*q)
        bmesh.ops.transform(bm, matrix=M, verts=s['verts'])
    me = bpy.data.meshes.new('fgT'); bm.to_mesh(me); bm.free()
    stitch = bpy.data.objects.new('fgT', me); bpy.context.scene.collection.objects.link(stitch)
    gs = grad([(0.0, '#2f8a48'), (0.5, '#45a85a'), (1.0, '#79cf72')])
    cream = lin('#fff1d2')
    return [
        L.paint(L.reduce(pole, 130), lambda p, n: mix(lin('#7a4626'), lin('#b47b48'), p.y)),
        L.paint(L.reduce(knob, 110), lambda p, n: shine(lin('#ffc93c'), n, 0.5)),
        L.paint(L.reduce(sheet, 560), lambda p, n: shine(gs((p.x - 0.03) / FLAG_L), n, 0.2)),
        L.paint(L.reduce(pawm, 200), lambda p, n: cream),
        L.paint(L.smooth(stitch) or stitch, lambda p, n: cream),
    ]


# ── 꼬리 리본: 꼬리를 감싼 도톰한 띠 + 분홍 리본(위·옆 사이를 보고 고리는 꼬리 따라)
def tailbow():
    bpy.ops.mesh.primitive_torus_add(major_radius=1.04, minor_radius=0.1, major_segments=28, minor_segments=8)
    band = bpy.context.view_layer.objects.active; band.name = 'tbB'
    band.data.transform(Matrix.Diagonal((1, 1, 0.3 / 0.1, 1)))  # 단면: 두께 0.1 · 폭 0.3(꼬리 방향)
    L.smooth(band)
    L.paint(band, lambda p, n: shine(mix(lin('#f27aa3'), lin('#ffb3cb'), 1 - abs(p.y) / 0.3), n, 0.3))
    parts = bow('tbw', '#ff7fab', '#ffc2d7', '#e05787', '#ff86b0')
    F = norm(Vector((-1, 0, 0.6)))  # 리본 앞 = 위와 옆 사이(옆·위·뒤 어디서 봐도 리본 모양), 고리는 꼬리 따라 뻗음
    X = Vector((0, -1, 0))  # 고리는 꼬리 따라, 끈은 아래로
    L.xform(parts, X=X, Y=F.cross(X), Z=F, t=tuple(F * 1.16), s=3.4)
    return [band] + parts


# ── 솜털 끝: 크림색 털 방울 = 둥근 공에서 끝이 뾰족한 털 다발 15개가 뻗어 나옴(다발끼리 부드러운 최댓값으로 이어 골이 또렷), 다발 끝은 꼬리 끝 쪽으로 쓸림
def fluff():
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1.0)
    dirs = [d for d in L.fib(26) if d.y > -0.75]
    lens = [0.34 + 0.1 * ((i * 7) % 3) / 2 for i in range(len(dirs))]
    K, W = 0.035, 0.6
    for v in bm.verts:
        d = L.unG(v.co).normalized()
        acc = 0.0
        for a, l in zip(dirs, lens):
            ph = math.acos(max(-1.0, min(1.0, d.dot(a))))
            q = max(0.0, 1 - ph / W)
            f = 0.65 * (1 - (1 - q) ** 2) + 0.35 * q * q
            acc += math.exp(l * f / K)
        h = K * math.log(acc / len(dirs) + 1e-9) if acc > 0 else 0.0
        r = 0.9 + max(0.0, h)
        p = d * r
        p.y = p.y * 1.12 + 0.42 + 1.1 * max(0.0, r - 0.95) ** 1.4
        v.co = G(*p)
    me = bpy.data.meshes.new('fu'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('fu', me); bpy.context.scene.collection.objects.link(ob)
    g = grad([(0.9, '#f2cd9c'), (1.1, '#fbe7c8'), (1.32, '#fffaf1')])

    def col(p, n):
        r = (Vector((p.x, (p.y - 0.42) / 1.12, p.z))).length
        return shine(mix(g(r), lin('#efc48d'), (-0.3 - p.y) / 0.5), n, 0.2)
    return [L.paint(L.reduce(ob, 1450), col)]


# ── 별빛 끝: 통통한 금별(두께가 있어 옆·뒤에서도 별), 가운데가 밝고 끝이 진함
def star():
    el = [E((0, 0, 0), (0.22, 0.22, 0.16))]
    for a in ring(5, math.pi / 2):
        d = Vector((math.cos(a), math.sin(a), 0))
        el += [E(d * 0.14, (0.17, 0.15, 0.13), ax=d), E(d * 0.27, (0.12, 0.1, 0.1), ax=d), E(d * 0.38, 0.07)]
    g = grad([(0.0, '#fff6b8'), (0.16, '#ffdc4a'), (0.38, '#f6a81a')])
    return [L.paint(L.reduce(L.meta('st', el), 720), lambda p, n: shine(g(Vector((p.x, p.y)).length), n, 0.45))]


ITEMS = [('cos_flower', flower, 0.25), ('cos_bow', lambda: bow('bw', '#e2384f', '#ff7d8c', '#c42a45', '#e04257'), 0.25),
         ('cos_crown', crown, 0.3), ('cos_flag', flag, 0.18), ('cos_tailbow', tailbow, 0.6), ('cos_fluff', fluff, 1.2),
         ('cos_star', star, 0.25)]
from cosmetics_wear import WEAR
ITEMS += WEAR + [('cos_bowtie', lambda: bow('bt', '#2f55c8', '#6f92f0', '#213f9c', '#2f55c8', tails=False), 0.25)]
done = []
for name, make, ao in ITEMS:
    ob = L.join(name, make())
    L.bake_ao(ob, ao)
    done.append(ob)
    print('ITEM', name, L.tris(ob), 'tris', [round(x, 3) for x in ob.dimensions])
L.export(done, os.path.join(WORK, 'cosmetics.glb'))

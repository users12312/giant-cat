# 지붕 덮인 전통시장 골목(시장-설계 v2 3장 지도): 가로 34 × 세로 30 m, 실제 크기(미터). market_bake.py 가 부름.
# 좌표(블렌더): 원점 = 시장 남서 바깥 모서리, x = 동, y = 북, z = 위. three 로는 (x, z, -y).
# 줄(x): 서 뒷골목 0.3~2.7 · 서 점포 2.7~9.0 · 큰길 9~14 · 가운데 점포 14~20 · 옆길 20~24 · 동 점포 24~30.7 · 동 뒷골목 30.7~33.7
# 칸(y): 남 점포 0.3~6.6(과일 R · 채소 V · 그릇 B) · 가운데 6.6~14.4(생선 F · 광장 P · 닫힌 잡화 G) · 가로길 14.4~18.4 ·
#        북 점포 18.4~27.3(생선 F · 곡물 C · 떡 T · 닫힌 D·K·G) · 북 뒷골목 27.3~29.7. 입구 = 남벽 x 9~14. 점포 틈 0.9 m 3곳.
import bpy, bmesh, math, random
import house_lib as H
from house_lib import rbox, quad, box_uv, plane_uv, tag, BAKED, REF
import market_parts as P
import market_stalls as S
import market_roof as RF
from market_parts import B, EAVE

W, D = 34.0, 30.0
IN0, IN1 = 0.3, 33.7          # 안쪽 벽(서·동)
S0, N1 = 0.3, 29.7            # 안쪽 벽(남·북)
MAIN = (9.0, 14.0)
SIDE = (20.0, 24.0)
CROSS = (14.4, 18.4)
PLAZA = (9.0, 20.0, 6.6, 14.4)
SKY = (9.8, 16.6, 7.1, 12.1)  # 천창(약 6.8 × 5 m) — 해(높이 55°, 남남서)가 광장 바닥 북쪽 반에 떨어지게 서쪽·남쪽으로 당김
ENTRY = (9.0, 14.0, 4.0)      # 입구 x·높이
DOCK = (IN0, 2.7, S0, 4.2)    # 하역장(서 뒷골목 남쪽 끝, 지붕 없음)
WAIN = 1.1                    # (v2) 벽 아래 칠한 띠 높이

# 점포 줄: (이름, 앞면 x, 바라보는 쪽, 깊이, [(y0, y1, 종류)]) — 종류: fruit·veg·fish·fish2·grain·tteok·bowl = 열림, X:<기호> = 닫힘(간판 기호), x = 닫힘(간판 없음, 뒤쪽)
RUNS = [
    ('W_front', 9.0, 1, 3.15, [(0.3, 3.0, 'fruit'), (3.9, 6.6, 'fruit'), (6.6, 10.5, 'fish'), (10.5, 14.4, 'fish'), (18.4, 21.35, 'fish2'), (21.35, 24.3, 'fish2'), (24.3, 27.3, 'X:fish')]),
    ('W_back', 2.7, -1, 3.15, [(0.3, 3.0, 'x'), (3.9, 6.6, 'x'), (6.6, 10.5, 'x'), (10.5, 14.4, 'x'), (18.4, 21.35, 'x'), (21.35, 24.3, 'x'), (24.3, 27.3, 'x')]),
    ('C_west', 14.0, -1, 3.0, [(0.3, 3.45, 'veg'), (3.45, 6.6, 'veg'), (18.4, 21.0, 'grain'), (21.9, 24.3, 'grain'), (24.3, 27.3, 'tteok')]),
    ('C_east', 20.0, 1, 3.0, [(0.3, 3.45, 'veg'), (3.45, 6.6, 'X:tool'), (18.4, 21.0, 'X:tool'), (21.9, 24.3, 'X:tool'), (24.3, 27.3, 'X:tteok')]),
    ('E_front', 24.0, -1, 3.35, [(0.3, 3.0, 'bowl'), (3.9, 6.6, 'bowl'), (6.6, 10.5, 'X:tool'), (10.5, 14.4, 'X:tool'), (18.4, 21.35, 'X:tool'), (21.35, 24.3, 'X:tool'), (24.3, 27.3, 'X:tool')]),
    ('E_back', 30.7, 1, 3.35, [(0.3, 3.0, 'x'), (3.9, 6.6, 'x'), (6.6, 10.5, 'x'), (10.5, 14.4, 'x'), (18.4, 21.35, 'x'), (21.35, 24.3, 'x'), (24.3, 27.3, 'x')]),
]
# 점포 덩어리(칸막이·끝 벽): (x0, x1, [경계 y])
BLOCKS = [
    (2.7, 9.0, [0.3, 3.0]), (2.7, 9.0, [3.9, 6.6, 10.5, 14.4]), (2.7, 9.0, [18.4, 21.35, 24.3, 27.3]),
    (14.0, 20.0, [0.3, 3.45, 6.6]), (14.0, 20.0, [18.4, 21.0]), (14.0, 20.0, [21.9, 24.3, 27.3]),
    (24.0, 30.7, [0.3, 3.0]), (24.0, 30.7, [3.9, 6.6, 10.5, 14.4]), (24.0, 30.7, [18.4, 21.35, 24.3, 27.3]),
]
SIGN = dict(fruit='fruit', veg='veg', fish='fish', fish2='fish', grain='grain', tteok='tteok', bowl='bowl')
BAND = dict(fruit=1, veg=2, fish=0, fish2=0, grain=3, tteok=3, bowl=1)


def floor(m, out):
    """시장 바닥(3 m 칸 격자 = 두 굽기 판으로 나누기 쉽게) + 큰길·옆길 배수 홈(쇠 덮개)"""
    for i in range(12):
        for j in range(10):
            x0, y0 = i * 3.0, j * 3.0
            q = quad('floor', [(x0, y0, 0), (x0 + 3, y0, 0), (x0 + 3, y0 + 3, 0), (x0, y0 + 3, 0)], m['floor'])
            out.append(q)
    for x in (MAIN[0] + 1.45, MAIN[1] - 1.45, SIDE[0] + 1.45, SIDE[1] - 1.45):
        for (y0, y1) in ((S0 + 0.6, PLAZA[2] - 0.1), (CROSS[1] + 0.1, 27.0)):
            B(out, 'gutter', (0.16, y1 - y0, 0.006), (x, (y0 + y1) / 2, 0.003), m['gutter'])
            for k in range(int((y1 - y0) / 1.0)):   # 쇠 덮개 살(윗면만, 삼각형 아끼기)
                yy = y0 + 0.5 + k * 1.0
                out.append(quad('grate', [(x - 0.085, yy - 0.015, 0.009), (x + 0.085, yy - 0.015, 0.009), (x + 0.085, yy + 0.015, 0.009), (x - 0.085, yy + 0.015, 0.009)], m['pipe']))


def walls(m, out, ref):
    """바깥벽 안쪽 면(뒷골목에서 보임) + 남쪽 바깥 앞면(입구·간판) + 입구 옆 두께 면"""
    def wq(name, a, b, z0, z1, mm, tile=2.0):
        q = quad(name, [(a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1), (a[0], a[1], z1)], mm)
        box_uv(q, tile); out.append(q)
        return q
    # 면 방향 = (b - a) 를 위에서 보아 시계 방향으로 90° 돌린 쪽: +x 는 a→b 가 +y, +y 는 -x, -y 는 +x
    def wall(name, a, b):   # (v2) 아래 1.1 m 는 칠한 띠(옛 시장 벽), 위는 크림 블록
        wq(name + '_lo', a, b, 0, WAIN, m['paint'])
        B(out, 'wain_rim', (abs(b[0] - a[0]) + 0.02, abs(b[1] - a[1]) + 0.02, 0.04), ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, WAIN), m['steel_dk'])
        wq(name, a, b, WAIN, EAVE, m['block'])
    wall('wall_w', (IN0, S0), (IN0, N1))          # 서벽(+x 를 봄)
    wall('wall_e', (IN1, N1), (IN1, S0))          # 동벽(-x)
    wall('wall_n', (IN0, N1), (IN1, N1))          # 북벽(-y)
    for (x0, x1) in ((IN0, DOCK[1]), (SIDE[0], SIDE[1]), (30.7, IN1)):
        wall('wall_s', (x1, S0), (x0, S0))        # 남벽 안(+y)
    wq('wall_s_top', (MAIN[1], S0), (MAIN[0], S0), ENTRY[2], EAVE, m['block'])
    # 입구 옆 두께(문틀)
    wq('jamb', (MAIN[0], 0.0), (MAIN[0], S0), 0, ENTRY[2], m['concrete'], 1.5)
    wq('jamb', (MAIN[1], S0), (MAIN[1], 0.0), 0, ENTRY[2], m['concrete'], 1.5)
    q = quad('lintel', [(MAIN[0], 0.0, ENTRY[2]), (MAIN[0], S0, ENTRY[2]), (MAIN[1], S0, ENTRY[2]), (MAIN[1], 0.0, ENTRY[2])], m['concrete'])
    box_uv(q, 1.5); out.append(q)
    front(m, out)
    ref.append(quad('front_back', [(0, 0.0, 0), (0, 0.0, EAVE + 0.6), (W, 0.0, EAVE + 0.6), (W, 0.0, 0)], m['block']))  # (빛만) 남벽 두께 안


def front(m, out):
    """남쪽 바깥 앞면(-y 를 봄): 아래 1.1 m 벽돌, 위 미장, 처마 위 박공 앞까지 + 입구 위 큰 간판(그림 기호 다섯, 글자 없음).
    끝 장면 세트(market_end_build.py)도 같은 앞면을 씀"""
    def wq(name, a, b, z0, z1, mm, tile=2.0):
        q = quad(name, [(a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1), (a[0], a[1], z1)], mm)
        box_uv(q, tile); out.append(q)
        return q
    for (x0, x1) in ((-0.0, MAIN[0]), (MAIN[1], W)):
        wq('front_b', (x0, 0.0), (x1, 0.0), 0, 1.1, m['brick'])
        wq('front_p', (x0, 0.0), (x1, 0.0), 1.1, EAVE + 0.5, m['plaster'])
    wq('front_p', (MAIN[0], 0.0), (MAIN[1], 0.0), ENTRY[2], EAVE + 0.5, m['plaster'])
    B(out, 'front_cap', (W + 0.1, 0.4, 0.12), (W / 2, 0.0, EAVE + 0.56), m['concrete'])
    # 입구 위 큰 간판(그림 기호 다섯, 글자 없음) — 기호는 +x 판으로 만들어 -y 쪽으로 돌림
    B(out, 'gate_sign', (6.4, 0.3, 1.2), ((MAIN[0] + MAIN[1]) / 2, -0.2, EAVE + 1.15), m['s_blue'], 0.04, 2)
    B(out, 'gate_sign_rim', (6.6, 0.32, 0.1), ((MAIN[0] + MAIN[1]) / 2, -0.21, EAVE + 0.55), m['s_yel'], 0.02)
    cx = (MAIN[0] + MAIN[1]) / 2
    for k, kind in enumerate(('fish', 'fruit', 'veg', 'tteok', 'bowl')):
        n0 = len(out)
        P.icon(m, out, kind, 0.0, 0.0, 0.0, 1)
        sc = 2.6
        y_ = cx + (k - 2) * 1.2
        for o in out[n0:]:
            v = o.location.copy()
            o.scale = (o.scale[0] * sc, o.scale[1] * sc, o.scale[2] * sc)
            o.location = (y_ - v.y * sc, -0.36 - v.x * sc, EAVE + 1.18 + v.z * sc)   # (x,y) → (-y, x): +x 판 → -y 판
            o.rotation_euler.z += -math.pi / 2


def stalls(m, out, ref, props, lights):
    """점포 줄마다 겉(간판·셔터·천막) + 속(진열) / 닫힌 칸은 셔터만 + 앞 잡동사니 가끔"""
    for (name, xf, f, d, cells) in RUNS:
        for i, (y0, y1, kind) in enumerate(cells):
            seed = int(xf * 10 + y0 * 7)
            if kind == 'x' or kind.startswith('X:'):
                sk = kind[2:] if kind.startswith('X:') else None
                P.facade(m, out, ref, xf, f, y0, y1, d, True, sk)
                if seed % 3 == 0:
                    S.clutter(m, out, xf, f, y0, y1, seed)
                continue
            P.facade(m, out, ref, xf, f, y0, y1, d, False, SIGN[kind], BAND[kind])
            fn = dict(fruit=S.fruit, veg=S.veg, fish=S.fish, fish2=S.fish, grain=S.grain, tteok=S.tteok, bowl=S.bowls)[kind]
            if kind == 'fish2':
                S.fish(m, out, props, lights, xf, f, y0, y1, d, seed, rich=False)
            else:
                fn(m, out, props, lights, xf, f, y0, y1, d, seed)
    for (x0, x1, ys) in BLOCKS:  # 칸막이·끝 벽(처마까지)
        for y in ys:
            B(out, 'part', (x1 - x0, 0.12, EAVE), ((x0 + x1) / 2, y, EAVE / 2), m['block'], uv=2.0)
    # 보이는 끝 벽 꾸밈: (x0, x1, y, 보는 쪽)
    for i, (x0, x1, y, g) in enumerate(((14.0, 20.0, 6.6, 1), (2.7, 9.0, 14.4, 1), (24.0, 30.7, 14.4, 1), (2.7, 9.0, 18.4, -1),
                                        (14.0, 20.0, 18.4, -1), (24.0, 30.7, 18.4, -1), (14.0, 20.0, 27.3, 1))):
        S.endwall(m, out, x0, x1, y + g * 0.06, g, 40 + i)


def roof(m, out, ref, panels, glass, frost):
    RF.lantern(m, out, panels, glass, MAIN[0], MAIN[1], S0, PLAZA[2], 5.8, gable_s=True)
    RF.lantern(m, out, panels, glass, MAIN[0], MAIN[1], PLAZA[3], N1, 5.8, gable_n=True)
    RF.lantern(m, out, panels, glass, SIDE[0], SIDE[1], S0, N1, 5.4, gable_s=True, gable_n=True)
    RF.plaza_box(m, out, panels, glass, PLAZA[0], PLAZA[1], PLAZA[2], PLAZA[3], 6.0, SKY, frost)
    # 평지붕: 가로길(큰길·옆길·광장 빼고) · 뒷골목 셋 · 하역장은 지붕 없음
    for (x0, x1) in ((IN0, MAIN[0]), (MAIN[1], SIDE[0]), (SIDE[1], IN1)):
        RF.flat(m, out, panels, x0, x1, CROSS[0], CROSS[1], strip=('x', 1.0))
    for (x0, x1, y0, y1) in ((2.7, MAIN[0], 3.0, 3.9), (SIDE[1], 30.7, 3.0, 3.9), (MAIN[1], SIDE[0], 21.0, 21.9)):  # 점포 틈 위
        RF.flat(m, out, panels, x0, x1, y0, y1)
    RF.flat(m, out, panels, IN0, 2.7, DOCK[3], CROSS[0], strip=('y', 0.6))
    RF.flat(m, out, panels, IN0, 2.7, CROSS[1], N1, strip=('y', 0.6))
    RF.flat(m, out, panels, 30.7, IN1, S0, CROSS[0], strip=('y', 0.8))
    RF.flat(m, out, panels, 30.7, IN1, CROSS[1], N1, strip=('y', 0.8))
    for (x0, x1) in ((2.7, MAIN[0]), (MAIN[1], SIDE[0]), (SIDE[1], 30.7)):
        RF.flat(m, out, panels, x0, x1, 27.3, N1, strip=('x', 0.6))
    # 뒷골목·가로길 위 철골 보 몇 개(4.0)
    for y in (CROSS[0] + 0.1, CROSS[1] - 0.1):
        for (x0, x1) in ((IN0, MAIN[0]), (MAIN[1], PLAZA[1]), (PLAZA[1], SIDE[0]), (SIDE[1], IN1)):
            B(out, 'tie', (x1 - x0, RF.STEEL, 0.3), ((x0 + x1) / 2, y, 3.85), m['steel'])
    for y in range(6, 28, 6):
        B(out, 'tie', (2.4, 0.18, 0.25), (1.5, y, 3.9), m['steel'])
        B(out, 'tie', (3.0, 0.18, 0.25), (32.2, y, 3.9), m['steel'])


def dock(m, out, props):
    """하역장: 서 뒷골목 남쪽 끝(지붕 없음) — 큰 셔터 문(닫힘) · 나무 팔레트 위 상자 탑 · 빈 상자 더미(숨는 곳) · 손수레"""
    x0, x1, y0, y1 = DOCK
    sh = quad('dock_shut', [(x0 + 0.15, y0 + 0.02, 0), (x1 - 0.15, y0 + 0.02, 0), (x1 - 0.15, y0 + 0.02, 3.0), (x0 + 0.15, y0 + 0.02, 3.0)], m['shutter'])
    sh.data.flip_normals(); plane_uv(sh, (x0, y0, 0), (1, 0, 0), (0, 0, 1)); out.append(sh)
    B(out, 'dock_box', ((x1 - x0) - 0.2, 0.35, 0.3), ((x0 + x1) / 2, y0 + 0.18, 3.15), m['ss_dk'])
    for (x, y, nz, band) in ((1.0, 1.4, 4, 0), (1.0, 2.0, 3, 1), (1.95, 3.3, 2, 2)):
        B(out, 'pallet', (1.1, 1.1, 0.14), (x + 0.3, y + 0.2, 0.07), m['pallet'])
        P.crates(m, out, x + 0.3, y + 0.2, 0.14, 1, 2, nz, band, rot=0.0)
    for k in range(3):
        B(out, 'box', (0.6, 0.45, 0.4), (2.2, 1.0 + k * 0.5, 0.2 + (0.4 if k == 1 else 0)), m['card'], 0.01, rot=(0, 0, 0.2 * k))
    S.put(props, 'cart', 1.6, 5.2, 0.0, math.pi / 2 + 0.15)
    S.put(props, 'crate', 2.1, 4.4, 0.0, 0.3, S.CRATE_TINT[2])


def plaza(m, out, props, lights):
    """광장: 평상 둘(쉼터, 0.45) · 둥근 의자 · 광장 앞(옆길 쪽) 상자 벽(×5 부터 밀림, 움직이는 상자)"""
    for (x, y) in ((11.6, 10.0), (15.2, 12.6)):
        B(out, 'pyeong', (1.8, 1.8, 0.08), (x, y, 0.41), m['wood'], 0.01, uv=1.0)
        for dx in (-0.8, 0.8):
            for dy in (-0.8, 0.8):
                B(out, 'pyeong_leg', (0.08, 0.08, 0.37), (x + dx, y + dy, 0.185), m['wood'])
        B(out, 'pyeong_rim', (1.84, 1.84, 0.04), (x, y, 0.35), m['pallet'])
    for (x, y, r) in ((13.2, 8.6, 0.3), (13.5, 9.3, 1.0), (16.8, 11.3, 0.2), (14.0, 13.6, 0.0)):
        S.put(props, 'stool', x, y, 0.0, r)
    S.put(props, 'tteok', 11.4, 10.2, 0.45, 0.4)     # 평상 위 먹다 둔 떡 쟁반
    for i in range(3):        # 상자 벽: 광장 동쪽 끝(x 19.6, 옆길과 사이) 3 × 2단
        for k in range(2):
            S.put(props, 'crate', 19.6, 8.6 + i * 0.62, k * 0.25, math.pi / 2, S.CRATE_TINT[(i + k) % 4])
    S.put(props, 'cart', 12.5, 3.6, 0.0, math.pi / 2 - 0.1)      # 큰길 남쪽 손수레
    S.put(props, 'cart', 22.0, 9.5, 0.0, math.pi / 2 + 0.05)     # 옆길 손수레(동쪽 높이 길)


def flags(m, out):
    """큰길 위 삼각 깃발 줄(보 높이 아래, 색 넷) — 글자 없음"""
    cols = ('flag1', 'flag2', 'flag3', 'flag4')
    for y in (2.5, 4.8, 16.4, 20.5, 24.5):
        x0, x1, z = MAIN[0] + 0.1, MAIN[1] - 0.1, 3.55
        n = int((x1 - x0) / 0.32)
        pts = [(x0 + (x1 - x0) * t / n, y, z - 0.35 * 4 * (t / n) * (1 - t / n)) for t in range(n + 1)]
        import alley_parts as AP
        out.append(AP.tube('flag_line', pts, 0.006, m['cord'], sides=3))
        for k, (a, b) in enumerate(zip(pts, pts[1:])):
            c = ((a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2 - 0.16)
            for sgn in (1, -1):
                bm = bmesh.new()
                vs = [bm.verts.new((a[0] + 0.03, y + sgn * 0.002, a[2] - 0.01)), bm.verts.new((b[0] - 0.03, y + sgn * 0.002, b[2] - 0.01)), bm.verts.new((c[0], y + sgn * 0.002, c[2]))]
                bm.faces.new(vs if sgn < 0 else list(reversed(vs)))
                o = H.mesh_from_bm('flag', bm); H.setmat(o, m[cols[k % 4]])
                out.append(o)


def outside(m, out):
    """입구 밖: 아스팔트 길 · 보도 · 건너편 3층 상가 건물 줄(1층 닫힌 셔터, 위층 창)"""
    g = quad('road', [(-8, -13, 0), (W + 8, -13, 0), (W + 8, -2.2, 0), (-8, -2.2, 0)], m['asphalt'])
    plane_uv(g, (0, 0, 0), (3, 0, 0), (0, 3, 0)); out.append(g)
    sw = quad('walk', [(-8, -2.2, 0.12), (W + 8, -2.2, 0.12), (W + 8, 0.0, 0.12), (-8, 0.0, 0.12)], m['concrete'])
    box_uv(sw, 1.5); out.append(sw)
    B(out, 'curb', (W + 16, 0.15, 0.13), (W / 2, -2.2, 0.065), m['concrete'], uv=1.5)
    rnd = random.Random(5)
    x = -8.0
    while x < W + 8:
        w = rnd.uniform(6.5, 9.5); h = rnd.choice([8.4, 11.2])
        mm = m['brick'] if rnd.random() < 0.55 else m['plaster']
        q = quad('across', [(x, -13.5, 0), (x, -13.5, h), (x + w, -13.5, h), (x + w, -13.5, 0)], mm)
        box_uv(q, 2.0); out.append(q)
        B(out, 'across_cap', (w + 0.1, 0.4, 0.14), (x + w / 2, -13.6, h + 0.07), m['concrete'])
        sh = quad('across_sh', [(x + 0.4, -13.45, 0), (x + 0.4, -13.45, 2.6), (x + w - 0.4, -13.45, 2.6), (x + w - 0.4, -13.45, 0)], m['shutter'])
        plane_uv(sh, (x, -13.45, 0), (1, 0, 0), (0, 0, 1)); out.append(sh)
        B(out, 'across_awn', (w - 0.6, 0.9, 0.06), (x + w / 2, -13.0, 2.9), m['s_cream' if rnd.random() < 0.5 else 's_teal'], 0.01)
        for fl in range(1, int(h // 2.8)):
            for j in range(int(w // 2.2)):
                wx, wz = x + 1.1 + j * 2.2, fl * 2.8 + 1.4
                out.append(quad('across_win', [(wx - 0.65, -13.47, wz - 0.6), (wx - 0.65, -13.47, wz + 0.6), (wx + 0.65, -13.47, wz + 0.6), (wx + 0.65, -13.47, wz - 0.6)], m['glass_dk']))
                out.append(quad('across_sill', [(wx - 0.72, -13.47, wz - 0.66), (wx - 0.72, -13.47, wz - 0.6), (wx + 0.72, -13.47, wz - 0.6), (wx + 0.72, -13.47, wz - 0.66)], m['concrete']))
        x += w + 0.1
    for xx in (4.0, 18.0, 29.0):  # 가로수 자리 대신 가로등 기둥(수수하게)
        B(out, 'pole', (0.14, 0.14, 4.5), (xx, -1.9, 2.25), m['steel_dk'])
        B(out, 'pole_arm', (0.08, 0.9, 0.08), (xx, -1.5, 4.45), m['steel_dk'])


def build():
    m = P.M()
    out, ref, panels, glass, props, lights, frost = [], [], [], [], [], [], []
    floor(m, out)
    walls(m, out, ref)
    stalls(m, out, ref, props, lights)
    roof(m, out, ref, panels, glass, frost)
    dock(m, out, props)
    plaza(m, out, props, lights)
    flags(m, out)
    outside(m, out)
    for o in out:
        tag(o, BAKED)
    for o in ref:
        tag(o, REF)
    bpy.context.view_layer.update()
    for o in out:
        if not o.data.uv_layers:
            box_uv(o, 1.0)
        elif o.data.uv_layers[0].name != 'UVMap':
            o.data.uv_layers[0].name = 'UVMap'
    for o in out + ref:
        if o.name.startswith('floor'):
            box_uv(o, 3.0)
    return dict(baked=out, ref=ref, panels=panels, glass=glass, frost=frost, props=props, lights=lights, mats=m)

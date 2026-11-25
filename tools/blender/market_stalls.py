# 시장 점포 속 채우기(market_build.py 가 씀): 과일 · 채소 · 생선 · 곡물 · 떡 · 그릇 + 닫힌 가게 앞 · 뒷골목 잡동사니.
# 정적(구움) 진열은 out 에, 움직이는 물건(market_props.py 18종)은 놓을 자리만 props 에 (종류, x, y, z, 돌림, 색) 로 적음, 전구 자리는 lights 에.
# 점포 안쪽 거리 d → x = X(d) = xf - f·d, 길 쪽 거리 → O(d) = xf + f·d.
import bpy, math, random
import house_lib as H
from house_lib import lathe, plane_uv
import market_parts as P
from market_parts import B, pile, crates, sacks, table, rack, bulb, TABLE_H

CRATE_TINT = ['#b8433a', '#3e6b9c', '#4e8a4f', '#d6a63a']


def put(props, name, x, y, z, yaw=0.0, tint=None):
    props.append(dict(m=name, p=(round(x, 3), round(y, 3), round(z, 3)), r=round(yaw, 3), **({'c': tint} if tint else {})))


def fruit(m, out, props, lights, xf, f, y0, y1, d, seed):
    rnd = random.Random(seed)
    X = lambda t: xf - f * t
    O = lambda t: xf + f * t
    P.inner(m, out, xf, f, y0, y1, d)
    table(m, out, X(0.3), O(0.85), y0 + 0.25, y1 - 0.25, TABLE_H, top='grass')
    w = y1 - y0
    for k, kind in enumerate(('orange', 'apple', 'orange')):
        yc = y0 + 0.35 + (w - 0.7) * (k + 0.5) / 3
        pile(m, out, O(0.28), yc, TABLE_H, 0.33, min(0.36, (w - 0.75) / 6), 0.17, kind, seed=seed + k)
        B(out, 'tag', (0.01, 0.12, 0.08), (O(0.82), yc, TABLE_H + 0.06), m['icon'], rot=(0, f * 0.3, 0))   # 값 표(빈 카드, 글자 없음)
    for k in range(4):
        put(props, 'tangerine', O(0.6 + 0.06 * (k % 2)), y0 + 0.45 + k * 0.12, TABLE_H, rnd.uniform(0, 6))
    for k in range(3):
        put(props, 'apple', O(0.62), y1 - 0.45 - k * 0.12, TABLE_H, rnd.uniform(0, 6))
    put(props, 'basket', O(0.0), (y0 + y1) / 2, TABLE_H, 0.3)
    put(props, 'crate', O(1.15), y0 + 0.4, 0.0, 0.1, CRATE_TINT[0])
    put(props, 'crate', O(1.15), y0 + 0.4, 0.25, 0.05, CRATE_TINT[3])
    put(props, 'crate', O(1.2), y0 + 0.9, 0.0, -0.2, CRATE_TINT[1])
    crates(m, out, X(d - 0.35), (y0 + y1) / 2, 0.0, 1, max(1, int((w - 0.6) / 0.41)), 3, seed % 4, rot=0.0)
    for k in range(2):  # 안쪽 상자 위 종이 상자
        B(out, 'box', (0.5, 0.35, 0.3), (X(d - 0.35), y0 + 0.5 + k * 0.6, 0.9), m['card'], 0.01)
    for t in (0.33, 0.67):
        lights.append(bulb(m, out, X(0.6), y0 + w * t))


def veg(m, out, props, lights, xf, f, y0, y1, d, seed):
    rnd = random.Random(seed)
    X = lambda t: xf - f * t
    O = lambda t: xf + f * t
    P.inner(m, out, xf, f, y0, y1, d)
    w = y1 - y0
    table(m, out, X(0.2), O(0.9), y0 + 0.25, y1 - 0.25, 0.6)
    for k, kind in enumerate(('leafy', 'radish', 'cabbage')):
        yc = y0 + 0.35 + (w - 0.7) * (k + 0.5) / 3
        pile(m, out, O(0.33), yc, 0.6, 0.34, min(0.36, (w - 0.75) / 6), 0.2, kind, seed=seed + k)
    for k in range(2):
        put(props, 'scallion', O(0.72), y0 + 0.5 + k * 0.14, 0.6, rnd.uniform(-0.2, 0.2))
        put(props, 'radish', O(0.75), (y0 + y1) / 2 + k * 0.1, 0.6, math.pi / 2 + rnd.uniform(-0.3, 0.3))
        put(props, 'cabbage', O(1.15), y1 - 0.5 - k * 0.22, 0.0)
    put(props, 'bucket', O(1.1), y0 + 0.4, 0.0)
    put(props, 'basket', X(0.4), y1 - 0.5, 0.0)
    crates(m, out, X(d - 0.35), (y0 + y1) / 2, 0.0, 1, max(1, int((w - 0.6) / 0.41)), 2, 2)
    sacks(m, out, X(d - 1.1), y0 + 0.5, 0.0, 1, 1, 2, rot=math.pi / 2)
    for t in (0.33, 0.67):
        lights.append(bulb(m, out, X(0.6), y0 + w * t))


def fish(m, out, props, lights, xf, f, y0, y1, d, seed, rich=True):
    rnd = random.Random(seed)
    X = lambda t: xf - f * t
    O = lambda t: xf + f * t
    P.inner(m, out, xf, f, y0, y1, d, wall='tile')
    w = y1 - y0
    B(out, 'mat', (d - 0.1, w - 0.2, 0.012), (X(d / 2), (y0 + y1) / 2, 0.006), m['rubber'])
    table(m, out, X(0.35), O(0.75), y0 + 0.3, y1 - 0.3, TABLE_H, top='ss', legs='ss')
    ice = B(out, 'ice', (1.0, w - 0.7, 0.09), (O(0.2), (y0 + y1) / 2, TABLE_H + 0.04), m['fishice'], 0.02, rot=(0, f * math.radians(7), 0))
    bpy.context.view_layer.update()
    plane_uv(ice, (O(0.7), y0, 0), (0, 2.0, 0), (-f * 1.0, 0, 0))   # 생선 그림: 머리가 길 쪽
    for k in range(4):  # 스티로폼 상자 쌓기(옆 칸막이 쪽)
        B(out, 'styro', (0.6, 0.4, 0.15), (X(0.9), y0 + 0.3, 0.075 + k * 0.152), m['styro'], rot=(0, 0, math.pi / 2))
    rack(m, out, X(0.15), X(0.7), y1 - 0.62, y1 - 0.12, 3, 1.5)   # 건어물 선반(높이 길 1.5)
    for k in range(3):
        for j in range(2):
            B(out, 'dried', (0.2, 0.18, 0.1), (X(0.3 + j * 0.25), y1 - 0.37, 1.5 * (k + 1) / 3 + 0.05), m['dried'])
    B(out, 'sink', (0.6, 1.0, 0.85), (X(d - 0.35), (y0 + y1) / 2, 0.425), m['ss'], 0.01)
    hose = lathe('hose', [(0.16, 0.0), (0.2, 0.0), (0.2, 0.04), (0.16, 0.04)], (0, 0, 0), 14, m['hose'])
    hose.rotation_euler = (0, math.radians(90 * f), 0); hose.location = (X(d - 0.03), y1 - 0.5, 1.3)
    out.append(hose)
    if rich:
        put(props, 'fishbox', O(1.15), y0 + 0.45, 0.0, 0.1)
        put(props, 'fishbox', O(1.12), y0 + 0.5, 0.15, -0.05)
        put(props, 'mackerel', O(0.35), y1 - 0.55, TABLE_H + 0.09, 0.2)
        put(props, 'fishchunk', O(0.5), y0 + 0.55, TABLE_H + 0.09, 0.4)
        put(props, 'bucket', O(1.1), y1 - 0.4, 0.0)
    put(props, 'fishbox', O(1.2), y1 - 0.9, 0.0, rnd.uniform(-0.2, 0.2))
    put(props, 'mackerel', O(0.42), (y0 + y1) / 2, TABLE_H + 0.09, -0.3)
    put(props, 'mackerel', O(0.4), (y0 + y1) / 2 + 0.25, TABLE_H + 0.09, 0.1)
    put(props, 'fishchunk', O(0.55), (y0 + y1) / 2 - 0.3, TABLE_H + 0.09, 1.2)
    for t in (0.33, 0.67):
        lights.append(bulb(m, out, X(0.6), y0 + w * t))


def grain(m, out, props, lights, xf, f, y0, y1, d, seed):
    """곡물: 가운데 높이 길(자루 0.4 → 자루 탑 0.8 → 냉장 진열장 1.5 → 천막 2.2)"""
    X = lambda t: xf - f * t
    O = lambda t: xf + f * t
    P.inner(m, out, xf, f, y0, y1, d)
    w = y1 - y0
    sacks(m, out, O(0.65), y0 + 0.4, 0.0, 1, 1, 2, rot=math.pi / 2)       # 0.4
    sacks(m, out, O(0.1), y0 + 0.4, 0.0, 1, 1, 4, rot=math.pi / 2)        # 0.8
    B(out, 'fridge', (0.7, 0.75, 1.5), (X(0.4), y0 + 0.95, 0.75), m['fridge'], 0.02)
    B(out, 'fridge_gl', (0.02, 0.6, 1.1), (X(0.4) + f * 0.36, y0 + 0.95, 0.8), m['glass_dk'])
    for k, mm in enumerate(('rice', 'millet', 'beans', 'rice')):  # 말통 넷 + 곡식 더미
        yc = y0 + 1.6 + k * 0.52
        if yc > y1 - 0.3:
            break
        B(out, 'bin', (0.5, 0.48, 0.45), (O(0.25), yc, 0.225), m['wood'], 0.01, uv=1.0)
        pile(m, out, O(0.25), yc, 0.45, 0.22, 0.21, 0.12, mm, seed=seed + k)
    sacks(m, out, X(d - 0.4), (y0 + y1) / 2, 0.0, 1, max(1, int((w - 0.5) / 0.41)), 3)
    for k in range(3):
        put(props, 'ricesack', O(1.15), y0 + 1.3 + k * 0.45, 0.0, math.pi / 2 + k * 0.1)
    put(props, 'basket', O(0.25), y0 + 1.6, 0.57)
    lights.append(bulb(m, out, X(0.6), (y0 + y1) / 2))


def tteok(m, out, props, lights, xf, f, y0, y1, d, seed):
    X = lambda t: xf - f * t
    O = lambda t: xf + f * t
    P.inner(m, out, xf, f, y0, y1, d, wall='tile')
    w = y1 - y0
    B(out, 'counter', (0.9, w - 0.5, 0.8), (O(0.05), (y0 + y1) / 2, 0.4), m['cream'], 0.01)
    B(out, 'counter_t', (0.95, w - 0.45, 0.04), (O(0.05), (y0 + y1) / 2, 0.82), m['ss'], 0.008)
    cols = ('tteok_w', 'tteok_p', 'tteok_g', 'grain_y')
    for k in range(int((w - 0.9) / 0.45)):
        yc = y0 + 0.55 + k * 0.45
        B(out, 'tray', (0.4, 0.32, 0.02), (O(-0.12), yc, 0.85), m['ss'], 0.005)
        for i in range(3):
            B(out, 'tk', (0.11, 0.08, 0.04), (O(-0.24 + i * 0.12), yc, 0.88), m[cols[(k + i) % 4]], 0.012)
    for k in range(3):
        put(props, 'tteok', O(0.3), y0 + 0.6 + k * 0.5, 0.84, 0.0)
    table(m, out, X(d - 0.2), X(d - 0.8), y0 + 0.3, y1 - 0.3, 0.75, top='wood')
    put(props, 'siru', X(d - 0.5), y0 + 0.7, 0.75)
    put(props, 'siru', X(d - 0.5), y1 - 0.7, 0.75)
    for k in range(3):  # 쌓아 둔 시루(구움)
        out.append(lathe('siru_s', [(0.0, 0.0), (0.15, 0.0), (0.2, 0.18), (0.21, 0.28), (0.0, 0.28)], (X(d - 0.5), (y0 + y1) / 2, 0.75 + k * 0.27), 14, m['basin']))
    lights.append(bulb(m, out, X(0.6), (y0 + y1) / 2))


def bowls(m, out, props, lights, xf, f, y0, y1, d, seed):
    """그릇: 동쪽 높이 길(대야 탑 0.4 → 그릇 좌판 0.85 → 쇠 선반 1.5 → 천막 2.2)"""
    X = lambda t: xf - f * t
    O = lambda t: xf + f * t
    P.inner(m, out, xf, f, y0, y1, d)
    w = y1 - y0
    for k in range(5):  # 대야 탑(0.4)
        out.append(lathe('basin_s', [(0.0, 0.0), (0.24, 0.0), (0.3, 0.18), (0.31, 0.2), (0.0, 0.2)], (O(1.0), y0 + 0.5, k * 0.05), 14, m['basin']))
    table(m, out, X(0.2), O(0.75), y0 + 1.0, y1 - 0.3, TABLE_H)
    for k in range(int((w - 1.3) / 0.25)):
        yc = y0 + 1.15 + k * 0.25
        out.append(lathe('bowl_s', [(0.0, 0.0), (0.05, 0.0), (0.075, 0.12), (0.0, 0.12)], (O(0.1 + 0.25 * (k % 2)), yc, TABLE_H), 8, m['ss']))
    rack(m, out, X(0.1), X(0.6), y1 - 0.6, y1 - 0.1, 3, 1.5)   # 쇠 선반(높이 길 1.5)
    for side in (y0 + 0.4, y1 - 0.4):  # 벽 선반 4단 + 그릇
        rack(m, out, X(d - 0.05), X(d - 0.45), side - 0.3, side + 0.3, 4, 1.8)
        for k in range(4):
            z = 1.8 * (k + 1) / 4 - 0.45
            for j in range(2):
                out.append(lathe('bowl_s', [(0.0, 0.0), (0.06, 0.0), (0.09, 0.1), (0.0, 0.1)], (X(d - 0.25), side - 0.13 + j * 0.26, z), 8, m['ss' if k % 2 else 'cream']))
    for k in range(3):
        put(props, 'bowls', O(0.45), y0 + 1.3 + k * 0.4, TABLE_H, 0.0)
    put(props, 'basin', O(1.1), y1 - 0.5, 0.0)
    put(props, 'basin', O(1.6), y0 + 1.2, 0.0)
    for t in (0.33, 0.67):
        lights.append(bulb(m, out, X(0.6), y0 + w * t))


def clutter(m, out, xf, f, y0, y1, seed):
    """닫힌 가게·뒷골목 앞 잡동사니(구움): 상자 탑 · 자루 · 대야 · 호스 고리"""
    rnd = random.Random(seed)
    O = lambda t: xf + f * t
    k = rnd.randrange(4)
    yc = rnd.uniform(y0 + 0.5, y1 - 0.5)
    if k == 0:
        crates(m, out, O(0.3), yc, 0.0, 1, 1, rnd.randint(2, 4), rnd.randrange(4), rot=rnd.uniform(-0.15, 0.15))
    elif k == 1:
        B(out, 'box', (0.55, 0.4, 0.35), (O(0.3), yc, 0.175), m['card'], 0.01, rot=(0, 0, rnd.uniform(-0.3, 0.3)))
        B(out, 'box', (0.45, 0.35, 0.3), (O(0.32), yc + 0.05, 0.5), m['card'], 0.01, rot=(0, 0, rnd.uniform(-0.3, 0.3)))
    elif k == 2:
        for j in range(3):
            out.append(lathe('basin_s', [(0.0, 0.0), (0.24, 0.0), (0.3, 0.18), (0.31, 0.2), (0.0, 0.2)], (O(0.4), yc, j * 0.05), 16, m['basin' if j else 'blue']))
    else:
        for j in range(4):
            B(out, 'styro', (0.6, 0.4, 0.15), (O(0.25), yc, 0.075 + j * 0.152), m['styro'], rot=(0, 0, math.pi / 2))


def endwall(m, out, x0, x1, y, g, seed):
    """점포 덩어리 끝 벽(가로길·광장·뒷골목 쪽, g = 벽이 보는 쪽 +1/-1)이 밋밋하지 않게: 자판기(상표 없음) · 수도꼭지와 대야 · 게시판(빈 종이) · 계량기 함 · 빨간 소화기 함"""
    rnd = random.Random(seed)
    Y = lambda d: y + g * d
    w = x1 - x0
    xs = [x0 + 0.5 + w * t for t in (0.12, 0.42, 0.72)]
    kinds = rnd.sample(['vend', 'tap', 'board', 'meter', 'ext'], 3)
    for x, k in zip(xs, kinds):
        if k == 'vend':
            B(out, 'vend', (0.95, 0.75, 1.8), (x, Y(0.42), 0.9), m['fridge'], 0.02)
            B(out, 'vend_p', (0.85, 0.02, 1.0), (x - 0.03, Y(0.8), 1.15), m['s_red'])
            B(out, 'vend_g', (0.5, 0.02, 0.75), (x - 0.12, Y(0.815), 1.2), m['glass_dk'])
            B(out, 'vend_s', (0.6, 0.06, 0.12), (x, Y(0.82), 0.35), m['steel_dk'])
        elif k == 'tap':
            B(out, 'pipe_v', (0.04, 0.04, 1.0), (x, Y(0.04), 0.5), m['pipe'])
            B(out, 'tap', (0.04, 0.14, 0.04), (x, Y(0.11), 0.95), m['ss'])
            out.append(lathe('basin_s', [(0.0, 0.0), (0.24, 0.0), (0.3, 0.18), (0.31, 0.2), (0.0, 0.2)], (x, Y(0.35), 0.0), 14, m['blue']))
        elif k == 'board':
            B(out, 'cork', (0.9, 0.03, 0.6), (x, Y(0.02), 1.5), m['card'])
            for j in range(4):
                B(out, 'paper', (0.18, 0.006, 0.24), (x - 0.3 + j * 0.2, Y(0.038), 1.5 + (0.08 if j % 2 else -0.06)), m['cream' if j % 3 else 'tteok_p'])
        elif k == 'meter':
            B(out, 'meter', (0.4, 0.15, 0.5), (x, Y(0.08), 1.9), m['pipe'])
            B(out, 'conduit_v', (0.04, 0.04, 2.2), (x + 0.12, Y(0.03), 3.15), m['pipe'])
        else:
            B(out, 'ext', (0.35, 0.2, 0.7), (x, Y(0.1), 0.85), m['s_red'], 0.01)
            B(out, 'ext_w', (0.25, 0.01, 0.4), (x, Y(0.205), 0.9), m['glass_dk'])

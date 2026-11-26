# 시장 끝 장면 세트 2/2: 시장 둘레 동네 — 한국 옛 시장 골목처럼 낮은 상가주택·빌라·기와 단독주택, 옥상 초록 방수 칠·물탱크·빨랫줄·대야 화분,
# 창은 알루미늄 틀 + 유리(하늘 비침·커튼·블라인드), 1층 가게 셔터·색 간판 띠(글자 없음)·천막, 거리(아스팔트·보도·횡단보도·노란 중앙선)·전봇대·주차된 차.
# 전깃줄과 먼 아파트 실루엣은 숫자만 meta 로(three 가 선·상자로 그림 — 삼각형 아낌). market_end_bake.py 가 부름. 좌표 = market_build(블렌더, 미터).
import math, random
from mathutils import Vector
import house_lib as H
from house_lib import rbox, quad, lathe, box_uv, plane_uv
import market_build as MB
from market_end_build import face, strips, wq, B

W, D = MB.W, MB.D
ROAD_S = (-13.0, -2.2)          # 남쪽 큰길(시장 입구 앞)
ALLEY = 6.0                     # 서·동·북 골목 폭
HOOKS = ((-0.12, 11.0, 4.1), (W + 0.12, 19.0, 4.1))   # 시장 벽 전깃줄 고정쇠(market_end_build.equipment)
SIGNS = ('s_blue', 's_red', 's_green', 's_yel', 's_cream', 's_teal', 's_pink')
SIDES = dict(S=((0, -1), lambda b: ((b[0], b[2]), (b[1], b[2]))), N=((0, 1), lambda b: ((b[1], b[3]), (b[0], b[3]))),
             W=((-1, 0), lambda b: ((b[0], b[3]), (b[0], b[2]))), E=((1, 0), lambda b: ((b[1], b[2]), (b[1], b[3]))))


def rect(out, name, c, n, w, h, mm, col=None, off=0.0):
    """벽 앞 네모 한 장(앞면 = n 쪽). col = 창 유리 그림 칸(0~3)"""
    n = Vector((n[0], n[1], 0)); r = Vector((-n.y, n.x, 0)); up = Vector((0, 0, 1))
    c = Vector(c) + n * off
    pts = [c - r * w / 2 - up * h / 2, c + r * w / 2 - up * h / 2, c + r * w / 2 + up * h / 2, c - r * w / 2 + up * h / 2]
    uvs = [((col + 0.005) / 4, 0.005), ((col + 0.995) / 4, 0.005), ((col + 0.995) / 4, 0.995), ((col + 0.005) / 4, 0.995)] if col is not None else None
    o = face(name, [tuple(p) for p in pts], mm, uvs)
    out.append(o)
    return o


def window(m, out, c, n, w, h, rnd, grill=False):
    rect(out, 'w_glass', c, n, w + 0.14, h + 0.14, m['win'], rnd.choice((0, 0, 1, 2, 3)), off=0.03)   # 틀까지 그린 창 한 장(작은 틀 조각은 구운 빛이 얼룩져서)
    nv = Vector((n[0], n[1], 0))
    s = Vector(c) + nv * 0.07 - Vector((0, 0, h / 2 + 0.07))
    B(out, 'w_sill', (abs(n[1]) * (w + 0.2) + abs(n[0]) * 0.14, abs(n[0]) * (w + 0.2) + abs(n[1]) * 0.14, 0.05), tuple(s), m['concrete_c'])
    if grill:   # 방범창 살(세로 넷)
        for k in range(4):
            r = Vector((-n[1], n[0], 0))
            p = Vector(c) + nv * 0.1 + r * (-w / 2 + w * (k + 0.5) / 4)
            B(out, 'w_bar', (0.025, 0.025, h + 0.06), tuple(p), m['grill'])


def wall_ac(m, out, c, n):
    nv = Vector((n[0], n[1], 0))
    p = Vector(c) + nv * 0.2
    B(out, 'ac', (abs(n[0]) * 0.3 + abs(n[1]) * 0.8, abs(n[1]) * 0.3 + abs(n[0]) * 0.8, 0.6), tuple(p), m['ac_ext'], 0.02, 1)
    rect(out, 'ac_fan', tuple(p + Vector((-n[1], n[0], 0)) * 0.12), n, 0.42, 0.42, m['ac_dark'], off=0.152)


def tank_s(m, out, x, y, z, r=0.55, h=1.3):
    out.append(lathe('tank', [(r, 0.0), (r, h * 0.48), (r + 0.02, h * 0.5), (r, h * 0.52), (r, h), (r * 0.75, h + 0.1), (0.0, h + 0.14)], (x, y, z + 0.3), 12, m['tank']))
    B(out, 'tank_stand', (r * 2 + 0.1, r * 2 + 0.1, 0.3), (x, y, z + 0.15), m['steel_dk'])


def pot(m, out, x, y, z, rnd):
    if rnd.random() < 0.55:   # 빨간 고무 대야 + 잎채소
        out.append(lathe('basin', [(0.22, 0.0), (0.29, 0.24), (0.0, 0.2)], (x, y, z), 8, m['basin']))
        out.append(H.ellipsoid('leafy', (0.22, 0.22, rnd.uniform(0.12, 0.22)), (x, y, z + 0.16), m['leaf'], seg=6, rings=4))
    else:                     # 스티로폼 상자 텃밭
        B(out, 'styro', (0.6, 0.4, 0.28), (x, y, z + 0.14), m['styro'])
        out.append(face('greens', [(x - 0.27, y - 0.17, z + 0.29), (x + 0.27, y - 0.17, z + 0.29), (x + 0.27, y + 0.17, z + 0.29), (x - 0.27, y + 0.17, z + 0.29)], m['leaf']))


def laundry(m, out, wires, x0, y0, x1, y1, z, rnd):
    """빨랫줄: 기둥 둘 + 줄(meta.wires) + 빨래 몇 장(앞뒤 두 장)"""
    for (x, y) in ((x0, y0), (x1, y1)):
        B(out, 'lpost', (0.05, 0.05, 1.7), (x, y, z + 0.85), m['grill'])
    wires.append(((x0, y0, z + 1.65), (x1, y1, z + 1.65), 0.08))
    L = math.dist((x0, y0), (x1, y1)); d = Vector(((x1 - x0) / L, (y1 - y0) / L, 0)); n = (d.y, -d.x)
    k = 0.5
    while k < L - 0.6:
        w, h = rnd.uniform(0.35, 0.7), rnd.uniform(0.45, 0.8)
        cc = Vector((x0, y0, z + 1.6 - h / 2)) + d * (k + w / 2)
        mm = m[rnd.choice(('cloth1', 'cloth1', 'cloth2', 'cloth3', 'cloth4'))]
        rect(out, 'cloth', tuple(cc), n, w, h, mm, off=0.004)
        rect(out, 'cloth', tuple(cc), (-n[0], -n[1]), w, h, mm, off=0.004)
        k += w + rnd.uniform(0.15, 0.5)


def body(m, out, b, z1, mm, tile=2.0, sides='SNWE'):
    for s in sides:
        a, c = SIDES[s][1](b)
        wq(out, 'body', a, c, 0.0, z1, mm, tile)


def flat_top(m, out, wires, b, zr, rnd, stuff=True, front='S'):
    """평지붕 + 난간(0.6 m) + 옥상 살림(계단실·물탱크·빨랫줄·화분)"""
    x0, x1, y0, y1 = b
    t = 0.2
    q = face('rooftop', [(x0 + t, y0 + t, zr), (x1 - t, y0 + t, zr), (x1 - t, y1 - t, zr), (x0 + t, y1 - t, zr)], m['green'] if rnd.random() < 0.75 else m['concrete'])
    plane_uv(q, (0, 0, 0), (4, 0, 0), (0, 4, 0)); out.append(q)
    bi = (x0 + t, x1 - t, y0 + t, y1 - t)
    for s in 'SNWE':   # 난간 안쪽 면(안을 봄 = 바깥 면 순서를 뒤집음) + 윗면
        a, c = SIDES[s][1](bi)
        wq(out, 'par_in', c, a, zr, zr + 0.6, m['plaster'])
    for (cx, cy, lx, ly) in (((x0 + x1) / 2, y0 + t / 2, x1 - x0, t), ((x0 + x1) / 2, y1 - t / 2, x1 - x0, t), (x0 + t / 2, (y0 + y1) / 2, t, y1 - y0 - 2 * t), (x1 - t / 2, (y0 + y1) / 2, t, y1 - y0 - 2 * t)):
        out.append(face('par_top', [(cx - lx / 2, cy - ly / 2, zr + 0.6), (cx + lx / 2, cy - ly / 2, zr + 0.6), (cx + lx / 2, cy + ly / 2, zr + 0.6), (cx - lx / 2, cy + ly / 2, zr + 0.6)], m['concrete_c']))
    if not stuff:
        if rnd.random() < 0.6:
            tank_s(m, out, x1 - 1.4, y1 - 1.4, zr, 0.5, 1.2)
        return
    # 계단실(뒤쪽 모서리) + 문
    bx, by = (x1 - 1.6, y1 - 1.5) if front in 'SW' else (x0 + 1.6, y0 + 1.5)
    if rnd.random() < 0.7:
        B(out, 'stair', (2.4, 2.2, 2.4), (bx, by, zr + 1.2), m['plaster'], uv=2.0)
        B(out, 'stair_cap', (2.6, 2.4, 0.12), (bx, by, zr + 2.46), m['concrete_c'])
        n = {'S': (0, -1), 'N': (0, 1), 'W': (-1, 0), 'E': (1, 0)}[front]
        rect(out, 'door', (bx + n[0] * 1.2, by + n[1] * 1.1, zr + 1.0), n, 0.9, 1.95, m[rnd.choice(('door_g', 'door_b'))], off=0.01)
        if rnd.random() < 0.6:
            tank_s(m, out, bx, by, zr + 2.52, 0.5, 1.1)
    elif rnd.random() < 0.8:
        tank_s(m, out, bx, by, zr)
    if rnd.random() < 0.6 and x1 - x0 > 5:
        ly = (y0 + y1) / 2 + rnd.uniform(-1, 1)
        laundry(m, out, wires, x0 + 1.0, ly, x0 + min(4.5, x1 - x0 - 3.0), ly + rnd.uniform(-0.5, 0.5), zr, rnd)
    for k in range(rnd.randint(1, 3)):
        pot(m, out, x0 + 0.7 + k * 0.8, y0 + 0.7 + rnd.uniform(0, 0.4), zr, rnd)


def shop(m, out, wires, b, front, floors, wall, rnd, stuff=True, side_win=True):
    """상가주택: 1층 가게(셔터나 유리문 + 색 간판 띠 + 가끔 천막) + 위층 창 + 평지붕"""
    x0, x1, y0, y1 = b
    zr = 3.3 + (floors - 1) * 2.8
    body(m, out, b, zr + 0.6, wall)
    for s in 'SNWE':
        n, ab = SIDES[s]
        a, c = ab(b)
        L = math.dist(a, c)
        if s != front and (not side_win or rnd.random() < 0.35):
            continue
        r = Vector(((c[0] - a[0]) / L, (c[1] - a[1]) / L, 0))
        nwin = max(1, int(L // (2.5 if s == front else 3.6)))
        for f in range(1, floors):
            z = 3.3 + (f - 1) * 2.8 + 1.45
            for k in range(nwin):
                p = Vector((a[0], a[1], z)) + r * (L * (k + 0.5) / nwin)
                window(m, out, tuple(p), n, 1.3 if s == front else 1.0, 1.2, rnd, grill=(f == 1 and rnd.random() < 0.3))
                if rnd.random() < 0.22:
                    wall_ac(m, out, tuple(p + r * 1.05 - Vector((0, 0, 0.7))), n)
        if s == front:   # 1층 가게
            mid = Vector(((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, 0))
            w = L - 0.8
            if rnd.random() < 0.5:
                o = rect(out, 'shutter', tuple(mid + Vector((0, 0, 1.3))), n, w, 2.6, m['shutter'], off=0.02)
                plane_uv(o, (0, 0, 0), tuple(r), (0, 0, 1))
            else:
                rect(out, 'shop_gl', tuple(mid + Vector((0, 0, 1.3))), n, w, 2.6, m['win'], 0, off=0.025)
            nv = Vector((n[0], n[1], 0))
            B(out, 'signband', (abs(n[1]) * (L - 0.3) + abs(n[0]) * 0.16, abs(n[0]) * (L - 0.3) + abs(n[1]) * 0.16, 0.7), tuple(mid + nv * 0.08 + Vector((0, 0, 2.95))), m[rnd.choice(SIGNS)])
            if rnd.random() < 0.45:   # 천막(위에서 보이는 면 하나)
                band = rnd.randint(0, 3)
                v0, v1 = 1 - (band + 1) / 4 + 0.02, 1 - band / 4 - 0.02
                p0, p1 = Vector((a[0], a[1], 2.55)) + r * 0.3, Vector((c[0], c[1], 2.55)) - r * 0.3
                q0, q1 = p1 + nv * 1.1 - Vector((0, 0, 0.3)), p0 + nv * 1.1 - Vector((0, 0, 0.3))
                out.append(face('awn', [tuple(p0), tuple(q1), tuple(q0), tuple(p1)], m['awning'], [(0, v1), (0, v0), (L / 1.0, v0), (L / 1.0, v1)]))
    flat_top(m, out, wires, b, zr, rnd, stuff, front)
    return zr


def house(m, out, b, floors, wall, band, rnd):
    """옛 단독주택: 벽 + 창 + 시멘트 기와 모임지붕(처마 0.45 m, 물매 27°)"""
    x0, x1, y0, y1 = b
    zt = floors * 2.8 + 0.2
    body(m, out, b, zt, wall)
    for s in 'SNWE':
        n, ab = SIDES[s]
        a, c = ab(b)
        L = math.dist(a, c)
        r = Vector(((c[0] - a[0]) / L, (c[1] - a[1]) / L, 0))
        nw = max(1, int(L // 3.2))
        for f in range(floors):
            for k in range(nw):
                window(m, out, tuple(Vector((a[0], a[1], f * 2.8 + 1.55)) + r * (L * (k + 0.5) / nw)), n, 1.2, 1.1, rnd, grill=(f == 0))
    o = 0.45
    X0, X1, Y0, Y1, z = x0 - o, x1 + o, y0 - o, y1 + o, zt - 0.05
    tn = math.tan(math.radians(27))
    if X1 - X0 >= Y1 - Y0:
        d = (Y1 - Y0) / 2; zr = z + d * tn; ym = (Y0 + Y1) / 2
        R0_, R1_ = (X0 + d, ym, zr), (X1 - d, ym, zr)
        roof = [([(X0, Y0, z), (X1, Y0, z), R1_, R0_], (1, 0, 0), (0, d, zr - z)), ([(X1, Y1, z), (X0, Y1, z), R0_, R1_], (1, 0, 0), (0, -d, zr - z)),
                ([(X0, Y1, z), (X0, Y0, z), R0_], (0, 1, 0), (d, 0, zr - z)), ([(X1, Y0, z), (X1, Y1, z), R1_], (0, 1, 0), (-d, 0, zr - z))]
    else:
        d = (X1 - X0) / 2; zr = z + d * tn; xm = (X0 + X1) / 2
        R0_, R1_ = (xm, Y0 + d, zr), (xm, Y1 - d, zr)
        roof = [([(X1, Y0, z), (X1, Y1, z), R1_, R0_], (0, 1, 0), (-d, 0, zr - z)), ([(X0, Y1, z), (X0, Y0, z), R0_, R1_], (0, 1, 0), (d, 0, zr - z)),
                ([(X0, Y0, z), (X1, Y0, z), R0_], (1, 0, 0), (0, d, zr - z)), ([(X1, Y1, z), (X0, Y1, z), R1_], (1, 0, 0), (0, -d, zr - z))]
    for pts, du, dv in roof:
        strips(out, 'giwa', pts, m['giwa'], du, dv, 2.0, 2.0, band)
    B(out, 'ridge', (abs(R1_[0] - R0_[0]) + 0.16, abs(R1_[1] - R0_[1]) + 0.16, 0.12), ((R0_[0] + R1_[0]) / 2, (R0_[1] + R1_[1]) / 2, zr + 0.03), m['concrete_c'])


def tower(m, out, b, floors, wall, rnd, roof='green'):
    """뒷줄 건물(멀어서 단순하게): 몸 + 층마다 유리 + 평지붕(가끔 물탱크)"""
    x0, x1, y0, y1 = b
    zr = floors * 2.9
    body(m, out, b, zr + 0.5, wall)
    for s in 'SNWE':
        n, ab = SIDES[s]
        a, c = ab(b)
        L = math.dist(a, c)
        r = Vector(((c[0] - a[0]) / L, (c[1] - a[1]) / L, 0))
        nw = max(1, int(L // 3.0))
        for f in range(floors):
            for k in range(nw):
                p = Vector((a[0], a[1], f * 2.9 + 1.6)) + r * (L * (k + 0.5) / nw)
                rect(out, 'w_glass', tuple(p), n, 1.4, 1.3, m['win'], rnd.choice((0, 0, 1, 2, 3)), off=0.03)
    q = face('rooftop', [(x0, y0, zr + 0.5), (x1, y0, zr + 0.5), (x1, y1, zr + 0.5), (x0, y1, zr + 0.5)], m[roof])
    plane_uv(q, (0, 0, 0), (4, 0, 0), (0, 4, 0)); out.append(q)
    if rnd.random() < 0.5:
        tank_s(m, out, x0 + 1.5, y1 - 1.5, zr + 0.5)


def pole(m, out, x, y, arm, trans=False):
    """콘크리트 전봇대(10 m, 가볍게 8각) + 가름대 둘. arm = 가름대 방향(길을 가로지름). 반환 = 전선 거는 점(전기 3 · 통신 2)"""
    out.append(lathe('pole', [(0.17, 0.0), (0.11, 10.0), (0.0, 10.05)], (x, y, 0), 8, m['pole']))
    ax, ay = arm
    B(out, 'arm', (abs(ax) * 2.0 + abs(ay) * 0.1, abs(ay) * 2.0 + abs(ax) * 0.1, 0.1), (x, y, 9.1), m['pole_arm'])
    B(out, 'arm2', (abs(ax) * 1.0 + abs(ay) * 0.08, abs(ay) * 1.0 + abs(ax) * 0.08, 0.08), (x, y, 7.6), m['pole_arm'])
    if trans:
        out.append(lathe('trans', [(0.28, 6.4), (0.28, 7.2), (0.0, 7.26)], (x + ay * 0.42, y - ax * 0.42, 0), 8, m['trans']))
    top = [(x + ax * k, y + ay * k, 9.16) for k in (-0.9, 0.0, 0.9)]
    com = [(x + ax * k, y + ay * k, 7.65) for k in (-0.4, 0.4)]
    return top + com


def car(m, out, x, y, yaw, body_):
    ca, sa = math.cos(yaw), math.sin(yaw)
    P = lambda fx, fy, z: (x + fx * ca - fy * sa, y + fx * sa + fy * ca, z)
    B(out, 'car_body', (4.0, 1.75, 0.62), P(0, 0, 0.56), m[body_], 0.12, 1, rot=(0, 0, yaw))
    B(out, 'car_glass', (2.2, 1.56, 0.48), P(-0.25, 0, 1.08), m['glass'], 0.1, 1, rot=(0, 0, yaw))
    B(out, 'car_roof', (2.0, 1.5, 0.06), P(-0.3, 0, 1.34), m[body_], rot=(0, 0, yaw))
    for fx in (1.3, -1.3):
        for fy in (0.8, -0.8):
            w = lathe('wheel', [(0.3, -0.1), (0.3, 0.1)], (0, 0, 0), 8, m['tire'])
            w.rotation_euler = (math.radians(90), 0, yaw); w.location = P(fx, fy, 0.3)
            out.append(w)


def streets(m, out):
    s0, s1 = ROAD_S
    for (x0, x1, y0, y1) in ((-160, 190, -160, 0.0), (-160, 0.0, 0.0, D), (W, 190, 0.0, D), (-160, 190, D, 190)):   # 땅(시장 자리만 뚫음)
        q = face('ground', [(x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0)], m['asphalt'])
        plane_uv(q, (0, 0, 0), (3, 0, 0), (0, 3, 0)); out.append(q)
    for (x0, x1, y0, y1) in ((-ALLEY, W + ALLEY, s1, 0.0), (-60, 90, s0 - 2.0, s0)):   # 보도(12 cm) + 연석
        q = face('walk', [(x0, y0, 0.12), (x1, y0, 0.12), (x1, y1, 0.12), (x0, y1, 0.12)], m['concrete'])
        plane_uv(q, (0, 0, 0), (1.5, 0, 0), (0, 1.5, 0)); out.append(q)
    wq(out, 'curb', (-ALLEY, s1), (W + ALLEY, s1), 0.0, 0.12, m['concrete'], 1.5)
    wq(out, 'curb', (-60, s0), (90, s0), 0.0, 0.12, m['concrete'], 1.5)
    for dy in (-0.11, 0.11):   # 노란 겹 중앙선
        yc = (s0 + s1) / 2 + dy
        out.append(face('cline', [(-60, yc - 0.06, 0.006), (90, yc - 0.06, 0.006), (90, yc + 0.06, 0.006), (-60, yc + 0.06, 0.006)], m['line_y']))
    y = s0 + 0.6
    while y < s1 - 0.5:   # 횡단보도(입구 앞): 차 가는 쪽으로 긴 흰 띠
        out.append(face('zebra', [(9.4, y, 0.008), (13.6, y, 0.008), (13.6, y + 0.45, 0.008), (9.4, y + 0.45, 0.008)], m['zebra']))
        y += 0.9
    car(m, out, 22.0, -11.6, 0.0, 'car_white')
    car(m, out, -3.0, -11.7, 0.0, 'car_silver')
    car(m, out, 36.2, 9.0, math.pi / 2, 'car_blue')


def ring1(m, out, wires, rnd):
    """시장을 둘러싼 첫 줄(앞이 시장 쪽 길을 봄). 높이는 2~4층 섞음(2층 옥상은 위에서 보임)"""
    def row(span, depth, front, kinds):
        a, b_ = span
        p = a
        for kind in kinds:
            w = rnd.uniform(6.5, 9.5)
            q = min(p + w, b_)
            if q - p < 4: break
            if front == 'N': bb = (p, q, ROAD_S[0] - 2.0 - depth, ROAD_S[0] - 2.0)
            elif front == 'S': bb = (p, q, D + ALLEY, D + ALLEY + depth)
            elif front == 'E': bb = (-ALLEY - depth, -ALLEY, p, q)
            else: bb = (W + ALLEY, W + ALLEY + depth, p, q)
            wall = m[rnd.choice(('brick', 'brick', 'plaster', 'block', 'tile_ext', 'tile_ext2'))]
            if kind == 'h':
                house(m, out, (bb[0] + 0.8, bb[1] - 0.8, bb[2] + 0.8, bb[3] - 0.8), rnd.choice((1, 2)), m[rnd.choice(('plaster', 'tile_ext2', 'brick'))], rnd.randint(0, 1), rnd)
            else:
                fl = int(kind)
                shop(m, out, wires, bb, front, fl, wall, rnd, stuff=fl <= 3)
            p = q + rnd.uniform(0.0, 0.6)
    row((-24, 60), 10.0, 'N', '2342h3243h2342')
    row((-ALLEY - 10, W + ALLEY + 10), 10.0, 'S', '32h423h2432h3')
    row((ROAD_S[0] - 2.0, D + ALLEY), 10.0, 'E', '2h3423h32')
    row((ROAD_S[0] - 2.0, D + ALLEY), 10.0, 'W', '3h24h3243')


def ring2(m, out, rnd):
    """뒷줄: 4~6층 단순 건물(사이사이 길)"""
    walls = ('brick', 'plaster', 'tile_ext', 'block', 'tile_ext2')
    for (x0, x1, y0, y1, along) in ((-60, 95, -58, -30, 'x'), (-60, 95, 48, 76, 'x'), (-48, -20, -28, 46, 'y'), (54, 84, -28, 46, 'y')):
        p = x0 if along == 'x' else y0
        end = x1 if along == 'x' else y1
        while p < end - 5:
            w = rnd.uniform(9, 15)
            q = min(p + w, end)
            dd, off = rnd.uniform(9, 13), rnd.uniform(0, 4)
            if along == 'x':
                bb = (p, q, y1 - off - dd, y1 - off) if y0 < 0 else (p, q, y0 + off, y0 + off + dd)
            else:
                bb = (x1 - off - dd, x1 - off, p, q) if x0 < 0 else (x0 + off, x0 + off + dd, p, q)
            tower(m, out, bb, rnd.randint(3, 6), m[rnd.choice(walls)], rnd, 'green' if rnd.random() < 0.6 else 'concrete')
            p = q + rnd.uniform(3, 7)


def wires_poles(m, out, wires):
    lines = [  # (점들, 가름대 방향) — 골목을 따라
        ([(-5.5, y) for y in (1, 13, 25, 34)], (1, 0)),
        ([(W + 5.5, y) for y in (1, 13, 25, 34)], (1, 0)),
        ([(x, D + 5.5) for x in (4, 17, 29)], (0, 1)),
        ([(x, ROAD_S[0] - 1.2) for x in (-30, -14, 2, 18, 34, 50, 66)], (0, 1)),
    ]
    tops = {}
    for k, (pts, arm) in enumerate(lines):
        prev = None
        for i, (x, y) in enumerate(pts):
            t = pole(m, out, x, y, arm, trans=(i == 1))
            tops[(x, y)] = t
            if prev:
                for a, b in zip(prev, t):
                    wires.append((a, b, 0.35 if a[2] > 8 else 0.45))
            prev = t
    for hook, pk in zip(HOOKS, ((-5.5, 13), (W + 5.5, 13))):   # 전봇대 → 시장 벽
        wires.append((tops[pk][3], hook, 0.3))
    for (pk, tgt) in (((-5.5, 1), (-6.0, 4.0, 6.2)), ((W + 5.5, 25), (W + 6.0, 27.0, 6.2)), ((18, ROAD_S[0] - 1.2), (19.0, ROAD_S[0] - 2.0, 6.0)), ((-14, ROAD_S[0] - 1.2), (-12.0, ROAD_S[0] - 2.0, 6.0))):
        wires.append((tops[pk][4], tgt, 0.3))   # 인입선(전봇대 → 건물 벽)


def far_blocks(rnd):
    """먼 아파트 단지 실루엣(three 가 상자로): [x, y, 길이, 깊이, 높이, 돌림] 블렌더 좌표"""
    out = []
    cx, cy = W / 2, D / 2
    for g in range(9):
        a = g / 9 * math.tau + rnd.uniform(-0.2, 0.2)
        r = rnd.uniform(210, 260)
        for k in range(rnd.randint(2, 4)):
            rr = r + k * rnd.uniform(18, 26)
            aa = a + rnd.uniform(-0.12, 0.12)
            out.append([round(cx + math.cos(aa) * rr, 1), round(cy + math.sin(aa) * rr, 1), round(rnd.uniform(40, 70), 1), round(rnd.uniform(11, 14), 1),
                        round(rnd.choice((12, 15, 15, 18, 20)) * 2.8 + 2.0, 1), round(aa + math.pi / 2 + rnd.uniform(-0.25, 0.25), 3)])
    return out


def build_town(m, out, wires):
    rnd = random.Random(1126)
    streets(m, out)
    ring1(m, out, wires, rnd)
    ring2(m, out, rnd)
    wires_poles(m, out, wires)
    return far_blocks(rnd)

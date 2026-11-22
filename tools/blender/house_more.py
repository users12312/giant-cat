# LDK 의 그 밖의 가구(house_room.build 가 부름): 빨래 바구니(속이 빔 — 고양이가 들어가 숨음) · 로봇청소기(가만히, id 'robot') + 충전대
#  · 캣타워(판 셋, 1.4 m) + 키 큰 책장(1.85 m): 거실 오른쪽 끝(소파 등받이 → 벽 선반 → 캣타워 → 책장 꼭대기로 이어지는 높은 길).
# 실제 규격: 라탄 빨래 바구니 550×380×320 · 로봇청소기 지름 350·높이 95(+센서 20) · 충전대 240×80×110 · 캣타워 600×600×1400
#  · 책장 400(폭)×300(깊이)×1850. 놀이 쪽 상자표(lab/house/catHouseWorld.ts)·집사 길(humanNav.ts)에 같은 숫자.
import bpy, math, random
import house_lib as H
from house_lib import rbox, lathe, tag, DYN
import house_room as R

BASKET = dict(x0=4.15, x1=4.70, y0=-2.36, y1=-1.98, h=0.32, fill=0.15)   # fill = 안에 든 빨래 윗면
ROBOT = dict(x=5.30, y=-2.13, r=0.175, h=0.095)
DOCK = dict(x0=5.18, x1=5.42, y0=-2.40, y1=-2.32, h=0.11)
TOWER = dict(base=(1.70, 2.30, -2.30, -1.70),
             plats=[(1.72, 2.12, -2.12, -1.74, 0.40), (1.96, 2.32, -2.10, -1.72, 0.85), (1.70, 2.14, -2.18, -1.76, 1.40)],
             posts=[(1.92, -1.95, 0.035, 1.37), (2.15, -1.90, 0.035, 0.82)])
BOOKCASE = dict(x0=2.30, x1=2.70, y0=-2.40, y1=-2.10, h=1.85, shelves=(0.06, 0.42, 0.78, 1.14, 1.50))


def basket(m):
    """라탄 빨래 바구니: 엮은 벽 넷(두께 1.2 cm) + 둥근 테 + 바닥 + 안에 갠 빨래 셋(맨 위 = fill)"""
    b = BASKET
    out = []
    cx, cy, w, d, h, t = (b['x0'] + b['x1']) / 2, (b['y0'] + b['y1']) / 2, b['x1'] - b['x0'], b['y1'] - b['y0'], b['h'], 0.012
    for n, size, at in (('bk_w0', (w, t, h), (cx, b['y0'] + t / 2, h / 2)), ('bk_w1', (w, t, h), (cx, b['y1'] - t / 2, h / 2)),
                        ('bk_w2', (t, d - 2 * t, h), (b['x0'] + t / 2, cy, h / 2)), ('bk_w3', (t, d - 2 * t, h), (b['x1'] - t / 2, cy, h / 2))):
        out.append(rbox(n, size, at, 0.004, 1, m['weave']))
    for n, size, at in (('bk_r0', (w + 0.008, 0.022, 0.022), (cx, b['y0'] + 0.006, h)), ('bk_r1', (w + 0.008, 0.022, 0.022), (cx, b['y1'] - 0.006, h)),
                        ('bk_r2', (0.022, d, 0.022), (b['x0'] + 0.006, cy, h)), ('bk_r3', (0.022, d, 0.022), (b['x1'] - 0.006, cy, h))):
        out.append(rbox(n, size, at, 0.01, 2, m['weave']))
    out.append(rbox('bk_floor', (w - 2 * t, d - 2 * t, 0.02), (cx, cy, 0.01), 0.003, 1, m['weave']))
    z = 0.02
    for i, (col, th, rz) in enumerate((('towel1', 0.05, 3), ('towel2', 0.045, -5), ('towel3', 0.035, 8))):
        out.append(H.pillow(f'bk_cloth{i}', (w - 0.07 - i * 0.04, d - 0.07 - i * 0.03, th), (cx + (i - 1) * 0.02, cy, z + th / 2), 0.3, 0.6, m[col],
                            rot=(0, 0, math.radians(rz)), level=2))
        z += th
    return out


def robot(m, mvc):
    """로봇청소기(흰 윗판·짙은 범퍼·센서 탑, 꼭짓점 색 한 몸 = 'robot', 가만히) + 충전대(굽는 쪽)"""
    r = ROBOT
    parts = [lathe('rb_body', [(0.0, 0.008), (r['r'] - 0.01, 0.008), (r['r'], 0.02), (r['r'], r['h'] - 0.02), (r['r'] - 0.012, r['h']), (0.0, r['h'])], (0, 0, 0), 48, m['rb_dark']),
             lathe('rb_top', [(0.0, r['h'] + 0.001), (r['r'] - 0.02, r['h'] + 0.001), (r['r'] - 0.02, r['h'] + 0.003), (0.0, r['h'] + 0.003)], (0, 0, 0), 48, m['rb_white']),
             lathe('rb_lidar', [(0.0, r['h']), (0.042, r['h']), (0.042, r['h'] + 0.018), (0.036, r['h'] + 0.022), (0.0, r['h'] + 0.022)], (0, -0.06, 0), 28, m['rb_white']),
             lathe('rb_btn', [(0.0, r['h'] + 0.003), (0.012, r['h'] + 0.003), (0.012, r['h'] + 0.005), (0.0, r['h'] + 0.005)], (0, 0.05, 0), 16, m['rb_dark'])]
    for p in parts:
        p.location.x += r['x']; p.location.y += r['y']
    rb = H.vc_join(parts, 'robot', mvc)
    tag(rb, DYN)
    d = DOCK
    dock = [rbox('dock', (d['x1'] - d['x0'], d['y1'] - d['y0'], d['h']), ((d['x0'] + d['x1']) / 2, (d['y0'] + d['y1']) / 2, d['h'] / 2), 0.02, 3, m['white']),
            rbox('dock_face', (d['x1'] - d['x0'] - 0.04, 0.004, 0.05), ((d['x0'] + d['x1']) / 2, d['y1'] + 0.001, 0.06), 0.004, 1, m['dark']),
            rbox('dock_plate', (0.2, 0.05, 0.006), ((d['x0'] + d['x1']) / 2, d['y1'] + 0.025, 0.003), 0.003, 1, m['dark'])]
    return dock, [rb]


def cat_tower(m):
    """캣타워: 받침판 + 사이잘 기둥 둘 + 천 씌운 판 셋(0.40·0.85·1.40 m) + 매달린 방울 장난감"""
    t = TOWER
    out = []
    x0, x1, y0, y1 = t['base']
    out.append(rbox('tw_base', (x1 - x0, y1 - y0, 0.035), ((x0 + x1) / 2, (y0 + y1) / 2, 0.0175), 0.012, 2, m['linen']))  # 3.5 cm: 고양이가 그냥 밟고 넘는 턱(4 cm) 아래
    for (px, py, z0, z1) in t['posts']:
        out.append(lathe('tw_post', [(0.0, z0), (0.05, z0), (0.05, z1), (0.0, z1)], (px, py, 0), 20, m['sisal']))
    for (a, b, c, d, top) in t['plats']:
        out.append(rbox('tw_plat', (b - a, d - c, 0.03), ((a + b) / 2, (c + d) / 2, top - 0.015), 0.012, 2, m['linen']))
    # 방울 장난감(B 판 밑 끈)
    px, py = 2.24, -1.78
    out.append(lathe('tw_string', [(0.002, 0.62), (0.002, 0.82)], (px, py, 0), 6, m['dark']))
    ball = lathe('tw_ball', [(0.0, 0.0), (0.02, 0.006), (0.028, 0.025), (0.02, 0.044), (0.0, 0.05)], (px, py, 0.575), 16, m['cushion'])
    out.append(ball)
    return out


def bookcase(m):
    """키 큰 책장(흰색): 옆판·뒤판·선반 다섯·윗판 + 꽂은 책(색 몇 가지) + 맨 아래 라탄 바구니. 윗판은 고양이가 올라섬"""
    b = BOOKCASE
    out = []
    x0, x1, y0, y1, h = b['x0'], b['x1'], b['y0'], b['y1'], b['h']
    cx, cy, w, d = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0
    t = 0.018
    out += [rbox('bc_side', (t, d, h), (x0 + t / 2, cy, h / 2), 0.003, 1, m['white']), rbox('bc_side', (t, d, h), (x1 - t / 2, cy, h / 2), 0.003, 1, m['white']),
            rbox('bc_back', (w - 2 * t, 0.008, h - 0.02), (cx, y0 + 0.004, h / 2), 0.0, 1, m['white']),
            rbox('bc_top', (w, d, t), (cx, cy, h - t / 2), 0.003, 1, m['white'])]
    for z in b['shelves']:
        out.append(rbox('bc_shelf', (w - 2 * t, d - 0.01, t), (cx, cy + 0.005, z - t / 2), 0.002, 1, m['white']))
    rnd = random.Random(11)
    cols = ['book1', 'book2', 'book3', 'bkblue', 'bksand', 'bkbrown']
    for k, z in enumerate(b['shelves'][1:4]):
        x = x0 + t + 0.01
        while x < x1 - t - 0.04:
            bw = rnd.uniform(0.018, 0.035); bh = rnd.uniform(0.2, 0.28); bd = rnd.uniform(0.17, 0.22)
            if rnd.random() < 0.12 and x > x0 + 0.12:  # 가끔 비스듬히 기댄 책
                out.append(rbox('bc_book', (bw, bd, bh), (x + 0.03, y0 + 0.01 + bd / 2, z + bh / 2 * 0.97), 0.003, 1, m[rnd.choice(cols)], rot=(0, math.radians(14), 0)))
                break
            out.append(rbox('bc_book', (bw, bd, bh), (x + bw / 2, y0 + 0.01 + bd / 2, z + bh / 2), 0.003, 1, m[rnd.choice(cols)]))
            x += bw + 0.002
    out.append(rbox('bc_basket', (w - 2 * t - 0.03, d - 0.05, 0.26), (cx, cy + 0.01, b['shelves'][0] + 0.13), 0.01, 2, m['weave']))
    return out


def build(m):
    m.update(dict(
        sisal=H.mat('sisal', tex='sisal.jpg', rough=1.0),
        towel1=H.mat('towel1', '#f3efe6', rough=1.0), towel2=H.mat('towel2', '#b9c7cf', rough=1.0), towel3=H.mat('towel3', '#e3d6c3', rough=1.0),
        rb_white=H.mat('rb_white', '#f2f2f0', rough=0.35), rb_dark=H.mat('rb_dark', '#3d3f43', rough=0.5),
        bkblue=H.mat('bkblue', '#6f8193', rough=0.8), bksand=H.mat('bksand', '#cdb88f', rough=0.8), bkbrown=H.mat('bkbrown', '#8a6c56', rough=0.8),
    ))
    mvc = H.mat_vc('vc', 0.45)
    baked = basket(m) + cat_tower(m) + bookcase(m)
    dock, dyn = robot(m, mvc)
    return baked + dock, dyn

# 골목 세트장(끝 장면 맛보기, 11-24): 현관문 밖 한국 주택가 골목 한 토막 — 실제 크기로 짓고 three 에서 SCALE 배로 키움(3배 고양이가 다시 작아 보이게).
# 실제 골목 사진(참고그림/골목/, 비교만)처럼: 폭 5.2 m 아스팔트 길 · 양옆 3~4층 붉은 벽돌 빌라 · 필로티 주차 빌라 · 담장과 초록 대문 · 전봇대와 얽힌 전선 · 주차된 차 둘 · 고무 대야 화분 · 에어컨 실외기 · 가스관 · 맨홀 · 끝의 건너편 건물 줄.
# 좌표: 원점 = 우리 집 현관문 바깥 문턱 가운데(땅), +y = 골목 앞쪽, x = 옆, z = 위(미터). alley_bake.py 가 부름.
import bpy, math, random
import house_lib as H
from house_lib import rbox, lathe, quad, tag, box_uv, plane_uv, mat, BAKED
import alley_parts as P

SCALE = 4.0            # three 에서 키우는 배수(현관문 0.95 m = 골목 단위 0.24 m)
ROAD = 2.6             # 길 반폭
LEN = 32.0             # 길 길이(그 뒤 가로지르는 길 6 m + 건너편 건물)
DOOR_W, DOOR_H = 0.95 / SCALE, 2.1 / SCALE


def M():
    return dict(
        brick=mat('brick', tex='brick_kr.jpg', rough=0.9), asphalt=mat('asphalt', tex='asphalt.jpg', rough=0.95),
        concrete=mat('concrete', tex='concrete.jpg', rough=0.9), plaster=mat('plaster', tex='plaster.jpg', rough=0.9),
        alu=mat('alu', '#c9ccce', rough=0.4), glass=mat('glass', '#38424c', rough=0.15), grill=mat('grill', '#6e7276', rough=0.5),
        concrete_c=mat('concrete_c', '#bdb8af', rough=0.9), ac_ext=mat('ac_ext', '#e4e3df', rough=0.5), ac_dark=mat('ac_dark', '#4a4d50', rough=0.6),
        gas=mat('gas', '#d6ad3a', rough=0.5), basin=mat('basin', '#b5332c', rough=0.7), leaf=mat('leaf', '#5f8a3e', rough=0.8),
        car_white=mat('car_white', '#e8e8e5', rough=0.3), car_silver=mat('car_silver', '#aeb3b8', rough=0.3), tire=mat('tire', '#262628', rough=0.9),
        lamp_w=mat('lamp_w', '#f2f0e8', rough=0.3), tail=mat('tail', '#9b2a25', rough=0.4),
        pole=mat('pole', '#b4b1aa', rough=0.85), pole_arm=mat('pole_arm', '#7c7f83', rough=0.6), insul=mat('insul', '#d9d6cf', rough=0.4),
        trans=mat('trans', '#8e959a', rough=0.5), lamp_head=mat('lamp_head', '#5d6166', rough=0.5),
        mirror=mat('mirror', '#c9d3db', rough=0.1), mirror_rim=mat('mirror_rim', '#e0752f', rough=0.5),
        wire=mat('wire', '#1d1e20', rough=0.6), iron=mat('iron', '#3b3c3e', rough=0.6),
        gate=mat('gate', '#4f6f58', rough=0.5), roofgreen=mat('roofgreen', '#5f8f6b', rough=0.7), tile_ext=mat('tile_ext', '#d8d3c8', rough=0.6),
        shutter=mat('shutter', '#9a9ea2', rough=0.5), door_al=mat('door_al', '#7d8287', rough=0.4), curb=mat('curb', '#a3a09a', rough=0.9),
    )


def facade_box(m, out, name, x_road, side, y0, y1, h, depth, mm, tile):
    """건물 한 덩어리: 길 쪽 면(x = x_road)·양 옆면·윗면만(뒤·바닥 면은 안 보여서 뺌). side = -1(왼쪽 건물) / +1(오른쪽)"""
    x_far = x_road + side * depth
    xa, xb = min(x_road, x_far), max(x_road, x_far)
    ob = rbox(name, (xb - xa, y1 - y0, h), ((xa + xb) / 2, (y0 + y1) / 2, h / 2), 0.0, 1, mm)
    me = ob.data
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me)
    kill = [f for f in bm.faces if f.normal.z < -0.5 or f.normal.x * side > 0.5]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(me); bm.free()
    box_uv(ob, tile)
    out.append(ob)
    # 옥상 난간 턱(콘크리트 갓)
    out.append(rbox(name + '_cap', (xb - xa + 0.1, y1 - y0 + 0.1, 0.12), ((xa + xb) / 2, (y0 + y1) / 2, h + 0.06), 0.0, 1, m['concrete_c']))
    return x_road


def villa(m, out, side, y0, y1, floors, mm, tile, rnd, grill_floors=1, ac=True, gas=True, pilotis=False):
    """다세대 빌라: 층 높이 2.8 m, 길 쪽 면에 층마다 창 셋(아래층은 방범창), 실외기·가스관. pilotis = 1층이 기둥만 있는 주차장"""
    xr = side * (ROAD + 0.3)
    f = -side  # 창이 바라보는 쪽(길 쪽)
    base = 2.6 if pilotis else 0.0
    h = base + floors * 2.8 + 0.9
    if pilotis:
        facade = rbox('villa_up', (10.0, y1 - y0, h - base), (xr + side * 5.0, (y0 + y1) / 2, base + (h - base) / 2), 0.0, 1, mm)
        import bmesh
        bm = bmesh.new(); bm.from_mesh(facade.data)
        bmesh.ops.delete(bm, geom=[fc for fc in bm.faces if fc.normal.x * side > 0.5], context='FACES')
        bm.to_mesh(facade.data); bm.free()
        box_uv(facade, tile)
        out.append(facade)
        out.append(rbox('villa_cap', (10.1, y1 - y0 + 0.1, 0.12), (xr + side * 5.0, (y0 + y1) / 2, h + 0.06), 0.0, 1, m['concrete_c']))
        for yy in (y0 + 0.3, (y0 + y1) / 2, y1 - 0.3):   # 필로티 기둥
            out.append(rbox('pilotis', (0.45, 0.45, base), (xr + side * 0.3, yy, base / 2), 0.02, 1, m['concrete']))
        xa, xb = min(xr, xr + side * 10), max(xr, xr + side * 10)
        out.append(quad('pilotis_ceil', [(xa, y0, base), (xa, y1, base), (xb, y1, base), (xb, y0, base)], m['concrete_c']))  # 아래를 봄
        out.append(rbox('pilotis_back', (0.2, y1 - y0, base), (xr + side * 8.0, (y0 + y1) / 2, base / 2), 0.0, 1, m['concrete']))
    else:
        facade_box(m, out, 'villa', xr, side, y0, y1, h, 10.0, mm, tile)
    w = (y1 - y0)
    for k in range(floors):
        zc = base + k * 2.8 + 1.55
        for j in range(3):
            yc = y0 + w * (j + 0.5) / 3
            P.window(m, out, xr, yc, zc, 1.3 if j != 1 else 0.9, 1.2, f, grill=k < grill_floors and not pilotis)
            if ac and rnd.random() < 0.35:
                P.ac_unit(m, out, xr, yc + 1.0, zc - 0.9, f)
    if gas:  # 가스관: 1층 위를 가로로 + 층마다 올라가는 세로관
        zg = base + 2.5
        P.pipe(m, out, [(xr + f * 0.08, y0 + 0.4, zg), (xr + f * 0.08, y1 - 0.4, zg)])
        P.pipe(m, out, [(xr + f * 0.08, y1 - 0.4, 0.3), (xr + f * 0.08, y1 - 0.4, base + floors * 2.8)])
    return h


def ground(m, out):
    """길(아스팔트) + 양옆 콘크리트 배수로 + 가로지르는 길 + 우리 집 쪽 바닥"""
    g = quad('road', [(-ROAD, -1, 0), (ROAD, -1, 0), (ROAD, LEN + 6, 0), (-ROAD, LEN + 6, 0)], m['asphalt'])
    bpy.context.view_layer.update(); plane_uv(g, (0, 0, 0), (3, 0, 0), (0, 3, 0))
    out.append(g)
    cross = quad('cross', [(-24, LEN, 0.001), (24, LEN, 0.001), (24, LEN + 6, 0.001), (-24, LEN + 6, 0.001)], m['asphalt'])
    bpy.context.view_layer.update(); plane_uv(cross, (0, 0, 0), (3, 0, 0), (0, 3, 0))
    out.append(cross)
    for s in (-1, 1):
        c = rbox('gutter', (0.3, LEN + 1, 0.06), (s * (ROAD + 0.15), LEN / 2 - 0.5, 0.03), 0.01, 1, m['concrete'])
        box_uv(c, 1.5)
        out.append(c)
        for yy in range(3, int(LEN), 7):  # 배수구 덮개
            out.append(rbox('drain', (0.26, 0.5, 0.012), (s * (ROAD + 0.15), yy, 0.062), 0.0, 1, m['grill']))


def our_wall(m, out):
    """우리 집 바깥벽(문이 있는 붉은 벽돌 벽, 문 구멍 = 현관문 크기 / SCALE) — 카메라가 뒤를 볼 때 집 안이 비치지 않게"""
    hw, hh = DOOR_W / 2, DOOR_H
    for n, x0, x1, z0, z1 in (('ourwall_l', -ROAD - 0.3, -hw, 0, 12), ('ourwall_r', hw, ROAD + 0.3, 0, 12), ('ourwall_t', -hw, hw, hh, 12)):
        q = quad(n, [(x1, 0, z0), (x0, 0, z0), (x0, 0, z1), (x1, 0, z1)], m['brick'])
        box_uv(q, 2.0)
        out.append(q)


def gate_wall(m, out, y0, y1, rnd):
    """담장(벽돌 1.9 m, 콘크리트 갓) + 초록 철 대문(폭 1.2 m) + 안쪽 2층 단독주택(베이지 미장) + 대문 앞 고무 대야 화분"""
    xr = -(ROAD + 0.3)
    gy0, gy1 = y0 + 3.2, y0 + 4.4
    for a, b in ((y0, gy0), (gy1, y1)):
        wl = rbox('dam', (0.25, b - a, 1.9), (xr - 0.125, (a + b) / 2, 0.95), 0.0, 1, m['brick'])
        box_uv(wl, 2.0); out.append(wl)
        out.append(rbox('dam_cap', (0.32, b - a, 0.08), (xr - 0.125, (a + b) / 2, 1.94), 0.01, 1, m['concrete_c']))
    out.append(rbox('gate_post', (0.35, 0.3, 2.3), (xr - 0.12, gy0 - 0.15, 1.15), 0.0, 1, m['brick']))
    out.append(rbox('gate_post', (0.35, 0.3, 2.3), (xr - 0.12, gy1 + 0.15, 1.15), 0.0, 1, m['brick']))
    for k, (a, b) in enumerate(((gy0, (gy0 + gy1) / 2 - 0.01), ((gy0 + gy1) / 2 + 0.01, gy1))):
        out.append(rbox('gate_leaf', (0.05, b - a, 1.8), (xr - 0.1, (a + b) / 2, 0.95), 0.005, 1, m['gate']))
        for zz in (0.5, 1.4):
            out.append(rbox('gate_rib', (0.03, b - a - 0.08, 0.04), (xr - 0.06, (a + b) / 2, zz), 0.0, 1, m['gate']))
    house = rbox('jutaek', (6.5, y1 - y0 - 1.0, 6.2), (xr - 2.5 - 3.25, (y0 + y1) / 2, 3.1), 0.0, 1, m['plaster'])
    box_uv(house, 2.0); out.append(house)
    out.append(rbox('jutaek_cap', (6.6, y1 - y0 - 0.9, 0.15), (xr - 2.5 - 3.25, (y0 + y1) / 2, 6.27), 0.0, 1, m['roofgreen']))
    for j in range(2):
        for k in range(3):
            P.window(m, out, xr - 2.5, y0 + 1.5 + k * 2.6, 1.6 + j * 2.8, 1.2, 1.1, 1, grill=(j == 0))
    for k in range(3):
        P.basin_pot(m, out, xr + 0.45, gy1 + 0.6 + k * 0.75, rnd)


def far_row(m, out, rnd):
    """끝(가로지르는 길 건너편) 건물 줄: 높이가 다른 상자 다섯 + 창 줄"""
    x = -22.0
    while x < 22:
        w = rnd.uniform(6, 10); h = rnd.choice([8.6, 11.4, 14.2])
        mm = m['brick'] if rnd.random() < 0.6 else m['plaster']
        b = rbox('far', (w, 8, h), (x + w / 2, LEN + 6 + 0.5 + 4, h / 2), 0.0, 1, mm)
        box_uv(b, 2.0); out.append(b)
        for k in range(int(h // 2.8)):
            for j in range(int(w // 2.4)):
                out.append(rbox('far_win', (1.2, 0.06, 1.1), (x + 1.2 + j * 2.4, LEN + 6.47, 1.5 + k * 2.8), 0.0, 1, m['glass']))
        x += w + 0.2


def build():
    m = M()
    rnd = random.Random(24)
    out, lines = [], []
    ground(m, out)
    our_wall(m, out)
    # 왼쪽: 4층 벽돌 빌라 · 담장+대문+단독주택 · 필로티 빌라(차)
    villa(m, out, -1, 0.3, 10.5, 4, m['brick'], 2.0, rnd, grill_floors=2)
    gate_wall(m, out, 10.8, 19.5, rnd)
    villa(m, out, -1, 19.8, 30.5, 3, m['tile_ext'], 2.0, rnd, pilotis=True, gas=False)
    P.car(m, out, -(ROAD + 0.3) - 3.2, 24.0, 0.0, 'car_white')
    # 오른쪽: 3층 벽돌 · 4층 베이지 미장 · 3층 벽돌(1층 셔터 차고)
    villa(m, out, 1, 0.3, 8.5, 3, m['brick'], 2.0, rnd, grill_floors=1)
    villa(m, out, 1, 8.8, 20.0, 4, m['plaster'], 2.0, rnd, grill_floors=1)
    villa(m, out, 1, 20.3, 30.5, 3, m['brick'], 2.0, rnd, grill_floors=0)
    for k in range(9):
        out.append(rbox('shutter', (0.06, 3.2, 0.24), (ROAD + 0.33, 25.0, 0.2 + k * 0.25), 0.02, 1, m['shutter']))
    P.car(m, out, ROAD - 0.95, 13.5, math.radians(90), 'car_silver')
    # 오른쪽 첫 빌라 1층 출입문(알루미늄 유리문 + 작은 차양) · 스티로폼 화분 상자
    out.append(rbox('entr_door', (0.06, 1.6, 2.2), (ROAD + 0.33, 4.4, 1.1), 0.0, 1, m['door_al']))
    out.append(rbox('entr_glass', (0.02, 1.4, 1.9), (ROAD + 0.29, 4.4, 1.15), 0.0, 1, m['glass']))
    out.append(rbox('entr_canopy', (0.9, 2.0, 0.08), (ROAD + 0.3 - 0.45, 4.4, 2.6), 0.02, 1, m['concrete_c']))
    for k in range(2):
        out.append(rbox('styro', (0.4, 0.6, 0.3), (ROAD - 0.05, 6.0 + k * 0.7, 0.15), 0.01, 1, m['ac_ext']))
        out.append(H.ellipsoid('leafy', (0.17, 0.25, 0.14), (ROAD - 0.05, 6.0 + k * 0.7, 0.26), m['leaf'], seg=10, rings=6))
    P.manhole(m, out, 0.4, 7.5)
    P.manhole(m, out, -0.6, 21.0)
    # 전봇대 넷 + 전선(전기 넷·통신 넷, 처짐) + 집으로 들어가는 인입선 + 감아 둔 선 뭉치
    poles = [(ROAD + 0.15, 5.5, -1, False, False), (-(ROAD + 0.15), 15.5, 1, True, False), (ROAD + 0.15, 25.5, -1, False, False), (-(ROAD + 0.15), 34.0, None, False, True)]
    tops = []
    for (x, y, lamp, tr, mir) in poles:
        tops.append(P.pole(m, out, x, y, lamp=lamp, trans=tr, mirror=mir))
    for (pa, ta), (pb, tb) in zip(tops, tops[1:]):
        for a, b in zip(pa, pb):
            P.wire(m, lines, a, b, 0.45)
        for k, (a, b) in enumerate(zip(ta, tb)):
            P.wire(m, lines, a, b, 0.55 + k * 0.12, r=0.016)
    for (x, y, *_), (pa, ta) in zip(poles, tops):  # 인입선: 전봇대 → 양쪽 건물 벽
        for k, (dy, side) in enumerate(((-2.5, -1), (2.0, 1), (3.5, -1))):
            P.wire(m, lines, ta[k], (side * (ROAD + 0.3), y + dy, 6.2 - k * 0.6), 0.35, r=0.012)
    P.coil(m, lines, poles[1][0], poles[1][1], 6.2)
    P.coil(m, lines, poles[2][0], poles[2][1], 5.8, r=0.3, turns=2)
    far_row(m, out, rnd)
    for o in out:
        tag(o, BAKED)
    bpy.context.view_layer.update()
    for o in out:
        if not o.data.uv_layers:
            box_uv(o, 1.0)
        elif o.data.uv_layers[0].name != 'UVMap':
            o.data.uv_layers[0].name = 'UVMap'
    return dict(baked=out, lines=lines, mats=m)

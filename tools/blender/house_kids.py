# 아이방 + 복도(11-27, docs/아파트-설계.md 3장·4-2): 거실 뒤 벽(식탁 뒤 x 2.95~3.85)에 미닫이 문을 내고 복도(1.0 폭)를 지나 복도 끝(x 0)에 아이방.
# house_bake.py 가 부름(거실과 한 장면에서 같이 굽고, 라이트맵은 따로 house-kids-lm.webp). 블렌더 좌표(위 = +z, 거실 뒤 벽 = +y 쪽).
# 실제 규격(어림): 복도 폭 1.0 · 아이방 2.6 × 3.1 · 이층 침대 2.0 × 1.0 × 1.62(아래 매트 윗면 0.42 · 위 1.36) · 서랍장 0.8 × 0.46 × 0.9
#  · 아이 책상 0.8 × 0.6 × 0.45 · 교구장 1.3 × 0.32 × 0.62 · 창 1.2 × 1.38(창턱 0.72, 안쪽 넓은 창대 0.28).
# 움직이는 장난감(블록 탑 20·도미노 24·실로폰·공·볼링 핀 10)은 three 에서 코드로(lab/house/catChainKids.ts). 놀이 상자표 lab/house/kidsWorld.ts 와 숫자 같게.
import bpy, math
from mathutils import Vector
import house_lib as H
from house_lib import rbox, lathe, pillow, quad, tag, box_uv, plane_uv
import house_room as R

T = 0.12                                   # 방 사이 벽 두께
HALL = dict(x0=0.0, x1=4.9, y0=2.52, y1=3.52)
KIDS = dict(x0=-2.7, x1=-0.12, y0=2.52, y1=5.6)
LDOOR = dict(x0=2.95, x1=3.85, h=2.1)      # 거실 → 복도 문 구멍(벽 y 2.40~2.52) — 미닫이 문짝은 거실 쪽 움직이는 물체(house_kitchen)
KDOOR = dict(y0=2.62, y1=3.42, h=2.1)      # 복도 → 아이방 문 구멍(벽 x -0.12~0)
SDOOR = dict(x0=1.3, x1=2.15)              # 서재 문(복도 북쪽 벽 y 3.52~3.64 — 방은 house_study.py)
KWIN = dict(y0=3.35, y1=4.55, z0=0.72, z1=2.1, x=-2.82)   # 아이방 창(바깥 벽 x -2.7, 깊이 0.2)
LEDGE = dict(x0=-2.72, x1=-2.42, y0=3.25, y1=4.65, z=0.72)  # 안쪽 넓은 창대(고양이 앉는 곳)
BUNK = dict(x0=-2.68, x1=-0.70, y0=4.62, y1=5.58, low=0.42, top=1.36, rail=1.62)
DRESSER = dict(x0=-0.58, x1=-0.12, y0=4.70, y1=5.50, h=0.9)
DESK = dict(x0=-2.36, x1=-1.76, y0=3.55, y1=4.35, h=0.45)
SHELF = dict(x0=-2.62, x1=-1.32, y0=2.52, y1=2.84, h=0.62)
RUG = dict(x0=-1.85, x1=-0.45, y0=3.25, y1=4.45, h=0.012)
HALL_LAMP = (2.45, 3.02)                    # 복도 천장등(켜짐)
WT = R.HT + 0.12


def face(name, pts, m, n):
    """점 4개 면 — 앞면이 n 쪽을 보게 순서를 맞춤"""
    a, b, c = Vector(pts[0]), Vector(pts[1]), Vector(pts[2])
    if (b - a).cross(c - a).dot(Vector(n)) < 0:
        pts = pts[::-1]
    return quad(name, pts, m)


def wall(name, axis, at, u0, u1, n, holes, m, tile=1.0):
    """벽 한 면(구멍 뚫음): axis 'x' = x 를 따라 가는 벽(y = at) · 'y' = y 를 따라(x = at). holes = [(u0, u1, z0, z1)]. 앞면 방향 n"""
    cuts = sorted({u0, u1, *[h[0] for h in holes], *[h[1] for h in holes]})
    out = []
    P = (lambda u, z: (u, at, z)) if axis == 'x' else (lambda u, z: (at, u, z))
    for a, b in zip(cuts, cuts[1:]):
        if b <= u0 or a >= u1:
            continue
        mid = (a + b) / 2
        zs = [(h[2], h[3]) for h in holes if h[0] < mid < h[1]]
        spans, z = [], 0.0
        for z0, z1 in sorted(zs):
            if z0 > z:
                spans.append((z, z0))
            z = max(z, z1)
        if z < WT:
            spans.append((z, WT))
        for z0, z1 in spans:
            ob = face(name, [P(a, z0), P(b, z0), P(b, z1), P(a, z1)], m, n)
            box_uv(ob, tile)
            out.append(ob)
    return out


def jamb(name, x0, y0, x1, y1, h, m):
    """문·창 구멍 속면(벽 두께): 구멍 = 바닥 사각형(x0..x1 · y0..y1, 한쪽은 두께) · 높이 h → 양옆 + 위"""
    out = []
    if x1 - x0 < y1 - y0:   # 벽이 y 를 따라 감(구멍 폭 = y)
        out.append(face(name, [(x0, y0, 0), (x1, y0, 0), (x1, y0, h), (x0, y0, h)], m, (0, 1, 0)))
        out.append(face(name, [(x0, y1, 0), (x1, y1, 0), (x1, y1, h), (x0, y1, h)], m, (0, -1, 0)))
    else:
        out.append(face(name, [(x0, y0, 0), (x0, y1, 0), (x0, y1, h), (x0, y0, h)], m, (1, 0, 0)))
        out.append(face(name, [(x1, y0, 0), (x1, y1, 0), (x1, y1, h), (x1, y0, h)], m, (-1, 0, 0)))
    out.append(face(name, [(x0, y0, h), (x1, y0, h), (x1, y1, h), (x0, y1, h)], m, (0, 0, -1)))
    return out


def casing(name, axis, at, u0, u1, h, side, m):
    """문선(흰 문틀 테): 벽 면(at)에서 side 쪽으로 2 cm. axis 'x' = 벽이 x 를 따라 감"""
    s = 0.02 * side
    if axis == 'x':
        return [rbox(name, (0.06, 0.02, h + 0.06), (u0 - 0.03, at + s / 2, (h + 0.06) / 2), 0.004, 1, m),
                rbox(name, (0.06, 0.02, h + 0.06), (u1 + 0.03, at + s / 2, (h + 0.06) / 2), 0.004, 1, m),
                rbox(name, (u1 - u0 + 0.12, 0.02, 0.06), ((u0 + u1) / 2, at + s / 2, h + 0.03), 0.004, 1, m)]
    return [rbox(name, (0.02, 0.06, h + 0.06), (at + s / 2, u0 - 0.03, (h + 0.06) / 2), 0.004, 1, m),
            rbox(name, (0.02, 0.06, h + 0.06), (at + s / 2, u1 + 0.03, (h + 0.06) / 2), 0.004, 1, m),
            rbox(name, (0.02, u1 - u0 + 0.12, 0.06), (at + s / 2, (u0 + u1) / 2, h + 0.03), 0.004, 1, m)]


def base(name, axis, at, u0, u1, side, m):
    """걸레받이(높이 8 cm, 두께 1.5 cm)"""
    if u1 - u0 < 0.02:
        return []
    if axis == 'x':
        return [rbox(name, (u1 - u0, 0.015, 0.08), ((u0 + u1) / 2, at + 0.0075 * side, 0.04), 0.004, 1, m)]
    return [rbox(name, (0.015, u1 - u0, 0.08), (at + 0.0075 * side, (u0 + u1) / 2, 0.04), 0.004, 1, m)]


def shells(m):
    """복도·아이방 바닥·천장·벽(구멍 뚫음)·문 구멍 속면·걸레받이·문선. 반환 (복도, 아이방)"""
    h, k, ld, kd = HALL, KIDS, LDOOR, KDOOR
    hall, kids = [], []
    # 바닥(거실과 같은 마루, 세상 좌표 UV 라 판이 이어짐) · 천장
    for lst, nm, x0, x1, y0, y1 in ((hall, 'hall_floor', h['x0'] - 0.001, h['x1'], R.Y1, h['y1']), (kids, 'kids_floor', k['x0'], k['x1'] + T, k['y0'], k['y1'])):
        lst.append(box_uv(face(nm, [(x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0)], m['floor'], (0, 0, 1)), 1.6, rot90=True))
    hall.append(face('hall_ceil', [(h['x0'], h['y0'], R.HT), (h['x1'], h['y0'], R.HT), (h['x1'], h['y1'], R.HT), (h['x0'], h['y1'], R.HT)], m['ceil'], (0, 0, -1)))
    kids.append(face('kids_ceil', [(k['x0'], k['y0'], R.HT), (k['x1'], k['y0'], R.HT), (k['x1'], k['y1'], R.HT), (k['x0'], k['y1'], R.HT)], m['ceil'], (0, 0, -1)))
    # 복도 벽: 남(거실 쪽, 문 구멍) · 북(서재 문은 닫힌 문짝이 덮음) · 동 끝 · 서 끝(아이방 문 구멍)
    W = m['wall']
    hall += wall('hall_s', 'x', h['y0'], h['x0'], h['x1'], (0, 1, 0), [(ld['x0'], ld['x1'], 0, ld['h'])], W)
    hall += wall('hall_n', 'x', h['y1'], h['x0'], h['x1'], (0, -1, 0), [(SDOOR['x0'], SDOOR['x1'], 0, 2.1)], W)  # 11-28 서재 문 구멍(문짝은 house_study 의 움직이는 물체)
    hall += wall('hall_e', 'y', h['x1'], h['y0'], h['y1'], (-1, 0, 0), [], W)
    hall += wall('hall_w', 'y', h['x0'], h['y0'], h['y1'], (1, 0, 0), [(kd['y0'], kd['y1'], 0, kd['h'])], W)
    hall += jamb('ldoor_jamb', ld['x0'], R.Y1, ld['x1'], h['y0'], ld['h'], m['white'])
    hall += jamb('kdoor_jamb', k['x1'], kd['y0'], h['x0'], kd['y1'], kd['h'], m['white'])
    hall += jamb('sdoor_jamb', SDOOR['x0'], h['y1'], SDOOR['x1'], h['y1'] + T, 2.1, m['white'])
    # 아이방 벽: 서(바깥, 창 구멍) · 남 · 북 · 동(문 구멍) — 연한 세이지 벽지
    KW = m['kwall']
    kids += wall('kids_w', 'y', k['x0'], k['y0'], k['y1'], (1, 0, 0), [(KWIN['y0'], KWIN['y1'], KWIN['z0'], KWIN['z1'])], KW)
    kids += wall('kids_s', 'x', k['y0'], k['x0'], k['x1'], (0, 1, 0), [], KW)
    kids += wall('kids_n', 'x', k['y1'], k['x0'], k['x1'], (0, -1, 0), [], KW)
    kids += wall('kids_e', 'y', k['x1'], k['y0'], k['y1'], (-1, 0, 0), [(kd['y0'], kd['y1'], 0, kd['h'])], KW)
    # 창 구멍 속면(위·양옆·아래 창턱 면, 흰색) — 창 밖 x -2.9
    xo, w = k['x0'] - R.WALL, KWIN
    kids.append(face('kwin_top', [(xo, w['y0'], w['z1']), (k['x0'], w['y0'], w['z1']), (k['x0'], w['y1'], w['z1']), (xo, w['y1'], w['z1'])], m['white'], (0, 0, -1)))
    kids.append(face('kwin_bot', [(xo, w['y0'], w['z0']), (k['x0'], w['y0'], w['z0']), (k['x0'], w['y1'], w['z0']), (xo, w['y1'], w['z0'])], m['white'], (0, 0, 1)))
    kids.append(face('kwin_a', [(xo, w['y0'], w['z0']), (k['x0'], w['y0'], w['z0']), (k['x0'], w['y0'], w['z1']), (xo, w['y0'], w['z1'])], m['white'], (0, 1, 0)))
    kids.append(face('kwin_b', [(xo, w['y1'], w['z0']), (k['x0'], w['y1'], w['z0']), (k['x0'], w['y1'], w['z1']), (xo, w['y1'], w['z1'])], m['white'], (0, -1, 0)))
    # 걸레받이 · 문선(양쪽)
    wh = m['white']
    hall += base('hall_base', 'x', h['y0'], h['x0'], ld['x0'] - 0.06, 1, wh) + base('hall_base', 'x', h['y0'], ld['x1'] + 0.06, h['x1'], 1, wh)
    hall += base('hall_base', 'x', h['y1'], h['x0'], SDOOR['x0'] - 0.06, -1, wh) + base('hall_base', 'x', h['y1'], SDOOR['x1'] + 0.06, h['x1'], -1, wh)
    hall += base('hall_base', 'y', h['x1'], h['y0'], h['y1'], -1, wh)
    hall += base('hall_base', 'y', h['x0'], h['y0'], kd['y0'] - 0.06, 1, wh) + base('hall_base', 'y', h['x0'], kd['y1'] + 0.06, h['y1'], 1, wh)
    kids += base('kids_base', 'x', k['y0'], k['x0'], k['x1'], 1, wh) + base('kids_base', 'x', k['y1'], k['x0'], k['x1'], -1, wh)
    kids += base('kids_base', 'y', k['x0'], k['y0'], k['y1'], 1, wh)
    kids += base('kids_base', 'y', k['x1'], k['y0'], kd['y0'] - 0.06, -1, wh) + base('kids_base', 'y', k['x1'], kd['y1'] + 0.06, k['y1'], -1, wh)
    hall += casing('ldoor_case', 'x', h['y0'], ld['x0'], ld['x1'], ld['h'], 1, wh)
    hall += casing('kdoor_case', 'y', h['x0'], kd['y0'], kd['y1'], kd['h'], 1, wh)
    kids += casing('kdoor_case', 'y', k['x1'], kd['y0'], kd['y1'], kd['h'], -1, wh)
    return hall, kids


def door_leaf(name, size, at, m, lever_side, rot=None):
    """방문 문짝: 흰 판(가장자리 둥글게) + 레버 손잡이 둘(양면). size = (폭, 두께, 높이), 문짝 좌표 x = 폭"""
    w, t, hh = size
    out = [rbox(name, (w, t, hh), (0, 0, hh / 2), 0.004, 2, m['cab'])]
    lx = lever_side * (w / 2 - 0.08)
    for s in (-1, 1):
        out.append(rbox(name + '_rose', (0.055, 0.012, 0.055), (lx, s * (t / 2 + 0.006), 1.0), 0.02, 2, m['steel']))
        out.append(rbox(name + '_lever', (0.13, 0.022, 0.018), (lx - lever_side * 0.05, s * (t / 2 + 0.02), 1.0), 0.008, 1, m['steel']))
    ob = H.join(out, name)
    if rot:
        ob.rotation_euler = (0, 0, rot)
    ob.location = at
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return ob


def hall_things(m):
    """복도: 서재 문선 · 켜진 천장등"""
    h, s = HALL, SDOOR
    out = casing('sdoor_case', 'x', h['y1'], s['x0'], s['x1'], 2.1, -1, m['white'])  # 문짝은 house_study.door(움직이는 물체)
    out += art(m, 3.4, h['y1'] - 0.012, 1.3, 0.62, 0.8, -1)  # 거실 문 맞은편 큰 그림(거실에서 문으로 보임)
    x, y = HALL_LAMP
    out.append(lathe('hall_lamp_rim', [(0.0, R.HT - 0.045), (0.15, R.HT - 0.045), (0.155, R.HT - 0.03), (0.155, R.HT), (0.0, R.HT)], (x, y, 0), 28, m['white']))
    out.append(lathe('hall_lamp', [(0.0, R.HT - 0.05), (0.14, R.HT - 0.05), (0.14, R.HT - 0.044), (0.0, R.HT - 0.044)], (x, y, 0), 28, m['lamp']))
    return out


def window(m):
    """아이방 창: 흰 바깥틀 + 2짝 미닫이(문살 하나) + 안쪽 넓은 창대(자작 상판 + 흰 앞판)"""
    w, L = KWIN, LEDGE
    fx, span, fw = w['x'], w['y1'] - w['y0'], 0.06
    cy = (w['y0'] + w['y1']) / 2
    out = [rbox('kwin_bottom', (0.14, span, 0.06), (fx, cy, w['z0'] + 0.03), 0.008, 2, m['white']),
           rbox('kwin_topf', (0.14, span, 0.06), (fx, cy, w['z1'] - 0.03), 0.008, 2, m['white']),
           rbox('kwin_side', (0.14, fw, w['z1'] - w['z0']), (fx, w['y0'] + fw / 2, (w['z0'] + w['z1']) / 2), 0.008, 2, m['white']),
           rbox('kwin_side', (0.14, fw, w['z1'] - w['z0']), (fx, w['y1'] - fw / 2, (w['z0'] + w['z1']) / 2), 0.008, 2, m['white']),
           rbox('kwin_mull', (0.05, 0.085, w['z1'] - w['z0'] - 0.1), (fx + 0.02, cy, (w['z0'] + w['z1']) / 2), 0.008, 2, m['white'])]
    out.append(rbox('ledge_top', (L['x1'] - L['x0'], L['y1'] - L['y0'], 0.03), ((L['x0'] + L['x1']) / 2, (L['y0'] + L['y1']) / 2, L['z'] - 0.015), 0.006, 2, m['birch']))
    out.append(rbox('ledge_apron', (0.02, L['y1'] - L['y0'] - 0.04, 0.1), (L['x1'] - 0.03, (L['y0'] + L['y1']) / 2, L['z'] - 0.08), 0.004, 1, m['white']))
    for y in (L['y0'] + 0.12, L['y1'] - 0.12):  # 받침 까치발
        out.append(rbox('ledge_bracket', (0.2, 0.025, 0.12), (L['x0'] + 0.11, y, L['z'] - 0.09), 0.006, 2, m['white']))
    return out


def bunk(m):
    """이층 침대(주인공 가구): 자작 기둥 넷 · 머리·발판 · 옆 난간 · 사다리 · 매트 둘 · 이불·베개 · 인형 둘"""
    b = BUNK
    out = []
    P = 0.065
    x0, x1, y0, y1 = b['x0'], b['x1'], b['y0'], b['y1']
    cx, cy, L, D = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0
    for px in (x0 + P / 2, x1 - P / 2):
        for py in (y0 + P / 2, y1 - P / 2):
            out.append(rbox('bunk_post', (P, P, b['rail']), (px, py, b['rail'] / 2), 0.012, 2, m['birch']))
            out.append(lathe('bunk_cap', [(0.0, b['rail']), (0.03, b['rail']), (0.034, b['rail'] + 0.012), (0.026, b['rail'] + 0.03), (0.0, b['rail'] + 0.034)], (px, py, 0), 14, m['birch']))
    for z0, z1 in ((0.10, 0.52), (1.04, b['rail'] - 0.04)):  # 머리·발판(두 층), 둥근 윗변
        for px in (x0 + P / 2, x1 - P / 2):
            out.append(rbox('bunk_end', (0.03, D - P, z1 - z0), (px, cy, (z0 + z1) / 2), 0.012, 2, m['birch']))
    for z, hh in ((0.22, 0.14), (1.10, 0.12)):  # 옆 틀(앞·뒤)
        for py in (y0 + 0.02, y1 - 0.02):
            out.append(rbox('bunk_rail', (L - 2 * P, 0.035, hh), (cx, py, z + hh / 2), 0.01, 2, m['birch']))
    # 위층 난간: 뒤(벽 쪽) 전체 · 앞은 사다리 자리(동쪽 끝 0.42 m) 비움
    ry = b['rail'] - 0.06
    out.append(rbox('bunk_guard', (L - 2 * P, 0.035, 0.1), (cx, y1 - 0.02, ry), 0.012, 2, m['birch']))
    gx1 = x1 - P - 0.42
    out.append(rbox('bunk_guard', (gx1 - (x0 + P), 0.035, 0.1), (((x0 + P) + gx1) / 2, y0 + 0.02, ry), 0.012, 2, m['birch']))
    out.append(rbox('bunk_guardpost', (0.05, 0.05, ry + 0.05 - 1.10), (gx1 - 0.025, y0 + 0.025, (1.10 + ry + 0.05) / 2), 0.01, 2, m['birch']))
    # 사다리(앞면 동쪽 끝): 세로대 둘 + 디딤 넷
    lx0, lx1 = x1 - P - 0.4, x1 - P - 0.02
    for lx in (lx0, lx1):
        out.append(rbox('ladder_side', (0.04, 0.04, b['rail']), (lx, y0 - 0.03, b['rail'] / 2), 0.01, 2, m['birch']))
    for z in (0.34, 0.66, 0.98, 1.30):
        out.append(rbox('ladder_step', (lx1 - lx0, 0.05, 0.03), ((lx0 + lx1) / 2, y0 - 0.03, z), 0.01, 2, m['birch']))
    # 매트(흰 누빔) + 이불(하늘빛 리넨)·베개(크림)
    for z, nm in ((b['low'], 'low'), (b['top'], 'top')):
        out.append(pillow(f'mattress_{nm}', (L - 2 * P - 0.01, D - 0.06, 0.15), (cx, cy, z - 0.075), 0.08, 0.85, m['mattress'], level=2))
        out.append(pillow(f'pillow_{nm}', (0.5, 0.34, 0.12), (x0 + P + 0.32, cy, z + 0.05), 0.35, 0.7, m['cream'], rot=(0, 0, math.radians(90)), level=2))
    out.append(pillow('duvet_low', (L * 0.55, D - 0.04, 0.09), (x1 - P - L * 0.3, cy, b['low'] + 0.035), 0.4, 0.55, m['kbed'], level=2))
    out.append(pillow('duvet_top', (L * 0.66, D - 0.02, 0.08), (x1 - P - L * 0.36, cy + 0.01, b['top'] + 0.03), 0.4, 0.55, m['kbed'], rot=(0, 0, math.radians(2)), level=2))
    # 인형 둘(위층, 머리맡): 버터색 곰 · 크림 토끼 — 동그란 모양만
    out += plush('bear', (x0 + 0.5, cy - 0.12, b['top'] + 0.01), m['butter'], ears='round')
    out += plush('bunny', (x0 + 0.72, cy + 0.14, b['top'] + 0.01), m['cream'], ears='long')
    return out


def plush(name, at, mm, ears):
    """작은 봉제 인형(앉은 모양): 몸·머리·귀·주둥이 — 둥근 덩어리만(털·얼굴 그림 없음)"""
    x, y, z = at
    out = [H.ellipsoid(name + '_body', (0.07, 0.06, 0.07), (x, y, z), mm, 16, 8),
           H.ellipsoid(name + '_head', (0.06, 0.055, 0.055), (x, y, z + 0.11), mm, 16, 8),
           H.ellipsoid(name + '_snout', (0.025, 0.018, 0.02), (x - 0.05, y, z + 0.135), mm, 10, 5)]
    for s in (-1, 1):
        if ears == 'round':
            out.append(H.ellipsoid(name + '_ear', (0.02, 0.012, 0.02), (x, y + s * 0.04, z + 0.2), mm, 10, 5))
        else:
            out.append(H.ellipsoid(name + '_ear', (0.016, 0.01, 0.055), (x + 0.01, y + s * 0.025, z + 0.19), mm, 10, 5))
        out.append(H.ellipsoid(name + '_paw', (0.025, 0.022, 0.022), (x - 0.04, y + s * 0.05, z), mm, 10, 5))
    return out


def dresser(m):
    """서랍장(동쪽 벽): 흰 몸통 · 자작 상판 · 서랍 넷(민트·버터 번갈아, 둥근 나무 손잡이) · 위에 버섯 등·그림책"""
    d = DRESSER
    out = []
    cx, cy, W, D, Hh = (d['x0'] + d['x1']) / 2, (d['y0'] + d['y1']) / 2, d['y1'] - d['y0'], d['x1'] - d['x0'], d['h']
    out.append(rbox('dr_body', (D - 0.02, W, Hh - 0.08), (cx + 0.01, cy, 0.04 + (Hh - 0.08) / 2), 0.008, 2, m['white']))
    out.append(rbox('dr_top', (D, W + 0.02, 0.03), (cx, cy, Hh - 0.015), 0.008, 3, m['birch']))
    out.append(rbox('dr_plinth', (D - 0.06, W - 0.04, 0.05), (cx + 0.03, cy, 0.025), 0.004, 1, m['white']))
    fx = d['x0'] - 0.006
    dh = (Hh - 0.08 - 0.05) / 4
    for i in range(4):
        z = 0.06 + dh / 2 + i * dh
        out.append(rbox('dr_front', (0.02, W - 0.04, dh - 0.012), (fx, cy, z), 0.006, 1, m['mint'] if i % 2 == 0 else m['butter']))
        out.append(H.ellipsoid('dr_knob', (0.014, 0.022, 0.022), (fx - 0.018, cy, z - 0.022), m['birch'], 10, 5))
    top = Hh
    out.append(lathe('dr_lamp', [(0.0, 0), (0.05, 0), (0.05, 0.012), (0.018, 0.02), (0.016, 0.13), (0.09, 0.13), (0.085, 0.17), (0.05, 0.205), (0.0, 0.215)], (cx, d['y1'] - 0.16, top), 20, m['cream']))
    for i, (bw, mm) in enumerate(((0.018, 'coral'), (0.022, 'sky'), (0.016, 'mint'))):
        out.append(rbox('dr_book', (0.17, bw, 0.22), (cx + 0.02, d['y0'] + 0.1 + i * 0.024, top + 0.11), 0.003, 1, m[mm], rot=(math.radians(-4 * i), 0, 0)))
    return out


def desk(m):
    """아이 책상(낮은 사각 상 + 둥근 다리 넷) + 둥근 의자 하나"""
    d = DESK
    out = []
    cx, cy = (d['x0'] + d['x1']) / 2, (d['y0'] + d['y1']) / 2
    out.append(rbox('desk_top', (d['x1'] - d['x0'], d['y1'] - d['y0'], 0.028), (cx, cy, d['h'] - 0.014), 0.012, 3, m['birch']))
    out.append(rbox('desk_apron', (d['x1'] - d['x0'] - 0.1, d['y1'] - d['y0'] - 0.1, 0.05), (cx, cy, d['h'] - 0.053), 0.006, 2, m['white']))
    for px in (d['x0'] + 0.05, d['x1'] - 0.05):
        for py in (d['y0'] + 0.05, d['y1'] - 0.05):
            out.append(lathe('desk_leg', [(0.0, 0), (0.016, 0), (0.021, d['h'] - 0.03), (0.0, d['h'] - 0.03)], (px, py, 0), 10, m['birch']))
    sx, sy, sh = -2.06, 3.3, 0.28
    out.append(lathe('stool_seat', [(0.0, sh - 0.03), (0.14, sh - 0.03), (0.15, sh - 0.015), (0.14, sh), (0.0, sh)], (sx, sy, 0), 32, m['coral']))
    for a in range(3):
        t = a * math.tau / 3
        out.append(lathe('stool_leg', [(0.0, 0), (0.013, 0), (0.016, sh - 0.03), (0.0, sh - 0.03)], (sx + 0.09 * math.cos(t), sy + 0.09 * math.sin(t), 0), 12, m['birch']))
    return out


def toy_shelf(m):
    """교구장(남쪽 벽, 3 × 2 칸): 흰 틀 · 칸마다 천 바구니(민트·버터·산호)·그림책 · 위는 비움(볼링 공 자리, three)"""
    s = SHELF
    out = []
    W, D, Hh = s['x1'] - s['x0'], s['y1'] - s['y0'], s['h']
    cx, cy, t = (s['x0'] + s['x1']) / 2, (s['y0'] + s['y1']) / 2, 0.018
    out.append(rbox('ts_top', (W, D, t), (cx, cy, Hh - t / 2), 0.006, 2, m['birch']))
    out.append(rbox('ts_bottom', (W, D, t), (cx, cy, 0.03 + t / 2), 0.004, 1, m['white']))
    out.append(rbox('ts_mid', (W - 2 * t, D - 0.01, t), (cx, cy, (Hh + 0.03) / 2), 0.004, 1, m['white']))
    out.append(rbox('ts_back', (W, 0.008, Hh), (cx, s['y0'] + 0.004, Hh / 2), 0.002, 1, m['white']))
    for i in range(4):
        x = s['x0'] + t / 2 + i * (W - t) / 3
        out.append(rbox('ts_side', (t, D, Hh - t), (x, cy, (Hh - t) / 2), 0.004, 1, m['white']))
    cw = (W - 4 * t) / 3
    ch = (Hh - 0.03 - 3 * t) / 2
    bins = [('mint', 0), ('butter', 2), ('coral', 4)]
    for k, (mm, slot) in enumerate(bins):
        i, j = slot % 3, slot // 3
        bx = s['x0'] + t + cw / 2 + i * (cw + t)
        bz = 0.03 + t + j * (ch + t)
        out.append(rbox('ts_bin', (cw - 0.03, D - 0.05, ch - 0.04), (bx, cy + 0.01, bz + (ch - 0.04) / 2), 0.02, 2, m[mm]))
        out.append(rbox('ts_binlip', (cw - 0.06, 0.012, 0.025), (bx, s['y1'] - 0.035, bz + ch - 0.07), 0.006, 1, m['cream']))
    for slot in (1, 3, 5):  # 그림책 칸
        i, j = slot % 3, slot // 3
        bx0 = s['x0'] + t + i * (cw + t) + 0.03
        bz = 0.03 + t + j * (ch + t)
        for n, (bw, bh, mm, lean) in enumerate(((0.025, 0.21, 'sky', 0), (0.02, 0.2, 'butter', 0), (0.03, 0.23, 'coral', 0), (0.018, 0.19, 'mint', 12))):
            out.append(rbox('ts_book', (bw, 0.17, bh), (bx0 + n * 0.034 + (0.03 if lean else 0), cy + 0.02, bz + bh / 2), 0.003, 1, m[mm], rot=(0, math.radians(-lean), 0)))
    return out


def rug(m):
    r = RUG
    ob = rbox('kids_rug', (r['x1'] - r['x0'], r['y1'] - r['y0'], r['h']), ((r['x0'] + r['x1']) / 2, (r['y0'] + r['y1']) / 2, r['h'] / 2), 0.06, 2, m['krug'])
    bpy.context.view_layer.update()
    plane_uv(ob, (r['x0'], r['y0'], 0), (r['x1'] - r['x0'], 0, 0), (0, r['y1'] - r['y0'], 0))
    return [ob]


def art(m, fx, y, fz, fw, fh, side):
    """벽 그림(글자 없음): 자작 액자 + 크림 바탕 + 산호 해 · 민트·세이지 언덕. 벽 면 y 에서 side(+1 = +y 쪽 방) 쪽으로 붙음"""
    out = [rbox('art_frame', (fw, 0.02, fh), (fx, y, fz), 0.004, 2, m['birch']),
           rbox('art_paper', (fw - 0.05, 0.004, fh - 0.05), (fx, y + 0.011 * side, fz), 0.0, 1, m['cream'])]
    sun = lathe('art_sun', [(0.0, 0), (fw * 0.11, 0), (fw * 0.11, 0.004), (0.0, 0.004)], (0, 0, 0), 28, m['coral'])
    sun.rotation_euler = (math.radians(-90 * side), 0, 0); sun.location = (fx + fw * 0.2, y + 0.013 * side, fz + fh * 0.16)
    out.append(sun)
    for hx, hw, hh, mm, dy in ((fx - fw * 0.16, fw * 0.6, fh * 0.34, 'mint', 0.0), (fx + fw * 0.14, fw * 0.52, fh * 0.24, 'sage', 0.003)):  # 앞 언덕은 3 mm 앞(겹친 곳 깜빡임 없게)
        hill = lathe('art_hill', [(0.0, 0), (hw / 2, 0), (hw / 2, 0.004), (0.0, 0.004)], (0, 0, 0), 20, m[mm])
        hill.rotation_euler = (math.radians(-90 * side), 0, 0); hill.location = (hx, y + (0.014 + dy) * side, fz - fh / 2 + 0.025)
        for v in hill.data.vertices:  # 위 반원만 남김(언덕): 반대쪽 점을 가운데 줄로 눌러 납작하게
            if v.co.y * side > 0:
                v.co.y = 0.0
            v.co.y *= hh / (hw / 2)
        out.append(hill)
    return out


def kids_things(m):
    """아이방: 열린 방문(남쪽 벽에 붙음) · 천장등(꺼짐) · 벽 그림(해·언덕, 글자 없음) · 콘센트"""
    out = []
    k, kd = KIDS, KDOOR
    w = kd['y1'] - kd['y0'] - 0.01
    # 문짝: 경첩 = 남쪽 문설주 방 쪽(x -0.12, y 2.62) → 90° 열려 남쪽 벽을 따라 놓임(방 안 -x 로)
    out.append(door_leaf('kdoor', (w, 0.04, 2.09), (k['x1'] - w / 2 - 0.01, kd['y0'] - 0.035, 0), m, -1))
    out.append(lathe('kids_lamp', [(0.0, R.HT - 0.07), (0.17, R.HT - 0.07), (0.2, R.HT - 0.03), (0.2, R.HT), (0.0, R.HT)], (-1.35, 4.0, 0), 28, m['cream']))
    out += art(m, -1.95, k['y0'] + 0.012, 1.35, 0.5, 0.38, 1)
    out.append(rbox('outlet', (0.075, 0.01, 0.12), (k['x0'] + 0.006, 3.0, 0.28), 0.006, 2, m['white'], rot=(0, 0, math.radians(90))))
    return out


def build(m):
    """반환 dict(hall=[…], kids=[…]) — 굽는 물체 목록(둘 다 house_bake 가 한 덩어리로 굽고 x 로 나눔)"""
    m.update(dict(
        kwall=H.mat('kwall', tex='kwall.jpg', rough=0.9), krug=H.mat('krug', tex='krug.jpg', rough=1.0, sheen=0.4),
        kbed=H.mat('kbed', tex='kbed.jpg', rough=0.95, sheen=0.3), birch=H.mat('birch', tex='birch.jpg', rough=0.5),
        mattress=H.mat('mattress', '#f3f0ea', rough=0.9), cream=H.mat('cream', '#f1e8d8', rough=0.85),
        mint=H.mat('mint', '#a9cbb9', rough=0.6), butter=H.mat('butter', '#efd48f', rough=0.6), coral=H.mat('coral', '#e5917a', rough=0.6),
        sky=H.mat('sky', '#9fc2d9', rough=0.6), sage=H.mat('sage', '#8fae94', rough=0.7),
    ))
    hall, kids = shells(m)
    hall += hall_things(m)
    kids += window(m) + bunk(m) + dresser(m) + desk(m) + toy_shelf(m) + rug(m) + kids_things(m)
    bpy.context.view_layer.update()
    for o in hall + kids:
        if not o.data.uv_layers:
            box_uv(o, 1.0)
        elif o.data.uv_layers[0].name != 'UVMap':
            o.data.uv_layers[0].name = 'UVMap'
        mn = o.data.materials[0].name if o.data.materials else ''
        if mn in ('birch', 'kbed') and not o.name.startswith('kids_rug'):
            box_uv(o, {'birch': 0.9, 'kbed': 0.5}[mn])
    return dict(hall=hall, kids=kids)

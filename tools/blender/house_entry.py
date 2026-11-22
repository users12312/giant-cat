# 현관(11-24, 끝 장면용): 식탁 쪽 뒤 벽(x 2.75~4.15)을 터서 한 단(12 cm) 낮은 타일 현관을 붙임. house_room.build 가 부름. 블렌더 좌표(위 = +z, 뒤 = +y).
# 한국 아파트 현관처럼: 포셀린 타일 바닥(거실 아트월과 같은 타일) · 대리석 디딤 띠 · 천장까지 신발장(밑 25 cm 띄움) · 신발 세 켤레 · 센서등
#  · 바깥으로 열리는 철제 현관문(디지털 도어록·도어클로저·외시경, 상표 없음) · 방묘문(고양이 안전문, 흰 쇠살 — 끝 장면까지 고양이가 현관에 못 내려감).
# 움직이는 것 둘(따로 내보냄, 원점 = 경첩 축): 'front_door'(바깥 +y 로 열림) · 'pet_gate'(현관 쪽 +y 로 열림). 놀이 쪽: catHouseWorld.ts HOUSE_SPOTS.door, lab/house/houseOutro.ts
import bpy, math
import house_lib as H
from house_lib import rbox, lathe, quad, tag, plane_uv, box_uv, DYN
import house_room as R

ENTRY = dict(x0=2.75, x1=4.15, y0=2.4, y1=4.0, z=-0.12)   # 현관 바닥(타일) 사각형·높이
DOOR = dict(x0=3.15, x1=4.10, y=4.0, h=2.1, t=0.05)        # 현관문 구멍(벽 두께 0.2 → 바깥 y 4.2) · 문짝 두께
CAB = dict(x0=2.75, x1=3.10, y0=2.45, y1=3.95, z0=0.13)    # 신발장(천장까지)
GATE = dict(x0=2.80, x1=4.10, y=2.38, h=1.55)              # 방묘문 문짝(경첩 = x1 쪽)


def shell(m):
    """현관 바닥·디딤 턱·옆벽 둘·끝 벽(문 구멍)·문 구멍 속면·천장"""
    e, d, WT = ENTRY, DOOR, R.HT + 0.12
    z0, y4 = e['z'], d['y'] + R.WALL
    out = []
    fl = quad('entry_floor', [(e['x0'], e['y0'], z0), (e['x1'], e['y0'], z0), (e['x1'], y4, z0), (e['x0'], y4, z0)], m['tile'])
    bpy.context.view_layer.update(); plane_uv(fl, (e['x0'], e['y0'], z0), (0.6, 0, 0), (0, 1.2, 0))
    out.append(fl)
    out.append(quad('entry_riser', [(e['x1'], e['y0'], z0), (e['x0'], e['y0'], z0), (e['x0'], e['y0'], 0), (e['x1'], e['y0'], 0)], m['stone']))
    out.append(rbox('entry_stone', (e['x1'] - e['x0'], 0.16, 0.012), ((e['x0'] + e['x1']) / 2, e['y0'] - 0.08, -0.004), 0.003, 1, m['stone']))
    walls = [('entry_l', [(e['x0'], e['y0'], z0), (e['x0'], d['y'], z0), (e['x0'], d['y'], WT), (e['x0'], e['y0'], WT)]),
             ('entry_r', [(e['x1'], d['y'], z0), (e['x1'], e['y0'], z0), (e['x1'], e['y0'], WT), (e['x1'], d['y'], WT)]),
             ('entry_e1', [(e['x0'], d['y'], z0), (d['x0'], d['y'], z0), (d['x0'], d['y'], WT), (e['x0'], d['y'], WT)]),
             ('entry_e2', [(d['x1'], d['y'], z0), (e['x1'], d['y'], z0), (e['x1'], d['y'], WT), (d['x1'], d['y'], WT)]),
             ('entry_e3', [(d['x0'], d['y'], z0 + d['h']), (d['x1'], d['y'], z0 + d['h']), (d['x1'], d['y'], WT), (d['x0'], d['y'], WT)]),
             # 문 구멍 속면(벽 두께): 왼·오·위
             ('door_rl', [(d['x0'], d['y'], z0), (d['x0'], y4, z0), (d['x0'], y4, z0 + d['h']), (d['x0'], d['y'], z0 + d['h'])]),
             ('door_rr', [(d['x1'], y4, z0), (d['x1'], d['y'], z0), (d['x1'], d['y'], z0 + d['h']), (d['x1'], y4, z0 + d['h'])]),
             ('door_rt', [(d['x0'], y4, z0 + d['h']), (d['x1'], y4, z0 + d['h']), (d['x1'], d['y'], z0 + d['h']), (d['x0'], d['y'], z0 + d['h'])])]
    for n, pts in walls:
        out.append(box_uv(quad(n, pts, m['wall']), 1.0))
    out.append(quad('entry_ceil', [(e['x0'], e['y0'], R.HT), (e['x0'], d['y'], R.HT), (e['x1'], d['y'], R.HT), (e['x1'], e['y0'], R.HT)], m['ceil']))
    # 타일 걸레받이(옆벽 둘, 5 cm)
    for x, s in ((e['x0'] + 0.006, 1), (e['x1'] - 0.006, -1)):
        out.append(rbox('entry_base', (0.012, d['y'] - e['y0'], 0.05), (x, (e['y0'] + d['y']) / 2, z0 + 0.025), 0.002, 1, m['stone']))
    # 센서등(꺼짐)
    out.append(lathe('sensor_rim', [(0.0, R.HT - 0.006), (0.1, R.HT - 0.006), (0.1, R.HT), (0.0, R.HT)], (3.5, 3.25, 0), 28, m['white']))
    out.append(lathe('sensor_dome', [(0.0, R.HT - 0.04), (0.04, R.HT - 0.036), (0.075, R.HT - 0.02), (0.085, R.HT - 0.006), (0.0, R.HT - 0.006)], (3.5, 3.25, 0), 28, m['shade']))
    return out


def shoe_cabinet(m):
    """천장까지 신발장: 몸통 + 문 셋(손잡이 없음, 3 mm 틈) — 밑 25 cm 는 비움(슬리퍼 자리)"""
    c = CAB
    out = [rbox('shoecab', (c['x1'] - c['x0'] - 0.02, c['y1'] - c['y0'], R.HT - c['z0']), ((c['x0'] + c['x1']) / 2 - 0.01, (c['y0'] + c['y1']) / 2, (c['z0'] + R.HT) / 2), 0.003, 1, m['cab'])]
    n, L = 3, c['y1'] - c['y0']
    dw = (L - 0.003 * (n - 1)) / n
    for i in range(n):
        out.append(rbox(f'shoecab_door{i}', (0.018, dw, R.HT - c['z0'] - 0.004), (c['x1'] - 0.009, c['y0'] + dw / 2 + i * (dw + 0.003), (c['z0'] + R.HT) / 2), 0.002, 1, m['cab']))
    return out


def shoe(m, name, x, y, rz, kind):
    """신발 한 짝(길이 27 cm): 밑창 + 몸(납작한 알) — kind: sneaker(흰) · dress(짙은 갈색 구두) · slipper(회색 실내화)"""
    z = ENTRY['z']
    a = math.radians(rz)
    rot = (0, 0, a)
    off = lambda f: (x - math.sin(a) * f, y + math.cos(a) * f)
    if kind == 'slipper':
        out = [rbox(name + '_sole', (0.1, 0.27, 0.025), (x, y, z + 0.0125), 0.012, 2, m['sl_grey'], rot=rot),
               rbox(name + '_band', (0.1, 0.09, 0.035), (*off(0.06), z + 0.035), 0.015, 2, m['sl_grey'], rot=rot)]
    else:
        up, so = (m['sn_white'], m['sn_sole']) if kind == 'sneaker' else (m['dr_brown'], m['dr_sole'])
        out = [rbox(name + '_sole', (0.1, 0.27, 0.022), (x, y, z + 0.011), 0.01, 2, so, rot=rot)]
        h = 0.05 if kind == 'sneaker' else 0.04
        u = H.ellipsoid(name + '_up', (0.046, 0.12, h), (*off(-0.01), z + 0.012), up)
        u.rotation_euler = rot
        out.append(u)
    return out


def shoes(m):
    out = []
    for i, (x, y, rz, k) in enumerate(((3.2, 3.55, 4, 'sneaker'), (3.31, 3.52, -3, 'sneaker'), (3.21, 2.95, 8, 'slipper'), (3.33, 2.97, -6, 'slipper'),
                                       (3.96, 3.72, -10, 'dress'), (4.07, 3.68, -4, 'dress'))):
        out += shoe(m, f'shoe{i}', x, y, rz, k)
    return out


def door(m, mvc):
    """현관문(바깥으로 열림): 철제 문짝 + 안쪽 레버 손잡이·디지털 도어록·외시경·도어클로저. 원점 = 경첩 축(x1, 바깥 면)"""
    d, z0 = DOOR, ENTRY['z']
    w, cx, yc = d['x1'] - d['x0'] - 0.01, (d['x0'] + d['x1']) / 2, d['y'] + d['t'] / 2
    parts = [rbox('fd_leaf', (w, d['t'], d['h'] - 0.012), (cx, yc, z0 + (d['h'] - 0.012) / 2 + 0.006), 0.006, 2, m['door_steel']),
             rbox('fd_panel', (w - 0.16, 0.004, d['h'] - 0.4), (cx, d['y'] - 0.001, z0 + d['h'] / 2 + 0.05), 0.003, 1, m['door_panel']),
             rbox('fd_lock', (0.075, 0.03, 0.24), (d['x0'] + 0.13, d['y'] - 0.015, z0 + 1.3), 0.012, 2, m['black']),
             lathe('fd_rose', [(0.0, 0), (0.03, 0), (0.03, 0.012), (0.0, 0.012)], (0, 0, 0), 20, m['steel']),
             rbox('fd_lever', (0.12, 0.02, 0.018), (d['x0'] + 0.18, d['y'] - 0.045, z0 + 1.0), 0.008, 2, m['steel']),
             lathe('fd_peep', [(0.0, 0), (0.012, 0), (0.012, 0.01), (0.0, 0.01)], (0, 0, 0), 14, m['steel']),
             rbox('fd_closer', (0.26, 0.05, 0.06), (d['x1'] - 0.2, d['y'] - 0.025, z0 + d['h'] - 0.08), 0.01, 2, m['door_steel'])]
    for o, (x, z) in ((parts[3], (d['x0'] + 0.13, 1.0)), (parts[5], (cx, 1.48))):
        o.rotation_euler = (math.radians(90), 0, 0); o.location = (x, d['y'], z0 + z)
    hinge = (d['x1'], d['y'] + d['t'], z0)
    fd = H.vc_join_at(parts, 'front_door', mvc, hinge)
    tag(fd, DYN)
    # 문틀(굽는 쪽, 같은 회색 철): 양옆·위 + 바닥 문턱
    frame = [rbox('fd_jamb_l', (0.05, 0.22, d['h'] + 0.05), (d['x0'] - 0.02, d['y'] + 0.1, z0 + (d['h'] + 0.05) / 2), 0.004, 1, m['door_frame']),
             rbox('fd_jamb_r', (0.04, 0.22, d['h'] + 0.05), (d['x1'] + 0.02, d['y'] + 0.1, z0 + (d['h'] + 0.05) / 2), 0.004, 1, m['door_frame']),
             rbox('fd_jamb_t', (d['x1'] - d['x0'] + 0.09, 0.22, 0.05), (cx, d['y'] + 0.1, z0 + d['h'] + 0.025), 0.004, 1, m['door_frame']),
             rbox('fd_sill', (d['x1'] - d['x0'], 0.2, 0.015), (cx, d['y'] + 0.1, z0 + 0.0075), 0.003, 1, m['stone'])]
    return fd, frame


def pet_gate(m, mvc):
    """방묘문: 흰 쇠 테(사각 관 2.5 cm) + 세로 쇠살(5 cm 간격) + 걸쇠. 원점 = 경첩(x1 쪽). 기둥 둘은 굽는 쪽"""
    g = GATE
    parts = []
    x0, x1, y, h = g['x0'], g['x1'], g['y'], g['h']
    tw = 0.025
    for n, size, at in (('pg_top', (x1 - x0, tw, tw), ((x0 + x1) / 2, y, h - tw / 2)), ('pg_bot', (x1 - x0, tw, tw), ((x0 + x1) / 2, y, 0.03)),
                        ('pg_mid', (x1 - x0, tw * 0.8, tw * 0.8), ((x0 + x1) / 2, y, 0.78)),
                        ('pg_l', (tw, tw, h - 0.02), (x0 + tw / 2, y, (h + 0.02) / 2)), ('pg_r', (tw, tw, h - 0.02), (x1 - tw / 2, y, (h + 0.02) / 2))):
        parts.append(rbox(n, size, at, 0.004, 1, m['gate_white']))
    xs = x0 + 0.05
    while xs < x1 - 0.04:
        parts.append(lathe('pg_bar', [(0.0055, 0.04), (0.0055, h - tw)], (xs, y, 0), 6, m['gate_white']))
        xs += 0.05
    parts.append(rbox('pg_latch', (0.05, 0.04, 0.09), (x0 + 0.03, y - 0.02, 0.95), 0.008, 2, m['gate_grey']))
    gt = H.vc_join_at(parts, 'pet_gate', mvc, (x1, y, 0))
    tag(gt, DYN)
    posts = [rbox('pg_post', (0.04, 0.04, h + 0.05), (ENTRY['x0'] + 0.02, y, (h + 0.05) / 2), 0.004, 1, m['gate_white']),
             rbox('pg_post', (0.04, 0.04, h + 0.05), (ENTRY['x1'] - 0.02, y, (h + 0.05) / 2), 0.004, 1, m['gate_white'])]
    return gt, posts


def build(m):
    m.update(dict(
        stone=H.mat('stone', '#e6e1d8', rough=0.35), door_steel=H.mat('door_steel', '#5d6166', rough=0.4, metal=0.3),
        door_panel=H.mat('door_panel', '#666a70', rough=0.4, metal=0.3), door_frame=H.mat('door_frame', '#595d62', rough=0.45, metal=0.3),
        gate_white=H.mat('gate_white', '#f1f1ee', rough=0.4), gate_grey=H.mat('gate_grey', '#9a9da2', rough=0.5),
        sn_white=H.mat('sn_white', '#efeeea', rough=0.7), sn_sole=H.mat('sn_sole', '#c9c6bf', rough=0.8),
        dr_brown=H.mat('dr_brown', '#4a3428', rough=0.35), dr_sole=H.mat('dr_sole', '#2a2420', rough=0.6), sl_grey=H.mat('sl_grey', '#a7a9ad', rough=0.95),
    ))
    mvc = H.mat_vc('vc', 0.45)
    fd, frame = door(m, mvc)
    gt, posts = pet_gate(m, mvc)
    baked = shell(m) + shoe_cabinet(m) + shoes(m) + frame + posts
    return baked, [fd, gt]

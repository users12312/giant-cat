# 안방(11-28, docs/아파트-설계.md 3장·4-4 — 자리만 바꿈: 설계의 x 1.75~2.6 앞 벽엔 캣타워·흰 책장이 있어 식탁 쪽 앞 벽 x 5.62~6.47 에 문).
# house_bake.py 가 부름(거실과 한 장면에서 굽고 라이트맵은 따로 house-bed-lm.webp). 블렌더 좌표(위 = +z, 앞 = -y). 놀이 상자표 lab/house/bedWorld.ts 와 숫자 같게.
# 방 x 4.70~7.3 · y -5.92~-2.52(2.6 × 3.4 m), 동쪽 바깥 벽 창(아래 계단식 화분대 = 주인공 장치 N), 남쪽 벽에 침대 머리 · 서남 구석 화장대(거울) · 동남 협탁(켜진 스탠드).
# 거실 쪽 문틀 속면·문선은 거실 덩어리(living) · 문짝 'bed_door' 는 거실 glb 의 움직이는 물체(원점 = 경첩, 닫힌 자리). 화분·병·쿠션은 three 코드(catChainBed.ts).
import bpy, math
from mathutils import Matrix
import house_lib as H
from house_lib import rbox, lathe, pillow, box_uv, plane_uv
import house_room as R
import house_kids as KD

BED_ROOM = dict(x0=4.70, x1=7.3, y0=-5.92, y1=-2.52)
BDOOR = R.BDOOR                                               # 거실 앞 벽(y -2.4~-2.52) 문 구멍
HINGE = (BDOOR['x0'], -2.50)                                  # 경첩(서쪽 문설주, 방 쪽) — 방 안으로 90° 열림(rotation z -90°)
BWIN = dict(y0=-3.8, y1=-2.7, z0=0.95, z1=2.1, x=7.42)        # 동쪽 창(바깥 벽 x 7.3, 깊이 0.2) · 창살 면
STAND = dict(x0=6.68, x1=7.28, y0=-3.82, y1=-2.66, tiers=(0.3, 0.55, 0.8), step=0.2)  # 계단식 화분대: 방 쪽(낮음) → 벽 쪽(높음)
BED = dict(x0=5.4, x1=6.75, y0=-5.92, y1=-3.9, base=0.25, top=0.45)
NS = dict(x0=6.85, x1=7.27, y0=-5.9, y1=-5.5, h=0.5)          # 동쪽 협탁(켜진 스탠드)
VAN = dict(x0=4.73, x1=5.33, y0=-5.9, y1=-5.46, h=0.74)       # 화장대(위 = 병 줄) · 거울은 남쪽 벽
MIRROR = dict(x=5.03, z=1.32, r=0.24)
RUG = dict(x0=5.0, x1=7.05, y0=-4.7, y1=-3.45, h=0.01)
LAMP = (7.06, -5.7)                                           # 협탁 스탠드 자리
CEIL_LAMP = (6.0, -4.3)
WT = R.HT + 0.12


def shells(m):
    """바닥·천장·네 벽(문·창 구멍)·창 구멍 속면·걸레받이·문선(방 쪽)"""
    s, d, w = BED_ROOM, BDOOR, BWIN
    W, wh = m['bwall'], m['white']
    out = [box_uv(KD.face('bed_floor', [(s['x0'], s['y0'], 0), (s['x1'], s['y0'], 0), (s['x1'], R.Y0, 0), (s['x0'], R.Y0, 0)], m['floor'], (0, 0, 1)), 1.6, rot90=True),
           KD.face('bed_ceil', [(s['x0'], s['y0'], R.HT), (s['x1'], s['y0'], R.HT), (s['x1'], s['y1'], R.HT), (s['x0'], s['y1'], R.HT)], m['ceil'], (0, 0, -1))]
    out += KD.wall('bed_n', 'x', s['y1'], s['x0'], s['x1'], (0, -1, 0), [(d['x0'], d['x1'], 0, d['h'])], W)
    out += KD.wall('bed_s', 'x', s['y0'], s['x0'], s['x1'], (0, 1, 0), [], W)
    out += KD.wall('bed_w', 'y', s['x0'], s['y0'], s['y1'], (1, 0, 0), [], W)
    out += KD.wall('bed_e', 'y', s['x1'], s['y0'], s['y1'], (-1, 0, 0), [(w['y0'], w['y1'], w['z0'], w['z1'])], W)
    xo = s['x1'] + R.WALL
    out.append(KD.face('bwin_top', [(s['x1'], w['y0'], w['z1']), (xo, w['y0'], w['z1']), (xo, w['y1'], w['z1']), (s['x1'], w['y1'], w['z1'])], wh, (0, 0, -1)))
    out.append(KD.face('bwin_bot', [(s['x1'], w['y0'], w['z0']), (xo, w['y0'], w['z0']), (xo, w['y1'], w['z0']), (s['x1'], w['y1'], w['z0'])], wh, (0, 0, 1)))
    out.append(KD.face('bwin_a', [(s['x1'], w['y0'], w['z0']), (xo, w['y0'], w['z0']), (xo, w['y0'], w['z1']), (s['x1'], w['y0'], w['z1'])], wh, (0, 1, 0)))
    out.append(KD.face('bwin_b', [(s['x1'], w['y1'], w['z0']), (xo, w['y1'], w['z0']), (xo, w['y1'], w['z1']), (s['x1'], w['y1'], w['z1'])], wh, (0, -1, 0)))
    out += KD.base('bed_base', 'x', s['y1'], s['x0'], d['x0'] - 0.06, -1, wh) + KD.base('bed_base', 'x', s['y1'], d['x1'] + 0.06, s['x1'], -1, wh)
    out += KD.base('bed_base', 'x', s['y0'], s['x0'], s['x1'], 1, wh)
    out += KD.base('bed_base', 'y', s['x0'], s['y0'], s['y1'], 1, wh) + KD.base('bed_base', 'y', s['x1'], s['y0'], STAND['y0'] - 0.01, -1, wh)
    out += KD.casing('bdoor_case', 'x', s['y1'], d['x0'], d['x1'], d['h'], -1, wh)
    return out


def living_side(m):
    """거실 덩어리에 붙는 것(거실 라이트맵): 문 구멍 속면(양옆·위) + 거실 쪽 문선"""
    d = BDOOR
    out = KD.jamb('bdoor_jamb', d['x0'], BED_ROOM['y1'], d['x1'], R.Y0, d['h'], m['white'])
    out += KD.casing('bdoor_lcase', 'x', R.Y0, d['x0'], d['x1'], d['h'], 1, m['white'])
    return out


def window(m):
    """동쪽 창: 흰 바깥틀 + 2짝 미닫이(문살 하나) + 흰 창턱 + 반쯤 내린 리넨 로만 셰이드"""
    w = BWIN
    fx, span, cy = w['x'], w['y1'] - w['y0'], (w['y0'] + w['y1']) / 2
    wh = m['white']
    out = [rbox('bwin_bottom', (0.14, span, 0.06), (fx, cy, w['z0'] + 0.03), 0.008, 2, wh),
           rbox('bwin_topf', (0.14, span, 0.06), (fx, cy, w['z1'] - 0.03), 0.008, 2, wh),
           rbox('bwin_side', (0.14, 0.06, w['z1'] - w['z0']), (fx, w['y0'] + 0.03, (w['z0'] + w['z1']) / 2), 0.008, 2, wh),
           rbox('bwin_side', (0.14, 0.06, w['z1'] - w['z0']), (fx, w['y1'] - 0.03, (w['z0'] + w['z1']) / 2), 0.008, 2, wh),
           rbox('bwin_mull', (0.05, 0.085, w['z1'] - w['z0'] - 0.1), (fx - 0.02, cy, (w['z0'] + w['z1']) / 2), 0.008, 2, wh),
           rbox('bwin_sill', (0.24, span + 0.1, 0.025), (BED_ROOM['x1'] - 0.08, cy, w['z0'] - 0.012), 0.006, 2, wh)]
    # 로만 셰이드: 위 1/4 만 내림(접힌 주름 셋)
    sx = BED_ROOM['x1'] + 0.05
    for k in range(3):
        out.append(pillow('bshade', (0.05, span - 0.06, 0.09), (sx, cy, w['z1'] - 0.06 - k * 0.075), 0.3, 0.7, m['shade'], level=2))
    return out


def plant_stand(m):
    """계단식 화분대(주인공 장치 N 받침): 오크 판 셋(방 쪽이 낮음) + 양옆 계단 옆판 + 뒤 다리 · 화분 9개는 three 물리(catChainBed)"""
    s = STAND
    out = []
    L, cy = s['y1'] - s['y0'], (s['y0'] + s['y1']) / 2
    for k, h in enumerate(s['tiers']):
        x0 = s['x0'] + k * s['step']
        out.append(rbox('ps_board', (s['step'] + 0.02, L, 0.025), (x0 + s['step'] / 2, cy, h - 0.0125), 0.005, 2, m['oak']))
        for y in (s['y0'] + 0.0125, s['y1'] - 0.0125):  # 옆판: 칸마다 한 기둥(계단 모양 옆선)
            out.append(rbox('ps_side', (s['step'], 0.025, h - 0.025), (x0 + s['step'] / 2, y, (h - 0.025) / 2), 0.004, 2, m['oak']))
        out.append(rbox('ps_rail', (0.025, L - 0.05, 0.05), (x0 + 0.02, cy, 0.06), 0.004, 1, m['oak']))  # 아래 가로대
    return out


def drape(ob, ex, ey, drop):
    """이불·담요 끝이 매트 옆으로 부드럽게 흘러내림: 가운데에서 ex(옆)·ey(발치 +y) 넘어가면 drop m 까지 내려감"""
    for v in ob.data.vertices:
        k = max(min(max(abs(v.co.x) - ex, 0) / 0.09, 1), min(max(v.co.y - ey, 0) / 0.09, 1))
        v.co.z -= drop * k * k * (3 - 2 * k)
        if k > 0:  # 내려간 만큼 바깥으로 살짝(매트 모서리를 감쌈)
            v.co.x += math.copysign(0.012 * k, v.co.x) if abs(v.co.x) > ex else 0
    return ob


def bed(m):
    """침대(주인공 가구 둘째): 리넨 머리판(세로 골 셋) · 오크 받침 · 흰 매트 · 귀리색 이불 · 발치 테라코타 담요 · 머리맡 큰 베개 둘(쿠션 산은 three)"""
    b = BED
    out = []
    x0, x1, y0, y1 = b['x0'], b['x1'], b['y0'], b['y1']
    cx, cy, L, D = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0
    out.append(rbox('bed_frame', (L, D - 0.06, b['base'] - 0.06), (cx, cy + 0.03, 0.06 + (b['base'] - 0.06) / 2), 0.02, 3, m['oak']))
    out.append(rbox('bed_plinth', (L - 0.1, D - 0.2, 0.06), (cx, cy + 0.03, 0.03), 0.004, 1, m['gap']))
    # 머리판(벽에 붙은 천 판, 세로 골 셋)
    for k in range(3):
        w = (L + 0.1) / 3
        out.append(pillow('bed_head', (w - 0.01, 0.09, 0.78), (x0 - 0.05 + w * (k + 0.5), y0 + 0.05, 0.32 + 0.39), 0.25, 0.8, m['linen'], level=2))
    out.append(pillow('bed_mattress', (L - 0.04, D - 0.1, 0.2), (cx, cy + 0.04, b['base'] + 0.1), 0.06, 0.85, m['mattress'], level=2))
    out.append(drape(pillow('bed_duvet', (L + 0.1, D * 0.68, 0.07), (cx, y1 - D * 0.34, b['top'] + 0.02), 0.3, 0.5, m['bbed'], level=3), L / 2 - 0.06, D * 0.34 - 0.06, 0.2))
    out.append(drape(pillow('bed_throw', (L + 0.12, 0.46, 0.035), (cx, y1 - 0.33, b['top'] + 0.06), 0.25, 0.6, m['throw'], level=3), L / 2 - 0.04, 9.0, 0.17))
    for k in (-1, 1):
        out.append(pillow('bed_pillow', (0.58, 0.36, 0.14), (cx + k * 0.33, y0 + 0.32, b['top'] + 0.06), 0.4, 0.7, m['mattress'], rot=(math.radians(-12), 0, 0), level=2))
    return out


def nightstand(m):
    """동쪽 협탁(오크 몸 + 흰 서랍 하나) + 켜진 스탠드(크림 도자기 받침 + 리넨 갓, 빛 나는 밑면)"""
    n = NS
    cx, cy = (n['x0'] + n['x1']) / 2, (n['y0'] + n['y1']) / 2
    out = [rbox('ns_body', (n['x1'] - n['x0'], n['y1'] - n['y0'], n['h'] - 0.06), (cx, cy, 0.06 + (n['h'] - 0.06) / 2), 0.01, 2, m['oak']),
           rbox('ns_drawer', (n['x1'] - n['x0'] - 0.05, 0.015, 0.14), (cx, n['y1'] + 0.003, n['h'] - 0.1), 0.004, 1, m['white']),
           lathe('ns_knob', [(0.0, 0), (0.014, 0), (0.014, 0.012), (0.0, 0.016)], (0, 0, 0), 12, m['oak'])]
    out[-1].rotation_euler = (math.radians(-90), 0, 0); out[-1].location = (cx, n['y1'] + 0.01, n['h'] - 0.1)
    for x in (n['x0'] + 0.03, n['x1'] - 0.03):
        for y in (n['y0'] + 0.03, n['y1'] - 0.03):
            out.append(rbox('ns_leg', (0.025, 0.025, 0.06), (x, y, 0.03), 0.004, 1, m['oak']))
    lx, ly, top = LAMP[0], LAMP[1], n['h']
    out.append(lathe('ns_lamp', [(0.0, 0), (0.05, 0), (0.07, 0.06), (0.065, 0.13), (0.03, 0.2), (0.012, 0.22), (0.0, 0.22)], (lx, ly, top), 24, m['ceramic']))
    out.append(lathe('ns_shade', [(0.13, 0.2), (0.135, 0.2), (0.1, 0.38), (0.095, 0.38)], (lx, ly, top), 28, m['shade']))
    out.append(lathe('ns_glow', [(0.0, 0.215), (0.125, 0.215), (0.125, 0.218), (0.0, 0.218)], (lx, ly, top), 24, m['lamp']))
    return out


def vanity(m):
    """화장대(서남 구석): 흰 몸(서랍 하나, 밑은 비어 고양이가 지나감) · 오크 상판 · 가는 다리 넷 · 둥근 거울(벽) · 작은 오크 의자"""
    v = VAN
    cx, cy, W, D = (v['x0'] + v['x1']) / 2, (v['y0'] + v['y1']) / 2, v['x1'] - v['x0'], v['y1'] - v['y0']
    out = [rbox('van_top', (W, D, 0.03), (cx, cy, v['h'] - 0.015), 0.008, 3, m['oak']),
           rbox('van_box', (W - 0.04, D - 0.04, 0.12), (cx, cy, v['h'] - 0.09), 0.006, 2, m['white']),
           rbox('van_pull', (0.12, 0.012, 0.014), (cx, v['y1'] - 0.012, v['h'] - 0.09), 0.004, 1, m['oak'])]
    for x in (v['x0'] + 0.04, v['x1'] - 0.04):
        for y in (v['y0'] + 0.04, v['y1'] - 0.04):
            out.append(rbox('van_leg', (0.03, 0.03, v['h'] - 0.15), (x, y, (v['h'] - 0.15) / 2), 0.006, 2, m['oak']))
    mx, mz, r = MIRROR['x'], MIRROR['z'], MIRROR['r']
    fr = lathe('mirror_frame', [(0.0, 0), (r + 0.025, 0), (r + 0.025, 0.02), (0.0, 0.02)], (0, 0, 0), 40, m['oak'])
    gl = lathe('mirror', [(0.0, 0), (r, 0), (r, 0.004), (0.0, 0.004)], (0, 0, 0), 40, m['mirror'])
    for o, dy in ((fr, 0.0), (gl, 0.02)):
        o.rotation_euler = (math.radians(-90), 0, 0); o.location = (mx, BED_ROOM['y0'] + dy, mz)
    out += [fr, gl]
    # 작은 원목 의자(화장대 앞, 반쯤 밀어 넣음)
    sx, sy = cx, v['y1'] + 0.12
    out.append(lathe('van_stool', [(0.0, 0.42), (0.16, 0.42), (0.165, 0.435), (0.16, 0.45), (0.0, 0.45)], (sx, sy, 0), 28, m['oak']))
    for k in range(3):
        a = k * math.tau / 3 + 0.4
        out.append(rbox('van_stool_leg', (0.025, 0.025, 0.43), (sx + 0.1 * math.cos(a), sy + 0.1 * math.sin(a), 0.215), 0.006, 2, m['oak'], rot=(0.12 * math.sin(a), -0.12 * math.cos(a), 0)))
    return out


def rug(m):
    r = RUG
    ob = rbox('bed_rug', (r['x1'] - r['x0'], r['y1'] - r['y0'], r['h']), ((r['x0'] + r['x1']) / 2, (r['y0'] + r['y1']) / 2, r['h'] / 2), 0.05, 2, m['brug'])
    bpy.context.view_layer.update()
    plane_uv(ob, (r['x0'], r['y0'], 0), (r['x1'] - r['x0'], 0, 0), (0, r['y1'] - r['y0'], 0))
    return [ob]


def things(m):
    """천장등(켜짐, 약하게) · 침대 위 그림(글자 없음) · 서쪽 벽 그림 · 콘센트"""
    out = [lathe('bed_lamp', [(0.22, R.HT - 0.05), (0.24, R.HT - 0.03), (0.24, R.HT), (0.0, R.HT), (0.0, R.HT - 0.03), (0.22, R.HT - 0.05)], (CEIL_LAMP[0], CEIL_LAMP[1], 0), 28, m['white']),
           lathe('bed_lamp_glow', [(0.0, R.HT - 0.053), (0.22, R.HT - 0.053), (0.22, R.HT - 0.049), (0.0, R.HT - 0.049)], (CEIL_LAMP[0], CEIL_LAMP[1], 0), 28, m['lamp'])]
    out += KD.art(m, (BED['x0'] + BED['x1']) / 2, BED_ROOM['y0'] + 0.012, 1.55, 0.86, 0.46, 1)
    grp = KD.art(m, 0.0, 0.0, 1.5, 0.5, 0.62, 1)  # 서쪽 벽(x 4.70): y 면용 그림을 돌림
    for o in grp:
        bpy.context.view_layer.update()
        o.matrix_world = Matrix.Translation((BED_ROOM['x0'] + 0.012, -4.3, 0)) @ Matrix.Rotation(math.radians(-90), 4, 'Z') @ o.matrix_world
    out += grp
    out.append(rbox('outlet', (0.075, 0.01, 0.12), (6.9, BED_ROOM['y0'] + 0.006, 0.28), 0.006, 2, m['white']))
    return out


def door(m, mvc):
    """안방 문짝(움직이는 물체 'bed_door', 원점 = 경첩 HINGE 바닥): 흰 판 + 레버 손잡이 양면. 닫힌 자리로 내보내고 three 가 연다(rotation.y = -90°)"""
    w, t, hh = BDOOR['x1'] - BDOOR['x0'] - 0.012, 0.04, 2.09
    hx, hy = HINGE
    cx, cy = hx + 0.006 + w / 2, hy + t / 2
    parts = [rbox('bd_leaf', (w, t, hh), (cx, cy, hh / 2), 0.004, 2, m['cab'])]
    lx = BDOOR['x1'] - 0.08
    for s in (-1, 1):
        parts.append(rbox('bd_rose', (0.055, 0.012, 0.055), (lx, cy + s * (t / 2 + 0.006), 1.0), 0.02, 2, m['steel']))
        parts.append(rbox('bd_lever', (0.13, 0.022, 0.018), (lx - 0.05, cy + s * (t / 2 + 0.02), 1.0), 0.008, 1, m['steel']))
    ob = H.vc_join_at(parts, 'bed_door', mvc, (hx, hy, 0))
    H.tag(ob, H.DYN)
    return ob


def build(m):
    """반환 dict(bed=[구울 것…], living=[거실 덩어리에 붙일 것…], door=문짝 물체)"""
    m.update(dict(
        bwall=H.mat('bwall', tex='bwall.jpg', rough=0.9), bbed=H.mat('bbed', tex='bbed.jpg', rough=0.95, sheen=0.3),
        brug=H.mat('brug', tex='brug.jpg', rough=1.0, sheen=0.4), throw=H.mat('throw', '#c4825f', rough=0.95, sheen=0.3),
        mirror=H.mat('mirror', '#c9d0d2', rough=0.08, metal=0.9),
    ))
    out = shells(m) + window(m) + plant_stand(m) + bed(m) + nightstand(m) + vanity(m) + rug(m) + things(m)
    liv = living_side(m)
    bpy.context.view_layer.update()
    for o in out + liv:
        if not o.data.uv_layers:
            box_uv(o, 1.0)
        elif o.data.uv_layers[0].name != 'UVMap':
            o.data.uv_layers[0].name = 'UVMap'
        mn = o.data.materials[0].name if o.data.materials else ''
        if mn in ('oak', 'linen', 'bbed') and o.name != 'bed_rug':
            box_uv(o, {'oak': 0.9, 'linen': 0.5, 'bbed': 0.6}[mn])
    leaf = door(m, H.mat_vc('vc', 0.45))
    return dict(bed=out, living=liv, door=leaf)

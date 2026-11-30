# 서재(11-28, docs/아파트-설계.md 3장·4-3): 복도 북쪽 벽의 서재 문(x 1.3~2.15)으로 들어가는 3.0 × 2.56 m 방. '아빠 방'.
# house_bake.py 가 부름(거실·복도·아이방과 한 장면에서 굽고, 라이트맵은 따로 house-study-lm.webp). 블렌더 좌표(위 = +z, 북쪽 = +y).
# 주인공 가구 = 5단 책장(호두나무 틀 + 짙은 초록 뒤판, 남쪽 벽 문 옆). 칸마다 반은 책 줄(three 물리 책, lab/house/catChainStudy.ts) · 반은 구운 장식.
# 책상(창 아래) · 모니터 · 키보드 · 켜진 스탠드 · 바퀴 의자 · 러그 · 천장등(켜짐) · 벽 그림. 문짝은 움직이는 물체 'study_door'(원점 = 경첩).
# 놀이 상자표 lab/house/studyWorld.ts 와 숫자 같게(방을 고치면 둘 다).
import bpy, math
from mathutils import Vector, Matrix
import house_lib as H
from house_lib import rbox, lathe, pillow, box_uv, plane_uv
import house_room as R
import house_kids as KD

STUDY = dict(x0=0.0, x1=3.0, y0=3.64, y1=6.2)
SDOOR = dict(x0=KD.SDOOR['x0'], x1=KD.SDOOR['x1'], h=2.1)   # 복도 → 서재 문 구멍(벽 y 3.52~3.64)
HINGE = (SDOOR['x1'], 3.62)                                  # 문 경첩(서재 쪽 면) — 서재 안으로 90° 열림
SWIN = dict(x0=1.05, x1=2.25, z0=0.95, z1=2.1, y=6.32)       # 북쪽 창(바깥 벽 y 6.2, 깊이 0.2) · 창살 면
# 책장: 바닥 사각형 · 높이 · 칸 바닥 높이(아래 → 위 5칸) · 칸 안 높이
BC = dict(x0=0.06, x1=1.22, y0=3.645, y1=3.985, h=2.02, side=0.026, back=0.012)
ROWS = [0.095 + k * 0.38 for k in range(5)]
ROW_H = 0.355
DESK = dict(x0=0.92, x1=2.38, y0=5.56, y1=6.18, h=0.74)
CHAIR = dict(x=1.62, y=5.02, seat=0.47)
RUG = dict(x0=0.55, x1=2.65, y0=4.35, y1=5.95, h=0.01)
LAMP = (2.18, 6.02)                                           # 책상 스탠드(켜짐) 받침 자리
CEIL_LAMP = (1.5, 4.9)


def shells(m):
    """바닥·천장·네 벽(문·창 구멍)·창 구멍 속면·걸레받이·문선(서재 쪽)"""
    s, d, w = STUDY, SDOOR, SWIN
    out = [box_uv(KD.face('study_floor', [(s['x0'], 3.52, 0), (s['x1'], 3.52, 0), (s['x1'], s['y1'], 0), (s['x0'], s['y1'], 0)], m['floor'], (0, 0, 1)), 1.6, rot90=True),
           KD.face('study_ceil', [(s['x0'], s['y0'], R.HT), (s['x1'], s['y0'], R.HT), (s['x1'], s['y1'], R.HT), (s['x0'], s['y1'], R.HT)], m['ceil'], (0, 0, -1))]
    W = m['wall']
    out += KD.wall('study_s', 'x', s['y0'], s['x0'], s['x1'], (0, 1, 0), [(d['x0'], d['x1'], 0, d['h'])], W)
    out += KD.wall('study_n', 'x', s['y1'], s['x0'], s['x1'], (0, -1, 0), [(w['x0'], w['x1'], w['z0'], w['z1'])], W)
    out += KD.wall('study_w', 'y', s['x0'], s['y0'], s['y1'], (1, 0, 0), [], W)
    out += KD.wall('study_e', 'y', s['x1'], s['y0'], s['y1'], (-1, 0, 0), [], W)
    yo = s['y1'] + R.WALL
    wh = m['white']
    out.append(KD.face('swin_top', [(w['x0'], s['y1'], w['z1']), (w['x1'], s['y1'], w['z1']), (w['x1'], yo, w['z1']), (w['x0'], yo, w['z1'])], wh, (0, 0, -1)))
    out.append(KD.face('swin_bot', [(w['x0'], s['y1'], w['z0']), (w['x1'], s['y1'], w['z0']), (w['x1'], yo, w['z0']), (w['x0'], yo, w['z0'])], wh, (0, 0, 1)))
    out.append(KD.face('swin_a', [(w['x0'], s['y1'], w['z0']), (w['x0'], yo, w['z0']), (w['x0'], yo, w['z1']), (w['x0'], s['y1'], w['z1'])], wh, (1, 0, 0)))
    out.append(KD.face('swin_b', [(w['x1'], s['y1'], w['z0']), (w['x1'], yo, w['z0']), (w['x1'], yo, w['z1']), (w['x1'], s['y1'], w['z1'])], wh, (-1, 0, 0)))
    # 걸레받이(책장 뒤는 뺌) · 문선
    out += KD.base('study_base', 'x', s['y0'], BC['x1'] + 0.01, d['x0'] - 0.06, 1, wh) + KD.base('study_base', 'x', s['y0'], d['x1'] + 0.06, s['x1'], 1, wh)
    out += KD.base('study_base', 'x', s['y1'], s['x0'], s['x1'], -1, wh)
    out += KD.base('study_base', 'y', s['x0'], BC['y1'] + 0.01, s['y1'], 1, wh) + KD.base('study_base', 'y', s['x1'], s['y0'], s['y1'], -1, wh)
    out += KD.casing('sdoor_case', 'x', s['y0'], d['x0'], d['x1'], d['h'], 1, wh)
    return out


def window(m):
    """북쪽 창: 흰 바깥틀 + 2짝 미닫이(문살 하나) + 흰 창턱(안쪽으로 4 cm 나옴)"""
    w, s = SWIN, STUDY
    fy, span = w['y'], w['x1'] - w['x0']
    cx = (w['x0'] + w['x1']) / 2
    wh = m['white']
    out = [rbox('swin_bottom', (span, 0.14, 0.06), (cx, fy, w['z0'] + 0.03), 0.008, 2, wh),
           rbox('swin_topf', (span, 0.14, 0.06), (cx, fy, w['z1'] - 0.03), 0.008, 2, wh),
           rbox('swin_side', (0.06, 0.14, w['z1'] - w['z0']), (w['x0'] + 0.03, fy, (w['z0'] + w['z1']) / 2), 0.008, 2, wh),
           rbox('swin_side', (0.06, 0.14, w['z1'] - w['z0']), (w['x1'] - 0.03, fy, (w['z0'] + w['z1']) / 2), 0.008, 2, wh),
           rbox('swin_mull', (0.085, 0.05, w['z1'] - w['z0'] - 0.1), (cx, fy - 0.02, (w['z0'] + w['z1']) / 2), 0.008, 2, wh),
           rbox('swin_sill', (span + 0.1, 0.24, 0.025), (cx, s['y1'] + 0.08, w['z0'] - 0.012), 0.006, 2, wh)]
    return out


def bookcase(m):
    """5단 책장(주인공): 호두나무 옆판·위판(앞으로 1 cm 나온 갓)·칸판 · 짙은 초록 뒤판 · 걸레받이 높이 받침. 칸마다 장식(구움)"""
    b = BC
    out = []
    x0, x1, y0, y1, h, t = b['x0'], b['x1'], b['y0'], b['y1'], b['h'], b['side']
    cx, D = (x0 + x1) / 2, y1 - y0
    wal, back = m['walnut'], m['bcback']
    for x in (x0 + t / 2, x1 - t / 2):
        out.append(rbox('bc_side', (t, D, h - 0.02), (x, y0 + D / 2, (h - 0.02) / 2), 0.004, 2, wal))
    out.append(rbox('bc_top', (x1 - x0 + 0.02, D + 0.012, 0.03), (cx, y0 + D / 2 + 0.006, h - 0.015), 0.006, 3, wal))
    out.append(rbox('bc_plinth', (x1 - x0 - 2 * t, 0.02, 0.07), (cx, y1 - 0.03, 0.035), 0.003, 1, wal))
    out.append(rbox('bc_back', (x1 - x0 - 2 * t + 0.004, b['back'], h - 0.05), (cx, y0 + b['back'] / 2, (h - 0.05) / 2 + 0.01), 0.0, 1, back))
    for k, z in enumerate(ROWS):  # 칸판(윗면 = 칸 바닥) — 맨 아래는 받침 위 판
        out.append(rbox('bc_shelf', (x1 - x0 - 2 * t, D - b['back'] - 0.004, 0.025), (cx, y0 + b['back'] + (D - b['back']) / 2, z - 0.0125), 0.004, 2, wal))
    out.append(rbox('bc_under', (x1 - x0 - 2 * t, D - b['back'] - 0.004, 0.025), (cx, y0 + b['back'] + (D - b['back']) / 2, ROWS[-1] + ROW_H + 0.0125), 0.004, 2, wal))  # 맨 위 칸 천장
    out += bc_decor(m)
    return out


def lying_books(m, x0, z, n, seed, y1=None):
    """눕혀 쌓은 책 n 권(표지 색 번갈아, 크림 책장 면 띠): 왼쪽 끝 x0, 칸 바닥 z"""
    out, cols = [], ('bk_green', 'bk_cream', 'bk_rust', 'bk_navy', 'bk_ochre')
    yb = (y1 or BC['y1']) - 0.11
    for i in range(n):
        w, th = 0.2 + ((seed + i * 3) % 4) * 0.018, 0.024 + ((seed + i) % 3) * 0.008
        zz = z + sum(0.024 + ((seed + j) % 3) * 0.008 for j in range(i)) + th / 2
        rot = math.radians(((seed * 7 + i * 13) % 9) - 4)
        out.append(rbox('bc_lbook', (w, 0.15, th), (x0 + w / 2 + (i % 2) * 0.012, yb, zz), 0.003, 1, m[cols[(seed + i) % 5]], rot=(0, 0, rot)))
        out.append(rbox('bc_lpage', (w - 0.012, 0.142, th - 0.006), (x0 + w / 2 + (i % 2) * 0.012 + 0.004, yb + 0.006, zz), 0.002, 1, m['pages'], rot=(0, 0, rot)))
    return out


def bc_decor(m):
    """칸마다 책 줄이 없는 반쪽의 장식(구움, 안 움직임): 눕힌 책 더미 · 도자기 · 액자 · 서류 꽂이 · 천 바구니 · 책받침"""
    x0, x1, t = BC['x0'] + BC['side'], BC['x1'] - BC['side'], BC['side']
    mid = (BC['x0'] + BC['x1']) / 2
    yc = BC['y1'] - 0.12
    out = []
    # 5칸(맨 위): 오른쪽 반 = 눕힌 책 셋 + 흰 도자기 화병
    z = ROWS[4]
    out += lying_books(m, mid + 0.08, z, 3, 1)
    out.append(lathe('bc_vase', [(0.0, 0), (0.035, 0), (0.05, 0.04), (0.052, 0.08), (0.03, 0.14), (0.022, 0.175), (0.026, 0.19), (0.0, 0.19)], (x1 - 0.09, yc, z), 24, m['ceramic']))
    # 4칸: 왼쪽 반 = 서류 꽂이 둘(크래프트) + 작은 액자
    z = ROWS[3]
    for i in range(2):
        out.append(rbox('bc_file', (0.085, 0.24, 0.29), (x0 + 0.07 + i * 0.1, yc + 0.02, z + 0.145), 0.006, 2, m['kraft']))
    out.append(rbox('bc_frame', (0.17, 0.02, 0.22), (x0 + 0.34, yc + 0.05, z + 0.11), 0.004, 2, m['walnut'], rot=(math.radians(-8), 0, 0)))
    out.append(rbox('bc_photo', (0.13, 0.004, 0.17), (x0 + 0.34, yc + 0.062, z + 0.112), 0.0, 1, m['bcphoto'], rot=(math.radians(-8), 0, 0)))
    # 3칸: 왼쪽 반 = 둥근 도자기 둘(크림·흙색) + 눕힌 책 둘
    z = ROWS[2]
    out.append(lathe('bc_jar', [(0.0, 0), (0.045, 0), (0.06, 0.05), (0.058, 0.1), (0.035, 0.13), (0.0, 0.135)], (x0 + 0.09, yc, z), 24, m['cream']))
    out.append(lathe('bc_jar', [(0.0, 0), (0.032, 0), (0.042, 0.04), (0.04, 0.075), (0.024, 0.095), (0.0, 0.1)], (x0 + 0.2, yc + 0.03, z), 24, m['clay']))
    out += lying_books(m, x0 + 0.27, z, 2, 3)
    # 2칸: 오른쪽 반 = 눕힌 책 넷 더미 + 쇠 책받침
    z = ROWS[1]
    out += lying_books(m, mid + 0.12, z, 4, 4)
    out.append(rbox('bc_end', (0.004, 0.12, 0.16), (mid + 0.07, yc, z + 0.08), 0.001, 1, m['steel']))
    out.append(rbox('bc_endf', (0.06, 0.12, 0.003), (mid + 0.095, yc, z + 0.0015), 0.001, 1, m['steel']))
    # 1칸(맨 아래): 오른쪽 반 = 천 바구니 둘(먹색·모래색)
    z = ROWS[0]
    for i, mm in enumerate(('binA', 'binB')):
        out.append(rbox('bc_bin', (0.25, 0.27, 0.27), (mid + 0.17 + i * 0.27, yc + 0.0, z + 0.135), 0.03, 3, m[mm]))
        out.append(rbox('bc_binlip', (0.12, 0.01, 0.03), (mid + 0.17 + i * 0.27, yc + 0.137, z + 0.22), 0.008, 2, m['cream']))
    return out


def desk(m):
    """책상(창 아래): 호두나무 상판 · 흰 철제 다리(ㄷ자 둘) · 오른쪽 흰 서랍 · 모니터 · 키보드 · 켜진 스탠드 · 서류 받침"""
    d = DESK
    out = []
    cx, cy, Wd, Dd = (d['x0'] + d['x1']) / 2, (d['y0'] + d['y1']) / 2, d['x1'] - d['x0'], d['y1'] - d['y0']
    out.append(rbox('desk_top', (Wd, Dd, 0.03), (cx, cy, d['h'] - 0.015), 0.008, 3, m['walnut']))
    wh = m['white']
    for x in (d['x0'] + 0.06, d['x1'] - 0.06):
        out.append(rbox('desk_leg', (0.04, 0.04, d['h'] - 0.03), (x, d['y0'] + 0.05, (d['h'] - 0.03) / 2), 0.006, 2, wh))
        out.append(rbox('desk_leg', (0.04, 0.04, d['h'] - 0.03), (x, d['y1'] - 0.05, (d['h'] - 0.03) / 2), 0.006, 2, wh))
        out.append(rbox('desk_rail', (0.03, Dd - 0.1, 0.03), (x, cy, 0.06), 0.006, 2, wh))
    out.append(rbox('desk_apron', (Wd - 0.12, 0.02, 0.06), (cx, d['y1'] - 0.03, d['h'] - 0.06), 0.004, 1, wh))
    # 오른쪽 서랍(상판 밑에 매단 얕은 서랍 둘)
    px = d['x1'] - 0.3
    out.append(rbox('desk_ped', (0.4, Dd - 0.1, 0.14), (px, cy, d['h'] - 0.1), 0.006, 2, wh))
    for k in range(2):
        out.append(rbox('desk_drw', (0.36, 0.012, 0.055), (px, d['y0'] + 0.045, d['h'] - 0.065 - k * 0.065), 0.004, 1, wh))
        out.append(rbox('desk_pull', (0.1, 0.012, 0.012), (px, d['y0'] + 0.035, d['h'] - 0.065 - k * 0.065), 0.004, 1, m['walnut']))
    top = d['h']
    # 모니터(검은 화면 + 먹색 등판·받침): 상판 가운데 뒤
    mx, my = cx - 0.12, d['y1'] - 0.16
    out.append(rbox('mon_body', (0.62, 0.025, 0.37), (mx, my, top + 0.16 + 0.185), 0.01, 2, m['charcoal']))
    out.append(rbox('mon_screen', (0.6, 0.004, 0.345), (mx, my - 0.0135, top + 0.16 + 0.19), 0.0, 1, m['black']))
    out.append(rbox('mon_neck', (0.05, 0.03, 0.2), (mx, my + 0.03, top + 0.1), 0.01, 2, m['charcoal']))
    out.append(rbox('mon_foot', (0.22, 0.17, 0.012), (mx, my + 0.02, top + 0.006), 0.005, 2, m['charcoal']))
    # 키보드(흰 판 + 회색 자판 칸 줄) · 마우스
    ky = d['y0'] + 0.2
    out.append(rbox('kb', (0.36, 0.12, 0.016), (mx, ky, top + 0.008), 0.004, 2, m['cream']))
    for r_ in range(4):
        out.append(rbox('kb_keys', (0.33, 0.02, 0.006), (mx, ky - 0.042 + r_ * 0.028, top + 0.018), 0.002, 1, m['keys']))
    out.append(H.ellipsoid('mouse', (0.03, 0.05, 0.016), (mx + 0.27, ky, top), m['cream'], 16, 8))
    # 서류 받침(왼쪽 뒤): 흰 종이 몇 장(얇은 판)
    out.append(rbox('tray', (0.26, 0.33, 0.012), (d['x0'] + 0.2, d['y1'] - 0.22, top + 0.006), 0.003, 1, m['charcoal']))
    for k in range(3):
        out.append(rbox('paper', (0.21, 0.297, 0.004), (d['x0'] + 0.2 + k * 0.004, d['y1'] - 0.22, top + 0.014 + k * 0.004), 0.0, 1, m['paper'], rot=(0, 0, math.radians(k * 2 - 2))))
    # 켜진 스탠드(오른쪽 뒤): 둥근 받침 · 기둥 · 팔 · 갓(먹색) + 빛 나는 밑면
    lx, ly = LAMP
    out.append(lathe('lamp_base', [(0.0, 0), (0.07, 0), (0.07, 0.012), (0.055, 0.022), (0.0, 0.024)], (lx, ly, top), 24, m['charcoal']))
    out.append(rbox('lamp_post', (0.016, 0.016, 0.34), (lx, ly, top + 0.19), 0.006, 2, m['charcoal']))
    arm = rbox('lamp_arm', (0.26, 0.014, 0.014), (lx - 0.11, ly - 0.02, top + 0.36), 0.005, 2, m['charcoal'], rot=(0, math.radians(18), math.radians(20)))
    out.append(arm)
    sx, sy, sz = lx - 0.24, ly - 0.08, top + 0.28
    out.append(lathe('lamp_shade', [(0.0, 0.11), (0.02, 0.11), (0.05, 0.08), (0.085, 0.0), (0.082, -0.004), (0.045, 0.074), (0.0, 0.1)], (sx, sy, sz), 28, m['charcoal']))
    out.append(lathe('lamp_glow', [(0.0, 0.006), (0.078, 0.006), (0.078, 0.008), (0.0, 0.008)], (sx, sy, sz), 24, m['lamp']))
    return out


def chair(m):
    """바퀴 의자(구움, 안 움직임): 별 다리 다섯 + 바퀴 · 가스 기둥 · 먹색 천 방석·등받이(둥글게) · 팔걸이 없음"""
    c = CHAIR
    out = []
    x, y = c['x'], c['y']
    for i in range(5):
        a = i * math.tau / 5 + 0.3
        ex, ey = x + 0.27 * math.cos(a), y + 0.27 * math.sin(a)
        leg = rbox('ch_leg', (0.28, 0.04, 0.03), ((x + ex) / 2, (y + ey) / 2, 0.075), 0.01, 2, m['charcoal'], rot=(0, math.radians(-4), a))
        out.append(leg)
        out.append(H.ellipsoid('ch_wheel', (0.028, 0.02, 0.026), (ex, ey, 0.0), m['charcoal'], 12, 6))
    out.append(lathe('ch_hub', [(0.0, 0.05), (0.05, 0.05), (0.045, 0.1), (0.0, 0.1)], (x, y, 0), 16, m['charcoal']))
    out.append(lathe('ch_gas', [(0.0, 0.1), (0.022, 0.1), (0.022, 0.38), (0.0, 0.38)], (x, y, 0), 14, m['steel']))
    out.append(rbox('ch_plate', (0.24, 0.24, 0.03), (x, y, 0.4), 0.008, 2, m['charcoal']))
    seat = pillow('ch_seat', (0.48, 0.46, 0.085), (x, y, c['seat'] - 0.04), 0.42, 0.5, m['seatfab'], level=3)
    for v in seat.data.vertices:  # 앞 끝이 둥글게 내려감(폭포형 방석)
        if v.co.y > 0.12:
            v.co.z -= (v.co.y - 0.12) * 0.35
    out.append(seat)
    # 등받이: 의자 뒤(남쪽, -y) — 책상을 보고 앉음
    out.append(rbox('ch_spine', (0.05, 0.03, 0.34), (x, y - 0.25, c['seat'] + 0.08), 0.01, 2, m['charcoal'], rot=(math.radians(8), 0, 0)))
    back = pillow('ch_back', (0.44, 0.075, 0.46), (x, y - 0.27, c['seat'] + 0.36), 0.45, 0.5, m['seatfab'], rot=(math.radians(-8), 0, 0), level=3)
    for v in back.data.vertices:  # 등을 감싸게 양옆이 앞으로 휨 · 허리 쪽이 살짝 나옴
        v.co.y += 0.55 * v.co.x * v.co.x + 0.03 * math.exp(-((v.co.z + 0.08) / 0.1) ** 2)
    out.append(back)
    return out


def rug(m):
    r = RUG
    ob = rbox('study_rug', (r['x1'] - r['x0'], r['y1'] - r['y0'], r['h']), ((r['x0'] + r['x1']) / 2, (r['y0'] + r['y1']) / 2, r['h'] / 2), 0.05, 2, m['srug'])
    bpy.context.view_layer.update()
    plane_uv(ob, (r['x0'], r['y0'], 0), (r['x1'] - r['x0'], 0, 0), (0, r['y1'] - r['y0'], 0))
    return [ob]


def things(m):
    """천장등(켜짐) · 동쪽 벽 그림(글자 없음) · 콘센트"""
    out = [lathe('study_lamp', [(0.2, R.HT - 0.055), (0.22, R.HT - 0.03), (0.22, R.HT), (0.0, R.HT), (0.0, R.HT - 0.03), (0.2, R.HT - 0.055)], (CEIL_LAMP[0], CEIL_LAMP[1], 0), 28, m['white']),
           lathe('study_lamp_glow', [(0.0, R.HT - 0.058), (0.2, R.HT - 0.058), (0.2, R.HT - 0.054), (0.0, R.HT - 0.054)], (CEIL_LAMP[0], CEIL_LAMP[1], 0), 28, m['lamp'])]  # 켜짐(아빠 일하는 중)
    # 동쪽 벽(x 3.0) 그림: KD.art 는 y 면용 → 여기서 x 면에 맞게 돌림
    grp = KD.art(m, 0.0, 0.0, 1.45, 0.62, 0.46, 1)
    for o in grp:
        bpy.context.view_layer.update()
        o.matrix_world = Matrix.Translation((STUDY['x1'] - 0.012, 5.0, 0)) @ Matrix.Rotation(math.radians(90), 4, 'Z') @ o.matrix_world
    out += grp
    out.append(rbox('outlet', (0.075, 0.01, 0.12), (2.6, STUDY['y1'] - 0.006, 0.28), 0.006, 2, m['white']))
    return out


def door(m, mvc):
    """서재 문짝(움직이는 물체 'study_door', 원점 = 경첩 HINGE 바닥): 흰 판 + 레버 손잡이 양면. 닫힌 자리로 내보내고 three 가 연다(rotation.y = -90°)"""
    w, t, hh = SDOOR['x1'] - SDOOR['x0'] - 0.012, 0.04, 2.09
    hx, hy = HINGE
    cx, cy = hx - 0.006 - w / 2, hy - t / 2
    parts = [rbox('sd_leaf', (w, t, hh), (cx, cy, hh / 2), 0.004, 2, m['cab'])]
    lx = SDOOR['x0'] + 0.08
    for s in (-1, 1):
        parts.append(rbox('sd_rose', (0.055, 0.012, 0.055), (lx, cy + s * (t / 2 + 0.006), 1.0), 0.02, 2, m['steel']))
        parts.append(rbox('sd_lever', (0.13, 0.022, 0.018), (lx + 0.05, cy + s * (t / 2 + 0.02), 1.0), 0.008, 1, m['steel']))
    ob = H.vc_join_at(parts, 'study_door', mvc, (hx, hy, 0))
    H.tag(ob, H.DYN)
    return ob


def build(m):
    """반환 dict(study=[구울 것…], door=문짝 물체)"""
    m.update(dict(
        walnut=H.mat('walnut', tex='walnut.jpg', rough=0.45), srug=H.mat('srug', tex='srug.jpg', rough=1.0, sheen=0.4),
        bcback=H.mat('bcback', '#4f6158', rough=0.8), kraft=H.mat('kraft', '#b99872', rough=0.85), bcphoto=H.mat('bcphoto', '#cfd8d3', rough=0.6),
        bk_green=H.mat('bk_green', '#7d8f74', rough=0.8), bk_cream=H.mat('bk_cream', '#ddd0b6', rough=0.8), bk_rust=H.mat('bk_rust', '#b0674a', rough=0.8),
        bk_navy=H.mat('bk_navy', '#3f5670', rough=0.8), bk_ochre=H.mat('bk_ochre', '#cf9f55', rough=0.8), pages=H.mat('pages', '#efe7d6', rough=0.9),
        clay=H.mat('clay', '#b98466', rough=0.6), binA=H.mat('binA', '#545a5e', rough=0.95, sheen=0.3), binB=H.mat('binB', '#cbb894', rough=0.95, sheen=0.3),
        charcoal=H.mat('charcoal', '#34363a', rough=0.5), seatfab=H.mat('seatfab', '#77746f', rough=0.95, sheen=0.3), keys=H.mat('keys', '#c9c6bf', rough=0.6),
        paper=H.mat('paper', '#f7f5f0', rough=0.9),
    ))
    out = shells(m) + window(m) + bookcase(m) + desk(m) + chair(m) + rug(m) + things(m)
    bpy.context.view_layer.update()
    for o in out:
        if not o.data.uv_layers:
            box_uv(o, 1.0)
        elif o.data.uv_layers[0].name != 'UVMap':
            o.data.uv_layers[0].name = 'UVMap'
        mn = o.data.materials[0].name if o.data.materials else ''
        if mn == 'walnut':
            box_uv(o, 0.9)
    leaf = door(m, H.mat_vc('vc', 0.45))
    return dict(study=out, door=leaf)

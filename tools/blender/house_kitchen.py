# 식탁·주방(거실 옆을 터서 붙인 LDK 의 오른쪽 반): house_room.build 가 부름. 블렌더 좌표(위 = +z, 뒤 벽 = +y, 끝 벽 = +x).
# 실제 한국 아파트 주방 사진(참고그림/아파트/ref-022·050·093, 비교만)처럼: 손잡이 없는 흰 문·흰 스톤 상판·큰 포셀린 타일 벽·싱크 위 창·4도어 냉장고.
# 실제 규격: 식탁 1400×800×720 · 의자 앉는 면 450 · 하부장 높이 900(깊이 600, 발 받침 100) · 상부장 바닥에서 1450~천장(깊이 350)
#  · 냉장고 910(폭)×920(깊이)×1850 · 키큰장 800×600×천장 · 인덕션 600×520 · 싱크 볼 800×400×200.
# 놀이 쪽 상자표(lab/house/catHouseWorld.ts kitchen 부분)·집사 길(humanNav.ts)에 같은 숫자를 옮겨 적음 — 여기 고치면 거기도.
import bpy, math
import house_lib as H
from house_lib import rbox, lathe, quad, tag, plane_uv, DYN
import house_room as R

TOP, CT = 0.90, 0.03                               # 상판 높이 · 두께
RUN_A = dict(x0=4.3, x1=7.3, y0=1.8, y1=2.4)       # 뒤 벽 하부장(인덕션)
RUN_B = dict(x0=6.7, x1=7.3, y0=-0.55, y1=1.8)     # 끝 벽 하부장(싱크·식기세척기)
SINK = dict(x0=6.80, x1=7.20, y0=0.40, y1=1.20, z=0.68)
UPPER = dict(x0=4.3, x1=6.7, y0=2.05, z0=1.45)    # 상부장(뒤 벽, 천장까지)
COOK = dict(x0=4.75, x1=5.35, y0=1.86, y1=2.36)  # 하부장 두 번째 칸(서랍) 위
FRIDGE = dict(x0=6.38, x1=7.3, y0=-1.48, y1=-0.57, h=1.85)
PANTRY = dict(x0=6.7, x1=7.3, y0=-2.4, y1=-1.60)   # 냉장고 옆 틈 = y -1.60 ~ -1.48 (12 cm, 고양이 숨는 곳)
TABLE = dict(x0=3.75, x1=4.55, y0=0.05, y1=1.45, h=0.72)
CHAIRS = [(3.57, 0.40, 0), (3.57, 1.10, 0), (4.88, 0.40, 180 - 8), (4.73, 1.10, 180)]  # (가운데 x, y, 바라보는 쪽 도: 0 = +x) — 세 번째 = 아빠 자리(조금 빼 둠)
PENDANT = dict(x=4.15, y=0.75, z=1.55, r=0.19)
PANEL = dict(x=5.75, y=0.85, w=1.2, d=0.3)        # 주방 천장 엣지등(켜짐)
LAPTOP = dict(x=4.27, y=0.40)                      # 아빠 노트북(열림, 사용자는 +x 쪽)


def run_cabinets(m, name, r, along_x, ndoor, skip=(), body_top=TOP - CT):
    """하부장 한 줄: 발 받침(들어감) + 몸통 + 손잡이 없는 문(3 mm 틈) + 상판 밑 손 넣는 홈(검은 띠)"""
    out = []
    x0, x1, y0, y1 = r['x0'], r['x1'], r['y0'], r['y1']
    if along_x:  # 앞 = y0 쪽(-y)
        out.append(rbox(name + '_plinth', (x1 - x0, y1 - y0 - 0.06, 0.1), ((x0 + x1) / 2, (y0 + y1) / 2 + 0.03, 0.05), 0.002, 1, m['gap']))
        out.append(rbox(name + '_body', (x1 - x0, y1 - y0 - 0.02, TOP - CT - 0.1), ((x0 + x1) / 2, (y0 + y1) / 2 + 0.01, 0.1 + (TOP - CT - 0.1) / 2), 0.003, 1, m['cab']))
        out.append(rbox(name + '_groove', (x1 - x0, 0.02, 0.035), ((x0 + x1) / 2, y0 + 0.02, TOP - CT - 0.0175), 0.0, 1, m['gap']))
    else:        # 앞 = x0 쪽(-x)
        out.append(rbox(name + '_plinth', (x1 - x0 - 0.06, y1 - y0, 0.1), ((x0 + x1) / 2 + 0.03, (y0 + y1) / 2, 0.05), 0.002, 1, m['gap']))
        out.append(rbox(name + '_body', (x1 - x0 - 0.02, y1 - y0, body_top - 0.1), ((x0 + x1) / 2 + 0.01, (y0 + y1) / 2, 0.1 + (body_top - 0.1) / 2), 0.003, 1, m['cab']))
        out.append(rbox(name + '_groove', (0.02, y1 - y0, 0.035), (x0 + 0.02, (y0 + y1) / 2, TOP - CT - 0.0175), 0.0, 1, m['gap']))
    L = (x1 - x0) if along_x else (y1 - y0)
    dw = (L - 0.003 * (ndoor - 1)) / ndoor
    dh = TOP - CT - 0.035 - 0.103
    for i in range(ndoor):
        if i in skip:
            continue
        c = (x0 if along_x else y0) + dw / 2 + i * (dw + 0.003)
        if along_x:
            out.append(rbox(f'{name}_door{i}', (dw, 0.018, dh), (c, y0 + 0.009, 0.103 + dh / 2), 0.002, 1, m['cab']))
        else:
            out.append(rbox(f'{name}_door{i}', (0.018, dw, dh), (x0 + 0.009, c, 0.103 + dh / 2), 0.002, 1, m['cab']))
    return out, dw


def counters(m):
    """상판: 뒤 벽 줄 한 장 + 끝 벽 줄(싱크 구멍 둘레 네 조각) + 싱크 볼(스테인리스) + 배수구 + 수전"""
    out = []
    a, b, s = RUN_A, RUN_B, SINK
    z = TOP - CT / 2
    slab = lambda n, x0, x1, y0, y1: rbox(n, (x1 - x0, y1 - y0, CT), ((x0 + x1) / 2, (y0 + y1) / 2, z), 0.004, 2, m['quartz'])
    out.append(slab('top_a', a['x0'] - 0.02, a['x1'], a['y0'] - 0.02, a['y1']))
    bx0 = b['x0'] - 0.02
    out += [slab('top_b1', bx0, s['x0'], b['y0'] - 0.02, b['y1'] - 0.02), slab('top_b2', s['x1'], b['x1'], b['y0'] - 0.02, b['y1'] - 0.02),
            slab('top_b3', s['x0'], s['x1'], b['y0'] - 0.02, s['y0']), slab('top_b4', s['x0'], s['x1'], s['y1'], b['y1'] - 0.02)]
    zt = TOP - CT
    st = m['steel']
    out.append(quad('sink_bot', [(s['x0'], s['y0'], s['z']), (s['x1'], s['y0'], s['z']), (s['x1'], s['y1'], s['z']), (s['x0'], s['y1'], s['z'])], st))
    for n, pts in (('sink_w0', [(s['x0'], s['y0'], s['z']), (s['x0'], s['y1'], s['z']), (s['x0'], s['y1'], zt), (s['x0'], s['y0'], zt)]),
                   ('sink_w1', [(s['x1'], s['y1'], s['z']), (s['x1'], s['y0'], s['z']), (s['x1'], s['y0'], zt), (s['x1'], s['y1'], zt)]),
                   ('sink_w2', [(s['x1'], s['y0'], s['z']), (s['x0'], s['y0'], s['z']), (s['x0'], s['y0'], zt), (s['x1'], s['y0'], zt)]),
                   ('sink_w3', [(s['x0'], s['y1'], s['z']), (s['x1'], s['y1'], s['z']), (s['x1'], s['y1'], zt), (s['x0'], s['y1'], zt)])):
        out.append(quad(n, pts, st))
    cx, cy = (s['x0'] + s['x1']) / 2, (s['y0'] + s['y1']) / 2
    out.append(lathe('drain', [(0.0, s['z'] + 0.001), (0.042, s['z'] + 0.001), (0.042, s['z'] + 0.003), (0.0, s['z'] + 0.003)], (cx, cy, 0), 24, m['gap']))
    # 수전: 뒤 띠 위 기둥 + 거위목(싱크 가운데로)
    fx, fy = 7.245, cy
    out.append(lathe('faucet_base', [(0.0, TOP), (0.026, TOP), (0.024, TOP + 0.03), (0.0, TOP + 0.03)], (fx, fy, 0), 20, st))
    out.append(R.cable('faucet', [(fx, fy, TOP + 0.02), (fx, fy, TOP + 0.24), (fx - 0.05, fy, TOP + 0.31), (fx - 0.15, fy, TOP + 0.27), (fx - 0.17, fy, TOP + 0.2)], 0.012, st))
    out.append(rbox('faucet_lever', (0.012, 0.012, 0.07), (fx + 0.005, fy + 0.03, TOP + 0.16), 0.005, 2, st, rot=(math.radians(-30), 0, 0)))
    return out


def cooktop(m):
    """인덕션(검은 유리, 상판 위로 6 mm) + 화구 표시 셋 + 레인지 후드(상부장 밑 슬라이드)"""
    c = COOK
    out = [rbox('induction', (c['x1'] - c['x0'], c['y1'] - c['y0'], 0.006), ((c['x0'] + c['x1']) / 2, (c['y0'] + c['y1']) / 2, TOP + 0.003), 0.003, 2, m['black'])]
    for (dx, dy, r) in ((-0.15, 0.1, 0.1), (0.15, 0.1, 0.085), (0.0, -0.13, 0.075)):
        out.append(lathe('zone', [(r - 0.006, TOP + 0.0062), (r, TOP + 0.0062), (r, TOP + 0.0066), (r - 0.006, TOP + 0.0066)],
                         ((c['x0'] + c['x1']) / 2 + dx, (c['y0'] + c['y1']) / 2 + dy, 0), 32, m['acgrey']))
    out.append(rbox('hood', (c['x1'] - c['x0'], 0.36, 0.05), ((c['x0'] + c['x1']) / 2, UPPER['y0'] + 0.17, UPPER['z0'] - 0.025), 0.004, 2, m['steel']))
    return out


def uppers(m):
    """상부장(뒤 벽, 1.45 m ~ 천장): 몸통 + 문 다섯 짝 + 밑면 간접등 띠(켜짐) + 뒤 벽 타일(상판~상부장)"""
    u, a = UPPER, RUN_A
    out = []
    h = R.HT - u['z0']
    out.append(rbox('upper_body', (u['x1'] - u['x0'], R.Y1 - u['y0'] - 0.02, h), ((u['x0'] + u['x1']) / 2, (u['y0'] + R.Y1) / 2 + 0.01, u['z0'] + h / 2), 0.003, 1, m['cab']))
    n = 5
    dw = (u['x1'] - u['x0'] - 0.003 * (n - 1)) / n
    for i in range(n):
        out.append(rbox(f'upper_door{i}', (dw, 0.018, h - 0.006), (u['x0'] + dw / 2 + i * (dw + 0.003), u['y0'] + 0.009, u['z0'] + h / 2 - 0.003), 0.002, 1, m['cab']))
    out.append(rbox('upper_led', (u['x1'] - u['x0'] - 0.1, 0.02, 0.004), ((u['x0'] + u['x1']) / 2, u['y0'] + 0.06, u['z0'] - 0.002), 0.0, 1, m['lamp']))
    bs = rbox('backsplash', (a['x1'] - a['x0'], 0.012, u['z0'] - TOP), ((a['x0'] + a['x1']) / 2, R.Y1 - 0.006, (TOP + u['z0']) / 2), 0.0, 1, m['tile'])
    bpy.context.view_layer.update()
    plane_uv(bs, (a['x0'], R.Y1, 0), (1.2, 0, 0), (0, 0, 1.2))
    out.append(bs)
    return out


def fridge_pantry(m):
    """4도어 냉장고(위 양문 + 아래 두 칸, 문 사이 검은 줄) + 옆 키큰장(천장까지) — 사이 12 cm 틈"""
    f, p = FRIDGE, PANTRY
    out = []
    fx = f['x0']
    out.append(rbox('fridge_body', (f['x1'] - fx - 0.04, f['y1'] - f['y0'] - 0.01, f['h'] - 0.04), ((fx + 0.04 + f['x1']) / 2, (f['y0'] + f['y1']) / 2, 0.04 + (f['h'] - 0.04) / 2), 0.01, 2, m['fridge']))
    out.append(rbox('fridge_toe', (0.06, f['y1'] - f['y0'] - 0.04, 0.04), (fx + 0.07, (f['y0'] + f['y1']) / 2, 0.02), 0.0, 1, m['gap']))
    yc = (f['y0'] + f['y1']) / 2
    hw = (f['y1'] - f['y0']) / 2 - 0.003
    for k, (z0, z1) in enumerate(((0.86, f['h'] - 0.005), (0.045, 0.845))):
        for side in (-1, 1):
            out.append(rbox(f'fridge_door{k}{side}', (0.04, hw - 0.002, z1 - z0), (fx + 0.02, yc + side * (hw / 2 + 0.003), (z0 + z1) / 2), 0.006, 2, m['fridge']))
            # 손 거는 검은 띠(문 안쪽 세로 모서리)
            out.append(rbox('fridge_grip', (0.008, 0.012, (z1 - z0) * 0.8), (fx - 0.001, yc + side * 0.012, (z0 + z1) / 2), 0.0, 1, m['gap']))
    out.append(rbox('fridge_line', (0.035, f['y1'] - f['y0'] - 0.01, 0.012), (fx + 0.025, yc, 0.852), 0.0, 1, m['gap']))
    # 키큰장: 몸통 + 문 둘(아래 큰 문, 위 작은 문)
    out.append(rbox('pantry_body', (p['x1'] - p['x0'] - 0.02, p['y1'] - p['y0'], R.HT), ((p['x0'] + p['x1']) / 2 + 0.01, (p['y0'] + p['y1']) / 2, R.HT / 2), 0.003, 1, m['cab']))
    pw = (p['y1'] - p['y0'] - 0.003) / 2
    for i in range(2):
        cy = p['y0'] + pw / 2 + i * (pw + 0.003)
        out.append(rbox(f'pantry_door{i}', (0.018, pw, 1.9), (p['x0'] + 0.009, cy, 0.05 + 0.95), 0.002, 1, m['cab']))
        out.append(rbox(f'pantry_top{i}', (0.018, pw, R.HT - 1.96), (p['x0'] + 0.009, cy, 1.955 + (R.HT - 1.96) / 2), 0.002, 1, m['cab']))
    return out


def kitchen_window(m):
    """주방 창(싱크 위, 2짝 미닫이 흰 틀). 유리는 three 에서(house-meta window2)"""
    w = R.WIN2
    fx, span, h = w['x'], w['y1'] - w['y0'], w['z1'] - w['z0']
    yc, zc = (w['y0'] + w['y1']) / 2, (w['z0'] + w['z1']) / 2
    out = [rbox('kw_bottom', (0.1, span, 0.05), (fx, yc, w['z0'] + 0.025), 0.006, 2, m['white']),
           rbox('kw_top', (0.1, span, 0.05), (fx, yc, w['z1'] - 0.025), 0.006, 2, m['white']),
           rbox('kw_side_a', (0.1, 0.05, h), (fx, w['y0'] + 0.025, zc), 0.006, 2, m['white']),
           rbox('kw_side_b', (0.1, 0.05, h), (fx, w['y1'] - 0.025, zc), 0.006, 2, m['white'])]
    for i, xo in ((0, -0.02), (1, 0.02)):  # 두 짝 창틀(앞뒤로 엇갈림)
        y0 = w['y0'] + 0.05 + i * (span - 0.1) / 2 - (0.02 if i else 0)
        y1 = y0 + (span - 0.1) / 2 + 0.02
        for n, size, at in (('t', (0.035, y1 - y0, 0.04), ((y0 + y1) / 2, w['z1'] - 0.07)), ('b', (0.035, y1 - y0, 0.04), ((y0 + y1) / 2, w['z0'] + 0.07))):
            out.append(rbox(f'kw_sash{i}{n}', size, (fx + xo, at[0], at[1]), 0.004, 1, m['white']))
        for yy in (y0 + 0.02, y1 - 0.02):
            out.append(rbox(f'kw_sash{i}s', (0.035, 0.04, h - 0.1), (fx + xo, yy, zc), 0.004, 1, m['white']))
    return out


def counter_things(m):
    """상판 위 살림: 커피머신·전기 주전자·키친타월·도마(오크)"""
    out = []
    # 커피머신(검은 몸 + 스테인리스 앞판·받침): 폭 20 · 깊이 32 · 높이 33 cm
    cx, cy = 6.12, 2.2
    out.append(rbox('coffee_body', (0.2, 0.32, 0.33), (cx, cy, TOP + 0.165), 0.02, 2, m['black']))
    out.append(rbox('coffee_front', (0.17, 0.01, 0.14), (cx, cy - 0.165, TOP + 0.24), 0.004, 1, m['steel']))
    out.append(rbox('coffee_tray', (0.16, 0.1, 0.012), (cx, cy - 0.19, TOP + 0.02), 0.003, 1, m['steel']))
    # 전기 주전자(흰 몸·검은 손잡이·받침): 지름 16 · 높이 22 cm
    kx, ky = 6.45, 2.16
    out.append(lathe('kettle_base', [(0.0, TOP), (0.085, TOP), (0.085, TOP + 0.015), (0.0, TOP + 0.015)], (kx, ky, 0), 28, m['dark']))
    out.append(lathe('kettle', [(0.0, TOP + 0.015), (0.075, TOP + 0.015), (0.08, TOP + 0.06), (0.074, TOP + 0.17), (0.06, TOP + 0.205), (0.0, TOP + 0.21)], (kx, ky, 0), 28, m['cab']))
    out.append(R.cable('kettle_h', [(kx + 0.07, ky, TOP + 0.18), (kx + 0.12, ky, TOP + 0.16), (kx + 0.12, ky, TOP + 0.07), (kx + 0.075, ky, TOP + 0.05)], 0.011, m['dark']))
    # 키친타월(오크 받침 + 흰 두루마리): 지름 12 · 높이 24 cm
    tx, ty = 4.45, 2.2
    out.append(lathe('towel_base', [(0.0, TOP), (0.075, TOP), (0.075, TOP + 0.012), (0.0, TOP + 0.012)], (tx, ty, 0), 28, m['oak']))
    out.append(lathe('towel', [(0.016, TOP + 0.012), (0.062, TOP + 0.012), (0.062, TOP + 0.25), (0.016, TOP + 0.25)], (tx, ty, 0), 28, m['clockface']))
    # 도마(오크, 타일에 기대 세움)
    out.append(rbox('board', (0.36, 0.018, 0.26), (5.75, R.Y1 - 0.05, TOP + 0.13), 0.01, 2, m['oak'], rot=(math.radians(-10), 0, 0)))
    return out


def dining(m):
    """식탁(오크, 1400×800×720, 긴 쪽이 y) + 의자 넷(오크 틀·천 방석, 앉는 면 450) + 식탁 위 펜던트(켜짐)"""
    t = TABLE
    out = []
    cx, cy = (t['x0'] + t['x1']) / 2, (t['y0'] + t['y1']) / 2
    out.append(rbox('table_top', (t['x1'] - t['x0'], t['y1'] - t['y0'], 0.03), (cx, cy, t['h'] - 0.015), 0.006, 2, m['oak']))
    for lx in (t['x0'] + 0.06, t['x1'] - 0.06):
        for ly in (t['y0'] + 0.06, t['y1'] - 0.06):
            out.append(rbox('table_leg', (0.05, 0.05, t['h'] - 0.03), (lx, ly, (t['h'] - 0.03) / 2), 0.006, 2, m['oak']))
    for (x, y, deg) in CHAIRS:
        out += chair(m, x, y, math.radians(deg))
    p = PENDANT
    out.append(lathe('pend_canopy', [(0.0, R.HT - 0.025), (0.055, R.HT - 0.025), (0.055, R.HT), (0.0, R.HT)], (p['x'], p['y'], 0), 24, m['shade']))
    out.append(lathe('pend_cord', [(0.003, p['z'] + 0.19), (0.003, R.HT - 0.02)], (p['x'], p['y'], 0), 8, m['gap']))
    out.append(lathe('pend_shade', [(p['r'], p['z']), (p['r'] - 0.005, p['z'] + 0.05), (0.16, p['z'] + 0.12), (0.11, p['z'] + 0.17), (0.04, p['z'] + 0.2), (0.0, p['z'] + 0.2)],
                     (p['x'], p['y'], 0), 40, m['shade']))
    out.append(lathe('pend_glow', [(0.0, p['z'] + 0.008), (p['r'] - 0.008, p['z'] + 0.008), (p['r'] - 0.008, p['z'] + 0.012), (0.0, p['z'] + 0.012)], (p['x'], p['y'], 0), 40, m['lamp']))
    # 주방 천장 엣지등(흰 테 + 빛 나는 면)
    q = PANEL
    out.append(rbox('panel_frame', (q['w'], q['d'], 0.03), (q['x'], q['y'], R.HT - 0.015), 0.004, 1, m['white']))
    out.append(rbox('panel_glow', (q['w'] - 0.03, q['d'] - 0.03, 0.004), (q['x'], q['y'], R.HT - 0.031), 0.0, 1, m['lamp']))
    return out


def chair(m, x, y, a):
    """의자 하나: (x, y) 가운데, a = 바라보는 쪽(0 = +x). 앉는 판 0.44 × 0.44, 방석 위 = 0.45, 등받이 위 = 0.82"""
    ca, sa = math.cos(a), math.sin(a)
    P = lambda fx, fy: (x + fx * ca - fy * sa, y + fx * sa + fy * ca)
    rot = (0, 0, a)
    out = [rbox('chair_seat', (0.44, 0.44, 0.022), (*P(0, 0), 0.411), 0.006, 2, m['oak'], rot=rot),
           H.pillow('chair_pad', (0.41, 0.41, 0.026), (*P(0.005, 0), 0.436), 0.2, 0.8, m['chairfab'], rot=rot, level=2)]
    for fx in (0.19, -0.19):
        for fy in (0.19, -0.19):
            top = 0.40 if fx > 0 else 0.80
            out.append(rbox('chair_leg', (0.032, 0.032, top), (*P(fx, fy), top / 2), 0.008, 2, m['oak'], rot=rot))
    out.append(rbox('chair_back', (0.02, 0.4, 0.11), (*P(-0.195, 0), 0.735), 0.008, 2, m['oak'], rot=rot))
    out.append(rbox('chair_rail', (0.02, 0.38, 0.03), (*P(-0.195, 0), 0.56), 0.006, 2, m['oak'], rot=rot))
    return out


def laptop(m, mvc):
    """아빠 노트북(열린 채, 사용자 = +x): 은색 몸(키보드·터치패드 꼭짓점 색) + 화면(따로: 'laptop_screen' — three 에서 켬)
    + 무선 마우스. 셋 다 움직일 수 있는 물체(dyn, 이름이 id) — 다음 단계 '관심 끌기' 에서 씀"""
    lx, ly, z = LAPTOP['x'], LAPTOP['y'], TABLE['h']
    base = [rbox('lt_base', (0.215, 0.31, 0.015), (lx, ly, z + 0.0075), 0.005, 2, m['lt_alu']),
            rbox('lt_keys', (0.105, 0.27, 0.002), (lx - 0.035, ly, z + 0.0152), 0.001, 1, m['lt_key']),
            rbox('lt_pad', (0.065, 0.11, 0.0015), (lx + 0.062, ly, z + 0.0152), 0.003, 1, m['lt_pad'])]
    th = math.radians(-16)
    hx, hz = lx - 0.1, z + 0.012
    lc = (hx - math.sin(-th) * 0.105, ly, hz + math.cos(th) * 0.105)
    base.append(rbox('lt_lid', (0.006, 0.31, 0.21), lc, 0.004, 2, m['lt_alu'], rot=(0, th, 0)))
    base.append(rbox('lt_bezel', (0.0012, 0.305, 0.205), (lc[0] + math.cos(th) * 0.0034, ly, lc[2] - math.sin(th) * 0.0034), 0.002, 1, m['lt_key'], rot=(0, th, 0)))
    lt = H.vc_join(base, 'laptop', mvc)
    scr = rbox('laptop_screen', (0.001, 0.285, 0.178), (lc[0] + math.cos(th) * 0.0043, ly, lc[2] - math.sin(th) * 0.0043), 0.0, 1, m['screen'], rot=(0, th, 0))
    H.box_uv(scr, 1.0)
    # 스크린 UV: 한 장 펴기(three 에서 문서 화면 그림을 붙임)
    me = scr.data; uv = me.uv_layers[0]
    for p in me.polygons:
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = (co.y / 0.285 + 0.5, co.z / 0.178 + 0.5)
    mouse = H.ellipsoid('mouse', (0.05, 0.03, 0.017), (lx + 0.13, ly + 0.27, z + 0.012), m['lt_alu'])
    mouse = H.vc_join([mouse], 'mouse', mvc)
    for o in (lt, scr, mouse):
        tag(o, DYN)
    return [lt, scr, mouse]


def wall_things(m):
    """식탁 쪽 벽: 둥근 벽시계 + 방문(앞 벽, 닫힘)"""
    out = []
    c = lathe('clock', [(0.0, 0), (0.15, 0), (0.152, 0.01), (0.15, 0.03), (0.0, 0.03)], (0, 0, 0), 40, m['clockface'])
    CX, CY = 4.75, R.Y0  # 11-24: 뒤 벽 자리가 현관이 되어 앞 벽(빨래 바구니 위)으로 옮김
    c.rotation_euler = (math.radians(-90), 0, 0); c.location = (CX, CY, 1.85)
    out.append(c)
    out.append(lathe('clock_rim', [(0.146, 0.0), (0.155, 0.0), (0.155, 0.034), (0.146, 0.034)], (0, 0, 0), 40, m['gap']))
    out[-1].rotation_euler = (math.radians(-90), 0, 0); out[-1].location = (CX, CY, 1.85)
    for (ln, ang) in ((0.09, 60), (0.12, -40)):
        a = math.radians(ang)
        out.append(rbox('clock_hand', (0.006, 0.004, ln), (CX + math.sin(a) * ln / 2, CY + 0.034, 1.85 + math.cos(a) * ln / 2), 0.0, 1, m['gap'], rot=(0, a, 0)))
    # 방문(11-24: 앞 벽 자리가 현관이 되어 뒤 벽으로): 0.9 × 2.1 m, 흰 문틀(문선). 11-27: 구멍을 뚫고(복도·아이방 house_kids.py) 문짝은 미닫이(living_door)
    dx0, dx1, dh = 2.95, 3.85, 2.1
    y = R.Y1
    out += [rbox('door_casing_l', (0.06, 0.02, dh + 0.06), (dx0 - 0.03, y - 0.01, (dh + 0.06) / 2), 0.004, 1, m['white']),
            rbox('door_casing_r', (0.06, 0.02, dh + 0.06), (dx1 + 0.03, y - 0.01, (dh + 0.06) / 2), 0.004, 1, m['white']),
            rbox('door_casing_t', (dx1 - dx0 + 0.12, 0.02, 0.06), ((dx0 + dx1) / 2, y - 0.01, dh + 0.03), 0.004, 1, m['white'])]
    return out


def living_door(m, mvc):
    """복도 미닫이 문짝(움직이는 물체 'living_door', 원점 = 닫힌 자리 바닥 가운데): 흰 판 + 양면 오목 손잡이.
    굽는 동안은 벽 속(열림, 서쪽 0.92 m)에 두고, three 가 닫힌 자리 ↔ 벽 속으로 밀어 엶(lab/house/houseRooms.ts)"""
    dx0, dx1, dh, t = 2.95, 3.85, 2.1, 0.035
    yc = R.Y1 + 0.06
    parts = [rbox('ld_leaf', (dx1 - dx0 - 0.01, t, dh - 0.01), ((dx0 + dx1) / 2, yc, (dh - 0.01) / 2), 0.004, 2, m['cab'])]
    for s in (-1, 1):
        parts.append(rbox('ld_pull', (0.03, 0.006, 0.16), (dx1 - 0.08, yc + s * (t / 2 + 0.001), 1.0), 0.004, 1, m['gap']))
    ob = H.vc_join_at(parts, 'living_door', mvc, ((dx0 + dx1) / 2, yc, 0))
    ob.location.x -= 0.92  # 굽는 동안 = 열림(벽 속)
    tag(ob, DYN)
    return ob


def build(m):
    m.update(dict(
        lt_alu=H.mat('lt_alu', '#c3c5c8', rough=0.35, metal=0.6), lt_key=H.mat('lt_key', '#2b2c2f', rough=0.5), lt_pad=H.mat('lt_pad', '#b2b4b7', rough=0.3),
        screen=H.mat('screen', '#e9eef3', rough=0.2), clockface=H.mat('clockface', '#fbfaf6', rough=0.6),
    ))
    mvc = H.mat_vc('vc', 0.45)
    baked = []
    a, _ = run_cabinets(m, 'cab_a', RUN_A, True, 6, skip=(1,))  # 인덕션 밑 한 칸은 서랍 셋
    baked += a
    d = RUN_A['x0'] + (RUN_A['x1'] - RUN_A['x0'] - 0.015) / 6 * 1.5 + 0.003
    for k in range(3):  # 인덕션 밑 서랍 세 단
        hh = (TOP - CT - 0.035 - 0.103 - 0.006) / 3
        baked.append(rbox('drawer', ((RUN_A['x1'] - RUN_A['x0'] - 0.015) / 6, 0.018, hh), (d, RUN_A['y0'] + 0.009, 0.103 + hh / 2 + k * (hh + 0.003)), 0.002, 1, m['cab']))
    b, dw = run_cabinets(m, 'cab_b', RUN_B, False, 4, skip=(0,), body_top=SINK['z'] - 0.002)  # 싱크 볼이 들어가게 몸통 낮춤(앞은 문·홈이 가림)
    baked += b
    # 식기세척기(스테인리스 문 + 손잡이 막대): 끝 벽 줄 맨 앞 칸
    y0 = RUN_B['y0']
    baked.append(rbox('dishwasher', (0.02, dw, TOP - CT - 0.035 - 0.103), (RUN_B['x0'] + 0.01, y0 + dw / 2, 0.103 + (TOP - CT - 0.138) / 2), 0.003, 1, m['steel']))
    baked.append(rbox('dw_bar', (0.03, dw - 0.12, 0.016), (RUN_B['x0'] - 0.012, y0 + dw / 2, TOP - CT - 0.09), 0.006, 2, m['steel']))
    baked += counters(m) + cooktop(m) + uppers(m) + fridge_pantry(m) + kitchen_window(m) + counter_things(m) + dining(m) + wall_things(m)
    dyn = laptop(m, mvc) + [living_door(m, mvc)]
    return baked, dyn

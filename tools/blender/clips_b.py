# B 그룹(반복 동작): 걷기·달리기는 gait.py 로 계산, 나머지는 열쇠 자세 보간
import math
import gait
from clips_a import P, STAND, SIT, SEAT, LOAF

pi = math.pi
BASE = {'HL': (0.01, -0.055), 'HR': (-0.01, 0.075), 'FL': (-0.01, -0.01), 'FR': (0.01, 0.01)}


def scap_angle(u, beta, amp):
    u %= 1.0
    if u < beta:
        return -amp * math.cos(pi * u / beta)
    s = (u - beta) / (1 - beta)
    return amp * math.cos(pi * s)


def spine_split(o, yh, yc, rh, rc, ph=0.0, pc=0.0):
    """엉덩이(hips) 세계 회전과 가슴 목표 세계 회전을 척추 3마디에 나눠 줌. 머리는 세계 기준으로 안정"""
    dy, dr, dp = (yc - yh) / 3, (rc - rh) / 3, (pc - ph) / 3
    o['spine1'] = (dp, dy, dr)
    o['spine2'] = (dp, dy, dr)
    o['chest'] = (dp, dy, dr)
    return yc, rc, pc


# ---------- 걷기: 옆쪽 순서(왼뒤→왼앞→오른뒤→오른앞), 22프레임(0.733초)에 0.60m → 0.82 m/s ----------
WALK_N, WALK_STRIDE = 22, 0.60


def walk_body(t, o):
    w = 2 * pi * t
    yh = -3.0 * math.cos(w)
    yc = -3.0 * math.sin(w)
    rh = 1.5 * math.cos(2 * pi * (t - 0.81))
    rc = 1.5 * math.cos(2 * pi * (t - 0.06))
    ph = 0.8 * math.cos(4 * pi * (t - 0.56))
    o['hips_loc'] = (0.0, 0.0, -0.035 + 0.006 * math.cos(4 * pi * (t - 0.31)))
    o['hips'] = (ph, yh, rh)
    yc, rc, pc = spine_split(o, yh, yc, rh, rc, ph, 0.0)
    o['neck'] = (2.0 - 1.0 * math.cos(4 * pi * (t - 0.6)), -yc * 0.5, -rc * 0.5)
    o['head'] = (3.0, -yc * 0.5, -rc * 0.5)
    o['tail1'] = (-4.0, 6.0 * math.sin(w - 0.6), 0.0)
    o['scap_L'] = (scap_angle(t - 0.25, 0.62, 7.0), 0, 0)
    o['scap_R'] = (scap_angle(t - 0.75, 0.62, 7.0), 0, 0)
    o['ear_L'] = (0, 0, 0)


walk = dict(name='walk', frames=WALK_N, loop=True, tail_lag=(3, 0.85), keys=[(0, {})],
            fn=gait.make_fn(WALK_N, WALK_STRIDE, 0.62, {'HL': 0.0, 'FL': 0.25, 'HR': 0.5, 'FR': 0.75},
                            {'HL': 0.06, 'HR': 0.06, 'FL': 0.08, 'FR': 0.08}, BASE, walk_body))

# ---------- 달리기: 반 바운드(뒷발 둘 → 앞발 둘), 등뼈 굽힘·폄, 14프레임(0.467초)에 1.10m → 2.36 m/s ----------
RUN_N, RUN_STRIDE = 14, 1.10
RBASE = {'HL': (0.01, 0.0), 'HR': (-0.01, 0.12), 'FL': (-0.01, -0.03), 'FR': (0.01, -0.01)}  # 뒷발을 조금 뒤로(허벅지 과굴곡 방지)


def run_body(t, o):
    w = 2 * pi * t
    flex = math.cos(2 * pi * (t - 0.05))   # +1 = 등을 둥글게(뒷발이 앞으로 모임)
    o['hips_loc'] = (0.0, 0.0, -0.06 + 0.05 * math.sin(2 * pi * (t - 0.15)))
    o['hips'] = (-5.0 * flex, -2.0 * math.cos(w), 0.0)
    o['spine1'] = (5.0 * flex, 0, 0)
    o['spine2'] = (5.0 * flex, 0, 0)
    o['chest'] = (3.0 * flex, 0, 0)
    o['neck'] = (-6.0 * flex + 4, 0, 0)
    o['head'] = (-4.0 * flex + 2, 0, 0)
    o['tail1'] = (-8.0 + 10 * flex, 0, 0)
    o['scap_L'] = (scap_angle(t - 0.45, 0.35, 12.0), 0, 0)
    o['scap_R'] = (scap_angle(t - 0.55, 0.35, 12.0), 0, 0)
    o['ear_L'] = (8, 0, 0); o['ear_R'] = (8, 0, 0)


run = dict(name='run', frames=RUN_N, loop=True, tail_lag=(2, 0.9), keys=[(0, {})],
           fn=gait.make_fn(RUN_N, RUN_STRIDE, 0.36, {'HL': 0.0, 'HR': 0.08, 'FL': 0.45, 'FR': 0.55},
                           {'HL': 0.11, 'HR': 0.11, 'FL': 0.14, 'FR': 0.14}, RBASE, run_body))

CLIPS = [walk, run]

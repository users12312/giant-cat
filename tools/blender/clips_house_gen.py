# 집고양이 동작 중 '계산으로 만드는' 짧은 동작: 걷다 멈추기(walk_stop) · 제자리 돌기(turn). clips_house.py 가 부름.
# 원리: 게임이 뿌리를 이 파일이 정한 만큼만 옮긴다(멈춤 = stop_dist(f), 돌기 = turn_angle(f)).
#   디딘 발은 '세상에 박힌 점'을 뿌리 좌표로 옮겨 적으므로(멈춤: y 가 뿌리 이동만큼 뒤로, 돌기: 반대로 회전) 바닥에서 안 미끄러진다.
#   발을 옮겨 디딜 때는 끝 자세(서기)에 딱 맞게 내려놓을 자리를 미리 계산한다.
# 같은 식이 shared/houseMove.ts(stopDist·turnAngle)에 있고 숫자는 shared/rules/house.ts clip.* 와 같아야 한다.
import math
import gait
import clips_b as CB
from clips_a import STAND

# ---- 숫자(shared/rules/house.ts clip 과 같게) ----
STOP_F = 12        # 뿌리가 멈추기까지 프레임(속도가 곧게 줄어듦)
STOP_N = 24        # 멈추기 동작 길이(뒤 프레임은 몸 가라앉히기)
TURN_N = 26        # 돌기 동작 길이
TURN_T0, TURN_T1 = 2, 22   # 뿌리 회전이 시작·끝나는 프레임(사이는 부드러운 곡선)
TURN_S0, TURN_GAP, TURN_SW = 1.0, 2.6, 5.0   # 돌기 걸음: 첫 걸음 시작 · 걸음 사이 · 한 걸음 길이(프레임)
SWING = 8          # 발 하나를 들어 옮기는 프레임

BETA = 0.62
PHASE = {'HL': 0.0, 'FL': 0.25, 'HR': 0.5, 'FR': 0.75}
LIFT = {'HL': 0.06, 'HR': 0.06, 'FL': 0.08, 'FR': 0.08}
BODY_KEYS = ('hips_loc', 'hips', 'spine1', 'spine2', 'chest', 'neck', 'head', 'tail1', 'scap_L', 'scap_R', 'ear_L', 'ear_R')


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def stop_dist(f):
    """멈추기 동안 뿌리가 간 거리(모델 단위). 걷기 속도에서 곧게 줄어 STOP_F 에 멈춤"""
    v0 = CB.WALK_STRIDE / CB.WALK_N
    f = max(0.0, min(f, STOP_F))
    return v0 * (f - f * f / (2 * STOP_F))


def turn_angle(f, total):
    return total * smooth((f - TURN_T0) / (TURN_T1 - TURN_T0))


def walk_leg(k, u):
    x0, y0 = CB.BASE[k]
    return gait.leg_cycle(u, BETA, CB.WALK_STRIDE * BETA, LIFT[k], y0, x0, front=k[0] == 'F')


def lerp(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def body_mix(o, w, e):
    """걷기 몸 채널 w 를 서기(STAND)로 e 만큼 섞어 o 에 넣음"""
    for k in BODY_KEYS:
        a = w.get(k, (0.0, 0.0, 0.0))
        b = STAND.get(k, (0.0,) * len(a))
        o[k] = lerp(a, b, e)


def swing_angles(k, s):
    """들고 옮기는 동안 발목·발가락 각도(걷기 공중 구간과 같은 모양)"""
    flex = math.sin(math.pi * min(1.0, s * 1.25)) if s < 0.8 else 0.0
    if k[0] == 'F':
        return 22 * (1 - smooth(s / 0.25)) * 0.3 + 75 * flex - 8 * smooth((s - 0.7) / 0.3), 35 * flex
    return 28 * (1 - smooth(s / 0.3)) * 0.3 + 30 * flex - 6 * smooth((s - 0.7) / 0.3), 25 * flex


# ======================= 걷다 멈추기 =======================
def walk_stop(name, t0):
    D = stop_dist(STOP_F)
    N = CB.WALK_N
    plan = {}
    for k, ph in PHASE.items():
        u0 = (t0 - ph) % 1.0
        xb, yb = STAND[k][0], STAND[k][1]
        if u0 >= BETA:   # 공중에 있는 발: 걷기대로 내려오되 끝 자리에 맞게 내려놓음
            fl = (1.0 - u0) * N
            land_y = yb - (D - stop_dist(fl))
            plan[k] = ('air', u0, fl, land_y, xb)
        else:            # 디딘 발: 그대로 박혀 있다가 필요하면 걷기 박자에 한 걸음
            (x, y, z), _, _ = walk_leg(k, u0)
            end_y = y + D
            if abs(end_y - yb) < 0.035:
                plan[k] = ('stay', u0, y, x)
            else:
                lift = (BETA - u0) * N
                land = lift + SWING
                plan[k] = ('step', u0, y, x, lift, land, yb - (D - stop_dist(land)), xb)

    def fn(f, out):
        f = max(0.0, min(float(f), STOP_N))
        d = stop_dist(f)
        # 몸: 걷기 박자를 '간 거리'만큼만 진행하며 서기로 섞음
        w = {}
        CB.walk_body((t0 + d / CB.WALK_STRIDE) % 1.0, w)
        body_mix(out, w, smooth(f / 16.0))
        settle = smooth((f - 12) / 10.0)
        for k, p in plan.items():
            if p[0] == 'air':
                _, u0, fl, land_y, xb = p
                if f < fl:
                    (x, y, z), foot, toe = walk_leg(k, u0 + f / N)
                    walk_land = CB.BASE[k][1] - CB.WALK_STRIDE * BETA / 2
                    c = smooth(f / fl)
                    out[k] = (x + (xb - x) * c, y + (land_y - walk_land) * c, z)
                    out[k + '_foot'] = (foot,); out[k + '_toe'] = (toe,)
                else:
                    out[k] = (xb, land_y + d - stop_dist(fl), 0.0)
                    out[k + '_foot'] = (0.0,); out[k + '_toe'] = (0.0,)
            elif p[0] == 'stay':
                _, u0, y, x = p
                out[k] = (x, y + d, 0.0)
                out[k + '_foot'] = (0.0,); out[k + '_toe'] = (0.0,)
            else:
                _, u0, y, x, lift, land, land_y, xb = p
                if f <= lift:
                    yy = y + d
                    s = min(1.0, max(0.0, (yy - CB.BASE[k][1]) / (CB.WALK_STRIDE * BETA) + 0.5))
                    heel = (22 if k[0] == 'F' else 28) * smooth((s - 0.65) / 0.35) * (1 - settle)
                    out[k] = (x, yy, 0.0)
                    out[k + '_foot'] = (heel,); out[k + '_toe'] = (0.0,)
                elif f < land:
                    s = (f - lift) / (land - lift)
                    y_lift = y + stop_dist(lift)
                    out[k] = (x + (xb - x) * smooth(s), y_lift + (land_y - y_lift) * smooth(s), LIFT[k] * 0.8 * math.sin(math.pi * s))
                    foot, toe = swing_angles(k, s)
                    out[k + '_foot'] = (foot,); out[k + '_toe'] = (toe,)
                else:
                    out[k] = (xb, land_y + d - stop_dist(land), 0.0)
                    out[k + '_foot'] = (0.0,); out[k + '_toe'] = (0.0,)

    return dict(name=name, frames=STOP_N + 1, tail_lag=(3, 0.85), keys=[(0, {})], fn=fn)


# ======================= 제자리 돌기 =======================
def _rot(x, y, a):
    c, s = math.cos(a), math.sin(a)
    return x * c - y * s, x * s + y * c


def turn(name, deg, ball):
    """뿌리(모델 원점) 둘레로 deg 도(+ = 왼쪽) 돈다. 발마다 두 걸음(한 걸음에 약 45도):
    도는 쪽 앞발 → 반대 뒷발 → 다른 앞발 → 다른 뒷발 순서를 두 바퀴. 공중에 뜬 발은 늘 둘 이하"""
    L = deg > 0
    order = ['FL', 'HR', 'FR', 'HL'] if L else ['FR', 'HL', 'FL', 'HR']
    total = math.radians(deg)
    th = lambda f: turn_angle(f, total)  # noqa: E731
    wins = {k: [] for k in order}
    for i in range(8):
        st = TURN_S0 + i * TURN_GAP
        wins[order[i % 4]].append((st, st + TURN_SW))
    plants = {}   # 발마다 [디딘 세상 각도...] (걸음 수 + 1)
    for k, ws in wins.items():
        ang = [0.0]
        for i in range(len(ws) - 1):
            ang.append((th(ws[i][1]) + th(ws[i + 1][0])) / 2)   # 다음에 들 때까지 앞뒤로 같은 만큼 비틀리게
        ang.append(total)
        plants[k] = ang
    sgn = 1.0 if L else -1.0

    def fn(f, out):
        f = max(0.0, min(float(f), TURN_N))
        t = th(f)
        e = smooth(f / 6.0) * (1 - smooth((f - (TURN_N - 8)) / 8.0))   # 몸 비틀기 세기(처음에 커졌다 끝에 풀림)
        lead = sgn * e
        # 머리가 먼저 돌고 가슴이 따르고 엉덩이는 늦게(꼬리는 반대로 휙)
        body = {
            'hips_loc': (0.0, 0.0, -0.025 - 0.012 * e), 'hips': (0.0, -6 * lead, 2 * lead),
            'spine1': (0.0, 5 * lead, 0.0), 'spine2': (0.0, 7 * lead, 0.0), 'chest': (0.0, 7 * lead, -2 * lead),
            'neck': (-2 * e, 10 * lead, 0.0), 'head': (-2 * e, 14 * lead - 4 * (1 - e), 0.0),
            'tail1': (-8.0 - 4 * e, -14 * lead, 0.0),
        }
        for k in BODY_KEYS:
            out[k] = body.get(k, STAND.get(k, (0.0, 0.0, 0.0)))
        for k in ('HL', 'HR', 'FL', 'FR'):
            bx, by = ball[k].x + STAND[k][0], ball[k].y + STAND[k][1]
            ws, ang = wins[k], plants[k]
            phi, z, foot, toe = ang[0], 0.0, 0.0, 0.0
            for i, (l0, l1) in enumerate(ws):
                if f >= l1:
                    phi = ang[i + 1]
                elif f > l0:
                    s = (f - l0) / (l1 - l0)
                    phi = ang[i] + (ang[i + 1] - ang[i]) * smooth(s)
                    z = LIFT[k] * 0.75 * math.sin(math.pi * s)
                    foot, toe = swing_angles(k, s)
                    break
                else:
                    break
            x, y = _rot(bx, by, phi - t)   # 세상 각도 phi 에 디딘 점을 지금 뿌리 좌표로
            out[k] = (x - ball[k].x, y - ball[k].y, z)
            out[k + '_foot'] = (foot,); out[k + '_toe'] = (toe,)

    return dict(name=name, frames=TURN_N + 1, tail_lag=(3, 0.85), keys=[(0, {})], fn=fn)

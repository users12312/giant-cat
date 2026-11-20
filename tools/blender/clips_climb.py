# 커튼 오르기 동작(집고양이): climb_curtain(오르는 고리) · climb_hang(매달려 멈춤: 숨 쉬기·두리번)
# 참고(보기만, 커밋 안 함 → 참고그림/climb/, 출처 docs/출처.md): Commons 'Cat climbing tree, Uchimaki Park'(옆에서 본 한가운데 자세),
#   'Ginger cat climbing a tree' · Amritsar 연속 사진 등. 실제 고양이 나무·기둥 오르기 = 뛰어오르는 걸음(bound):
#   · 뒷다리 둘이 거의 함께 밀어 몸을 위로 밀어 올리고(이때 앞발이 번갈아 위로 뻗어 발톱을 검)
#   · 앞발이 버티는 동안 등을 둥글게 말며 뒷발을 배 밑으로 끌어올림(다시 밀 준비)
#   · 몸은 세로로 커튼에 붙고(가슴·배가 면 쪽), 머리는 위를 보며 조금 뒤로 젖힘, 꼬리는 아래로 늘어져 좌우로 균형
# 제자리 동작: 뿌리(모델 원점)는 그대로이고 디딘 발이 아래로 미끄러진다(러닝머신 방식). 게임은 뿌리를 위로 CLIMB_SPEED 로 올린다.
# 좌표: 모델 공간(블렌더, 위 +z, 고양이 앞 = -y). 커튼 면 = y = PLANE_Y(고양이 앞쪽) 세로 면.
# 박자·거리는 lab/catmove/catClipView.ts 와 shared/rules/house.ts(고양이 담당)가 쓴다: frames 20(30fps) · 한 바퀴 STRIDE 단위.
import math
from mathutils import Vector

HIP = Vector((-0.006, 0.335, 0.769))   # 엉덩이 회전 중심(clips_house 와 같음)
BALL = {'HL': Vector((0.154, 0.485, 0.039)), 'HR': Vector((-0.196, 0.355, 0.039)),
        'FL': Vector((0.144, -0.395, 0.019)), 'FR': Vector((-0.106, -0.415, 0.019))}
PLANE_Y = -0.06      # 커튼 면(모델 단위). 발볼이 이 면에 닿음
CLIMB_N = 20         # 한 바퀴 프레임(0.667초)
STRIDE = 0.42        # 한 바퀴에 오르는 거리(모델 단위) → 오르는 빠르기 = STRIDE / (CLIMB_N/30)
PITCH = -88          # 몸을 세움(코가 위로, -90 = 완전 세로)
HUG = -0.05          # 엉덩이를 커튼 쪽으로(몸 전체가 면에 붙게, 모델 단위)
X = {'HL': 0.12, 'HR': -0.13, 'FL': 0.11, 'FR': -0.10}   # 발 좌우 자리
FOOT = {'H': -40.0, 'F': -165.0}  # 발 뼈 방향(옆 축 회전, 도): 뒷발 = 발목이 몸 쪽 위로 · 앞발 = 손목 아래, 발이 위를 향함
TOE = {'H': 70.0, 'F': -90.0}    # 발가락: 뒷발은 아래로(발톱을 박고 밂) · 앞발은 위로(발톱을 걺)


def _s(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def _at(key, x, y, z):
    b = BALL[key]
    return (round(x - b.x, 4), round(y - b.y, 4), round(z - b.z, 4))


def _leg(u, beta, top, x, key, lift, reach_bias=0.0):
    """u: 이 다리 위상(0 = 발이 막 걸림). stance: 면에 붙어 아래로(top → top - STRIDE·beta). swing: 면에서 떼고 위로"""
    u %= 1.0
    drop = STRIDE * beta
    if u < beta:
        s = u / beta
        z = top - drop * s
        y = PLANE_Y
        hook = 1.0 - _s(s / 0.15)            # 걸 때 발끝을 살짝 세워 발톱을 박음
        foot = FOOT[key[0]] - 12 * hook + 10 * _s((s - 0.75) / 0.25)  # 밀어낼 때 발끝으로
    else:
        s = (u - beta) / (1 - beta)
        e = _s(s)
        z = top - drop + drop * e + reach_bias * math.sin(math.pi * s)
        y = PLANE_Y + lift * math.sin(math.pi * min(1.0, s * 1.1))   # 면에서 떼어 몸 쪽으로 끌어올림
        foot = FOOT[key[0]] + 35 * math.sin(math.pi * s)              # 들 때 발목·손목을 접음
    return _at(key, x, y, z), foot


def climb_fn(f, out):
    u = (f % CLIMB_N) / CLIMB_N
    # 뒷다리: 거의 함께 밂(왼쪽이 조금 먼저). 디딤 0~0.56 동안 밀고, 나머지에 배 밑으로 끌어올림
    for key, ph in (('HL', 0.0), ('HR', 0.04)):
        p, ft = _leg(u - ph, 0.56, 0.60, X[key], key, 0.10)
        out[key] = p; out[key + '_foot'] = (ft,); out[key + '_toe'] = (TOE['H'],)
    # 앞다리: 뒷다리가 미는 동안 번갈아 위로 뻗어 발톱을 걸고(높이 뻗어 오버슈트), 뒷다리를 끌어올리는 동안 버팀
    for key, ph in (('FL', 0.62), ('FR', 0.80)):
        p, ft = _leg(u - ph, 0.66, 1.98, X[key], key, 0.07, reach_bias=0.05)
        out[key] = p; out[key + '_foot'] = (ft,)
        out[key + '_toe'] = (TOE['F'],)
    push = math.sin(2 * math.pi * (u - 0.05))            # +: 뒷다리가 미는 중(몸이 위로 솟음)
    gather = _s((u - 0.56) / 0.25) * (1 - _s((u - 0.88) / 0.12))  # 뒷발 끌어올리는 동안 등 둥글게
    out['hips_loc'] = (0.0, HUG + 0.05 * gather, 0.035 * push)  # 등을 말 때 엉덩이가 면에서 조금 떨어짐
    sway = math.sin(2 * math.pi * (u - 0.62))            # 앞발 번갈아 → 몸이 좌우로 조금 비틀림
    out['hips'] = (PITCH - 5 * gather, 0.0, 3.5 * sway)
    out['spine1'] = (6 * gather - 3 * push, 0, -2 * sway)
    out['spine2'] = (5 * gather - 2 * push, 0, -1.5 * sway)
    out['chest'] = (-4 + 3 * gather, 2 * sway, 0)
    out['neck'] = (14 - 4 * gather, -3 * sway, 0)        # 머리를 위로·조금 뒤로
    out['head'] = (12 + 3 * push, 4 * sway, 0)
    out['ear_L'] = (8, 0, 0); out['ear_R'] = (8, 0, 0)
    out['tail1'] = (14 + 6 * gather, 14 * math.sin(2 * math.pi * (u - 0.2)), 0)   # 아래로 늘어져 좌우로 균형


climb_curtain = dict(name='climb_curtain', frames=CLIMB_N, loop=True, tail_lag=(2, 0.85), keys=[(0, {})], fn=climb_fn)

HANG_N = 96   # 3.2초


def hang_fn(f, out):
    t = f / HANG_N
    br = math.sin(2 * math.pi * t * 3)          # 숨(한 고리에 세 번)
    look = math.sin(2 * math.pi * t)            # 두리번: 왼쪽 → 오른쪽
    up = math.sin(2 * math.pi * (t - 0.15)) ** 2
    for key, top in (('HL', 0.52), ('HR', 0.49)):
        p, ft = _leg(0.0, 0.56, top, X[key], key, 0.0)
        out[key] = p; out[key + '_foot'] = (ft,); out[key + '_toe'] = (TOE['H'],)
    for key, top in (('FL', 1.86), ('FR', 1.80)):
        p, ft = _leg(0.0, 0.66, top, X[key], key, 0.0)
        out[key] = p; out[key + '_foot'] = (ft,); out[key + '_toe'] = (TOE['F'],)
    out['hips_loc'] = (0.0, HUG + 0.01, 0.006 * br)
    out['hips'] = (PITCH - 3, 0.0, 0.0)
    out['spine1'] = (6 + 1.2 * br, 0, 0); out['spine2'] = (5 + br, 0, 0)
    out['chest'] = (-2 + 1.5 * br, 0, 0)
    out['neck'] = (16 + 6 * up, 22 * look, 0)          # 고개를 돌려 아래·옆을 봄
    out['head'] = (8 - 10 * up, 18 * look, 6 * look)
    out['ear_L'] = (6 - 10 * max(0, look), 0, 0); out['ear_R'] = (6 + 10 * min(0, look), 0, 0)
    out['tail1'] = (18, 10 * math.sin(2 * math.pi * t * 2), 0)


climb_hang = dict(name='climb_hang', frames=HANG_N, loop=True, tail_lag=(4, 0.85), keys=[(0, {})], fn=hang_fn)

CLIPS = [climb_curtain, climb_hang]

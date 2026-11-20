# 집고양이 말썽 동작(0단계): 점프 3개(jump_takeoff·jump_air·jump_land) + 앞발로 쳐내기(paw_swipe). 숫자 점검 clips_house_check.py
# 참고: Muybridge Animal Locomotion 716·719·720(고양이 걷기→질주·질주, 1887) · Marey 떨어지는 고양이(1894) — docs/출처.md
#  · 도약: 목표를 올려다보며 웅크림 → 뒷발 번갈아 디딤(씰룩) → 잠깐 멈춤 → 앞이 먼저 뜨고 뒷다리가 0.1초 남짓에 확 펴짐
#  · 공중: 앞다리를 목표 쪽으로 뻗고 뒷다리는 끌리다가 배 밑으로 접음, 몸은 머리 든 자세 → 수평 → 살짝 숙임
#  · 착지: 앞발 둘이 먼저 닿아 팔꿈치로 받고, 뒷발이 바로 뒤에 내려 몸 전체가 낮게 눌렸다 일어섬. 꼬리는 반대로 올라가 균형
#  · 몸 높이·앞뒤 이동은 게임이 궤적으로 정함(뿌리 = 착지 뒤 서 있을 바닥 자리). 동작은 제자리 자세만.
# 다리는 모두 'world'(모델 공간) 값이다. 이어지는 클립(도약 끝 = 공중 처음, 공중 끝 = 착지 처음)은 같은 사전을 써서 딱 맞는다.
# 게임 쪽 박자(프레임)는 lab/catmove/catClips.ts 와 같아야 한다.
import math
from mathutils import Vector, Quaternion
from clips_a import P, STAND

HIP = Vector((-0.006, 0.335, 0.769))   # 엉덩이 회전 중심(hips 머리, 이동 뒤 좌표)
BALL = {'HL': Vector((0.154, 0.485, 0.039)), 'HR': Vector((-0.196, 0.355, 0.039)),
        'FL': Vector((0.144, -0.395, 0.019)), 'FR': Vector((-0.106, -0.415, 0.019))}


def _q(p, y=0.0, r=0.0):
    return (Quaternion((0, 0, 1), math.radians(y)) @ Quaternion((1, 0, 0), math.radians(p))
            @ Quaternion((0, 1, 0), math.radians(r)))


def legs(hips_loc, hips, **offs):
    """몸에 붙은 다리 점: 쉼 자세 발볼 + off(몸 기준)를 엉덩이 회전·이동으로 옮겨 채널 값(쉼 발볼에서의 차이)으로"""
    out = {}
    for k, off in offs.items():
        w = _q(*hips) @ (BALL[k] + Vector(off) - HIP) + HIP + Vector(hips_loc)
        out[k] = tuple(round(v, 4) for v in (w - BALL[k]))
    return out


def at(key, y, z, x=0.0):
    """발볼을 모델 공간 (y, z) 에 두는 채널 값(x 는 쉼 자세에서의 차이)"""
    return (x, round(y - BALL[key].y, 4), round(z - BALL[key].z, 4))


def ahead(pose, frame, **delta):
    """범위 밖 '보이지 않는 열쇠': 끝(또는 처음) 속도가 줄지 않게 Catmull-Rom 접선만 정함"""
    out = dict(pose)
    for k, d in delta.items():
        v = out.get(k, (0.0,) * len(d))
        out[k] = tuple(a + b for a, b in zip(v, d))
    return (frame, out)


# ======================= 도약 jump_takeoff (33프레임 = 1.1초, 마지막 프레임 32 = 뒷발끝이 땅을 떠남) =======================
SH = {'HL': STAND['HL'], 'HR': STAND['HR'], 'FL': STAND['FL'], 'FR': STAND['FR']}  # 디딘 발 자리(서기와 같게)
CROUCH = P(STAND, hips_loc=(0.0, 0.05, -0.20), hips=(-12, 0, 0), spine1=(4, 0, 0), spine2=(4, 0, 0), chest=(-2, 0, 0),
           neck=(-16, 0, 0), head=(-14, 0, 0), ear_L=(10, 0, 0), ear_R=(10, 0, 0),
           HL_foot=(-48,), HR_foot=(-48,), FL_foot=(8,), FR_foot=(8,),
           tail1=(-16, 0, 0), tail2=(-4, 0, 0), tail3=(2, 0, 0), tail4=(6, 0, 0), tail5=(4, 0, 0), **SH)
PRE = P(CROUCH, hips_loc=(0.0, 0.07, -0.25), hips=(-13, 0, 0), spine1=(6, 0, 0), spine2=(5, 0, 0),
        neck=(-15, 0, 0), head=(-13, 0, 0), HL_foot=(-58,), HR_foot=(-58,), tail1=(-20, 0, 0), tail4=(2, 0, 0))
# 앞이 뜨는 순간: 엉덩이는 아직 낮고, 가슴이 들리며 앞발이 바닥을 떠남
LIFT = P(PRE, hips_loc=(0.0, 0.03, -0.20), hips=(-24, 0, 0), spine1=(-2, 0, 0), spine2=(-3, 0, 0), chest=(-4, 0, 0),
         neck=(-4, 0, 0), head=(-2, 0, 0), HL_foot=(-34,), HR_foot=(-34,), FL_foot=(85,), FR_foot=(75,), FL_toe=(35,), FR_toe=(30,),
         FL=at('FL', -0.42, 0.30), FR=at('FR', -0.44, 0.26),
         tail1=(-26, 0, 0), tail2=(-2, 0, 0), tail4=(0, 0, 0), tail5=(0, 0, 0))
# 떠나는 순간: 몸 쭉, 뒷다리 다 펴고 발끝으로 밀어냄, 앞다리는 목표 쪽으로 뻗기 시작
GO = P(LIFT, hips_loc=(0.0, -0.08, 0.06), hips=(-38, 0, 0), spine1=(-5, 0, 0), spine2=(-5, 0, 0), chest=(-3, 0, 0),
       neck=(10, 0, 0), head=(12, 0, 0), ear_L=(4, 0, 0), ear_R=(4, 0, 0),
       HL_foot=(62,), HR_foot=(62,), FL_foot=(105,), FR_foot=(110,), FL_toe=(40,), FR_toe=(40,),
       FL=at('FL', -0.58, 0.90), FR=at('FR', -0.56, 0.86),   # 앞발은 턱 밑으로 접어 붙임
       tail1=(-34, 0, 0), tail2=(-6, 0, 0), tail3=(-2, 0, 0), tail4=(4, 0, 0), tail5=(8, 0, 0),
       HL=SH['HL'], HR=SH['HR'])  # 뒷발끝은 아직 땅에


def _tread(side, lift):
    k = 'H' + side
    return {k: (SH[k][0], SH[k][1], lift), k + '_foot': (-34.0 if lift else -48.0,)}


jump_takeoff = dict(name='jump_takeoff', frames=33, tail_lag=(2, 0.85), keys=[
    (0, STAND),
    (4, P(STAND, hips_loc=(0, 0.02, -0.08), hips=(-4, 0, 0), neck=(-10, 0, 0), head=(-10, 0, 0), ear_L=(8, 0, 0), ear_R=(8, 0, 0),
          HL_foot=(-18,), HR_foot=(-18,), tail1=(-12, 0, 0))),
    (9, CROUCH),
    # 엉덩이 씰룩: 뒷발을 번갈아 살짝 디디며 좌우로 무게를 옮김
    (12, P(CROUCH, hips_loc=(0.02, 0.05, -0.205), hips=(-12, 3, 2), **_tread('R', 0.045), tail5=(4, 12, 0))),
    (15, P(CROUCH, hips_loc=(0.004, 0.055, -0.21), tail5=(4, -8, 0))),
    (18, P(CROUCH, hips_loc=(-0.018, 0.055, -0.215), hips=(-12, -3, -2), **_tread('L', 0.045), tail5=(4, 10, 0))),
    (21, P(CROUCH, hips_loc=(0.0, 0.06, -0.225), hips=(-12, 0, 0), tail5=(4, -4, 0))),
    (24, PRE),
    (26, P(PRE, hips_loc=(0.0, 0.075, -0.26))),   # 터지기 직전 멈칫
    (29, LIFT),
    (32, GO),
    ahead(GO, 35, hips_loc=(0.0, -0.06, 0.12), hips=(-8, 0, 0)),
])

# ======================= 공중 jump_air (25프레임, 게임이 체공 시간에 맞춰 늘이고 줄임. 끝에 멈춰 있음) =======================
A1 = ((0.0, -0.06, 0.08), (-30, 0, 0))
AIR1 = P(GO, hips_loc=A1[0], hips=A1[1], spine1=(-5, 0, 0), spine2=(-5, 0, 0), chest=(-4, 0, 0), neck=(8, 0, 0), head=(14, 0, 0),
         FL_foot=(45,), FR_foot=(52,), FL_toe=(12,), FR_toe=(14,), HL_foot=(70,), HR_foot=(72,), HL_toe=(40,), HR_toe=(40,),
         FL=at('FL', -0.64, 1.10), FR=at('FR', -0.62, 1.10),   # 앞다리를 위로 뻗음(가장자리를 넘을 때까지 앞으로는 덜)
         tail1=(-30, 0, 0), tail2=(-4, 0, 0), tail3=(0, 0, 0), tail4=(2, 0, 0), tail5=(4, 0, 0),
         **legs(*A1, HL=(0.0, 0.26, 0.08), HR=(0.0, 0.24, 0.08)))
A2 = ((0.0, 0.04, 0.08), (-10, 0, 0))
AIR2 = P(AIR1, hips_loc=A2[0], hips=A2[1], spine1=(0, 0, 0), spine2=(0, 0, 0), chest=(0, 0, 0), neck=(10, 0, 0), head=(16, 0, 0),
         FL_foot=(10,), FR_foot=(14,), FL_toe=(0,), FR_toe=(0,), HL_foot=(30,), HR_foot=(34,), HL_toe=(20,), HR_toe=(20,),
         FL=at('FL', -0.84, 0.36), FR=at('FR', -0.81, 0.40),
         tail1=(-14, 0, 0), tail2=(0, 0, 0), tail3=(4, 0, 0), tail4=(6, 0, 0), tail5=(6, 0, 0),
         **legs(*A2, HL=(0.0, 0.04, 0.20), HR=(0.0, 0.02, 0.20)))
AIR3 = P(AIR2, hips_loc=(0.0, 0.14, 0.09), hips=(3, 0, 0), spine1=(4, 0, 0), spine2=(4, 0, 0), chest=(2, 0, 0), neck=(10, 0, 0),
         head=(10, 0, 0), FL_foot=(-2,), FR_foot=(0,), HL_foot=(-4,), HR_foot=(-4,), HL_toe=(8,), HR_toe=(8,),
         ear_L=(-2, 0, 0), ear_R=(-2, 0, 0),
         FL=at('FL', -0.74, 0.07), FR=at('FR', -0.75, 0.09), HL=at('HL', 0.44, 0.30), HR=at('HR', 0.38, 0.30),
         tail1=(4, 0, 0), tail2=(6, 0, 0), tail3=(8, 0, 0), tail4=(10, 0, 0), tail5=(8, 0, 0))
# 착지 직전: 앞발끝 = 뿌리 높이·서기 자리, 몸은 뒤에 남아 있고 뒷발은 내려올 자리 위
LANDREADY = P(AIR3, hips_loc=(0.0, 0.15, 0.09), hips=(9, 0, 0), spine1=(4, 0, 0), spine2=(4, 0, 0), chest=(2, 0, 0),
              neck=(6, 0, 0), head=(4, 0, 0),
              FL=SH['FL'], FR=SH['FR'], FL_foot=(-8,), FR_foot=(-8,), FL_toe=(-8,), FR_toe=(-8,),
              HL=at('HL', 0.40, 0.22), HR=at('HR', 0.34, 0.22), HL_foot=(-10,), HR_foot=(-10,),
              tail1=(12, 0, 0), tail2=(8, 0, 0), tail3=(8, 0, 0), tail4=(10, 0, 0), tail5=(10, 0, 0))
jump_air = dict(name='jump_air', frames=25, keys=[
    (0, GO), (5, AIR1), (12, AIR2), (19, AIR3), (24, LANDREADY),
    ahead(LANDREADY, 27, FL=(0.0, 0.22, -0.03), FR=(0.0, 0.22, -0.03), hips_loc=(0.0, -0.05, -0.06),
          HL=(0.0, 0.0, -0.08), HR=(0.0, 0.0, -0.08)),  # 앞발을 뒤로 끌어당기며 닿게(뿌리는 앞으로 가므로 세상에서는 거의 제자리)
])

# ======================= 착지 jump_land (32프레임) =======================
ABSORB = P(LANDREADY, hips_loc=(0.0, 0.02, -0.05), hips=(13, 0, 0), spine1=(5, 0, 0), spine2=(4, 0, 0), chest=(3, 0, 0),
           neck=(-14, 0, 0), head=(-8, 0, 0), FL_foot=(-14,), FR_foot=(-14,), FL_toe=(0,), FR_toe=(0,),
           ear_L=(-6, 0, 0), ear_R=(-6, 0, 0), HL=at('HL', 0.40, 0.09), HR=at('HR', 0.34, 0.07),
           tail1=(24, 0, 0), tail2=(10, 0, 0), tail3=(8, 0, 0), tail4=(6, 0, 0), tail5=(4, 0, 0))
DOWN = P(ABSORB, hips_loc=(0.0, 0.035, -0.16), hips=(5, 0, 0), spine1=(3, 0, 0), spine2=(3, 0, 0), chest=(2, 0, 0),
         neck=(-18, 0, 0), head=(-6, 0, 0), HL=at('HL', 0.40, 0.039), HR=at('HR', 0.34, 0.039), HL_foot=(-38,), HR_foot=(-38,),
         HL_toe=(0,), HR_toe=(0,), FL_foot=(-8,), FR_foot=(-8,), ear_L=(0, 0, 0), ear_R=(0, 0, 0),
         tail1=(26, 0, 0), tail2=(8, 0, 0), tail3=(6, 0, 0), tail4=(4, 0, 0), tail5=(0, 0, 0))
jump_land = dict(name='jump_land', frames=32, tail_lag=(3, 0.85), keys=[
    ahead(LANDREADY, -3, hips_loc=(0.0, 0.12, 0.10), HL=(0.0, 0.0, 0.08), HR=(0.0, 0.0, 0.08)),
    (0, LANDREADY),
    (3, ABSORB),
    (6, P(DOWN, hips_loc=(0.0, -0.005, -0.13), hips=(9, 0, 0))),
    (9, DOWN),
    (14, P(DOWN, hips_loc=(0.0, 0.01, -0.10), hips=(1, 0, 0), neck=(-8, 0, 0), head=(-2, 0, 0), HL_foot=(-26,), HR_foot=(-22,),
           tail1=(14, 0, 0), tail2=(4, 0, 0))),
    # 오른뒷발이 한 걸음 뒤로(제자리 찾기), 이어서 왼뒷발이 살짝
    (16, P(STAND, hips_loc=(0.0, 0.0, -0.07), HL=DOWN['HL'], HL_foot=(-20,), HR=at('HR', 0.38, 0.10), HR_foot=(20,),
           tail1=(6, 0, 0), neck=(-2, 0, 0))),
    (18, P(STAND, hips_loc=(0.0, 0.0, -0.055), HL=DOWN['HL'], HL_foot=(-16,), HR=at('HR', 0.43, 0.065), HR_foot=(4,), tail1=(4, 0, 0))),
    (20, P(STAND, hips_loc=(0.0, 0.0, -0.045), HL=DOWN['HL'], HL_foot=(-12,), HR_foot=(-6,), tail1=(2, 0, 0))),
    (22, P(STAND, hips_loc=(0.0, 0.0, -0.04), HL=at('HL', 0.42, 0.09), HL_foot=(14,), tail1=(-2, 0, 0))),
    (24, P(STAND, hips_loc=(0.0, 0.0, -0.03), HL=at('HL', 0.43, 0.06), HL_foot=(4,), tail1=(-4, 0, 0))),
    (26, P(STAND, hips_loc=(0.0, 0.0, -0.025), tail1=(-6, 0, 0))),
    (31, STAND),
])

# ======================= 앞발로 쳐내기 paw_swipe (130프레임 = 4.3초) =======================
# 물건(컵)은 고양이 왼쪽 앞, 모델 공간 중심 CUP=(0.42, -0.60), 반지름 0.117 (lab/catmove 의 CUP_LOCAL 과 같게).
# 앞발 공(발볼, 반지름 약 0.047)은 컵 오른쪽 옆(같은 y)에 닿아 +x(고양이 왼쪽)로 민다.
# 톡(시험) → 내려놓고 갸웃 → 톡(조금 세게) → 들고 겨눔 → 옆으로 쓱 밀기 → 떨어지는 것을 고개로 따라봄 → 돌아옴
# 오른앞·뒷발 둘은 서기 자리에 디딘 채, 몸무게를 오른쪽 뒤로 옮겨 왼앞발을 자유롭게 한다.
CUP = (0.42, -0.60)


def paw(dx, z, dy=0.0):
    """컵 오른쪽 옆에서 dx 만큼(+ = 컵 쪽) 떨어진 앞발 공 자리"""
    return at('FL', CUP[1] + dy, z, CUP[0] - 0.164 + dx - BALL['FL'].x)


SW = P(STAND, hips_loc=(-0.025, 0.03, -0.045), hips=(1, 2, -2), spine1=(1, 3, 0), spine2=(1, 4, 0), chest=(2, 4, -2),
       neck=(14, 12, 0), head=(14, 10, 4), ear_L=(10, 0, 0), ear_R=(10, 0, 0),
       tail1=(-10, -6, 0), tail2=(-2, -4, 0), tail3=(2, 0, 0), tail4=(4, 0, 0), tail5=(4, 0, 0))
PAW_UP = dict(FL_foot=(65,), FL_toe=(30,))      # 손목을 접어 앞발을 오므림
PAW_OUT = dict(FL_foot=(8,), FL_toe=(-6,))      # 손목을 펴서 발바닥으로 댐
PUSH = P(SW, hips_loc=(0.03, 0.0, -0.06), hips=(2, 3, 2), spine1=(2, 5, 0), spine2=(2, 6, 0), chest=(4, 8, 4),
         neck=(14, 18, 0), head=(14, 14, 6), tail1=(-6, 8, 0), tail2=(0, 6, 0))
# 떨어진 것 내려다보기: 몸을 왼쪽으로 기울이고 목을 왼쪽으로 길게 빼서 가장자리 너머를 봄(얼굴을 식탁에 박지 않게)
PEEK = P(PUSH, hips_loc=(0.05, 0.0, -0.06), hips=(2, 4, 4), chest=(6, 10, 8), neck=(12, 36, -6), head=(30, 22, 12),
         ear_L=(14, 0, 0), ear_R=(14, 0, 0))
paw_swipe = dict(name='paw_swipe', frames=130, tail_lag=(4, 0.85), keys=[
    (0, STAND),
    (10, SW),
    (12, P(SW, FL=at('FL', -0.45, 0.06, 0.01), FL_foot=(40,), FL_toe=(15,))),
    (14, P(SW, FL=paw(-0.10, 0.10, 0.10), **PAW_UP)),
    (18, P(SW, FL=paw(-0.05, 0.17, 0.02), FL_foot=(30,), FL_toe=(10,), head=(16, 12, 4))),
    (20, P(SW, FL=paw(0.004, 0.13, 0.02), **PAW_OUT)),                              # 톡 1 (살짝 닿음)
    (23, P(SW, FL=paw(-0.07, 0.15, 0.06), **PAW_UP, ear_L=(4, 0, 0))),
    (28, P(SW, FL=at('FL', -0.47, 0.019, 0.03), FL_foot=(0,), FL_toe=(0,))),           # 내려놓음
    (34, P(SW, head=(14, 12, 12), neck=(12, 12, 2), FL=at('FL', -0.47, 0.019, 0.03), ear_R=(4, 0, -6))),  # 갸웃
    (40, P(SW, head=(16, 10, 0), FL=at('FL', -0.47, 0.019, 0.03))),
    (43, P(SW, FL=paw(-0.10, 0.11, 0.09), **PAW_UP)),
    (47, P(SW, FL=paw(-0.04, 0.17, 0.0), FL_foot=(30,), FL_toe=(10,))),
    (49, P(SW, FL=paw(0.012, 0.14, 0.0), **PAW_OUT, hips_loc=(-0.02, 0.025, -0.05))),  # 톡 2 (조금 더 깊게)
    (52, P(SW, FL=paw(-0.06, 0.16, 0.04), **PAW_UP)),
    (58, P(SW, FL=paw(-0.07, 0.15, 0.03), FL_foot=(55,), FL_toe=(25,), head=(18, 14, 0))),           # 들고 겨눔
    (63, P(SW, FL=paw(-0.04, 0.11, 0.0), FL_foot=(20,), FL_toe=(4,), hips_loc=(-0.01, 0.02, -0.055))),
    (67, P(PUSH, hips_loc=(0.0, 0.01, -0.055), FL=paw(0.005, 0.10, 0.0), **PAW_OUT)),                 # 닿음
    (73, P(PUSH, hips_loc=(0.015, 0.005, -0.06), FL=paw(0.12, 0.10, -0.01), FL_foot=(6,), FL_toe=(-8,))),
    (79, P(PUSH, FL=paw(0.30, 0.10, -0.02), FL_foot=(4,), FL_toe=(-10,), neck=(14, 24, 0), head=(18, 16, 6))),  # 쓱 다 밂
    (84, P(PUSH, FL=paw(0.31, 0.11, -0.02), FL_foot=(10,), neck=(12, 30, -4), head=(24, 18, 10))),
    (92, P(PEEK, FL=paw(0.16, 0.14, 0.04), **PAW_UP)),
    (96, P(PEEK, FL=at('FL', -0.50, 0.06, 0.10), FL_foot=(10,), FL_toe=(4,))),
    (99, P(PEEK, FL=at('FL', -0.50, 0.019, 0.10), FL_foot=(0,), FL_toe=(0,))),
    (110, P(PEEK, FL=at('FL', -0.50, 0.019, 0.10), FL_foot=(0,), FL_toe=(0,), head=(28, 24, 6), tail1=(-8, 10, 0))),
    (117, P(SW, FL=at('FL', -0.49, 0.10, 0.06), FL_foot=(30,), FL_toe=(10,), neck=(10, 8, 0), head=(6, 4, 0))),
    (124, P(STAND, hips_loc=(0, 0.0, -0.03))),
    (130, STAND),
])


# ======================= 걷다 멈추기 walk_stop_a·walk_stop_b · 제자리 돌기 turn_l·turn_r (11-19 보탬) =======================
# 게임이 뿌리를 동작이 정한 만큼만 옮긴다(멈출 때 거리 stop_dist, 돌 때 각도 turn_angle) → 디딘 발이 바닥에 그대로 붙어 있다.
# 같은 식이 shared/houseMove.ts 에 있다(숫자는 shared/rules/house.ts clip.*). 하나를 고치면 둘 다 고친다.
from clips_house_gen import walk_stop, turn  # noqa: E402

walk_stop_a = walk_stop('walk_stop_a', 0.0)   # 걷기 위상 0(왼뒷발이 막 디딤)에서 들어옴
walk_stop_b = walk_stop('walk_stop_b', 0.5)   # 걷기 위상 0.5(오른뒷발이 막 디딤)
turn_l = turn('turn_l', 90.0, BALL)            # 제자리에서 왼쪽으로 90도
turn_r = turn('turn_r', -90.0, BALL)

CLIPS = [jump_takeoff, jump_air, jump_land, paw_swipe, walk_stop_a, walk_stop_b, turn_l, turn_r]

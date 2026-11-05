# 자세 전환·생활 동작(열쇠 자세 보간). 다리 공간: 기본 'world'(바닥에 고정), 'body'(몸을 따라감)
from clips_a import P, STAND, SIT, SEAT, LOAF

BODY4 = {'HL': 'body', 'HR': 'body', 'FL': 'body', 'FR': 'body'}

# ---------- 자기: 도넛처럼 동그랗게 말아 잠 (참고: 참고영상/curl-1·2). 몸을 왼쪽으로 살짝 눕히고 오른쪽(배 쪽)으로 C자로 굽힘 ----------
SLEEP = dict(
    hips_loc=(0.0, 0.0, -0.40), hips=(2, 58, 22),
    spine1=(3, -40, 0), spine2=(4, -42, 0), chest=(3, -38, 0),
    neck=(30, -50, -6), head=(26, -34, -16), ear_L=(-8, 0, 14), ear_R=(-8, 0, -14),
    FL=(-0.06, 0.10, 0.39), FR=(0.02, 0.08, 0.39), FL_foot=(110,), FR_foot=(110,), FL_toe=(40,), FR_toe=(40,),
    FL_splay=(45,), FR_splay=(-45,),
    HL=(-0.28, -0.50, 0.40), HR=(-0.30, -0.42, 0.40), HL_foot=(-70,), HR_foot=(-70,), HL_splay=(-35,), HR_splay=(5,),
    tail1=(-22, -35, 0), tail2=(-8, -45, 0), tail3=(-6, -50, 0), tail4=(-50, -40, 0), tail5=(-60, -30, 0),
    tailwrap=(1.0,),
)
sleep = dict(name='sleep', frames=150, loop=True, space=BODY4, eyes=1.0, wrap={'dir': -1, 'shrink': 1.15, 'z': 0.09}, keys=[
    (0, SLEEP),
    (75, P(SLEEP, hips_loc=(0.0, 0.0, -0.395), chest=(4, -38, 0), neck=(29, -50, -6))),
])

# ---------- 옆으로 누워 배 보이기: 오른쪽으로 눕고 배가 위(+x) ----------
SIDE = dict(  # 참고: curl-3 — 반쯤 옆으로, 뒷다리는 앞으로 접고, 꼬리는 엉덩이 위로 말아 올림
    hips_loc=(0.0, 0.0, -0.40), hips=(0, 0, -58), spine1=(5, 6, 0), spine2=(5, 6, 0), chest=(3, 4, 0),
    neck=(10, -6, 34), head=(8, -4, 22), ear_L=(-6, 0, 10), ear_R=(-6, 0, -10),
    HL=(0.05, -0.30, 0.30), HR=(0.0, -0.24, 0.30), HL_foot=(-60,), HR_foot=(-55,), HL_toe=(10,), HR_toe=(10,),
    HL_splay=(-10,), HR_splay=(10,),
    FL=(0.0, 0.04, 0.34), FR=(-0.02, 0.0, 0.31), FL_foot=(95,), FR_foot=(70,), FL_toe=(30,), FR_toe=(20,),
    tail1=(25, -20, 0), tail2=(10, -40, 0), tail3=(0, -45, 0), tail4=(-20, -40, 0), tail5=(-30, -30, 0),
)
lie_side_belly = dict(name='lie_side_belly', frames=180, loop=True, space=BODY4, eyes=1.0, keys=[
    (0, SIDE),
    (45, P(SIDE, chest=(6.5, 0, 0), hips_loc=(0.0, 0.0, -0.468))),
    (90, P(SIDE, tail5=(-30, -10, 0))),
    (100, P(SIDE, tail5=(-30, -40, 0))),
    (135, P(SIDE, chest=(6.5, 0, 0), hips_loc=(0.0, 0.0, -0.468))),
])

# ---------- 서기 ↔ 앉기 (앞발은 살짝 들어 뒤로 한 걸음) ----------
stand_to_sit = dict(name='stand_to_sit', frames=36, pivot=SEAT, interp='ease', keys=[
    (0, STAND),
    (9, P(STAND, hips_loc=(0, 0.0, -0.07), hips=(-8, 0, 0), head=(4, -4, 0))),
    (19, P(SIT, hips_loc=(0, 0.0, -0.22), hips=(-28, 0, 0), spine1=(8, 0, 0), spine2=(8, 0, 0), chest=(6, 0, 0),
           head=(12, -4, 0), HL=(0.0, -0.14, 0.02), HR=(0.03, -0.04, 0.02), HL_foot=(-45,), HR_foot=(-45,),
           FL=(-0.02, 0.08, 0.05), FR=(0.02, 0.06, 0.0))),
    (29, P(SIT, hips_loc=(0, 0.0, -0.335), FR=(0.03, 0.17, 0.0))),
    (36, SIT),
])
sit_to_stand = dict(name='sit_to_stand', frames=30, pivot=SEAT, interp='ease', keys=[
    (0, SIT),
    (9, P(SIT, hips_loc=(0, 0.0, -0.26), hips=(-34, 0, 0), FL=(-0.02, 0.06, 0.05))),
    (18, P(STAND, hips_loc=(0, 0.0, -0.08), hips=(-10, 0, 0), spine1=(3, 0, 0), HL=(0.0, -0.08, 0.03),
           HL_foot=(-15,), HR_foot=(-15,), FR=(0.0, 0.02, 0.04))),
    (30, STAND),
])

# ---------- 서기 ↔ 눕기(식빵): 앞을 먼저 낮추고, 마지막에 '털썩' ----------
stand_to_lie = dict(name='stand_to_lie', frames=45, interp='ease', keys=[
    (0, STAND),
    (12, P(STAND, hips_loc=(0, 0.0, -0.10), hips=(5, 0, 0), neck=(4, 0, 0), HL_foot=(-10,), HR_foot=(-10,))),
    (26, P(LOAF, hips_loc=(0, 0.0, -0.24), hips=(2, 0, 0), FL=(-0.03, 0.04, 0.05), FR=(0.03, 0.06, 0.03),
           FL_foot=(40,), FR_foot=(40,), FL_toe=(10,), FR_toe=(10,), FL_splay=(30,), FR_splay=(-30,),
           HL_foot=(-55,), HR_foot=(-55,))),
    (36, P(LOAF, hips_loc=(0, 0.0, -0.345))),
    (45, LOAF),
])
lie_to_stand = dict(name='lie_to_stand', frames=40, interp='ease', keys=[
    (0, LOAF),
    (12, P(LOAF, hips_loc=(0, 0.0, -0.29), hips=(-7, 0, 0), FL=(-0.02, 0.0, 0.04), FR=(0.02, 0.02, 0.04),
           FL_foot=(10,), FR_foot=(10,), FL_toe=(0,), FR_toe=(0,), FL_splay=(15,), FR_splay=(-15,))),
    (26, P(STAND, hips_loc=(0, 0.0, -0.12), hips=(-4, 0, 0), HL_foot=(-25,), HR_foot=(-25,))),
    (40, STAND),
])

# ---------- 먹기: 고개 숙여 씹기 반복 (40프레임에 4번 씹음) ----------
EAT = P(STAND, hips_loc=(0, 0.03, -0.07), hips=(8, 0, 0), spine1=(3, 0, 0), spine2=(4, 0, 0), chest=(6, 0, 0),
        neck=(32, 0, 0), head=(12, 0, 0), ear_L=(-6, 0, 6), ear_R=(-6, 0, -6), tail1=(-12, 0, 0))
eat = dict(name='eat', frames=40, loop=True, keys=[
    (0, EAT), (4, P(EAT, jaw=(9, 0, 0), head=(14, 0, 0))), (10, EAT),
    (14, P(EAT, jaw=(8, 0, 0), head=(14, 1, 0))), (20, EAT),
    (24, P(EAT, jaw=(9, 0, 0), head=(14, 0, 0), neck=(33, 0, 0))), (30, EAT),
    (34, P(EAT, jaw=(8, 0, 0), head=(14, -1, 0))),
])

# ---------- 앞발 그루밍: 앉아서 왼앞발을 입으로, 핥기 반복 ----------
GROOM = P(SIT, neck=(10, 0, 0), head=(28, 10, -8), FL=(-0.07, -0.33, 0.50), FL_foot=(75,), FL_toe=(30,),
          ear_L=(-4, 0, 6), ear_R=(-4, 0, -6))
groom_paw = dict(name='groom_paw', frames=60, loop=True, pivot=SEAT, space={'FL': 'body'}, keys=[
    (0, GROOM),
    (6, P(GROOM, head=(36, 10, -8), jaw=(6, 0, 0), FL=(-0.07, -0.33, 0.53))),
    (15, GROOM),
    (21, P(GROOM, head=(36, 10, -8), jaw=(6, 0, 0), FL=(-0.07, -0.33, 0.53))),
    (30, GROOM),
    (36, P(GROOM, head=(37, 12, -8), jaw=(6, 0, 0), FL=(-0.07, -0.33, 0.53))),
    (45, GROOM),
    (51, P(GROOM, head=(36, 8, -8), jaw=(6, 0, 0), FL=(-0.07, -0.33, 0.53))),
])

# ---------- 꾹꾹이: 앞발 번갈아 누름, 몸이 따라 살짝 기움 ----------
KN = P(STAND, hips_loc=(0, 0.02, -0.08), hips=(-3, 0, 0), neck=(6, 0, 0), head=(6, -4, 0), tail1=(4, 0, 0),
       ear_L=(0, 0, 4), ear_R=(0, 0, -4))
kneading = dict(name='kneading', frames=30, loop=True, keys=[
    (0, P(KN, chest=(0, 0, 2))),
    (4, P(KN, chest=(0, 0, -1), FL=(0.0, -0.03, 0.06), FL_foot=(25,), FL_toe=(15,))),
    (8, P(KN, chest=(0, 0, 2.5), FL=(0.0, -0.02, 0.0), FL_foot=(-6,), FL_toe=(-10,))),
    (15, P(KN, chest=(0, 0, -2))),
    (19, P(KN, chest=(0, 0, 1), FR=(0.0, -0.01, 0.06), FR_foot=(25,), FR_toe=(15,))),
    (23, P(KN, chest=(0, 0, -2.5), FR=(0.0, 0.0, 0.0), FR_foot=(-6,), FR_toe=(-10,))),
])

# ---------- 기지개: ① 엎드려 엉덩이 들기(앞 기지개) ② 앞으로 몸 빼며 뒷다리 쭉 ----------
BOW = P(STAND, hips_loc=(0, 0.10, -0.10), hips=(14, 0, 0), spine2=(-4, 0, 0), chest=(-6, 0, 0), neck=(-30, 0, 0),
        head=(-6, 0, 0), FL=(0.0, -0.26, 0.0), FR=(0.0, -0.24, 0.0), FL_foot=(-45,), FR_foot=(-45,),
        FL_toe=(-15,), FR_toe=(-15,), tail1=(18, 0, 0), tail4=(-25, 0, 0), tail5=(-25, 0, 0), ear_L=(-15, 0, 0), ear_R=(-15, 0, 0))
FWD = P(STAND, hips_loc=(0, -0.10, -0.05), hips=(-6, 0, 0), neck=(-10, 0, 0), head=(4, 0, 0),
        FL=(0.0, -0.06, 0.0), FR=(0.0, -0.04, 0.0), HL=(0.0, 0.16, 0.0), HL_foot=(30,),
        HR=(0.0, 0.32, 0.10), HR_foot=(55,), HR_toe=(30,), tail1=(5, 0, 0))
stretch = dict(name='stretch', frames=96, interp='ease', keys=[
    (0, STAND), (16, P(BOW, hips_loc=(0, 0.06, -0.06), hips=(8, 0, 0))), (30, BOW),
    (48, P(BOW, hips_loc=(0, 0.11, -0.11), neck=(-34, 0, 0))), (64, FWD), (78, P(FWD, HR=(0.0, 0.30, 0.12))),
    (96, STAND),
])

# ---------- 하품: 고개 젖히고 턱 벌림(입안 모델이 없어 크게는 못 벌림) ----------
yawn = dict(name='yawn', frames=60, interp='ease', keys=[
    (0, STAND),
    (14, P(STAND, neck=(-10, 0, 0), head=(-14, 0, 0), jaw=(6, 0, 0), ear_L=(-20, 0, 8), ear_R=(-20, 0, -8))),
    (26, P(STAND, neck=(-14, 0, 0), head=(-20, 0, 2), jaw=(16, 0, 0), ear_L=(-30, 0, 12), ear_R=(-30, 0, -12))),
    (38, P(STAND, neck=(-12, 0, 0), head=(-18, 0, -2), jaw=(15, 0, 0), ear_L=(-28, 0, 12), ear_R=(-28, 0, -12))),
    (46, P(STAND, neck=(-2, 0, 0), head=(2, 0, 0), jaw=(0, 0, 0))),
    (52, P(STAND, head=(-2, 4, 6))), (60, STAND),
])

# ---------- 앞발 톡: 무게를 뒤로, 왼앞발로 앞을 톡 ----------
paw_tap = dict(name='paw_tap', frames=32, keys=[
    (0, STAND),
    (6, P(STAND, hips_loc=(0, 0.04, -0.03), hips=(-3, 0, 0), neck=(8, 0, 0), head=(8, 0, 0),
          FL=(0.0, 0.0, 0.10), FL_foot=(45,), FL_toe=(25,), ear_L=(8, 0, 0), ear_R=(8, 0, 0))),
    (11, P(STAND, hips_loc=(0, 0.02, -0.03), hips=(-5, 0, 0), neck=(12, 0, 0), head=(10, 0, 0),
           FL=(0.0, -0.24, 0.16), FL_foot=(-5,), ear_L=(8, 0, 0), ear_R=(8, 0, 0))),
    (14, P(STAND, hips_loc=(0, 0.0, -0.04), hips=(2, 0, 0), neck=(14, 0, 0), head=(12, 0, 0),
           FL=(0.0, -0.30, 0.0), FL_foot=(-20,), ear_L=(8, 0, 0), ear_R=(8, 0, 0))),
    (19, P(STAND, hips_loc=(0, 0.0, -0.04), hips=(2, 0, 0), neck=(14, 0, 0), head=(12, 0, 0),
           FL=(0.0, -0.30, 0.0), FL_foot=(-20,))),
    (25, P(STAND, FL=(0.0, -0.12, 0.08), FL_foot=(30,), neck=(6, 0, 0), head=(6, 0, 0))),
    (32, STAND),
])

# ---------- 누워서 뒷다리 핥기 (참고: video-1 0~8초): 식빵·말린 자세에서 고개를 왼쪽 뒤로 크게 돌려 허벅지를 핥음 ----------
GL = P(LOAF, hips_loc=(0.0, 0.0, -0.35), hips=(0, -6, 10), spine1=(3, 14, 0), spine2=(4, 16, 0), chest=(2, 14, 0),
       neck=(30, 52, 10), head=(26, 40, 8), ear_L=(-6, 0, 10), ear_R=(-6, 0, -10), HL_splay=(-45,))
groom_lie = dict(name='groom_lie', frames=96, loop=True, eyes=0.55, keys=[
    (0, GL),
    (10, P(GL, head=(32, 41, 8), jaw=(5, 0, 0))), (20, GL),
    (34, P(GL, head=(32, 42, 7), jaw=(5, 0, 0), neck=(31, 52, 10))), (44, GL),
    (58, P(GL, head=(33, 40, 9), jaw=(5, 0, 0))), (68, GL),
    (82, P(GL, head=(31, 41, 8), jaw=(5, 0, 0), neck=(31, 53, 10))),
])

# ---------- (C) 머리·어깨 털기: 몸 전체가 아니라 머리 중심 ----------
SH = [(0, STAND)]
for i, f in enumerate(range(4, 24, 2)):
    s = 1 if i % 2 == 0 else -1
    a = 1.0 - i / 12
    SH.append((f, P(STAND, head=(0, 0, 28 * s * a), neck=(0, 0, 14 * s * a), chest=(0, 0, -5 * s * a),
                    ear_L=(0, 0, -30 * s * a), ear_R=(0, 0, -30 * s * a))))
SH.append((32, STAND))
shake_off = dict(name='shake_off', frames=32, keys=SH)

CLIPS = [sleep, lie_side_belly, stand_to_sit, sit_to_stand, stand_to_lie, lie_to_stand,
         eat, groom_paw, groom_lie, kneading, stretch, yawn, paw_tap, shake_off]

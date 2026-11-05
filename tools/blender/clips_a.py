# A 그룹(자세 위주) 동작. 모든 고리 동작은 첫 프레임 = 끝 프레임, 엉덩이 이동은 제자리(뿌리 이동 없음).
# 다리 값: 쉼 자세 발볼 위치에서의 이동(m), *_foot = 발 각도(도, -면 발끝이 앞으로 눕힘)
def P(base=None, **kw):
    d = dict(base or {})
    d.update(kw)
    return d


# 네 발을 가지런히 한 '중립 서기' (모든 동작이 여기서 시작·끝나거나 쉽게 섞이게)
STAND = dict(
    HL=(0.0, -0.055, 0.0), HR=(0.0, 0.075, 0.0), FL=(0.0, -0.01, 0.0), FR=(0.0, 0.01, 0.0),
    hips_loc=(0.0, 0.0, -0.02), tail1=(-8, 0, 0), head=(0, -4, 0), neck=(0, 0, 0),
)

idle_stand = dict(name='idle_stand', frames=120, loop=True, tail_lag=(4, 0.9), keys=[
    (0, P(STAND)),
    (30, P(STAND, hips_loc=(0.008, 0.0, -0.024), hips=(0, 0.5, 1.0), chest=(-1, 0, -0.5), head=(1, -8, 0),
           tail1=(-6, 4, 0), ear_L=(0, 0, 0))),
    (55, P(STAND, hips_loc=(0.010, 0.0, -0.022), hips=(0, 0.5, 1.2), chest=(-1.5, 0, -0.5), head=(2, -10, 2),
           tail1=(-7, 6, 0), ear_L=(0, 0, 0))),
    (60, P(STAND, hips_loc=(0.010, 0.0, -0.022), hips=(0, 0.5, 1.2), chest=(-1.5, 0, -0.5), head=(2, -10, 2),
           tail1=(-7, 6, 0), ear_L=(-12, 15, 0))),
    (66, P(STAND, hips_loc=(0.010, 0.0, -0.022), hips=(0, 0.5, 1.2), chest=(-1.5, 0, -0.5), head=(2, -10, 2),
           tail1=(-7, 6, 0), ear_L=(0, 0, 0))),
    (90, P(STAND, hips_loc=(-0.008, 0.0, -0.024), hips=(0, -0.5, -1.0), chest=(-0.5, 0, 0.5), head=(0, 2, -1),
           tail1=(-9, -4, 0))),
])

# 앉기: 엉덩이를 바닥으로, 몸을 세움, 뒷발은 접어서 발목이 바닥에
SIT = dict(
    hips_loc=(0.0, 0.0, -0.32), hips=(-42, 0, 0), spine1=(14, 0, 0), spine2=(14, 0, 0), chest=(10, 0, 0),
    neck=(-6, 0, 0), head=(15, -4, 0),
    HL=(0.0, -0.22, 0.0), HR=(0.03, -0.09, 0.0), HL_foot=(-80,), HR_foot=(-80,), HL_toe=(0,), HR_toe=(0,),
    HL_splay=(-15,), HR_splay=(15,),
    FL=(-0.03, 0.15, 0.0), FR=(0.03, 0.17, 0.0),
    tailwrap=(1.0,),
)
SEAT = (0.0, 0.62, 0.38)  # 앉을 때 엉덩이 회전 중심(엉덩이 바닥 근처)
idle_sit = dict(name='idle_sit', frames=120, loop=True, fix={'sit_fix': 1}, pivot=SEAT, wrap={'dir': 1, 'shrink': 0.95}, keys=[
    (0, P(SIT)),
    (40, P(SIT, head=(14, -12, 3))),
    (80, P(SIT, head=(16, 6, -2), ear_R=(-8, -12, 0))),
])

LOAF = dict(
    hips_loc=(0.0, 0.0, -0.38), hips=(-9, 0, 0), spine1=(3, 0, 0), spine2=(3, 0, 0), chest=(2, 0, 0),
    neck=(2, 0, 0), head=(6, -4, 0),
    HL=(-0.01, -0.36, 0.0), HR=(0.01, -0.24, 0.0), HL_foot=(-86,), HR_foot=(-86,), HL_splay=(-20,), HR_splay=(20,),
    FL=(-0.05, 0.17, 0.05), FR=(0.05, 0.19, 0.05), FL_foot=(120,), FR_foot=(120,), FL_toe=(60,), FR_toe=(60,),
    FL_splay=(50,), FR_splay=(-50,),
    tail1=(-18, -30, 0), tail2=(-6, -45, 0), tail3=(0, -50, 0), tail4=(-35, -45, 0), tail5=(-45, -30, 0),
    tailwrap=(1.0,),
)
loaf = dict(name='loaf', frames=120, loop=True, fix={'loaf_fix': 1}, wrap={'dir': 1, 'shrink': 0.85, 'z': 0.07}, keys=[
    (0, P(LOAF)),
    (60, P(LOAF, hips_loc=(0.0, 0.0, -0.375), chest=(1.5, 0, 0), head=(4, -6, 0))),
])

CLIPS = [idle_stand, idle_sit, loaf]

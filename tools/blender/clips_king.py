# 왕냥 전용 클립(청년냥과 같은 이름을 바꿔치기). rig_def_king.CLIP_OVERRIDE 가 가져다 씀
# 자기: 위에서 보면 동그란 고리 — 머리는 앞발 위에 얹어 얼굴·귀가 보이고, 꼬리는 바깥으로 돌아 얼굴 앞에서 끝남
from clips_a import P
from clips_c import BODY4

KSLEEP = dict(
    hips_loc=(0.0, 0.0, -0.40), hips=(0, 40, 25),
    spine1=(4, -35, 0), spine2=(14, -35, 0), chest=(30, -32, 0),
    neck=(46, -45, 0), head=(-25, -50, -20), ear_L=(-16, 0, 20), ear_R=(-16, 0, -20),
    FL=(-0.06, 0.10, 0.25), FR=(0.02, 0.08, 0.25), FL_foot=(110,), FR_foot=(110,), FL_toe=(40,), FR_toe=(40,),
    FL_splay=(45,), FR_splay=(-45,),
    HL=(-0.28, -0.50, 0.40), HR=(-0.30, -0.42, 0.40), HL_foot=(-70,), HR_foot=(-70,), HL_splay=(-35,), HR_splay=(5,),
    tail1=(-22, 35, 0), tail2=(-8, 45, 0), tail3=(-6, 50, 0), tail4=(-10, 40, 0), tail5=(-10, 30, 0),
    tailwrap=(1.0,),
)
sleep = dict(frames=150, loop=True, space=BODY4, eyes=1.0, head_aim=((-0.40, 0.10, 0.30), 0.0), wrap={'dir': 1, 'shrink': 0.68, 'z': 0.09, 'lift': 0.06}, keys=[
    (0, KSLEEP),
    (75, P(KSLEEP, hips_loc=(0.0, 0.0, -0.395), chest=(31, -32, 0), neck=(45, -45, 0))),
])
CLIP_OVERRIDE = {'sleep': sleep}

# 왕냥 뼈대: 청년냥 뼈대(rig_def_adult)를 왕냥 몸 치수에 맞춰 옮기고, 머리·귀·턱·꼬리는 단면 조사값으로 새로 잡음.
# 조사: probe_king.py(단면), probe_joints.py(Meshy 관절), 눈은 텍스처 어두운 점. 좌표 규칙은 rig_def_adult 와 같음.
import rig_def_adult as A

OFFSET = (0.157, 0.0, None)
MK = -0.158  # 몸 가운데 선 x

# 몸통 높이: 청년냥 배 0.44·등 0.96 → 왕냥 배 0.36·등 1.05 (더 통통, 다리 짧음)
def body_z(z): return 0.705 + (z - 0.70) * 1.33
def leg_z(z):
    if z < 0.08: return z
    if z < 0.44: return 0.08 + (z - 0.08) * 0.778
    return body_z(z)
# 다리 중심 x: 청년냥 → 왕냥 (앞L, 앞R, 뒤L, 뒤R)
LEG_DX = {'FL': 0.033 - 0.040, 'FR': -0.345 + 0.215, 'HL': 0.025 - 0.050, 'HR': -0.345 + 0.290}

HIND = {s: [(x + LEG_DX['H' + s], y, leg_z(z)) for x, y, z in A.HIND[s]] for s in 'LR'}
FRONT = {s: [(x + LEG_DX['F' + s], y, leg_z(z)) for x, y, z in A.FRONT[s]] for s in 'LR'}

BONES = [
    ('root', None, (-0.157, 0.0, 0.0), (-0.157, -0.2, 0.0), False),
    ('hips', 'root', (MK, 0.300, body_z(0.800)), (MK, 0.500, body_z(0.815)), True),
    ('spine1', 'hips', (MK, 0.300, body_z(0.800)), (MK, 0.030, body_z(0.795)), True),
    ('spine2', 'spine1', (MK, 0.030, body_z(0.795)), (MK, -0.230, body_z(0.800)), True),
    ('chest', 'spine2', (MK, -0.230, body_z(0.800)), (MK, -0.420, 0.92), True),
    ('neck', 'chest', (MK, -0.420, 0.92), (-0.158, -0.600, 1.09), True),
    ('head', 'neck', (-0.158, -0.600, 1.09), (-0.155, -0.930, 1.07), True),
    ('head_end', 'head', (-0.155, -0.930, 1.07), (-0.155, -0.990, 1.07), False),
    ('jaw', 'head', (-0.158, -0.720, 1.035), (-0.155, -0.890, 1.015), True),
    ('ear_L', 'head', (-0.035, -0.660, 1.285), (0.046, -0.683, 1.430), True),
    ('ear_R', 'head', (-0.280, -0.660, 1.285), (-0.347, -0.682, 1.430), True),
    # 꼬리: 엉덩이 → 아래로 처졌다가 위로 크게 말려 올라감(꼬리 단면 중심)
    ('tail1', 'hips', (MK, 0.500, body_z(0.815)), (-0.020, 0.600, 0.800), True),
    ('tail2', 'tail1', (-0.020, 0.600, 0.800), (0.130, 0.690, 0.820), True),
    ('tail3', 'tail2', (0.130, 0.690, 0.820), (0.270, 0.770, 0.930), True),
    ('tail4', 'tail3', (0.270, 0.770, 0.930), (0.310, 0.790, 1.080), True),
    ('tail5', 'tail4', (0.310, 0.790, 1.080), (0.260, 0.760, 1.270), True),
]
for s in 'LR':
    h, f = HIND[s], FRONT[s]
    BONES += [(f'thigh_{s}', 'hips', h[0], h[1], True), (f'shin_{s}', f'thigh_{s}', h[1], h[2], True),
              (f'foot_{s}', f'shin_{s}', h[2], h[3], True), (f'toe_{s}', f'foot_{s}', h[3], h[4], True)]
    BONES += [(f'scap_{s}', 'chest', f[0], f[1], True), (f'upperarm_{s}', f'scap_{s}', f[1], f[2], True),
              (f'forearm_{s}', f'upperarm_{s}', f[2], f[3], True), (f'paw_{s}', f'forearm_{s}', f[3], f[4], True),
              (f'ftoe_{s}', f'paw_{s}', f[4], f[5], True)]
    BONES += [(f'thighhalf_{s}', 'hips', h[0], h[1], True), (f'armhalf_{s}', f'scap_{s}', f[1], f[2], True)]
HALF = dict(A.HALF)

MIDLINE = [(-1.0, -0.150), (-0.6, -0.155), (0.0, -0.162), (0.5, -0.155), (1.0, -0.155)]
def mid_x(y, off=0.0):
    for (y0, x0), (y1, x1) in zip(MIDLINE, MIDLINE[1:]):
        if y0 <= y <= y1:
            return x0 + (x1 - x0) * (y - y0) / (y1 - y0) + off
    return (MIDLINE[0][1] if y < MIDLINE[0][0] else MIDLINE[-1][1]) + off

JAW_Z = (1.005, 1.028)
JAW_Y = (0.71, 0.76)
JAW_ZMIN = (0.87, 0.91)
HEAD_ZMIN, HEAD_YMAX = 0.85, -0.42
EYES = {'L': (-0.077, 1.150), 'R': (-0.236, 1.150)}  # 텍스처 눈동자 중심에서 0.015 아래(청년냥 오차 기준)
EYE_YMAX = -0.72
BREATH = ((-0.20, 0.72), (0.42, 0.32, 0.32))
SHAPES = ('breath',)
TAILWRAP_R, TAILWRAP_Z = 1.18, 0.10  # 꼬리 감기: 굵은 꼬리가 몸·바닥에 파묻히지 않게
HIP_ZMIN = 0.32  # 엉덩이 주변 매끈하게(배가 낮음)
HIPS_DROP = 0.9  # 엎드리기·자기에서 엉덩이 내려가는 양(배가 두꺼워 덜)
# 동작별 굽힘 배율(왕냥은 통통해서 같은 각도로 굽히면 옆구리가 구겨짐)
FK_SCALE = {
    'sleep': {'hips': 0.8, 'spine1': 0.72, 'spine2': 0.72, 'chest': 0.72, 'neck': 0.85},
}
EXTRA_FIXES = [('sleep_fix', 'sleep', 0, 140)]  # 자기 자세 옆구리 구김 펴기

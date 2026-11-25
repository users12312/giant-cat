# 숨을 곳 소품(11-26 ⑤ 아빠 묶음, 실제 고양이가 숨는 곳 조사 docs/기록/조사-고양이-숨는곳.md):
#  p_box   = 뜯어 둔 택배 상자(위가 열림, 날개 넷이 제각각 벌어짐 · 글자·상표 없음) — '막힌 곳'
#  p_perch = 창가 벽 선반(오크 판 + 받침 둘 + 크림 방석) — '창가 높은 곳'
# house_props.py build() 가 부르고 같은 house-props.glb 로 내보냄. 같은 결: 둥근 모서리·따뜻한 단색 몇 개·저폴리, 꼭짓점 색 재질 하나.
# 원점 = 첫 물체(몸통) 상자 가운데. 블렌더 x → three x, 블렌더 y → three -z, 블렌더 z → three y. 치수는 lab/house/catHouseWorld.ts BOX·PERCH 와 같게.
import math
from mathutils import Vector
from house_lib import rbox, pillow, setmat

L, D, HT, T = 0.44, 0.34, 0.28, 0.008   # 상자 바깥 길이·폭·높이·골판지 두께
OUT, IN, EDGE, TAPE = '#b48d65', '#957052', '#a7815a', '#d3bf98'  # 바랜 골판지(방의 따뜻한 무광과 맞춤)


def box(h):
    """택배 상자 44 × 34 × 28 cm: 바닥 + 벽 넷(안쪽은 한 톤 어둡게) + 열린 날개 넷(길이 쪽 둘은 서듯이, 짧은 쪽 둘은 축 늘어짐) + 짧은 쪽 테이프 자국"""
    vc = h['vc_matte']
    fl0 = rbox('bx_floor', (L, D, T), (0, 0, T / 2), 0.002, 1, None)
    setmat(fl0, vc); h['paint'](fl0, lambda co, n: IN if co.z > 0 else OUT)
    obs = [fl0]
    for s in (-1, 1):  # 점 좌표는 물체 가운데 기준: 안쪽 면 = 가운데 쪽(-s), 위 끝 = 자른 단면 색
        lw = rbox('bx_long', (L, T, HT), (0, s * (D / 2 - T / 2), HT / 2), 0.002, 1, None)
        sw = rbox('bx_short', (T, D - 2 * T, HT), (s * (L / 2 - T / 2), 0, HT / 2), 0.002, 1, None)
        setmat(lw, vc); h['paint'](lw, lambda co, n, s=s: EDGE if co.z > HT / 2 - 0.003 else (IN if co.y * s < 0 else OUT))
        setmat(sw, vc); h['paint'](sw, lambda co, n, s=s: EDGE if co.z > HT / 2 - 0.003 else (IN if co.x * s < 0 else OUT))
        obs += [lw, sw]
    # 날개: 경첩 = 벽 윗변. (어느 벽, 바깥으로 벌어진 각(도, 0 = 똑바로 섬), 날개 폭)
    for side, ang, w in (('y+', 28, D / 2 - 0.01), ('y-', 52, D / 2 - 0.01), ('x+', 118, D / 2 - 0.02), ('x-', 104, D / 2 - 0.03)):
        long = side[0] == 'y'
        sgn = 1 if side[1] == '+' else -1
        size = (L - 0.01, T, w) if long else (T, D - 0.02, w)
        fl = rbox('bx_flap', size, (0, 0, 0), 0.002, 1, None)
        for v in fl.data.vertices: v.co.z += w / 2  # 경첩(아랫변)을 원점으로
        setmat(fl, vc)
        h['paint'](fl, lambda co, n, long=long, sgn=sgn: OUT if ((co.y if long else co.x) * sgn) > 0 else IN)
        a = math.radians(ang) * sgn
        fl.rotation_euler = (-a, 0, 0) if long else (0, a, 0)
        fl.location = (0, sgn * (D / 2 - T / 2), HT) if long else (sgn * (L / 2 - T / 2), 0, HT)
        obs.append(fl)
    # 테이프 자국(짧은 쪽 벽 위에서 7 cm 내려옴, 뜯긴 끝)
    for s in (-1, 1):
        tp = rbox('bx_tape', (0.0015, 0.055, 0.075), (s * (L / 2 + 0.0008), 0, HT - 0.0375), 0.0005, 1, None)
        setmat(tp, vc); h['paint'](tp, lambda co, n: TAPE)
        obs.append(tp)
    return h['finish'](obs, 'p_box')


def perch(h):
    """창가 벽 선반: 오크 판 32(벽에서 나온 길이, x) × 38(벽 따라, y) × 2.8 cm, 앞 모서리 둥글게 + 삼각 받침 둘 + 크림 방석(가운데 살짝 꺼짐).
    원점 = 판 가운데. 벽은 -x 쪽(three 에서 왼쪽 벽 x = -2.7 에 붙임)"""
    vc = h['vc_matte']
    plank = rbox('pc_plank', (0.32, 0.38, 0.028), (0, 0, 0), 0.012, 3, None)
    for v in plank.data.vertices:  # 앞(+x) 모서리를 둥글게 깎음
        if v.co.x > 0.06:
            t = (v.co.x - 0.06) / 0.1
            lim = 0.19 - 0.07 * t * t
            if abs(v.co.y) > lim: v.co.y = math.copysign(lim, v.co.y)
    setmat(plank, vc); h['paint'](plank, lambda co, n: '#c89a6a' if n.z > -0.5 else '#b08458')
    obs = [plank]
    for y in (-0.13, 0.13):  # 받침: 벽에 붙은 세로 판 + 비스듬한 버팀
        a = rbox('pc_br', (0.022, 0.03, 0.15), (-0.149, y, -0.088), 0.004, 2, None)
        b = rbox('pc_br2', (0.022, 0.026, 0.2), (-0.085, y, -0.074), 0.004, 2, None)
        b.rotation_euler = (0, math.radians(45), 0)
        for o in (a, b):
            setmat(o, vc); h['paint'](o, lambda co, n: '#b8895a')
            obs.append(o)
    cush = pillow('pc_cush', (0.27, 0.32, 0.045), (0.01, 0, 0.036), 0.9, 0.6, None, level=3)
    for v in cush.data.vertices:  # 가운데가 살짝 꺼진 방석(고양이가 앉던 자리)
        r = Vector((v.co.x, v.co.y)).length  # 점 좌표 = 방석 가운데 기준
        if v.co.z > 0: v.co.z -= 0.012 * max(0.0, 1 - r / 0.12)
    setmat(cush, vc); h['paint'](cush, lambda co, n: '#efe3cf' if n.z > 0 else '#e2d3bb')
    obs.append(cush)
    return h['finish'](obs, 'p_perch')


def build(h):
    """h = house_props 도우미. 돌려줌: 소품들(움직이지 않음, 조각 없음)"""
    h = dict(h)
    h['vc_matte'] = h['mat_vc']('p_vchide', 0.85)
    return [box(h), perch(h)]

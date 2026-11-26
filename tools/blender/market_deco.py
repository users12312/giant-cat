# 시장 진열 장식(v2, 움직이지 않음): 얼음 위 생선 · 소쿠리에 담은 귤·사과 · 쌓은 양배추 · 누운 무. 낮은 폴리 + 꼭짓점 색, three 에서 종류마다 인스턴싱 한 번.
# 그림(mk_heap·mk_fishice)에 그려 넣던 더미를 낱개 모델로 바꿈 — 거실처럼 '진짜 물건'이 놓인 느낌. 삼각형 예산 때문에 낱개는 30~60 삼각형.
# 이름 'mp_d_<종류>'(market-props.glb 에 같이 들어감), 놓을 자리는 market_stalls 가 props 목록에 d=1 로 적음 → meta.deco(게임 물건 목록 props 와 따로).
import bpy, bmesh, math
from mathutils import noise
import house_lib as H
from house_lib import lathe
import market_props as MP
from market_props import paint, solid, mix, finish

NAMES = ['d_fish', 'd_orange', 'd_apple', 'd_tray', 'd_cabbage', 'd_radish', 'd_greens']


def lowball(name, r, seg=6, rings=4, z=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    ob = H.mesh_from_bm(name, bm)
    ob.location.z = r if z is None else z
    H.smooth(ob, 180)
    return ob


def d_fish():
    """얼음 위 고등어(길이 0.32): 납작한 방추(6 × 4) + 꼬리 두 장. 등 = 짙은 청록 물결, 배 = 은빛, 길이 방향 x(머리 -x)"""
    ob = lowball('df', 1.0, 6, 4, 0.0)
    for v in ob.data.vertices:
        x = v.co.x
        v.co.x *= 0.14; v.co.y *= 0.03 * (1 - 0.5 * max(0, x) ** 2); v.co.z *= 0.026 * (1 - 0.6 * max(0, x) ** 2)
    ob.location = (-0.02, 0, 0.026)
    bpy.context.view_layer.update()
    paint(ob, lambda co, n: mix('#cfd4d6', '#27424b', (co.y + 0.004) * 45 + (co.z - 0.03) * 30 + max(0, math.sin(co.x * 120)) * 0.25)
          if co.x > -0.135 else '#3a4a50')
    bm = bmesh.new()
    pts = ((0.11, 0, 0.026), (0.19, 0.045, 0.022), (0.165, 0, 0.026), (0.19, -0.045, 0.022))
    bm.faces.new([bm.verts.new(v) for v in reversed(pts)])                              # 위를 봄
    bm.faces.new([bm.verts.new((v[0], v[1], v[2] - 0.003)) for v in pts])               # 아래를 봄(두 장 = 양면)
    tail = H.mesh_from_bm('dft', bm)
    solid(tail, '#45585e')
    return finish([ob, tail], 'mp_d_fish', 0.25)


def d_orange():
    ob = lowball('do', 0.036)
    for v in ob.data.vertices:
        v.co.z *= 0.84
    ob.location.z = 0.03
    paint(ob, lambda co, n: mix('#e0802a', '#c2601c', 0.55 - co.z * 7 + noise.noise(co * 70) * 0.35) if co.z < 0.058 else '#69773c')
    return finish([ob], 'mp_d_orange', 0.45)


def d_apple():
    ob = lowball('da', 0.04)
    for v in ob.data.vertices:
        v.co.z *= 0.9
        if abs(v.co.z) > 0.03:
            v.co.z *= 0.8          # 꼭지·밑 오목
    paint(ob, lambda co, n: mix('#9c2c28', '#c99a4c', max(0, noise.noise(co * 45)) * 0.8 + (0.35 if co.z < 0.02 else 0)))
    return finish([ob], 'mp_d_apple', 0.35)


def d_tray():
    """빨간 플라스틱 소쿠리(지름 0.2, 높이 0.05) — 과일 한 무더기씩 담는 그릇. 안 바닥은 열매에 가려 단순"""
    ob = lathe('dt', [(0.07, 0.0), (0.1, 0.05), (0.092, 0.052), (0.064, 0.01)], (0, 0, 0), 8)
    paint(ob, lambda co, n: '#a63b31' if n.z > -0.5 else '#8a2f28')
    return finish([ob], 'mp_d_tray', 0.6)


def d_cabbage():
    ob = lowball('dc', 0.085, 6, 4)
    for v in ob.data.vertices:
        v.co *= 1 + 0.07 * noise.noise(v.co * 20)
        v.co.z *= 0.88
    paint(ob, lambda co, n: mix('#cbdba3', '#5f8a45', 0.25 + noise.noise(co * 30) * 0.45 + abs(math.sin(math.atan2(co.y, co.x) * 3)) * 0.35 - co.z * 2.5))
    return finish([ob], 'mp_d_cabbage', 0.55)


def d_radish():
    """누운 무(길이 0.3): 6각 방추, 위쪽 연두 어깨"""
    ob = lathe('dr', [(0.0, -0.15), (0.034, -0.07), (0.04, 0.08), (0.0, 0.15)], (0, 0, 0), 6)
    ob.rotation_euler = (0, math.radians(90), 0); ob.location = (0, 0, 0.042)
    bpy.context.view_layer.update()
    paint(ob, lambda co, n: mix('#efede3', '#b6c984', (co.x - 0.02) * 9))
    return finish([ob], 'mp_d_radish', 0.5)


def d_greens():
    """시금치 한 단(길이 0.28): 짙은 초록 잎 다발(납작한 방추) + 붉은 뿌리 끝. 누움(x)"""
    ob = lowball('dg', 1.0, 6, 4, 0.0)
    for v in ob.data.vertices:
        x = v.co.x
        v.co.x *= 0.14; v.co.y *= 0.055 * (1 - 0.6 * max(0, -x)); v.co.z *= 0.03
    ob.location = (0, 0, 0.03)
    bpy.context.view_layer.update()
    paint(ob, lambda co, n: '#b4685e' if co.x < -0.12 else mix('#3f6a33', '#6e9a4c', noise.noise(co * 60) * 0.5 + 0.5 + co.z * 4))
    return finish([ob], 'mp_d_greens', 0.6)


def build(out):
    for n in NAMES:
        before = set(bpy.data.objects)
        out[n] = globals()[n]()
        for o in set(bpy.data.objects) - before - {out[n]}:
            bpy.data.objects.remove(o, do_unlink=True)
    return out

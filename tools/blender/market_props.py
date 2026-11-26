# 시장 1차 판 움직이는 물건 18종(시장-설계 v2 1장·4장): 실제 치수로 만들고 꼭짓점 색 재질 하나(그리기 = 종류마다 한 번, three 인스턴싱).
# 원점 = 바닥 가운데(놓을 면 높이에 그대로 놓음). 이름 'mp_<종류>'. 상표·글자 없음. 색은 거실과 어울리게 차분한 색.
# 사용: blender -b --python tools/blender/market_props.py → _원본모델/market/market-props.glb (gltfpack 은 build_market.sh)
#       market_bake.py 는 build() 만 불러 같은 모양을 굽기 장면에 놓음(그림자·접촉 그늘이 바닥에 구워지게).
import bpy, bmesh, math, os, random, sys
sys.path.insert(0, os.path.dirname(__file__))
from mathutils import Vector, Matrix, noise
import house_lib as H
from house_lib import rbox, lathe, lin, setmat, join, smooth, tris

WORK = os.path.join(H.ROOT, '_원본모델', 'market')
OUT = os.path.join(WORK, 'market-props.glb')
NAMES = ['crate', 'tangerine', 'apple', 'basket', 'scallion', 'radish', 'cabbage', 'bucket', 'fishbox',
         'mackerel', 'fishchunk', 'tteok', 'siru', 'ricesack', 'bowls', 'basin', 'cart', 'stool']
_vc = {}


def vcmat(rough):
    k = 'mp_vc%.2f' % rough
    if k not in _vc:
        m = bpy.data.materials.new(k); m.use_nodes = True
        b = m.node_tree.nodes.get('Principled BSDF'); b.inputs['Roughness'].default_value = rough
        vc = m.node_tree.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
        m.node_tree.links.new(vc.outputs['Color'], b.inputs['Base Color'])
        _vc[k] = m
    return _vc[k]


def paint(ob, fn):
    """꼭짓점 색: fn(위치, 법선) → '#hex' 또는 선형 (r,g,b)"""
    me = ob.data
    at = me.color_attributes.get('Col') or me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    mw = ob.matrix_world
    for v in me.vertices:
        c = fn(mw @ v.co, v.normal)
        c = lin(c) if isinstance(c, str) else c
        at.data[v.index].color = (*c, 1.0)
    return ob


def solid(ob, c):
    return paint(ob, lambda co, n: c)


def mix(a, b, t):
    a, b = lin(a) if isinstance(a, str) else a, lin(b) if isinstance(b, str) else b
    t = max(0.0, min(1.0, t))
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def sphere(name, r, seg, rings, at=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    ob = H.mesh_from_bm(name, bm)
    ob.location = at
    smooth(ob, 180)
    return ob


def bx(name, size, at, c, r=0.0):
    return solid(rbox(name, size, at, r, 1), c)


def finish(parts, name, rough=0.6):
    """하나로 합치고 원점 = 바닥 가운데, 재질 = 꼭짓점 색 하나"""
    bpy.context.view_layer.update()
    for o in parts:
        o.data.materials.clear()
    ob = join(parts, name) if len(parts) > 1 else parts[0]
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    vs = [v.co for v in ob.data.vertices]
    c = Vector(((min(v.x for v in vs) + max(v.x for v in vs)) / 2, (min(v.y for v in vs) + max(v.y for v in vs)) / 2, min(v.z for v in vs)))
    ob.data.transform(Matrix.Translation(-c))
    ob.location = (0, 0, 0)
    ob.name = name
    ob.data.materials.append(vcmat(rough))
    ob['prop'] = name
    print('PROP %-12s tris %4d size %.2f %.2f %.2f' % (name, tris(ob), *ob.dimensions))
    return ob


# ---------- 18종 ----------
def crate():
    """플라스틱 과일 상자 0.6 × 0.4 × 0.25(추정 치수): 얇은 벽 + 두꺼운 테 + 세로 살(격자 느낌) + 손잡이 구멍 자리. 색은 three 에서 상자마다(흰 바탕)"""
    L, W, Hh, t = 0.6, 0.4, 0.25, 0.012
    c, d = '#efece6', '#cfcac2'
    p = [bx('cb', (L, W, 0.015), (0, 0, 0.0075), d)]
    for s in (-1, 1):
        p.append(bx('cw', (L, t, Hh - 0.03), (0, s * (W / 2 - t / 2), (Hh - 0.03) / 2), d))
        p.append(bx('cw', (t, W, Hh - 0.03), (s * (L / 2 - t / 2), 0, (Hh - 0.03) / 2), d))
        p.append(bx('cr', (L, 0.03, 0.035), (0, s * (W / 2 - 0.012), Hh - 0.0175), c))
        p.append(bx('cr', (0.03, W, 0.035), (s * (L / 2 - 0.012), 0, Hh - 0.0175), c))
        for k in (1,):   # (v2) 세로 살은 가운데 하나만(삼각형 아끼기)
            p.append(bx('cs', (0.02, 0.022, Hh - 0.04), (-L / 2 + L * (k + 1) / 4, s * (W / 2 - 0.005), (Hh - 0.04) / 2 + 0.005), c))
    return finish(p, 'mp_crate', 0.5)


def tangerine():
    ob = sphere('tg', 0.037, 9, 6)
    for v in ob.data.vertices:
        v.co.z *= 0.82
    ob.location.z = 0.03
    paint(ob, lambda co, n: mix('#e88a2a', '#c9661a', 0.6 - co.z * 8 + noise.noise(co * 60) * 0.3) if co.z < 0.063 else '#6c7a3c')
    return finish([ob], 'mp_tangerine', 0.45)


def apple():
    ob = lathe('ap', [(0.0, 0.004), (0.025, 0.0), (0.04, 0.018), (0.043, 0.042), (0.034, 0.066), (0.012, 0.07), (0.0, 0.062)], (0, 0, 0), 10)
    paint(ob, lambda co, n: mix('#a8302a', '#d2a24e', max(0, noise.noise(co * 40)) * 0.7 + (0.3 if co.z < 0.015 else 0)))
    st = bx('st', (0.004, 0.004, 0.018), (0.002, 0, 0.072), '#5b3f28')
    return finish([ob, st], 'mp_apple', 0.35)


def basket():
    """대나무색 플라스틱 소쿠리(지름 0.42, 높이 0.09) + 둥근 테"""
    ob = lathe('bk', [(0.0, 0.0), (0.12, 0.0), (0.19, 0.06), (0.21, 0.09), (0.2, 0.09), (0.18, 0.064), (0.11, 0.008), (0.0, 0.008)], (0, 0, 0), 10)
    paint(ob, lambda co, n: mix('#c9a46a', '#a98450', 0.5 + 0.5 * math.sin(math.atan2(co.y, co.x) * 40)))
    rim = lathe('bkr', [(0.205, 0.085), (0.222, 0.087), (0.222, 0.097)], (0, 0, 0), 10)
    solid(rim, '#b48d58')
    return finish([ob, rim], 'mp_basket', 0.7)


def scallion():
    """대파 한 단(길이 0.7): 흰 밑동 → 연초록 → 진초록 잎, 고무줄 묶음. 누워 있음(x 방향)"""
    p = []
    rnd = random.Random(3)
    for k in range(4):
        y = (k % 2 - 0.5) * 0.026 + rnd.uniform(-0.004, 0.004); z = 0.016 + (k // 2) * 0.022
        c = lathe('sc', [(0.0, -0.35), (0.011, -0.35), (0.012, 0.05), (0.009, 0.3), (0.0, 0.35)], (0, 0, 0), 4)
        c.rotation_euler = (0, math.radians(90), rnd.uniform(-0.05, 0.05)); c.location = (rnd.uniform(-0.02, 0.02), y, z)
        bpy.context.view_layer.update()
        paint(c, lambda co, n: mix('#eef0e2', '#a8c27a', (co.x + 0.12) * 5) if co.x < 0.1 else mix('#7fa258', '#4f7a3a', (co.x - 0.1) * 4))
        p.append(c)
    band = lathe('band', [(0.05, -0.012), (0.05, 0.012)], (0, 0, 0), 8)
    band.rotation_euler = (0, math.radians(90), 0); band.location = (-0.12, 0, 0.032)
    p.append(solid(band, '#c45a4a'))
    return finish(p, 'mp_scallion', 0.55)


def radish():
    """무(길이 0.28, 지름 0.085): 흰 몸, 위쪽 연두, 잎 밑동. 누워 있음"""
    ob = lathe('rd', [(0.0, -0.14), (0.012, -0.13), (0.03, -0.08), (0.041, 0.0), (0.043, 0.09), (0.036, 0.13), (0.0, 0.14)], (0, 0, 0), 10)
    ob.rotation_euler = (0, math.radians(90), 0); ob.location = (0, 0, 0.042)
    bpy.context.view_layer.update()
    paint(ob, lambda co, n: mix('#f1efe6', '#bccf8a', (co.x - 0.02) * 9))
    lf = lathe('lf', [(0.02, 0.0), (0.012, 0.06), (0.0, 0.07)], (0, 0, 0), 5)
    lf.rotation_euler = (0, math.radians(80), 0); lf.location = (0.14, 0, 0.05)
    solid(lf, '#5f8a3e')
    return finish([ob, lf], 'mp_radish', 0.5)


def cabbage():
    """양배추(지름 0.18): 울퉁불퉁한 공 + 겉잎 결(위쪽 잎맥 색)"""
    ob = sphere('cb', 0.09, 10, 6)
    for v in ob.data.vertices:
        v.co *= 1 + 0.06 * noise.noise(v.co * 18)
        v.co.z *= 0.9
    ob.location.z = 0.081
    paint(ob, lambda co, n: mix('#c9dc9c', '#8fb46a', 0.4 + noise.noise(co * 30) * 0.5 + abs(math.sin(math.atan2(co.y, co.x) * 5)) * 0.3))
    return finish([ob], 'mp_cabbage', 0.5)


def bucket():
    """파란 플라스틱 양동이(위 지름 0.3, 높이 0.28) + 물 + 손잡이"""
    ob = lathe('bu', [(0.0, 0.0), (0.12, 0.0), (0.15, 0.27), (0.158, 0.28), (0.145, 0.28), (0.137, 0.27), (0.11, 0.015), (0.0, 0.015)], (0, 0, 0), 10)
    solid(ob, '#4d79a6')
    water = lathe('wa', [(0.0, 0.2), (0.138, 0.2)], (0, 0, 0), 10)
    solid(water, '#7b97a3')
    hd = []
    for k in range(5):
        a = math.pi * k / 4
        hd.append((math.cos(a) * 0.15, 0, 0.27 + math.sin(a) * 0.09))
    parts = [ob, water]
    for a_, b_ in zip(hd, hd[1:]):
        c = [(a_[i] + b_[i]) / 2 for i in range(3)]
        seg = bx('hd', (math.dist(a_, b_) + 0.005, 0.008, 0.008), c, '#8a8d90')
        seg.rotation_euler = (0, -math.atan2(b_[2] - a_[2], b_[0] - a_[0]), 0)
        parts.append(seg)
    return finish(parts, 'mp_bucket', 0.4)


def fishbox():
    """스티로폼 얼음 상자 0.6 × 0.4 × 0.15(수산물 표준 포장 ⑨) + 울퉁불퉁 얼음"""
    L, W, Hh, t = 0.6, 0.4, 0.15, 0.025
    p = [bx('fb', (L, W, 0.025), (0, 0, 0.0125), '#f3f2ee')]
    for s in (-1, 1):
        p.append(bx('fw', (L, t, Hh), (0, s * (W / 2 - t / 2), Hh / 2), '#f3f2ee'))
        p.append(bx('fw', (t, W - 2 * t, Hh), (s * (L / 2 - t / 2), 0, Hh / 2), '#f3f2ee'))
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=6, y_segments=4, size=0.5)
    for v in bm.verts:
        v.co.x *= (L - 2 * t) / 1.0; v.co.y *= (W - 2 * t) / 1.0
        v.co.z = 0.115 + 0.018 * noise.noise(v.co * 25)
    ice = H.mesh_from_bm('ice', bm); smooth(ice, 180)
    paint(ice, lambda co, n: mix('#dfe9ee', '#b9cdd8', noise.noise(co * 40) * 0.5 + 0.5))
    p.append(ice)
    return finish(p, 'mp_fishbox', 0.25)


def mackerel():
    """고등어(길이 0.36): 몸(납작한 방추) + 꼬리지느러미, 등 푸른 물결 줄·은빛 배"""
    ob = sphere('mk', 1.0, 10, 5)
    for v in ob.data.vertices:
        x = v.co.x
        v.co.x *= 0.15; v.co.y *= 0.028 * (1 - 0.5 * max(0, x) ** 2); v.co.z *= 0.034 * (1 - 0.6 * max(0, x) ** 2)
    ob.location = (-0.02, 0, 0.03)
    bpy.context.view_layer.update()
    paint(ob, lambda co, n: mix('#c9ced2', '#2f4a52', (co.z - 0.022) * 60 + max(0, math.sin(co.x * 160 + co.y * 300)) * 0.4))
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in ((0.12, 0, 0.03), (0.2, 0, 0.065), (0.17, 0, 0.03), (0.2, 0, -0.005))]
    bm.faces.new(vs)
    tail = H.mesh_from_bm('tail', bm)
    tail.location.z = 0.0
    solid(tail, '#4a5f66')
    return finish([ob, tail], 'mp_mackerel', 0.3)


def fishchunk():
    """생선 토막(지름 0.12 × 0.09, 두께 0.04): 분홍 살 + 은빛 껍질 테"""
    ob = lathe('ch', [(0.0, 0.0), (0.055, 0.0), (0.06, 0.02), (0.055, 0.04), (0.0, 0.04)], (0, 0, 0), 12)
    ob.scale = (1, 0.72, 1)
    bpy.context.view_layer.update()
    paint(ob, lambda co, n: '#c9ced0' if abs(n.z) < 0.6 else mix('#e7a089', '#f2c3ad', (abs(co.x) + abs(co.y)) * 9))
    return finish([ob], 'mp_fishchunk', 0.35)


def tteok():
    """떡 쟁반(0.42 × 0.3 스테인리스) + 인절미 3 × 3 줄(콩고물 노란빛)"""
    p = [bx('tr', (0.42, 0.3, 0.02), (0, 0, 0.01), '#bfc3c4')]
    for i in range(3):
        for j in range(3):
            p.append(bx('tk', (0.1, 0.075, 0.035), (-0.12 + i * 0.12, -0.085 + j * 0.085, 0.038), '#d9b26a'))
    return finish(p, 'mp_tteok', 0.8)


def siru():
    """시루(질그릇 찜기, 지름 0.42 · 높이 0.3) + 손잡이 둘"""
    ob = lathe('sr', [(0.0, 0.0), (0.15, 0.0), (0.2, 0.18), (0.21, 0.28), (0.225, 0.3), (0.205, 0.3), (0.195, 0.28), (0.185, 0.19), (0.14, 0.02), (0.0, 0.02)], (0, 0, 0), 12)
    paint(ob, lambda co, n: mix('#9c5a3a', '#7d452c', noise.noise(co * 20) * 0.5 + 0.3))
    p = [ob]
    for s in (-1, 1):
        p.append(bx('sh', (0.06, 0.05, 0.03), (s * 0.215, 0, 0.21), '#8a4d31'))
    return finish(p, 'mp_siru', 0.85)


def ricesack():
    """쌀자루 20 kg(0.62 × 0.4 × 0.18, 누운 것): 크림 짠 자루 + 초록 띠(글자 없음) + 묶은 귀"""
    ob = H.pillow('rs', (0.62, 0.4, 0.18), (0, 0, 0.09), 0.35, 0.6, level=1)
    paint(ob, lambda co, n: '#5f8a52' if abs(co.x + 0.05) < 0.07 and co.z > 0.06 else mix('#eae2cf', '#d9cfb8', noise.noise(co * 80) * 0.5 + 0.5))
    ears = [bx('ear', (0.05, 0.06, 0.05), (s * 0.31, 0, 0.09), '#d9cfb8', 0.015) for s in (-1, 1)]
    return finish([ob] + ears, 'mp_ricesack', 0.9)


def bowls():
    """스테인리스 밥그릇 탑(지름 0.15, 6개 포갬)"""
    p = []
    for k in range(4):
        z = k * 0.022
        b = lathe('bw', [(0.045, z), (0.07, z + 0.045), (0.075, z + 0.055)], (0, 0, 0), 9)
        paint(b, lambda co, n: mix('#dfe2e3', '#9ea4a8', 0.5 + 0.5 * n.x))
        p.append(b)
    return finish(p, 'mp_bowls', 0.2)


def basin():
    """빨간 고무 대야(지름 0.62, 높이 0.2)"""
    ob = lathe('bs', [(0.0, 0.0), (0.24, 0.0), (0.3, 0.18), (0.31, 0.2), (0.29, 0.2), (0.28, 0.185), (0.225, 0.015), (0.0, 0.015)], (0, 0, 0), 14)
    paint(ob, lambda co, n: mix('#a8392f', '#8c2e27', noise.noise(co * 15) * 0.5 + 0.4))
    return finish([ob], 'mp_basin', 0.75)


def cart():
    """손수레(바닥 1.1 × 0.65 철판 + 테 + 바퀴 둘 + 받침 다리 + 손잡이)"""
    g, dk = '#5d6a73', '#2e3134'
    p = [bx('bed', (1.1, 0.65, 0.03), (0, 0, 0.36), '#8c969c')]
    for s in (-1, 1):
        p.append(bx('rim', (1.1, 0.03, 0.08), (0, s * 0.31, 0.41), g))
        p.append(bx('leg', (0.04, 0.04, 0.34), (-0.48, s * 0.27, 0.17), g))
        p.append(bx('hd', (0.55, 0.03, 0.03), (0.78, s * 0.28, 0.58), g))
        w = lathe('wh', [(0.0, -0.04), (0.17, -0.04), (0.18, 0.0), (0.17, 0.04), (0.0, 0.04)], (0, 0, 0), 10)
        w.rotation_euler = (math.radians(90), 0, 0); w.location = (0.25, s * 0.37, 0.18)
        p.append(solid(w, dk))
    p[-1].location.z = 0.18
    p.append(bx('rim', (0.03, 0.65, 0.08), (-0.54, 0, 0.41), g))
    p.append(bx('hb', (0.03, 0.6, 0.03), (1.05, 0, 0.58), '#c45a4a'))
    p.append(bx('ax', (0.04, 0.78, 0.04), (0.25, 0, 0.18), dk))
    return finish(p, 'mp_cart', 0.5)


def stool():
    """둥근 플라스틱 의자(지름 0.3, 높이 0.45) — 시장 어디에나 있는 빨간 의자"""
    top = lathe('st', [(0.15, 0.43), (0.155, 0.45), (0.0, 0.452)], (0, 0, 0), 12)
    p = [solid(top, '#b6463b')]
    for k in range(4):
        a = math.tau * (k + 0.5) / 4
        l = bx('lg', (0.05, 0.03, 0.44), (math.cos(a) * 0.12, math.sin(a) * 0.12, 0.22), '#a63e34')
        l.rotation_euler = (math.sin(a) * 0.12, -math.cos(a) * 0.12, a)
        p.append(l)
    ring = lathe('rg', [(0.152, 0.12), (0.152, 0.14)], (0, 0, 0), 12)
    p.append(solid(ring, '#a63e34'))
    return finish(p, 'mp_stool', 0.55)


def build():
    """18종을 원점에 만들어 {종류: 물체} 로 돌려줌"""
    fns = dict(crate=crate, tangerine=tangerine, apple=apple, basket=basket, scallion=scallion, radish=radish, cabbage=cabbage,
               bucket=bucket, fishbox=fishbox, mackerel=mackerel, fishchunk=fishchunk, tteok=tteok, siru=siru, ricesack=ricesack,
               bowls=bowls, basin=basin, cart=cart, stool=stool)
    out = {}
    for n in NAMES:
        before = set(bpy.data.objects)
        out[n] = fns[n]()
        for o in set(bpy.data.objects) - before - {out[n]}:   # 합칠 때 빠진 조각(없어야 함) 지우기
            bpy.data.objects.remove(o, do_unlink=True)
    print('TRIS props one each', sum(tris(o) for o in out.values()))
    import market_deco as MD   # (v2) 진열 장식(움직이지 않음, meta.deco)
    MD.build(out)
    for n in MD.NAMES:
        print('PROP %-12s tris %4d' % (n, tris(out[n])))
    return out


def export(objs, path=OUT):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_texcoords=False,
                              export_normals=True, export_materials='EXPORT', export_yup=True, export_vertex_color='ACTIVE',
                              export_animations=False, export_cameras=False, export_lights=False, export_extras=True)
    print('EXPORTED', path, os.path.getsize(path))


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    export(list(build().values()))

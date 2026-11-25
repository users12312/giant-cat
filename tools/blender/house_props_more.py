# 더 많은 작은 물건(11-26 ④ '부숴 먹고 떨어뜨리는 것 늘리기'): 접시·컵·과일 그릇·생선·과자 봉지·시리얼 상자·잡지·화분(스킨답서스)·냄비.
# house_props.py build() 가 부르고 같은 house-props.glb 로 내보냄(도우미 finish·shatter·sphere·tube·mat_vc·paint·mix 를 받아 씀 — 그쪽을 다시 불러오면 build 가 두 번 돎).
# 같은 결: 둥근 모서리·따뜻한 단색 몇 개·저폴리, 상표·글자 없음. 원점 = 몸통(첫 물체 = 물리 모양) 상자 가운데. 블렌더 x → three x, 블렌더 y → three -z, 블렌더 z → three y.
# 깨지는 것(접시·컵·그릇·화분)은 'p_<id>_s<n>' 조각을 함께. 생선·과자 봉지는 먹는 것(lab/house/catEat.ts).
import bpy, bmesh, math, random
from mathutils import Vector
import house_lib as H
from house_lib import rbox, pillow, lathe, mat, setmat, smooth

TAU = math.pi * 2


def plate(h):
    """접시 지름 22 cm·높이 2.2 cm: 크림 유광 + 테라코타 테두리 띠(꼭짓점 색)"""
    ob = lathe('pl', [(0, 0), (0.07, 0), (0.075, 0.004), (0.072, 0.008), (0.09, 0.012), (0.11, 0.02), (0.11, 0.022), (0.106, 0.022),
                      (0.088, 0.015), (0.07, 0.011), (0, 0.011)], (0, 0, 0), 32, None)
    setmat(ob, h['vc_gloss'])
    h['paint'](ob, lambda co, n: '#c9805a' if 0.097 < Vector((co.x, co.y)).length < 0.103 and co.z > 0.012 else '#efe9df')
    return h['finish'](ob, 'p_plate')


def cup(h):
    """손잡이 없는 컵(지름 7 cm·높이 9 cm): 세이지 유광, 입술 둥글게"""
    ob = lathe('cp', [(0, 0), (0.03, 0), (0.033, 0.004), (0.036, 0.085), (0.0355, 0.09), (0.032, 0.09), (0.0325, 0.012), (0, 0.01)], (0, 0, 0), 28, None)
    setmat(ob, mat('p_sagegl', '#9fb69c', rough=0.18))
    return h['finish'](ob, 'p_cup')


def bowl(h):
    """과일 그릇 지름 20 cm·높이 6.5 cm: 안쪽 크림, 바깥 옅은 청자"""
    ob = lathe('bw', [(0, 0), (0.05, 0), (0.055, 0.006), (0.085, 0.035), (0.1, 0.062), (0.1, 0.065), (0.096, 0.065), (0.08, 0.036), (0.048, 0.012), (0, 0.01)], (0, 0, 0), 32, None)
    setmat(ob, h['vc_gloss'])
    h['paint'](ob, lambda co, n: '#efe9df' if n.z > 0.25 and Vector((co.x, co.y)).length < 0.097 else '#a9c1c4')
    return h['finish'](ob, 'p_bowl')


def fish(h):
    """생선 한 마리(길이 18 cm, 통통한 저폴리): 등 청회색·배 크림, 꼬리 지느러미, 눈 점. 블렌더 y 방향으로 누움"""
    body = h['sphere']('fs', 1.0, 16, 10)
    body.scale = (0.028, 0.075, 0.022)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.select_all(action='DESELECT'); body.select_set(True)
    bpy.ops.object.transform_apply(scale=True)
    for v in body.data.vertices:  # 꼬리 쪽(-y)이 가늘게
        t = max(0.0, -v.co.y / 0.075)
        v.co.x *= 1 - 0.55 * t; v.co.z *= 1 - 0.45 * t
    setmat(body, h['vc_matte'])
    h['paint'](body, lambda co, n: '#1d1f22' if (co.y > 0.05 and co.z > 0.004 and abs(abs(co.x) - 0.017) < 0.006 and abs(co.z - 0.008) < 0.005)
               else h['mix']('#e9e1cf', '#6f8496', (co.z / 0.022) * 1.4 + 0.45))
    bm = bmesh.new()  # 꼬리: 납작한 부채꼴
    vs = [bm.verts.new(p) for p in ((0, -0.068, 0), (-0.003, -0.1, 0.022), (0.003, -0.1, 0.022), (-0.003, -0.1, -0.022), (0.003, -0.1, -0.022))]
    bm.faces.new((vs[0], vs[1], vs[2])); bm.faces.new((vs[0], vs[4], vs[3])); bm.faces.new((vs[0], vs[2], vs[4])); bm.faces.new((vs[0], vs[3], vs[1]))
    bm.faces.new((vs[1], vs[3], vs[4], vs[2]))
    tail = H.mesh_from_bm('fs_t', bm)
    setmat(tail, h['vc_matte']); h['paint'](tail, lambda co, n: '#6f8496')
    return h['finish']([body, tail], 'p_fish')


def snack(h):
    """과자 봉지(14 × 20 × 6 cm, 세워 둠): 부푼 베개 모양 + 위아래 톱니 이음매, 겨자색에 크림 동그라미(글자 없음)"""
    bag = pillow('sn', (0.14, 0.17, 0.05), (0, 0, 0.1), 0.9, 0.3, None, rot=(math.pi / 2, 0, 0), level=2)  # 누운 베개를 세움(부푼 쪽 = 앞뒤)
    setmat(bag, h['vc_matte'])
    h['paint'](bag, lambda co, n: '#f2ead8' if (abs(n.z) > 0.5 and (co.x ** 2 + co.y ** 2) < 0.035 ** 2) else ('#b4483d' if abs(co.y) > 0.066 else '#e0a43c'))
    obs = [bag]
    for z in (0.012, 0.188):  # 이음매
        s = rbox('sn_seam', (0.142, 0.012, 0.022), (0, 0, z), 0.003, 1, None)
        setmat(s, h['vc_matte']); h['paint'](s, lambda co, n: '#b4483d'); obs.append(s)
    return h['finish'](obs, 'p_snack')


def cereal(h):
    """시리얼 상자 19 × 7 × 28 cm: 주황 상자 + 앞뒤에 크림 그릇 그림(동그라미 둘), 글자 없음"""
    ob = rbox('cr', (0.19, 0.07, 0.28), (0, 0, 0.14), 0.004, 2, None)
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=3, use_grid_fill=True)
    bm.to_mesh(ob.data); bm.free()
    setmat(ob, h['vc_matte'])
    def col(co, n):  # 물체 좌표(가운데 0, 높이 -0.14~0.14)
        if abs(n.y) > 0.5:
            if (co.x ** 2 + ((co.z + 0.04) * 1.6) ** 2) < 0.06 ** 2 and co.z < -0.04: return '#f2ead8'  # 그릇
            if (co.x - 0.02) ** 2 + (co.z + 0.02) ** 2 < 0.03 ** 2: return '#e8c25a'  # 시리얼 알
            if co.z > 0.10: return '#3f5a78'
        return '#d9653b'
    h['paint'](ob, col)
    return h['finish'](ob, 'p_cereal')


def magazine(h):
    """잡지 21 × 28 × 0.8 cm: 흰 표지(three 에서 권마다 색) + 아래 반 색 띠, 종이 옆면 크림"""
    ob = rbox('mg', (0.21, 0.28, 0.008), (0, 0, 0.004), 0.002, 1, None)
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=3, use_grid_fill=True)
    bm.to_mesh(ob.data); bm.free()
    setmat(ob, h['vc_matte'])
    h['paint'](ob, lambda co, n: '#efe6d2' if abs(n.z) < 0.5 else ('#ffffff' if co.y > -0.03 else '#d8d0c4'))
    return h['finish'](ob, 'p_magazine')


def plant(h):
    """스킨답서스 화분: 흰 유광 화분(지름 18 cm·높이 14 cm) + 흙 + 하트 잎 14장이 둥글게 늘어짐"""
    pot = lathe('pt', [(0, 0), (0.07, 0), (0.075, 0.004), (0.09, 0.13), (0.092, 0.14), (0.084, 0.14), (0.082, 0.125), (0, 0.125)], (0, 0, 0), 28, None)
    setmat(pot, h['vc_gloss']); h['paint'](pot, lambda co, n: '#eeebe5' if co.z > 0.02 else '#c9805a')
    soil = lathe('pt_s', [(0, 0.126), (0.082, 0.126), (0.082, 0.128), (0, 0.128)], (0, 0, 0), 16, None)
    setmat(soil, h['vc_matte']); h['paint'](soil, lambda co, n: '#3b2c22')
    rnd = random.Random(11)
    obs = [pot, soil]
    for i in range(14):
        a = i / 14 * TAU + rnd.uniform(-0.2, 0.2)
        rad = 0.03 + (i % 3) * 0.03
        lf = h['sphere']('pt_l', 1.0, 8, 5)
        ln = 0.05 + rnd.uniform(0, 0.02)
        lf.scale = (ln * 0.5, ln * 0.6, ln * 0.12)
        bpy.context.view_layer.update()
        for v in lf.data.vertices:  # 하트: 끝이 뾰족, 밑이 오목
            if v.co.y > 0: v.co.x *= 1 - 0.7 * v.co.y
            elif abs(v.co.x) < 0.25: v.co.y += 0.25 * (0.25 - abs(v.co.x))
        droop = math.radians(15 + (i % 3) * 25)
        lf.rotation_euler = (-droop, 0, a - math.pi / 2)
        lf.location = (math.cos(a) * rad, math.sin(a) * rad, 0.15 + (2 - i % 3) * 0.035)
        bpy.context.view_layer.objects.active = lf
        bpy.ops.object.select_all(action='DESELECT'); lf.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        setmat(lf, h['vc_gloss'])
        tone = rnd.random()
        h['paint'](lf, lambda co, n, tone=tone: h['mix'](h['mix']('#5d8a4a', '#86ad5e', tone), '#d9d88a', 0.25 if (co.x * 7 + co.y * 5) % 0.02 < 0.004 else 0))
        obs.append(lf)
    return h['finish'](obs, 'p_plant')


def pot(h):
    """냄비 지름 22 cm·높이 12 cm: 무광 은회색 + 뚜껑·꼭지·손잡이 둘(짙은 색)"""
    body = lathe('pn', [(0, 0), (0.1, 0), (0.105, 0.005), (0.11, 0.1), (0.112, 0.103), (0, 0.103)], (0, 0, 0), 32, None)
    setmat(body, h['vc_metal']); h['paint'](body, lambda co, n: '#a7adb3')
    lid = lathe('pn_l', [(0.113, 0.102), (0.113, 0.106), (0.08, 0.118), (0.0, 0.122)], (0, 0, 0), 32, None)
    setmat(lid, h['vc_metal']); h['paint'](lid, lambda co, n: '#c3c7cb')
    knob = lathe('pn_k', [(0, 0.12), (0.014, 0.12), (0.016, 0.135), (0, 0.137)], (0, 0, 0), 14, None)
    setmat(knob, h['vc_metal']); h['paint'](knob, lambda co, n: '#2f3033')
    obs = [body, lid, knob]
    for s in (-1, 1):
        hd = rbox('pn_h', (0.04, 0.03, 0.014), (s * 0.128, 0, 0.085), 0.006, 2, None)
        setmat(hd, h['vc_metal']); h['paint'](hd, lambda co, n: '#2f3033'); obs.append(hd)
    return h['finish'](obs, 'p_pot')


def build(h):
    """h = house_props 도우미(finish·shatter·sphere·paint·mix·mat_vc). 돌려줌: (물건들, 조각들)"""
    h = dict(h)
    h['vc_gloss'] = h['mat_vc']('p_vcgloss', 0.2)
    h['vc_matte'] = h['mat_vc']('p_vcmatte', 0.75)
    h['vc_metal'] = h['mat_vc']('p_vcmetal', 0.38)
    props = [plate(h), cup(h), bowl(h), fish(h), snack(h), cereal(h), magazine(h), plant(h), pot(h)]
    shards = []
    for ob, n, seed in ((props[0], 6, 21), (props[1], 6, 22), (props[2], 6, 23), (props[7], 7, 24)):
        shards += h['shatter'](ob, n, seed)
    print('TRIS more', sum(H.tris(o) for o in props), 'shards', sum(H.tris(o) for o in shards))
    return props, shards

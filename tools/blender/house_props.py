# 거실 놀이 물건 15개(11-23 식탁 아빠 머그·볼펜 보탬, 실제 생김새·치수를 사진 보고 따라 만듦, 참고 사진 참고그림/물건/ — git 에 안 올림, 게임에 안 넣음).
# 방(house_room.py)과 같은 결: 둥근 모서리·같은 재질 표(크림·오크·그레이지·테라코타·초록), 상표·글자 없음.
# 깨지는 것(머그 둘·꽃병·작은 화분)은 같은 모델을 미리 조각 내 'p_<id>_s<n>' 로 함께 내보냄(물체 원점 = 물건 가운데, 조각은 제자리).
# 사용: blender -b --python tools/blender/house_props.py → _원본모델/house/house-props.glb (gltfpack 은 build_house_props.sh)
import bpy, bmesh, math, os, random, sys
sys.path.insert(0, os.path.dirname(__file__))
from mathutils import Vector, Matrix, noise
import house_lib as H
from house_lib import rbox, pillow, lathe, mat, lin, setmat, join, smooth, tris

TAU = math.pi * 2
OUT = os.environ.get('PROPS_OUT') or os.path.join(H.WORK, 'house-props.glb')  # 다른 담당과 겹치지 않게 시험 빌드는 PROPS_OUT 로 따로
random.seed(7)


def mat_vc(name, rough=0.5, sheen=0.0, spec=0.5):
    """꼭짓점 색(Col)을 바탕색으로 쓰는 재질(glTF COLOR_0 → three vertexColors)"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes.get('Principled BSDF')
    b.inputs['Roughness'].default_value = rough
    if 'Specular IOR Level' in b.inputs: b.inputs['Specular IOR Level'].default_value = spec
    if sheen and 'Sheen Weight' in b.inputs: b.inputs['Sheen Weight'].default_value = sheen
    vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
    nt.links.new(vc.outputs['Color'], b.inputs['Base Color'])
    return m


def paint(ob, fn):
    """꼭짓점마다 색 fn(위치, 법선) → '#rrggbb' 또는 (r,g,b) 선형"""
    me = ob.data
    at = me.color_attributes.get('Col') or me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for v in me.vertices:
        c = fn(v.co, v.normal)
        c = lin(c) if isinstance(c, str) else c
        at.data[v.index].color = (*c, 1.0)
    return ob


def mix(a, b, t):
    a, b = lin(a) if isinstance(a, str) else a, lin(b) if isinstance(b, str) else b
    t = max(0.0, min(1.0, t))
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def sphere(name, r, seg=24, rings=14, at=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    ob = H.mesh_from_bm(name, bm)
    ob.location = at
    smooth(ob, 180)
    return ob


def tube(name, pts, r, m, res=10, bevel_res=4):
    """곡선 관(손잡이·줄기): pts = 점들(부드러운 곡선)"""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'
    cu.bevel_depth = r; cu.bevel_resolution = bevel_res; cu.resolution_u = res; cu.use_fill_caps = True
    sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts): p.co = (*q, 1)
    sp.use_endpoint_u = True; sp.order_u = 3
    ob = H.link(bpy.data.objects.new(name, cu))
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.ops.object.convert(target='MESH')
    ob = bpy.context.view_layer.objects.active
    setmat(ob, m); smooth(ob, 180)
    return ob


def finish(obs, name):
    """하나로 합치고 원점 = 몸통(첫 물체, 물리 모양과 같은 부분)의 상자 가운데, 위치 0"""
    core = obs[0] if isinstance(obs, list) else obs
    bpy.context.view_layer.update()
    cb = [core.matrix_world @ Vector(c) for c in core.bound_box]
    cc = sum(cb, Vector()) / 8
    ob = join(obs, name) if isinstance(obs, list) else obs
    ob.name = name
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ob.data.transform(Matrix.Translation(-cc))
    ob.location = (0, 0, 0)
    ob['prop'] = name
    print('PROP %-14s tris %5d size %.3f %.3f %.3f' % (name, tris(ob), *(ob.dimensions)))
    return ob


def shatter(ob, n, seed):
    """조각 내기: 겉면 위 씨앗 n 개에 가까운 면끼리 묶음(불규칙한 조각). 조각은 물건 원점 그대로(제자리)"""
    rnd = random.Random(seed)
    me = ob.data
    cs = [p.center.copy() for p in me.polygons]
    seeds = [cs[rnd.randrange(len(cs))] for _ in range(n)]
    out = []
    for k in range(n):
        bm = bmesh.new(); bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        kill = [f for f in bm.faces if min(range(n), key=lambda i: (f.calc_center_median() - seeds[i]).length_squared) != k]
        bmesh.ops.delete(bm, geom=kill, context='FACES')
        if not bm.faces: bm.free(); continue
        m2 = bpy.data.meshes.new(f'{ob.name}_s{k}'); bm.to_mesh(m2); bm.free()
        for mt in me.materials: m2.materials.append(mt)
        s = H.link(bpy.data.objects.new(f'{ob.name}_s{len(out)}', m2))
        s['prop'] = s.name
        out.append(s)
    return out


def M():
    return dict(
        glaze=mat('p_glaze', '#efe9df', rough=0.18),          # 유광 크림 도자기
        coral=mat('p_coral', '#c9805a', rough=0.2),           # 방의 머그 색(테라코타 유광)
        celadon=mat('p_celadon', '#a9c1c4', rough=0.15),      # 꽃병(옅은 청자)
        terra=mat('p_terra', '#b8714e', rough=0.85),          # 무광 테라코타 화분
        soil=mat('p_soil', '#3b2c22', rough=1.0),
        black=mat('p_black', '#232427', rough=0.55),          # 무광 플라스틱(리모컨)
        rubber=mat('p_rubber', '#4a4d53', rough=0.7),
        red=mat('p_red', '#b4483d', rough=0.5),
        glass=mat('p_glass', '#0b0d10', rough=0.08),          # 휴대폰 앞유리
        phone=mat('p_phone', '#3b4656', rough=0.35, metal=0.2),
        cream=mat('p_cream', '#f2ede2', rough=0.8),           # 휴지 상자 종이
        sage=mat('p_sage', '#9fb69c', rough=0.8),
        tissue=mat('p_tissue', '#fbfaf6', rough=0.95),
        cloth=mat('p_cloth', '#3f5a78', rough=0.85, sheen=0.4),   # 책 천 표지
        pages=mat('p_pages', '#efe6d2', rough=0.9),
        mustard=mat('p_mustard', '#d6a45c', rough=0.95, sheen=0.5),  # 쿠션 천
        stem=mat('p_stem', '#6f7f4f', rough=0.7),
        brown=mat('p_brown', '#5b3f28', rough=0.8),
        oak=mat('oak', tex='oak.jpg', rough=0.5),            # 방의 거실장·협탁과 같은 오크
        white=mat('p_white', '#eeebe5', rough=0.55),
        white2=mat('p_cover', '#ffffff', rough=0.7),         # 책 표지(three 에서 권마다 색)
        wax=mat('p_wax', '#f1e7d3', rough=0.7),
        oak2=mat('p_oak2', '#c49a6c', rough=0.6),
        slate=mat('p_slate', '#56708c', rough=0.22),         # 아빠 머그(짙은 청회색 유광, 11-23)
    )


def mug(m, glaze, name):
    """머그컵: 지름 8 cm·높이 9.5 cm·두께 4 mm, 입술 둥글게, 바닥 굽, C 손잡이"""
    body = lathe(name + '_b', [(0.0, 0.0), (0.033, 0.0), (0.036, 0.002), (0.0385, 0.008), (0.04, 0.03), (0.04, 0.092), (0.0392, 0.095),
                               (0.0365, 0.095), (0.036, 0.09), (0.036, 0.012), (0.0, 0.010)], (0, 0, 0), 36, glaze)
    hd = tube(name + '_h', [(0.038, 0, 0.078), (0.062, 0, 0.076), (0.067, 0, 0.05), (0.06, 0, 0.026), (0.038, 0, 0.022)], 0.0055, glaze)
    hd.scale = (1, 1.6, 1); bpy.ops.object.transform_apply(scale=True)
    return finish([body, hd], name)


def remote(m):
    """TV 리모컨 4.5 × 17 × 1.8 cm, 무광 검정 + 고무 단추(전원·방향 고리·숫자 3×4·음량/채널)"""
    obs = [rbox('rm_body', (0.045, 0.17, 0.018), (0, 0, 0.009), 0.007, 3, m['black'])]
    top = 0.018
    obs.append(lathe('rm_pw', [(0, top), (0.0045, top), (0.0045, top + 0.002), (0, top + 0.002)], (0.012, -0.068, 0), 14, m['red']))
    obs.append(lathe('rm_ring', [(0.011, top), (0.013, top), (0.013, top + 0.0018), (0.011, top + 0.0018)], (0, -0.03, 0), 24, m['rubber']))
    obs.append(lathe('rm_ok', [(0, top), (0.006, top), (0.006, top + 0.002), (0, top + 0.002)], (0, -0.03, 0), 16, m['rubber']))
    for i in range(12):
        x, y = -0.012 + (i % 3) * 0.012, 0.0 + (i // 3) * 0.011
        obs.append(rbox('rm_k', (0.008, 0.006, 0.002), (x, y, top + 0.001), 0.0015, 1, m['rubber']))
    for x in (-0.013, 0.013):
        obs.append(rbox('rm_rock', (0.008, 0.022, 0.0022), (x, 0.058, top + 0.001), 0.0035, 2, m['rubber']))
    return finish(obs, 'p_remote')


def coaster(m):
    """코르크 컵받침 지름 9.5 cm·두께 5 mm, 코르크 알갱이 무늬(꼭짓점 색)"""
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, radius=0.0475, segments=32)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for _ in range(1): bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=1, use_grid_fill=True)
    ext = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]: v.co.z += 0.005
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = H.mesh_from_bm('p_coaster', bm)
    cm = mat_vc('p_cork', 0.95)
    setmat(ob, cm); smooth(ob, 40)
    rnd = random.Random(3)
    paint(ob, lambda co, n: mix('#c79a68', '#8a5a34', (noise.noise(co * 900) * 0.5 + 0.5) ** 2 + rnd.random() * 0.25))
    return finish(ob, 'p_coaster')


def tissue(m):
    """곽 휴지 24 × 12 × 9 cm: 크림 종이 + 세이지 잎 띠, 윗면 타원 구멍에서 휴지 한 장이 솟음(글자 없음)"""
    obs = [rbox('ts_box', (0.24, 0.12, 0.09), (0, 0, 0.045), 0.004, 2, m['cream'])]
    obs.append(rbox('ts_band', (0.2405, 0.1205, 0.028), (0, 0, 0.022), 0.004, 2, m['sage']))
    obs.append(rbox('ts_slot', (0.13, 0.03, 0.002), (0, 0, 0.0905), 0.012, 3, m['brown']))
    sh = pillow('ts_sheet', (0.1, 0.012, 0.07), (0, 0, 0.12), 0.6, 0.3, m['tissue'], level=3)
    for v in sh.data.vertices:  # 휴지 끝을 물결치게 · 위로 갈수록 펼침
        t = (v.co.z + 0.035) / 0.07
        v.co.x *= 0.7 + 0.5 * t
        v.co.y += 0.012 * math.sin(v.co.x * 60) * t
    obs.append(sh)
    return finish(obs, 'p_tissue')


def succulent(m):
    """다육이(에케베리아) 테라코타 화분 지름 8 cm·높이 7 cm: 잎 3겹 장미 모양, 끝이 분홍"""
    pot = lathe('sc_pot', [(0, 0), (0.03, 0), (0.033, 0.003), (0.037, 0.055), (0.042, 0.056), (0.042, 0.07), (0.037, 0.07), (0.035, 0.058), (0, 0.058)], (0, 0, 0), 32, m['terra'])
    soil = lathe('sc_soil', [(0, 0.06), (0.035, 0.06), (0.035, 0.062), (0, 0.062)], (0, 0, 0), 24, m['soil'])
    lm = mat_vc('p_leaf', 0.55)
    leaves = []
    for ring, (cnt, rad, tilt, ln) in enumerate([(10, 0.022, 78, 0.034), (8, 0.013, 58, 0.027), (6, 0.006, 32, 0.019)]):
        for i in range(cnt):
            a = i / cnt * TAU + ring * 0.4
            lf = sphere('sc_leaf', 1.0, 8, 5)
            lf.scale = (ln * 0.42, ln * 0.5, ln * 0.16)
            bpy.context.view_layer.update()
            for v in lf.data.vertices:  # 끝을 뾰족하게
                if v.co.y > 0: v.co.x *= 1 - 0.6 * v.co.y
            lf.rotation_euler = (math.radians(-tilt), 0, a - math.pi / 2)
            lf.location = (math.cos(a) * rad, math.sin(a) * rad, 0.066 + ring * 0.006)
            bpy.context.view_layer.objects.active = lf
            bpy.ops.object.select_all(action='DESELECT'); lf.select_set(True)
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            c0 = Vector((math.cos(a) * rad, math.sin(a) * rad, 0.066))
            setmat(lf, lm)
            paint(lf, lambda co, n, c0=c0, ln=ln: mix('#8fb3a8', '#d99aa5', ((co - c0).length / ln - 0.75) * 3))
            leaves.append(lf)
    return finish([pot, soil] + leaves, 'p_succulent')


def budvase(m):
    """작은 꽃병 높이 15 cm·배 지름 7 cm·목 2.4 cm·벌어진 입(옅은 청자 유광) + 마른 꽃 두 줄기"""
    v = lathe('bv_body', [(0, 0), (0.026, 0), (0.03, 0.006), (0.035, 0.035), (0.033, 0.07), (0.016, 0.11), (0.012, 0.13), (0.016, 0.148), (0.018, 0.15),
                         (0.014, 0.15), (0.009, 0.13), (0, 0.128)], (0, 0, 0), 32, m['celadon'])
    obs = [v]
    fm = mat('p_flower', '#f3e6d8', rough=0.9)
    for dx, h, bend in ((0.004, 0.11, 0.02), (-0.005, 0.085, -0.025)):
        obs.append(tube('bv_stem', [(dx, 0, 0.11), (dx + bend * 0.3, 0.003, 0.11 + h * 0.5), (dx + bend, 0, 0.11 + h)], 0.0013, m['stem'], 6, 1))
        for k in range(5):  # 안개꽃처럼 작은 송이
            a = k * 1.3
            obs.append(sphere('bv_fl', 0.0045, 8, 5, (dx + bend + math.cos(a) * 0.006, math.sin(a) * 0.006, 0.11 + h + 0.003 * (k % 2))))
            setmat(obs[-1], fm)
    return finish(obs, 'p_budvase')


def tangerine(m):
    """귤 지름 6 cm·높이 4.8 cm, 오목오목한 껍질(작은 점 무늬 + 요철), 초록 꼭지"""
    ob = sphere('tg', 0.03, 28, 16)
    for v in ob.data.vertices:
        v.co.z *= 0.8
        v.co *= 1 + 0.012 * noise.noise(v.co * 400)
    tm = mat_vc('p_tang', 0.45)
    setmat(ob, tm)
    paint(ob, lambda co, n: mix('#f08c1d', '#e06a10', noise.noise(co * 250) * 0.5 + 0.5 + (0.3 if co.z > 0.02 else 0)))
    cap = lathe('tg_cap', [(0, 0.0235), (0.006, 0.0235), (0.004, 0.0255), (0, 0.026)], (0, 0, 0), 10, m['stem'])
    return finish([ob, cap], 'p_tangerine')


def apple(m):
    """사과 지름 7.5 cm·높이 6.8 cm, 위 오목·아래 오목, 빨강에 노란 줄무늬, 갈색 꼭지"""
    ob = sphere('ap', 0.0375, 28, 18)
    for v in ob.data.vertices:
        r = v.co.length
        z = v.co.z / r
        v.co.z *= 0.88
        v.co *= 1 - 0.18 * max(0, z) ** 8 - 0.12 * max(0, -z) ** 10   # 위아래 오목
        v.co.x *= 1 + 0.04 * max(0, z)
    am = mat_vc('p_apple', 0.35)
    setmat(ob, am)
    paint(ob, lambda co, n: mix(mix('#b8231e', '#d9452e', noise.noise(Vector((math.atan2(co.y, co.x) * 3, 0, co.z * 40))) * 0.5 + 0.5),
                                '#e8c25a', (-co.z / 0.033 - 0.4) * 1.2 + max(0, noise.noise(co * 120)) * 0.6))
    st = tube('ap_stem', [(0, 0, 0.022), (0.002, 0, 0.034), (0.006, 0, 0.041)], 0.0016, m['brown'], 6, 1)
    return finish([ob, st], 'p_apple')


def book(m):
    """양장 책 15 × 21 × 2.4 cm: 천 표지(남색) + 크림색 책장(살짝 들어감) + 둥근 등"""
    obs = [rbox('bk_c1', (0.152, 0.215, 0.003), (0, 0, 0.0015), 0.0012, 1, m['cloth']),
           rbox('bk_c2', (0.152, 0.215, 0.003), (0, 0, 0.0225), 0.0012, 1, m['cloth']),
           rbox('bk_pg', (0.146, 0.207, 0.018), (0.002, 0, 0.012), 0.001, 1, m['pages'])]
    sp = lathe('bk_sp', [(0, 0), (0.012, 0), (0.012, 0.215), (0, 0.215)], (0, 0, 0), 20, m['cloth'])
    sp.rotation_euler = (-math.pi / 2, 0, 0); sp.location = (-0.073, -0.1075, 0.012)
    sp.scale = (0.35, 1, 1)
    obs.append(sp)
    return finish(obs, 'p_book')


def cushion(m):
    """작은 쿠션 30 × 30 × 11 cm(겨자색 천, 모서리가 뾰족, 가운데 불룩)"""
    ob = pillow('p_cushion', (0.3, 0.3, 0.05), (0, 0, 0.025), 1.1, 0.55, m['mustard'], level=3)
    return finish(ob, 'p_cushion')


def phone(m):
    """휴대폰 7.2 × 15 × 0.8 cm: 짙은 남회색 몸 + 검은 앞유리(화면 꺼짐) + 뒤 카메라 섬(렌즈 둘), 글자 없음"""
    obs = [rbox('ph_body', (0.072, 0.15, 0.008), (0, 0, 0.004), 0.0035, 3, m['phone']),
           rbox('ph_glass', (0.068, 0.146, 0.0006), (0, 0, 0.0081), 0.003, 2, m['glass']),
           rbox('ph_cam', (0.022, 0.03, 0.0016), (-0.019, 0.05, -0.0006), 0.004, 2, m['phone'])]
    for y in (0.057, 0.043):
        obs.append(lathe('ph_lens', [(0, -0.0018), (0.004, -0.0018), (0.004, -0.0002), (0, -0.0002)], (-0.019, y, 0), 14, m['glass']))
    return finish(obs, 'p_phone')


def pen(m):
    """볼펜(식탁 노트북 옆, 11-23): 길이 14 cm·지름 1.1 cm, 흰 몸 + 짙은 뚜껑·끝 + 클립. 누워 있음(블렌더 y 방향 = three 물리 상자 z)"""
    body = lathe('pn_b', [(0.0, -0.07), (0.0025, -0.07), (0.0045, -0.064), (0.0055, -0.05), (0.0055, 0.05), (0.0, 0.05)], (0, 0, 0), 16, m['white'])
    cap = lathe('pn_c', [(0.0, 0.05), (0.0058, 0.05), (0.0058, 0.066), (0.004, 0.07), (0.0, 0.07)], (0, 0, 0), 16, m['black'])
    clip = rbox('pn_k', (0.0025, 0.004, 0.035), (0, 0.007, 0.05), 0.001, 1, m['black'])
    clip.location = (0.0, -0.047, 0.0062)  # 눕힌 뒤 자리(몸 위쪽, 뚜껑 근처)
    for o in (body, cap, clip):
        o.rotation_euler = (math.radians(-90), 0, 0)
    return finish([body, cap, clip], 'p_pen')


def yarn(m):
    """털실 공 지름 8 cm(분홍): 공 + 여러 방향으로 감긴 실 고리 + 풀린 실 끝"""
    ym = mat('p_yarn', '#e59bb0', rough=0.95, sheen=0.6)
    obs = [sphere('yn', 0.037, 20, 12)]
    setmat(obs[0], ym)
    rnd = random.Random(5)
    for i in range(7):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.0375, minor_radius=0.0034, major_segments=20, minor_segments=4)
        t = bpy.context.active_object
        t.rotation_euler = (rnd.uniform(0, math.pi), rnd.uniform(0, math.pi), rnd.uniform(0, math.pi))
        setmat(t, ym); smooth(t, 180); obs.append(t)
    obs.append(tube('yn_tail', [(0.035, 0, -0.012), (0.05, 0.01, -0.03), (0.075, 0.02, -0.036), (0.1, 0.012, -0.036)], 0.0028, ym, 8, 2))
    return finish(obs, 'p_yarn')


# ======================= 긴 벽 선반(소파 뒤 벽) + 선반 소품(책·액자·초·나무 새) =======================
# 선반 자리·길이는 lab/house/catHouseWorld.ts SHELVES 와 같게(three: x 같음, 높이 = 블렌더 z, 깊이 = 블렌더 -y)
SHELVES = [(-0.4, 2.2, 1.2), (-1.8, 0.9, 1.55)]   # (x0, x1, 윗면 높이), 깊이 0.2 m, 두께 3 cm


def shelf(m, i):
    x0, x1, top = SHELVES[i]
    L = x1 - x0
    board = rbox(f'sh_b{i}', (L, 0.2, 0.03), (0, 0, -0.015), 0.004, 2, m['oak'])
    H.box_uv(board, 0.6)
    obs = [board]
    n = max(2, int(L / 0.8) + 1)
    for k in range(n):  # 흰 받침쇠(ㄱ자)
        x = -L / 2 + 0.12 + k * (L - 0.24) / (n - 1)
        obs.append(rbox('sh_br', (0.02, 0.012, 0.12), (x, -0.094, -0.09), 0.003, 1, m['white']))  # 벽 쪽(블렌더 -y = three +z)
        obs.append(rbox('sh_br2', (0.02, 0.16, 0.012), (x, -0.02, -0.036), 0.003, 1, m['white']))
    ob = finish(obs, f'p_shelf{i + 1}')
    return ob


def sbook(m):
    """선반 책 한 권(크기 1 × 1 × 1, three 에서 권마다 늘임·색): 표지(흰 → 인스턴스 색) / 책장(크림)"""
    cover = rbox('p_sbook_cover', (1.0, 1.0, 1.0), (0, 0, 0), 0.04, 2, m['white2'])
    pages = rbox('p_sbook_pages', (0.9, 0.96, 0.9), (0.0, 0.03, 0.0), 0.02, 1, m['pages'])
    a = finish(cover, 'p_sbook_cover'); b = finish(pages, 'p_sbook_pages')
    b.data.transform(Matrix.Translation((0, -0.03, 0.06)))   # 책장은 표지 안쪽 위로 살짝(위에서 크림색이 보임), 등 반대쪽으로
    return [a, b]


def frame(m):
    """세워 둔 액자 13 × 18 cm(오크 틀 + 파스텔 풍경 그림: 꼭짓점 색, 글자·사람 없음) + 뒤 받침"""
    fr = rbox('fr_f', (0.13, 0.014, 0.18), (0, 0, 0.09), 0.003, 1, m['oak'])
    H.box_uv(fr, 0.3)
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=12, y_segments=16, size=0.5)
    pic = H.mesh_from_bm('fr_p', bm)
    pic.scale = (0.106, 0.156, 1); pic.rotation_euler = (math.pi / 2, 0, 0); pic.location = (0, -0.0075, 0.09)
    bpy.context.view_layer.objects.active = pic
    bpy.ops.object.select_all(action='DESELECT'); pic.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    pm = mat_vc('p_pic', 0.6)
    setmat(pic, pm)
    def col(co, n):
        u, v = (co.x + 0.053) / 0.106, (co.z - 0.012) / 0.156
        hill = 0.38 + 0.12 * math.sin(u * 5.5)
        if v < hill - 0.12: return mix('#8fae8a', '#7a9b77', u)
        if v < hill: return mix('#b9cfa6', '#a6c198', u)
        if (u - 0.7) ** 2 + (v - 0.72) ** 2 < 0.012: return '#f6c77d'
        return mix('#f3dcc8', '#bfd6e3', v)
    paint(pic, col)
    leg = rbox('fr_l', (0.03, 0.08, 0.006), (0, 0.035, 0.05), 0.002, 1, m['oak'])
    leg.rotation_euler = (math.radians(-55), 0, 0)
    return finish([fr, pic, leg], 'p_frame')


def candle(m):
    """기둥 초 지름 6 cm·높이 8 cm(크림) + 심지"""
    c = lathe('cd', [(0, 0), (0.03, 0), (0.03, 0.078), (0.027, 0.08), (0.0, 0.077)], (0, 0, 0), 24, m['wax'])
    w = tube('cd_w', [(0, 0, 0.076), (0.001, 0, 0.088), (0.003, 0, 0.094)], 0.0012, m['brown'], 4, 1)
    return finish([c, w], 'p_candle')


def bird(m):
    """나무 새 장식(통통한 몸 + 부리 + 받침), 높이 7 cm"""
    body = sphere('bd_b', 0.03, 18, 12, (0, 0, 0.042))
    for v in body.data.vertices:
        v.co.y *= 1.35; v.co.z *= 0.9
        if v.co.y > 0.015: v.co.z += (v.co.y - 0.015) * 0.6   # 꼬리 쪽 들림
    setmat(body, m['oak2'])
    head = sphere('bd_h', 0.017, 14, 10, (0, -0.032, 0.066)); setmat(head, m['oak2'])
    beak = lathe('bd_k', [(0.006, 0), (0.0, 0.014)], (0, 0, 0), 10, m['brown'])
    beak.rotation_euler = (math.pi / 2, 0, 0); beak.location = (0, -0.047, 0.066)
    base = lathe('bd_s', [(0, 0), (0.026, 0), (0.026, 0.012), (0, 0.012)], (0, 0, 0), 20, m['white'])
    return finish([body, base, head, beak], 'p_bird')


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    m = M()
    props = [mug(m, m['glaze'], 'p_mug'), mug(m, m['coral'], 'p_mug2'), remote(m), coaster(m), tissue(m), succulent(m), budvase(m),
             tangerine(m), apple(m), book(m), cushion(m), phone(m), yarn(m), mug(m, m['slate'], 'p_mug3'), pen(m)]
    extra = [shelf(m, 0), shelf(m, 1), *sbook(m), frame(m), candle(m), bird(m)]
    shards = []
    for ob, n, seed in ((props[0], 7, 1), (props[1], 7, 2), (props[5], 6, 3), (props[6], 6, 4), (props[13], 7, 5)):
        shards += shatter(ob, n, seed)
    import house_props_more  # 11-26 더 많은 물건(접시·컵·그릇·생선·과자·시리얼·잡지·화분·냄비)
    more, more_sh = house_props_more.build(dict(finish=finish, shatter=shatter, sphere=sphere, paint=paint, mix=mix, mat_vc=mat_vc))
    props += more; shards += more_sh
    import house_props_hide  # 11-26 ⑤ 숨을 곳 소품(택배 상자·창가 선반, 움직이지 않음)
    extra += house_props_hide.build(dict(finish=finish, paint=paint, mat_vc=mat_vc))
    total = sum(tris(o) for o in props)
    print('TRIS props', total, 'shards', sum(tris(o) for o in shards))
    bpy.ops.object.select_all(action='DESELECT')
    print('TRIS shelf', sum(tris(o) for o in extra))
    import house_props_big  # 큰 물건(의자·식탁·노트북·바구니·로봇·캣타워·책장·TV·스탠드·냉장고 문) — 같은 glb 로
    big = house_props_big.build()
    bpy.ops.object.select_all(action='DESELECT')
    for o in props + shards + extra + big: o.select_set(True)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_texcoords=True,
                              export_normals=True, export_materials='EXPORT', export_image_format='WEBP', export_yup=True,
                              export_animations=False, export_cameras=False, export_lights=False, export_extras=True)
    print('EXPORTED', OUT, os.path.getsize(OUT))


build()

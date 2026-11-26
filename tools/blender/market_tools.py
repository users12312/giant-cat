# 시장 상인 손 도구 3종(11-26 사장님 '생선상인은 그에 맞는 무기? 빗자루처럼'): 때리지 않고 쫓아내는 도구.
#  mt_dipper 물바가지(생선, 길이 약 0.36 m) + mt_water 바가지 속 물(떴을 때만 보임) · mt_fan 둥근 부채(떡, 약 0.40 m) · mt_broom 수수 빗자루(순찰, 약 1.2 m)
# 실제 치수 · 꼭짓점 색 재질(시장 물건 market_props.py 와 같은 방식) · 상표·글자 없음.
# 기준(블렌더): 원점 = 손이 쥐는 곳 · 쓰는 끝(바가지·부채 날·빗자루 머리)은 +z · 넓은 면(바가지 입·부채 면·빗자루 면)은 -y 를 봄
#   → glTF(three): 쓰는 끝 +y · 넓은 면 +z. lab/market/merchantTools.ts 가 손 자리에 붙임.
# 사용: blender -b --python tools/blender/market_tools.py → _원본모델/market/market-tools.glb → gltfpack(ONLY=tools sh tools/blender/build_market.sh)
import bpy, bmesh, math, os, sys, random
sys.path.insert(0, os.path.dirname(__file__))
from mathutils import Vector, noise
import house_lib as H
from house_lib import rbox, lathe, smooth, tris
from market_props import vcmat, paint, solid, mix

OUT = os.path.join(H.ROOT, '_원본모델', 'market', 'market-tools.glb')


def keep(parts, name, rough):
    """하나로 합침(원점 = 쥐는 곳 그대로) · 재질 = 꼭짓점 색 하나"""
    bpy.context.view_layer.update()
    for o in parts:
        o.data.materials.clear()
    ob = H.join(parts, name) if len(parts) > 1 else parts[0]
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ob.name = name
    ob.data.materials.append(vcmat(rough))
    print('TOOL %-10s tris %4d size %.2f %.2f %.2f' % (name, tris(ob), *ob.dimensions))
    return ob


def place(ob, rot=None, at=(0, 0, 0)):
    if rot:
        ob.rotation_euler = rot
    ob.location = at
    bpy.context.view_layer.update()
    return ob


# ---------- 물바가지(손잡이 달린 플라스틱 바가지, 빨강) ----------
BOWL_C = 0.245   # 바가지 입 가운데(z)


def dipper():
    # 바가지: 두께 있는 그릇(바깥 → 테 → 안), 입이 -y 를 봄
    prof = [(0.0, 0.0), (0.03, 0.003), (0.056, 0.016), (0.072, 0.034), (0.08, 0.055), (0.082, 0.07), (0.079, 0.075),
            (0.075, 0.07), (0.072, 0.054), (0.064, 0.034), (0.048, 0.016), (0.024, 0.007), (0.0, 0.005)]
    b = lathe('dp', prof, (0, 0, 0), 18)
    place(b, (math.radians(90), 0, 0), (0, 0.068, BOWL_C))
    paint(b, lambda co, n: '#e46a52' if co.y < 0.0 else mix('#d04634', '#b83a2c', (co.y - 0.02) * 12))
    # 손잡이: 납작한 둥근 막대(테에서 쥐는 곳까지) + 끝 둥근 머리 + 걸이 구멍 자국
    hd = rbox('dh', (0.032, 0.013, 0.2), (0, 0.004, 0.07), 0.006, 2)
    paint(hd, lambda co, n: '#cf4533')
    knob = rbox('dk', (0.04, 0.015, 0.04), (0, 0.004, -0.03), 0.014, 3)
    paint(knob, lambda co, n: '#cf4533')
    hole = lathe('dhole', [(0.0075, -0.0085), (0.0075, 0.0085)], (0, 0, 0), 10)
    place(hole, (math.radians(90), 0, 0), (0, 0.004, -0.032))
    solid(hole, '#5e2018')
    # 손잡이와 그릇 잇는 목(살짝 두툼)
    neck = rbox('dn', (0.04, 0.018, 0.035), (0, 0.004, 0.165), 0.008, 2)
    paint(neck, lambda co, n: '#cf4533')
    return keep([b, hd, knob, hole, neck], 'mt_dipper', 0.35)


def water():
    """바가지 속 물(떴을 때만 켬): 바가지 입 조금 아래 둥근 면 + 살짝 볼록"""
    w = lathe('dw', [(0.0, 0.03), (0.04, 0.03), (0.071, 0.028)], (0, 0, 0), 18)
    place(w, (math.radians(90), 0, 0), (0, 0.068, BOWL_C))
    paint(w, lambda co, n: mix('#bfe2ee', '#7fb4cc', math.hypot(co.x, co.z - BOWL_C) * 12))
    return keep([w], 'mt_water', 0.05)


# ---------- 둥근 부채(대나무 살 + 한지, 떡 상인 앞치마 분홍과 어울리게) ----------
def fan():
    R, RZ, CZ = 0.14, 0.125, 0.235   # 날 반너비 · 반높이 · 가운데 z
    bm = bmesh.new()
    seg, rings = 36, (0.0, 0.35, 0.7, 0.92, 0.935, 1.0)
    grid = []
    for k, f in enumerate(rings):
        row = []
        for i in range(seg):
            a = i * math.tau / seg
            x, z = math.cos(a) * R * f, math.sin(a) * RZ * f
            if z < 0:
                z *= 0.9   # 아래쪽은 살짝 납작(손잡이로 모임)
            row.append(bm.verts.new((x, 0, CZ + z)) if f > 0 or i == 0 else None)
        grid.append(row)
    c = grid[0][0]
    for i in range(seg):
        j = (i + 1) % seg
        bm.faces.new((c, grid[1][i], grid[1][j]))
    for r in range(1, len(rings) - 1):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((grid[r][i], grid[r + 1][i], grid[r + 1][j], grid[r][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    blade = H.mesh_from_bm('fb', bm)
    md = blade.modifiers.new('sol', 'SOLIDIFY'); md.thickness = 0.003; md.offset = 0
    H.apply_mods(blade)
    smooth(blade, 60)

    def col(co, n):
        x, z = co.x / R, (co.z - CZ) / RZ
        rr = math.hypot(x, z)
        if rr > 0.928:
            return '#a8343c'                       # 가장자리 띠(짙은 붉은 천)
        return mix('#f4ecda', '#e89aa0', max(0.0, -z - 0.05) * 1.15)   # 한지 + 아래로 번지는 분홍
    paint(blade, col)
    # 대나무 살: 손잡이 끝에서 퍼지는 가는 살(양면)
    ribs, S0 = [], 0.125   # 살이 퍼지기 시작하는 곳(손잡이 끝, z)

    def inside(x, z):
        zz = (z - CZ) / RZ
        if zz < 0:
            zz /= 0.9
        return (x / R) ** 2 + zz ** 2 < 0.9 ** 2
    for i in range(13):
        a = math.radians(-80 + i * 160 / 12)
        d = (math.sin(a), math.cos(a))
        L = max([k * 0.004 for k in range(100) if inside(d[0] * k * 0.004, S0 + d[1] * k * 0.004)] or [0.04])
        L = max(0.04, L - 0.01)
        for s in (-1, 1):
            r = rbox('fr', (0.003, 0.0016, L), (0, 0, 0), 0.0, 1)
            place(r, (0, a, 0), (d[0] * L / 2, s * 0.0022, S0 + d[1] * L / 2))
            solid(r, '#cfae72')
            ribs.append(r)
    # 손잡이: 대나무 둥근 막대(마디 두 개) + 끝 둥근 마개
    h = lathe('fh', [(0.0, -0.05), (0.008, -0.049), (0.0095, -0.043), (0.0095, 0.115), (0.0085, 0.13), (0.0, 0.132)], (0, 0, 0), 10)
    paint(h, lambda co, n: '#9c7a42' if any(abs(co.z - zz) < 0.006 for zz in (-0.02, 0.05)) else mix('#d2b277', '#b8935a', (co.z + 0.07) * 4))
    cap = lathe('fc', [(0.0, -0.063), (0.011, -0.061), (0.012, -0.047), (0.0, -0.045)], (0, 0, 0), 10)
    solid(cap, '#a8343c')
    return keep([blade, h, cap] + ribs, 'mt_fan', 0.6)


# ---------- 수수 빗자루(묶은 자루 + 넓게 퍼진 머리, 색실 묶음) ----------
def broom():
    rnd = random.Random(7)
    # 자루: 수숫대 묶음(위 0.1 m 는 쥐는 곳 위로 나옴)
    h = lathe('bh', [(0.0, -0.105), (0.014, -0.103), (0.02, -0.095), (0.022, 0.0), (0.026, 0.3), (0.03, 0.5), (0.034, 0.53), (0.0, 0.535)], (0, 0, 0), 12)
    paint(h, lambda co, n: mix('#d9bb78', '#b8954f', 0.5 + 0.5 * math.sin(math.atan2(co.y, co.x) * 6 + co.z * 3)))
    bands = []
    for z, w, c in ((-0.07, 0.02, '#b8423a'), (0.1, 0.03, '#2f4f7a'), (0.28, 0.03, '#b8423a'), (0.47, 0.05, '#3f6e48'), (0.53, 0.025, '#b8423a')):
        r = 0.0225 + 0.012 * max(0.0, z) / 0.5 + 0.003
        b = lathe('bb', [(r, z - w / 2), (r + 0.002, z - w / 2 + 0.004), (r + 0.002, z + w / 2 - 0.004), (r, z + w / 2)], (0, 0, 0), 12)
        solid(b, c)
        bands.append(b)
    # 머리: 납작한 부채꼴(단면 = 타원), 끝은 가운데가 조금 김
    bm = bmesh.new()
    secs = [(0.52, 0.034, 0.03), (0.6, 0.06, 0.034), (0.72, 0.1, 0.036), (0.86, 0.135, 0.032), (1.0, 0.155, 0.026), (1.08, 0.16, 0.02)]
    seg, rows = 32, []
    for z, rx, ry in secs:
        row = []
        for i in range(seg):
            a = i * math.tau / seg
            x = math.cos(a) * rx
            zz = z - (0.05 * (x / 0.16) ** 2 if z > 1.0 else 0.0)
            row.append(bm.verts.new((x, math.sin(a) * ry, zz)))
        rows.append(row)
    for a_, b_ in zip(rows, rows[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((a_[i], a_[j], b_[j], b_[i]))
    bm.faces.new(list(reversed(rows[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    head = H.mesh_from_bm('bhd', bm)
    smooth(head, 70)
    # 색: 수숫대 결 = 둘레 꼭짓점마다 번갈아 밝고 어둡게(만든 차례 = 줄 r · 둘레 i) + 끝으로 갈수록 짙은 갈색 이삭
    at = head.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    tone = [rnd.uniform(-0.12, 0.12) + (0.16 if i % 2 else -0.04) for i in range(seg)]
    for v in head.data.vertices:
        r, i = divmod(v.index, seg)
        c = mix('#dcbd7a', '#8e6a36', (v.co.z - 0.62) * 1.5 + tone[i] * (0.4 + 0.6 * min(1, r / 2)))
        at.data[v.index].color = (*c, 1.0)
    # 머리를 가로로 꿰맨 색실 두 줄(수수비 특유)
    for z0, c in ((0.6, '#b8423a'), (0.7, '#3f6e48')):
        rx = 0.034 + (0.1 - 0.034) * (z0 - 0.52) / 0.2 * 1.0
        rx = min(0.1, 0.06 + (z0 - 0.6) * 0.33) if z0 > 0.59 else rx
        bm2 = bmesh.new(); rr = []
        for zz in (z0 - 0.008, z0 + 0.008):
            rr.append([bm2.verts.new((math.cos(i * math.tau / seg) * (rx + 0.003), math.sin(i * math.tau / seg) * 0.039, zz)) for i in range(seg)])
        for i in range(seg):
            j = (i + 1) % seg
            bm2.faces.new((rr[0][i], rr[0][j], rr[1][j], rr[1][i]))
        bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces)
        st = H.mesh_from_bm('bst', bm2); smooth(st, 70); solid(st, c)
        bands.append(st)
    # 삐져나온 수숫대 끝(머리 아래 가장자리를 들쭉날쭉하게)
    strands = []
    for i in range(23):
        x = -0.15 + 0.3 * i / 22 + rnd.uniform(-0.006, 0.006)
        L = rnd.uniform(0.05, 0.11)
        z0 = 1.04 - 0.05 * (x / 0.16) ** 2
        s = rbox('bs', (0.007, 0.006, L), (0, 0, 0), 0.0, 1)
        place(s, (rnd.uniform(-0.15, 0.15), x * 0.9, 0), (x * 1.02, rnd.uniform(-0.012, 0.012), z0 + L / 2 - 0.02))
        paint(s, lambda co, n: mix('#a07a40', '#6a4626', (co.z - 1.0) * 9))
        strands.append(s)
    return keep([h, head] + bands + strands, 'mt_broom', 0.8)


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objs = [dipper(), water(), fan(), broom()]
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_texcoords=False,
                              export_normals=True, export_materials='EXPORT', export_yup=True, export_vertex_color='ACTIVE',
                              export_animations=False, export_cameras=False, export_lights=False)
    print('EXPORTED', OUT, os.path.getsize(OUT))

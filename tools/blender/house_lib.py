# 거실 품질 견본 도우미(house_room.py · house_bake.py 가 씀): 둥근 상자·돌림 모양·재질·UV.
# 블렌더 좌표(위 = +z) 그대로 적는다. glTF 로 내보내면 three 좌표(위 = +y, 블렌더 -y → three +z)가 된다.
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
WORK = os.path.join(ROOT, '_원본모델', 'house')
TEX = os.path.join(WORK, 'tex')
TAU = math.pi * 2

# 이름표: 굽는(라이트맵) 물체 / 움직이는(굽지 않음) 물체 / 빛만 가리는 물체(바깥으로 안 내보냄)
BAKED, DYN, REF = 'baked', 'dyn', 'ref'


def lin(h):
    """'#rrggbb' → 선형 색(블렌더 재질 값)"""
    c = [int(h[i:i + 2], 16) / 255.0 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def link(ob, coll=None):
    (coll or bpy.context.scene.collection).objects.link(ob)
    return ob


def tag(ob, kind):
    ob['house'] = kind
    return ob


# ---------- 재질 ----------
_mats = {}


def mat(name, col='#ffffff', rough=0.6, tex=None, spec=0.5, metal=0.0, sheen=0.0):
    """원리 재질 하나. tex 가 있으면 그림 → 바탕색(UV 0). 같은 이름은 한 번만 만듦"""
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = spec
    if sheen and 'Sheen Weight' in bsdf.inputs:
        bsdf.inputs['Sheen Weight'].default_value = sheen
    if tex:
        img = bpy.data.images.load(os.path.join(TEX, tex), check_existing=True)
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = img; n.name = 'albedo'
        nt.links.new(n.outputs['Color'], bsdf.inputs['Base Color'])
    else:
        bsdf.inputs['Base Color'].default_value = (*lin(col), 1)
    m['col'] = col
    _mats[name] = m
    return m


def setmat(ob, m):
    ob.data.materials.clear()
    ob.data.materials.append(m)
    return ob


# ---------- 모양 ----------
def mesh_from_bm(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    return link(bpy.data.objects.new(name, me))


def rbox(name, size, at, r=0.01, seg=3, m=None, rot=None):
    """둥근 상자: size(가로·세로·높이), at = 가운데, r = 모서리 반지름"""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    ob = mesh_from_bm(name, bm)
    if r > 0:
        md = ob.modifiers.new('bev', 'BEVEL'); md.width = min(r, min(size) * 0.49); md.segments = seg
        md.limit_method = 'NONE'; md.harden_normals = False
        apply_mods(ob)
    if rot:
        ob.rotation_euler = rot
    ob.location = at
    if m:
        setmat(ob, m)
    smooth(ob, 50)
    return ob


def pillow(name, size, at, puff=0.25, crease=0.75, m=None, rot=None, level=3):
    """쿠션: 상자 + 부드럽게 나누기(모서리 굳기 crease) + 가운데 부풂"""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    ob = mesh_from_bm(name, bm)
    me = ob.data
    cr = me.attributes.get('crease_edge') or me.attributes.new('crease_edge', 'FLOAT', 'EDGE')
    for i in range(len(me.edges)):
        cr.data[i].value = crease
    md = ob.modifiers.new('sub', 'SUBSURF'); md.levels = md.render_levels = level
    apply_mods(ob)
    hx, hy, hz = size[0] / 2, size[1] / 2, size[2] / 2
    for v in ob.data.vertices:
        u, w = v.co.x / hx, v.co.y / hy
        k = max(0.0, 1 - u * u) * max(0.0, 1 - w * w)
        v.co.z += math.copysign(puff * hz * k, v.co.z)
    if rot:
        ob.rotation_euler = rot
    ob.location = at
    if m:
        setmat(ob, m)
    smooth(ob, 180)
    return ob


def lathe(name, prof, at, seg=32, m=None):
    """돌림 모양: prof = [(반지름, 높이)…] 아래→위, z 축으로 돌림"""
    bm = bmesh.new()
    rings = []
    for (r, z) in prof:
        ring = [bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in [i * TAU / seg for i in range(seg)]]
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((a[i], a[j], b[j], b[i]))
    for ring, flip in ((rings[0], True), (rings[-1], False)):
        if ring[0].co.xy.length > 1e-4:
            f = bm.faces.new(ring if not flip else list(reversed(ring)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_from_bm(name, bm)
    ob.location = at
    if m:
        setmat(ob, m)
    smooth(ob, 50)
    return ob


def quad(name, pts, m=None):
    """평면 하나(점 4개, 반시계 = 앞면)"""
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in pts]
    bm.faces.new(vs)
    ob = mesh_from_bm(name, bm)
    if m:
        setmat(ob, m)
    return ob


def apply_mods(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev)
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(old)


def smooth(ob, deg=35):
    me = ob.data
    for p in me.polygons:
        p.use_smooth = True
    # 날카로운 모서리 표시: 이웃 면 각도가 deg 보다 크면 끊음(glTF 로 나갈 때 꼭짓점이 나뉨)
    bm = bmesh.new(); bm.from_mesh(me)
    lim = math.radians(deg)
    for e in bm.edges:
        if len(e.link_faces) == 2:
            e.smooth = e.calc_face_angle(0) < lim
    bm.to_mesh(me); bm.free()


def box_uv(ob, tile=1.0, name='UVMap', rot90=False):
    """세계 좌표로 상자 투영 UV(미터/tile). 질감이 물체 크기와 상관없이 같은 크기로 보임"""
    bpy.context.view_layer.update()
    me = ob.data
    mw = ob.matrix_world
    uv = me.uv_layers.get(name) or me.uv_layers.new(name=name)
    nm = mw.to_3x3().inverted().transposed()
    for p in me.polygons:
        n = (nm @ p.normal)
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            co = mw @ me.vertices[me.loops[li].vertex_index].co
            if ax == 2:
                a, b = co.x, co.y
            elif ax == 0:
                a, b = co.y, co.z
            else:
                a, b = co.x, co.z
            if rot90:
                a, b = b, a
            uv.data[li].uv = (a / tile, b / tile)
    return ob


def plane_uv(ob, origin, du, dv, name='UVMap'):
    """한 장 펴기: uv = ((p-origin)·du/|du|², (p-origin)·dv/|dv|²) — 러그·바깥 그림처럼 그림 한 장을 한 번 덮을 때"""
    me = ob.data
    mw = ob.matrix_world
    uv = me.uv_layers.get(name) or me.uv_layers.new(name=name)
    o, du, dv = Vector(origin), Vector(du), Vector(dv)
    for li, l in enumerate(me.loops):
        p = mw @ me.vertices[l.vertex_index].co - o
        uv.data[li].uv = (p.dot(du) / du.length_squared, p.dot(dv) / dv.length_squared)
    return ob


def join(obs, name):
    """같은 종류 물체들을 하나로(그리기 횟수 줄이기). 변환은 적용됨"""
    obs = [o for o in obs if o and o.type == 'MESH']
    if not obs:
        return None
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return ob


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)

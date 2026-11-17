# 꾸미기 모델 만들기 도우미(cosmetics_build.py 가 씀): 메타볼(말랑한 점토 덩어리) → 메시 → 줄이기 → 꼭짓점 색(그러데이션) → 빛 가림(AO) 굽기 → 내보내기.
# 좌표는 게임(glTF) 기준으로 적는다: 위 = +y, 앞 = +z. G() 가 블렌더 좌표(위 = +z, 앞 = -y)로 바꾼다.
# 메타볼 크기: 공 하나의 겉 반지름 ≈ 0.575 × radius(굳기 2, 문턱 0.6 에서 잼) → 여기서는 겉 반지름(r)으로 적는다.
import bpy, bmesh, math
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

K = 0.575  # 메타볼 겉 반지름 / radius


def G(x, y, z):
    """게임 좌표 → 블렌더 좌표"""
    return Vector((x, -z, y))


def unG(v):
    """블렌더 좌표 → 게임 좌표(색 함수에 넘김)"""
    return Vector((v.x, v.z, -v.y))


def norm(v):
    v = Vector(v)
    return v / max(v.length, 1e-9)


def basis(ax, up=(0, 0, 1)):
    """요소의 x 축 = ax, z 축 ≈ up(게임 좌표) → 블렌더 회전(쿼터니언)"""
    X = norm(ax)
    U = Vector(up)
    Z = norm(U - X * X.dot(U))
    if Z.length < 0.5:
        Z = norm(Vector((0, 1, 0)) - X * X.y)
    Y = Z.cross(X)
    bx, by, bz = G(*X), G(*Y), G(*Z)
    return Matrix((bx, by, bz)).transposed().to_quaternion()


def E(co, r, ax=(1, 0, 0), up=(0, 0, 1), neg=False, stiff=2.0, cap=0.0, cube=None):
    """요소 하나: co 자리, r = 겉 반지름(숫자 = 공, (a,b,c) = 타원체: ax 방향 a · up 방향 c). cap > 0 이면 ax 방향 막대(반길이 cap)"""
    return dict(co=co, r=r, ax=ax, up=up, neg=neg, stiff=stiff, cap=cap, cube=cube)


def meta(name, elems, res=0.008, thr=0.6):
    """메타볼 한 무리(이름이 겹치지 않게 = 다른 무리와 섞이지 않음) → 메시 오브젝트"""
    mb = bpy.data.metaballs.new(name)
    mb.resolution = mb.render_resolution = res
    mb.threshold = thr
    ob = bpy.data.objects.new(name, mb)
    bpy.context.scene.collection.objects.link(ob)
    for e in elems:
        r = e['r']
        if e['cube']:
            el = mb.elements.new(type='CUBE'); el.radius = r / K
            el.size_x, el.size_y, el.size_z = e['cube']
            el.rotation = basis(e['ax'], e['up'])
        elif e['cap']:
            el = mb.elements.new(type='CAPSULE'); el.radius = r / K; el.size_x = e['cap']
            el.rotation = basis(e['ax'], e['up'])
        elif isinstance(r, (int, float)):
            el = mb.elements.new(type='BALL'); el.radius = r / K
        else:
            m = max(r)
            el = mb.elements.new(type='ELLIPSOID'); el.radius = m / K
            el.size_x, el.size_y, el.size_z = r[0] / m, r[1] / m, r[2] / m
            el.rotation = basis(e['ax'], e['up'])
        el.co = G(*e['co']); el.stiffness = e['stiff']; el.use_negative = e['neg']
    return to_mesh(ob)


def to_mesh(ob):
    name = ob.name
    activate(ob)
    bpy.ops.object.convert(target='MESH')
    m = bpy.context.view_layer.objects.active
    m.name = name
    return m


def activate(ob):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def reduce(ob, target):
    """삼각형 target 개쯤으로 줄이고 부드럽게"""
    n = tris(ob)
    if n > target:
        activate(ob)
        md = ob.modifiers.new('dec', 'DECIMATE'); md.ratio = target / n; md.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=md.name)
    smooth(ob)
    return ob


def smooth(ob):
    for p in ob.data.polygons:
        p.use_smooth = True


def lin(h):
    """'#rrggbb' 또는 (r,g,b 0~1 sRGB) → 선형 색"""
    if isinstance(h, str):
        h = tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return Vector(tuple(max(0.0, c) ** 2.2 for c in h))


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    return a * (1 - t) + b * t


def paint(ob, fn):
    """점마다 색: fn(p, n) → 선형 색(Vector). p·n 은 게임 좌표"""
    me = ob.data
    a = me.color_attributes.get('Color') or me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = a
    for v in me.vertices:
        c = fn(unG(v.co), unG(v.normal))
        a.data[v.index].color = (c.x, c.y, c.z, 1.0)
    return ob


def join(name, parts):
    activate(parts[0])
    for p in parts[1:]:
        p.select_set(True)
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name; ob.data.name = name
    return ob


def fib(n):
    out = []
    ga = math.pi * (3 - math.sqrt(5))
    for i in range(n):
        y = 1 - 2 * (i + 0.5) / n; r = math.sqrt(1 - y * y)
        out.append(Vector((math.cos(i * ga) * r, math.sin(i * ga) * r, y)))
    return out


def bake_ao(ob, dist, strength=0.55, n=96):
    """빛 가림 굽기: 점마다 반구로 광선을 쏴 가려진 만큼 어둡게(꼭짓점 색에 곱함). 틈·겹친 곳이 은은하게 그늘짐"""
    dg = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bvh = BVHTree.FromBMesh(bm)
    dirs = fib(n)
    a = ob.data.color_attributes['Color']
    for v in ob.data.vertices:
        nr = v.normal.normalized()
        o = v.co + nr * dist * 0.004
        hit = tot = 0.0
        for d in dirs:
            c = d.dot(nr)
            if c <= 0.08:
                continue
            tot += c
            if bvh.ray_cast(o, d, dist)[0] is not None:
                hit += c
        k = 1 - strength * (hit / max(tot, 1e-6))
        col = a.data[v.index].color
        a.data[v.index].color = (col[0] * k, col[1] * k, col[2] * k, 1.0)
    bm.free()


def grid_mesh(name, nu, nv, fn):
    """판 메시(nu × nv 칸): fn(u, v) → 게임 좌표 점"""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = [[bm.verts.new(G(*fn(i / nu, j / nv))) for j in range(nv + 1)] for i in range(nu + 1)]
    for i in range(nu):
        for j in range(nv):
            bm.faces.new((vs[i][j], vs[i + 1][j], vs[i + 1][j + 1], vs[i][j + 1]))
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


C = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))  # 게임 → 블렌더 회전


def xform(objs, X=(1, 0, 0), Y=(0, 1, 0), Z=(0, 0, 1), t=(0, 0, 0), s=1.0):
    """메시 점을 옮김(게임 좌표): 물건의 x·y·z 축을 X·Y·Z 로, 크기 s, 자리 t"""
    M = Matrix((Vector(X), Vector(Y), Vector(Z))).transposed() * s
    Mb = (C @ M @ C.transposed()).to_4x4()
    Mb.translation = G(*t)
    for o in objs:
        o.data.transform(Mb)
        o.data.update()
    return objs


def apply_mods(ob, mods):
    """[(종류, {설정}), ...] 를 차례로 붙이고 굳힘"""
    activate(ob)
    for kind, kw in mods:
        md = ob.modifiers.new(kind, kind)
        for k, v in kw.items():
            setattr(md, k, v)
        bpy.ops.object.modifier_apply(modifier=md.name)
    return ob


def export(objs, path):
    import os
    for o in objs:
        o.data.materials.clear()
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                              export_animations=False, export_morph=False, export_extras=False, export_cameras=False,
                              export_lights=False, export_tangents=False, export_normals=True, export_texcoords=False,
                              export_materials='NONE', export_vertex_color='ACTIVE', export_skins=False)
    print('EXPORTED', path, os.path.getsize(path) // 1024, 'KB')

# 공용 도구: GLB 불러오기, 월드 축 회전, 저해상도 렌더
import bpy, math, os
from mathutils import Vector, Matrix, Quaternion

AX = {'x': Vector((1, 0, 0)), 'y': Vector((0, 1, 0)), 'z': Vector((0, 0, 1))}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_glb(path):
    bpy.ops.import_scene.gltf(filepath=path)
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o.name.startswith('Icosphere'):
            bpy.data.objects.remove(o)
    arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
    mesh = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.vertices))
    if arm:
        normalize(arm, mesh)
    return arm, mesh


SCALE = 100 * 1.1396  # Meshy 리깅본(0.01배, 원본의 0.88배) → 원본 크기(몸길이 약 1.9)


def _apply(objs, **kw):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(**kw)


def normalize(arm, mesh):
    """아마추어의 회전·0.01배를 모두 데이터에 굽고 원본 크기로 키움. 결과: Z 위, -Y 앞, 단위 m."""
    if arm.animation_data:
        arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.matrix_basis.identity()
    bpy.context.view_layer.update()
    mw = mesh.matrix_world.copy()
    mesh.parent = None
    mesh.matrix_world = mw
    _apply([mesh], location=True, rotation=True, scale=True)
    _apply([arm], location=True, rotation=True, scale=True)
    for o in (arm, mesh):
        o.scale = (SCALE,) * 3
    _apply([arm, mesh], location=False, rotation=False, scale=True)
    mesh.parent = arm
    mesh.matrix_parent_inverse.identity()
    bpy.context.view_layer.update()


def rot_world(arm, bone, axis, deg):
    """포즈 뼈를 월드(=아마추어) 축 기준으로 회전. 뼈 방향이 제각각이어도 동작."""
    pb = arm.pose.bones[bone]
    bpy.context.view_layer.update()
    m = pb.matrix.copy()
    h = m.translation.copy()
    r = Quaternion(AX[axis] if isinstance(axis, str) else axis, math.radians(deg)).to_matrix().to_4x4()
    pb.matrix = Matrix.Translation(h) @ r @ Matrix.Translation(-h) @ m
    bpy.context.view_layer.update()


def clear_pose(arm):
    for pb in arm.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.rotation_euler = (0, 0, 0)
        pb.scale = (1, 1, 1)
    bpy.context.view_layer.update()


def setup_render(res=(800, 600), textured=True):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sh = sc.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'TEXTURE' if textured else 'MATERIAL'
    sh.show_cavity = False
    sh.show_shadows = True
    sc.render.film_transparent = False
    sc.world = sc.world or bpy.data.worlds.new('W')
    cam = bpy.data.objects.get('RCam')
    if not cam:
        cam = bpy.data.objects.new('RCam', bpy.data.cameras.new('RCam'))
        sc.collection.objects.link(cam)
    cam.data.lens = 50
    sc.camera = cam
    if not bpy.data.objects.get('Floor'):  # 바닥(접지 확인용)
        bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, 0))
        fl = bpy.context.active_object; fl.name = 'Floor'
        m = bpy.data.materials.new('floor'); m.diffuse_color = (0.55, 0.6, 0.5, 1)
        fl.data.materials.append(m)
    return cam


def bounds(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    mn = Vector((1e9,) * 3); mx = Vector((-1e9,) * 3)
    for o in objs:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        for i in range(0, len(me.vertices), 7):
            v = me.vertices[i]
            p = o.matrix_world @ v.co
            mn = Vector(map(min, mn, p)); mx = Vector(map(max, mx, p))
        ev.to_mesh_clear()
    return mn, mx


VIEWS = {  # 고양이는 -Y 를 봄 (블렌더 기준)
    'side': Vector((1, 0, 0.12)),
    'q34': Vector((0.75, -0.75, 0.35)),
    'rear': Vector((0.25, 1, 0.3)),
    'front': Vector((0.15, -1, 0.2)),
    'top': Vector((0.05, 0.1, 1)),
    'e40': Vector((0.85, -0.4, 0.78)),  # 게임 카메라 높이(약 40도)
    'under': Vector((0.6, 0.1, -0.45)),
    'lside': Vector((-1, 0, 0.12)),
    'lq34': Vector((-0.75, -0.75, 0.45)),
    'top2': Vector((-0.25, -0.2, 1)),
    'game': Vector((0.55, -0.85, 0.85)),  # 게임 카메라: 앞옆 위에서 약 40도
    'gameL': Vector((-0.55, -0.85, 0.85)),
}


def render_views(objs, out_prefix, views=('side', 'q34', 'rear'), center=None, dist=None):
    cam = bpy.context.scene.camera
    mn, mx = bounds(objs)
    c = center if center is not None else (mn + mx) / 2
    size = (mx - mn).length
    d = dist or size * 1.05
    paths = []
    for v in views:
        dirv = VIEWS[v].normalized() if isinstance(v, str) else v.normalized()
        cam.location = c + dirv * d
        cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
        p = f'{out_prefix}_{v}.png'
        bpy.context.scene.render.filepath = p
        bpy.ops.render.render(write_still=True)
        paths.append(p)
    return paths


def montage(paths, out, cols=3):
    """여러 PNG 를 한 장으로 (블렌더 이미지 API)."""
    imgs = [bpy.data.images.load(p) for p in paths]
    w, h = imgs[0].size
    rows = (len(imgs) + cols - 1) // cols
    W, H = w * cols, h * rows
    import array
    buf = array.array('f', [1.0]) * (W * H * 4)
    for i, im in enumerate(imgs):
        px = array.array('f', [0.0]) * (w * h * 4)
        im.pixels.foreach_get(px)
        cx, cy = (i % cols) * w, (rows - 1 - i // cols) * h
        for y in range(h):
            s = y * w * 4
            d = ((cy + y) * W + cx) * 4
            buf[d:d + w * 4] = px[s:s + w * 4]
    out_img = bpy.data.images.new('montage', W, H)
    out_img.pixels.foreach_set(buf)
    out_img.filepath_raw = out
    out_img.file_format = 'PNG'
    out_img.save()
    for im in imgs:
        bpy.data.images.remove(im)
    for p in paths:
        try: os.remove(p)
        except OSError: pass
    return out

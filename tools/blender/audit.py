# 감사: 리깅 GLB 구조·뼈·가중치 정보를 출력
# 사용: blender -b --python tools/blender/audit.py -- <glb>
import bpy, sys
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=argv[0])

for o in bpy.data.objects:
    print('OBJ', o.name, o.type, 'parent=', o.parent.name if o.parent else None,
          'loc', tuple(round(v, 3) for v in o.location), 'rot', tuple(round(v, 3) for v in o.rotation_euler),
          'scale', tuple(round(v, 3) for v in o.scale))
for img in bpy.data.images:
    print('IMG', img.name, img.size[:])
for m in bpy.data.materials:
    print('MAT', m.name)
for a in bpy.data.actions:
    print('ACT', a.name, a.frame_range[:])

arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
mw = arm.matrix_world
for b in arm.data.bones:
    h = mw @ b.head_local; t = mw @ b.tail_local
    print('BONE %-14s parent=%-12s head=(%.3f,%.3f,%.3f) tail=(%.3f,%.3f,%.3f) len=%.3f deform=%s' % (
        b.name, b.parent.name if b.parent else '-', *h, *t, (t - h).length, b.use_deform))

for me in [o for o in bpy.data.objects if o.type == 'MESH']:
    ws = [me.matrix_world @ v.co for v in me.data.vertices]
    mn = Vector((min(p[i] for p in ws) for i in range(3)))
    mx = Vector((max(p[i] for p in ws) for i in range(3)))
    print('MESH', me.name, 'verts', len(ws), 'tris', sum(len(p.vertices) - 2 for p in me.data.polygons),
          'bbox', tuple(round(v, 3) for v in mn), tuple(round(v, 3) for v in mx))
    print('  shape keys', [k.name for k in me.data.shape_keys.key_blocks] if me.data.shape_keys else None)
    print('  uv', [u.name for u in me.data.uv_layers])
    names = {g.index: g.name for g in me.vertex_groups}
    cnt = {}
    infl = {}
    zero = 0
    for v in me.data.vertices:
        gs = [g for g in v.groups if g.weight > 1e-4]
        infl[len(gs)] = infl.get(len(gs), 0) + 1
        if not gs: zero += 1
        for g in gs:
            cnt[names[g.group]] = cnt.get(names[g.group], 0) + 1
    print('  influences histogram', sorted(infl.items()), 'unweighted', zero)
    for k, v in sorted(cnt.items(), key=lambda x: -x[1]):
        print('  VG %-14s %d' % (k, v))

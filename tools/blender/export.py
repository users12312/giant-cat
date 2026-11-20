# 모든 클립을 구워서 GLB 로 내보내기 (+ 선택: LOD 줄이기)
# 사용: blender -b --python tools/blender/export.py -- <rig.blend> <out.glb> [lod 비율(예: 0.29)] [clip,clip(없으면 전부)]
import bpy, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import anim_core as A, clips, lod

argv = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(argv[0]))
out = os.path.abspath(argv[1])
ratio = float(argv[2]) if len(argv) > 2 and argv[2] not in ('', '1', '1.0') else None
only = argv[3].split(',') if len(argv) > 3 else None
arm = bpy.data.objects['CatRig']; mesh = bpy.data.objects['cat']
for o in list(bpy.data.objects):
    if o not in (arm, mesh):
        bpy.data.objects.remove(o)
for a in list(bpy.data.actions):
    bpy.data.actions.remove(a)

rig = A.Rig(arm)
# 동작은 초당 30프레임으로 설계했다(anim_core.FPS). 장면 기본값(24)으로 내보내면 GLB 안 시간이 1.25배 길어져
# 0.8배 느리게 재생되고 걷기 발이 미끄러진다(11-19 바로잡음). 열쇠는 프레임 1부터 → slide_to_zero 로 0초부터.
bpy.context.scene.render.fps = A.FPS
bpy.context.scene.render.fps_base = 1.0
names = only or list(clips.ALL)
for nm in names:
    act, worst = A.bake(rig, clips.ALL[nm])
    print('BAKED %-16s frames %3d  IK miss %.3f' % (nm, clips.ALL[nm]['frames'], worst))
arm.animation_data.action = None
for pb in arm.pose.bones:
    pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)

if ratio:
    lod.decimate(mesh, ratio)
tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
print('TRIS', tris, 'VERTS', len(mesh.data.vertices))

bpy.ops.object.select_all(action='DESELECT')
arm.select_set(True); mesh.select_set(True)
bpy.context.view_layer.objects.active = arm
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=out, export_format='GLB', use_selection=True,
    export_yup=True, export_apply=False,
    export_animations=True, export_animation_mode='ACTIONS', export_frame_step=1, export_anim_slide_to_zero=True,
    export_force_sampling=True, export_optimize_animation_size=True, export_anim_single_armature=True,
    export_reset_pose_bones=True, export_def_bones=False,
    export_skins=True, export_all_influences=False, export_influence_nb=4,
    export_morph=True, export_morph_normal=False, export_morph_animation=False,
    export_image_format='WEBP', export_image_quality=85,
    export_tangents=False, export_normals=True, export_texcoords=True,
    export_materials='EXPORT', export_extras=False, export_cameras=False, export_lights=False,
)
print('EXPORTED', out, os.path.getsize(out) // 1024, 'KB')

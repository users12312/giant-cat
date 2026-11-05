# 동작 미리보기: 클립을 구워서 몇 프레임을 렌더 → shots/anim/<clip>.png (프레임 x 시점 격자)
# 사용: blender -b --python tools/blender/preview.py -- <rig.blend> <clip,clip> [frames 예: 0,10,20] [views 예: side,q34]
import bpy, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import lib, anim_core as A, clips

argv = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(argv[0]))
arm = bpy.data.objects['CatRig']; mesh = bpy.data.objects['cat']
rig = A.Rig(arm)
names = argv[1].split(',')
views = argv[3].split(',') if len(argv) > 3 else ['side', 'q34']
out = os.path.abspath(os.environ.get('OUT', 'shots/anim')); os.makedirs(out, exist_ok=True)
lib.setup_render((480, 360))
# 카메라 중심 고정 (쉼 자세 기준)
center = lib.Vector((0, 0, float(os.environ.get('CZ', '0.62'))))
for nm in names:
    clip = clips.ALL[nm]
    act, worst = A.bake(rig, clip)
    print('CLIP', nm, 'frames', clip['frames'], 'max IK miss %.3f' % worst)
    fr = [int(x) for x in argv[2].split(',')] if len(argv) > 2 and argv[2] != 'auto' else \
        [round(i * (clip['frames'] - (0 if clip.get('loop') else 1)) / 4) for i in range(5)]
    paths = []
    for v in views:
        for f in fr:
            bpy.context.scene.frame_set(f + 1)
            mn, mx = lib.bounds([mesh]); cc = (mn + mx) / 2
            print('  frame', f, 'minz %.3f' % mn.z)
            center = lib.Vector((cc.x, cc.y, float(os.environ.get('CZ', '0.62'))))
            if mesh.data.shape_keys and 'eyes_closed' in mesh.data.shape_keys.key_blocks:
                mesh.data.shape_keys.key_blocks['eyes_closed'].value = float(clip.get('eyes', 0))
            if mesh.data.shape_keys:
                for kb in mesh.data.shape_keys.key_blocks:
                    if kb.name.endswith('_fix'):
                        kb.value = float(os.environ.get('FIX', '1')) * (1.0 if kb.name == nm + '_fix' else clip.get('fix', {}).get(kb.name, 0))
            paths += lib.render_views([mesh], os.path.join(out, f'{nm}_{f}'), (v,), center=center, dist=float(os.environ.get('DIST', '2.9')))
    lib.montage(paths, os.path.join(out, f'{nm}.png'), cols=len(fr))
    print('WROTE', os.path.join(out, f'{nm}.png'))

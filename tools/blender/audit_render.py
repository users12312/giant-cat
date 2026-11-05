# 원본(Meshy) 리그로 쉼 자세 + 시험 자세 렌더 → shots/rig/
# 사용: blender -b --python tools/blender/audit_render.py -- <glb> <out_dir> [tag] [blend]
import bpy, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import lib

argv = sys.argv[sys.argv.index('--') + 1:]
src, out = argv[0], os.path.abspath(argv[1])
tag = argv[2] if len(argv) > 2 else 'before'
os.makedirs(out, exist_ok=True)
if src.endswith('.blend'):
    bpy.ops.wm.open_mainfile(filepath=src)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    mesh = next(o for o in bpy.data.objects if o.type == 'MESH' and o.parent == arm)
else:
    lib.reset()
    arm, mesh = lib.import_glb(src)
for a in bpy.data.actions:
    pass
if arm.animation_data:
    arm.animation_data.action = None
lib.clear_pose(arm)
lib.setup_render((640, 480))

# 뼈 이름 대응 (Meshy / 새 리그)
NEW = 'thigh_L' in arm.pose.bones
B = dict(
    hipL='thigh_L' if NEW else 'backleg', shinL='shin_L' if NEW else 'backleg0',
    hipR='thigh_R' if NEW else 'R_backleg', armL='upperarm_L' if NEW else 'frontleg',
    foreL='forearm_L' if NEW else 'frontleg0', head='head', chest='chest',
    tails=['tail1', 'tail2', 'tail3', 'tail4', 'tail5'] if NEW else ['tailstart', 'tail1', 'tail2', 'tail3'],
)

POSES = {
    'rest': [],
    'hindL_fwd': [(B['hipL'], 'x', -45)],
    'hindL_back_knee': [(B['hipL'], 'x', 35), (B['shinL'], 'x', -40)],
    'hindR_back': [(B['hipR'], 'x', 40)],
    'frontL_lift': [(B['armL'], 'x', -50), (B['foreL'], 'x', 60)],
    'head_yaw45': [(B['head'], 'z', 45)],
    'head_yaw-45': [(B['head'], 'z', -45)],
    'head_up': [(B['head'], 'x', -30)],
    'head_down': [(B['head'], 'x', 35)],
    'tail_curl': [(b, 'z', 30) for b in B['tails']],
    'spine_twist': [(B['chest'], 'y', 20)],
}
views = {'rest': ('side', 'q34', 'rear', 'front'),
         'hindL_fwd': ('lside', 'rear'), 'hindL_back_knee': ('lside', 'rear'), 'hindR_back': ('side', 'rear'),
         'frontL_lift': ('lside', 'front'), 'head_yaw45': ('q34', 'top'), 'head_yaw-45': ('q34', 'top'),
         'head_up': ('side',), 'head_down': ('side',), 'tail_curl': ('rear', 'top'), 'spine_twist': ('front', 'top')}
only = os.environ.get('POSES')
for name, ops in POSES.items():
    if only and name not in only.split(','):
        continue
    lib.clear_pose(arm)
    for b, ax, d in ops:
        if b in arm.pose.bones:
            lib.rot_world(arm, b, ax, d)
    paths = lib.render_views([mesh], os.path.join(out, f'{tag}_{name}'), views[name])
    lib.montage(paths, os.path.join(out, f'{tag}_{name}.png'), cols=len(paths))
    print('WROTE', name)

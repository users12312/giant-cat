# 확대 렌더: 클립의 한 프레임을 특정 지점·방향에서 크게
# 사용: blender -b --python closeup.py -- <rig.blend> <clip> <frame> <cx,cy,cz> <view> <dist> <name> [solid]
import bpy, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import lib, anim_core as A, clips
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(argv[0]))
arm = bpy.data.objects['CatRig']; mesh = bpy.data.objects['cat']
lib.setup_render((640, 480), textured=not (len(argv) > 7 and argv[7] == 'solid'))
if argv[1] != 'rest':
    A.bake(A.Rig(arm), clips.ALL[argv[1]])
    bpy.context.scene.frame_set(int(argv[2]) + 1)
c = Vector([float(x) for x in argv[3].split(',')])
out = os.path.abspath('shots/anim')
paths = [lib.render_views([mesh], os.path.join(out, argv[6] + str(i)), (v,), center=c, dist=float(argv[5]))[0] for i, v in enumerate(argv[4].split(','))]
lib.montage(paths, os.path.join(out, argv[6] + '.png'), cols=len(paths))

# 모양 키 확인 렌더: -- <rig.blend> <키=값,키=값> <cx,cy,cz(이동 후)> <views> <dist> <name>
import bpy, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import lib
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(a[0]))
m = bpy.data.objects['cat']
for kv in a[1].split(','):
    if '=' in kv:
        k, v = kv.split('='); m.data.shape_keys.key_blocks[k].value = float(v)
lib.setup_render((640, 480))
c = Vector([float(x) for x in a[2].split(',')])
paths = lib.render_views([m], os.path.abspath('shots/rig/' + a[5]), a[3].split(','), center=c, dist=float(a[4]))
lib.montage(paths, os.path.abspath('shots/rig/' + a[5] + '.png'), cols=len(paths))

# 가중치 보기: 뼈 가중치를 색(빨강=1)으로 칠해 렌더. 사용: -- <rig.blend> <group,group> <views> <name>
import bpy, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import lib
argv = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(argv[0]))
mesh = bpy.data.objects['cat']
groups = argv[1].split(',')
idx = {mesh.vertex_groups[g].index: k for k, g in enumerate(groups) if g in mesh.vertex_groups}
cols = [(1, 0.1, 0.1), (0.1, 0.3, 1), (0.1, 0.9, 0.2), (1, 0.9, 0.1)]
ca = mesh.data.color_attributes.new('wv', 'FLOAT_COLOR', 'POINT')
for v in mesh.data.vertices:
    c = [0.15, 0.15, 0.15]
    for g in v.groups:
        if g.group in idx:
            k = idx[g.group]
            c = [c[i] + cols[k][i] * g.weight for i in range(3)]
    ca.data[v.index].color = (*[min(1, x) for x in c], 1)
mesh.data.color_attributes.active_color = ca
lib.setup_render((480, 360))
bpy.context.scene.display.shading.color_type = 'VERTEX'
out = os.path.abspath('shots/rig')
paths = lib.render_views([mesh], os.path.join(out, argv[3]), argv[2].split(','))
lib.montage(paths, os.path.join(out, argv[3] + '.png'), cols=len(paths))

# 두 모델 Meshy 관절 위치·메쉬 크기 비교 (왕냥 뼈대 옮기기용)
import bpy, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import lib
p = sys.argv[sys.argv.index('--') + 1]
lib.reset()
arm, mesh = lib.import_glb(p)
V = [v.co for v in mesh.data.vertices]
print('FILE', os.path.basename(p), 'verts', len(V), 'tris', sum(len(f.vertices)-2 for f in mesh.data.polygons))
for i, n in enumerate('xyz'):
    print(' bbox', n, round(min(v[i] for v in V), 3), round(max(v[i] for v in V), 3))
print(' images', [im.name + str(tuple(im.size)) for im in bpy.data.images])
for b in arm.data.bones:
    h, t = b.head_local, b.tail_local
    print(' J', b.name, tuple(round(c, 3) for c in h), tuple(round(c, 3) for c in t))

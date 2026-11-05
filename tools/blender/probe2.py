# 발 4개를 묶고 다리 중심선을 위로 따라가며 출력 + 몸통 중심선(x,z)
import bpy, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import lib
from mathutils import Vector
lib.reset()
arm, mesh = lib.import_glb(sys.argv[sys.argv.index('--') + 1])
V = [v.co.copy() for v in mesh.data.vertices]
low = [p for p in V if p.z < 0.08]
cs = [Vector((0.0, -0.45, 0)), Vector((-0.2, -0.45, 0)), Vector((0.05, 0.45, 0)), Vector((-0.25, 0.3, 0))]
for it in range(10):
    groups = [[] for _ in cs]
    for p in low:
        i = min(range(4), key=lambda k: (p.xy - cs[k].xy).length)
        groups[i].append(p)
    cs = [sum(g, Vector()) / len(g) for g in groups]
names = ['FL(+x)', 'FR', 'HL(+x)', 'HR']
for n, c, g in zip(names, cs, groups):
    print(n, 'paw', tuple(round(x, 3) for x in c), len(g), 'xr', round(min(p.x for p in g), 3), round(max(p.x for p in g), 3), 'yr', round(min(p.y for p in g), 3), round(max(p.y for p in g), 3))
    cur = c.xy.copy()
    for k in range(1, 14):
        z = k * 0.05
        pts = [p for p in V if abs(p.z - z) < 0.015 and (p.xy - cur).length < 0.13]
        if not pts: break
        m = sum(pts, Vector()) / len(pts)
        cur = m.xy.copy()
        print('   z=%.2f c=(%.3f,%.3f) n=%d xr=[%.3f,%.3f] yr=[%.3f,%.3f]' % (z, m.x, m.y, len(pts), min(p.x for p in pts), max(p.x for p in pts), min(p.y for p in pts), max(p.y for p in pts)))
print('SPINE: per y slice center x of torso (z>0.55)')
for i in range(-19, 13):
    y = i * 0.05
    pts = [p for p in V if abs(p.y - y) < 0.02 and p.z > 0.55]
    if pts:
        print('  y=%.2f xc=%.3f zc=%.3f ztop=%.3f' % (y, (min(p.x for p in pts) + max(p.x for p in pts)) / 2, (min(p.z for p in pts) + max(p.z for p in pts)) / 2, max(p.z for p in pts)))

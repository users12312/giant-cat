# 메쉬 단면 조사: 다리 중심선·몸통·꼬리·귀 위치를 출력 (새 뼈대 위치 잡기용)
import bpy, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import lib
lib.reset()
arm, mesh = lib.import_glb(sys.argv[sys.argv.index('--') + 1])
V = [v.co.copy() for v in mesh.data.vertices]
def cen(pts):
    n = len(pts)
    if not n: return None
    return tuple(round(sum(p[i] for p in pts) / n, 3) for i in range(3)) + (n,)
print('PAWS')
for sx in (1, -1):
    for name, cond in (('front', lambda p: p.y < -0.1), ('hind', lambda p: p.y > -0.1)):
        for z in (0.03, 0.1, 0.2, 0.3, 0.4, 0.5):
            pts = [p for p in V if abs(p.z - z) < 0.02 and p.x * sx > 0.0 and cond(p) and p.y < 0.6]
            # 다리만: 몸통 아래 (z<0.5)
            print(' ', name, 'L' if sx > 0 else 'R', z, cen(pts), 'yrange', (round(min(p.y for p in pts),3), round(max(p.y for p in pts),3)) if pts else None,
                  'xrange', (round(min(p.x for p in pts),3), round(max(p.x for p in pts),3)) if pts else None)
print('BODY (y slices): zmin zmax xmin xmax')
for i in range(-20, 21):
    y = i * 0.05
    pts = [p for p in V if abs(p.y - y) < 0.02 and p.z > 0.45]
    if pts:
        print('  y=%.2f z[%.3f,%.3f] x[%.3f,%.3f] n=%d' % (y, min(p.z for p in pts), max(p.z for p in pts), min(p.x for p in pts), max(p.x for p in pts), len(pts)))
print('TOP points z>1.1')
for z in (1.35, 1.3, 1.25, 1.2, 1.15, 1.1):
    pts = [p for p in V if abs(p.z - z) < 0.02]
    for sx in (1, -1):
        q = [p for p in pts if p.x * sx > 0]
        print('  z', z, 'L' if sx > 0 else 'R', cen(q))

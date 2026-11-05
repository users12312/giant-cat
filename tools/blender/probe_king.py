# 왕냥 단면 조사: 가운데 선, 다리 중심선(가운데 선 기준 좌우), 몸통·머리·귀·꼬리
import bpy, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import lib
lib.reset()
arm, mesh = lib.import_glb(sys.argv[sys.argv.index('--') + 1])
V = [v.co.copy() for v in mesh.data.vertices]
r3 = lambda t: tuple(round(c, 3) for c in t)
def cen(P):
    return r3([sum(p[i] for p in P) / len(P) for i in range(3)]) + (len(P),) if P else None
print('MID (y: x중심 of z>0.5)')
for i in range(-19, 20, 2):
    y = i * 0.05; P = [p for p in V if abs(p.y - y) < 0.02 and p.z > 0.5]
    if P: print('  y=%.2f xc=%.3f x[%.3f,%.3f] z[%.3f,%.3f]' % (y, (min(p.x for p in P)+max(p.x for p in P))/2, min(p.x for p in P), max(p.x for p in P), min(p.z for p in P), max(p.z for p in P)))
M = float(sys.argv[-1])
print('LEGS mid', M)
for side, sx in (('L', 1), ('R', -1)):
    for nm, cond in (('front', lambda p: p.y < -0.05), ('hind', lambda p: p.y > -0.05)):
        for z in (0.035, 0.07, 0.13, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7):
            P = [p for p in V if abs(p.z - z) < 0.015 and (p.x - M) * sx > 0.04 and cond(p) and abs(p.y) < 0.8]
            # 다리 단면만: 가장 큰 덩어리 대신 y 범위 출력
            if P: print('  %s %s z=%.3f c=%s y[%.3f,%.3f] x[%.3f,%.3f]' % (nm, side, z, cen(P), min(p.y for p in P), max(p.y for p in P), min(p.x for p in P), max(p.x for p in P)))
print('HEAD/EARS')
for z in (1.44, 1.40, 1.35, 1.30, 1.25, 1.2, 1.15, 1.1, 1.0, 0.9):
    for side, sx in (('L', 1), ('R', -1)):
        P = [p for p in V if abs(p.z - z) < 0.015 and (p.x - M) * sx > 0 and p.y < -0.3]
        if P: print('  z=%.2f %s c=%s y[%.3f,%.3f] x[%.3f,%.3f]' % (z, side, cen(P), min(p.y for p in P), max(p.y for p in P), min(p.x for p in P), max(p.x for p in P)))
print('TAIL (y>0.55, slices y)')
for i in range(11, 20):
    y = i * 0.05; P = [p for p in V if abs(p.y - y) < 0.02 and p.z > 0.3]
    if P: print('  y=%.2f c=%s z[%.3f,%.3f]' % (y, cen(P), min(p.z for p in P), max(p.z for p in P)))

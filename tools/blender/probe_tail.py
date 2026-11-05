# 꼬리 중심선: 꼬리 뿌리에서 메쉬 표면 거리(BFS)로 구간을 나눠 중심점 출력
import bpy, sys, os, heapq
sys.path.insert(0, os.path.dirname(__file__))
import lib
from mathutils import Vector
lib.reset()
arm, mesh = lib.import_glb(sys.argv[sys.argv.index('--') + 1])
me = mesh.data
V = [v.co.copy() for v in me.vertices]
inside = lambda p: p.y > 0.52 and p.z > 0.6
adj = {}
for e in me.edges:
    a, b = e.vertices
    if inside(V[a]) and inside(V[b]):
        adj.setdefault(a, []).append(b); adj.setdefault(b, []).append(a)
seeds = [i for i in adj if V[i].y < 0.56]
dist = {i: 0.0 for i in seeds}
pq = [(0.0, i) for i in seeds]
while pq:
    d, i = heapq.heappop(pq)
    if d > dist.get(i, 1e9): continue
    for j in adj[i]:
        nd = d + (V[i] - V[j]).length
        if nd < dist.get(j, 1e9):
            dist[j] = nd; heapq.heappush(pq, (nd, j))
mx = max(dist.values())
print('max geodesic', mx)
step = 0.05
k = 0
while k * step < mx:
    pts = [V[i] for i, d in dist.items() if k * step <= d < (k + 1) * step]
    if pts:
        c = sum(pts, Vector()) / len(pts)
        r = sum((p - c).length for p in pts) / len(pts)
        print('  d=%.2f c=(%.3f,%.3f,%.3f) r=%.3f n=%d' % (k * step, c.x, c.y, c.z, r, len(pts)))
    k += 1

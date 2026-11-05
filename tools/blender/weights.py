# 가중치: 솔기를 붙인 복사본에서 자동(열 확산) 가중치 → 정리 → 원본(UV 솔기로 갈라진 메쉬)으로 옮김
import bpy, bmesh
from mathutils import Vector, kdtree
import rig_def as R


def select_only(objs, active):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active


def make_welded(mesh):
    w = mesh.copy()
    w.data = mesh.data.copy()
    w.name = 'weld'
    bpy.context.scene.collection.objects.link(w)
    w.vertex_groups.clear()
    bm = bmesh.new(); bm.from_mesh(w.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(w.data); bm.free()
    return w


def islands(me):
    adj = [[] for _ in me.vertices]
    for e in me.edges:
        a, b = e.vertices
        adj[a].append(b); adj[b].append(a)
    comp = [-1] * len(me.vertices)
    sizes = []
    for s in range(len(me.vertices)):
        if comp[s] >= 0:
            continue
        cid = len(sizes); comp[s] = cid; st = [s]; n = 0
        while st:
            a = st.pop(); n += 1
            for b in adj[a]:
                if comp[b] < 0:
                    comp[b] = cid; st.append(b)
        sizes.append(n)
    return comp, sizes, adj


def get_w(obj):
    names = {g.index: g.name for g in obj.vertex_groups}
    return [{names[g.group]: g.weight for g in v.groups if g.weight > 1e-5} for v in obj.data.vertices]


def set_w(obj, W):
    for vg in list(obj.vertex_groups):
        obj.vertex_groups.remove(vg)
    groups = {}
    for i, d in enumerate(W):
        for n, w in d.items():
            groups.setdefault(n, []).append((i, w))
    for n, lst in groups.items():
        vg = obj.vertex_groups.new(name=n)
        for i, w in lst:
            vg.add([i], w, 'REPLACE')


def clean(d, limit=4):
    items = sorted(((n, w) for n, w in d.items() if w > 0.01), key=lambda x: -x[1])[:limit]
    s = sum(w for _, w in items)
    return {n: w / s for n, w in items} if s > 0 else {}


def side_of(name):
    if name.endswith('_L'): return 1
    if name.endswith('_R'): return -1
    return 0


def side_mask(W, verts, off, keep=0.02, zero=0.10):
    """왼쪽 뼈 가중치가 오른쪽 살에 붙는 것(또는 반대)을 지움. 가운데선 근처는 부드럽게 줄임(가슴 갈라짐 방지)."""
    for i, d in enumerate(W):
        p = verts[i]
        mx = R.mid_x(p.y - off.y, off.x)
        for n in list(d):
            s = side_of(n)
            if not s: continue
            u = (p.x - mx) * s  # 자기 쪽이면 +
            if u >= -keep: continue
            k = max(0.0, (u + zero) / (zero - keep))
            k = k * k * (3 - 2 * k)
            if k <= 0: d.pop(n)
            else: d[n] *= k


def smooth(W, adj, iters=3, alpha=0.5, only=None):
    """이웃 평균으로 가중치 부드럽게 (솔기 붙인 메쉬 위에서)."""
    for _ in range(iters):
        new = []
        for i, d in enumerate(W):
            if only is not None and not only[i]:
                new.append(d); continue
            acc = {}
            nb = adj[i]
            if not nb:
                new.append(d); continue
            for j in nb:
                for n, w in W[j].items():
                    acc[n] = acc.get(n, 0) + w / len(nb)
            out = {n: (1 - alpha) * d.get(n, 0) + alpha * acc.get(n, 0) for n in set(d) | set(acc)}
            new.append(out)
        W[:] = new


def fill_islands_and_holes(W, verts, comp, sizes):
    """작은 조각(눈·수염 등)과 가중치 없는 점은 가장 가까운 큰 몸통 점의 가중치를 그대로 받음."""
    main = max(range(len(sizes)), key=lambda c: sizes[c])
    big = [i for i in range(len(W)) if comp[i] == main and W[i]]
    kd = kdtree.KDTree(len(big))
    for k, i in enumerate(big):
        kd.insert(verts[i], k)
    kd.balance()
    fixed = 0
    # 작은 조각: 조각 전체가 한 덩어리로 움직이도록 조각 중심에서 가장 가까운 점의 가중치
    small = {}
    for i, c in enumerate(comp):
        if c != main and sizes[c] < 1500:
            small.setdefault(c, []).append(i)
    for c, idx in small.items():
        cen = sum((verts[i] for i in idx), Vector()) / len(idx)
        _, k, _ = kd.find(cen)
        for i in idx:
            W[i] = dict(W[big[k]])
        fixed += len(idx)
    for i, d in enumerate(W):
        if not d:
            _, k, _ = kd.find(verts[i])
            W[i] = dict(W[big[k]]); fixed += 1
    return fixed


def transfer(src_obj, dst_obj, W):
    kd = kdtree.KDTree(len(src_obj.data.vertices))
    for v in src_obj.data.vertices:
        kd.insert(v.co, v.index)
    kd.balance()
    out = []
    mapping = []
    worst = 0
    for v in dst_obj.data.vertices:
        _, j, dist = kd.find(v.co)
        worst = max(worst, dist)
        out.append(dict(W[j]))
        mapping.append(j)
    set_w(dst_obj, out)
    return mapping, worst

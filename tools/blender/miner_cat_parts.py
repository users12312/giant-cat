# 새 광부 고양이(miner_cat_build.py) 조각 나누기 도우미: 한 덩어리로 붙어 나온 메시를 평면으로 잘라 조각(귀·팔·발)을 떼고,
# 조각은 자른 면을 거울처럼 접어 닫힌 덩이로(안쪽 반은 몸 속에 묻힘), 몸은 뚫린 구멍을 평평하게 메운다(구멍 UV 는 한 점 = 단색).
# 좌표는 블렌더(Z 위, 앞 = -Y). 다시 돌려도 같은 결과(무작위 없음).
import bmesh
from mathutils import Vector


def islands(bm):
    """면 묶음(이어진 조각)들"""
    seen, out = set(), []
    for f in bm.faces:
        if f in seen:
            continue
        st, comp = [f], []
        seen.add(f)
        while st:
            x = st.pop(); comp.append(x)
            for e in x.edges:
                for g in e.link_faces:
                    if g not in seen:
                        seen.add(g); st.append(g)
        out.append(comp)
    return out


def cut_part(bm, uv, plane_co, plane_no, region, mirror_k, lum=None, shrink=1.0):
    """bm(몸)에서 평면 + 쪽, region(점→bool) 안의 면을 떼어 새 bmesh 로 돌려준다.
    떼어낸 조각은 경계를 평면에 접어 닫고(mirror_k = 안쪽 반 두께 비율), 몸의 구멍은 메운다. 돌려줌: (조각 bm, 경계 고리 중심, 경계 점 수)"""
    n = Vector(plane_no).normalized(); p0 = Vector(plane_co)
    d = lambda p: (p - p0).dot(n)
    faces = [f for f in bm.faces if any(region(v.co) for v in f.verts)]
    geom = list({v for f in faces for v in f.verts}) + list({e for f in faces for e in f.edges}) + faces
    bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=p0, plane_no=n)
    bm.faces.ensure_lookup_table()
    part = [f for f in bm.faces if region(f.calc_center_median()) and all(d(v.co) > -1e-5 for v in f.verts)]
    # 조각 중 가장 큰 덩이만(평면이 다른 곳을 살짝 스친 부스러기는 몸에 남김)
    tmp = bmesh.new(); vm = {}
    for f in part:
        for v in f.verts:
            if v not in vm:
                vm[v] = tmp.verts.new(v.co)
    tuv = tmp.loops.layers.uv.new('UVMap')
    fm = {}
    for f in part:
        nf = tmp.faces.new([vm[v] for v in f.verts])
        for l, nl in zip(f.loops, nf.loops):
            nl[tuv].uv = l[uv].uv
        fm[nf] = f
    comps = islands(tmp)
    keep = set(max(comps, key=len))
    part = [fm[f] for f in keep]
    for f in [f for f in tmp.faces if f not in keep]:
        tmp.faces.remove(f)
    for v in [v for v in tmp.verts if not v.link_faces]:
        tmp.verts.remove(v)
    # 몸에서 떼어 냄
    bmesh.ops.delete(bm, geom=part, context='FACES_ONLY')
    for e in [e for e in bm.edges if not e.link_faces]:
        bm.edges.remove(e)
    for v in [v for v in bm.verts if not v.link_edges]:
        bm.verts.remove(v)
    # 경계를 평면 위로 정확히 붙임(두 쪽 모두 같은 자리)
    def snap(b):
        bnd = [e for e in b.edges if len(e.link_faces) == 1]
        vs = {v for e in bnd for v in e.verts}
        for v in vs:
            if abs(d(v.co)) < 0.02 and region(v.co):
                v.co = v.co - n * d(v.co)
        return bnd, vs
    pb, pvs = snap(tmp)
    center = sum((v.co for v in pvs), Vector()) / max(1, len(pvs))
    rim_r = max((v.co - center).length for v in pvs) * 1.5  # 몸 구멍 고리: 평면 위 + 조각 고리 가까이(영역 밖으로 살짝 나간 고리 점도)
    # 조각 닫기: 복제 → 평면 너머로 접어 납작하게(mirror_k) → 면 뒤집기 → 경계 이어 붙이기
    dup = bmesh.ops.duplicate(tmp, geom=list(tmp.verts) + list(tmp.edges) + list(tmp.faces))
    for v in [g for g in dup['geom'] if isinstance(g, bmesh.types.BMVert)]:
        v.co = v.co - n * (d(v.co) * (1 + mirror_k))
        if shrink != 1.0:  # 접힌 안쪽 반을 고리 가운데로 오므려 몸 밖으로 턱이 안 생기게(발)
            r = v.co - center; r = r - n * r.dot(n); v.co = v.co - r * (1 - shrink) * min(1.0, abs(d(v.co)) / 0.01)
    bmesh.ops.reverse_faces(tmp, faces=[g for g in dup['geom'] if isinstance(g, bmesh.types.BMFace)])
    bmesh.ops.remove_doubles(tmp, verts=list(tmp.verts), dist=1e-5)
    # 몸 구멍 메우기: 경계 고리마다 면 하나 → 삼각형, UV 는 고리의 한 점(단색)
    bb, _ = snap(bm)
    hole = [e for e in bb if all(abs(d(v.co)) < 1e-4 and (v.co - center).length < rim_r for v in e.verts)]
    res = bmesh.ops.holes_fill(bm, edges=hole, sides=0)
    newf = res['faces']
    if newf:
        tri = bmesh.ops.triangulate(bm, faces=newf, quad_method='BEAUTY', ngon_method='BEAUTY')
        newf = tri['faces']
        # 구멍 메운 면의 UV: 고리 둘레 텍스처 밝기의 가운데값인 점(너무 밝거나 어두운 얼룩 피하기)
        ring = [l[uv].uv.copy() for e in hole for l in e.link_loops if l.face not in newf]
        ring.sort(key=(lambda u: lum(u)) if lum else (lambda u: 0))
        ref = ring[len(ring) // 2]
        for f in newf:
            if f.normal.dot(n) < 0:
                f.normal_flip()
            for l in f.loops:
                l[uv].uv = ref
    return tmp, center, len(pvs), len(newf)


def tail_line(V, H):
    """몸 뒤로 나온 꼬리의 가운데 줄(꺾은선 약 9점, 블렌더 좌표)과 굵기(반지름). V = 자르기 전 모든 점(numpy)"""
    import numpy as np
    low = V[:, 2] < 0.5 * H
    back = float(V[(V[:, 2] > 0.36 * H) & (V[:, 2] < 0.5 * H) & (np.abs(V[:, 0]) < 0.1 * H), 1].max())  # 꼬리보다 조금 위에서 잰 몸의 가장 뒤
    T = V[low & (V[:, 1] > back - 0.02 * H)]
    rootc = T[T[:, 1] < back + 0.04 * H].mean(0)
    tip = T[np.argmax(np.linalg.norm(T - rootc, axis=1))]
    ax = tip - rootc; L = np.linalg.norm(ax); ax /= L
    t = (T - rootc) @ ax
    pts = [rootc]
    for i in range(1, 8):
        m = (t > (i - 0.5) / 7 * L) & (t <= (i + 0.5) / 7 * L)
        if m.sum() > 3:
            pts.append(T[m].mean(0))
    pts.append(tip - ax * 0.02 * H)
    pts = np.array(pts)
    r = float(np.median([np.min(np.linalg.norm(pts - p, axis=1)) for p in T[t > 0.2 * L]]))
    return pts, r


def line_dist(P, p):
    """꺾은선 P 위 가장 가까운 점까지 거리, 줄 따라 잰 길이(첫 점 앞은 음수로 이어 잼)"""
    import numpy as np
    best, acc, s_best = 1e9, 0.0, 0.0
    for i in range(len(P) - 1):
        a, b = P[i], P[i + 1]; ab = b - a; l2 = float(ab @ ab); l = l2 ** 0.5
        u = float((p - a) @ ab) / l2 if l2 > 0 else 0.0
        u = max(-1e9 if i == 0 else 0.0, min(1.0, u))
        d = float(np.linalg.norm(a + ab * u - p))
        if d < best:
            best, s_best = d, acc + u * l
        acc += l
    return best, s_best


def stub(center, n, r, tail):
    """뭉툭 꼬리: 꼬리 뿌리(center, 꼬리 방향 n, 굵기 r)에 둥근 혹. UV 는 가까운 꼬리 겉면에서 가져와 색이 이어짐"""
    from mathutils.bvhtree import BVHTree
    from mathutils.geometry import barycentric_transform
    b = bmesh.new()
    bmesh.ops.create_icosphere(b, subdivisions=2, radius=1.0)
    # 꼬리 방향으로 조금 납작한 공, 뿌리 자리에서 조금 밖으로
    z = Vector((0, 0, 1)); q = z.rotation_difference(n)
    for v in b.verts:
        p = v.co.copy(); p.z = p.z * 0.75 + 0.15
        v.co = center + q @ (p * r * 1.08)
    tail.faces.ensure_lookup_table()
    tuv = tail.loops.layers.uv.active
    bvh = BVHTree.FromBMesh(tail)
    uvl = b.loops.layers.uv.new('UVMap')
    for f in b.faces:
        for l in f.loops:
            loc, _, fi, _ = bvh.find_nearest(l.vert.co)
            tf = tail.faces[fi]; ps = [x.vert.co for x in tf.loops[:3]]
            w = barycentric_transform(loc, *ps, Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))
            l[uvl].uv = tf.loops[0][tuv].uv * w.x + tf.loops[1][tuv].uv * w.y + tf.loops[2][tuv].uv * w.z
    return b

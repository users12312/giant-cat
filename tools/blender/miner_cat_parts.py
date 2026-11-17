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


def cut_part(bm, uv, plane_co, plane_no, region, mirror_k, lum=None):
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
    # 조각 닫기: 복제 → 평면 너머로 접어 납작하게(mirror_k) → 면 뒤집기 → 경계 이어 붙이기
    dup = bmesh.ops.duplicate(tmp, geom=list(tmp.verts) + list(tmp.edges) + list(tmp.faces))
    for v in [g for g in dup['geom'] if isinstance(g, bmesh.types.BMVert)]:
        v.co = v.co - n * (d(v.co) * (1 + mirror_k))
    bmesh.ops.reverse_faces(tmp, faces=[g for g in dup['geom'] if isinstance(g, bmesh.types.BMFace)])
    bmesh.ops.remove_doubles(tmp, verts=list(tmp.verts), dist=1e-5)
    # 몸 구멍 메우기: 경계 고리마다 면 하나 → 삼각형, UV 는 고리의 한 점(단색)
    bb, _ = snap(bm)
    hole = [e for e in bb if region(e.verts[0].co) and abs(d(e.verts[0].co)) < 1e-4 and abs(d(e.verts[1].co)) < 1e-4]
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

# 새 광부 고양이 단계(LOD)·눈 찾기·내보내기 도우미(miner_cat_build.py 가 부름).
# 중간·멀리 단계는 자르기 전 한 덩어리를 UV 없이 줄이고(솔기에 안 막혀 150 삼각형까지 모양 유지), 색은 원본 텍스처에서 꼭짓점 색으로 굽는다.
# 눈은 텍스처의 작은 점이라 줄이면 번지므로, 꼭짓점 색에서는 살색으로 지우고 게임 셰이더가 눈 자리(extras.eyes)에 또렷이 그린다.
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

G = lambda p: [round(p[0], 4), round(p[2], 4), round(-p[1], 4)]  # 블렌더 → 게임(glTF) 좌표


def decimate(o, ratio):
    if ratio >= 1:
        return
    m = o.modifiers.new('dec', 'DECIMATE'); m.decimate_type = 'COLLAPSE'; m.ratio = ratio; m.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.remove(m)
    old = o.data; o.data = me; me.name = old.name
    bpy.data.meshes.remove(old)
    for p in me.polygons:
        p.use_smooth = True


def hi_copy(o):
    """줄이기 전 겉면 복제(법선 옮기기용, transfer_normals 가 지움)"""
    h = bpy.data.objects.new(o.name + '_hi', o.data.copy()); bpy.context.scene.collection.objects.link(h)
    return h


def transfer_normals(o, hi):
    """촘촘한 겉면(hi)의 부드러운 법선을 줄인 메시의 꼭짓점 법선으로 옮김(모양은 그대로, 빛이 각지지 않게). hi 는 지움"""
    m = o.modifiers.new('dt', 'DATA_TRANSFER'); m.object = hi
    m.use_loop_data = True; m.data_types_loops = {'CUSTOM_NORMAL'}; m.loop_mapping = 'POLYINTERP_NEAREST'
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    o.modifiers.remove(m)
    old = o.data; o.data = me; me.name = old.name
    bpy.data.meshes.remove(old)
    hm = hi.data; bpy.data.objects.remove(hi); bpy.data.meshes.remove(hm)


def texel(px, uv):
    T = px.shape[0]
    x = min(T - 1, max(0, int(uv[0] % 1.0 * T))); y = min(T - 1, max(0, int(uv[1] % 1.0 * T)))
    return px[y, x, :3]


def find_eyes(o, px, H):
    """얼굴 앞쪽 면마다 여러 점을 찍어 텍스처가 진한 곳을 모은다 → 눈 둘의 가운데·반지름(게임 좌표), 눈 둘레 살색(sRGB 0~1)"""
    me = o.data; uvl = me.uv_layers.active.data
    hits, ring_cands = [], []
    bary = [(a / 4, b / 4, 1 - a / 4 - b / 4) for a in range(5) for b in range(5 - a)]
    for p in me.polygons:
        c = p.center
        if c.z < 0.55 * H or c.y > 0:
            continue
        vs = [me.vertices[i].co for i in p.vertices]; us = [uvl[li].uv for li in p.loop_indices]
        for w in bary:
            q = vs[0] * w[0] + vs[1] * w[1] + vs[2] * w[2]
            u = us[0] * w[0] + us[1] * w[1] + us[2] * w[2]
            col = texel(px, u)
            lum = 0.3 * col[0] + 0.59 * col[1] + 0.11 * col[2]
            (hits if lum < 0.3 else ring_cands).append((np.array(tuple(q)), col))
    eyes = []
    for sg in (1, -1):
        P = np.array([h[0] for h in hits if h[0][0] * sg > 0])
        c = P.mean(0)
        P = P[np.linalg.norm(P - c, axis=1) < 0.08 * H]  # 다른 얼룩 빼기
        c = P.mean(0); r = float(np.percentile(np.linalg.norm(P - c, axis=1), 95))
        eyes.append((c, r))
    ring = [h[1] for h in ring_cands if any(1.8 * r < np.linalg.norm(h[0] - c) < 3.2 * r for c, r in eyes)]
    skin = np.median(np.array(ring), axis=0)
    # 왼눈(+x) 먼저
    eyes.sort(key=lambda e: -e[0][0])
    return [G(c) + [round(r, 4)] for c, r in eyes], [round(float(x), 4) for x in skin]


def srgb_lin(c):
    c = np.asarray(c, np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def make_lod(fused, name, tris, px, eyes, skin, H):
    """자르기 전 한 덩어리를 tris 삼각형으로 줄이고 꼭짓점 색을 굽는다(뼈·UV·재질 없음)"""
    fused.faces.ensure_lookup_table()
    uv = fused.loops.layers.uv.active
    bvh = BVHTree.FromBMesh(fused)
    b = fused.copy()
    for l in list(b.loops.layers.uv):
        b.loops.layers.uv.remove(l)
    me = bpy.data.meshes.new(name); b.to_mesh(me); b.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    decimate(o, tris / len(me.polygons))
    me = o.data
    E = [(np.array([e[0], -e[2], e[1]]), e[3]) for e in eyes]  # 게임 → 블렌더
    sk = np.array(skin)
    cols = np.zeros((len(me.vertices), 4))
    for v in me.vertices:
        loc, nrm, fi, dist = bvh.find_nearest(v.co)
        f = fused.faces[fi]
        ps = [l.vert.co for l in f.loops[:3]]
        acc = np.zeros(3); n = 0
        # 점 하나 + 둘레 몇 점의 평균(큰 삼각형에서 얼룩 한 점에 끌려가지 않게)
        for off in (Vector((0, 0, 0)),):
            w = barycentric_transform(loc + off, *ps, Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))
            u = f.loops[0][uv].uv * w.x + f.loops[1][uv].uv * w.y + f.loops[2][uv].uv * w.z
            acc += texel(px, u); n += 1
        c = acc / n
        p = np.array(tuple(v.co))
        if any(np.linalg.norm(p - ec) < r * 1.8 for ec, r in E):
            c = sk
        cols[v.index, :3] = srgb_lin(c); cols[v.index, 3] = 1
    a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', cols.astype(np.float32).ravel())
    me.color_attributes.active_color = a
    for p in me.polygons:
        p.use_smooth = True
    return o


def tail_param(o, tail, body, TP, TC):
    """중간·멀리 단계 점마다 UV.x = 꼬리 따라 잰 길이(0 뿌리 ~ 1 끝, 몸 점은 0). 꼬리 조각에 더 가까운 점만 꼬리로 친다"""
    import miner_cat_parts as P
    bt, bb = BVHTree.FromBMesh(tail), BVHTree.FromBMesh(body)
    _, s0 = P.line_dist(TP, np.array(tuple(TC)))
    seg = np.linalg.norm(np.diff(TP, axis=0), axis=1).sum()
    TL = seg - s0
    me = o.data
    val = np.zeros(len(me.vertices))
    for v in me.vertices:
        dt = bt.find_nearest(v.co)[3]; db = bb.find_nearest(v.co)[3]
        if dt < db:
            _, sv = P.line_dist(TP, np.array(tuple(v.co)))
            val[v.index] = min(1.0, max(0.0, (sv - s0) / TL))
    lay = me.uv_layers.new(name='UVMap')
    for l in me.loops:
        lay.data[l.index].uv = (float(val[l.vertex_index]), 0.0)
    print('TAILPARAM', o.name, int((val > 0).sum()), 'of', len(val))


def _export(path, objs, **kw):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    base = dict(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                export_animations=False, export_morph=False, export_extras=True, export_cameras=False, export_lights=False,
                export_tangents=False, export_normals=True)
    base.update(kw)
    bpy.ops.export_scene.gltf(**base)
    import os
    print('EXPORTED', path, os.path.getsize(path) // 1024, 'KB')


def export_near(mesh, rig, path):
    _export(path, [rig, mesh], export_skins=True, export_all_influences=False, export_influence_nb=4, export_def_bones=False,
            export_texcoords=True, export_materials='EXPORT', export_image_format='WEBP', export_image_quality=86,
            export_vertex_color='NONE')


def export_lod(o, path, uv=False):
    o.data.materials.clear()
    _export(path, [o], export_skins=False, export_texcoords=uv, export_materials='NONE', export_vertex_color='ACTIVE')

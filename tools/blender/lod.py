# 단계별 모델(LOD): 솔기 붙이기 → 줄이기(가중치·UV 유지) → 가중치 4개 제한·정규화 → 모양 키 다시 만들기
import bpy, bmesh
from mathutils import Vector
import shapes, blink


def decimate(mesh, ratio):
    off = Vector(mesh.get('off', (0.104, 0.035, -0.031)))
    if mesh.data.shape_keys:
        mesh.shape_key_clear()
    bm = bmesh.new(); bm.from_mesh(mesh.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(mesh.data); bm.free()
    bpy.ops.object.select_all(action='DESELECT')
    mesh.select_set(True); bpy.context.view_layer.objects.active = mesh
    m = mesh.modifiers.new('dec', 'DECIMATE')
    m.decimate_type = 'COLLAPSE'
    m.ratio = ratio * 52356 / sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    m.use_collapse_triangulate = True
    bpy.ops.object.modifier_move_to_index(modifier='dec', index=0)
    bpy.ops.object.modifier_apply(modifier='dec')
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    normals = [v.normal.copy() for v in mesh.data.vertices]
    shapes.build(mesh, normals, off)
    adj = [[] for _ in mesh.data.vertices]
    for e in mesh.data.edges:
        a, b = e.vertices; adj[a].append(b); adj[b].append(a)
    blink.build(mesh, normals, off, adj, list(range(len(adj))), smooth_iters=2)

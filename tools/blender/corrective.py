# 보정 모양 키: 특정 자세(클립·프레임)에서 굽힌 메쉬의 구김을 매끈하게 펴고, 그 차이를 쉼 자세 공간으로 되돌려 키로 저장
# 사용: blender -b --python tools/blender/corrective.py -- <rig.blend>   (같은 파일에 저장)
# 코드(cat.ts)는 해당 동작의 섞임 비율만큼 이 키를 켬: loaf_fix(식빵·자기·누워 핥기), sit_fix(앉기·그루밍)
import bpy, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from mathutils import Vector, Matrix
import anim_core as A, clips, rig_def as R

FIXES = [  # (키 이름, 클립, 프레임, 반복 횟수)
    ('loaf_fix', 'loaf', 0, 100),
    ('sit_fix', 'idle_sit', 0, 100),
]


def weld_map(me):
    rep, seen = [], {}
    for v in me.vertices:
        k = (round(v.co.x, 5), round(v.co.y, 5), round(v.co.z, 5))
        rep.append(seen.setdefault(k, v.index))
    adj = {}
    for e in me.edges:
        a, b = rep[e.vertices[0]], rep[e.vertices[1]]
        if a != b:
            adj.setdefault(a, set()).add(b); adj.setdefault(b, set()).add(a)
    return rep, adj


def mask_of(P, off):
    out = []
    for p in P:
        q = p - off
        m = 0.0
        for s in 'LR':
            H = Vector(R.HIND[s][0])
            d = Vector((q.x - H.x, (q.y - H.y) * 0.8, (q.z - H.z) * 1.2)).length
            m = max(m, 1 - min(1, max(0, (d - 0.32) / 0.18)))
        if q.z > 0.95: m = 0
        out.append(m)
    return out


def build(arm, mesh, name, clip, frame, iters):
    me = mesh.data
    rig = A.Rig(arm)
    A.bake(rig, clips.ALL[clip])
    bpy.context.scene.frame_set(frame + 1)
    dg = bpy.context.evaluated_depsgraph_get()
    ev = mesh.evaluated_get(dg)
    tmp = ev.to_mesh()
    Pd = [v.co.copy() for v in tmp.vertices]
    ev.to_mesh_clear()
    off = Vector(mesh['off'])
    rest = [v.co.copy() for v in me.vertices]
    rep, adj = weld_map(me)
    msk = mask_of(rest, off)
    S = {r: Pd[r].copy() for r in set(rep)}
    reps = [r for r in S if msk[r] > 0 and r in adj]
    for it in range(iters * 2):
        lam = 0.5 if it % 2 == 0 else -0.53  # 타우빈: 줄어듦 없이 매끈하게
        new = {}
        for r in reps:
            nb = adj[r]
            avg = sum((S[n] for n in nb), Vector()) / len(nb)
            new[r] = S[r] + (avg - S[r]) * lam * msk[r]
        S.update(new)
    # 뼈 행렬로 쉼 공간 되돌리기
    BM = {pb.name: pb.matrix @ pb.bone.matrix_local.inverted() for pb in arm.pose.bones}
    names = {g.index: g.name for g in mesh.vertex_groups}
    key = mesh.shape_key_add(name=name, from_mix=False)
    key.value = 0.0
    moved = 0
    for v in me.vertices:
        d = S[rep[v.index]] - Pd[rep[v.index]]
        if d.length < 1e-6:
            continue
        M = Matrix(((0, 0, 0), (0, 0, 0), (0, 0, 0)))
        tot = 0
        for g in v.groups:
            n = names[g.group]
            if n in BM and g.weight > 0:
                M += BM[n].to_3x3() * g.weight; tot += g.weight
        if tot <= 0: continue
        key.data[v.index].co = rest[v.index] + (M * (1 / tot)).inverted_safe() @ d
        moved += 1
    print('CORRECTIVE', name, clip, frame, 'moved', moved)
    arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.matrix_basis.identity()


if __name__ == '__main__':
    path = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
    bpy.ops.wm.open_mainfile(filepath=path)
    arm = bpy.data.objects['CatRig']; mesh = bpy.data.objects['cat']
    for kb in list(mesh.data.shape_keys.key_blocks):
        if kb.name.endswith('_fix'):
            mesh.shape_key_remove(kb)
    for f in FIXES + list(getattr(R, 'EXTRA_FIXES', [])):
        build(arm, mesh, *f)
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    bpy.ops.wm.save_as_mainfile(filepath=path)

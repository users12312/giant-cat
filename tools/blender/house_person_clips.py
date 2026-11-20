# 집사 동작 고르기·재기(house_person.py 가 부름). 동작은 Quaternius Universal Animation Library 1·2 무료판(CC0) 그대로.
# 같은 사람 뼈 이름이라 우리 몸 뼈대에 NLA 줄로 붙이기만 한다. 재는 것:
#  - 걷기류: 디딘 발볼이 뒤로 밀리는 빠르기 = 발이 안 미끄러지는 앞으로 가는 빠르기(m/s, 몸 크기 반영)
#  - 앉기: 앉은 자세의 엉덩이 높이·앞뒤 자리, 발 자리 / 줍기·잡기: 손이 가장 낮은(멀리 간) 순간과 그 자리
import bpy, os, json
from mathutils import Vector

UAL1 = ('ual', 'Universal Animation Library[Standard]', 'Unreal-Godot', 'UAL1_Standard.glb')
UAL2 = ('ual2', 'x', 'Universal Animation Library 2[Standard]', 'Unreal-Godot', 'UAL2_Standard.glb')
# 고른 동작(집사 머리 humanBrain.ts 가 이 이름으로 부름)
KEEP1 = ['Idle_Loop', 'Walk_Loop', 'Sitting_Enter', 'Sitting_Idle_Loop', 'Sitting_Exit', 'PickUp_Table',
         'Crouch_Idle_Loop', 'Interact']
KEEP2 = ['Farm_Harvest', 'Farm_Watering', 'Idle_FoldArms_Loop', 'Idle_No_Loop', 'Idle_TalkingPhone_Loop', 'Walk_Carry_Loop',
         'LayToIdle']


def import_clips(dl):
    """두 묶음을 불러와 고른 동작만 남기고, 딸려 온 뼈대·몸은 지움. 반환: 남긴 동작 이름 목록"""
    keep = []
    for parts, names in ((UAL1, KEEP1), (UAL2, KEEP2)):
        before_o, before_a = set(bpy.data.objects), set(bpy.data.actions)
        bpy.ops.import_scene.gltf(filepath=os.path.join(dl, *parts))
        for o in [o for o in bpy.data.objects if o not in before_o]:
            bpy.data.objects.remove(o, do_unlink=True)
        for a in [a for a in bpy.data.actions if a not in before_a]:
            base = a.name.split('.')[0]
            if base in names and base not in keep:
                a.name = base
                a.use_fake_user = True
                keep.append(base)
            else:
                bpy.data.actions.remove(a)
    miss = [n for n in KEEP1 + KEEP2 if n not in keep]
    if miss:
        raise RuntimeError('동작 없음: %s' % miss)
    return keep


def set_action(arm, name):
    ad = arm.animation_data or arm.animation_data_create()
    a = bpy.data.actions[name]
    ad.action = a
    if hasattr(ad, 'action_slot') and a.slots:
        ad.action_slot = a.slots[0]
    return a


def _frames(a):
    f0, f1 = a.frame_range
    return int(round(f0)), int(round(f1))


def _bw(arm, bone):
    return arm.matrix_world @ arm.pose.bones[bone].head


def foot_speed(arm, name):
    """제자리 걷기 동작: 발볼이 바닥(가장 낮은 곳 + 2 cm 안)에 있는 동안 뒤로 밀리는 평균 빠르기(m/s)"""
    a = set_action(arm, name)
    f0, f1 = _frames(a)
    fps = bpy.context.scene.render.fps
    out = {}
    for b in ('ball_l', 'ball_r'):
        pts = []
        for f in range(f0, f1 + 1):
            bpy.context.scene.frame_set(f)
            pts.append(_bw(arm, b).copy())
        low = min(p.z for p in pts)
        v, n = 0.0, 0
        for i in range(1, len(pts)):
            if pts[i].z < low + 0.02 and pts[i - 1].z < low + 0.02:
                v += (pts[i - 1].y - pts[i].y) * fps  # 앞 = 블렌더 -y (three +z)
                n += 1
        out[b] = v / max(n, 1)
    return {'speed': round(-(out['ball_l'] + out['ball_r']) / 2, 4), 'len': round((f1 - f0) / fps, 4), 'raw': out}


def pose_at(arm, name, frame=None, bones=('pelvis', 'hand_l', 'hand_r', 'ball_l', 'ball_r', 'Head')):
    a = set_action(arm, name)
    f0, f1 = _frames(a)
    bpy.context.scene.frame_set(frame if frame is not None else (f0 + f1) // 2)
    # 블렌더(x, y, z) → three(x, z, -y) 로 적음
    return {b: [round(v, 3) for v in (lambda p: (p.x, p.z, -p.y))(_bw(arm, b))] for b in bones}


def hand_low(arm, name):
    """손(두 손 가운데)이 가장 낮은 프레임과 그때 자리(three 좌표, 뿌리 기준)"""
    a = set_action(arm, name)
    f0, f1 = _frames(a)
    fps = bpy.context.scene.render.fps
    best = None
    for f in range(f0, f1 + 1):
        bpy.context.scene.frame_set(f)
        p = (_bw(arm, 'hand_l') + _bw(arm, 'hand_r')) / 2
        if best is None or p.z < best[1].z:
            best = (f, p.copy())
    f, p = best
    return {'t': round((f - f0) / fps, 3), 'len': round((f1 - f0) / fps, 3), 'at': [round(p.x, 3), round(p.z, 3), round(-p.y, 3)]}


def hand_far(arm, name):
    """손(두 손 가운데)이 가장 앞으로 나간 프레임과 자리"""
    a = set_action(arm, name)
    f0, f1 = _frames(a)
    fps = bpy.context.scene.render.fps
    best = None
    for f in range(f0, f1 + 1):
        bpy.context.scene.frame_set(f)
        p = (_bw(arm, 'hand_l') + _bw(arm, 'hand_r')) / 2
        if best is None or -p.y > -best[1].y:
            best = (f, p.copy())
    f, p = best
    return {'t': round((f - f0) / fps, 3), 'len': round((f1 - f0) / fps, 3), 'at': [round(p.x, 3), round(p.z, 3), round(-p.y, 3)]}


def seat_low(arm, body, name='Sitting_Idle_Loop'):
    """앉은 자세: 허벅지 뒤 가장 낮은 점 높이와 그 앞뒤 자리(엉덩이가 닿는 면)"""
    set_action(arm, name)
    a = bpy.data.actions[name]
    bpy.context.scene.frame_set(_frames(a)[0] + 5)
    bpy.context.view_layer.update()
    vg = {g.index: g.name for g in body.vertex_groups}
    dg = bpy.context.evaluated_depsgraph_get()
    ev = body.evaluated_get(dg); em = ev.to_mesh()
    thigh = {i for i, n in vg.items() if n.startswith('thigh') or n == 'pelvis'}
    pts = [body.matrix_world @ em.vertices[v.index].co for v in body.data.vertices
           if v.groups and max(v.groups, key=lambda g: g.weight).group in thigh]
    low = min(pts, key=lambda p: p.z)
    back = max(p.y for p in pts)  # 엉덩이 뒤끝(블렌더 +y = 뒤)
    feet = min((body.matrix_world @ v.co).z for v in em.vertices)
    ev.to_mesh_clear()
    return {'low': round(low.z, 3), 'lowZ': round(-low.y, 3), 'backZ': round(-back, 3), 'feet': round(feet, 3)}


def measure(arm, body, keep, out_path):
    m = {'walk': foot_speed(arm, 'Walk_Loop'), 'carry': foot_speed(arm, 'Walk_Carry_Loop'),
         'seat': seat_low(arm, body), 'sitPose': pose_at(arm, 'Sitting_Idle_Loop'),
         'harvest': hand_low(arm, 'Farm_Harvest'), 'table': hand_far(arm, 'PickUp_Table'),
         'interact': hand_far(arm, 'Interact'), 'crouch': pose_at(arm, 'Crouch_Idle_Loop'),
         'idle': pose_at(arm, 'Idle_Loop'), 'lay0': pose_at(arm, 'LayToIdle', int(bpy.data.actions['LayToIdle'].frame_range[0])), 'lens': {}}
    fps = bpy.context.scene.render.fps
    for n in keep:
        f0, f1 = _frames(bpy.data.actions[n])
        m['lens'][n] = round((f1 - f0) / fps, 3)
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(m, f, ensure_ascii=False, indent=1)
    print('MEASURE', json.dumps(m, ensure_ascii=False))
    return m


def to_nla(arm, keep, default='Idle_Loop'):
    """내보낼 때 각 동작이 이 뼈대에 붙도록 NLA 줄로 둠(줄 하나 = glTF 동작 하나)"""
    ad = arm.animation_data or arm.animation_data_create()
    for t in list(ad.nla_tracks):
        ad.nla_tracks.remove(t)
    for n in keep:
        a = bpy.data.actions[n]
        tr = ad.nla_tracks.new(); tr.name = n
        st = tr.strips.new(n, int(a.frame_range[0]), a)
        if hasattr(st, 'action_slot') and a.slots:
            st.action_slot = a.slots[0]
        tr.mute = True
    set_action(arm, default)

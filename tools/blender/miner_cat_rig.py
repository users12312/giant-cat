# 새 광부 고양이 뼈대·가중치(miner_cat_build.py 가 부름). 사람용 자동 뼈대 대신 이 몸에 맞춘 작은 뼈대(14개):
#  root ─ body_low ─ body_mid ─ body_top ─ ear_L/R        (몸: 등뼈 3개에 높이 따라 부드럽게)
#                  │          └ arm_L/R(어깨에서 돎) ─ hand_R(곡괭이 소켓, 가중치 없음)
#                  └ tail_1 ─ tail_2 ─ tail_3            (꼬리: 뿌리는 몸과 섞임)
#  └ foot_L/R
# 귀·팔·발은 자기 뼈에 100%(딱딱한 조각). 모든 뼈는 위(+Z)를 향하고 굴림 0 → glTF 에서 쉬는 회전이 0(코드에서 rotation 을 바로 씀).
import bpy
import numpy as np
from mathutils import Vector

BL = 0.05  # 뼈 길이(모양만, 동작과 무관)


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def tail_line(body, H):
    """몸 뒤로 나온 꼬리의 가운데 줄(꺾은선 8점)과 굵기"""
    V = np.array([tuple(v.co) for v in body.data.vertices])
    low = V[:, 2] < 0.5 * H
    # 몸 등 쪽 끝(꼬리보다 조금 위 높이에서 잰 몸의 가장 뒤)
    back = float(V[(V[:, 2] > 0.36 * H) & (V[:, 2] < 0.5 * H) & (np.abs(V[:, 0]) < 0.1 * H), 1].max())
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
    return pts, r, back


def nearest_on_line(P, p):
    """꺾은선 P 위 가장 가까운 점까지 거리, 줄 따라 잰 길이"""
    best, acc, s_best = 1e9, 0.0, 0.0
    for i in range(len(P) - 1):
        a, b = P[i], P[i + 1]; ab = b - a; l2 = ab @ ab
        u = min(1.0, max(0.0, ((p - a) @ ab) / l2)) if l2 > 0 else 0.0
        d = np.linalg.norm(a + ab * u - p)
        if d < best:
            best, s_best = d, acc + u * np.sqrt(l2)
        acc += np.sqrt(l2)
    return best, s_best


def build(objs, pieces, H):
    body = objs['body']
    pts, tr, back = tail_line(body, H)
    seg = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]); TL = seg[-1]
    at = lambda s: np.array([np.interp(s, seg, pts[:, k]) for k in range(3)])
    t1 = at(0) + np.array([0, -0.06 * H, 0.0])  # 뿌리는 몸 속
    t2, t3 = at(TL * 0.36), at(TL * 0.68)
    print('TAIL len %.3f radius %.3f back %.3f' % (TL, tr, back))

    def piece_axis(name):
        o = objs[name]; V = np.array([tuple(v.co) for v in o.data.vertices])
        c = V.mean(0); ax = np.linalg.svd(V - c)[2][0]
        if ax[2] < 0:
            ax = -ax
        h = np.ptp((V - c) @ ax) / 2
        return c, ax, h, Vector(pieces[name][1])

    J = {'root': Vector((0, 0, 0)), 'body_low': Vector((0, 0, 0.12 * H)), 'body_mid': Vector((0, 0, 0.42 * H)), 'body_top': Vector((0, 0, 0.68 * H))}
    for sd in 'LR':
        J['ear_' + sd] = pieces['ear_' + sd][1] - Vector((0, 0, 0.01 * H))
        c, ax, h, rim = piece_axis('arm_' + sd)
        sh = c + ax * h * 0.72
        J['arm_' + sd] = Vector((rim.x, sh[1], sh[2]))  # 어깨: 팔 위쪽 끝, 몸 표면 높이
        if sd == 'R':
            hd = c - ax * h * 0.62
            J['hand_R'] = Vector((float(hd[0]), float(hd[1]), float(hd[2])))
        J['foot_' + sd] = pieces['foot_' + sd][1] + Vector((0, 0, 0.005 * H))
    J['tail_1'], J['tail_2'], J['tail_3'] = Vector(t1), Vector(t2), Vector(t3)
    parent = {'body_low': 'root', 'body_mid': 'body_low', 'body_top': 'body_mid', 'ear_L': 'body_top', 'ear_R': 'body_top',
              'arm_L': 'body_mid', 'arm_R': 'body_mid', 'hand_R': 'arm_R', 'foot_L': 'root', 'foot_R': 'root',
              'tail_1': 'body_low', 'tail_2': 'tail_1', 'tail_3': 'tail_2'}

    arm_d = bpy.data.armatures.new('MinerCatRig'); arm = bpy.data.objects.new('MinerCatRig', arm_d)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for nm, p in J.items():
        b = arm_d.edit_bones.new(nm); b.head = p; b.tail = p + Vector((0, 0, BL * H)); b.roll = 0; b.use_deform = nm != 'hand_R'
        eb[nm] = b
    for nm, pa in parent.items():
        eb[nm].parent = eb[pa]; eb[nm].use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    for nm, p in J.items():
        print('BONE %-8s (%.3f %.3f %.3f)' % (nm, p.x, p.y, p.z))

    # 가중치: 딱딱한 조각
    for nm, o in objs.items():
        if nm == 'body':
            continue
        g = o.vertex_groups.new(name=nm)
        g.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
    # 몸: 높이 따라 등뼈 3개 + 꼬리
    G = {n: body.vertex_groups.new(name=n) for n in ('body_low', 'body_mid', 'body_top', 'tail_1', 'tail_2', 'tail_3')}
    zl, zm, zt = J['body_low'].z, J['body_mid'].z, J['body_top'].z
    tp = np.array([t1, t2, t3, pts[-1]]); ts = [0.0]
    for i in range(3):
        ts.append(ts[-1] + np.linalg.norm(tp[i + 1] - tp[i]))
    exit_s = np.linalg.norm(at(0) - t1)  # 꼬리가 몸 밖으로 나오는 곳(뿌리부터 길이)
    for v in body.data.vertices:
        p = np.array(tuple(v.co)); z = p[2]
        w = {}
        if z <= zm:
            k = smooth(zl, zm, z); w['body_low'] = 1 - k; w['body_mid'] = k
        else:
            k = smooth(zm + 0.03 * H, zt + 0.04 * H, z); w['body_mid'] = 1 - k; w['body_top'] = k
        d, s = nearest_on_line(tp, p)
        if d < tr * 1.6 and p[1] > back - 0.12 * H and z < 0.55 * H:
            b = smooth(exit_s * 0.35, exit_s + 0.03 * H, s) * (1 - smooth(tr * 1.25, tr * 1.6, d))
            if b > 0:
                # 꼬리 뼈 셋: 마디 사이를 부드럽게 넘김
                dl = 0.05 * H
                k3 = smooth(ts[2] - dl, ts[2] + dl, s); k1 = 1 - smooth(ts[1] - dl, ts[1] + dl, s)
                tw = {'tail_1': k1, 'tail_2': max(0.0, 1 - k1 - k3), 'tail_3': k3}
                w = {n: x * (1 - b) for n, x in w.items()}
                w['body_low'] = w.get('body_low', 0) + w.pop('body_mid', 0) + w.pop('body_top', 0)  # 꼬리 뿌리 둘레는 아래 등뼈에만
                for n, x in tw.items():
                    w[n] = w.get(n, 0) + x * b
        tot = sum(w.values())
        for n, x in w.items():
            if x / tot > 1e-3:
                G[n].add([v.index], x / tot, 'REPLACE')

    # 한 메시로 합치기 + 뼈대에 묶기
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs.values():
        o.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    body.name = 'miner_cat'; body.data.name = 'miner_cat'
    body.parent = arm
    m = body.modifiers.new('rig', 'ARMATURE'); m.object = arm
    return body, arm, J

# 새 광부 고양이 뼈대·가중치(miner_cat_build.py 가 부름). 이 몸에 맞춘 작은 뼈대(21개):
#  root ─ body_low ─ body_mid ─ body_top(고개 돌리기) ─ ear_L ─ ear_L2 / ear_R ─ ear_R2   (귀 2마디: 뿌리·끝)
#       │          │          └ arm_L ─ hand_L / arm_R ─ hand_R(손 소켓, 가중치 없음)
#       │          └ tail_1 ─ tail_2 ─ tail_3 ─ tail_4 ─ tail_5     (따로 떼어 낸 꼬리 조각, 뿌리 = 자른 고리 가운데)
#       │          └ tail_stub                                       (뭉툭 꼬리 혹: 꼬리가 있을 땐 크기 0)
#       └ foot_L / foot_R
# 몸은 높이 따라 등뼈 3개에 부드럽게, 귀는 뿌리 → 끝으로 넘어가고, 팔·발은 자기 뼈에 100%. 꼬리는 줄 따라 5마디를 이어 넘김.
# 모든 뼈는 위(+Z)를 향하고 굴림 0 → glTF 에서 쉬는 회전이 0(코드에서 rotation 을 바로 씀).
import bpy
import numpy as np
from mathutils import Vector
import miner_cat_parts as P

BL = 0.05  # 뼈 길이(모양만, 동작과 무관)
NT = 5     # 꼬리 마디


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def ear_info(body, ears, H):
    """귀(몸에서 떼지 않음): 귀 평면(co, n) 위쪽 점들의 뿌리 고리 가운데·끝. 촘촘한 겉면에서 잼"""
    out = {}
    for sd, (co, n, reg) in ears.items():
        V = [v.co.copy() for v in body.data.vertices if reg(v.co)]
        d = [(p - co).dot(n) for p in V]
        ring = [p for p, x in zip(V, d) if abs(x) < 0.008 * H]
        up = [p for p, x in zip(V, d) if x > 0]
        tip = max(up, key=lambda p: p.z)
        center = sum(ring, Vector()) / len(ring)
        out[sd] = (center, n, co, reg, tip, (tip - co).dot(n))
        print('EAR %s ring %d up %d center (%.3f %.3f %.3f) tip (%.3f %.3f %.3f)' % (sd, len(ring), len(up), *center, *tip))
    return out


def build(objs, pieces, H, TP, TC, ears):
    """TP = 꼬리 가운데 줄(꺾은선), TC = 꼬리 뿌리(자른 고리 가운데), ears = ear_info()"""
    body = objs['body']
    tc = np.array(tuple(TC))
    # 꼬리 줄을 뿌리부터 다시 잼: 뿌리 = TC, 그 뒤는 줄 위 점들
    _, s0 = P.line_dist(TP, tc)
    seg = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(TP, axis=0), axis=1))])
    TL = seg[-1] - s0
    at = lambda x: np.array([np.interp(s0 + x, seg, TP[:, k]) for k in range(3)])
    tj = [tc] + [at(TL * i / NT) for i in range(1, NT)]
    ts = [0.0] + [TL * i / NT for i in range(1, NT)]
    print('TAIL len %.3f root (%.3f %.3f %.3f)' % (TL, *tc))

    def piece_axis(name):
        o = objs[name]; V = np.array([tuple(v.co) for v in o.data.vertices])
        c = V.mean(0); ax = np.linalg.svd(V - c)[2][0]
        if ax[2] < 0:
            ax = -ax
        h = np.ptp((V - c) @ ax) / 2
        return c, ax, h, Vector(pieces[name][1])

    J = {'root': Vector((0, 0, 0)), 'body_low': Vector((0, 0, 0.12 * H)), 'body_mid': Vector((0, 0, 0.42 * H)), 'body_top': Vector((0, 0, 0.68 * H))}
    ear_ax = {}
    for sd in 'LR':
        er = ears[sd][0] - Vector((0, 0, 0.01 * H))
        tip = np.array(tuple(ears[sd][4]))
        ax = tip - np.array(tuple(er)); el = float(np.linalg.norm(ax)); ax /= el
        ear_ax[sd] = (np.array(tuple(er)), ax, el)
        J['ear_' + sd] = er
        J['ear_' + sd + '2'] = Vector(tuple(np.array(tuple(er)) + ax * el * 0.45))
        c, ax2, h, rim = piece_axis('arm_' + sd)
        sh = c + ax2 * h * 0.72
        J['arm_' + sd] = Vector((rim.x, sh[1], sh[2]))  # 어깨: 팔 위쪽 끝, 몸 표면 높이
        hd = c - ax2 * h * 0.62
        J['hand_' + sd] = Vector((float(hd[0]), float(hd[1]), float(hd[2])))
        J['foot_' + sd] = pieces['foot_' + sd][1] + Vector((0, 0, 0.005 * H))
    for i in range(NT):
        J['tail_%d' % (i + 1)] = Vector(tuple(tj[i]))
    J['tail_stub'] = Vector(tuple(tc))
    parent = {'body_low': 'root', 'body_mid': 'body_low', 'body_top': 'body_mid',
              'ear_L': 'body_top', 'ear_R': 'body_top', 'ear_L2': 'ear_L', 'ear_R2': 'ear_R',
              'arm_L': 'body_mid', 'arm_R': 'body_mid', 'hand_L': 'arm_L', 'hand_R': 'arm_R', 'foot_L': 'root', 'foot_R': 'root',
              'tail_1': 'body_low', 'tail_stub': 'body_low'}
    for i in range(2, NT + 1):
        parent['tail_%d' % i] = 'tail_%d' % (i - 1)

    arm_d = bpy.data.armatures.new('MinerCatRig'); arm = bpy.data.objects.new('MinerCatRig', arm_d)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for nm, p in J.items():
        b = arm_d.edit_bones.new(nm); b.head = p; b.tail = p + Vector((0, 0, BL * H)); b.roll = 0
        b.use_deform = not nm.startswith('hand_')
        eb[nm] = b
    for nm, pa in parent.items():
        eb[nm].parent = eb[pa]; eb[nm].use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    for nm, p in J.items():
        print('BONE %-9s (%.3f %.3f %.3f)' % (nm, p.x, p.y, p.z))

    # 가중치: 팔·발 = 딱딱한 조각, 뭉툭 꼬리 = 혹 뼈
    for nm in ('arm_L', 'arm_R', 'foot_L', 'foot_R', 'tail_stub'):
        o = objs[nm]; g = o.vertex_groups.new(name=nm)
        g.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
    # 꼬리: 줄 따라 잰 길이로 5마디(마디 경계 ±35% 에서 부드럽게 넘김). 몸 속에 접힌 뿌리 쪽(길이 < 0)은 첫 마디
    o = objs['tail']; G = {i: o.vertex_groups.new(name='tail_%d' % (i + 1)) for i in range(NT)}
    gb = o.vertex_groups.new(name='body_low')  # 뿌리(첫 마디 앞 40%)는 몸과 섞어 꼬리가 휘어도 붙은 곳이 안 벌어짐
    sl = TL / NT
    for v in o.data.vertices:
        _, sv = P.line_dist(TP, np.array(tuple(v.co)))
        x = (sv - s0) / sl  # 마디 단위
        w = np.zeros(NT)
        for i in range(NT):
            lo, hi = i, i + 1
            a = 1.0 if i == 0 else smooth(lo - 0.35, lo + 0.35, x)
            b = 1.0 if i == NT - 1 else 1 - smooth(hi - 0.35, hi + 0.35, x)
            w[i] = a * b
        w /= max(1e-6, w.sum())
        kr = smooth(-0.15, 0.4, x)
        if 1 - kr > 1e-3:
            gb.add([v.index], 1 - kr, 'REPLACE')
        for i in range(NT):
            if w[i] * kr > 1e-3:
                G[i].add([v.index], float(w[i] * kr), 'REPLACE')
    # 몸: 높이 따라 등뼈 3개
    Gb = {n: body.vertex_groups.new(name=n) for n in ('body_low', 'body_mid', 'body_top')}
    zl, zm, zt = J['body_low'].z, J['body_mid'].z, J['body_top'].z
    for v in body.data.vertices:
        z = v.co.z
        if z <= zm:
            k = smooth(zl, zm, z); w = {'body_low': 1 - k, 'body_mid': k}
        else:
            k = smooth(zm + 0.03 * H, zt + 0.04 * H, z); w = {'body_mid': 1 - k, 'body_top': k}
        for n, x in w.items():
            if x > 1e-3:
                Gb[n].add([v.index], x, 'REPLACE')
    # 귀(몸과 한 겉면): 평면 위 높이 비율(0 뿌리 고리 ~ 1 끝)로 머리(body_top) → 귀 뿌리로, 귀 축 길이 비율 25~70% 에서 귀 끝 마디로
    for sd in 'LR':
        center, n, co, reg, tip, dtip = ears[sd]; er, ax, el = ear_ax[sd]
        g0 = body.vertex_groups.new(name='ear_' + sd); g1 = body.vertex_groups.new(name='ear_' + sd + '2')
        for v in body.data.vertices:
            if not reg(v.co):
                continue
            h = (v.co - co).dot(n) / dtip
            if h <= 0:
                continue
            kr = smooth(0.0, 0.3, h); k = smooth(0.25, 0.7, float((np.array(tuple(v.co)) - er) @ ax) / el)
            Gb['body_top'].add([v.index], 1 - kr, 'REPLACE')
            if kr * (1 - k) > 1e-3:
                g0.add([v.index], kr * (1 - k), 'REPLACE')
            if kr * k > 1e-3:
                g1.add([v.index], kr * k, 'REPLACE')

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

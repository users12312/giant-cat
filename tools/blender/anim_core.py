# 동작 엔진: '자세 사양'(채널 값)을 프레임마다 보간 → 자체 순운동학 + 다리 2뼈 IK → 쿼터니언 키 굽기
# 축 약속(모든 각도는 도, '쉼 자세 기준 세계 축'): pitch=X축(+면 앞쪽 뼈 끝이 아래로·다리 끝이 뒤로·꼬리 끝이 위로)
#   yaw=Z축(+면 앞쪽 뼈 끝이 고양이 왼쪽(+X)으로·꼬리 끝은 오른쪽으로), roll=Y축(+면 왼쪽이 아래로)
import math
import bpy
from mathutils import Vector, Matrix, Quaternion
from rig_def import HALF
import rig_def as _RD

FPS = 30
LEGS = {  # 다리: (거들, IK 1, IK 2, 끝 뼈(발/앞발), 발가락, 무릎 방향(몸 기준))
    'HL': ('hips', 'thigh_L', 'shin_L', 'foot_L', 'toe_L', Vector((0, -1, 0))),
    'HR': ('hips', 'thigh_R', 'shin_R', 'foot_R', 'toe_R', Vector((0, -1, 0))),
    'FL': ('chest', 'upperarm_L', 'forearm_L', 'paw_L', 'ftoe_L', Vector((0, 1, 0))),
    'FR': ('chest', 'upperarm_R', 'forearm_R', 'paw_R', 'ftoe_R', Vector((0, 1, 0))),
}
FK = ['spine1', 'spine2', 'chest', 'neck', 'head', 'jaw', 'ear_L', 'ear_R',
      'tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'scap_L', 'scap_R']


def qeul(p, y, r):
    return (Quaternion((0, 0, 1), math.radians(y)) @ Quaternion((1, 0, 0), math.radians(p))
            @ Quaternion((0, 1, 0), math.radians(r)))


class Rig:
    def __init__(self, arm):
        self.arm = arm
        self.bones = [b.name for b in arm.data.bones]
        self.parent = {b.name: (b.parent.name if b.parent else None) for b in arm.data.bones}
        self.M0 = {b.name: b.matrix_local.copy() for b in arm.data.bones}
        self.R0 = {n: m.to_quaternion() for n, m in self.M0.items()}
        self.rel = {n: (self.M0[p].inverted() @ self.M0[n] if p else self.M0[n].copy()) for n, p in self.parent.items()}
        self.head0 = {n: m.translation.copy() for n, m in self.M0.items()}
        self.tail0 = {b.name: b.tail_local.copy() for b in arm.data.bones}
        self.len = {b.name: b.length for b in arm.data.bones}
        # 뼈 순서: 부모 먼저
        order, seen = [], set()
        def visit(n):
            if n in seen: return
            if self.parent[n]: visit(self.parent[n])
            seen.add(n); order.append(n)
        for n in self.bones: visit(n)
        self.order = order

    # --- 순운동학 ---
    def reset(self):
        self.q = {n: Quaternion() for n in self.bones}
        self.loc = {n: Vector() for n in self.bones}
        self.W = {}

    def world(self, n):
        if n in self.W: return self.W[n]
        p = self.parent[n]
        basis = Matrix.Translation(self.loc[n]) @ self.q[n].to_matrix().to_4x4()
        m = (self.world(p) @ self.rel[n] if p else self.rel[n]) @ basis
        self.W[n] = m
        return m

    def dirty(self, n):
        """n 과 자손의 캐시 지우기"""
        kill = [n]
        while kill:
            k = kill.pop()
            self.W.pop(k, None)
            kill += [c for c, p in self.parent.items() if p == k]

    def set_fk(self, n, p=0.0, y=0.0, r=0.0):
        qw = qeul(p, y, r)
        self.q[n] = self.R0[n].inverted() @ qw @ self.R0[n]
        self.dirty(n)

    def set_hips(self, loc, rot, pivot=None):
        n = 'hips'
        R0 = self.M0[n]
        h = self.head0[n] if pivot is None else Vector(pivot)
        want = Matrix.Translation(h + Vector(loc)) @ qeul(*rot).to_matrix().to_4x4() @ Matrix.Translation(-h) @ R0
        parent_w = self.world('root') @ self.rel[n]
        basis = parent_w.inverted() @ want
        self.loc[n] = basis.translation.copy()
        self.q[n] = basis.to_quaternion()
        self.dirty(n)

    def aim(self, n, target):
        """뼈 n 의 끝이 target 을 향하게 (가장 짧은 회전)."""
        w = self.world(n)
        head = w.translation
        cur = (w.to_3x3() @ Vector((0, 1, 0))).normalized()
        want = (Vector(target) - head)
        if want.length < 1e-6: return
        rd = cur.rotation_difference(want.normalized())
        want_w = Matrix.Translation(head) @ rd.to_matrix().to_4x4() @ Matrix.Translation(-head) @ w
        p = self.parent[n]
        parent_w = self.world(p) @ self.rel[n]
        basis = parent_w.inverted() @ want_w
        self.q[n] = basis.to_quaternion()
        self.dirty(n)

    def girdle_delta(self, g):
        return self.world(g) @ self.M0[g].inverted()

    def leg(self, key, target, foot_deg=0.0, toe_deg=0.0, space='world', splay=0.0):
        g, b1, b2, b3, b4, pole_dir = LEGS[key]
        G = self.girdle_delta(g)
        Gr = G.to_quaternion()
        ball0 = self.tail0[b3]
        tgt = (G @ (ball0 + Vector(target))) if space == 'body' else (ball0 + Vector(target))
        side = Gr @ Vector((1, 0, 0))
        frame_q = Gr if space == 'body' else Quaternion()
        fdir0 = (self.tail0[b3] - self.head0[b3]).normalized()
        fdir = Quaternion(side, math.radians(foot_deg)) @ (frame_q @ fdir0)
        hock = tgt - fdir * self.len[b3]
        H = self.world(b1).translation
        a, b = self.len[b1], self.len[b2]
        D = hock - H
        d = D.length
        dn = D.normalized()
        d = min(max(d, abs(a - b) + 1e-3), a + b - 1e-3)
        pole = Gr @ pole_dir
        if splay:
            pole = Quaternion(dn, math.radians(splay)) @ pole
        perp = pole - dn * pole.dot(dn)
        if perp.length < 1e-6: perp = Gr @ Vector((0, 0, 1))
        perp.normalize()
        cosA = max(-1, min(1, (a * a + d * d - b * b) / (2 * a * d)))
        knee = H + a * (cosA * dn + math.sqrt(1 - cosA * cosA) * perp)
        self.aim(b1, knee)
        self.aim(b2, H + dn * d)
        self.aim(b3, tgt)
        tdir0 = (self.tail0[b4] - self.head0[b4]).normalized()
        tdir = Quaternion(side, math.radians(foot_deg * 0.0 + toe_deg)) @ (frame_q @ tdir0)
        self.aim(b4, self.world(b4).translation + tdir)
        self.fix_twist(b1, side); self.fix_twist(b2, side); self.fix_twist(b3, side); self.fix_twist(b4, side)
        return (hock - H).length - (a + b)  # >0 이면 닿지 않음

    def fix_twist(self, n, side):
        """다리 뼈의 X축이 거들의 옆 방향과 맞도록 비틀림 정리"""
        w = self.world(n)
        y = (w.to_3x3() @ Vector((0, 1, 0))).normalized()
        x = (w.to_3x3() @ Vector((1, 0, 0))).normalized()
        s = side - y * side.dot(y)
        if s.length < 1e-4: return
        s.normalize()
        ang = math.atan2(x.cross(s).dot(y), x.dot(s))
        self.q[n] = self.q[n] @ Quaternion((0, 1, 0), ang)
        self.dirty(n)


# --- 채널 보간 ---
def _cr(p0, p1, p2, p3, t):
    t2, t3 = t * t, t * t * t
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)


def _ease(t):
    return t * t * (3 - 2 * t)


def sample(keys, f, n, loop, interp):
    """keys: [(frame, value(float|tuple))]. 반환 tuple"""
    keys = sorted(keys, key=lambda k: k[0])
    vals = [tuple(v) if isinstance(v, (tuple, list)) else (v,) for _, v in keys]
    fr = [k[0] for k in keys]
    if len(keys) == 1: return vals[0]
    if loop:
        f = f % n
        fr2 = [fr[-1] - n] + fr + [fr[0] + n, fr[1] + n if len(fr) > 1 else fr[0] + 2 * n]
        vals2 = [vals[-1]] + vals + [vals[0], vals[1] if len(vals) > 1 else vals[0]]
        fr, vals = fr2, vals2
        i = max(i for i in range(len(fr) - 1) if fr[i] <= f)
    else:
        if f <= fr[0]: return vals[0]
        if f >= fr[-1]: return vals[-1]
        i = max(i for i in range(len(fr) - 1) if fr[i] <= f)
    t = (f - fr[i]) / max(1e-6, fr[i + 1] - fr[i])
    a, b = vals[i], vals[i + 1]
    if interp == 'ease' or a == b:
        e = _ease(t)
        return tuple(x + (y - x) * e for x, y in zip(a, b))
    p0 = vals[i - 1] if i > 0 else a
    p3 = vals[i + 2] if i + 2 < len(vals) else b
    return tuple(_cr(p0[k], a[k], b[k], p3[k], t) for k in range(len(a)))


def channels_at(clip, f):
    out = {}
    chans = {}
    dims = {}
    for fr, pose in clip['keys']:
        for k, v in pose.items():
            dims[k] = len(v) if isinstance(v, (tuple, list)) else 1
    for fr, pose in clip['keys']:  # 어떤 열쇠에 없는 채널은 0(=쉼 자세)으로
        for k, n in dims.items():
            chans.setdefault(k, []).append((fr, pose.get(k, (0.0,) * n)))
    for k, ks in chans.items():
        out[k] = sample(ks, f, clip['frames'], clip.get('loop', False), clip.get('interp', 'cr'))
    if clip.get('fn'):
        clip['fn'](f, out)
    return out


def get(c, k, d=(0.0, 0.0, 0.0)):
    v = c.get(k)
    if v is None: return d
    return v + (0.0,) * (len(d) - len(v)) if len(v) < len(d) else v


def pose_frame(rig, clip, f):
    c = channels_at(clip, f)
    rig.reset()
    hl = get(c, 'hips_loc')
    k = getattr(_RD, 'HIPS_DROP', 1.0)  # 왕냥: 배가 두꺼워 덜 내려앉음
    if hl is not None and k != 1.0 and hl[2] < 0:
        hl = (hl[0], hl[1], hl[2] * k)
    rig.set_hips(hl, get(c, 'hips'), clip.get('pivot'))
    fks = getattr(_RD, 'FK_SCALE', {}).get(clip['name'], {})  # 모델별 동작 세기(왕냥: 통통해서 덜 굽힘)
    for n in FK:
        if n in c:
            v = get(c, n); m = fks.get(n, 1.0)
            rig.set_fk(n, *(x * m for x in v))
    # 꼬리 뒤따름: tailN += tail1 의 지연값 (고리 동작에선 물결)
    lag = clip.get('tail_lag')
    if lag:
        d, g = lag
        for i in range(2, 6):
            v = channels_at(clip, f - d * (i - 1)).get('tail1', (0, 0, 0))
            base = get(c, f'tail{i}')
            k = g ** (i - 1)
            rig.set_fk(f'tail{i}', base[0] + v[0] * k, base[1] + v[1] * k, base[2] + v[2] * k)
    ha = clip.get('head_aim')  # (코끝 목표점, 귀 기울기) — 머리를 세계 점으로 겨눔(왕냥 자기)
    if ha:
        head_aim(rig, Vector(ha[0]), ha[1] if len(ha) > 1 else 0.0)
    miss = {}
    sp = clip.get('space', {})
    for key in ('HL', 'HR', 'FL', 'FR'):
        tgt = get(c, key)
        foot = get(c, key + '_foot', (0.0,))[0]
        toe = get(c, key + '_toe', (0.0,))[0]
        spl = get(c, key + '_splay', (0.0,))[0]
        miss[key] = rig.leg(key, tgt, foot, toe, sp.get(key, 'world'), spl)
    w = get(c, 'tailwrap', (0.0,))[0] * fks.get('tailwrap', 1.0)
    if w > 1e-3:
        tail_wrap(rig, w, clip.get('wrap', {}))
    for half, full in HALF.items():
        if half in rig.q:
            rig.q[half] = Quaternion().slerp(rig.q[full], 0.5)
    return miss


def bake(rig, clip):
    arm = rig.arm
    n = clip['frames']
    last = n if clip.get('loop') else n - 1
    act = bpy.data.actions.new(clip['name'])
    act.use_fake_user = True
    arm.animation_data_create()
    arm.animation_data.action = act
    data = {b: [] for b in rig.bones}
    hl = []
    worst = 0.0
    for f in range(0, last + 1):
        miss = pose_frame(rig, clip, f)
        worst = max(worst, max(miss.values()))
        for b in rig.bones:
            data[b].append(rig.q[b].copy())
        hl.append(rig.loc['hips'].copy())
    for b in rig.bones:
        if b in ('root', 'head_end'): continue
        qs = data[b]
        for i in range(1, len(qs)):  # 부호 뒤집힘 방지
            if qs[i].dot(qs[i - 1]) < 0: qs[i] = -qs[i]
        for k in range(4):
            fc = act.fcurve_ensure_for_datablock(arm, f'pose.bones["{b}"].rotation_quaternion', index=k, group_name=b)
            fc.keyframe_points.add(len(qs))
            co = []
            for i, q in enumerate(qs):
                co += [i + 1, q[k]]
            fc.keyframe_points.foreach_set('co', co)
            for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
    for k in range(3):
        fc = act.fcurve_ensure_for_datablock(arm, 'pose.bones["hips"].location', index=k, group_name='hips')
        fc.keyframe_points.add(len(hl))
        co = []
        for i, v in enumerate(hl):
            co += [i + 1, v[k]]
        fc.keyframe_points.foreach_set('co', co)
        for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
    act.frame_range = (1, len(hl))
    return act, worst


def tail_wrap(rig, w, spec):
    """꼬리를 바닥 위 원호를 따라 몸 둘레로 감음(앉기·식빵·잠). w=0~1 은 FK 꼬리와 섞는 비율.
    spec: dir(+1=뒤→오른쪽→앞), z(바닥 위 높이), shrink(반지름 배율), lift(끝을 살짝 들기)"""
    import math
    paws = [rig.world(b).translation + rig.world(b).to_3x3() @ Vector((0, rig.len[b], 0))
            for b in ('foot_L', 'foot_R', 'paw_L', 'paw_R')]
    cen = sum(paws, Vector()) / 4
    cen.z = 0
    root = rig.world('tail1').translation
    d = Vector((root.x - cen.x, root.y - cen.y))
    rad = max(0.2, d.length * spec.get('shrink', 1.0) * getattr(_RD, 'TAILWRAP_R', 1.0))  # 왕냥: 굵은 꼬리라 몸에서 더 멀리
    th = math.atan2(d.y, d.x)
    dr = spec.get('dir', 1)
    z0 = spec.get('z', 0.05) + getattr(_RD, 'TAILWRAP_Z', 0.0)
    for i in range(1, 6):
        b = f'tail{i}'
        fk = rig.q[b].copy()
        head = rig.world(b).translation
        L = rig.len[b]
        tgt = None
        for _ in range(400):
            th += dr * 0.01
            zz = z0 + spec.get('lift', 0.0) * max(0, i - 3)
            p = Vector((cen.x + rad * math.cos(th), cen.y + rad * math.sin(th), zz))
            if (p - head).length >= L:
                tgt = p; break
        if tgt is None: break
        rig.aim(b, tgt)
        rig.q[b] = fk.slerp(rig.q[b], w)
        rig.dirty(b)


def head_aim(rig, tgt, roll=0.0):
    """머리 끝을 tgt 로 겨누고, 귀가 위로 오게 비틀림을 맞춤(roll 도 만큼 더 기울임)"""
    import math
    rig.aim('head', tgt)
    w = rig.world('head')
    d = (w.to_3x3() @ Vector((0, 1, 0))).normalized()
    left = Vector((0, 0, 1)).cross(d)
    if left.length < 1e-4: return
    left = Quaternion(d, math.radians(roll)) @ left.normalized()
    rig.fix_twist('head', left)

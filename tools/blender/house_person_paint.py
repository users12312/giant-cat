# 집사 옷 색 칠하기(house_person.py 가 부름): 옷 경계를 평면으로 잘라(소매 끝·니트 단·바지 끝, 목은 터틀넥이라 머리 경계 그대로) 깨끗한 선을 만든 뒤
# 면마다 꼭짓점 색. 단 바로 옆 3 cm 는 조금 어둡게(고무단 느낌). 면 다수결로 칠하면 경계가 톱니가 되어서 이렇게 함.
import bmesh
from mathutils import Vector

COL = {'skin': '#e0bc9c', 'top': '#6c7d8f', 'pants': '#3b3e45', 'socks': '#e8e2d8'}  # 피부 · 맨투맨(먼지 낀 파랑 회색) · 트레이닝 바지(짙은 회색) · 양말
RIB = 0.035   # 단 폭(m)
RIB_DARK = 0.93


def _srgb(h, k=1.0):
    return Vector([int(h[i:i + 2], 16) / 255.0 * k for i in (1, 3, 5)] + [1.0])


def paint(body, arm, vg):
    me = body.data
    mw = arm.matrix_world
    bw = lambda n: mw @ arm.data.bones[n].head_local
    bm = bmesh.new(); bm.from_mesh(me)
    dl = bm.verts.layers.deform.active

    def fbone(f):
        """면에서 가장 무거운 뼈(세 점 무게 합)"""
        acc = {}
        for v in f.verts:
            for i, w in v[dl].items():
                acc[i] = acc.get(i, 0) + w
        return vg[max(acc, key=acc.get)].lower() if acc else 'spine_02'

    def region(f):
        b = fbone(f)
        for s in ('l', 'r'):
            if b.endswith('_' + s) and b.startswith(('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb')):
                return 'arm_' + s
            if b.endswith('_' + s) and b.startswith(('thigh', 'calf', 'foot', 'ball')):
                return 'leg_' + s
        return 'body'

    # 평면들: (이름, 점, 법선(피부·양말 쪽), 자를 면 고르기)
    hem_z = bw('pelvis').z + 0.02
    neck_z = bw('neck_01').z + 0.01  # 맨투맨 목둘레 높이
    planes = []
    for s in ('l', 'r'):
        hand, lo = bw('hand_' + s), bw('lowerarm_' + s)
        d = (hand - lo).normalized()
        planes.append(('cuff_' + s, hand - d * 0.012, d, 'arm_' + s))
        foot = bw('foot_' + s)
        planes.append(('ankle_' + s, Vector((foot.x, foot.y, foot.z + 0.045)), Vector((0, 0, -1)), 'leg_' + s))
    planes.append(('hem', Vector((0, 0, hem_z)), Vector((0, 0, -1)), 'mid'))

    def pick(kind, plane_p):
        out = []
        for f in bm.faces:
            c = f.calc_center_median()
            r = region(f)
            if kind == 'mid':
                ok = not r.startswith('arm') and abs(c.z - hem_z) < 0.12
            else:
                ok = r == kind and (c - plane_p).length < 0.2
            if ok:
                out.append(f)
        return out

    # 경계 + 단 안쪽 선(RIB 만큼 옷 쪽) 둘 다 자름
    for name, p, n, kind in planes:
        for off in (0.0, RIB):
            q = p - n * off
            fs = pick(kind, q)
            geom = list({e for f in fs for e in f.edges}) + fs + list({v for f in fs for v in f.verts})
            bmesh.ops.bisect_plane(bm, geom=geom, plane_co=q, plane_no=n, dist=1e-5)
    bm.faces.ensure_lookup_table()

    col = bm.loops.layers.color.new('Col')
    pl = {nm: (p, n) for nm, p, n, _ in planes}
    side = lambda nm, c: (c - pl[nm][0]).dot(pl[nm][1])   # >0 = 피부/양말 쪽
    for f in bm.faces:
        c = f.calc_center_median()
        r = region(f)
        dark = 1.0
        if r.startswith('arm'):
            s = side('cuff_' + r[-1], c)
            k = 'skin' if s > 0 else 'top'
            if -RIB < s <= 0:
                dark = RIB_DARK
        elif r.startswith('leg'):
            s = side('ankle_' + r[-1], c)
            if c.z > hem_z:
                k = 'top'
                if c.z - hem_z < RIB:
                    dark = RIB_DARK
            else:
                k = 'socks' if s > 0 else 'pants'
                if -RIB < s <= 0:
                    dark = 0.9
        else:
            b = fbone(f)
            if b == 'head' or (b == 'neck_01' and c.z > neck_z - 0.005):
                k = 'skin'  # 맨투맨 둥근 목: 목 아래쪽(목 뼈 시작점 근처)까지 덮음
                if b == 'neck_01' and c.z < neck_z + 0.015:
                    k, dark = 'top', RIB_DARK
            elif c.z > hem_z:
                k = 'top'
                if c.z - hem_z < RIB:
                    dark = RIB_DARK
            else:
                k = 'pants'
        cc = _srgb(COL[k], dark)
        for lp in f.loops:
            lp[col] = cc
    bm.to_mesh(me); bm.free()
    me.color_attributes.active_color = me.color_attributes['Col']

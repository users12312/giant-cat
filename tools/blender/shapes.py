# 모양 키: breath(숨), chubby(배·뺨 통통), fluffy(전체 부풂), thin(마름), blink 는 blink.py
from mathutils import Vector
import rig_def as R


def ell(p, c, r):
    d = sum(((p[i] - c[i]) / r[i]) ** 2 for i in range(3))
    return max(0.0, 1.0 - d) ** 2


def build(mesh, normals, off, main=None):
    me = mesh.data
    if not me.shape_keys:
        mesh.shape_key_add(name='Basis', from_mix=False)
    P = [v.co.copy() for v in me.vertices]

    def key(name, fn):
        k = mesh.shape_key_add(name=name, from_mix=False)
        for i, p in enumerate(P):
            q = p - off  # 이동 전 좌표로 생각
            d = fn(q, normals[i], i)
            if d is not None:
                k.data[i].co = p + d
        k.slider_min, k.slider_max = -1.0, 1.0
        k.value = 0.0
        return k

    def mid(q):
        return R.mid_x(q.y)

    def breath(q, n, i):
        c = (mid(q),) + R.BREATH[0]
        f = ell(q, c, R.BREATH[1])
        up = max(0.0, n.z)
        return n * (0.020 * f * (1 - 0.7 * up))

    def chubby(q, n, i):
        m = mid(q)
        belly = ell(q, (m, -0.02, 0.55), (0.42, 0.50, 0.30))
        flank = ell(q, (m, 0.05, 0.72), (0.45, 0.55, 0.30)) * 0.5
        cheek = ell(q, (m + 0.17, -0.82, 0.92), (0.13, 0.13, 0.12)) + ell(q, (m - 0.17, -0.82, 0.92), (0.13, 0.13, 0.12))
        neck = ell(q, (m, -0.55, 0.80), (0.30, 0.18, 0.25)) * 0.6
        down = max(0.0, -n.z)
        amt = 0.075 * belly * (0.5 + 0.8 * down) + 0.03 * flank + 0.035 * min(1.0, cheek) + 0.03 * neck
        if q.z < 0.30:
            amt *= max(0.0, (q.z - 0.15) / 0.15)
        return n * amt

    def fluffy(q, n, i):
        if main is not None and not main[i]:
            return None
        g = min(1.0, max(0.0, (q.z - 0.06) / 0.10))  # 발바닥은 바닥에 붙게
        return n * (0.022 * g)

    def thin(q, n, i):
        m = mid(q)
        f = ell(q, (m, -0.02, 0.66), (0.40, 0.55, 0.32))
        return n * (-0.035 * f)

    for nm in R.SHAPES:
        key(nm, {'breath': breath, 'chubby': chubby, 'fluffy': fluffy, 'thin': thin}[nm])

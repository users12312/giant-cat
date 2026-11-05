# 부위별 가중치 손보기 (자동 가중치가 틀리기 쉬운 곳)
from mathutils import Vector
import rig_def as R


def _fade(x, a, b):
    """x<=a → 1, x>=b → 0, 사이 부드럽게"""
    if x <= a: return 1.0
    if x >= b: return 0.0
    t = (x - a) / (b - a)
    return 1 - t * t * (3 - 2 * t)


def _move(d, src, dst, amount):
    if amount <= 0: return
    d[src] = d.get(src, 0) - amount
    d[dst] = d.get(dst, 0) + amount
    if d[src] <= 1e-5: d.pop(src)


LEG = {s: [f'thigh_{s}', f'shin_{s}', f'foot_{s}', f'toe_{s}'] for s in 'LR'}
BODY = ('hips', 'spine1', 'spine2', 'tail1')


def apply(W, verts, off):
    """엉덩관절을 공 관절처럼: 관절에서 본 각도로 다리/몸 비율을 정함 → 허벅지가 앞으로 갈 때 접힘이 넓고 매끈하게"""
    for i, d in enumerate(W):
        q = verts[i] - off
        m = R.mid_x(q.y)
        for s in 'LR':
            sg = 1 if s == 'L' else -1
            if (q.x - m) * sg < -0.02:
                continue
            H = Vector(R.HIND[s][0]); K = Vector(R.HIND[s][1])
            D = (K - H).normalized()
            v = q - H
            dist = v.length
            if dist > 0.42 or q.y < H.y - 0.40:
                continue
            c = v.dot(D) / max(dist, 1e-6)
            w_ang = _ss2(c, -0.40, 0.70)
            near = 1 - _ss2(dist, 0.30, 0.42)  # 멀리선 원래(열 확산) 값
            chain = LEG[s]
            L = sum(d.get(n, 0) for n in chain)
            Lp = L * (1 - near) + w_ang * near
            if L > 1e-4:
                k = Lp / L
                for n in chain:
                    if n in d: d[n] *= k
            elif Lp > 0:
                d[chain[0]] = Lp
            others = [n for n in d if n not in chain]
            O = sum(d[n] for n in others)
            if O > 1e-4:
                k = (1 - Lp) / O
                for n in others: d[n] *= k
            elif Lp < 1:
                d['hips'] = 1 - Lp
        for s in 'LR':
            a = f'upperarm_{s}'
            sh = R.FRONT[s][1]
            if a in d:
                keep = _fade(q.z, sh[2] + 0.04, sh[2] + 0.18)
                _move(d, a, f'scap_{s}', d[a] * (1 - keep))


def _ss2(x, a, b):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def halves(W):
    """허벅지·윗팔과 '몸' 사이 섞이는 점의 일부를 '반쪽 뼈'로 옮김 (무릎·팔꿈치 쪽 섞임은 건드리지 않음)"""
    for d in W:
        for half, full in R.HALF.items():
            s = full[-1]
            chain = ([f'thigh_{s}', f'shin_{s}', f'foot_{s}', f'toe_{s}'] if full.startswith('thigh')
                     else [f'upperarm_{s}', f'forearm_{s}', f'paw_{s}', f'ftoe_{s}'])
            w = d.get(full, 0)
            body = sum(v for n, v in d.items() if n not in chain and n not in R.HALF)
            h = min(w, body)
            if h < 0.02:
                continue
            d[full] = w - h / 2
            k = (body - h / 2) / body
            for n in list(d):
                if n not in chain and n not in R.HALF:
                    d[n] *= k
            d[half] = d.get(half, 0) + h


def _ss(x, a, b):
    """a→0, b→1 부드러운 계단 (a>b 이면 반대 방향)"""
    t = (x - a) / (b - a)
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def _set(d, name, w, exclude=()):
    """name 의 가중치를 w 로. 줄어든 몫은 head 로, 늘어난 몫은 나머지에서 비율대로 뺌"""
    old = d.get(name, 0.0)
    for e in exclude:
        if e in d:
            d['head'] = d.get('head', 0) + d.pop(e)
    if w <= old:
        if w > 1e-4: d[name] = w
        else: d.pop(name, None)
        d['head'] = d.get('head', 0) + (old - w)
        return
    d.pop(name, None)
    rest = sum(d.values())
    if rest < 1e-6:
        d.clear(); d['head'] = 1 - w
    else:
        k = (1 - w) / rest
        for n in d: d[n] *= k
    if w > 1e-4: d[name] = w


def head_fix(W, verts, off):
    """귀는 귀 자체만, 턱은 아래턱만 (자동 가중치가 얼굴 절반을 귀에 붙였던 것 수정)"""
    B = {b[0]: b for b in R.BONES}
    ears = {}
    for e in ('ear_L', 'ear_R'):
        _, _, h, t, _ = B[e]
        h = Vector(h); t = Vector(t)
        ears[e] = (h, (t - h).normalized(), (t - h).length)
    for i, d in enumerate(W):
        q = verts[i] - off
        if q.z < R.HEAD_ZMIN or q.y > R.HEAD_YMAX:
            for e in ('ear_L', 'ear_R', 'jaw'):
                if e in d: _set(d, e, 0.0)
            continue
        for e, (h, ax, L) in ears.items():
            v = q - h
            t = v.dot(ax) / L
            r = (v - ax * v.dot(ax)).length
            w = _ss(t, -0.02, 0.22) * (1 - _ss(r, 0.10 + 0.05 * max(0, 1 - t), 0.16 + 0.05 * max(0, 1 - t)))
            other = 'ear_R' if e == 'ear_L' else 'ear_L'
            if w > 0 or e in d:
                _set(d, e, w, exclude=(other,) if w > 0.5 else ())
        m = R.mid_x(q.y)
        jw = (1 - _ss(q.z, *R.JAW_Z)) * _ss(-q.y, *R.JAW_Y) * (1 - _ss(abs(q.x - m), 0.09, 0.14)) * (1 - _ss(q.z, 0.0, 0.0) if False else 1)
        if q.z < R.JAW_ZMIN[1]: jw *= _ss(q.z, *R.JAW_ZMIN)  # 목·가슴 쪽으로 번지지 않게
        if jw > 0 or 'jaw' in d:
            _set(d, 'jaw', jw)


def hip_mask(verts, off):
    out = []
    for p in verts:
        q = p - off
        ok = False
        for s in 'LR':
            H = Vector(R.HIND[s][0])
            if (q - H).length < 0.40 and q.z > getattr(R, 'HIP_ZMIN', 0.40): ok = True
        out.append(ok)
    return out

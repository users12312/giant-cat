# 눈 감기 모양 키 'eyes_closed': 눈 위·아래 털(눈꺼풀)을 눈알 구 표면을 따라 미끄러뜨려 덮고, 눈알 점은 뒤로 숨김
# 눈은 텍스처에 그려져 있으므로 '눈알 점'이 아니라 '주변 털 점'이 덮어야 감은 눈처럼 보임
import math
from mathutils import Vector

EYES = {'L': (0.098, 1.014), 'R': (-0.106, 1.020)}  # 이동 전 좌표 (x, z), 앞 렌더에서 잰 값
R_OPEN = 0.046   # 눈 구멍 세로 반지름(테두리 포함)
R_OPEN_X = 0.058 # 가로 반지름(아몬드 모양)
R_LID = 1.7     # 눈꺼풀로 쓰는 범위(구멍 반지름 배수)
CLOSE_AT = -0.05 # 감은 선 높이(구멍 반지름 배수, 아래쪽)


def fit_sphere(P):
    """최소제곱 구 맞추기 (간단한 4x4 정규방정식)"""
    import numpy as np
    A = np.array([[2 * p.x, 2 * p.y, 2 * p.z, 1.0] for p in P])
    b = np.array([p.x * p.x + p.y * p.y + p.z * p.z for p in P])
    x, *_ = np.linalg.lstsq(A, b, rcond=None)
    c = Vector(x[:3])
    return c, math.sqrt(max(1e-8, x[3] + c.length_squared))


def build(mesh, normals, off, adj=None, mapping=None, smooth_iters=12):
    me = mesh.data
    P = [v.co - off for v in me.vertices]  # 이동 전 좌표
    k = mesh.shape_key_add(name='eyes_closed', from_mix=False)
    k.slider_min, k.slider_max = 0.0, 1.0
    k.value = 0.0
    info = {}
    for side, (ex, ez) in EYES.items():
        near = [i for i, p in enumerate(P) if (p.x - ex) ** 2 + (p.z - ez) ** 2 < (R_OPEN * 0.8) ** 2
                and p.y < -0.80 and normals[i].y < -0.3]
        if len(near) < 10:
            print('BLINK: eye not found', side); continue
        front = min(P[i].y for i in near)
        near = [i for i in near if P[i].y < front + 0.03]
        C, Rb = fit_sphere([P[i] for i in near])
        F = sum((normals[i] for i in near), Vector()).normalized()
        U = (Vector((0, 0, 1)) - F * F.z).normalized()
        Rt = F.cross(U).normalized()
        surf = C + F * Rb  # 눈알 앞 꼭짓점
        info[side] = (round(Rb, 3), tuple(round(x, 3) for x in C), len(near))
        moved = 0
        for i, p in enumerate(P):
            d = p - surf
            a, bv, dep = d.dot(Rt) / R_OPEN_X, d.dot(U) / R_OPEN, d.dot(F)
            if a * a + bv * bv > R_LID ** 2 or dep < -0.09:
                continue
            edge = math.sqrt(max(0.0, 1 - a * a))
            if edge <= 0: continue
            top = math.sqrt(max(1e-6, R_LID ** 2 - a * a))
            bc = CLOSE_AT * edge
            eye_pt = abs(bv) < edge
            if bv >= edge:      # 윗눈꺼풀 털: [edge, top] → [bc, top]
                nb = bc + (bv - edge) / max(1e-6, top - edge) * (top - bc)
            elif bv <= -edge:   # 아랫눈꺼풀 털: [-top, -edge] → [-top, bc]
                nb = -top + (bv + top) / max(1e-6, top - edge) * (bc + top)
            else:               # 눈알: 감은 선으로 모으고 안으로
                nb = bc
            # 새 깊이: 눈알 구 표면보다 조금 앞(덮개) / 눈알 점은 뒤로
            x, y = a * R_OPEN_X, nb * R_OPEN
            on_ball = math.sqrt(max(0.0, Rb * Rb - x * x - y * y)) - Rb  # surf 기준 깊이
            if eye_pt:
                ndep = on_ball - 0.012
            else:
                ndep = max(dep, on_ball + 0.003) if abs(nb) < edge else dep
            # 가장자리로 갈수록 원래 자리 (부드럽게)
            r = math.sqrt(a * a + bv * bv)
            wgt = 1.0 if r < R_LID - 0.35 else max(0.0, (R_LID - r) / 0.35)
            newp = surf + Rt * (a * R_OPEN_X) + U * (nb * R_OPEN) + F * ndep
            q = p + (newp - p) * wgt
            k.data[i].co = q + off
            moved += 1
        info[side] += (moved,)
    if adj is not None and mapping is not None:  # 솔기 붙인 메쉬 위에서 이동량을 부드럽게 → 뾰족한 털 없앰
        nW = len(adj)
        D = [Vector() for _ in range(nW)]
        for i, j in enumerate(mapping):
            D[j] = k.data[i].co - me.vertices[i].co
        active = [D[j].length > 1e-7 for j in range(nW)]
        for j in range(nW):
            if active[j]:
                for n in adj[j]: active[n] = True
        for _ in range(smooth_iters):
            ND = list(D)
            for j in range(nW):
                if not active[j] or not adj[j]: continue
                avg = sum((D[n] for n in adj[j]), Vector()) / len(adj[j])
                ND[j] = D[j] * 0.5 + avg * 0.5
            D = ND
        for i, j in enumerate(mapping):
            k.data[i].co = me.vertices[i].co + D[j]
    print('BLINK', info)
    return k

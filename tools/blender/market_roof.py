# 시장 지붕(market_build.py 가 씀): 큰길·옆길 위 박공 채광 지붕(철골 트러스 + 골 · 반투명 판) · 평지붕(골 철판 데크 + 빛 띠) · 광장 높은 천창 상자.
# 반투명 판(폴리카보네이트)은 굽지 않는 따로 덩어리 panels: Cycles 에서는 빛 내는 면(하늘빛이 판을 지나 퍼진 것), three 에서는 빛 안 받는 밝은 면.
# 천창 유리는 굽기 때 없음(해가 곧게 들어옴), three 에서만 옅은 유리(glass). 철골 보 윗면 4.0 = 높이 길.
import bpy, math
import house_lib as H
from house_lib import rbox, quad, box_uv
from market_parts import B, EAVE

TIE = (3.7, 4.0)     # 철골 보(아래·윗면)
STEEL = 0.2          # 보 폭


def flat(m, out, panels, x0, x1, y0, y1, z=EAVE, strip=None):
    """평지붕 밑면(아래를 봄, 골 철판) + strip = ('x'|'y', 폭) 이면 가운데 빛 띠(판)"""
    q = quad('deck', [(x0, y0, z), (x0, y1, z), (x1, y1, z), (x1, y0, z)], m['deck'])
    box_uv(q, 2.0)
    out.append(q)
    if strip:
        ax, w = strip
        if ax == 'y':  # y 방향 띠(x 가운데)
            xc = (x0 + x1) / 2
            p = quad('panel', [(xc - w / 2, y0 + 0.3, z - 0.02), (xc - w / 2, y1 - 0.3, z - 0.02), (xc + w / 2, y1 - 0.3, z - 0.02), (xc + w / 2, y0 + 0.3, z - 0.02)], m['deck'])
        else:
            yc = (y0 + y1) / 2
            p = quad('panel', [(x0 + 0.3, yc - w / 2, z - 0.02), (x0 + 0.3, yc + w / 2, z - 0.02), (x1 - 0.3, yc + w / 2, z - 0.02), (x1 - 0.3, yc - w / 2, z - 0.02)], m['deck'])
        box_uv(p, 1.0, rot90=(ax == 'x'))   # 골이 띠를 가로지르게(three 의 골 무늬 그림)
        panels.append(p)


def lantern(m, out, panels, glass, xa, xb, ya, yb, zr, gable_s=False, gable_n=False, bays=3.2):
    """박공 채광 지붕: 처마(EAVE, xa·xb) → 용마루(zr, 가운데). 트러스 = 철골 보(4.0) + 서까래 둘 + 왕대공 + 빗대 둘.
    반투명 판은 경사면마다 한 장, 밑에 골(가는 철) 줄. gable_s/n = 그 끝을 박공벽으로 막음"""
    xc = (xa + xb) / 2
    sp = xb - xa
    n = max(1, round((yb - ya) / bays))
    ys = [ya + (yb - ya) * k / n for k in range(n + 1)]
    ys[0] += 0.12; ys[-1] -= 0.12
    slope = math.atan2(zr - EAVE, sp / 2)
    raf = math.hypot(sp / 2, zr - EAVE)
    for y in ys:
        B(out, 'tie', (sp, STEEL, TIE[1] - TIE[0]), (xc, y, sum(TIE) / 2), m['steel'])
        for s in (-1, 1):
            B(out, 'rafter', (raf - 0.1, 0.12, 0.16), (xc + s * sp / 4, y, (EAVE + zr) / 2 - 0.12), m['steel'], rot=(0, s * slope, 0))
            # 빗대: 보 가운데 1/4 → 서까래 가운데
            a = (xc + s * sp / 4, TIE[1]); b = (xc + s * sp / 8, (EAVE + zr) / 2 + (zr - EAVE) / 4 - 0.1)
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            B(out, 'diag', (L, 0.06, 0.06), (((a[0] + b[0]) / 2), y, (a[1] + b[1]) / 2), m['steel'], rot=(0, -math.atan2(b[1] - a[1], b[0] - a[0]), 0))
        B(out, 'king', (0.1, 0.1, zr - TIE[1] - 0.12), (xc, y, (zr - 0.12 + TIE[1]) / 2), m['steel'])
    B(out, 'ridge', (0.16, yb - ya - 0.1, 0.14), (xc, (ya + yb) / 2, zr - 0.16), m['steel_dk'])
    for s in (-1, 1):
        B(out, 'eave', (0.22, yb - ya - 0.1, 0.2), (xc + s * (sp / 2 - 0.11), (ya + yb) / 2, EAVE - 0.1), m['steel_dk'])
        for k in range(1, 4):  # 골(도리): 경사면에 3줄
            t = k / 4
            B(out, 'purlin', (0.06, yb - ya - 0.1, 0.08), (xc + s * sp / 2 * (1 - t), (ya + yb) / 2, EAVE + (zr - EAVE) * t - 0.09), m['steel'])
        # 반투명 판(아래를 봄): (v2) 칸(bay)마다 가운데 한 장은 맑은 판 → 해가 곧게 들어 바닥·천막에 또렷한 햇빛 자리(굽기 땐 없음, three 에선 유리)
        e, r = (xc + s * sp / 2, EAVE), (xc, zr)
        edges = []
        for a_, b_ in zip(ys, ys[1:]):
            L_ = b_ - a_
            edges += [(a_, a_ + L_ * 0.38, False), (a_ + L_ * 0.38, a_ + L_ * 0.62, True), (a_ + L_ * 0.62, b_, False)]
        edges[0] = (ya, edges[0][1], False); edges[-1] = (edges[-1][0], yb, False)
        for (q0, q1, clear) in edges:
            pts = [(e[0], q0, e[1]), (e[0], q1, e[1]), (r[0], q1, r[1]), (r[0], q0, r[1])]
            p = quad('glass_roof' if clear else 'panel', [pts[1], pts[0], pts[3], pts[2]] if s > 0 else pts, m['deck'])  # 아래·안쪽을 봄
            if clear:
                glass.append(p)
            else:
                box_uv(p, 1.0, rot90=True)   # 골(물결)이 처마 → 용마루 방향
                panels.append(p)
    for (yy, on, sgn) in ((ya, gable_s, 1), (yb, gable_n, -1)):
        if not on:
            continue
        pts = [(xa, yy, EAVE), (xb, yy, EAVE), (xc, yy, zr)]
        import bmesh
        bm = bmesh.new()
        vs = [bm.verts.new(p) for p in (pts if sgn < 0 else list(reversed(pts)))]
        bm.faces.new(vs)
        g = H.mesh_from_bm('gable', bm); H.setmat(g, m['block']); box_uv(g, 2.0)
        out.append(g)
        bm = bmesh.new()  # 바깥 면(벽 두께 0.3 바깥, 미장): 밖에서 보일 때
        vs = [bm.verts.new((p[0], p[1] - sgn * 0.3, p[2])) for p in (pts if sgn > 0 else list(reversed(pts)))]
        bm.faces.new(vs)
        g2 = H.mesh_from_bm('gable_out', bm); H.setmat(g2, m['plaster']); box_uv(g2, 2.0)
        out.append(g2)


def plaza_box(m, out, panels, glass, x0, x1, y0, y1, zt, sky, frost):
    """광장 위 높은 천창 상자: 둘레 벽(처마 4.2 → zt) 아래 띠는 막힌 벽, 위 띠는 반투명 판 · 지붕 데크 + 가운데 천창 구멍 sky=(x0,x1,y0,y1) · 유리 6장(3×2) 틀"""
    band = EAVE + 0.5
    sides = (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0)))
    for (a, b) in sides:  # 안쪽을 보는 면(반시계로 돌며 왼쪽 = 안)
        w = quad('pbox', [(b[0], b[1], EAVE), (a[0], a[1], EAVE), (a[0], a[1], band), (b[0], b[1], band)], m['block'])
        box_uv(w, 2.0); out.append(w)
        p = quad('frost', [(b[0], b[1], band), (a[0], a[1], band), (a[0], a[1], zt - 0.25), (b[0], b[1], zt - 0.25)], m['deck'])
        box_uv(p, 1.0, rot90=True)
        frost.append(p)   # (v2) 높은 창 띠 = 젖빛 유리(굽기 땐 없음 → 해가 광장에 비스듬히 듦. three 에선 밖 지붕이 비치지 않게 거의 불투명)
        w2 = quad('pbox', [(b[0], b[1], zt - 0.25), (a[0], a[1], zt - 0.25), (a[0], a[1], zt), (b[0], b[1], zt)], m['steel_dk'])
        out.append(w2)
        L = math.dist(a, b)
        n = max(1, round(L / 1.2))
        nx, ny = (b[1] - a[1]) / L * 0.04, -(b[0] - a[0]) / L * 0.04   # 안쪽으로 4 cm
        for k in range(n + 1):  # 창살(세로 철)
            t = k / n
            px, py = a[0] + (b[0] - a[0]) * t + nx, a[1] + (b[1] - a[1]) * t + ny
            B(out, 'mullion', (0.08, 0.08, zt - 0.25 - band), (px, py, (band + zt - 0.25) / 2), m['steel_dk'])
        B(out, 'transom', (abs(b[0] - a[0]) + 0.08, abs(b[1] - a[1]) + 0.08, 0.08), ((a[0] + b[0]) / 2 + nx, (a[1] + b[1]) / 2 + ny, band + 0.04), m['steel_dk'])
    sx0, sx1, sy0, sy1 = sky
    for (qx0, qx1, qy0, qy1) in ((x0, sx0, y0, y1), (sx1, x1, y0, y1), (sx0, sx1, y0, sy0), (sx0, sx1, sy1, y1)):
        q = quad('pdeck', [(qx0, qy0, zt), (qx0, qy1, zt), (qx1, qy1, zt), (qx1, qy0, zt)], m['deck'])
        box_uv(q, 2.0); out.append(q)
    # 천창 틀(3 × 2 칸) + 둘레 깊이 턱
    for k in range(4):
        x = sx0 + (sx1 - sx0) * k / 3
        B(out, 'sky_bar', (0.12, sy1 - sy0, 0.18), (x, (sy0 + sy1) / 2, zt + 0.05), m['steel_dk'])
    for k in range(3):
        y = sy0 + (sy1 - sy0) * k / 2
        B(out, 'sky_bar', (sx1 - sx0, 0.12, 0.18), ((sx0 + sx1) / 2, y, zt + 0.05), m['steel_dk'])
    for (a, b) in (((sx0, sy0), (sx1, sy0)), ((sx1, sy0), (sx1, sy1)), ((sx1, sy1), (sx0, sy1)), ((sx0, sy1), (sx0, sy0))):
        q = quad('sky_curb', [(b[0], b[1], zt), (a[0], a[1], zt), (a[0], a[1], zt + 0.35), (b[0], b[1], zt + 0.35)], m['block'])  # 구멍 쪽을 봄
        box_uv(q, 2.0); out.append(q)
    for i in range(3):  # 유리 6장(three 에서만, 깨지는 판)
        for j in range(2):
            gx0, gx1 = sx0 + (sx1 - sx0) * i / 3 + 0.06, sx0 + (sx1 - sx0) * (i + 1) / 3 - 0.06
            gy0, gy1 = sy0 + (sy1 - sy0) * j / 2 + 0.06, sy0 + (sy1 - sy0) * (j + 1) / 2 - 0.06
            g = quad('glass_%d%d' % (i, j), [(gx0, gy0, zt + 0.1), (gx0, gy1, zt + 0.1), (gx1, gy1, zt + 0.1), (gx1, gy0, zt + 0.1)], m['deck'])
            glass.append(g)
    # 천창 아래 가로 보 둘(4.0, 광장 위 높이 길 끝: 가운데 길 → 천창 옆)
    for y in (y0 + 0.15, y1 - 0.15):
        B(out, 'tie', (x1 - x0, STEEL, TIE[1] - TIE[0]), ((x0 + x1) / 2, y, sum(TIE) / 2), m['steel'])
    for x in (x0 + 0.15, (x0 + x1) / 2, x1 - 0.15):
        B(out, 'tie', (STEEL, y1 - y0, TIE[1] - TIE[0]), (x, (y0 + y1) / 2, sum(TIE) / 2), m['steel'])
    B(out, 'rest', (1.2, 0.9, 0.04), ((x0 + x1) / 2, y1 - 0.6, TIE[1] + 0.02), m['wood'], 0.01, uv=1.0)  # 보 위 쉼터 판
    for (x, y) in ((x0 + 0.15, y0 + 0.15), (x1 - 0.15, y0 + 0.15), (x0 + 0.15, y1 - 0.15), (x1 - 0.15, y1 - 0.15), ((x0 + x1) / 2, y0 + 0.15), ((x0 + x1) / 2, y1 - 0.15)):
        B(out, 'column', (0.22, 0.22, TIE[0]), (x, y, TIE[0] / 2), m['steel'])

# 시장 끝 장면 세트 1/2: 시장 '바깥'(지붕 위에서 본 모습) — 고양이가 광장 천창을 뚫고 솟은 뒤 보이는 것. market_end_bake.py 가 부름.
# 실제 시장 지붕처럼: 평지붕 = 골함석 판(회색 아연 · 바랜 청색 칠, 2 m 판 이음) · 큰길·옆길 = 박공 채광 지붕 바깥(젖빛 골판 + 맑은 칸 + 이음 덮개 띠 + 용마루 덮개 + 처마 홈통)
# · 광장 높은 천창 상자 바깥(블록 띠 · 젖빛 창 띠 · 창살 · 쇠 띠 · 골함석 지붕 · 천창 둘레 턱) · 바깥벽(아래 벽돌, 위 미장, 난간 턱, 선홈통)
# · 지붕 위 살림(무동력 환풍기 · 스테인리스 물탱크 · 파란 물탱크 · 실외기 줄 · 배기 덕트 · 사다리 · 방수포와 폐타이어). 글자·상표 없음.
# 좌표 = market_build 와 같음(블렌더 x 동 · y 북 · z 위, 시장 남서 바깥 모서리 원점). 동네는 market_end_town.py.
import bpy, bmesh, math, random
from mathutils import Vector
import house_lib as H
from house_lib import rbox, quad, lathe, box_uv, plane_uv, mat
import market_parts as P
import market_build as MB
from market_parts import EAVE

R0 = EAVE + 0.06          # 평지붕 바깥 윗면
PAR = 4.6                 # 바깥벽 난간 높이(남쪽 앞면은 4.7)
ZT = 6.0                  # 광장 천창 상자 지붕(안쪽 판)
ZR = ZT + 0.06            # 그 바깥 윗면
LANTERNS = ((MB.MAIN[0], MB.MAIN[1], MB.S0, MB.PLAZA[2], 5.8), (MB.MAIN[0], MB.MAIN[1], MB.PLAZA[3], MB.N1, 5.8), (MB.SIDE[0], MB.SIDE[1], MB.S0, MB.N1, 5.4))
CAM_C = ((MB.SKY[0] + MB.SKY[1]) / 2, (MB.SKY[2] + MB.SKY[3]) / 2)   # 천창 가운데 = 끝 장면 카메라가 도는 중심


def M():
    m = P.M()
    c = lambda n, col, r=0.6: mat('me_' + n, col, rough=r)
    m.update(
        roof=mat('mk_roof', tex='mk_roof.jpg', rough=0.45), poly=mat('mk_poly', tex='mk_poly.jpg', rough=0.3),
        green=mat('mk_green', tex='mk_green.jpg', rough=0.6), giwa=mat('mk_giwa', tex='mk_giwa.jpg', rough=0.7), win=mat('mk_win', tex='mk_win.jpg', rough=0.1),
        alu=c('alu', '#c9ccce', 0.4), glass=c('glass', '#38424c', 0.15), concrete_c=c('concrete_c', '#bdb8af', 0.9), grill=c('grill', '#6e7276', 0.5),
        ac_ext=c('ac_ext', '#e4e3df', 0.5), ac_dark=c('ac_dark', '#4a4d50'), tank=c('tank', '#c3c7c9', 0.3), tank_b=c('tank_b', '#4f7fa0', 0.5),
        glass_roof=c('glass_roof', '#4d5b64', 0.1), batten=c('batten', '#aeb2b1', 0.4), wire=c('wire', '#1d1e20'), pole=c('pole', '#b4b1aa', 0.85),
        pole_arm=c('pole_arm', '#7c7f83'), trans=c('trans', '#8e959a', 0.5), tire=c('tire', '#262628', 0.9), car_white=c('car_white', '#e8e8e5', 0.3),
        car_silver=c('car_silver', '#aeb3b8', 0.3), car_blue=c('car_blue', '#3f5a78', 0.3), tile_ext=c('tile_ext', '#d8d3c8', 0.6), tile_ext2=c('tile_ext2', '#c9b8a0', 0.6),
        leaf=c('leaf', '#5f8a3e', 0.8), door_g=c('door_g', '#4f6f58', 0.5), door_b=c('door_b', '#5b6f86', 0.5), line_y=c('line_y', '#d6b34c', 0.8), zebra=c('zebra', '#e6e3db', 0.8),
        cloth1=c('cloth1', '#f0efe9', 0.9), cloth2=c('cloth2', '#9cc0dc', 0.9), cloth3=c('cloth3', '#e7b8b5', 0.9), cloth4=c('cloth4', '#e8cf7a', 0.9),
        chair=c('chair', '#3f7fae', 0.5), soil=c('soil', '#5a4636', 0.9), far=c('far', '#9aa6b2', 0.9),
    )
    return m


# ---------- 도우미 ----------
def face(name, pts, mm, uvs=None):
    """볼록 다각형 면 하나(반시계 = 앞면). uvs = 점마다 (u, v)"""
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new(p) for p in pts])
    if uvs:
        lay = bm.loops.layers.uv.new('UVMap')
        for l, uv in zip(f.loops, uvs):
            l[lay].uv = uv
    ob = H.mesh_from_bm(name, bm)
    H.setmat(ob, mm)
    return ob


def clip(pts, o, d, a, b):
    """다각형을 (p - o)·d 가 a~b 인 부분만 남김(서덜랜드-호지먼 두 번)"""
    def cut(poly, keep):
        res = []
        for i, p in enumerate(poly):
            q = poly[(i + 1) % len(poly)]
            sp, sq = keep(p), keep(q)
            if sp >= 0: res.append(p)
            if (sp >= 0) != (sq >= 0):
                t = sp / (sp - sq)
                res.append(p + (q - p) * t)
        return res
    poly = [Vector(p) for p in pts]
    poly = cut(poly, lambda p: (p - o).dot(d) - a)
    if len(poly) >= 3:
        poly = cut(poly, lambda p: b - (p - o).dot(d))
    return poly


def strips(out, name, pts, mm, du, dv, L=2.0, utile=2.0, band=0, nb=2):
    """판 이음 있는 지붕(골함석·기와): 평면 다각형을 dv 쪽으로 L 씩 잘라, 판마다 그림 띠(band / nb 띠, 위부터) 한 장에 맞춤. u 는 du 쪽 반복"""
    o = Vector(pts[0]); du = Vector(du).normalized(); dv = Vector(dv).normalized()
    s = [(Vector(p) - o).dot(dv) for p in pts]
    k = math.floor(min(s) / L + 1e-6)
    v0 = 1 - (band + 1) / nb
    while k * L < max(s) - 1e-6:
        poly = clip(pts, o, dv, k * L, (k + 1) * L)
        if len(poly) >= 3:
            uvs = [((p - o).dot(du) / utile, v0 + ((p - o).dot(dv) - k * L) / L / nb * 0.985 + 0.0075 / nb) for p in poly]
            out.append(face(name, [tuple(p) for p in poly], mm, uvs))
        k += 1


def fuv(ob, tile=1.0):
    """box_uv 와 같은 상자 투영 UV, 다만 장면 갱신(view_layer.update) 없이 matrix_basis 로 — 물체 수천 개라 빠르게(부모 없는 물체만)"""
    me = ob.data
    mw = ob.matrix_basis
    uv = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    nm = mw.to_3x3().inverted().transposed()
    for p in me.polygons:
        n = nm @ p.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            co = mw @ me.vertices[me.loops[li].vertex_index].co
            a, b = (co.x, co.y) if ax == 2 else (co.y, co.z) if ax == 0 else (co.x, co.z)
            uv.data[li].uv = (a / tile, b / tile)
    return ob


def wq(out, name, a, b, z0, z1, mm, tile=2.0):
    """세로 벽 면: a → b(위에서 보아 오른쪽 = 앞면 쪽, market_build.walls 와 같은 규칙)"""
    q = quad(name, [(a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1), (a[0], a[1], z1)], mm)
    fuv(q, tile); out.append(q)
    return q


def B(out, name, size, at, mm, r=0.0, seg=1, rot=None, uv=None):
    o = rbox(name, size, at, r, seg, mm, rot)
    if uv:
        fuv(o, uv)
    out.append(o)
    return o


# ---------- 시장 바깥 껍데기 ----------
def shell(m, out):
    MB.front(m, out)                                            # 남쪽 앞면 + 입구 위 간판(시장 안 굽기와 같은 모양)
    for (xa, xb, _, _, zr) in (LANTERNS[0], LANTERNS[2]):     # 남쪽 박공 바깥 세모(앞면보다 1 cm 앞)
        q = face('gable_s', [(xa, -0.01, EAVE), (xb, -0.01, EAVE), ((xa + xb) / 2, -0.01, zr)], m['plaster'])
        fuv(q, 2.0); out.append(q)
    W, D = MB.W, MB.D
    for (a, b) in (((0.0, D), (0.0, 0.0)), ((W, 0.0), (W, D)), ((W, D + 0.01), (0.0, D + 0.01))):   # 서·동·북 바깥벽(아래 벽돌 1.1 · 위 미장)
        wq(out, 'out_b', a, b, 0.0, 1.1, m['brick'])
        wq(out, 'out_p', a, b, 1.1, PAR, m['plaster'])
    B(out, 'par_cap', (0.42, D + 0.1, 0.12), (0.15, D / 2, PAR + 0.06), m['concrete'], uv=1.5)
    B(out, 'par_cap', (0.42, D + 0.1, 0.12), (W - 0.15, D / 2, PAR + 0.06), m['concrete'], uv=1.5)
    B(out, 'par_cap', (W + 0.1, 0.42, 0.12), (W / 2, D - 0.15, PAR + 0.06), m['concrete'], uv=1.5)
    # 난간 안쪽 면(지붕 쪽): 박공 지붕이 지나는 곳은 뺌
    IN0, IN1, S0, N1 = MB.IN0, MB.IN1, MB.S0, MB.N1
    wq(out, 'par_in', (IN0, S0), (IN0, N1), R0, PAR, m['plaster'])
    wq(out, 'par_in', (IN1, N1), (IN1, S0), R0, PAR, m['plaster'])
    for (x0, x1) in ((IN0, MB.MAIN[0]), (MB.MAIN[1], MB.SIDE[0]), (MB.SIDE[1], IN1)):
        wq(out, 'par_in', (x0, N1), (x1, N1), R0, PAR, m['plaster'])
        wq(out, 'par_in', (x1, S0), (x0, S0), R0, EAVE + 0.5, m['plaster'])
    for (x, y, f) in ((0.0, 7.0, -1), (0.0, 22.0, -1), (W, 6.0, 1), (W, 24.0, 1)):   # 선홈통(지붕 물이 내려가는 관)
        B(out, 'dpipe', (0.1, 0.1, PAR - 0.2), (x + f * 0.08, y, (PAR - 0.2) / 2), m['ss_old'])
        B(out, 'dpipe_h', (0.32, 0.3, 0.16), (x + f * 0.05, y, PAR - 0.25), m['ss_old'])
    for (x, y) in ((16.0, D), (5.0, D), (29.0, D)):
        B(out, 'dpipe', (0.1, 0.1, PAR - 0.2), (x, y + 0.08, (PAR - 0.2) / 2), m['ss_old'])


def flat_roofs(m, out):
    """평지붕 바깥 = 골함석(판 2 m, 물은 바깥벽 쪽으로). 띠 0 = 아연 회색 · 1 = 바랜 청색 칠(가게마다 다르게 덮은 것처럼)"""
    IN0, IN1, S0, N1 = MB.IN0, MB.IN1, MB.S0, MB.N1
    X0, X1 = MB.MAIN
    for (x0, x1, y0, y1, flow, band) in ((IN0, X0, S0, 14.4, (-1, 0, 0), 0), (IN0, X0, 14.4, N1, (-1, 0, 0), 1),
                                         (X1, MB.SIDE[0], S0, MB.PLAZA[2], (0, -1, 0), 1), (X1, MB.SIDE[0], MB.PLAZA[3], N1, (0, 1, 0), 0),
                                         (MB.SIDE[1], IN1, S0, 15.0, (1, 0, 0), 1), (MB.SIDE[1], IN1, 15.0, N1, (1, 0, 0), 0)):
        pts = [(x0, y0, R0), (x1, y0, R0), (x1, y1, R0), (x0, y1, R0)]
        du = (abs(flow[1]), abs(flow[0]), 0)
        strips(out, 'roof', pts, m['roof'], du, flow, 2.0, 2.0, band)
        # 판 사이 이음 덮개(물 흐르는 쪽과 나란한 낮은 띠, 가끔)
    for (x0, x1, y) in ((IN0, X0, 14.4), (MB.SIDE[1], IN1, 15.0)):
        B(out, 'roof_seam', (x1 - x0, 0.16, 0.05), ((x0 + x1) / 2, y, R0 + 0.02), m['ss_old'])
    B(out, 'roof_seam', (0.16, N1 - S0, 0.05), (X1 + 0.05, (S0 + N1) / 2, R0 + 0.02), m['ss_old'])


def lantern_out(m, out, xa, xb, ya, yb, zr, bays=3.2, off=0.06):
    ye0 = -0.05 if ya <= MB.S0 + 0.01 else ya        # 박공 끝은 벽 두께 위까지 덮음(위에서 틈이 안 보이게)
    ye1 = MB.D + 0.05 if yb >= MB.N1 - 0.01 else yb
    """박공 채광 지붕 바깥: 칸마다 젖빛 판 · 가운데 맑은 칸(위에서 보면 어두운 유리) · 판 이음 덮개 띠 · 용마루 덮개 · 처마 홈통"""
    xc, L2, h = (xa + xb) / 2, (xb - xa) / 2, zr - EAVE
    n = max(1, round((yb - ya) / bays))
    ys = [ya + (yb - ya) * k / n for k in range(n + 1)]
    for s in (-1, 1):
        nx, nz = s * h, L2
        ln = math.hypot(nx, nz); nx, nz = nx / ln, nz / ln
        e = (xc + s * L2 + nx * off, EAVE + nz * off)
        r = (xc + nx * off * 0.3, zr + nz * off)
        slope = Vector((r[0] - e[0], 0, r[1] - e[1]))
        edges = []
        for a_, b_ in zip(ys, ys[1:]):
            L_ = b_ - a_
            edges += [(a_, a_ + L_ * 0.38, False), (a_ + L_ * 0.38, a_ + L_ * 0.62, True), (a_ + L_ * 0.62, b_, False)]
        edges[0] = (ye0, edges[0][1], False); edges[-1] = (edges[-1][0], ye1, False)
        for (q0, q1, clear) in edges:
            E0, E1, R1, R0_ = (e[0], q0, e[1]), (e[0], q1, e[1]), (r[0], q1, r[1]), (r[0], q0, r[1])
            pts = [E0, R0_, R1, E1] if s < 0 else [E0, E1, R1, R0_]
            if clear:
                out.append(face('glass_roof', pts, m['glass_roof']))
            else:
                q = face('poly_out', pts, m['poly'])
                plane_uv(q, E0, (0, 1, 0), tuple(slope.normalized())); out.append(q)
        bt = off + 0.02   # 이음 덮개 띠(알루미늄, 처마 → 용마루): 칸 경계와 맑은 칸 양쪽
        for (q0, q1, clear) in edges:
            for yy in ((q0,) if not clear else (q0, q1)):
                w = 0.035
                E0, E1 = (e[0] + nx * 0.02, yy - w, e[1] + nz * 0.02), (e[0] + nx * 0.02, yy + w, e[1] + nz * 0.02)
                R1, R0_ = (r[0] + nx * 0.02, yy + w, r[1] + nz * 0.02), (r[0] + nx * 0.02, yy - w, r[1] + nz * 0.02)
                out.append(face('batten', [E0, R0_, R1, E1] if s < 0 else [E0, E1, R1, R0_], m['batten']))
        # 용마루 덮개(꺾인 쇠판 한쪽 0.2 m)
        k = 0.2 / math.hypot(L2, h)
        rr = (xc, zr + off + 0.035)
        lo = (xc + s * L2 * k + nx * (off + 0.03), zr - h * k + nz * (off + 0.03))
        pts = [(lo[0], ye0, lo[1]), (rr[0], ye0, rr[1]), (rr[0], ye1, rr[1]), (lo[0], ye1, lo[1])]
        out.append(face('ridge_cap', pts if s < 0 else [pts[0], pts[3], pts[2], pts[1]], m['ss_old']))
        B(out, 'gutter_out', (0.22, ye1 - ye0, 0.12), (xc + s * (L2 + 0.03), (ye0 + ye1) / 2, EAVE + 0.1), m['ss_old'])


def plaza_out(m, out):
    """광장 천창 상자 바깥: 벽(블록 띠 · 젖빛 창 띠 + 창살 · 쇠 띠) · 골함석 지붕(천창 구멍 둘레만) · 둘레 덮개 · 천창 턱"""
    x0, x1, y0, y1 = MB.PLAZA
    sx0, sx1, sy0, sy1 = MB.SKY
    o = 0.05
    band = EAVE + 0.5
    for (a, b) in (((x0 - o, y1 + o), (x0 - o, y0 - o)), ((x0 - o, y0 - o), (x1 + o, y0 - o)), ((x1 + o, y0 - o), (x1 + o, y1 + o)), ((x1 + o, y1 + o), (x0 - o, y1 + o))):
        wq(out, 'pbox_out', a, b, EAVE, band, m['block'])
        q = wq(out, 'frost_out', a, b, band, ZT - 0.25, m['poly'], 1.0)
        wq(out, 'pbox_top', a, b, ZT - 0.25, ZT + 0.02, m['steel_dk'])
        L = math.dist(a, b)
        nn = max(1, round(L / 1.2))
        nxv, nyv = (b[1] - a[1]) / L * 0.05, -(b[0] - a[0]) / L * 0.05   # 바깥쪽 5 cm
        for k in range(nn + 1):
            t = k / nn
            B(out, 'mull_out', (0.08, 0.08, ZT - 0.25 - band), (a[0] + (b[0] - a[0]) * t + nxv, a[1] + (b[1] - a[1]) * t + nyv, (band + ZT - 0.25) / 2), m['steel_dk'])
        B(out, 'trans_out', (abs(b[0] - a[0]) + 0.1, abs(b[1] - a[1]) + 0.1, 0.07), ((a[0] + b[0]) / 2 + nxv, (a[1] + b[1]) / 2 + nyv, band), m['steel_dk'])
    c = 0.14   # 천창 턱 바깥 둘레
    for (qx0, qx1, qy0, qy1) in ((x0 - o, sx0 - c, y0 - o, y1 + o), (sx1 + c, x1 + o, y0 - o, y1 + o), (sx0 - c, sx1 + c, y0 - o, sy0 - c), (sx0 - c, sx1 + c, sy1 + c, y1 + o)):
        strips(out, 'proof', [(qx0, qy0, ZR), (qx1, qy0, ZR), (qx1, qy1, ZR), (qx0, qy1, ZR)], m['roof'], (0, 1, 0), (1, 0, 0), 2.0, 2.0, 0)
    for (cx_, cy_, lx, ly) in (((x0 + x1) / 2, y0 - o, x1 - x0 + 0.3, 0.16), ((x0 + x1) / 2, y1 + o, x1 - x0 + 0.3, 0.16), (x0 - o, (y0 + y1) / 2, 0.16, y1 - y0 + 0.3), (x1 + o, (y0 + y1) / 2, 0.16, y1 - y0 + 0.3)):
        B(out, 'pflash', (lx, ly, 0.1), (cx_, cy_, ZR + 0.02), m['ss_old'])
    cb = [((sx0 - c, sy0 - c), (sx1 + c, sy0 - c)), ((sx1 + c, sy0 - c), (sx1 + c, sy1 + c)), ((sx1 + c, sy1 + c), (sx0 - c, sy1 + c)), ((sx0 - c, sy1 + c), (sx0 - c, sy0 - c))]
    for (a, b) in cb:   # 턱 바깥 면(구멍을 반시계로 돌며 a → b = 구멍 반대쪽을 봄)
        wq(out, 'curb_out', a, b, ZR, ZT + 0.35, m['block'])
    for (cx_, cy_, lx, ly) in ((((sx0 + sx1) / 2), sy0 - c / 2 + 0.01, sx1 - sx0 + 2 * c + 0.04, c + 0.06), (((sx0 + sx1) / 2), sy1 + c / 2 - 0.01, sx1 - sx0 + 2 * c + 0.04, c + 0.06),
                               (sx0 - c / 2 + 0.01, (sy0 + sy1) / 2, c + 0.06, sy1 - sy0), (sx1 + c / 2 - 0.01, (sy0 + sy1) / 2, c + 0.06, sy1 - sy0)):
        B(out, 'curb_cap', (lx, ly, 0.07), (cx_, cy_, ZT + 0.37), m['steel_dk'])


# ---------- 지붕 위 살림 ----------
def turbine(m, out, x, y, z):
    """무동력 환풍기: 목 + 골진 둥근 머리(꼭짓점을 하나 걸러 안으로 = 날개 결)"""
    out.append(lathe('vent_neck', [(0.2, 0.0), (0.2, 0.42), (0.24, 0.46)], (x, y, z), 12, m['ss_old']))
    hd = lathe('vent_head', [(0.24, 0.46), (0.33, 0.58), (0.36, 0.72), (0.31, 0.86), (0.17, 0.96), (0.0, 0.99)], (x, y, z), 20, m['ss'])
    for v in hd.data.vertices:
        a = math.atan2(v.co.y, v.co.x)
        if round(a / (math.tau / 20)) % 2 and math.hypot(v.co.x, v.co.y) > 0.05:
            v.co.x *= 0.9; v.co.y *= 0.9
    out.append(hd)
    B(out, 'vent_base', (0.6, 0.6, 0.08), (x, y, z + 0.04), m['ss_old'])


def ss_tank(m, out, x, y, z, r=0.62, h=1.45):
    """스테인리스 물탱크(둥근 통, 가로 띠 둘) + 쇠 받침대"""
    out.append(lathe('tank', [(r, 0.0), (r, h * 0.3), (r + 0.025, h * 0.33), (r, h * 0.36), (r, h * 0.66), (r + 0.025, h * 0.69), (r, h * 0.72), (r, h),
                               (r * 0.8, h + 0.1), (0.12, h + 0.15), (0.0, h + 0.16)], (x, y, z + 0.32), 16, m['tank']))
    B(out, 'tank_stand', (r * 2 + 0.1, r * 2 + 0.1, 0.08), (x, y, z + 0.28), m['steel_dk'])
    for dx in (-r * 0.8, r * 0.8):
        for dy in (-r * 0.8, r * 0.8):
            B(out, 'tank_leg', (0.07, 0.07, 0.26), (x + dx, y + dy, z + 0.13), m['steel_dk'])
    out.append(lathe('tank_pipe', [(0.035, 0.0), (0.035, 0.4)], (x + r + 0.05, y, z), 6, m['pipe']))


def box_tank(m, out, x, y, z, rot=0.0):
    """파란 사각 물탱크(조립식 판, 판 이음 줄)"""
    B(out, 'btank', (1.8, 1.2, 1.2), (x, y, z + 0.7), m['tank_b'], 0.03, 1, rot=(0, 0, rot))
    for k in (-0.6, 0.0, 0.6):
        B(out, 'btank_rib', (0.05, 1.24, 1.22), (x + k * math.cos(rot), y + k * math.sin(rot), z + 0.7), m['tank_b'], rot=(0, 0, rot))
    B(out, 'btank_base', (2.0, 1.4, 0.1), (x, y, z + 0.05), m['steel_dk'], rot=(0, 0, rot))


def roof_ac(m, out, x, y, z, yaw=0.0):
    """지붕 위 실외기(받침 쇠 위, 팬이 yaw 쪽을 봄)"""
    ca, sa = math.cos(yaw), math.sin(yaw)
    B(out, 'ac_rail', (0.36, 0.86, 0.08), (x, y, z + 0.04), m['steel_dk'], rot=(0, 0, yaw))
    B(out, 'ac_box', (0.3, 0.82, 0.62), (x, y, z + 0.39), m['ac_ext'], 0.02, 1, rot=(0, 0, yaw))
    fan = lathe('ac_fan', [(0.0, 0.0), (0.22, 0.0), (0.22, 0.01), (0.0, 0.01)], (0, 0, 0), 12, m['ac_dark'])
    fan.rotation_euler = (0, math.radians(90), yaw)
    fan.location = (x + ca * 0.15, y + sa * 0.15 - 0.08 * ca, z + 0.4)
    out.append(fan)


def tire(m, out, x, y, z):
    out.append(lathe('tire', [(0.2, 0.0), (0.32, 0.0), (0.34, 0.09), (0.32, 0.18), (0.2, 0.18), (0.18, 0.09)], (x, y, z), 10, m['tire']))


def equipment(m, out):
    for (x, y) in ((5.0, 9.5), (5.0, 12.4), (28.6, 9.2), (28.6, 12.0)):
        turbine(m, out, x, y, R0)
    ss_tank(m, out, 28.0, 23.6, R0)
    ss_tank(m, out, 3.8, 23.2, R0, 0.55, 1.3)
    box_tank(m, out, 27.6, 3.4, R0, 0.0)
    for k in range(4):
        roof_ac(m, out, 1.4, 16.2 + k * 1.05, R0, math.pi)
    for k in range(3):
        roof_ac(m, out, 32.6, 16.6 + k * 1.05, R0, 0.0)
    for k in range(2):
        roof_ac(m, out, 16.6 + k * 1.1, 1.6, R0, -math.pi / 2)
    # 배기 덕트(생선 가게 쪽): 지붕을 뚫고 올라와 비 가림 갓
    B(out, 'duct', (0.42, 0.42, 1.3), (7.4, 4.2, R0 + 0.65), m['ss'])
    B(out, 'duct_cap', (0.7, 0.7, 0.06), (7.4, 4.2, R0 + 1.45), m['ss_old'])
    B(out, 'duct_leg', (0.04, 0.04, 0.16), (7.4, 4.2, R0 + 1.36), m['ss_old'])
    B(out, 'duct_run', (2.6, 0.32, 0.32), (6.0, 4.2, R0 + 0.16), m['ss'])
    # 방수포(파란 천) + 누름 폐타이어: 가운데 북쪽 평지붕
    q = face('tarp', [(15.2, 21.6, R0 + 0.015), (19.2, 21.9, R0 + 0.015), (19.0, 25.2, R0 + 0.015), (15.0, 24.9, R0 + 0.015)], m['tarp'])
    out.append(q)
    for (x, y) in ((15.4, 22.0), (18.8, 22.2), (17.0, 24.7)):
        tire(m, out, x, y, R0 + 0.015)
    # 사다리(서쪽 평지붕 → 광장 상자 지붕)
    xl, yl = MB.PLAZA[0] - 0.12, 13.6
    for dy in (-0.22, 0.22):
        B(out, 'ladder', (0.05, 0.05, ZT + 0.4 - R0), (xl, yl + dy, (R0 + ZT + 0.4) / 2), m['steel_dk'])
    for k in range(7):
        B(out, 'rung', (0.04, 0.44, 0.04), (xl, yl, R0 + 0.3 + k * 0.28), m['steel_dk'])
    # 광장 지붕 위 낮은 것들(카메라 가까이라 낮게): 점검구 뚜껑 · 전선관
    B(out, 'hatch', (0.8, 0.8, 0.2), (18.6, 13.3, ZR + 0.1), m['ss_old'])
    B(out, 'conduit', (0.08, 6.0, 0.08), (19.6, 10.4, ZR + 0.05), m['pipe'])
    # 시장 전깃줄 고정쇠(선은 동네 전봇대에서 이어짐: market_end_town.HOOKS)
    for (x, y, f) in ((0.0, 11.0, -1), (MB.W, 19.0, 1)):
        B(out, 'wire_hook', (0.12, 0.3, 0.12), (x + f * 0.06, y, 4.1), m['steel_dk'])


def build_market(m, out):
    shell(m, out)
    flat_roofs(m, out)
    for L in LANTERNS:
        lantern_out(m, out, *L)
    plaza_out(m, out)
    equipment(m, out)

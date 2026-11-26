# 시장 부품(market_build.py 가 씀): 재질 표 · 점포 한 칸(안 벽·천장·셔터 통·그림 간판·천막 차양·전구) · 진열(좌판·더미·상자 탑·선반).
# 좌표: 블렌더(위 = +z), x = 동, y = 북, 미터. 점포 앞면 = x_f, 바라보는 쪽 f = +1(동쪽 길을 봄) / -1(서쪽).
# 간판은 그림 기호만(글자·상표 없음). 높이 길 숫자(시장-설계 v2 5장): 좌판 0.85 · 선반 1.5 · 천막 2.2 · 간판 윗면 3.0 · 철골 보 4.0.
import bpy, math, random
import house_lib as H
from house_lib import rbox, lathe, quad, mat, box_uv, plane_uv, tag, BAKED, REF

OPEN_H = 2.5      # 점포 입구 높이(안 천장)
BOX_Z = (2.45, 2.65)  # 셔터 통
SIGN_Z = (2.65, 3.0)  # 간판(윗면 3.0 = 간판 보 높이 길)
SIGN_D = 0.45     # 간판 튀어나온 깊이
AWN = dict(z_in=2.42, z_out=2.2, out=1.3)  # 천막 차양: 벽 쪽 높이 · 바깥 끝 높이(높이 길 2.2) · 길이
EAVE = 4.2        # 점포 덩어리 윗면 = 처마
TABLE_H = 0.85    # 좌판


def M():
    c = lambda n, col, r=0.6: mat('mk_' + n, col, rough=r)
    return dict(
        floor=mat('mk_floor', tex='mk_floor.jpg', rough=0.45), block=mat('mk_block', tex='mk_block.jpg', rough=0.85),
        tile=mat('mk_tile', tex='mk_tile.jpg', rough=0.3), shutter=mat('mk_shutter', tex='mk_shutter.jpg', rough=0.5),
        wood=mat('mk_wood', tex='mk_wood.jpg', rough=0.7), deck=mat('mk_deck', tex='mk_deck.jpg', rough=0.6),
        awning=mat('mk_awning', tex='mk_awning.jpg', rough=0.8), crate=mat('mk_crate', tex='mk_crate.jpg', rough=0.5),
        brick=mat('mk_brick', tex='mk_brick.jpg', rough=0.9), asphalt=mat('mk_asphalt', tex='mk_asphalt.jpg', rough=0.95),
        ply=mat('mk_ply', tex='mk_ply.jpg', rough=0.7), paint=mat('mk_paint', tex='mk_paint.jpg', rough=0.8),
        concrete=mat('concrete', tex='concrete.jpg', rough=0.9), plaster=mat('plaster', tex='plaster.jpg', rough=0.9),
        steel=c('steel', '#5b6d6c', 0.5), steel_dk=c('steel_dk', '#3e4849', 0.5), ss=c('ss', '#b8bcbd', 0.35), ss_dk=c('ss_dk', '#8d9294', 0.4),
        styro=c('styro', '#efeeea', 0.8), ice=c('ice', '#d4e2e8', 0.2), grass=c('grass', '#6c9450', 0.9), rubber=c('rubber', '#2d2f31', 0.8),
        icon=c('icon', '#ebe6db', 0.6), s_blue=c('s_blue', '#4a6a85'), s_red=c('s_red', '#a35a48'), s_green=c('s_green', '#617d58'),
        s_cream=c('s_cream', '#e2d8c2'), s_yel=c('s_yel', '#c9a65e'), s_teal=c('s_teal', '#5a807c'), s_pink=c('s_pink', '#c99590'),   # (v2) 채도 낮춤
        orange=c('orange', '#e3842a', 0.5), apple=c('apple_r', '#a8342c', 0.4), veg=c('veg', '#6f9a48', 0.7), veg_dk=c('veg_dk', '#4e7a3a', 0.7),
        radish=c('radish', '#ece9dc', 0.5), cabbage=c('cabbage', '#b9d18f', 0.6), grain=c('grain', '#e9dfc4', 0.9), grain_y=c('grain_y', '#d9b45a', 0.9),
        bean=c('bean', '#8a5a3a', 0.8), redbean=c('redbean', '#7a2f2a', 0.8), fish=c('fish', '#b9c0c4', 0.3), fish_bk=c('fish_bk', '#3b5560', 0.4),
        dried=c('dried', '#b08a58', 0.8), tteok_p=c('tteok_p', '#e7b3b8', 0.8), tteok_g=c('tteok_g', '#a8c48a', 0.8), tteok_w=c('tteok_w', '#f3efe6', 0.8),
        pipe=c('pipe', '#9a9c9a', 0.5), cord=c('cord', '#262626', 0.6), fridge=c('fridge', '#e9e8e4', 0.4), glass_dk=c('glass_dk', '#2f3a40', 0.15),
        card=c('card', '#b08a5c', 0.9), hose=c('hose', '#3e7a4f', 0.6), blue=c('bucket_b', '#4f7394', 0.5), basin=c('basin_r', '#9e4136', 0.7),
        gutter=c('gutter', '#77736b', 0.6), sack=c('sack', '#e6dcc6', 0.95), sack_g=c('sack_g', '#5f8a52', 0.9), pallet=c('pallet', '#a48460', 0.8),
        door=c('door', '#7d8a8a', 0.5), cream=c('cream', '#e0d8c6', 0.8), flag1=c('flag1', '#b86a52'), flag2=c('flag2', '#c9a65e'),
        flag3=c('flag3', '#5a807c'), flag4=c('flag4', '#e2d8c2'), tarp=c('tarp', '#4f6f8f', 0.8), ss_old=c('ss_old', '#a3a5a2', 0.45),
        lamp=mat('lamp', '#fff1d8', rough=0.4),
        heap=mat('mk_heap', tex='mk_heap.jpg', rough=0.6), fishice=mat('mk_fishice', tex='mk_fishice.jpg', rough=0.3),
    )


def B(out, name, size, at, mm, r=0.0, seg=1, rot=None, uv=None):
    """상자 하나 → out. uv = 질감 한 장 크기(m), 없으면 단색"""
    o = rbox(name, size, at, r, seg, mm, rot)
    if uv:
        box_uv(o, uv)
    out.append(o)
    return o


def disc(out, name, r, at, f, mm, sy=1.0, sz=1.0, t=0.012, seg=12):
    """간판 기호용 납작한 타원 한 장(n각형 면 하나, 앞면이 f 쪽, 판에서 t 만큼 떠 있음) — 삼각형 적게"""
    import bmesh
    bm = bmesh.new()
    pts = [(at[0] + f * t, at[1] + math.cos(a) * r * sy, at[2] + math.sin(a) * r * sz) for a in [i * math.tau / seg for i in range(seg)]]
    vs = [bm.verts.new(p) for p in (pts if f > 0 else list(reversed(pts)))]
    bm.faces.new(vs)
    o = H.mesh_from_bm(name, bm)
    H.setmat(o, mm)
    out.append(o)
    return o


def icon(m, out, kind, x, y, z, f):
    """간판 그림 기호 하나(약 0.26 m): fish · fruit · veg · grain · tteok · bowl · tool(닫힌 가게)"""
    ic = m['icon']
    if kind == 'fish':
        disc(out, 'ic', 0.13, (x, y, z), f, ic, sy=1.0, sz=0.45, seg=10)
        B(out, 'ic', (0.012, 0.09, 0.09), (x + f * 0.006, y - 0.15 * f, z), ic, rot=(math.radians(45), 0, 0))
        disc(out, 'ic', 0.016, (x + f * 0.004, y + 0.07 * f, z + 0.015), f, m['fish_bk'], seg=6)
    elif kind == 'fruit':
        disc(out, 'ic', 0.1, (x, y, z - 0.01), f, m['apple'], seg=10)
        disc(out, 'ic', 0.05, (x + f * 0.004, y + 0.05, z + 0.1), f, m['veg'], sy=1.0, sz=0.5, seg=6)
    elif kind == 'veg':
        for dy, dz in ((-0.05, 0.06), (0.0, 0.09), (0.05, 0.06)):
            disc(out, 'ic', 0.06, (x, y + dy, z + dz), f, m['veg'], sy=0.5, sz=1.0, seg=6)
        disc(out, 'ic', 0.07, (x + f * 0.004, y, z - 0.05), f, ic, seg=9)
    elif kind == 'grain':
        B(out, 'ic', (0.012, 0.2, 0.22), (x, y, z), ic, 0.004)
        B(out, 'ic', (0.014, 0.2, 0.04), (x + f * 0.003, y, z - 0.02), m['s_green'])
    elif kind == 'tteok':
        for k, mm in enumerate(('tteok_g', 'icon', 'tteok_p')):
            B(out, 'ic', (0.012, 0.24, 0.06), (x, y, z - 0.08 + k * 0.075), m[mm], 0.004)
    elif kind == 'bowl':
        import bmesh
        bm = bmesh.new()
        pts = [(x + f * 0.012, y - 0.07, z - 0.06), (x + f * 0.012, y + 0.07, z - 0.06), (x + f * 0.012, y + 0.13, z + 0.03), (x + f * 0.012, y - 0.13, z + 0.03)]
        bm.faces.new([bm.verts.new(p) for p in (pts if f > 0 else list(reversed(pts)))])
        o = H.mesh_from_bm('ic', bm); H.setmat(o, ic); out.append(o)
    else:  # tool: 열쇠 모양 대신 둥근 점 셋(닫힌 가게는 수수하게)
        for dy in (-0.08, 0.0, 0.08):
            disc(out, 'ic', 0.03, (x, y + dy, z), f, ic, seg=6)


SIGN_COL = dict(fish='s_blue', fruit='s_red', veg='s_green', grain='s_cream', tteok='s_pink', bowl='s_teal', tool='s_cream')


def facade(m, out, ref, xf, f, y0, y1, depth, closed, sign_kind, awning_band=None):
    """점포 한 칸의 겉: 안 천장 · 위 벽(입구 위 ~ 처마) · 셔터 통 · 간판 · (열림) 천막 / (닫힘) 내린 셔터.
    ref = 빛만 가리는 물체(점포 덩어리 윗면). 반환 = 안쪽 x 범위(뒤 xb)"""
    xb = xf - f * depth
    xa_, xb_ = min(xf, xb), max(xf, xb)
    w = y1 - y0
    yc = (y0 + y1) / 2
    # 안 천장(아래를 봄, 닫힌 칸은 안 보여서 뺌)
    if not closed:
        out.append(quad('ceil', [(xa_, y0, OPEN_H), (xa_, y1, OPEN_H), (xb_, y1, OPEN_H), (xb_, y0, OPEN_H)], m['block']))
        box_uv(out[-1], 2.0)
    # 위 벽(입구 위 ~ 처마, 길 쪽을 봄)
    pts = [(xf, y0, OPEN_H), (xf, y1, OPEN_H), (xf, y1, EAVE), (xf, y0, EAVE)]
    out.append(quad('head', pts if f > 0 else [pts[1], pts[0], pts[3], pts[2]], m['block']))  # pts 순서 = +x 를 봄
    box_uv(out[-1], 2.0)
    upper(m, out, xf, f, y0, y1, closed, sign_kind)
    ref.append(quad('blocktop', [(xa_, y0, EAVE), (xb_, y0, EAVE), (xb_, y1, EAVE), (xa_, y1, EAVE)], m['block']))
    B(out, 'sbox', (0.3, w - 0.08, BOX_Z[1] - BOX_Z[0]), (xf + f * 0.15, yc, sum(BOX_Z) / 2), m['ss_dk'])
    sd = SIGN_D
    if sign_kind is None:  # 뒷골목 쪽 닫힌 칸: 간판 없음
        pass
    else:
        sign(m, out, xf, f, y0, y1, sign_kind)
    if closed:
        sh = quad('shut', [(xf + f * 0.04, y0 + 0.05, 0), (xf + f * 0.04, y1 - 0.05, 0), (xf + f * 0.04, y1 - 0.05, BOX_Z[0]), (xf + f * 0.04, y0 + 0.05, BOX_Z[0])], m['shutter'])
        if f < 0:
            sh.data.flip_normals()
        plane_uv(sh, (xf, y0, 0), (0, 1, 0), (0, 0, 1))
        out.append(sh)
        B(out, 'shut_bar', (0.06, w - 0.1, 0.05), (xf + f * 0.05, yc, 0.025), m['ss_dk'])
    elif awning_band is not None:
        awning(m, out, xf, f, y0 + 0.06, y1 - 0.06, awning_band)
    return xb


UPPER_COL = ('cream', 's_teal', 's_red', 'cream', 's_green', 's_yel')


def upper(m, out, xf, f, y0, y1, closed, kind):
    """간판 위 벽(3.0 ~ 처마 4.2)을 덜 밋밋하게: 칸마다 색 띠 판(3.15~3.85) + 가로 전선관 + 처마 밑 형광등(열린 칸)"""
    w, yc = y1 - y0, (y0 + y1) / 2
    seed = int(abs(xf) * 13 + y0 * 7)
    col = UPPER_COL[seed % len(UPPER_COL)]
    if kind is not None:
        B(out, 'fascia', (0.05, w - 0.3, 0.7), (xf + f * 0.025, yc, 3.5), m[col])
        B(out, 'fascia_rim', (0.07, w - 0.26, 0.04), (xf + f * 0.035, yc, 3.86), m['steel_dk'])
        B(out, 'fascia_rim', (0.07, w - 0.26, 0.04), (xf + f * 0.035, yc, 3.14), m['steel_dk'])
    B(out, 'conduit', (0.04, w, 0.04), (xf + f * 0.03, yc, 3.97), m['pipe'])
    if (seed // 3) % 3 == 0:
        B(out, 'jbox', (0.08, 0.16, 0.2), (xf + f * 0.05, y0 + 0.3, 3.75), m['pipe'])
    if not closed:
        B(out, 'tube_fx', (0.1, min(1.2, w - 0.6), 0.06), (xf + f * 0.25, yc, 4.06), m['ss'])
        B(out, 'tube', (0.04, min(1.1, w - 0.7), 0.035), (xf + f * 0.25, yc, 4.015), m['lamp'])


def sign(m, out, xf, f, y0, y1, kind):
    """간판(윗면 3.0 = 높이 길) + 아래 흰 띠 + 그림 기호(폭 0.9 m 마다 하나)"""
    sd, w, yc = SIGN_D, y1 - y0, (y0 + y1) / 2
    B(out, 'sign', (sd, w - 0.16, SIGN_Z[1] - SIGN_Z[0]), (xf + f * sd / 2, yc, sum(SIGN_Z) / 2), m[SIGN_COL[kind]])
    B(out, 'sign_edge', (0.02, w - 0.16, 0.03), (xf + f * (sd + 0.005), yc, SIGN_Z[0] + 0.035), m['icon'])
    n_ic = max(1, int((w - 0.4) // 0.9))
    for k in range(n_ic):
        icon(m, out, kind, xf + f * (sd + 0.006), y0 + 0.08 + (w - 0.16) * (k + 0.5) / n_ic, sum(SIGN_Z) / 2 + 0.01, f)


def awning(m, out, xf, f, y0, y1, band):
    """천막 차양: 벽(2.42) → 바깥 끝(2.2) 기울어진 판 + 앞 드림(0.18) + 받침 팔 둘. 띠 그림(mk_awning) 의 band 번째 띠"""
    L = AWN['out']
    zi, zo = AWN['z_in'], AWN['z_out']
    x1 = xf + f * L
    top = [(xf, y0, zi), (xf, y1, zi), (x1, y1, zo), (x1, y0, zo)]
    if f > 0:
        top = [top[1], top[0], top[3], top[2]]
    a = quad('awn', top, m['awning'])
    v0, v1 = 1 - (band + 1) / 4 + 0.02, 1 - band / 4 - 0.02
    me = a.data
    uv = me.uv_layers.new(name='UVMap')
    for li, l in enumerate(me.loops):
        p = me.vertices[l.vertex_index].co
        uv.data[li].uv = (p.y / 1.0, v0 + (v1 - v0) * abs(p.x - xf) / L)
    # 두께(밑면): 같은 판을 4 cm 아래 뒤집어
    b = quad('awn_b', [(p[0], p[1], p[2] - 0.035) for p in reversed(top)], m['awning'])
    uvb = b.data.uv_layers.new(name='UVMap')
    for li, l in enumerate(b.data.loops):
        p = b.data.vertices[l.vertex_index].co
        uvb.data[li].uv = (p.y / 1.0, v0 + (v1 - v0) * abs(p.x - xf) / L)
    out += [a, b]
    # 앞 드림(물결 없이 곧게, 같은 띠 색)
    fr = [(x1, y0, zo), (x1, y1, zo), (x1, y1, zo - 0.18), (x1, y0, zo - 0.18)]
    outer = fr if f < 0 else list(reversed(fr))   # fr 순서 = -x 를 봄
    inner_ = [(x1 - f * 0.01, p[1], p[2]) for p in reversed(outer)]
    for pts in (outer, inner_):
        q = quad('awn_f', pts, m['awning'])
        uvf = q.data.uv_layers.new(name='UVMap')
        for li, l in enumerate(q.data.loops):
            p = q.data.vertices[l.vertex_index].co
            uvf.data[li].uv = (p.y / 1.0, v0 + (v1 - v0) * (0.85 + 0.15 * (zo - p.z) / 0.18))
        out.append(q)
    B(out, 'awn_bar', (0.03, y1 - y0, 0.03), (x1 - f * 0.02, (y0 + y1) / 2, zo - 0.01), m['ss_dk'])


def inner(m, out, xf, f, y0, y1, depth, wall='block'):
    """점포 안 뒤 벽(길 쪽을 봄, 바닥 ~ 안 천장)"""
    xb = xf - f * depth
    pts = [(xb, y0, 0), (xb, y1, 0), (xb, y1, OPEN_H), (xb, y0, OPEN_H)]
    q = quad('back', pts if f > 0 else [pts[1], pts[0], pts[3], pts[2]], m[wall])
    box_uv(q, 1.0 if wall == 'tile' else 2.0)
    out.append(q)
    if wall == 'tile':  # 타일 아래 걸레받이
        B(out, 'base', (0.02, y1 - y0, 0.1), (xb + f * 0.01, (y0 + y1) / 2, 0.05), m['ss_dk'])
    # 뒤 벽이 밋밋하지 않게: 벽 선반 한 단(상자 둘) · 걸어 둔 빨간 바구니 · 빈 달력판(글자 없음) · 콘센트 관
    seed = int(abs(xf) * 31 + y0 * 17)
    yA = y0 + 0.35 + (seed % 5) * 0.08
    B(out, 'wshelf', (0.3, 1.0, 0.03), (xb + f * 0.15, yA + 0.5, 1.75), m['wood'], uv=1.0)
    for k in range(2):
        B(out, 'wbox', (0.26, 0.3, 0.22), (xb + f * 0.15, yA + 0.25 + k * 0.42, 1.88), m['card' if k else 'styro'])
    if y1 - y0 > 2.6:
        hb = lathe('hbask', [(0.12, 0.0), (0.17, 0.12)], (0, 0, 0), 8, m['basin'])
        hb.rotation_euler = (0, math.radians(90 * f), 0); hb.location = (xb + f * 0.01, y1 - 0.45, 1.6)
        out.append(hb)
        B(out, 'board', (0.015, 0.36, 0.5), (xb + f * 0.008, y1 - 1.05, 1.55), m['cream'])
        B(out, 'board_t', (0.017, 0.36, 0.1), (xb + f * 0.009, y1 - 1.05, 1.75), m['s_red'])
    B(out, 'wconduit', (0.03, 0.03, OPEN_H - 0.3), (xb + f * 0.02, y0 + 0.2, (OPEN_H + 0.3) / 2), m['pipe'])


def bulb(m, out, x, y, z=2.12):
    """천장에 매단 전구(전선 + 갓 없는 둥근 전구). 반환 = 빛 자리"""
    B(out, 'cord', (0.01, 0.01, OPEN_H - z - 0.04), (x, y, (OPEN_H + z) / 2 + 0.02), m['cord'])
    B(out, 'sock', (0.035, 0.035, 0.05), (x, y, z + 0.06), m['cord'])
    out.append(H.ellipsoid('bulb', (0.045, 0.045, 0.05), (x, y, z - 0.05), m['lamp'], seg=6, rings=4))
    return (x, y, z)


HEAP = dict(orange=0, apple=1, leafy=2, cabbage=3, radish=4, rice=5, millet=6, beans=7)  # mk_heap.jpg 칸(4 × 2, 칸 = 0.75 m)


def pile(m, out, x, y, z, rx, ry, h, kind, seed=1):
    """진열 더미: 울퉁불퉁한 반구(바닥 면 없음) + 윗면에 과일·채소·곡식 그림(mk_heap 의 kind 칸을 위에서 내려 비춤, 알 하나하나 음영까지 그려 둠)"""
    import bmesh
    from mathutils import noise, Vector
    rx, ry = min(rx, 0.36), min(ry, 0.36)
    bm = bmesh.new()
    seg, rings = 16, 5
    top = bm.verts.new((0, 0, 1))
    ringv = []
    for r in range(1, rings + 1):
        a = (math.pi / 2) * r / rings
        ringv.append([bm.verts.new((math.sin(a) * math.cos(t), math.sin(a) * math.sin(t), math.cos(a))) for t in [i * math.tau / seg for i in range(seg)]])
    for i in range(seg):
        bm.faces.new((top, ringv[0][i], ringv[0][(i + 1) % seg]))
    for A, Bv in zip(ringv, ringv[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((A[i], Bv[i], Bv[j], A[j]))
    for v in bm.verts:
        c = v.co.copy()
        bump = 1 + 0.1 * noise.noise(c * 3.0 + Vector((seed, 0, 0))) + 0.05 * noise.noise(c * 11.0 + Vector((0, seed, 0)))
        v.co = Vector((c.x * rx * bump, c.y * ry * bump, c.z * h * bump - (0.01 if c.z < 0.01 else 0.0)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = H.mesh_from_bm('pile', bm)
    o.location = (x, y, z)
    H.setmat(o, m['heap']); H.smooth(o, 180)
    k = HEAP[kind]
    cu, cv = (k % 4 + 0.5) / 4, 1 - (k // 4 + 0.5) / 2
    me = o.data
    uv = me.uv_layers.new(name='UVMap')
    for li, l in enumerate(me.loops):
        co = me.vertices[l.vertex_index].co
        uv.data[li].uv = (cu + co.x / 0.75 / 4, cv + co.y / 0.75 / 2)
    out.append(o)


def crates(m, out, x, y, z, nx, ny, nz, band, rot=0.0):
    """플라스틱 상자 탑(0.6 × 0.4 × 0.25, 옆면 격자 그림 mk_crate 의 band 번째 띠, 0 빨강·1 파랑·2 초록·3 노랑)"""
    ca, sa = math.cos(rot), math.sin(rot)
    for i in range(nx):
        for j in range(ny):
            for k in range(nz):
                lx, ly = (i - (nx - 1) / 2) * 0.61, (j - (ny - 1) / 2) * 0.41
                c = B(out, 'crate', (0.6, 0.4, 0.245), (x + lx * ca - ly * sa, y + lx * sa + ly * ca, z + 0.1225 + k * 0.25), m['crate'], rot=(0, 0, rot))
                bpy.context.view_layer.update()
                me = c.data
                uv = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
                v0, v1 = 1 - (band + 1) / 4, 1 - band / 4
                for p in me.polygons:
                    n = p.normal
                    for li in p.loop_indices:
                        co = me.vertices[me.loops[li].vertex_index].co
                        if abs(n.z) > 0.5:
                            uv.data[li].uv = (0.5, v0 + 0.5 * (v1 - v0))   # 위·아래 = 띠 가운데(단색)
                        else:
                            s = co.x if abs(n.y) > 0.5 else co.y
                            uv.data[li].uv = (s / 0.6 + 0.5, v0 + (co.z / 0.245 + 0.5) * (v1 - v0))


def sacks(m, out, x, y, z, nx, ny, nz, rot=0.0):
    """쌀자루 쌓기(누운 자루 0.62 × 0.4 × 0.2, 층마다 엇갈림)"""
    ca, sa = math.cos(rot), math.sin(rot)
    for k in range(nz):
        for i in range(nx):
            for j in range(ny):
                lx, ly = (i - (nx - 1) / 2) * 0.62 + (0.1 if k % 2 else 0), (j - (ny - 1) / 2) * 0.41
                s = H.pillow('sack', (0.6, 0.39, 0.2), (x + lx * ca - ly * sa, y + lx * sa + ly * ca, z + 0.1 + k * 0.2), 0.3, 0.6, m['sack'], rot=(0, 0, rot), level=1)
                out.append(s)
                B(out, 'sack_band', (0.1, 0.392, 0.15), (x + (lx - 0.05) * ca - ly * sa, y + (lx - 0.05) * sa + ly * ca, z + 0.1 + k * 0.2), m['sack_g'], rot=(0, 0, rot))


def table(m, out, x0, x1, y0, y1, h, top='wood', legs='ss_dk'):
    """좌판(윗판 + 다리 넷 + 가로대)"""
    xc, yc = (x0 + x1) / 2, (y0 + y1) / 2
    B(out, 'tbl', (abs(x1 - x0), abs(y1 - y0), 0.04), (xc, yc, h - 0.02), m[top], uv=1.2 if top in ('wood', 'ply') else None)
    for xx in (min(x0, x1) + 0.05, max(x0, x1) - 0.05):
        for yy in (min(y0, y1) + 0.05, max(y0, y1) - 0.05):
            B(out, 'leg', (0.04, 0.04, h - 0.04), (xx, yy, (h - 0.04) / 2), m[legs])
    B(out, 'rail', (0.03, abs(y1 - y0) - 0.1, 0.03), (min(x0, x1) + 0.05, yc, 0.25), m[legs])
    B(out, 'rail', (0.03, abs(y1 - y0) - 0.1, 0.03), (max(x0, x1) - 0.05, yc, 0.25), m[legs])


def rack(m, out, x0, x1, y0, y1, levels, top_h):
    """쇠 선반(층 levels 개, 맨 윗판 = top_h)"""
    xc, yc = (x0 + x1) / 2, (y0 + y1) / 2
    for k in range(levels):
        z = top_h * (k + 1) / levels
        B(out, 'shelf', (abs(x1 - x0), abs(y1 - y0), 0.03), (xc, yc, z - 0.015), m['ss'])
    for xx in (min(x0, x1) + 0.02, max(x0, x1) - 0.02):
        for yy in (min(y0, y1) + 0.02, max(y0, y1) - 0.02):
            B(out, 'post', (0.035, 0.035, top_h), (xx, yy, top_h / 2), m['ss_dk'])

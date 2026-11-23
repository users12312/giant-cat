# 큰 물건(계획 v4 B '물건·부수기'): 의자 넷·식탁·노트북·마우스·빨래 바구니·로봇청소기·캣타워·책장·TV(거실장 위 스탠드형)·플로어 스탠드·냉장고 문.
# house_props.py 가 불러 같은 house-props.glb 로 내보냄. 구운 방과 같은 모양·색·질감이 되게 house_kitchen.py · house_more.py 의 함수를 그대로 불러 짓는다
#  (그쪽 숫자가 바뀌면 여기도 같이 바뀜). TV·스탠드·냉장고 속은 여기서 새로 만듦(상표·글자 없음).
# 물체 원점 = 바닥(받침) 가운데 · 회전 없음(three 에서 lab/house/catBigItems.ts 의 자리·방향으로 놓음). 냉장고 문 원점 = 경첩 축 아래 끝.
# 깨지는 화면(TV·노트북)은 'p_<id>_screen'(온전한 화면) + 'p_<id>_s<n>'(미리 쪼갠 유리 조각, 화면 자리 그대로).
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
import house_lib as H
from house_lib import rbox, lathe, mat
import house_room as R
import house_kitchen as K
import house_more as MO


def _apply(ob):
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return ob


def place(obs, name, origin, mvc=None):
    """하나로 합치고(mvc 를 주면 재질 색 → 꼭짓점 색 한 재질) 원점을 origin(블렌더 좌표)으로"""
    obs = [o for o in obs if o]
    for o in obs:
        _apply(o)
    ob = H.vc_join(obs, name, mvc) if mvc else (H.join(obs, name) if len(obs) > 1 else obs[0])
    _apply(ob)
    ob.data.transform(Matrix.Translation(-Vector(origin)))
    ob.location = (0, 0, 0)
    ob.name = name
    ob['prop'] = name
    print('BIG  %-16s tris %5d size %.3f %.3f %.3f' % (name, H.tris(ob), *ob.dimensions))
    return ob


def open_tube(name, r0, r1, z0, z1, seg, m):
    """뚜껑 없는 통(갓): 아래 반지름 r0 → 위 r1"""
    bm = bmesh.new()
    a = [bm.verts.new((r0 * math.cos(i * math.tau / seg), r0 * math.sin(i * math.tau / seg), z0)) for i in range(seg)]
    b = [bm.verts.new((r1 * math.cos(i * math.tau / seg), r1 * math.sin(i * math.tau / seg), z1)) for i in range(seg)]
    for i in range(seg):
        j = (i + 1) % seg
        bm.faces.new((a[i], a[j], b[j], b[i]))
    ob = H.mesh_from_bm(name, bm)
    H.setmat(ob, m)
    H.smooth(ob, 60)
    return ob


def voronoi(w, h, n, seed, inset=0.002):
    """가로 w·세로 h 직사각형(가운데 0)을 씨앗 n 개 보로노이 칸으로(볼록 다각형 목록). 칸마다 inset 만큼 안쪽으로 줄여 금이 보이게"""
    rnd = random.Random(seed)
    pts = [(rnd.uniform(-w / 2, w / 2), rnd.uniform(-h / 2, h / 2)) for _ in range(n)]
    cells = []
    for i, (sx, sy) in enumerate(pts):
        poly = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
        for j, (tx, ty) in enumerate(pts):
            if i == j: continue
            mx, my, nx, ny = (sx + tx) / 2, (sy + ty) / 2, tx - sx, ty - sy
            side = lambda p: (p[0] - mx) * nx + (p[1] - my) * ny  # <= 0 이면 내 칸 쪽
            out = []
            for k in range(len(poly)):
                a, b = poly[k], poly[(k + 1) % len(poly)]
                da, db = side(a), side(b)
                if da <= 0: out.append(a)
                if (da < 0) != (db < 0):
                    t = da / (da - db)
                    out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
            poly = out
            if len(poly) < 3: break
        if len(poly) < 3: continue
        cx, cy = sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly)
        size = max(math.hypot(p[0] - cx, p[1] - cy) for p in poly)
        k = max(0.3, 1 - inset / max(size, 1e-4))
        cells.append([(cx + (p[0] - cx) * k, cy + (p[1] - cy) * k) for p in poly])
    return cells


def shards(cells, name, th, m, mtx):
    """보로노이 칸 → 얇은 유리 조각(두께 th). 칸 좌표(u, v) = 화면 면 위(가로, 세로), 화면 앞쪽 법선 = -y. mtx = 화면 자리 변환"""
    out = []
    for i, poly in enumerate(cells):
        bm = bmesh.new()
        top = [bm.verts.new((u, -th / 2, v)) for (u, v) in poly]
        bot = [bm.verts.new((u, th / 2, v)) for (u, v) in poly]
        bm.faces.new(top)
        bm.faces.new(list(reversed(bot)))
        n = len(poly)
        for k in range(n):
            bm.faces.new((top[(k + 1) % n], top[k], bot[k], bot[(k + 1) % n]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ob = H.mesh_from_bm(f'{name}_s{i}', bm)
        ob.matrix_world = mtx
        H.setmat(ob, m)
        H.smooth(ob, 30)
        _apply(ob)
        ob['prop'] = ob.name
        out.append(ob)
    return out


def chair(m, mvc):
    """식탁 의자(house_kitchen.chair 그대로, 가운데 0·바라보는 쪽 +x): 오크 틀 + 천 방석 = 두 재질"""
    parts = K.chair(m, 0.0, 0.0, 0.0)
    oak = [o for o in parts if o.data.materials[0].name == 'oak']
    pad = [o for o in parts if o.data.materials[0].name != 'oak']
    for o in oak:
        H.box_uv(o, 0.9)
    a = place(oak + pad, 'p_chair', (0, 0, 0))
    return [a]


def table(m):
    """식탁 1400 × 800 × 720(오크 판 + 다리 넷, house_kitchen.dining 과 같은 숫자)"""
    t = K.TABLE
    cx, cy = (t['x0'] + t['x1']) / 2, (t['y0'] + t['y1']) / 2
    out = [rbox('table_top', (t['x1'] - t['x0'], t['y1'] - t['y0'], 0.03), (cx, cy, t['h'] - 0.015), 0.006, 2, m['oak'])]
    for lx in (t['x0'] + 0.06, t['x1'] - 0.06):
        for ly in (t['y0'] + 0.06, t['y1'] - 0.06):
            out.append(rbox('table_leg', (0.05, 0.05, t['h'] - 0.03), (lx, ly, (t['h'] - 0.03) / 2), 0.006, 2, m['oak']))
    for o in out:
        H.box_uv(o, 0.9)
    return [place(out, 'p_table', (cx, cy, 0))]


def laptop(m, mvc):
    """노트북(house_kitchen.laptop 그대로: 몸 + 화면) + 화면 조각 7 + 마우스(작은 물건, 원점 = 몸 가운데)"""
    lt, scr, mouse = K.laptop(m, mvc)
    lx, ly, z = K.LAPTOP['x'], K.LAPTOP['y'], K.TABLE['h']
    for o in (lt, scr, mouse):
        o.pop('house', None)
    body = place([lt], 'p_laptop', (lx, ly, z))
    th = math.radians(-16)
    hx, hz = lx - 0.1, z + 0.012
    lc = (hx - math.sin(-th) * 0.105, ly, hz + math.cos(th) * 0.105)
    sc = Vector((lc[0] + math.cos(th) * 0.0043, ly, lc[2] - math.sin(th) * 0.0043))
    screen = place([scr], 'p_laptop_screen', (lx, ly, z))
    # 조각: 화면 면(가로 = 블렌더 y, 세로 = 기울어진 z) — 칸 좌표 (u, v) → 화면 앞(+x 쪽, 사용자)
    mtx = Matrix.Translation(sc - Vector((lx, ly, z))) @ Matrix.Rotation(th, 4, 'Y') @ Matrix.Rotation(math.pi / 2, 4, 'Z')
    sh = shards(voronoi(0.283, 0.176, 9, 21, 0.0015), 'p_laptop', 0.0012, m['screen'], mtx)
    _apply(mouse)
    vs = [mouse.matrix_world @ v.co for v in mouse.data.vertices]
    c = Vector([(min(v[i] for v in vs) + max(v[i] for v in vs)) / 2 for i in range(3)])
    ms = place([mouse], 'p_mouse', c)
    return [body, screen, ms] + sh


def basket(m, mvc):
    """빨래 바구니(house_more.basket 그대로): 라탄 벽·테·바닥(질감) + 갠 빨래(꼭짓점 색)"""
    parts = MO.basket(m)
    weave = [o for o in parts if o.data.materials[0].name == 'weave']
    cloth = [o for o in parts if o.data.materials[0].name != 'weave']
    for o in weave:
        H.box_uv(o, 0.3)
    b = MO.BASKET
    org = ((b['x0'] + b['x1']) / 2, (b['y0'] + b['y1']) / 2, 0)
    return [place(weave, 'p_basket', org), place(cloth, 'p_basket_cloth', org, mvc)]


def robot(m, mvc):
    """로봇청소기(house_more.robot 의 몸만, 충전대는 구운 방에 남김)"""
    dock, (rb,) = MO.robot(m, mvc)
    for o in dock:
        bpy.data.objects.remove(o)
    rb.pop('house', None)
    r = MO.ROBOT
    return [place([rb], 'p_robot', (r['x'], r['y'], 0))]


def tower(m, mvc):
    """캣타워(house_more.cat_tower 그대로): 천 씌운 판(리넨) · 사이잘 기둥 · 끈과 방울(꼭짓점 색)"""
    parts = MO.cat_tower(m)
    by = {}
    for o in parts:
        by.setdefault(o.data.materials[0].name, []).append(o)
    for o in by.get('linen', []):
        H.box_uv(o, 0.5)
    for o in by.get('sisal', []):
        H.box_uv(o, 0.25)
    x0, x1, y0, y1 = MO.TOWER['base']
    org = ((x0 + x1) / 2, (y0 + y1) / 2, 0)
    toy = by.get('dark', []) + by.get('cushion', [])
    for o in by.get('cushion', []):
        H.setmat(o, mat('p_toyball', '#d98c6a', rough=0.8))
    return [place(by['linen'] + by['sisal'], 'p_tower', org), place(toy, 'p_tower_toy', org, mvc)]


def bookcase(m, mvc):
    """키 큰 책장(house_more.bookcase 그대로): 흰 판·책(꼭짓점 색 한 몸) + 맨 아래 라탄 바구니(질감)"""
    parts = MO.bookcase(m)
    weave = [o for o in parts if o.data.materials[0].name == 'weave']
    rest = [o for o in parts if o.data.materials[0].name != 'weave']
    for o in weave:
        H.box_uv(o, 0.3)
    b = MO.BOOKCASE
    org = ((b['x0'] + b['x1']) / 2, (b['y0'] + b['y1']) / 2, 0)
    return [place(rest, 'p_bookcase', org, mvc), place(weave, 'p_bookcase_bin', org)]


TV = dict(x=0.2, y=2.29, z=0.40, w=1.45, h=0.835, lift=0.105)   # 블렌더: 발 가운데 바닥(거실장 윗면) · 화면 크기 · 화면 아래 끝 높이(발 위)


def tv(m, mvc):
    """스탠드형 TV(65형, 거실장 위, 아트월 앞): 얇은 테 + 검은 유리 화면(따로) + 뒤 몸통 + 목 + 넓은 받침. 화면은 -y(방 쪽)를 봄"""
    t = TV
    x, y, z0 = t['x'], t['y'], t['z']
    zc = z0 + t['lift'] + t['h'] / 2
    bez = mat('p_tvbezel', '#1b1c1f', rough=0.4)
    back = mat('p_tvback', '#2c2d31', rough=0.55)
    foot = mat('p_tvfoot', '#3a3b3f', rough=0.3, metal=0.7)
    parts = [rbox('tv_frame', (t['w'], 0.03, t['h']), (x, y, zc), 0.004, 2, bez),
             rbox('tv_back', (0.95, 0.04, 0.52), (x, y + 0.033, zc - 0.08), 0.012, 3, back),
             rbox('tv_neck', (0.09, 0.03, t['lift'] + 0.06), (x, y + 0.012, z0 + 0.012 + (t['lift'] + 0.06) / 2), 0.008, 2, foot),
             rbox('tv_foot', (0.42, 0.16, 0.012), (x, y, z0 + 0.006), 0.005, 2, foot)]
    body = place(parts, 'p_tv', (x, y, z0), mvc)
    glass = mat('p_tvglass', '#07080a', rough=0.06)
    sw, sh = t['w'] - 0.02, t['h'] - 0.02
    scr = rbox('tv_screen', (sw, 0.002, sh), (x, y - 0.0155, zc), 0.0, 1, glass)
    screen = place([scr], 'p_tv_screen', (x, y, z0))
    mtx = Matrix.Translation(Vector((0, -0.0155, zc - z0)))
    sh_ = shards(voronoi(sw, sh, 22, 33, 0.003), 'p_tv', 0.003, glass, mtx)
    return [body, screen] + sh_


LAMP = dict(x=-1.75, y=-2.0, h=1.42, r=0.19)   # 블렌더: 소파 왼쪽 협탁 옆(three z 2.0) · 키 · 갓 반지름


def lamp(m, mvc):
    """플로어 스탠드(꺼짐): 무거운 둥근 받침(짙은 쇠) + 가는 기둥(청동) + 리넨 북 모양 갓(안쪽 흰 확산판)"""
    L = LAMP
    iron = mat('p_iron', '#34353a', rough=0.35, metal=0.7)
    bronze = mat('p_bronze', '#6b5641', rough=0.3, metal=0.8)
    shade = mat('p_shade', tex='linen.jpg', rough=0.95, sheen=0.3)
    metal = [lathe('lp_base', [(0.0, 0.0), (0.155, 0.0), (0.16, 0.006), (0.157, 0.02), (0.14, 0.026), (0.03, 0.03), (0.0, 0.03)], (0, 0, 0), 40, iron),
             lathe('lp_pole', [(0.0, 0.03), (0.011, 0.03), (0.011, L['h'] - 0.2), (0.0, L['h'] - 0.2)], (0, 0, 0), 12, bronze),
             lathe('lp_sock', [(0.0, L['h'] - 0.2), (0.018, L['h'] - 0.2), (0.018, L['h'] - 0.14), (0.0, L['h'] - 0.14)], (0, 0, 0), 16, bronze)]
    for a in range(3):  # 갓 위 테를 잡는 살 셋
        ang = a * math.tau / 3
        rx, ry = math.cos(ang) * (L['r'] - 0.025) / 2, math.sin(ang) * (L['r'] - 0.025) / 2
        rod = rbox('lp_rod', (L['r'] - 0.02, 0.005, 0.005), (rx, ry, L['h'] - 0.015), 0.0, 1, bronze, rot=(0, 0, ang))
        metal.append(rod)
    sh = open_tube('lp_shade', L['r'], L['r'] - 0.012, L['h'] - 0.29, L['h'], 40, shade)
    md = sh.modifiers.new('sol', 'SOLIDIFY'); md.thickness = 0.004; md.offset = -1  # 안쪽도 보이게 두께
    H.apply_mods(sh)
    H.box_uv(sh, 0.5)
    diff = lathe('lp_diff', [(0.0, L['h'] - 0.285), (L['r'] - 0.006, L['h'] - 0.285), (L['r'] - 0.006, L['h'] - 0.283), (0.0, L['h'] - 0.283)], (0, 0, 0), 40,
                 mat('p_diffuser', '#f6efe2', rough=0.7))
    for o in metal + [sh, diff]:
        o.location.x += L['x']; o.location.y += L['y']
    org = (L['x'], L['y'], 0)
    return [place(metal + [diff], 'p_lamp', org, mvc), place([sh], 'p_lamp_shade', org)]


def fridge(m, mvc):
    """냉장고 오른쪽 위 문(경첩 = 바깥 모서리, 앞으로 열림) + 문 안쪽 칸·병 + 냉장실 속(흰 벽·유리 선반·먹을 것, 불 켜진 듯 밝게)"""
    f = K.FRIDGE
    fx = f['x0']
    yc = (f['y0'] + f['y1']) / 2
    hw = (f['y1'] - f['y0']) / 2 - 0.003
    z0, z1 = 0.86, f['h'] - 0.005
    dy = yc + (hw / 2 + 0.003)
    hinge = (fx, f['y1'], z0)
    liner = mat('p_liner', '#f4f6f6', rough=0.4)
    door = [rbox('fd_door', (0.04, hw - 0.002, z1 - z0), (fx + 0.02, dy, (z0 + z1) / 2), 0.006, 2, m['fridge']),
            rbox('fd_grip', (0.008, 0.012, (z1 - z0) * 0.8), (fx - 0.001, yc + 0.012, (z0 + z1) / 2), 0.0, 1, m['gap']),
            rbox('fd_in', (0.012, hw - 0.04, z1 - z0 - 0.04), (fx + 0.046, dy, (z0 + z1) / 2), 0.008, 2, liner)]
    rnd = random.Random(4)
    cols = ['#e9e3d4', '#c7503f', '#6f8a4a', '#e0b44a', '#ffffff', '#8fb0c8']
    for zb in (z0 + 0.18, z0 + 0.52):  # 문 칸 둘 + 병
        door.append(rbox('fd_bin', (0.07, hw - 0.06, 0.012), (fx + 0.085, dy, zb), 0.004, 1, liner))
        door.append(rbox('fd_lip', (0.006, hw - 0.06, 0.06), (fx + 0.118, dy, zb + 0.03), 0.003, 1, mat('p_bin', '#dfe7ea', rough=0.15)))
        yy = dy - hw / 2 + 0.06
        while yy < dy + hw / 2 - 0.06:
            r = rnd.uniform(0.022, 0.034); hh = rnd.uniform(0.12, 0.22)
            door.append(lathe('fd_bottle', [(0, 0), (r, 0), (r, hh * 0.7), (r * 0.45, hh * 0.85), (r * 0.4, hh), (0, hh)], (fx + 0.085, yy + r, zb + 0.006), 14,
                              mat('p_b' + str(len(door)), rnd.choice(cols), rough=0.3)))
            yy += r * 2 + 0.008
    dr = place(door, 'p_fdoor', hinge, mvc)
    # 냉장실 속: 앞면(x = fx + 0.04)부터 깊이 0.72, 위 칸 전체 폭(왼쪽 문 뒤까지), 아래 칸 자리는 어둡게(문 틈으로만 보임)
    ix0, ix1, iy0, iy1 = fx + 0.045, fx + 0.77, f['y0'] + 0.03, f['y1'] - 0.03
    inner = [rbox('fi_back', (0.02, iy1 - iy0, z1 - z0 - 0.04), (ix1, (iy0 + iy1) / 2, (z0 + z1) / 2), 0.0, 1, liner),
             rbox('fi_top', (ix1 - ix0, iy1 - iy0, 0.02), ((ix0 + ix1) / 2, (iy0 + iy1) / 2, z1 - 0.03), 0.0, 1, liner),
             rbox('fi_bot', (ix1 - ix0, iy1 - iy0, 0.02), ((ix0 + ix1) / 2, (iy0 + iy1) / 2, z0 + 0.01), 0.0, 1, liner),
             rbox('fi_l', (ix1 - ix0, 0.02, z1 - z0 - 0.04), ((ix0 + ix1) / 2, iy0, (z0 + z1) / 2), 0.0, 1, liner),
             rbox('fi_r', (ix1 - ix0, 0.02, z1 - z0 - 0.04), ((ix0 + ix1) / 2, iy1, (z0 + z1) / 2), 0.0, 1, liner),
             rbox('fi_low', (0.01, iy1 - iy0 + 0.06, 0.84), (fx + 0.06, (iy0 + iy1) / 2, 0.045 + 0.42), 0.0, 1, mat('p_lowin', '#2e2f31', rough=0.8))]
    shelf = mat('p_shelfglass', '#dfe9ec', rough=0.1)
    for zs in (z0 + 0.3, z0 + 0.6):
        inner.append(rbox('fi_shelf', (ix1 - ix0 - 0.11, iy1 - iy0 - 0.02, 0.008), ((ix0 + 0.09 + ix1) / 2, (iy0 + iy1) / 2, zs), 0.002, 1, shelf))  # 앞 9 cm 는 문 칸 자리
    food = [('box', (0.09, 0.07, 0.2), '#f2f0ea'), ('box', (0.16, 0.12, 0.07), '#7fa86a'), ('jar', 0.045, '#d9a441'), ('jar', 0.05, '#c45a4a'),
            ('box', (0.12, 0.12, 0.09), '#e8dcc0'), ('jar', 0.04, '#e9e3d4'), ('box', (0.2, 0.14, 0.05), '#d4875a'), ('jar', 0.055, '#8fb0c8')]
    rnd = random.Random(9)
    for k, (kind, size, col) in enumerate(food):
        zs = (z0 + 0.012, z0 + 0.304, z0 + 0.604)[k % 3]
        px, py = fx + 0.2 + rnd.uniform(0, 0.3), iy1 - 0.08 - (k * 0.137) % 0.36  # 주로 열리는 문 쪽 절반에
        mm = mat('p_food' + str(k), col, rough=0.5)
        if kind == 'box':
            inner.append(rbox('fi_food', size, (px, py, zs + size[2] / 2), 0.006, 2, mm))
        else:
            inner.append(lathe('fi_food', [(0, 0), (size, 0), (size, size * 2.2), (size * 0.8, size * 2.4), (0, size * 2.4)], (px, py, zs), 16, mm))
    fi = place(inner, 'p_fridge_in', hinge, mvc)
    return [dr, fi]


def build():
    """큰 물건 전부(three 쪽 이름 = p_<id>). house_props.build 가 부름. 재질 표 = 구운 방과 같은 것(house_room.M + 주방·그 밖의 가구 재질)"""
    m = R.M()
    m.update(dict(
        lt_alu=H.mat('lt_alu', '#c3c5c8', rough=0.35, metal=0.6), lt_key=H.mat('lt_key', '#2b2c2f', rough=0.5), lt_pad=H.mat('lt_pad', '#b2b4b7', rough=0.3),
        screen=H.mat('screen', '#e9eef3', rough=0.2),
        sisal=H.mat('sisal', tex='sisal.jpg', rough=1.0),
        towel1=H.mat('towel1', '#f3efe6', rough=1.0), towel2=H.mat('towel2', '#b9c7cf', rough=1.0), towel3=H.mat('towel3', '#e3d6c3', rough=1.0),
        rb_white=H.mat('rb_white', '#f2f2f0', rough=0.35), rb_dark=H.mat('rb_dark', '#3d3f43', rough=0.5),
        bkblue=H.mat('bkblue', '#6f8193', rough=0.8), bksand=H.mat('bksand', '#cdb88f', rough=0.8), bkbrown=H.mat('bkbrown', '#8a6c56', rough=0.8),
    ))
    mvc = H.mat_vc('p_bigvc', 0.5)
    out = chair(m, mvc) + table(m) + laptop(m, mvc) + basket(m, mvc) + robot(m, mvc) + tower(m, mvc) + bookcase(m, mvc) + tv(m, mvc) + lamp(m, mvc) + fridge(m, mvc)
    for img in bpy.data.images:  # 질감은 폰 받는 양을 줄이려고 512 로(가까이 봐도 천·라탄 결은 남음)
        if img.name.split('.')[0] in ('linen', 'weave', 'sisal') and img.size[0] > 512:
            img.scale(512, 512)
    print('TRIS big', sum(H.tris(o) for o in out))
    return out

# 거실 품질 견본: 방 껍데기 + 가구 + 소품 짓기(house_bake.py 가 부름). 블렌더 좌표(위 = +z, 안쪽 벽 = +y).
# 11-23: 32평(84㎡) LDK 로 넓힘 — 거실(x -2.7~2.7) 옆을 터서 식탁·주방(x 2.7~7.3, house_kitchen.py)·그 밖의 가구(house_more.py).
#  끝 벽(x = 7.3)에 주방 창(싱크 위). 전체 10.0 × 4.8 m, 천장 2.35.
# 한국 30평대 아파트 거실 한 구석: 아트월(포셀린 타일)·벽걸이 TV·낮은 거실장·스탠드 에어컨 / 왼쪽 = 확장 베란다 통창(4짝 미닫이, 얇은 커튼, 커튼 박스)
#  / 앞 = 패브릭 소파(집사 자리)·협탁(머그·리모컨) / 가운데 러그(고양이 자리, 오후 햇빛이 떨어짐) / 구석 화분.
# 큰 가구는 여기서 직접 만든다(둥근 모서리). 화분 잎만 Poly Haven 'Potted Plant 02'(CC0) 를 줄여 씀.
import bpy, math, os
from mathutils import Vector
import house_lib as H
from house_lib import rbox, pillow, lathe, quad, mat, tag, box_uv, plane_uv, BAKED, DYN, REF

# 방 크기(미터)
X0, X1, Y0, Y1, HT = -2.7, 7.3, -2.4, 2.4, 2.35
XL = 2.7                        # 거실 끝(옛 오른쪽 벽 자리, 지금은 트임)
WALL = 0.2                      # 벽 두께(창이 들어간 깊이)
WIN = dict(y0=-2.0, y1=1.95, z0=0.0, z1=2.15, x=X0 - 0.12)  # 창 구멍(왼쪽 벽) · 창살 면
WIN2 = dict(y0=0.15, y1=1.45, z0=1.05, z1=2.05, x=X1 + 0.1)   # 주방 창(끝 벽, 싱크 위 2짝 미닫이)
CB = 0.18                       # 커튼 박스 폭(천장 홈)
RUG = dict(x0=-0.95, x1=1.45, y0=-1.75, y1=-0.15, h=0.012)
CURTAIN_GAP = (-1.2, 0.55)       # 커튼이 걷힌 창 칸(y)
SOFA = dict(x0=-0.85, x1=1.55, y0=-2.33, y1=-1.43, leg=0.08)
BDOOR = dict(x0=5.62, x1=6.47, h=2.1)  # 11-28 안방 문 구멍(앞 벽, 로봇 충전대와 붙박이장 사이 — house_bed.py)


def M():
    """재질 표(색 3~5개: 크림 흰색 · 밝은 오크 · 그레이지 천 · 초록 · 테라코타 포인트)"""
    return dict(
        floor=mat('floor', tex='floor.jpg', rough=0.42),
        wall=mat('wall', tex='wall.jpg', rough=0.9),
        ceil=mat('ceiling', '#f3f1ec', rough=0.95),
        tile=mat('tile', tex='tile.jpg', rough=0.35),
        white=mat('white', '#eeebe5', rough=0.55),       # 걸레받이·몰딩·창틀·거실장 문
        oak=mat('oak', tex='oak.jpg', rough=0.5),
        linen=mat('linen', tex='linen.jpg', rough=0.95, sheen=0.3),
        cushion=mat('cushion', tex='cushion.jpg', rough=0.95, sheen=0.3),
        rug=mat('rug', tex='rug.jpg', rough=1.0, sheen=0.4),
        black=mat('black', '#121315', rough=0.25),        # TV
        dark=mat('dark', '#3a3b3e', rough=0.6),          # 사운드바·에어컨 띠
        ac=mat('ac', '#f4f3f0', rough=0.4),
        acgrey=mat('acgrey', '#a9adb2', rough=0.5),
        acgrill=mat('acgrill', tex='acgrill.jpg', rough=0.5),
        downlight=mat('downlight', '#cfcfcc', rough=0.4),
        plastic=mat('plastic', '#bfbdb8', rough=0.5),
        ceramic=mat('ceramic', '#ece6da', rough=0.3),
        book1=mat('book1', '#9aa58c', rough=0.8), book2=mat('book2', '#d9cbb1', rough=0.8), book3=mat('book3', '#b8714e', rough=0.8),
        soil=mat('soil', '#3b2c22', rough=1.0),
        mug=mat('mug', '#c9805a', rough=0.35),
        remote=mat('remote', '#2b2c2f', rough=0.45),
        curtain=mat('curtain', '#f6f3ee', rough=1.0),
        apt=mat('apt', tex='apt.jpg', rough=1.0),
        # 주방·식탁(11-23): 단색은 굽기 전에 팔레트 한 장으로 합쳐짐(house_lib.palettize)
        quartz=mat('quartz', tex='quartz.jpg', rough=0.3),   # 흰 엔지니어드 스톤 상판
        weave=mat('weave', tex='weave.jpg', rough=0.9),      # 라탄 빨래 바구니
        cab=mat('cab', '#efede8', rough=0.5),                # 무광 흰 주방 문
        fridge=mat('fridge', '#e6e2da', rough=0.45),         # 무광 베이지 화이트 냉장고 문
        gap=mat('gap', '#2e2f31', rough=0.6),                # 문 틈·손잡이 홈
        steel=mat('steel', '#b4b7ba', rough=0.3, metal=0.8),
        lamp=mat('lamp', '#fff6e6', rough=0.5),              # 켜진 주방등·식탁등(three 에서 빛 안 받는 밝은 면)
        shade=mat('shade', '#f4f2ee', rough=0.5),
        chairfab=mat('chairfab', '#cfc6b8', rough=0.95, sheen=0.3),
    )


def shell(m):
    """바닥·벽·천장(안쪽만 보이는 한 겹 면). 왼쪽 벽은 창 구멍을 두고 네 조각 + 창 둘레 속면"""
    out = []
    w = WIN
    out.append(box_uv(quad('floor', [(X0 - WALL, Y0, 0), (X1, Y0, 0), (X1, Y1, 0), (X0 - WALL, Y1, 0)], m['floor']), 1.6, rot90=True))
    # 천장 + 커튼 박스(창 쪽 천장 홈)
    out.append(quad('ceil', [(X0 + CB, Y0, HT), (X0 + CB, Y1, HT), (X1, Y1, HT), (X1, Y0, HT)], m['ceil']))
    out.append(quad('cbox_top', [(X0, Y0, HT + 0.12), (X0, Y1, HT + 0.12), (X0 + CB, Y1, HT + 0.12), (X0 + CB, Y0, HT + 0.12)], m['ceil']))
    out.append(quad('cbox_side', [(X0 + CB, Y0, HT), (X0 + CB, Y0, HT + 0.12), (X0 + CB, Y1, HT + 0.12), (X0 + CB, Y1, HT)], m['ceil']))
    WT = HT + 0.12
    walls = [
        # 11-27: 뒤 벽 x 2.95~3.85 = 복도 문 구멍(높이 2.1, house_kids.py) → 세 조각
        ('wall_back', [(2.95, Y1, 0), (X0, Y1, 0), (X0, Y1, WT), (2.95, Y1, WT)]),
        ('wall_back2', [(X1, Y1, 0), (3.85, Y1, 0), (3.85, Y1, WT), (X1, Y1, WT)]),
        ('wall_back3', [(3.85, Y1, 2.1), (2.95, Y1, 2.1), (2.95, Y1, WT), (3.85, Y1, WT)]),
        ('wall_front', [(X0, Y0, 0), (2.75, Y0, 0), (2.75, Y0, WT), (X0, Y0, WT)]),   # 11-24: x 2.75~4.10 는 현관으로 트임(house_entry.py)
        ('wall_front2', [(4.10, Y0, 0), (BDOOR['x0'], Y0, 0), (BDOOR['x0'], Y0, WT), (4.10, Y0, WT)]),   # 11-28: x 5.62~6.47 = 안방 문 구멍(높이 2.1)
        ('wall_front3', [(BDOOR['x1'], Y0, 0), (X1, Y0, 0), (X1, Y0, WT), (BDOOR['x1'], Y0, WT)]),
        ('wall_front4', [(BDOOR['x0'], Y0, BDOOR['h']), (BDOOR['x1'], Y0, BDOOR['h']), (BDOOR['x1'], Y0, WT), (BDOOR['x0'], Y0, WT)]),
        ('wall_left_a', [(X0, Y1, 0), (X0, w['y1'], 0), (X0, w['y1'], WT), (X0, Y1, WT)]),
        ('wall_left_b', [(X0, w['y0'], 0), (X0, Y0, 0), (X0, Y0, WT), (X0, w['y0'], WT)]),
        ('wall_left_c', [(X0, w['y1'], w['z1']), (X0, w['y0'], w['z1']), (X0, w['y0'], WT), (X0, w['y1'], WT)]),
        # 창 둘레 속면(위·양옆)
        ('reveal_top', [(X0 - WALL, w['y0'], w['z1']), (X0, w['y0'], w['z1']), (X0, w['y1'], w['z1']), (X0 - WALL, w['y1'], w['z1'])]),
        ('reveal_a', [(X0 - WALL, w['y1'], 0), (X0, w['y1'], 0), (X0, w['y1'], w['z1']), (X0 - WALL, w['y1'], w['z1'])]),
        ('reveal_b', [(X0, w['y0'], 0), (X0 - WALL, w['y0'], 0), (X0 - WALL, w['y0'], w['z1']), (X0, w['y0'], w['z1'])]),
    ]
    for n, pts in walls:
        if not n.startswith('reveal_') or n == 'reveal_top':
            pts = pts[::-1]  # 안쪽(방)을 앞면으로
        out.append(box_uv(quad(n, pts, m['wall']), 1.0))
    # 주방 끝 벽(x = X1, 방 쪽 = -x): 큰 포셀린 타일, 싱크 위 창 구멍 → 네 조각 + 창 둘레 속면(흰색)
    w2 = WIN2
    ends = [
        ('end_a', [(X1, Y0, 0), (X1, w2['y0'], 0), (X1, w2['y0'], WT), (X1, Y0, WT)]),
        ('end_b', [(X1, w2['y1'], 0), (X1, Y1, 0), (X1, Y1, WT), (X1, w2['y1'], WT)]),
        ('end_c', [(X1, w2['y0'], 0), (X1, w2['y1'], 0), (X1, w2['y1'], w2['z0']), (X1, w2['y0'], w2['z0'])]),
        ('end_d', [(X1, w2['y0'], w2['z1']), (X1, w2['y1'], w2['z1']), (X1, w2['y1'], WT), (X1, w2['y0'], WT)]),
        ('end_rt', [(X1, w2['y0'], w2['z1']), (X1 + WALL, w2['y0'], w2['z1']), (X1 + WALL, w2['y1'], w2['z1']), (X1, w2['y1'], w2['z1'])]),
        ('end_rb', [(X1, w2['y1'], w2['z0']), (X1 + WALL, w2['y1'], w2['z0']), (X1 + WALL, w2['y0'], w2['z0']), (X1, w2['y0'], w2['z0'])]),
        ('end_ra', [(X1, w2['y0'], w2['z0']), (X1 + WALL, w2['y0'], w2['z0']), (X1 + WALL, w2['y0'], w2['z1']), (X1, w2['y0'], w2['z1'])]),
        ('end_rc', [(X1 + WALL, w2['y1'], w2['z0']), (X1, w2['y1'], w2['z0']), (X1, w2['y1'], w2['z1']), (X1 + WALL, w2['y1'], w2['z1'])]),
    ]
    for n, pts in ends:
        pts = pts[::-1]  # 안쪽(방·창 구멍 안)을 앞면으로
        ob = quad(n, pts, m['white'] if n.startswith('end_r') else m['tile'])
        bpy.context.view_layer.update()
        if not n.startswith('end_r'):
            plane_uv(ob, (X1, Y0, 0), (0, 1.2, 0), (0, 0, 1.2))
        out.append(ob)
    # 걸레받이(흰색, 높이 8 cm) · 천장 몰딩은 생략(커튼 박스가 그 역할)
    bb = 0.08
    out += [rbox('base_back', (2.89 - X0, 0.015, bb), ((X0 + 2.89) / 2, Y1 - 0.0075, bb / 2), 0.004, 2, m['white']),
            rbox('base_back2', (4.3 - 3.91, 0.015, bb), ((3.91 + 4.3) / 2, Y1 - 0.0075, bb / 2), 0.004, 2, m['white']),
            rbox('base_front', (2.75 - X0, 0.015, bb), ((X0 + 2.75) / 2, Y0 + 0.0075, bb / 2), 0.004, 2, m['white']),
            rbox('base_front2', (BDOOR['x0'] - 0.06 - 4.10, 0.015, bb), ((4.10 + BDOOR['x0'] - 0.06) / 2, Y0 + 0.0075, bb / 2), 0.004, 2, m['white']),
            rbox('base_front3', (6.7 - BDOOR['x1'] - 0.06, 0.015, bb), ((BDOOR['x1'] + 0.06 + 6.7) / 2, Y0 + 0.0075, bb / 2), 0.004, 2, m['white'])]
    return out


def art_wall(m):
    """아트월: 포셀린 타일 판(바닥~천장, 2 cm 도드라짐) + 벽걸이 TV + 사운드바"""
    out = []
    ax0, ax1 = -1.6, 2.0
    t = rbox('artwall', (ax1 - ax0, 0.025, HT + 0.12), ((ax0 + ax1) / 2, Y1 - 0.0125, (HT + 0.12) / 2), 0.006, 2, m['tile'])
    bpy.context.view_layer.update()
    # 타일 그림 한 장 = 1.2 m × 1.2 m(타일 두 장), 가로 줄눈이 바닥에서 시작
    plane_uv(t, (ax0, 0, 0), (1.2, 0, 0), (0, 0, 1.2))
    out.append(t)
    tv_z = 1.2
    out.append(rbox('tv', (1.45, 0.03, 0.835), (0.2, Y1 - 0.025 - 0.03, tv_z), 0.006, 2, m['black']))
    out.append(rbox('soundbar', (0.9, 0.09, 0.065), (0.2, Y1 - 0.24, 0.40 + 0.0325), 0.02, 3, m['dark']))
    return out


def tv_stand(m):
    """낮은 거실장: 오크 몸통 + 흰 문 4짝(밀어 여는 문, 2 mm 틈) + 들어간 받침 · 위에 책·꽃병"""
    out = []
    x0, x1, d, h = -0.95, 1.35, 0.4, 0.40
    yb = Y1 - 0.015
    yc = yb - d / 2
    out.append(rbox('stand_plinth', (x1 - x0 - 0.1, d - 0.08, 0.06), ((x0 + x1) / 2, yc + 0.02, 0.03), 0.004, 1, m['dark']))
    out.append(rbox('stand_body', (x1 - x0, d, h - 0.06), ((x0 + x1) / 2, yc, 0.06 + (h - 0.06) / 2), 0.012, 3, m['oak']))
    n, gap = 4, 0.004
    dw = (x1 - x0 - 0.04 - gap * (n - 1)) / n
    for i in range(n):
        cx = x0 + 0.02 + dw / 2 + i * (dw + gap)
        out.append(rbox(f'stand_door{i}', (dw, 0.012, h - 0.06 - 0.05), (cx, yb - d - 0.004, 0.06 + (h - 0.06) / 2), 0.004, 2, m['white']))
    top = h
    # 책 세 권(눕혀 쌓음) + 꽃병
    bx, by = 1.0, yc + 0.03
    for i, (bw, bd, bh, mm, rz) in enumerate([(0.26, 0.19, 0.035, 'book1', 4), (0.24, 0.17, 0.03, 'book2', -6), (0.22, 0.16, 0.028, 'book3', 9)]):
        z = top + sum([0.035, 0.03, 0.028][:i]) + bh / 2
        out.append(rbox(f'book{i}', (bw, bd, bh), (bx, by, z), 0.004, 2, m[mm], rot=(0, 0, math.radians(rz))))
    vz = top + 0.035 + 0.03 + 0.028
    out.append(lathe('vase', [(0.0, 0), (0.045, 0), (0.06, 0.03), (0.062, 0.08), (0.045, 0.13), (0.02, 0.16), (0.022, 0.185), (0.0, 0.185)], (1.02, by, vz), 28, m['ceramic']))
    out.append(lathe('vase2', [(0.0, 0), (0.05, 0), (0.07, 0.05), (0.06, 0.12), (0.035, 0.15), (0.0, 0.15)], (-0.6, by, top), 28, m['ceramic']))
    return out


def aircon(m):
    """스탠드 에어컨(오른쪽 안 구석): 흰 둥근 몸통 + 작은 구멍이 촘촘한 앞판 + 작은 표시창"""
    out = []
    cx, cy, w, d, h = 2.3, Y1 - 0.2, 0.36, 0.3, 1.78
    out.append(rbox('ac_body', (w, d, h), (cx, cy, h / 2 + 0.01), 0.06, 4, m['ac']))
    fy = cy - d / 2
    # 앞판 위쪽 = 작은 구멍이 촘촘한 무풍 판(살짝 들어감) + 아래쪽 이음 줄
    g = rbox('ac_grill', (w - 0.07, 0.01, 0.62), (cx, fy - 0.001, 1.32), 0.02, 3, m['acgrill'])
    bpy.context.view_layer.update()
    plane_uv(g, (cx - (w - 0.07) / 2, fy, 1.01), (w - 0.07, 0, 0), (0, 0, 0.62))
    out.append(g)
    out.append(rbox('ac_line', (w - 0.03, 0.004, 0.006), (cx, fy - 0.001, 0.78), 0.002, 1, m['acgrey']))
    out.append(rbox('ac_display', (0.06, 0.006, 0.022), (cx, fy - 0.002, 0.93), 0.004, 2, m['dark']))
    return out


def window(m):
    """확장 베란다 통창: 바깥틀 + 4짝 미닫이(세로 문살) + 아래·위 레일. 유리는 three 에서 따로(굽기에선 빼서 빛이 그대로 들어오게)"""
    out = []
    w = WIN
    fx = w['x']
    span = w['y1'] - w['y0']
    fw = 0.06
    out.append(rbox('win_bottom', (0.14, span, 0.07), (fx, (w['y0'] + w['y1']) / 2, 0.035), 0.008, 2, m['white']))
    out.append(rbox('win_top', (0.14, span, 0.06), (fx, (w['y0'] + w['y1']) / 2, w['z1'] - 0.03), 0.008, 2, m['white']))
    out.append(rbox('win_side_a', (0.14, fw, w['z1']), (fx, w['y0'] + fw / 2, w['z1'] / 2), 0.008, 2, m['white']))
    out.append(rbox('win_side_b', (0.14, fw, w['z1']), (fx, w['y1'] - fw / 2, w['z1'] / 2), 0.008, 2, m['white']))
    for i in range(1, 4):
        y = w['y0'] + span * i / 4
        xo = 0.025 if i % 2 else -0.025
        out.append(rbox(f'win_mull{i}', (0.05, 0.085, w['z1'] - 0.12), (fx + xo, y, w['z1'] / 2), 0.008, 2, m['white']))
    # 창 앞 바닥 턱(실내 쪽 마감, 흰색)
    out.append(rbox('win_sill', (0.06, span, 0.02), (X0 - 0.03, (w['y0'] + w['y1']) / 2, 0.01), 0.005, 2, m['white']))
    return out


def sofa(m):
    """3인 패브릭 소파: 받침·팔걸이·등받이 틀 + 앉는 쿠션 2 + 등 쿠션 2 + 쿠션 2 + 오크 다리 4"""
    s = SOFA
    out = []
    L, cx = s['x1'] - s['x0'], (s['x0'] + s['x1']) / 2
    D, cy = s['y1'] - s['y0'], (s['y0'] + s['y1']) / 2
    lg = s['leg']
    out.append(rbox('sofa_base', (L - 0.02, D - 0.04, 0.18), (cx, cy, lg + 0.09), 0.035, 4, m['linen']))
    for sx in (s['x0'] + 0.1, s['x1'] - 0.1):
        out.append(rbox('sofa_arm', (0.2, D, 0.55), (sx, cy, lg + 0.275), 0.07, 5, m['linen']))
    out.append(rbox('sofa_back', (L - 0.36, 0.2, 0.72), (cx, s['y0'] + 0.1, lg + 0.36), 0.06, 5, m['linen']))
    inner = L - 0.4
    cw = inner / 2 - 0.01
    for i in range(2):
        x = s['x0'] + 0.2 + cw / 2 + i * (cw + 0.02)
        out.append(pillow(f'seat{i}', (cw, D - 0.24, 0.14), (x, s['y1'] - (D - 0.24) / 2 - 0.01, lg + 0.18 + 0.07), 0.15, 0.8, m['linen']))  # 윗면 ≈ 0.42 m
        out.append(pillow(f'backc{i}', (cw, 0.2, 0.46), (x, s['y0'] + 0.33, lg + 0.33 + 0.23), 0.3, 0.75, m['linen'], rot=(math.radians(12), 0, 0)))  # 위 ≈ 0.85 m
    out.append(pillow('pillow_a', (0.44, 0.13, 0.44), (s['x0'] + 0.36, s['y0'] + 0.52, 0.62), 0.35, 0.7, m['cushion'], rot=(math.radians(18), 0, math.radians(14))))
    out.append(pillow('pillow_b', (0.42, 0.13, 0.42), (s['x1'] - 0.36, s['y0'] + 0.52, 0.61), 0.35, 0.7, m['linen'], rot=(math.radians(16), 0, math.radians(-10))))
    for lx in (s['x0'] + 0.08, s['x1'] - 0.08):
        for ly in (s['y0'] + 0.08, s['y1'] - 0.08):
            out.append(lathe('sofa_leg', [(0.0, 0), (0.016, 0), (0.022, lg), (0.0, lg)], (lx, ly, 0), 16, m['oak']))
    return out


def rug(m):
    r = RUG
    ob = rbox('rug', (r['x1'] - r['x0'], r['y1'] - r['y0'], r['h']), ((r['x0'] + r['x1']) / 2, (r['y0'] + r['y1']) / 2, r['h'] / 2), 0.005, 2, m['rug'])
    bpy.context.view_layer.update()
    plane_uv(ob, (r['x0'], r['y0'], 0), (r['x1'] - r['x0'], 0, 0), (0, r['y1'] - r['y0'], 0))
    return [ob]


def side_table(m):
    """소파 왼쪽 원형 협탁(오크) — 위의 머그·리모컨은 움직이는 물체(dyn)"""
    cx, cy = -1.2, -1.95
    out = [lathe('table_top', [(0.0, 0.48), (0.225, 0.48), (0.23, 0.49), (0.225, 0.505), (0.0, 0.505)], (cx, cy, 0), 40, m['oak']),
           lathe('table_post', [(0.0, 0.015), (0.024, 0.015), (0.02, 0.48), (0.0, 0.48)], (cx, cy, 0), 16, m['oak']),
           lathe('table_foot', [(0.0, 0), (0.16, 0), (0.165, 0.008), (0.15, 0.016), (0.0, 0.016)], (cx, cy, 0), 40, m['oak'])]
    top = 0.505
    mug = lathe('mug', [(0.0, 0), (0.036, 0), (0.04, 0.006), (0.041, 0.09), (0.037, 0.09), (0.036, 0.012), (0.0, 0.012)], (cx + 0.07, cy + 0.04, top), 32, m['mug'])
    bpy.ops.mesh.primitive_torus_add(major_radius=0.026, minor_radius=0.0065, major_segments=20, minor_segments=8,
                                     location=(cx + 0.07 + 0.046, cy + 0.04, top + 0.048), rotation=(math.radians(90), 0, 0))
    hd = bpy.context.active_object; hd.name = 'mug_handle'; H.setmat(hd, m['mug']); H.smooth(hd, 180)
    hd.scale = (0.85, 1.0, 1.15)
    mug = H.join([mug, hd], 'mug')
    remote = rbox('remote', (0.048, 0.175, 0.018), (cx - 0.08, cy - 0.06, top + 0.009), 0.008, 3, m['remote'], rot=(0, 0, math.radians(-25)))
    for o in (mug, remote):
        tag(o, DYN)
    return out, [mug, remote]


def curtains(m):
    """얇은 커튼(속이 비치는 쉬폰) 두 묶음: 안쪽(y 0.55~1.93)과 바깥쪽(y -1.98~-1.2). 가운데만 걷혀 해가 듦. 주름 = 사인 물결"""
    out = []
    for name, ya, yb, amp, lam in (('curtain_a', CURTAIN_GAP[1], 1.93, 0.045, 0.16), ('curtain_b', -1.98, CURTAIN_GAP[0], 0.04, 0.15)):
        n, nz = 36, 4  # 주름 하나에 점 약 6개, 세로는 곧게 떨어지므로 4칸
        import bmesh
        bm = bmesh.new()
        grid = []
        for k in range(nz + 1):
            z = 0.015 + (HT + 0.1 - 0.015) * k / nz
            row = []
            for i in range(n + 1):
                y = ya + (yb - ya) * i / n
                x = X0 + 0.09 + amp * math.sin((y - ya) / lam * math.tau)
                row.append(bm.verts.new((x, y, z)))
            grid.append(row)
        for k in range(nz):
            for i in range(n):
                bm.faces.new((grid[k][i], grid[k][i + 1], grid[k + 1][i + 1], grid[k + 1][i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ob = H.mesh_from_bm(name, bm)
        H.setmat(ob, m['curtain']); H.smooth(ob, 180)
        tag(ob, 'curtain')
        out.append(ob)
    return out


def plant(m, leaves_path):
    """구석 화분: 크림색 도자기 화분(직접) + 흙 + 잎(Poly Haven Potted Plant 02, CC0 — 잎만 가져와 줄임)"""
    cx, cy = -2.2, 2.05
    pot = lathe('pot', [(0.0, 0.0), (0.15, 0.0), (0.17, 0.02), (0.205, 0.36), (0.212, 0.38), (0.19, 0.38), (0.19, 0.35), (0.0, 0.35)], (cx, cy, 0), 40, m['ceramic'])
    soil = lathe('soil', [(0.0, 0.35), (0.19, 0.35), (0.19, 0.352), (0.0, 0.352)], (cx, cy, 0), 32, m['soil'])
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=leaves_path)
    new = [o for o in bpy.data.objects if o not in before]
    leaves = None
    for o in new:
        if o.type == 'MESH' and 'leaves' in o.name:
            leaves = o
        else:
            bpy.data.objects.remove(o, do_unlink=True)
    leaves.parent = None
    s = 1.55
    leaves.scale = (s, s, s)
    bpy.context.view_layer.update()
    bb = [leaves.matrix_world @ Vector(c) for c in leaves.bound_box]
    minz = min(p.z for p in bb)
    mx = sum(p.x for p in bb) / 8; my = sum(p.y for p in bb) / 8
    leaves.location += Vector((cx - mx, cy - my, 0.33 - minz))
    bpy.context.view_layer.objects.active = leaves
    bpy.ops.object.select_all(action='DESELECT'); leaves.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    md = leaves.modifiers.new('dec', 'DECIMATE'); md.ratio = 0.24
    H.apply_mods(leaves)
    leaves.name = 'plant_leaves'
    for lm_ in leaves.data.materials:  # 거칠기 그림은 빼고 값 하나로(내보내기에서 합친 그림이 깨짐)
        nt = lm_.node_tree
        b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        for l in list(b.inputs['Roughness'].links) + list(b.inputs['Metallic'].links):
            nt.links.remove(l)
        b.inputs['Roughness'].default_value = 0.55
    tag(leaves, DYN)
    return [pot, soil], [leaves]


def outside(m):
    """창 밖: 맞은편 아파트 동(빛을 내는 그림 한 장 — three 에서도 같은 밝기)"""
    ob = quad('apt_far', [(-38, 30, -18), (-38, -30, -18), (-38, -30, 14), (-38, 30, 14)], m['apt'])
    plane_uv(ob, (-38, 30, -18), (0, -15, 0), (0, 0, 8))
    tag(ob, 'out')
    return ob


def ceiling_lights(m):
    """천장 매입등: 한국 아파트 거실처럼 셋씩 한 줄(꺼진 상태)"""
    out = []
    for (cx, cy) in ((-0.9, -0.6), (1.3, -0.6), (-0.9, 1.0), (1.3, 1.0), (3.2, -1.3), (5.6, -1.3)):
        for k in (-1, 0, 1):
            x = cx + k * 0.16
            out.append(lathe('dl_rim', [(0.0, HT - 0.004), (0.045, HT - 0.004), (0.045, HT), (0.0, HT)], (x, cy, 0), 20, m['white']))
            out.append(lathe('dl_in', [(0.0, HT - 0.006), (0.032, HT - 0.006), (0.032, HT - 0.004), (0.0, HT - 0.004)], (x, cy, 0), 20, m['downlight']))
    return out


def cable(name, pts, r, mm):
    """전선: 점들을 지나는 부드러운 관"""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    cu.bevel_depth = r; cu.bevel_resolution = 1; cu.resolution_u = 6
    ob = H.link(bpy.data.objects.new(name, cu))
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.ops.object.convert(target='MESH')
    ob = bpy.context.view_layer.objects.active
    H.setmat(ob, mm); H.smooth(ob, 180)
    return ob


def outlets(m):
    """콘센트(아트월 오른쪽 아래, 둥근 구멍 2개짜리 한국식) + 바닥 멀티탭 + 전선"""
    out = []
    yw = Y1 - 0.025
    ox, oz = 1.62, 0.28
    out.append(rbox('outlet', (0.075, 0.01, 0.12), (ox, yw - 0.005, oz), 0.006, 2, m['white']))
    for dz in (0.028, -0.028):
        ring = lathe('outlet_hole', [(0.0, 0), (0.018, 0), (0.018, 0.004), (0.0, 0.004)], (0, 0, 0), 20, m['plastic'])
        ring.rotation_euler = (math.radians(90), 0, 0); ring.location = (ox, yw - 0.008, oz + dz)
        out.append(ring)
    # 멀티탭: 거실장 오른쪽 끝 옆 바닥
    tx, ty = 1.55, Y1 - 0.42
    out.append(rbox('multitap', (0.3, 0.055, 0.038), (tx, ty, 0.019), 0.012, 3, m['white'], rot=(0, 0, math.radians(-8))))
    for k in range(4):
        s_ = lathe('tap_socket', [(0.0, 0), (0.017, 0), (0.017, 0.002), (0.0, 0.002)], (tx - 0.105 + k * 0.07, ty + (0.105 - k * 0.07) * math.tan(math.radians(8)), 0.038), 18, m['plastic'])
        out.append(s_)
    out.append(cable('cable_tap', [(tx + 0.16, ty - 0.01, 0.012), (tx + 0.26, ty + 0.12, 0.006), (ox + 0.02, yw - 0.05, 0.006), (ox, yw - 0.012, oz - 0.03)], 0.0035, m['white']))
    out.append(cable('cable_tv', [(tx - 0.16, ty + 0.03, 0.012), (tx - 0.3, ty + 0.12, 0.006), (1.36, Y1 - 0.12, 0.006), (1.2, Y1 - 0.06, 0.02)], 0.003, m['dark']))
    return out


def build(leaves_path):
    m = M()
    baked = []
    baked += shell(m)
    baked += art_wall(m)
    baked += tv_stand(m)
    baked += aircon(m)
    baked += ceiling_lights(m)
    baked += outlets(m)
    baked += window(m)
    baked += sofa(m)
    baked += rug(m)
    t, dyn = side_table(m)
    baked += t
    p, leaves = plant(m, leaves_path)
    baked += p
    dyn += leaves
    import house_kitchen as K, house_more as MO, house_entry as EN
    for mod in (K, MO, EN):
        b2, d2 = mod.build(m)
        baked += b2; dyn += d2
    for o in baked:
        tag(o, BAKED)
    # 질감 없는 재질도 UV 0 이 있어야 함(glTF 는 UV 0 → 바탕, UV 1 → 라이트맵): 질감 쓰는 것만 정식, 나머지는 상자 투영
    bpy.context.view_layer.update()
    for o in baked:
        if not o.data.uv_layers:
            box_uv(o, 1.0)
        elif o.data.uv_layers[0].name != 'UVMap':
            o.data.uv_layers[0].name = 'UVMap'
    for o in baked:
        if o.data.materials and o.data.materials[0].name in ('oak', 'linen', 'cushion', 'quartz', 'weave', 'sisal') and o.name not in ('rug',):
            box_uv(o, {'oak': 0.9, 'linen': 0.5, 'cushion': 0.35, 'quartz': 1.0, 'weave': 0.3, 'sisal': 0.25}[o.data.materials[0].name])
    cur = curtains(m)
    out = outside(m)
    return dict(baked=baked, dyn=dyn, curtains=cur, out=out, mats=m)

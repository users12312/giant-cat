# 골목 부품(alley_build.py 가 씀): 창(알루미늄 틀·짙은 유리·방범창 살) · 에어컨 실외기 · 가스관 · 고무 대야 화분 · 차(상표 없는 소형차) · 전봇대 · 전선 · 맨홀.
# 좌표는 골목 실제 크기(미터, 블렌더: 위 = +z, 골목 앞 = +y). 상표·간판·글자 없음.
import bpy, math, random
import house_lib as H
from house_lib import rbox, lathe, quad
import house_room as R


def window(m, out, x, y, z, w, h, face, grill=False):
    """벽 앞 창 하나: face = +1(벽이 -x 쪽, 창이 +x 를 봄) / -1. 틀은 벽에서 4 cm 나옴"""
    f = face
    out.append(rbox('win_frame', (0.05, w + 0.08, h + 0.08), (x + f * 0.02, y, z), 0.0, 1, m['alu']))
    out.append(rbox('win_glass', (0.01, w, h), (x + f * 0.046, y, z), 0.0, 1, m['glass']))
    out.append(rbox('win_mull', (0.03, 0.04, h), (x + f * 0.05, y, z), 0.0, 1, m['alu']))
    out.append(rbox('win_sill', (0.14, w + 0.16, 0.05), (x + f * 0.06, y, z - h / 2 - 0.06), 0.0, 1, m['concrete_c']))
    if grill:  # 방범창: 세로 살 다섯 + 가로 둘
        for k in range(5):
            yy = y - w / 2 + w * (k + 0.5) / 5
            out.append(rbox('win_bar', (0.02, 0.02, h + 0.04), (x + f * 0.1, yy, z), 0.0, 1, m['grill']))
        for zz in (z - h / 2 + 0.05, z + h / 2 - 0.05):
            out.append(rbox('win_bar', (0.02, w + 0.04, 0.025), (x + f * 0.1, y, zz), 0.0, 1, m['grill']))


def ac_unit(m, out, x, y, z, face):
    """에어컨 실외기(80 × 30 × 60 cm) + 받침 쇠 + 둥근 팬 망"""
    f = face
    out.append(rbox('ac_box', (0.3, 0.8, 0.6), (x + f * 0.2, y, z), 0.02, 1, m['ac_ext']))
    fan = lathe('ac_fan', [(0.0, 0), (0.22, 0), (0.22, 0.01), (0.0, 0.01)], (0, 0, 0), 20, m['ac_dark'])
    fan.rotation_euler = (0, math.radians(90 * f), 0); fan.location = (x + f * 0.35, y - 0.12, z)
    out.append(fan)
    out.append(rbox('ac_brk', (0.4, 0.04, 0.04), (x + f * 0.2, y - 0.3, z - 0.32), 0.0, 1, m['grill']))
    out.append(rbox('ac_brk', (0.4, 0.04, 0.04), (x + f * 0.2, y + 0.3, z - 0.32), 0.0, 1, m['grill']))


def pipe(m, out, pts, r=0.03, mm='gas'):
    """가스관(노란 관) 등: 점을 곧게 잇는 관(구간마다 상자로 — 삼각형 적게)"""
    for a, b in zip(pts, pts[1:]):
        c = [(a[i] + b[i]) / 2 for i in range(3)]
        L = math.dist(a, b)
        size = [r * 2, r * 2, r * 2]
        ax = max(range(3), key=lambda i: abs(b[i] - a[i]))
        size[ax] = L + r * 2
        out.append(rbox('pipe', tuple(size), tuple(c), r * 0.6, 1, m[mm]))


def basin_pot(m, out, x, y, rnd):
    """빨간 고무 대야 화분(지름 60 cm) + 흙 + 상추·고추 같은 잎 덩이"""
    out.append(lathe('basin', [(0.0, 0), (0.24, 0), (0.3, 0.22), (0.31, 0.25), (0.28, 0.25), (0.0, 0.2)], (x, y, 0), 24, m['basin']))
    for k in range(4):
        a = rnd.uniform(0, math.tau); rr = rnd.uniform(0.0, 0.14)
        leaf = H.ellipsoid('leafy', (rnd.uniform(0.12, 0.18), rnd.uniform(0.12, 0.18), rnd.uniform(0.12, 0.2)),
                           (x + math.cos(a) * rr, y + math.sin(a) * rr, 0.18), m['leaf'], seg=10, rings=6)
        out.append(leaf)


def car(m, out, x, y, yaw, body):
    """상표 없는 소형 해치백(길이 4.0 m·폭 1.75·높이 1.5): 아래 몸 + 위 지붕 칸(짙은 유리 띠) + 바퀴 넷 + 등"""
    ca, sa = math.cos(yaw), math.sin(yaw)
    P = lambda fx, fy, z: (x + fx * ca - fy * sa, y + fx * sa + fy * ca, z)
    rot = (0, 0, yaw)
    out.append(rbox('car_body', (4.0, 1.75, 0.62), P(0, 0, 0.56), 0.16, 2, m[body], rot=rot))
    out.append(rbox('car_glass', (2.3, 1.58, 0.5), P(-0.25, 0, 1.08), 0.14, 2, m['glass'], rot=rot))
    out.append(rbox('car_roof', (2.05, 1.5, 0.08), P(-0.3, 0, 1.36), 0.04, 1, m[body], rot=rot))
    for fx in (1.3, -1.3):
        for fy in (0.78, -0.78):
            w = lathe('car_wheel', [(0.0, -0.1), (0.3, -0.1), (0.32, 0.0), (0.3, 0.1), (0.0, 0.1)], (0, 0, 0), 16, m['tire'])
            w.rotation_euler = (math.radians(90), 0, yaw); w.location = P(fx, fy, 0.31)
            out.append(w)
    for fy in (0.62, -0.62):
        out.append(rbox('car_lamp', (0.06, 0.28, 0.1), P(2.0, fy, 0.7), 0.02, 1, m['lamp_w'], rot=rot))
        out.append(rbox('car_tail', (0.06, 0.24, 0.12), P(-2.0, fy, 0.78), 0.02, 1, m['tail'], rot=rot))


def pole(m, out, x, y, lamp=None, trans=False, mirror=False):
    """콘크리트 전봇대(높이 10.5 m, 아래 지름 36 → 위 22 cm) + 위 가름대(전기) + 아래 가름대(통신) + 애자. lamp = 가로등 팔 방향(+1/-1)"""
    out.append(lathe('pole', [(0.0, 0), (0.18, 0), (0.11, 10.5), (0.0, 10.5)], (x, y, 0), 14, m['pole']))
    out.append(rbox('pole_arm', (2.2, 0.12, 0.12), (x, y, 9.2), 0.01, 1, m['pole_arm']))
    out.append(rbox('pole_arm2', (1.2, 0.1, 0.1), (x, y, 7.8), 0.01, 1, m['pole_arm']))
    for dx in (-1.0, -0.45, 0.45, 1.0):
        out.append(lathe('insul', [(0.0, 9.26), (0.05, 9.26), (0.06, 9.32), (0.04, 9.4), (0.0, 9.42)], (x + dx, y, 0), 8, m['insul']))
    if trans:  # 변압기 통
        out.append(lathe('trans', [(0.0, 6.6), (0.3, 6.6), (0.3, 7.5), (0.26, 7.56), (0.0, 7.56)], (x + 0.42, y, 0), 16, m['trans']))
    if lamp:   # 가로등: 굽은 팔 + 납작한 등
        s = lamp
        out.append(R.cable('lamp_arm', [(x, y, 7.2), (x + s * 0.6, y, 7.55), (x + s * 1.3, y, 7.6)], 0.04, m['pole_arm']))
        out.append(rbox('lamp_head', (0.5, 0.22, 0.1), (x + s * 1.45, y, 7.55), 0.03, 2, m['lamp_head']))
    if mirror:  # 볼록 거울(주황 테)
        mi = lathe('mirror', [(0.0, 0.0), (0.4, 0.0), (0.42, 0.05), (0.0, 0.12)], (0, 0, 0), 24, m['mirror'])
        mi.rotation_euler = (math.radians(90), 0, math.radians(200)); mi.location = (x, y - 0.25, 3.0)
        out.append(mi)
        out.append(lathe('mirror_rim', [(0.4, -0.01), (0.45, -0.01), (0.45, 0.06), (0.4, 0.06)], (0, 0, 0), 24, m['mirror_rim']))
        out[-1].rotation_euler = (math.radians(90), 0, math.radians(200)); out[-1].location = (x, y - 0.25, 3.0)
    return [(x - 1.0, y, 9.42), (x - 0.45, y, 9.42), (x + 0.45, y, 9.42), (x + 1.0, y, 9.42)], [(x + dx, y, 7.86) for dx in (-0.5, -0.2, 0.2, 0.5)]


def tube(name, pts, r, mm, sides=4):
    """꺾은선 관(전선용, 단면 네모 — 삼각형 적게): 점마다 단면 고리, 고리끼리 이음"""
    import bmesh
    from mathutils import Vector
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(pts):
        a = Vector(pts[max(0, i - 1)]); b = Vector(pts[min(len(pts) - 1, i + 1)])
        t = (b - a).normalized()
        u = t.cross(Vector((0, 0, 1)))
        if u.length < 1e-4: u = t.cross(Vector((1, 0, 0)))
        u.normalize(); v = t.cross(u)
        rings.append([bm.verts.new(Vector(p) + (u * math.cos(k / sides * math.tau) + v * math.sin(k / sides * math.tau)) * r) for k in range(sides)])
    for ra, rb in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((ra[k], ra[(k + 1) % sides], rb[(k + 1) % sides], rb[k]))
    ob = H.mesh_from_bm(name, bm)
    H.setmat(ob, mm)
    return ob


def wire(m, out, a, b, sag, r=0.012, n=10):
    """처진 전선(포물선): a → b, 가운데가 sag 만큼 처짐"""
    pts = []
    for i in range(n + 1):
        t = i / n
        pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t)))
    out.append(tube('wire', pts, r, m['wire']))


def coil(m, out, x, y, z, r=0.35, turns=3):
    """전봇대에 감아 둔 남는 통신선 뭉치(엉킨 전선)"""
    rnd = random.Random(int(x * 10 + y))
    for k in range(turns):
        pts = []
        for i in range(13):
            a = i / 12 * math.tau
            pts.append((x + math.cos(a) * (r + rnd.uniform(-0.05, 0.05)), y + 0.15 + math.sin(a) * 0.08, z + math.sin(a) * (r * 0.8) + k * 0.05))
        out.append(tube('coil', pts, 0.014, m['wire']))


def manhole(m, out, x, y):
    out.append(lathe('manhole', [(0.0, 0.0), (0.34, 0.0), (0.34, 0.012), (0.0, 0.012)], (x, y, 0), 28, m['iron']))
    out.append(lathe('manhole_rim', [(0.3, 0.012), (0.32, 0.012), (0.32, 0.016), (0.3, 0.016)], (x, y, 0), 28, m['grill']))

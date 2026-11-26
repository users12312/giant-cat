# 시장 1차 판 '고양이가 보는 시장 모양'(충돌 상자) 뽑기: market_build.py 로 같은 장면을 짓고(빛 굽기 없음) 물체마다 둘레 상자를 적는다.
# 결과 public/models/market-solids.json (three 좌표: x 같음, 위 = 블렌더 z, z = -블렌더 y) — lab/market/marketSolids.ts 가 읽어 HouseWorld 로 만든다.
#   boxes  = [이름, x0, x1, y0, y1, z0, z1]  좌판·얼음·냉장고·상자·자루·선반·간판·셔터 통·칸막이·평상·보 …(SOLID 이름만)
#   awns   = [앞면 x, 바깥 끝 x, z0, z1, 안쪽 높이, 바깥 높이]  기울어진 천막(three 에서 얇은 띠 여럿으로 나눠 디딜 수 있게)
#   shops  = [x0, x1, z0, z1, y0]  점포 덩어리: 닫힌 칸은 바닥부터(y0 0), 열린 칸은 안 천장(2.5)부터 위로 막힘
#   roofs  = [x0, x1, z0, z1, y0]  지붕(평지붕 = 처마 4.2 · 박공 채광 지붕 = 처마 → 용마루를 띠로 나눔): 그 높이부터 위로 막힘(카메라·머리)
# 사용: blender -b --python tools/blender/market_solids.py   (약 1분, 시장 모양을 고치면 다시)
import bpy, sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
import house_lib as H
import market_build as MB
import market_roof as RF
from market_parts import EAVE, OPEN_H

SOLID = {'tbl', 'ice', 'sink', 'fridge', 'bin', 'counter', 'counter_t', 'styro', 'shelf', 'post', 'pallet', 'crate', 'box', 'sack',
         'sbox', 'sign', 'part', 'pyeong', 'pyeong_rim', 'vend', 'ext', 'tie', 'rest', 'column', 'dock_box', 'basin_s', 'siru_s',
         'wshelf', 'dried', 'eave', 'jamb', 'gable'}
TOP = 20.0
flats, lanterns = [], []
_flat, _lantern = RF.flat, RF.lantern


def rec_flat(m, out, panels, x0, x1, y0, y1, z=EAVE, strip=None):
    flats.append((x0, x1, y0, y1, z))
    return _flat(m, out, panels, x0, x1, y0, y1, z, strip)


def rec_lantern(m, out, panels, glass, xa, xb, ya, yb, zr, **kw):
    lanterns.append((xa, xb, ya, yb, zr))
    return _lantern(m, out, panels, glass, xa, xb, ya, yb, zr, **kw)


RF.flat, RF.lantern = rec_flat, rec_lantern


def r4(v):
    return round(v, 4)


def box3(x0, x1, y0, y1, z0, z1):
    """블렌더 상자(x, y 바닥 · z 위) → three [x0, x1, y0, y1, z0, z1]"""
    return [r4(x0), r4(x1), r4(z0), r4(z1), r4(-y1), r4(-y0)]


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    parts = MB.build()
    bpy.context.view_layer.update()
    boxes, awns = [], []
    for o in parts['baked']:
        base = o.name.split('.')[0]
        if base not in SOLID and base != 'awn':
            continue
        mw = o.matrix_world
        pts = [mw @ v.co for v in o.data.vertices]
        if not pts:
            continue
        xs, ys, zs = [p.x for p in pts], [p.y for p in pts], [p.z for p in pts]
        if base == 'awn':   # 기울어진 천막 판: 높은 쪽 = 벽(앞면), 낮은 쪽 = 바깥 끝
            hi = max(pts, key=lambda p: p.z); lo = min(pts, key=lambda p: p.z)
            awns.append([r4(hi.x), r4(lo.x), r4(-max(ys)), r4(-min(ys)), r4(hi.z), r4(lo.z)])
            continue
        boxes.append([base] + box3(min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)))
    shops = []
    for (name, xf, f, d, cells) in MB.RUNS:
        xb = xf - f * d
        for (y0, y1, kind) in cells:
            closed = kind == 'x' or kind.startswith('X:')
            b = box3(min(xf, xb), max(xf, xb), y0, y1, 0.0 if closed else OPEN_H, TOP)
            shops.append([b[0], b[1], b[4], b[5], b[2]])
    roofs = []
    for (x0, x1, y0, y1, z) in flats:
        b = box3(x0, x1, y0, y1, z, TOP); roofs.append([b[0], b[1], b[4], b[5], b[2]])
    N = 10
    for (xa, xb, ya, yb, zr) in lanterns:   # 처마(xa·xb, EAVE) → 가운데(zr): 띠마다 낮은 쪽 끝 높이부터 막힘
        sp = xb - xa
        for i in range(N):
            a, b_ = xa + sp * i / N, xa + sp * (i + 1) / N
            d = min(abs(a - xa), abs(b_ - xa), abs(a - xb), abs(b_ - xb))
            z = EAVE + (zr - EAVE) * min(1.0, d / (sp / 2))
            bb = box3(a, b_, ya, yb, z, TOP); roofs.append([bb[0], bb[1], bb[4], bb[5], bb[2]])
    out = dict(boxes=boxes, awns=awns, shops=shops, roofs=roofs,
               bounds=dict(x0=MB.IN0, x1=MB.IN1, z0=-MB.N1, z1=-MB.S0, ceil=6.0),
               sky=dict(x0=MB.SKY[0], x1=MB.SKY[1], z0=-MB.SKY[3], z1=-MB.SKY[2]))
    path = os.path.join(H.ROOT, 'public', 'models', 'market-solids.json')
    with open(path, 'w', encoding='utf-8') as fh:
        json.dump(out, fh, separators=(',', ':'))
    print('SOLIDS boxes', len(boxes), 'awns', len(awns), 'shops', len(shops), 'roofs', len(roofs))


if __name__ == '__main__':
    main()

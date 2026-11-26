# 시장 끝 장면 세트 굽기: 시장 바깥(market_end_build) + 둘레 동네(market_end_town) → 끝 장면 카메라에서 안 보이는 면 지움 → 팔레트 →
# 라이트맵 UV(카메라에 가까울수록 촘촘히) → Cycles 빛 굽기(노을 기운 오후 해 + 하늘) → 내보내기. 거실·골목·시장과 같은 방식(house_bake 함수).
# 사용: blender -b --python tools/blender/market_end_bake.py -- [endlm=2048] [endsamples=512] [nobake=1]   (build_market.sh 가 부름)
# 결과: _원본모델/market/market-end.glb(gltfpack 전) · public/models/market-end-lm.webp · public/models/market-end-meta.json
#       meta = 라이트맵 범위 · 하늘·안개 색 · 전깃줄(three 가 선으로) · 먼 아파트 상자(three 가 안개 속 실루엣으로)
import bpy, bmesh, sys, os, math, json
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(__file__))
import house_lib as H
import house_bake as HB
import market_bake as MK
import market_end_build as EB
import market_end_town as ET

args = dict(a.split('=') for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
LM = int(args.get('endlm', 2048))
SAMPLES = int(args.get('endsamples', 512))
WORK = MK.WORK
# 빛: 서남서에서 낮게 드는 늦은 오후 해(노을 기운) + 푸른 하늘빛(그늘이 살짝 푸름)
SUN_EL, SUN_AZ = math.radians(21), math.radians(28)
SUN_COL = (1.0, 0.71, 0.47)
SUN_POW = 4.6
SKY_COL, SKY_POW = (0.56, 0.68, 0.95), 0.85
SKY = dict(top='#5b8fd0', hor='#f1d9bf')            # three 하늘 공(위 → 지평선)
FOG = dict(color='#e9dac9', near=60.0, far=420.0)  # 먼 동네·아파트가 노을빛 안개에 묻히게
# 끝 장면 카메라 자리(블렌더): 천창 가운데 둘레 반지름 6.2 m · 높이 7.4 m(rules houseMarket.end camBack·camUp) + 오르는 길 중간 + 빛 탐침
CX, CY = EB.CAM_C


def cams():
    pts = []
    for i in range(32):
        a = i / 32 * math.tau
        for (r, z) in ((6.2, 7.4), (5.4, 6.6), (7.0, 8.0), (4.0, 5.2)):
            pts.append((CX + math.cos(a) * r, CY + math.sin(a) * r, z))
    pts.append((CX, CY - 3.0, 9.0))
    return np.array(pts, np.float32)


CAMS = cams()


def sun_dir():
    return Vector((math.cos(SUN_EL) * math.cos(SUN_AZ), math.cos(SUN_EL) * math.sin(SUN_AZ), -math.sin(SUN_EL)))


def lights():
    sc = bpy.context.scene
    w = bpy.data.worlds.new('sky'); sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (*SKY_COL, 1); bg.inputs['Strength'].default_value = SKY_POW
    sl = bpy.data.lights.new('sun', 'SUN'); sl.energy = SUN_POW; sl.color = SUN_COL; sl.angle = math.radians(1.5)
    so = H.link(bpy.data.objects.new('sun', sl))
    so.rotation_mode = 'QUATERNION'
    so.rotation_quaternion = sun_dir().to_track_quat('-Z', 'Y')


# 이름별 배수: 창·창살·창턱·문·빨래처럼 작은 조각은 멀어도 칸을 더(안 그러면 둘레 벽의 어둠이 번져 얼룩)
LMK_NAME = dict(w_glass=3.0, w_sill=3.0, w_bar=2.0, door=2.5, cloth=2.0, ac=2.0, ac_fan=2.0, signband=1.5, shop_gl=1.5)


def mark(objs):
    """물체마다 번호(oid)와 라이트맵 배수(lmk): 끝 장면 카메라에 가까울수록 촘촘히(광장 지붕 ≈ 2.4배 · 먼 동네 0.12배)"""
    bpy.context.view_layer.update()
    for i, o in enumerate(objs):
        bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
        c = sum(bb, Vector()) / 8
        d = float(np.min(np.linalg.norm(CAMS - np.array(c[:], np.float32), axis=1)))
        k = min(2.4, max(0.12, 8.0 / max(d, 3.0)))
        base = o.name.split('.')[0]
        k *= LMK_NAME.get(base, 1.0)
        me = o.data
        a1 = me.attributes.new('oid', 'INT', 'FACE'); a2 = me.attributes.new('lmk', 'FLOAT', 'FACE')
        for j in range(len(me.polygons)):
            a1.data[j].value = i; a2.data[j].value = k


def cull(ob):
    """끝 장면 카메라 어디에서도 앞면이 안 보이는 면(건물 뒷면·바닥에 붙은 아랫면·먼 쪽 옆면)을 지움"""
    me = ob.data
    n = len(me.polygons)
    cen = np.empty(n * 3, np.float32); nor = np.empty(n * 3, np.float32)
    me.polygons.foreach_get('center', cen); me.polygons.foreach_get('normal', nor)
    cen = cen.reshape(n, 3); nor = nor.reshape(n, 3)
    keep = np.zeros(n, bool)
    for p in CAMS:
        v = p[None, :] - cen
        v /= np.linalg.norm(v, axis=1, keepdims=True) + 1e-6
        keep |= (v * nor).sum(1) > 0.01
    bm = bmesh.new(); bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    kill = [bm.faces[i] for i in np.nonzero(~keep)[0]]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(me); bm.free()
    print('CULL faces', n, '→', n - len(kill))


def T(v):
    return [round(v[0], 3), round(v[2], 3), round(-v[1], 3)]


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    HB.setup_cycles(SAMPLES)
    m = EB.M()
    out, wires = [], []
    EB.build_market(m, out)
    far = ET.build_town(m, out, wires)
    for o in out:
        if not o.data.uv_layers:
            EB.fuv(o, 1.0)
        elif o.data.uv_layers[0].name != 'UVMap':
            o.data.uv_layers[0].name = 'UVMap'
    lights()
    mark(out)
    ob = H.join(out, 'market_end')
    H.tag(ob, H.BAKED)
    cull(ob)
    tex0 = H.TEX
    H.TEX = os.path.join(WORK, 'tex_end'); os.makedirs(H.TEX, exist_ok=True)   # 팔레트 그림을 거실 pal.png 위에 덮어쓰지 않게
    npal = H.palettize([ob], keep=set())
    H.TEX = tex0
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.ops.object.material_slot_remove_unused()
    print('TRIS market_end', H.tris(ob), 'PALETTE', npal, 'MATS', [mm.name for mm in ob.data.materials], 'wires', len(wires), 'far', len(far))
    MK.lightmap_uv(ob)
    os.makedirs(WORK, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'market-end.blend'))
    if args.get('nobake'):
        rng = 1.0
    else:
        img = HB.bake(ob, LM)
        rng = HB.save_lightmap(img, 'market-end-lm')
    HB.export_glb([ob], os.path.join(WORK, 'market-end.glb'))
    meta = dict(
        lm=dict(file='/models/market-end-lm.webp', range=round(rng, 4), size=LM),
        sun=dict(dir=T(sun_dir()), color=list(SUN_COL)), sky=SKY, fog=FOG,
        wires=[T(a) + T(b) + [round(s, 3)] for (a, b, s) in wires],
        far=[[round(x, 1), round(-y, 1), l, d, h, round(r, 3)] for (x, y, l, d, h, r) in far],
    )
    with open(os.path.join(HB.PUB, 'market-end-meta.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, separators=(',', ':'))
    print('META wires', len(meta['wires']), 'far', len(meta['far']), 'range', rng)


if __name__ == '__main__':
    main()

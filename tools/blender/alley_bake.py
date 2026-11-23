# 골목 세트장 짓기 → 빛 굽기(Cycles, 집과 같은 해 방향) → 내보내기. 사용: sh tools/blender/build_alley.sh [lm=2048] [samples=256]
# 결과: _원본모델/house/alley.glb(gltfpack 전) · public/models/alley-lm.webp · public/models/alley-meta.json(three 가 읽음: 라이트맵 범위·키우는 배수·놓을 자리)
# 굽는 방식·저장은 house_bake.py 와 같은 함수(save_lightmap name='alley-lm'). 전선은 굽지 않는 따로 덩어리(alley_lines, 짙은 색 한 번에 그림).
import bpy, sys, os, math, json
sys.path.insert(0, os.path.dirname(__file__))
import house_lib as H
import house_bake as HB
import alley_build as A
import house_entry as E
import house_room as R

args = dict(a.split('=') for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
LM = int(args.get('lm', 2048))
SAMPLES = int(args.get('samples', 256))
SUN_POW = 4.2            # 바깥 해(집 안 굽기 6.5 보다 낮춤: 같은 노출에서 하얗게 타지 않게)
SKY_COL, SKY_POW = (0.62, 0.74, 0.95), 0.95


def lights():
    sc = bpy.context.scene
    w = bpy.data.worlds.new('sky'); sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (*SKY_COL, 1); bg.inputs['Strength'].default_value = SKY_POW
    sl = bpy.data.lights.new('sun', 'SUN'); sl.energy = SUN_POW; sl.color = HB.SUN_COL; sl.angle = math.radians(1.5)
    so = H.link(bpy.data.objects.new('sun', sl))
    so.rotation_mode = 'QUATERNION'
    d = HB.sun_dir()
    from mathutils import Vector
    so.rotation_quaternion = Vector((-d.x, -d.y, d.z)).to_track_quat('-Z', 'Y')  # 골목은 three 에서 180° 돌아 놓임(YAW) → 집 해와 같은 방향이 되게


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    HB.setup_cycles(SAMPLES)
    parts = A.build()
    lights()
    alley = H.join(parts['baked'], 'alley')
    H.tag(alley, H.BAKED)
    npal = H.palettize([alley], keep=set())
    bpy.context.view_layer.objects.active = alley
    bpy.ops.object.select_all(action='DESELECT'); alley.select_set(True)
    bpy.ops.object.material_slot_remove_unused()
    lines = H.join(parts['lines'], 'alley_lines')
    H.tag(lines, 'lines')
    print('TRIS alley', H.tris(alley), 'lines', H.tris(lines), 'PALETTE', npal, [m.name for m in alley.data.materials])
    HB.lightmap_uv(alley)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(H.WORK, 'alley.blend'))
    if args.get('nobake'):
        rng = 1.0
    else:
        img = HB.bake(alley, LM)
        rng = HB.save_lightmap(img, 'alley-lm')
    HB.export_glb([alley, lines], os.path.join(H.WORK, 'alley.glb'))
    d = E.DOOR
    meta = dict(lm=dict(file='/models/alley-lm.webp', range=round(rng, 4), size=LM), scale=A.SCALE, yaw=math.pi,  # 골목 +y(앞) = three +z(현관 밖)
                origin=[round((d['x0'] + d['x1']) / 2, 4), E.ENTRY['z'], -round(d['y'] - R.WALL, 4)],  # 골목 원점 = 현관문 바깥 문턱(three 좌표)
                length=A.LEN, road=A.ROAD, sky=dict(top='#5f95d6', horizon='#d9e6ef'))
    with open(os.path.join(HB.PUB, 'alley-meta.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    print('META', meta)


if __name__ == '__main__':
    main()

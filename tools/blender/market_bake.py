# 시장 짓기(market_build.py) → 빛(오후 해 + 하늘 + 반투명 지붕 판 + 매단 전구) → 라이트맵 UV → Cycles 빛 굽기(남·북 두 판) → 내보내기.
# 사용: blender -b --python tools/blender/market_bake.py -- [lm=2048] [samples=384] [cpu=1] [nobake=1]   (build_market.sh 가 부름)
# 결과: _원본모델/market/market.glb(gltfpack 전) · public/models/market-lm-s.webp · market-lm-n.webp · public/models/market-meta.json
# 굽는 방식·저장은 거실(house_bake.py)과 같은 함수: 디퓨즈(직접+간접, 색 뺌) → 잡티 제거 → 값/범위 를 sRGB 곡선으로 8비트. three 는 MeshBasic × lightMap.
# 움직이는 물건(market_props.py)은 놓을 자리마다 굽기 장면에 같이 놓아 바닥·좌판에 그늘이 구워지게 함(내보내지는 않음 — market-props.glb 가 따로).
import bpy, bmesh, sys, os, math, json
from mathutils import Vector
sys.path.insert(0, os.path.dirname(__file__))
import house_lib as H
import house_bake as HB
import market_build as MB
import market_props as MP

args = dict(a.split('=') for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
LM = int(args.get('lm', 2048))
SAMPLES = int(args.get('samples', 384))
WORK = MP.WORK
SPLIT_Y = 15.0             # 남 / 북 굽기 판 경계(블렌더 y)
# 빛 숫자(블렌더·three 같은 값). 해: 높이 55°, 남남서에서 북북동으로(오후) — 천창 빛이 광장 바닥에, 입구로 해가 듦
SUN_EL, SUN_AZ = math.radians(55), math.radians(60)
SUN_COL = (1.0, 0.8, 0.58)
SUN_POW = 4.6
SKY_COL, SKY_POW = (0.66, 0.77, 0.95), 0.9
PANEL_COL, PANEL_POW = (1.0, 0.95, 0.86), 1.5   # 반투명 지붕 판(햇빛·하늘빛이 판을 지나 퍼진 밝기)
BULB_COL, BULB_POW = (1.0, 0.72, 0.42), 28.0     # 매단 전구(W, 반지름 4 cm 점광)
EXPOSURE = 0.55
# 미리보기 시점: 고양이 자리(블렌더 좌표, 바닥 높이) · 바라보는 쪽(도, 0 = 북 +y, 90 = 동 +x)
SPOTS = {   # cam = 시점 덮어쓰기(지붕 밑 높은 곳에서 카메라가 지붕을 뚫지 않게)
    'entry': dict(pos=(11.5, 2.6, 0.0), yaw=0),
    'fish': dict(pos=(11.3, 8.0, 0.0), yaw=-100),
    'plaza': dict(pos=(14.5, 12.2, 4.0), yaw=185, cam=dict(dist=2.3, pitch=10)),
    'high': dict(pos=(10.0, 11.0, 2.25), yaw=-15, cam=dict(pitch=12)),
    'dock': dict(pos=(1.5, 6.5, 0.0), yaw=180),
    'grain': dict(pos=(12.0, 19.0, 0.0), yaw=45),
}


def T(v):
    return [round(v[0], 4), round(v[2], 4), round(-v[1], 4)]


def sun_dir():
    return Vector((math.cos(SUN_EL) * math.cos(SUN_AZ), math.cos(SUN_EL) * math.sin(SUN_AZ), -math.sin(SUN_EL)))


def emit_mat(name, col, power):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*col, 1); em.inputs['Strength'].default_value = power
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    return m


def lights(bulbs):
    sc = bpy.context.scene
    w = bpy.data.worlds.new('sky'); sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (*SKY_COL, 1); bg.inputs['Strength'].default_value = SKY_POW
    sl = bpy.data.lights.new('sun', 'SUN'); sl.energy = SUN_POW; sl.color = SUN_COL; sl.angle = math.radians(1.2)
    so = H.link(bpy.data.objects.new('sun', sl))
    so.rotation_mode = 'QUATERNION'
    so.rotation_quaternion = sun_dir().to_track_quat('-Z', 'Y')
    for i, (x, y, z) in enumerate(bulbs):
        l = bpy.data.lights.new('bulb%d' % i, 'POINT'); l.energy = BULB_POW; l.color = BULB_COL; l.shadow_soft_size = 0.04
        H.link(bpy.data.objects.new('bulb%d' % i, l)).location = (x, y, z - 0.07)


def place_props(props):
    """움직이는 물건을 굽기 장면에 놓음(같은 메시를 나눠 씀) — 그늘만 구우려고"""
    src = MP.build()
    objs = []
    for p in props:
        s = src[p['m']]
        o = s.copy(); bpy.context.scene.collection.objects.link(o)
        o.location = p['p']; o.rotation_euler = (0, 0, p['r'])
        objs.append(o)
    for s in src.values():
        s.hide_render = True; s.location = (0, 0, -50)
    return objs


def mark_small(objs):
    """물체마다 번호(oid)와 라이트맵 키움 배수(lmk) 를 면 속성으로: 겉넓이가 작은 것(공·생선·기호·그릇)은 라이트맵 칸을 더 받게"""
    bpy.context.view_layer.update()
    for i, o in enumerate(objs):
        me = o.data
        mw = o.matrix_world
        sc = abs(mw.determinant()) ** (2 / 3)
        area = sum(p.area for p in me.polygons) * sc
        k = min(4.0, max(1.0, math.sqrt(0.3 / max(area, 1e-4))))
        a1 = me.attributes.new('oid', 'INT', 'FACE'); a2 = me.attributes.new('lmk', 'FLOAT', 'FACE')
        for j in range(len(me.polygons)):
            a1.data[j].value = i; a2.data[j].value = k


def drop_hidden(ob):
    """바닥에 붙은 아랫면(바닥 높이에서 아래를 보는 면)은 안 보임 → 지움(라이트맵 칸 아낌, 검은 번짐 막기)"""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    kill = [f for f in bm.faces if f.normal.z < -0.7 and max(v.co.z for v in f.verts) < 0.004]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(ob.data); bm.free()
    print('DROP hidden faces', len(kill))


def lightmap_uv(ob):
    """거실 lightmap_uv 와 같되, 펴서 고르게 한 다음 작은 물체 조각을 lmk 배로 키우고 담음"""
    me = ob.data
    lm = me.uv_layers.get('LM') or me.uv_layers.new(name='LM')
    me.uv_layers.active = lm
    me.uv_layers['UVMap'].active_render = True
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    oid, lmk = me.attributes['oid'].data, me.attributes['lmk'].data
    groups = {}
    for p in me.polygons:
        if lmk[p.index].value > 1.01:
            groups.setdefault(oid[p.index].value, []).append(p)
    uv = me.uv_layers['LM'].data
    for ps in groups.values():
        k = lmk[ps[0].index].value
        li = [l for p in ps for l in p.loop_indices]
        c = sum((uv[l].uv for l in li), Vector((0, 0))) / len(li)
        for l in li:
            uv[l].uv = c + (uv[l].uv - c) * k
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(margin=0.0045, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    print('LMUV', ob.name, 'small objects scaled', len(groups))


def split(ob):
    """구운 덩어리 하나를 y = SPLIT_Y 로 잘라 남·북 둘로(라이트맵 두 장)"""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, SPLIT_Y, 0), plane_no=(0, 1, 0))
    bm.to_mesh(ob.data); bm.free()
    parts = []
    for name, keep_n in (('market_s', False), ('market_n', True)):
        o = ob.copy(); o.data = ob.data.copy(); o.name = name
        bpy.context.scene.collection.objects.link(o)
        bm = bmesh.new(); bm.from_mesh(o.data)
        kill = [f for f in bm.faces if (f.calc_center_median().y >= SPLIT_Y) != keep_n]
        bmesh.ops.delete(bm, geom=kill, context='FACES')
        bm.to_mesh(o.data); bm.free()
        H.tag(o, H.BAKED)
        parts.append(o)
    bpy.data.objects.remove(ob, do_unlink=True)
    return parts


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    HB.setup_cycles(SAMPLES)
    bpy.context.scene.view_settings.exposure = EXPOSURE
    parts = MB.build()
    for g in parts['glass']:
        g.hide_render = True                      # 천창 유리: 굽기 땐 없음(해가 곧게)
    lights(parts['lights'])
    occl = place_props(parts['props'])
    mark_small(parts['baked'])
    mk = H.join(parts['baked'], 'market')
    drop_hidden(mk)
    tex0 = H.TEX
    H.TEX = os.path.join(WORK, 'tex'); os.makedirs(H.TEX, exist_ok=True)   # 팔레트 그림을 거실 pal.png 위에 덮어쓰지 않게
    npal = H.palettize([mk], keep={'lamp'})
    H.TEX = tex0
    bpy.context.view_layer.objects.active = mk
    bpy.ops.object.select_all(action='DESELECT'); mk.select_set(True)
    bpy.ops.object.material_slot_remove_unused()
    halves = split(mk)
    pan = H.join(parts['panels'], 'market_panels'); H.tag(pan, 'panel')
    pan.data.materials.clear(); pan.data.materials.append(emit_mat('mk_panel', PANEL_COL, PANEL_POW))
    gl = H.join(parts['glass'], 'market_glass'); H.tag(gl, 'glass'); gl.hide_render = True
    lamp = bpy.data.materials.get('lamp')
    if lamp:
        b = lamp.node_tree.nodes.get('Principled BSDF')
        b.inputs['Emission Color'].default_value = (*BULB_COL, 1); b.inputs['Emission Strength'].default_value = 8.0
    print('PALETTE', npal, 'TRIS', [(o.name, H.tris(o)) for o in halves], 'panels', H.tris(pan), 'glass', H.tris(gl),
          'props', len(parts['props']), 'occluder tris', sum(H.tris(o) for o in occl), 'bulbs', len(parts['lights']))
    print('MATS', [mm.name for mm in halves[0].data.materials])
    for o in halves:
        lightmap_uv(o)
    os.makedirs(WORK, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'market.blend'))
    rngs = {}
    for o, key in zip(halves, ('s', 'n')):
        if args.get('nobake'):
            rngs[key] = 1.0
            continue
        img = HB.bake(o, LM)
        rngs[key] = HB.save_lightmap(img, 'market-lm-' + key)
        bpy.data.images.remove(img)
    HB.export_glb(halves + [pan, gl], os.path.join(WORK, 'market.glb'))
    write_meta(rngs, parts)


def write_meta(rngs, parts):
    d = sun_dir()
    meta = dict(
        lm={k: dict(file='/models/market-lm-%s.webp' % k, range=round(v, 4), size=LM) for k, v in rngs.items()},
        split=-SPLIT_Y, exposure=EXPOSURE,
        sun=dict(dir=T(d), color=list(SUN_COL), power=SUN_POW), sky=dict(color=list(SKY_COL), power=SKY_POW),
        panel=dict(color=list(PANEL_COL), power=PANEL_POW), bulb=dict(color=list(BULB_COL)),
        size=dict(x0=0, x1=MB.W, z0=-MB.D, z1=0, eave=MB.EAVE),
        sky_hole=dict(x0=MB.SKY[0], x1=MB.SKY[1], z0=-MB.SKY[3], z1=-MB.SKY[2], y=6.0),
        bulbs=[T(b) for b in parts['lights']],
        props=[dict(m=p['m'], p=T(p['p']), r=p['r'], **({'c': p['c']} if 'c' in p else {})) for p in parts['props']],
        spots={k: dict(pos=T(v['pos']), yaw=v['yaw'], **({'cam': v['cam']} if 'cam' in v else {})) for k, v in SPOTS.items()},
    )
    with open(os.path.join(HB.PUB, 'market-meta.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    print('META props', len(meta['props']), 'bulbs', len(meta['bulbs']))


if __name__ == '__main__':
    main()

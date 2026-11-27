# 거실 품질 견본: 방 짓기(house_room.py) → 빛(오후 해·하늘·창 포털) → 라이트맵 UV(두 번째 UV) → Cycles 로 빛 굽기 → 내보내기.
# 사용: blender -b --python tools/blender/house_bake.py -- [lm=3072] [samples=384]   (11-23 LDK: 방이 두 배 → 라이트맵 3072)
# 결과: _원본모델/house/house-room.glb(gltfpack 전) · public/models/house-lm.webp(구운 빛) · public/models/house-meta.json(빛·자리·시점 숫자, three 가 읽음)
#       _원본모델/house/house.blend(Cycles 참고 렌더 house_ref.py 가 씀)
# 구운 빛 = Cycles '디퓨즈(직접+간접, 색 뺌)' = 표면에 닿는 빛의 양. three 에서 바탕색 × 이 값 × 범위(R) 로 되살림.
# 라이트맵 저장: 값/R 을 sRGB 곡선으로 8비트에 담음(어두운 구석 계단 무늬 줄이기) → three 는 sRGB 로 읽고 lightMapIntensity = R·π.
import bpy, sys, os, math, json, time
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(__file__))
import house_lib as H
import house_room as R

args = dict(a.split('=') for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
LM = int(args.get('lm', 3072))
KLM = int(args.get('klm', 2048))    # 복도·아이방 라이트맵(11-27)
SLM = int(args.get('slm', 2048))    # 서재 라이트맵(11-28)
SAMPLES = int(args.get('samples', 384))
PUB = os.path.join(H.ROOT, 'public', 'models')
LEAVES = os.path.join(H.WORK, 'dl', 'plant2', 'potted_plant_02_1k.gltf')

# 빛 숫자(블렌더·three 같은 값). 해: 높이 33°, 창(-x)에서 방 안(+x)으로, 앞(-y)으로 20° 틀어짐 = 늦은 오후
SUN_EL, SUN_AZ = math.radians(33), math.radians(-20)
SUN_COL = (1.0, 0.74, 0.50)
SUN_POW = 6.5            # W/m² (블렌더 해 세기)
SKY_COL = (0.86, 0.86, 0.90)
SKY_POW = 0.36           # 방을 밝히는 하늘빛(구름 낀 오후 하늘처럼 거의 흰빛 — 그늘이 푸르게 식지 않음)
SKY_SEEN = 2.6           # 창으로 '보이는' 하늘 밝기(사진처럼 창이 환하게 날아감). 빛 계산에는 안 씀
APT_POW = 1.15           # 바깥 아파트 그림 밝기(빛 내는 면)
EXPOSURE = 0.45          # 노출(스톱). three toneMappingExposure = 2^EXPOSURE (색 변환은 Neutral — 사진 비교로 고름)
# 켜 둔 실내등(11-23 주방): 주방 천장 엣지등 · 식탁 펜던트 · 상부장 밑 간접등(W, 블렌더 면광). 바깥 해보다 약하게(실내 등 ≪ 햇빛)
LAMP_PANEL, LAMP_PEND, LAMP_LED = 18.0, 6.0, 4.0
LAMP_COL, PEND_COL = (1.0, 0.87, 0.72), (1.0, 0.78, 0.55)
LAMP_GLOW = 6.0          # 빛 나는 면(Cycles 방출 세기)
HALL_LAMP = 9.0          # 복도 천장등(켜 둠 — 창 없는 복도가 굴처럼 어둡지 않게, W)
DESK_LAMP = 4.0          # 서재 책상 스탠드(켜 둠 — 아빠 일하는 중, W)
STUDY_PCT = 99.0         # 서재 라이트맵 범위 백분위(스탠드 밑 빛 웅덩이는 조금 하얗게 날아감)
STUDY_LAMP = 14.0        # 서재 천장등(켜 둠 — 창이 북쪽이라 책장 쪽이 어둡지 않게, W)

# 놓을 자리(블렌더 좌표) — three 는 meta 에서 받음
CAT = dict(pos=(-0.42, -0.5, R.RUG['h']), face=(0.35, 1.0), length=0.62)
BUTLER = dict(pos=(0.78, -1.7, 0.0), face=(0.0, 1.0))
VIEWS = {  # pos·target 블렌더 좌표, vfov/hfov = 최소 세로·가로 시야(도)
    'eye': dict(pos=(0.05, 0.7, 0.2), target=(-0.1, -1.2, 0.38), vfov=44, hfov=68),
    'back': dict(pos=(-0.55, -1.38, 0.52), target=(-0.33, 0.7, 0.22), vfov=52, hfov=72),  # 낮은 3인칭(카메라 0.5 m)
    'room': dict(pos=(6.4, -8.6, 7.4), target=(2.3, 0.2, 0.4), vfov=36, hfov=62),
    'top': dict(pos=(2.3, -0.9, 14.5), target=(2.3, 0.0, 0.0), vfov=24, hfov=44),       # 위에서 내려다본 평면(천장 잘림)
    'kitchen': dict(pos=(2.2, -0.9, 0.12), target=(6.6, 1.0, 0.95), vfov=52, hfov=80),   # 고양이 눈높이로 주방
}


def T(v):
    """블렌더 좌표 → three 좌표"""
    return [round(v[0], 4), round(v[2], 4), round(-v[1], 4)]


def sun_dir():
    return Vector((math.cos(SUN_EL) * math.cos(SUN_AZ), math.cos(SUN_EL) * math.sin(SUN_AZ), -math.sin(SUN_EL)))


def setup_cycles(samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    if args.get('cpu'):  # 다른 일(게임)이 GPU 를 쓸 때: CPU 4 스레드만
        sc.cycles.device = 'CPU'
        sc.render.threads_mode = 'FIXED'; sc.render.threads = int(args.get('threads', 4))
        print('DEVICE CPU', sc.render.threads)
    else:
        gpu_setup(sc)
    sc.cycles.samples = samples
    sc.cycles.max_bounces = 10
    sc.cycles.diffuse_bounces = 6
    sc.cycles.glossy_bounces = 3
    sc.cycles.transmission_bounces = 6
    sc.cycles.transparent_max_bounces = 8
    sc.cycles.sample_clamp_indirect = 8.0
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.exposure = EXPOSURE


def gpu_setup(sc):
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for dev in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = dev
            prefs.get_devices()
            if any(d.type == dev for d in prefs.devices):
                break
        except TypeError:
            continue
    for d in prefs.devices:
        d.use = d.type != 'CPU'
    sc.cycles.device = 'GPU'
    print('DEVICE', prefs.compute_device_type, [d.name for d in prefs.devices if d.use])


def lights():
    sc = bpy.context.scene
    w = bpy.data.worlds.new('sky'); sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes['Background']
    bg.inputs['Color'].default_value = (*SKY_COL, 1); bg.inputs['Strength'].default_value = SKY_POW
    seen = nt.nodes.new('ShaderNodeBackground')
    seen.inputs['Color'].default_value = (0.86, 0.92, 1.0, 1); seen.inputs['Strength'].default_value = SKY_SEEN
    lp = nt.nodes.new('ShaderNodeLightPath'); mx = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(lp.outputs['Is Camera Ray'], mx.inputs['Fac'])
    nt.links.new(bg.outputs[0], mx.inputs[1]); nt.links.new(seen.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], nt.nodes['World Output'].inputs['Surface'])
    sl = bpy.data.lights.new('sun', 'SUN'); sl.energy = SUN_POW; sl.color = SUN_COL; sl.angle = math.radians(1.2)
    so = H.link(bpy.data.objects.new('sun', sl))
    so.rotation_mode = 'QUATERNION'
    so.rotation_quaternion = sun_dir().to_track_quat('-Z', 'Y')
    # 창 포털: 하늘빛이 창으로만 들어온다고 알려 줘서 굽기 잡티를 줄임
    w_ = R.WIN
    pl = bpy.data.lights.new('portal', 'AREA'); pl.shape = 'RECTANGLE'
    pl.size, pl.size_y = w_['z1'] - w_['z0'], w_['y1'] - w_['y0']
    pl.cycles.is_portal = True
    po = H.link(bpy.data.objects.new('portal', pl))
    po.location = (R.X0 - R.WALL - 0.01, (w_['y0'] + w_['y1']) / 2, (w_['z0'] + w_['z1']) / 2)
    po.rotation_euler = (0, math.radians(-90), 0)
    w2 = R.WIN2  # 주방 창 포털(끝 벽, 빛이 -x 로 들어옴)
    p2 = bpy.data.lights.new('portal2', 'AREA'); p2.shape = 'RECTANGLE'
    p2.size, p2.size_y = w2['z1'] - w2['z0'], w2['y1'] - w2['y0']
    p2.cycles.is_portal = True
    o2 = H.link(bpy.data.objects.new('portal2', p2))
    o2.location = (R.X1 + R.WALL + 0.01, (w2['y0'] + w2['y1']) / 2, (w2['z0'] + w2['z1']) / 2)
    o2.rotation_euler = (0, math.radians(90), 0)
    import house_kitchen as K
    def area(name, size, size_y, at, power, col, shape='RECTANGLE'):
        l = bpy.data.lights.new(name, 'AREA'); l.shape = shape; l.size = size; l.size_y = size_y
        l.energy = power; l.color = col
        o = H.link(bpy.data.objects.new(name, l)); o.location = at  # 기본 방향 = 아래(-z)
        return o
    q, p, u = K.PANEL, K.PENDANT, K.UPPER
    area('lamp_panel', q['w'] - 0.04, q['d'] - 0.04, (q['x'], q['y'], R.HT - 0.036), LAMP_PANEL, LAMP_COL)
    area('lamp_pend', p['r'] * 1.8, p['r'] * 1.8, (p['x'], p['y'], p['z'] + 0.004), LAMP_PEND, PEND_COL, 'DISK')
    area('lamp_led', u['x1'] - u['x0'] - 0.12, 0.03, ((u['x0'] + u['x1']) / 2, u['y0'] + 0.06, u['z0'] - 0.006), LAMP_LED, LAMP_COL)


def cycles_only_mats(m):
    """three 에서 따로 그리는 재질의 Cycles 모양: 커튼 = 비치는 천, 바깥 아파트 = 빛 내는 그림"""
    c = m['curtain']; nt = c.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    tl = nt.nodes.new('ShaderNodeBsdfTranslucent'); tl.inputs['Color'].default_value = (*H.lin('#f6f3ee'), 1)
    df = nt.nodes.new('ShaderNodeBsdfDiffuse'); df.inputs['Color'].default_value = (*H.lin('#f6f3ee'), 1)
    m1 = nt.nodes.new('ShaderNodeMixShader'); m1.inputs['Fac'].default_value = 0.45
    nt.links.new(df.outputs[0], m1.inputs[1]); nt.links.new(tl.outputs[0], m1.inputs[2])
    m2 = nt.nodes.new('ShaderNodeMixShader'); m2.inputs['Fac'].default_value = 0.42  # 0.42 만큼 불투명
    nt.links.new(tr.outputs[0], m2.inputs[1]); nt.links.new(m1.outputs[0], m2.inputs[2])
    nt.links.new(m2.outputs[0], out.inputs['Surface'])
    lm_ = m['lamp']; b = lm_.node_tree.nodes.get('Principled BSDF')  # 켜진 등 면: 빛 냄(굽는 빛엔 면광이 따로 있음)
    b.inputs['Emission Color'].default_value = (*LAMP_COL, 1); b.inputs['Emission Strength'].default_value = LAMP_GLOW
    a = m['apt']; nt = a.node_tree
    img = nt.nodes['albedo']
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Strength'].default_value = APT_POW
    nt.links.new(img.outputs['Color'], em.inputs['Color'])
    nt.links.new(em.outputs[0], nt.nodes['Material Output'].inputs['Surface'])


def lightmap_uv(ob):
    """두 번째 UV 'LM': 각도로 조각 나눔 → 조각 크기 고르게 → 한 장에 꽉 채워 담기"""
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
    bpy.ops.uv.pack_islands(margin=0.0035, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')


def bake(ob, size):
    img = bpy.data.images.new('lm_bake', size, size, float_buffer=True, alpha=False)
    nodes = []
    for m in ob.data.materials:
        nt = m.node_tree
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = img; n.name = 'lm_bake'
        nt.nodes.active = n
        nodes.append((nt, n))
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    sc = bpy.context.scene
    sc.render.bake.margin = 6
    sc.render.bake.margin_type = 'EXTEND'
    t0 = time.time()
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=6, use_clear=True)
    print('BAKED', size, 'in', round(time.time() - t0), 's')
    for nt, n in nodes:
        nt.nodes.remove(n)
    return img


def oidn(img, name='house-lm'):
    """굽기 잡티 지우기: Cycles 의 잡티 제거기(OpenImageDenoise)를 합성 노드로 구운 그림에 한 번 돌림"""
    sc = bpy.context.scene
    W = img.size[0]
    tree = bpy.data.node_groups.new('lm_denoise', 'CompositorNodeTree')
    sc.compositing_node_group = tree
    n_in = tree.nodes.new('CompositorNodeImage'); n_in.image = img
    dn = tree.nodes.new('CompositorNodeDenoise')
    dn.inputs['HDR'].default_value = True
    out = tree.nodes.new('NodeGroupOutput')
    tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    tree.links.new(n_in.outputs['Image'], dn.inputs['Image'])
    tree.links.new(dn.outputs['Image'], out.inputs[0])
    sc.render.resolution_x = sc.render.resolution_y = W
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'OPEN_EXR'
    sc.render.image_settings.color_management = 'FOLLOW_SCENE'
    path = os.path.join(H.WORK, name + '-denoised.exr')
    sc.render.filepath = path
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    sc.compositing_node_group = None
    r = bpy.data.images.load(path)
    px = np.empty(W * W * 4, np.float32); r.pixels.foreach_get(px)
    print('DENOISED in', round(time.time() - t0), 's')
    return px.reshape(W, W, 4)[..., :3].copy()


def save_lightmap(img, name='house-lm', pct=99.8):
    """name: 'house-lm'(집) · 'alley-lm'(골목, alley_bake.py) · pct = 범위로 쓸 밝기 백분위(서재는 스탠드 밑이 아주 밝아 낮춤 — 어두운 곳 계단 무늬 줄이기)"""
    W = img.size[0]
    a = oidn(img, name)
    a = np.maximum(a, 0)
    mx = a.max(axis=2)
    rng = float(np.percentile(mx[mx > 1e-5], pct)) * 1.15
    v = np.clip(a / rng, 0, 1)
    v = np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)
    out = bpy.data.images.new('lm_out', W, W, alpha=False)
    out.colorspace_settings.name = 'Non-Color'
    o = np.ones((W, W, 4), np.float32); o[..., :3] = v
    out.pixels.foreach_set(o.ravel())
    for fmt, ext, q in (('WEBP', 'webp', 92), ('PNG', 'png', 0)):
        sc = bpy.context.scene
        sc.render.image_settings.file_format = fmt
        if fmt == 'WEBP':
            sc.render.image_settings.quality = q
        sc.render.image_settings.color_mode = 'RGB'
        sc.render.image_settings.color_management = 'OVERRIDE'
        sc.render.image_settings.view_settings.view_transform = 'Standard'
        path = os.path.join(PUB if fmt == 'WEBP' else H.WORK, f'{name}.{ext}')
        out.save_render(path, scene=sc)
        print('SAVED', path, os.path.getsize(path))
    sc.render.image_settings.color_management = 'FOLLOW_SCENE'
    return rng


def sun_patch():
    """창 구멍을 해 방향으로 바닥(러그 높이)에 비춘 네 점(three 좌표) — three 의 그림자 받는 판"""
    d = sun_dir(); w = R.WIN
    zf = R.RUG['h'] + 0.002
    pts = []
    y0, y1 = R.CURTAIN_GAP  # 커튼이 걷힌 칸으로만 해가 곧게 듦
    for (y, z) in ((y0, w['z0'] + 0.07), (y1, w['z0'] + 0.07), (y1, w['z1'] - 0.06), (y0, w['z1'] - 0.06)):
        p = Vector((w['x'], y, z))
        t = (p.z - zf) / -d.z
        q = p + d * t
        pts.append(T((q.x, q.y, zf)))
    return pts


def export_glb(objs, path):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True,
                              export_texcoords=True, export_normals=True, export_materials='EXPORT',
                              export_image_format='WEBP', export_image_quality=88, export_yup=True,
                              export_animations=False, export_cameras=False, export_lights=False, export_extras=True)
    print('EXPORTED', path, os.path.getsize(path))


def main():
    if args.get('reexport'):  # 굽기 없이 질감만 바꿨을 때: 저장된 house.blend 를 열어 그림 다시 읽고 내보내기만
        bpy.ops.wm.open_mainfile(filepath=os.path.join(H.WORK, 'house.blend'))
        for im in bpy.data.images:
            if im.filepath:
                im.reload()
        objs = [o for o in bpy.data.objects if o.get('house') in (H.BAKED, H.DYN, 'curtain', 'out') and o.type == 'MESH']
        export_glb(objs, os.path.join(H.WORK, 'house-room.glb'))
        return
    if args.get('metaonly'):  # 굽기 없이 meta 만 다시(범위는 지난 값)
        old = json.load(open(os.path.join(PUB, 'house-meta.json'), encoding='utf-8'))
        write_meta(old['lm']['range'])
        return
    bpy.ops.wm.read_factory_settings(use_empty=True)
    setup_cycles(SAMPLES)
    parts = R.build(LEAVES)
    import house_kids as KD  # 11-27 복도·아이방: 같은 장면에서 굽고(빛이 문으로 오감) 라이트맵은 따로
    kd = KD.build(parts['mats'])
    import house_study as ST  # 11-28 서재: 같은 장면, 라이트맵 따로(문짝은 움직이는 물체 — 복도 굽기는 닫고, 서재 굽기는 열고)
    sd = ST.build(parts['mats'])
    lights()
    kids_lights(KD)
    study_lights(ST)
    import house_entry as EN  # 현관 센서등(켜짐): 작은 원판 빛
    sl = bpy.data.lights.new('lamp_sensor', 'AREA'); sl.shape = 'DISK'; sl.size = 0.16; sl.energy = 3.0; sl.color = LAMP_COL
    H.link(bpy.data.objects.new('lamp_sensor', sl)).location = (EN.SENSOR[0], EN.SENSOR[1], R.HT - 0.045)
    room = H.join(parts['baked'], 'room')
    H.tag(room, H.BAKED)
    kroom = H.join(kd['hall'] + kd['kids'], 'kidsroom')
    H.tag(kroom, H.BAKED)
    sroom = H.join(sd['study'], 'study')
    H.tag(sroom, H.BAKED)
    leaf = sd['door']
    npal = H.palettize([room, kroom, sroom], keep={'black', 'lamp'})  # 단색 재질 → 팔레트 한 장(그리기 횟수 줄이기, 거실·아이방·서재 같은 그림)
    for ob in (room, kroom, sroom):
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
        bpy.ops.object.material_slot_remove_unused()
    print('PALETTE', npal, 'colors · room materials', [mm.name for mm in room.data.materials], 'kids', [mm.name for mm in kroom.data.materials])
    print('TRIS study', H.tris(sroom), 'door', H.tris(leaf))
    print('TRIS room', H.tris(room), 'kids+hall', H.tris(kroom), 'dyn', [(o.name, H.tris(o)) for o in parts['dyn']], 'curtains', sum(H.tris(o) for o in parts['curtains']))
    if args.get('dry'):  # 모양만 확인(굽기·내보내기 없이 장면만 저장): dry=<저장할 .blend 경로>
        bpy.ops.wm.save_as_mainfile(filepath=args['dry'])
        return
    lightmap_uv(room)
    lightmap_uv(kroom)
    lightmap_uv(sroom)
    cycles_only_mats(parts['mats'])
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(H.WORK, 'house.blend'))
    if args.get('nobake'):
        write_meta(1.0)
        return
    if args.get('kidsonly') or args.get('studyonly'):  # 복도·아이방·서재만(studyonly = 서재만) 다시 굽기(거실 라이트맵·glb·meta 는 그대로 — 거실은 문 너머 빛만 조금 다를 수 있음)
        bake_rooms(kroom, sroom, leaf, KD, ST)
        return
    img = bake(room, LM)
    rng = save_lightmap(img)
    bpy.data.images.remove(img)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(H.WORK, 'house.blend'))
    export_glb([room] + parts['dyn'] + parts['curtains'] + [parts['out']], os.path.join(H.WORK, 'house-room.glb'))
    write_meta(rng)
    bake_rooms(kroom, sroom, leaf, KD, ST)


def bake_rooms(kroom, sroom, leaf, KD, ST):
    """복도·아이방(서재 문 닫고) → 서재(문 열고) 굽기 · 내보내기. 문짝은 닫힌 자리로 복도 glb 에 같이 내보냄"""
    leaf.rotation_euler = (0, 0, 0)
    if args.get('studyonly'):  # 서재만 다시(복도·아이방 라이트맵·glb 는 그대로)
        leaf.rotation_euler = (0, 0, math.radians(-90)); bpy.context.view_layer.update()
        img = bake(sroom, SLM)
        export_study(sroom, save_lightmap(img, 'house-study-lm', STUDY_PCT), ST)
        return
    img = bake(kroom, KLM)
    krng = save_lightmap(img, 'house-kids-lm')
    bpy.data.images.remove(img)
    leaf.rotation_euler = (0, 0, math.radians(-90))  # 서재 안으로 열림
    bpy.context.view_layer.update()
    img = bake(sroom, SLM)
    srng = save_lightmap(img, 'house-study-lm', STUDY_PCT)
    bpy.data.images.remove(img)
    leaf.rotation_euler = (0, 0, 0)
    bpy.context.view_layer.update()
    export_kids(kroom, krng, KD, leaf)
    export_study(sroom, srng, ST)


def kids_lights(KD):
    """아이방 창 포털(해·하늘이 이 창으로 들어옴) + 복도 천장등(켜짐, 원판 면광)"""
    w = KD.KWIN
    pl = bpy.data.lights.new('portal_kids', 'AREA'); pl.shape = 'RECTANGLE'
    pl.size, pl.size_y = w['z1'] - w['z0'], w['y1'] - w['y0']
    pl.cycles.is_portal = True
    po = H.link(bpy.data.objects.new('portal_kids', pl))
    po.location = (KD.KIDS['x0'] - R.WALL - 0.01, (w['y0'] + w['y1']) / 2, (w['z0'] + w['z1']) / 2)
    po.rotation_euler = (0, math.radians(-90), 0)
    hl = bpy.data.lights.new('lamp_hall', 'AREA'); hl.shape = 'DISK'; hl.size = 0.26; hl.energy = HALL_LAMP; hl.color = LAMP_COL
    H.link(bpy.data.objects.new('lamp_hall', hl)).location = (KD.HALL_LAMP[0], KD.HALL_LAMP[1], R.HT - 0.056)


def study_lights(ST):
    """서재 북쪽 창 포털(빛이 -y 로 들어옴) + 책상 스탠드·천장등(켜짐, 원판 면광)"""
    w, s = ST.SWIN, ST.STUDY
    pl = bpy.data.lights.new('portal_study', 'AREA'); pl.shape = 'RECTANGLE'
    pl.size, pl.size_y = w['x1'] - w['x0'], w['z1'] - w['z0']
    pl.cycles.is_portal = True
    po = H.link(bpy.data.objects.new('portal_study', pl))
    po.location = ((w['x0'] + w['x1']) / 2, s['y1'] + R.WALL + 0.01, (w['z0'] + w['z1']) / 2)
    po.rotation_euler = (math.radians(-90), 0, 0)
    dl = bpy.data.lights.new('lamp_desk', 'AREA'); dl.shape = 'DISK'; dl.size = 0.15; dl.energy = DESK_LAMP; dl.color = PEND_COL
    lx, ly = ST.LAMP
    H.link(bpy.data.objects.new('lamp_desk', dl)).location = (lx - 0.24, ly - 0.08, ST.DESK['h'] + 0.28 - 0.006)
    cl = bpy.data.lights.new('lamp_study', 'AREA'); cl.shape = 'DISK'; cl.size = 0.38; cl.energy = STUDY_LAMP; cl.color = LAMP_COL
    H.link(bpy.data.objects.new('lamp_study', cl)).location = (ST.CEIL_LAMP[0], ST.CEIL_LAMP[1], R.HT - 0.065)


def export_study(sroom, srng, ST):
    """서재 구운 덩어리 하나('study') · 거실과 같은 질감(마루·벽지)은 작은 그림으로(three 가 거실 것을 씀)"""
    tiny = bpy.data.images.get('shared_tiny') or bpy.data.images.new('shared_tiny', 4, 4, alpha=False)
    saved = []
    for mn in ('floor', 'wall'):
        n = bpy.data.materials[mn].node_tree.nodes.get('albedo')
        saved.append((n, n.image)); n.image = tiny
    export_glb([sroom], os.path.join(H.WORK, 'house-study.glb'))
    for n, im in saved:
        n.image = im
    w = ST.SWIN
    meta = dict(lm=dict(file='/models/house-study-lm.webp', range=round(srng, 4), size=SLM), shared=['floor', 'wall'],
                window=dict(z=-(ST.STUDY['y1'] + 0.1), xmin=w['x0'], xmax=w['x1'], ymin=w['z0'], ymax=w['z1']))
    with open(os.path.join(PUB, 'house-study-meta.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    print('META study', meta, 'TRIS', H.tris(sroom))


def export_kids(kroom, krng, KD, leaf=None):
    """복도·아이방: 한 라이트맵으로 구운 덩어리를 x 로 나눠(복도 'hall' · 아이방 'kids' — three 가 방마다 켜고 끔) 내보냄.
    거실과 같은 질감(마루·벽지)은 아주 작은 그림으로 바꿔 내보내고 three 가 거실 것을 다시 씀(내려받는 양 줄이기)"""
    import bmesh
    bpy.ops.object.select_all(action='DESELECT'); kroom.select_set(True); bpy.context.view_layer.objects.active = kroom
    bpy.ops.object.mode_set(mode='EDIT')
    bm = bmesh.from_edit_mesh(kroom.data)
    for f in bm.faces:
        f.select = f.calc_center_median().x < -0.07
    bmesh.update_edit_mesh(kroom.data)
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    kids = [o for o in bpy.context.selected_objects if o != kroom][0]
    kroom.name, kids.name = 'hall', 'kids'
    H.tag(kids, H.BAKED)
    print('TRIS hall', H.tris(kroom), 'kids', H.tris(kids))
    tiny = bpy.data.images.new('shared_tiny', 4, 4, alpha=False)
    saved = []
    for mn in ('floor', 'wall'):
        n = bpy.data.materials[mn].node_tree.nodes.get('albedo')
        saved.append((n, n.image)); n.image = tiny
    export_glb([kroom, kids] + ([leaf] if leaf else []), os.path.join(H.WORK, 'house-kids.glb'))  # 11-28 + 서재 문짝(닫힌 자리, 원점 = 경첩)
    for n, im in saved:
        n.image = im
    w = KD.KWIN
    meta = dict(lm=dict(file='/models/house-kids-lm.webp', range=round(krng, 4), size=KLM), shared=['floor', 'wall'],
                window=dict(x=w['x'], zmin=-w['y1'], zmax=-w['y0'], ymin=w['z0'], ymax=w['z1']))
    with open(os.path.join(PUB, 'house-kids-meta.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    print('META kids', meta)


def entry_meta():
    """현관(three 좌표 z = -블렌더 y): 바닥 사각형(z0~z1)·높이 floor · 디딤 턱 zIn · 현관문(경첩·폭·높이·안쪽 면 z·바깥 면 out, open = 열 때 rotation.y 부호) · 방묘문"""
    import house_entry as E
    e, d, g = E.ENTRY, E.DOOR, E.GATE
    yo = d['y'] - R.WALL
    zs = sorted([-e['y_in'], -yo])
    return dict(x0=e['x0'], x1=e['x1'], z0=zs[0], z1=zs[1], floor=e['z'], zIn=-e['y_in'],
                door=dict(hinge=[d['x1'], e['z'], -(d['y'] - d['t'])], x0=d['x0'], x1=d['x1'], h=d['h'], z=-d['y'], out=-yo, open=1),
                gate=dict(hinge=[g['x1'], 0, -g['y']], x0=g['x0'], open=1))


def write_meta(rng):
    w = R.WIN
    sd = sun_dir()
    meta = dict(
        lm=dict(file='/models/house-lm.webp', range=round(rng, 4), size=LM),
        exposure=EXPOSURE,
        sun=dict(dir=T(sd), color=list(SUN_COL), power=SUN_POW),
        sky=dict(color=list(SKY_COL), power=SKY_POW, seen=[0.86 * SKY_SEEN, 0.92 * SKY_SEEN, SKY_SEEN]), apt=APT_POW,
        window=dict(x=w['x'], x0=R.X0, wall=R.WALL, zmin=-w['y1'], zmax=-w['y0'], ymin=w['z0'], ymax=w['z1']),
        window2=dict(x=R.WIN2['x'], zmin=-R.WIN2['y1'], zmax=-R.WIN2['y0'], ymin=R.WIN2['z0'], ymax=R.WIN2['z1']),
        entry=entry_meta(),
        room=dict(x0=R.X0, x1=R.X1, z0=-R.Y1, z1=-R.Y0, h=R.HT),
        patch=sun_patch(),
        cat=dict(pos=T(CAT['pos']), face=[CAT['face'][0], -CAT['face'][1]], length=CAT['length']),
        butler=dict(pos=T(BUTLER['pos']), face=[BUTLER['face'][0], -BUTLER['face'][1]]),
        views={k: dict(pos=T(v['pos']), target=T(v['target']), vfov=v['vfov'], hfov=v['hfov']) for k, v in VIEWS.items()},
    )
    with open(os.path.join(PUB, 'house-meta.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    print('META', json.dumps(meta)[:300])


if __name__ == '__main__':
    main()

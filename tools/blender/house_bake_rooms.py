# 거실 말고 다른 방(복도·아이방 · 서재 · 11-28 안방) 빛·굽기·내보내기(house_bake.py 에서 나눔 — 500줄 규칙).
# house_bake.main 이 use(모듈) 로 굽기 함수·숫자를 넘겨준 뒤 부름. 방마다 라이트맵·glb·meta 가 따로(public/models/house-<방>*).
import bpy, os, math, json
import house_lib as H
import house_room as R

BED_LAMP = 3.0           # 안방 협탁 스탠드(켜 둠, W)
BED_CEIL = 11.0          # 안방 천장등(켜 둠 — 창이 해 반대쪽이라 침대 쪽이 어둡지 않게, W)
BED_PCT = 99.3           # 안방 라이트맵 범위 백분위


def use(b):
    """house_bake 모듈의 굽기 함수·숫자를 이 모듈 이름으로"""
    for k in ('bake', 'save_lightmap', 'export_glb', 'args', 'PUB', 'KLM', 'SLM', 'BLM', 'HALL_LAMP', 'DESK_LAMP', 'STUDY_PCT', 'STUDY_LAMP', 'LAMP_COL', 'PEND_COL'):
        globals()[k] = getattr(b, k)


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


def bed_lights(BD):
    """안방 동쪽 창 포털(하늘빛이 -x 로 들어옴) + 협탁 스탠드·천장등(켜짐)"""
    w, s = BD.BWIN, BD.BED_ROOM
    pl = bpy.data.lights.new('portal_bed', 'AREA'); pl.shape = 'RECTANGLE'
    pl.size, pl.size_y = w['y1'] - w['y0'], w['z1'] - w['z0']
    pl.cycles.is_portal = True
    po = H.link(bpy.data.objects.new('portal_bed', pl))
    po.location = (s['x1'] + R.WALL + 0.01, (w['y0'] + w['y1']) / 2, (w['z0'] + w['z1']) / 2)
    po.rotation_euler = (0, math.radians(90), 0)
    dl = bpy.data.lights.new('lamp_bedside', 'AREA'); dl.shape = 'DISK'; dl.size = 0.18; dl.energy = BED_LAMP; dl.color = PEND_COL
    H.link(bpy.data.objects.new('lamp_bedside', dl)).location = (BD.LAMP[0], BD.LAMP[1], BD.NS['h'] + 0.2)
    cl = bpy.data.lights.new('lamp_bedroom', 'AREA'); cl.shape = 'DISK'; cl.size = 0.4; cl.energy = BED_CEIL; cl.color = LAMP_COL
    H.link(bpy.data.objects.new('lamp_bedroom', cl)).location = (BD.CEIL_LAMP[0], BD.CEIL_LAMP[1], R.HT - 0.06)


def bake_bed(broom, leaf, BD):
    """안방 굽기(문 열고 — 거실 빛이 문으로 들어옴) · 내보내기. 문짝은 거실 glb(닫힌 자리)"""
    leaf.rotation_euler = (0, 0, math.radians(-90)); bpy.context.view_layer.update()
    img = bake(broom, BLM)
    rng = save_lightmap(img, 'house-bed-lm', BED_PCT)
    bpy.data.images.remove(img)
    leaf.rotation_euler = (0, 0, 0); bpy.context.view_layer.update()
    tiny = bpy.data.images.get('shared_tiny') or bpy.data.images.new('shared_tiny', 4, 4, alpha=False)
    shared = [mn for mn in ('floor', 'oak', 'linen') if mn in [mm.name for mm in broom.data.materials]]  # 거실과 같은 질감은 작은 그림으로(three 가 거실 것을 씀)
    saved = []
    for mn in shared:
        n = bpy.data.materials[mn].node_tree.nodes.get('albedo')
        saved.append((n, n.image)); n.image = tiny
    export_glb([broom], os.path.join(H.WORK, 'house-bed.glb'))
    for n, im in saved:
        n.image = im
    w = BD.BWIN
    meta = dict(lm=dict(file='/models/house-bed-lm.webp', range=round(rng, 4), size=BLM), shared=shared,
                window=dict(x=BD.BED_ROOM['x1'] + 0.1, zmin=-w['y1'], zmax=-w['y0'], ymin=w['z0'], ymax=w['z1']))
    with open(os.path.join(PUB, 'house-bed-meta.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    print('META bed', meta, 'TRIS', H.tris(broom))

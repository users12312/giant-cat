# 거실 품질 견본: 얼굴 없는 집사 만들기 → public/models/house-person.glb(gltfpack 전은 _원본모델/house/house-person.glb)
# 몸: Quaternius Universal Base Characters(Standard, CC0) 의 Superhero_Female 몸 + Hair_Buns 머리(둘 다 CC0)
# 동작: Quaternius Universal Animation Library(Standard, CC0) 의 Sitting_Idle_Loop · Idle_Loop (같은 뼈 이름이라 그대로 씀)
# 손질: 눈·눈썹 지움 → 얼굴 앞쪽 점을 여러 번 고르게 펴서 이목구비를 지움(매끈한 점토 인형 얼굴) → 뼈 무게로 면마다 옷 색(재질 4개: 피부·니트·바지·양말)
# 사용: blender -b --python tools/blender/house_person.py
import bpy, bmesh, sys, os, math
from mathutils import Vector
sys.path.insert(0, os.path.dirname(__file__))
import house_lib as H

Q = os.path.join(H.WORK, 'dl', 'q')
OUT = os.path.join(H.WORK, 'house-person.glb')
SEAT = 0.42       # 소파 앉는 면 높이(house_room 쿠션 윗면 0.42 m)
SCALE = 0.93      # 키 약 1.65 m

bpy.ops.wm.read_factory_settings(use_empty=True)


def imp(f):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(Q, f))
    return [o for o in bpy.data.objects if o not in before]


body_objs = imp('Superhero_Female_FullBody.gltf')
arm = next(o for o in body_objs if o.type == 'ARMATURE')
body = next(o for o in body_objs if o.type == 'MESH' and o.name.startswith('Superhero'))
for o in body_objs:
    if o.type == 'MESH' and o is not body:
        bpy.data.objects.remove(o, do_unlink=True)
hair_objs = imp('Hair_Buns.gltf')
hair = next(o for o in hair_objs if o.type == 'MESH')
anim_objs = imp('UAL1_Standard.glb')

# ---- 얼굴 지우기: 머리 뼈에 붙은 점 중 얼굴 앞쪽(-y)을 반복해서 고르게 편다 ----
me = body.data
vg = {g.index: g.name for g in body.vertex_groups}
head_i = next(i for i, n in vg.items() if n == 'Head')
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)  # UV 이음매로 갈라진 점을 붙임(줄일 때 구멍 안 나게)
dl = bm.verts.layers.deform.active
hv = [v for v in bm.verts if v[dl].get(head_i, 0) > 0.5]
cz = sum(v.co.z for v in hv) / len(hv)
cy = sum(v.co.y for v in hv) / len(hv)
zs = [v.co.z for v in hv]
z_lo, z_hi = min(zs), max(zs)
face = [v for v in hv if v.co.y < cy - 0.005 and z_lo + 0.03 < v.co.z < z_hi - 0.025]
print('FACE verts', len(face), 'head', len(hv))
for it in range(160):
    bmesh.ops.smooth_vert(bm, verts=face, factor=0.8, use_axis_x=True, use_axis_y=True, use_axis_z=True)
# 너무 납작해진 얼굴을 살짝 앞으로 부풀려 둥근 머리 모양으로
c = Vector((sum(v.co.x for v in hv) / len(hv), cy, cz))
for v in face:
    d = v.co - c
    v.co += d.normalized() * 0.006
# ---- 옷 느낌: 몸통(니트)은 근육·가슴 굴곡을 펴고 조금 부풀림, 바지는 살짝만 → 몸에 붙은 맨몸 대신 헐렁한 옷
def grp(names):
    ids = [i for i, n in vg.items() if n.lower().startswith(names)]
    return [v for v in bm.verts if max(((v[dl].get(i, 0)) for i in ids), default=0) > 0.45]
torso = grp(('spine', 'clavicle', 'upperarm', 'lowerarm'))
legs = grp(('pelvis', 'thigh', 'calf'))
for it in range(25):
    bmesh.ops.smooth_vert(bm, verts=torso, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
for it in range(8):
    bmesh.ops.smooth_vert(bm, verts=legs, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
bm.normal_update()
for v in torso:
    v.co += v.normal * 0.014
for v in legs:
    v.co += v.normal * 0.006
bm.to_mesh(me); bm.free()

# ---- 옷 색: 면마다 가장 무거운 뼈로 고름 ----
mats = dict(skin=H.mat('p_skin', '#e9c9ae', rough=0.75), top=H.mat('p_top', '#93a68f', rough=0.95, sheen=0.4),
            pants=H.mat('p_pants', '#4b5160', rough=0.9), socks=H.mat('p_socks', '#ece6dc', rough=0.95),
            hair=H.mat('p_hair', '#3a2a22', rough=0.55))
me.materials.clear()
for k in ('skin', 'top', 'pants', 'socks'):
    me.materials.append(mats[k])


def part(bone):
    b = bone.lower()
    if b.startswith(('hand', 'index', 'middle', 'ring', 'pinky', 'thumb')) or b in ('head', 'neck_01'):
        return 0
    if b.startswith(('spine', 'clavicle', 'upperarm', 'lowerarm')):
        return 1
    if b.startswith(('foot', 'ball')):
        return 3
    return 2  # pelvis·thigh·calf


vpart = []
for v in me.vertices:
    best = max(v.groups, key=lambda g: g.weight, default=None)
    vpart.append(part(vg[best.group]) if best else 1)
for p in me.polygons:
    votes = [vpart[i] for i in p.vertices]
    p.material_index = max(set(votes), key=votes.count)
H.smooth(body, 180)
# 폰 예산: 몸 삼각형 줄이기(뼈 무게·재질은 그대로 남음)
bpy.context.view_layer.objects.active = body
dec = body.modifiers.new('dec', 'DECIMATE'); dec.ratio = 0.5
while body.modifiers[0] != dec:
    bpy.ops.object.modifier_move_up(modifier='dec')
bpy.ops.object.modifier_apply(modifier='dec')

# ---- 머리카락: 단색, 머리 뼈에 붙임 ----
for o in hair_objs:
    if o is not hair:
        bpy.data.objects.remove(o, do_unlink=True)
H.setmat(hair, mats['hair'])
mw = hair.matrix_world.copy()
hair.parent = arm; hair.parent_type = 'BONE'; hair.parent_bone = 'Head'
hair.matrix_world = mw
for md in list(hair.modifiers):
    hair.modifiers.remove(md)
md = hair.modifiers.new('dec', 'DECIMATE'); md.ratio = 0.5
H.apply_mods(hair)

# ---- 동작: 앉기(+서기) 만 남김 ----
keep = {'Sitting_Idle_Loop', 'Idle_Loop'}
for a in list(bpy.data.actions):
    if a.name not in keep:
        bpy.data.actions.remove(a)
for o in anim_objs:
    bpy.data.objects.remove(o, do_unlink=True)
ad = arm.animation_data or arm.animation_data_create()
for t in list(ad.nla_tracks):
    ad.nla_tracks.remove(t)
for a in bpy.data.actions:  # 내보낼 때 각 동작이 이 뼈대에 붙도록 NLA 줄로 둠
    tr = ad.nla_tracks.new(); tr.name = a.name
    st = tr.strips.new(a.name, 1, a)
    if hasattr(st, 'action_slot') and a.slots:
        st.action_slot = a.slots[0]
    tr.mute = True
sit = bpy.data.actions['Sitting_Idle_Loop']
ad.action = sit
if hasattr(ad, 'action_slot') and sit.slots:
    ad.action_slot = sit.slots[0]

# ---- 크기·앉는 높이: 앉은 자세에서 엉덩이 아래(허벅지 뒤 가장 낮은 점)를 소파 면에 ----
arm.scale = (SCALE,) * 3
bpy.context.scene.frame_set(10)
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
ev = body.evaluated_get(dg); em = ev.to_mesh()
thigh = {i for i, n in vg.items() if n.startswith('thigh') or n == 'pelvis'}
low = min((body.matrix_world @ em.vertices[v.index].co).z for v in me.vertices
          if v.groups and max(v.groups, key=lambda g: g.weight).group in thigh)
feet = min((body.matrix_world @ v.co).z for v in em.vertices)
ev.to_mesh_clear()
arm.location.z += SEAT - low
print('SEAT low', round(low, 3), 'feet', round(feet, 3), '→ shift', round(SEAT - low, 3), 'feet after', round(feet + SEAT - low, 3))
print('TRIS person', H.tris(body) + H.tris(hair))

bpy.ops.object.select_all(action='DESELECT')
for o in (arm, body, hair):
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=False,
                          export_animations=True, export_animation_mode='NLA_TRACKS', export_skins=True,
                          export_morph=False, export_materials='EXPORT', export_yup=True, export_cameras=False, export_lights=False)
print('EXPORTED', OUT, os.path.getsize(OUT))

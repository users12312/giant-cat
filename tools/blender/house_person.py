# 얼굴 없는 집사(30대 아빠) 만들기 → _원본모델/house/house-person.glb(+ person-measure.json) → gltfpack → public/models/house-person.glb
# 몸: Quaternius Universal Base Characters(Standard, CC0) 의 Superhero_Male 몸 + Hair_SimpleParted(짧은 가르마 머리), 키 약 1.75 m
#  (11-23 바꿈: 여자 몸 + 올림머리라 '머리 묶은 여자'로 보였음 → 게임 설정 '아빠 집사'에 맞춤)
# 동작: Universal Animation Library 1·2(Standard, CC0) 에서 고른 14개(house_person_clips.py KEEP1·KEEP2). 같은 뼈 이름이라 그대로 씀
# 손질
#  - 얼굴: 눈·눈썹 지움 → 얼굴 앞쪽 점을 고르게 펴서 이목구비 없앰(매끈한 점토 인형 얼굴)
#  - 옷(따로 만들지 않고 몸을 고쳐서): 집에서 입는 맨투맨 + 트레이닝 바지(발목 고무단) + 양말. 근육 굴곡을 펴고 배를 조금 내밀어
#    (아빠 몸), 맨투맨은 엉덩이까지 넉넉히, 바지는 무릎 아래가 발목으로 갈수록 좁아짐. 단·소매·목둘레 고무단은 조금 어둡게
#  - 팔꿈치·무릎: 굽힐 때 접히는 곳이 꺾여 보이지 않게 뼈 무게를 고르게 폄(+ 그 둘레는 덜 줄임)
#  - 색: 재질 하나 + 꼭짓점 색(피부·니트·바지·양말) → 그리기 1번. 머리카락 1번. 쓰지 않는 UV·색 층은 지움
# 뿌리(root) = 서 있을 때 발바닥(바닥 0). 앉을 때 높이는 게임이 맞춤(측정값 person-measure.json → shared/rules/house.ts HOUSE_HUMAN)
# 사용: blender -b --python tools/blender/house_person.py
import bpy, bmesh, sys, os, math
from mathutils import Vector
sys.path.insert(0, os.path.dirname(__file__))
import house_lib as H
import house_person_clips as C
import house_person_paint as P
import time
T0 = time.time()


def stage(n):
    print('STAGE %-12s %.1fs' % (n, time.time() - T0), flush=True)



DL = os.path.join(H.WORK, 'dl')
Q = os.path.join(DL, 'q')
OUT = os.path.join(H.WORK, 'house-person.glb')
HEIGHT = 1.75     # 키(m). 원본 남자 몸 1.81 m → 줄임
DECIMATE = 0.52   # 몸 삼각형 줄이기(1.27만 → 약 7.1천, 옷 경계 자르기로 조금 늘어남)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = 30  # 동작 시간 = 프레임/30 초(24 로 두면 0.8배 느려짐)


def imp(f):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(Q, f))
    return [o for o in bpy.data.objects if o not in before]


body_objs = imp('Superhero_Male_FullBody.gltf')
arm = next(o for o in body_objs if o.type == 'ARMATURE')
body = next(o for o in body_objs if o.type == 'MESH' and o.name.lower().startswith('superhero'))
for o in body_objs:
    if o.type == 'MESH' and o is not body:
        bpy.data.objects.remove(o, do_unlink=True)
hair_objs = imp('Hair_SimpleParted.gltf')  # 남자 머리 자리(원점 기준)에 맞게 만든 것 그대로
hair = next(o for o in hair_objs if o.type == 'MESH')

me = body.data
vg = {g.index: g.name for g in body.vertex_groups}


def bone_z(name):
    return (arm.matrix_world @ arm.data.bones[name].head_local).z


def part(bone):
    b = bone.lower()
    if b.startswith(('hand', 'index', 'middle', 'ring', 'pinky', 'thumb')) or b in ('head', 'neck_01'):
        return 0
    if b.startswith(('spine', 'clavicle', 'upperarm', 'lowerarm')):
        return 1
    if b.startswith(('foot', 'ball')):
        return 3
    return 2  # pelvis·thigh·calf


stage('import')
# ---- 얼굴 지우기 + 옷 모양 (bmesh) ----
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)  # UV 이음매로 갈라진 점을 붙임(줄일 때 구멍 안 나게)
dl = bm.verts.layers.deform.active


def top_bone(v):
    d = v[dl]
    return vg[max(d.keys(), key=lambda i: d[i])] if len(d) else 'spine_02'


head_i = next(i for i, n in vg.items() if n == 'Head')
hv = [v for v in bm.verts if v[dl].get(head_i, 0) > 0.5]
cz = sum(v.co.z for v in hv) / len(hv)
cy = sum(v.co.y for v in hv) / len(hv)
zs = [v.co.z for v in hv]
z_lo, z_hi = min(zs), max(zs)
face = [v for v in hv if v.co.y < cy - 0.005 and z_lo + 0.03 < v.co.z < z_hi - 0.025]
print('FACE verts', len(face), 'head', len(hv))
for it in range(160):
    bmesh.ops.smooth_vert(bm, verts=face, factor=0.8, use_axis_x=True, use_axis_y=True, use_axis_z=True)
c = Vector((sum(v.co.x for v in hv) / len(hv), cy, cz))
for v in face:
    v.co += (v.co - c).normalized() * 0.006  # 너무 납작해진 얼굴을 살짝 앞으로(둥근 머리)

# 점마다 부분(가장 무거운 뼈). 니트는 엉덩이 위까지 덮음(골반 뼈 머리 아래 7 cm 까지)
HEM = bone_z('pelvis') + 0.02
vpart = {}
for v in bm.verts:
    b = top_bone(v)
    p = part(b)
    if p == 2 and b.lower() in ('pelvis', 'spine_01') and v.co.z > HEM:
        p = 1
    if p == 2 and b.lower().startswith('thigh') and v.co.z > HEM + 0.02:
        p = 1
    vpart[v] = p
arms = {v for v in bm.verts if top_bone(v).lower().startswith(('upperarm', 'lowerarm'))}
torso = [v for v in bm.verts if vpart[v] == 1 and v not in arms]
legs = [v for v in bm.verts if vpart[v] == 2]
for it in range(22):
    bmesh.ops.smooth_vert(bm, verts=torso, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
for it in range(14):  # 팔 근육(이두·어깨 봉우리)을 펴서 헐렁한 소매로
    bmesh.ops.smooth_vert(bm, verts=list(arms), factor=0.4, use_axis_x=True, use_axis_y=True, use_axis_z=True)
# 어깨: 몸통과 팔이 만나는 둘레를 한 번 더 펴서 각진 어깨 봉우리를 둥글게
sh = [v for v in bm.verts if top_bone(v).lower().startswith(('clavicle', 'upperarm')) and v.co.z > bone_z('spine_03')]
for it in range(10):
    bmesh.ops.smooth_vert(bm, verts=sh, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
for it in range(20):
    bmesh.ops.smooth_vert(bm, verts=legs, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
bm.normal_update()
chest = bone_z('spine_03')
knee = bone_z('calf_l')
ankle = bone_z('foot_l')
belly = (bone_z('spine_01') + bone_z('spine_02')) / 2
for v in torso:  # 가슴은 조금, 배·단으로 갈수록 헐렁 + 배 앞쪽은 조금 더 내밀음(아빠 몸)
    k = min(1.0, max(0.0, (chest - v.co.z) / max(chest - HEM, 1e-3)))
    v.co += v.normal * (0.018 + 0.016 * k)
    w = max(0.0, 1.0 - abs(v.co.z - belly) / 0.22)  # 허리를 채워 역삼각형 몸을 일자로(30대 아빠)
    v.co += v.normal * 0.016 * w
    if v.normal.y < -0.3:  # 앞쪽(블렌더 -y)
        b = max(0.0, 1.0 - abs(v.co.z - belly) / 0.16)
        v.co.y -= 0.022 * b * b * (-v.normal.y)
for v in arms:
    b = top_bone(v).lower()
    v.co += v.normal * (0.016 if b.startswith('upperarm') else 0.013)
for v in legs:  # 트레이닝 바지: 허벅지·무릎은 넉넉, 무릎 아래는 발목 고무단으로 갈수록 좁아짐
    n = Vector((v.normal.x, v.normal.y, 0)).normalized() if abs(v.normal.z) < 0.9 else v.normal
    if v.co.z > knee:
        v.co += n * 0.02
    else:
        k = min(1.0, max(0.0, (knee - v.co.z) / max(knee - ankle, 1e-3)))
        v.co += n * (0.02 - 0.012 * k * k)
stage('shape')
# ---- 팔꿈치·무릎 뼈 무게 고르게(이웃 평균을 몇 번) → 점마다 4개까지·합 1 ----
SOFT = [i for i, n in vg.items() if n in ('upperarm_l', 'lowerarm_l', 'upperarm_r', 'lowerarm_r', 'thigh_l', 'calf_l', 'thigh_r', 'calf_r')]
nbr = {v: [e.other_vert(v) for e in v.link_edges] for v in bm.verts}
for gi in SOFT:
    for it in range(4):
        w = {v: v[dl].get(gi, 0.0) for v in bm.verts}
        for v in bm.verts:
            ns = nbr[v]
            if not ns or (w[v] == 0.0 and all(w[o] == 0.0 for o in ns)):
                continue
            avg = sum(w[o] for o in ns) / len(ns)
            nw = w[v] * 0.5 + avg * 0.5
            if nw > 1e-4:
                v[dl][gi] = nw
            elif gi in v[dl]:
                del v[dl][gi]
for v in bm.verts:
    d = v[dl]
    items = sorted(d.items(), key=lambda kv: -kv[1])
    for k, _ in items[4:]:
        del d[k]
    t = sum(x for _, x in items[:4]) or 1.0
    for k, x in items[:4]:
        d[k] = x / t

stage('weights')
bm.to_mesh(me); bm.free()

# 쓰지 않는 UV·색 층 지움(받는 양 줄이기)
while me.uv_layers:
    me.uv_layers.remove(me.uv_layers[0])
for a in list(me.color_attributes):
    me.color_attributes.remove(a)

stage('clean')
# ---- 매끈하게: 불러올 때 딸려 온 법선 지우고 → 줄이기 ----
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True); bpy.context.view_layer.objects.active = body
if me.has_custom_normals:
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
H.smooth(body, 180)
# 손가락·손은 거의 안 줄임(줄이면 손가락이 뭉개짐), 팔꿈치·무릎 둘레도 덜 줄임
keep = body.vertex_groups.new(name='keep')
for v in me.vertices:
    w = 0.0
    for g in v.groups:
        n = vg[g.group].lower()
        if n.startswith(('hand', 'index', 'middle', 'ring', 'pinky', 'thumb')):
            w = max(w, g.weight)
        elif n.startswith(('lowerarm', 'calf')):
            w = max(w, 0.35 * min(1.0, 2 * min(g.weight, 1 - g.weight) + 0.2))
    if w > 0:
        keep.add([v.index], w, 'REPLACE')
dec = body.modifiers.new('dec', 'DECIMATE'); dec.ratio = DECIMATE
dec.vertex_group = 'keep'; dec.invert_vertex_group = True; dec.vertex_group_factor = 10.0  # 무게가 클수록 더 줄어서(블렌더 규칙) 뒤집어 씀
while body.modifiers[0] != dec:
    bpy.ops.object.modifier_move_up(modifier='dec')
bpy.ops.object.modifier_apply(modifier='dec')
body.vertex_groups.remove(body.vertex_groups['keep'])
me = body.data
P.paint(body, arm, vg)
H.smooth(body, 180)
mbody = bpy.data.materials.new('p_body')
if hasattr(mbody, 'use_nodes') and not mbody.node_tree:
    mbody.use_nodes = True
nt = mbody.node_tree; bsdf = nt.nodes.get('Principled BSDF')
ca = nt.nodes.new('ShaderNodeVertexColor'); ca.layer_name = 'Col'
nt.links.new(ca.outputs['Color'], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 0.88
me.materials.clear(); me.materials.append(mbody)

stage('decimate')
# ---- 머리카락: 단색, 머리 뼈에 붙임 ----
for o in hair_objs:
    if o is not hair:
        bpy.data.objects.remove(o, do_unlink=True)
H.setmat(hair, H.mat('p_hair', '#3a2a22', rough=0.55))
mw = hair.matrix_world.copy()
hair.parent = arm; hair.parent_type = 'BONE'; hair.parent_bone = 'Head'
hair.matrix_world = mw
for md in list(hair.modifiers):
    hair.modifiers.remove(md)
md = hair.modifiers.new('dec', 'DECIMATE'); md.ratio = 0.5
H.apply_mods(hair)
while hair.data.uv_layers:
    hair.data.uv_layers.remove(hair.data.uv_layers[0])

# ---- 동작 ----
top = max((body.matrix_world @ v.co).z for v in body.data.vertices)
SCALE = HEIGHT / top
print('SCALE', round(SCALE, 4), 'top', round(top, 3))
arm.scale = (SCALE,) * 3
bpy.context.view_layer.update()
stage('hair')
keep = C.import_clips(DL)
stage('clips')
C.measure(arm, body, keep, os.path.join(H.WORK, 'person-measure.json'))
stage('measure')
C.to_nla(arm, keep)
bpy.context.scene.frame_set(1)
print('TRIS person', H.tris(body) + H.tris(hair), 'body', H.tris(body), 'hair', H.tris(hair))

bpy.ops.object.select_all(action='DESELECT')
for o in (arm, body, hair):
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=False,
                          export_animations=True, export_animation_mode='NLA_TRACKS', export_skins=True,
                          export_morph=False, export_materials='EXPORT', export_yup=True, export_cameras=False,
                          export_lights=False, export_texcoords=False)
print('EXPORTED', OUT, os.path.getsize(OUT))

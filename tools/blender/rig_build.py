# 새 뼈대 만들기 + 가중치 다시 계산 + 텍스처(색·요철) 복원 → 작업용 .blend 저장
# 사용: blender -b --python tools/blender/rig_build.py -- <리깅glb> <원본glb> <out.blend>
import bpy, sys, os, time
sys.path.insert(0, os.path.dirname(__file__))
from mathutils import Vector, Matrix
import lib, rig_def as R, weights as WT, regions, shapes, blink

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, ORIG, OUT = argv[0], argv[1], os.path.abspath(argv[2])
WORK = os.path.dirname(OUT)
os.makedirs(WORK, exist_ok=True)
t0 = time.time()

lib.reset()
marm, mesh = lib.import_glb(SRC)
mesh.parent = None
mesh.modifiers.clear()
mesh.vertex_groups.clear()
bpy.data.objects.remove(marm)
for a in list(bpy.data.actions):
    bpy.data.actions.remove(a)
zmin = min(v.co.z for v in mesh.data.vertices)
OFF = Vector((R.OFFSET[0], R.OFFSET[1], -zmin))
mesh.data.transform(Matrix.Translation(OFF))
mesh.name = mesh.data.name = 'cat'
mesh['off'] = list(OFF)
print('zmin', zmin)

# --- 뼈대 ---
ad = bpy.data.armatures.new('CatRig')
arm = bpy.data.objects.new('CatRig', ad)
bpy.context.scene.collection.objects.link(arm)
WT.select_only([arm], arm)
bpy.ops.object.mode_set(mode='EDIT')
for name, parent, h, t, deform in R.BONES:
    eb = ad.edit_bones.new(name)
    eb.head = Vector(h) + OFF
    eb.tail = Vector(t) + OFF
    eb.use_deform = deform and name not in R.HALF  # 반쪽 뼈는 자동 가중치에서 빼고 나중에 켬
    d = (eb.tail - eb.head).normalized()
    z = Vector((1, 0, 0)).cross(d)
    eb.align_roll(z if z.length > 0.2 else Vector((0, 0, 1)))
for name, parent, *_ in R.BONES:
    if parent:
        ad.edit_bones[name].parent = ad.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
for pb in arm.pose.bones:
    pb.rotation_mode = 'QUATERNION'

# --- 자동 가중치 (솔기 붙인 복사본) ---
weld = WT.make_welded(mesh)
comp, sizes, adj = WT.islands(weld.data)
print('weld verts', len(weld.data.vertices), 'islands', sorted(sizes, reverse=True)[:8])
WT.select_only([weld, arm], arm)
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
W = WT.get_w(weld)
for n in R.HALF:
    ad.bones[n].use_deform = True
print('heat done %.1fs, unweighted %d' % (time.time() - t0, sum(1 for d in W if not d)))
verts = [v.co.copy() for v in weld.data.vertices]
regions.apply(W, verts, OFF)          # 귀·턱·발 등 부위별 손보기
WT.side_mask(W, verts, OFF)
n = WT.fill_islands_and_holes(W, verts, comp, sizes)
print('filled', n)
WT.smooth(W, adj, iters=int(os.environ.get('SMOOTH', '10')), alpha=0.5)
WT.smooth(W, adj, iters=int(os.environ.get('SMOOTH_HIP', '40')), alpha=0.6, only=regions.hip_mask(verts, OFF))
WT.side_mask(W, verts, OFF, keep=0.08, zero=0.16)
regions.head_fix(W, verts, OFF)
regions.halves(W)
W = [WT.clean(d) for d in W]
mapping, worst = WT.transfer(weld, mesh, W)
print('transfer worst dist', worst)

# 모양 키 (솔기 붙인 메쉬의 법선을 써서 갈라짐 없이)
weld_normals = [v.normal.copy() for v in weld.data.vertices]
shapes.build(mesh, [weld_normals[j] for j in mapping], OFF)
blink.build(mesh, [weld_normals[j] for j in mapping], OFF, adj, mapping)
bpy.data.objects.remove(weld)

mesh.parent = arm
mod = mesh.modifiers.new('Armature', 'ARMATURE')
mod.object = arm

# --- 재질: 색(2048) + 요철(원본의 노멀맵, 1024) ---
base = bpy.data.images.get('texture_0')
bpy.ops.import_scene.gltf(filepath=ORIG)
nimg = None  # 원본에 노멀맵이 없으면(왕냥 리깅본만 있을 때) 요철 없이
for m in bpy.data.materials:
    if m.name.startswith('Material_0') and m.node_tree:
        nimg = next((n.image for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.colorspace_settings.name == 'Non-Color'
                     and any(l.to_node.type == 'NORMAL_MAP' for l in n.outputs[0].links)), None) or nimg
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o.name.startswith('Mesh_0'):
        bpy.data.objects.remove(o)
print('NORMAL MAP', bool(nimg))
if nimg:
    nimg.scale(1024, 1024)
    nimg.filepath_raw = os.path.join(WORK, 'cat_normal.png'); nimg.file_format = 'PNG'; nimg.save()
base.filepath_raw = os.path.join(WORK, 'cat_color.png'); base.file_format = 'PNG'; base.save()
mat = bpy.data.materials.new('cat')
nt = mat.node_tree
bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
tc = nt.nodes.new('ShaderNodeTexImage'); tc.image = base
nt.links.new(tc.outputs['Color'], bsdf.inputs['Base Color'])
rnd = nt.nodes.new('ShaderNodeMath'); rnd.operation = 'ROUND'  # 수염: 알파 잘라내기(MASK)
nt.links.new(tc.outputs['Alpha'], rnd.inputs[0])
nt.links.new(rnd.outputs[0], bsdf.inputs['Alpha'])
if nimg:
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = nimg; nimg.colorspace_settings.name = 'Non-Color'
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 1.0
    nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
bsdf.inputs['Roughness'].default_value = 0.8
bsdf.inputs['Metallic'].default_value = 0.0
mesh.data.materials.clear()
mesh.data.materials.append(mat)
for m in list(bpy.data.materials):
    if m != mat and m.users == 0:
        bpy.data.materials.remove(m)

print('bones', len(ad.bones), 'deform', sum(1 for b in ad.bones if b.use_deform))
bpy.ops.wm.save_as_mainfile(filepath=OUT)
print('SAVED', OUT, '%.1fs' % (time.time() - t0))

# 새 광부 고양이(게임 캐릭터) 만들기: 참고그림/캐릭터-원본.glb(Tripo, 뼈 없음·한 덩어리) → public/models/miner-cat*.glb
# 사용: sh tools/blender/build_miner_cat.sh  (블렌더 배경 실행 → gltfpack 압축). 다시 돌리면 같은 결과.
#  1) 가져오기 → 겹친 점 합치기 → 평면으로 귀·팔·발 떼기(원본은 떨어진 섬이 없어 위치로 자름, miner_cat_parts.py)
#  2) 게임 크기(키 1.06, 발바닥 y=0, 앞 = 게임 +z)로 맞춤 → 가까이 단계 줄이기(약 2천 삼각형) → 뼈대·가중치(miner_cat_rig.py)
#  3) 중간·멀리 단계: 자르기 전 한 덩어리를 줄이고(약 600·150) 텍스처 색을 꼭짓점 색으로 구움(뼈·텍스처 없음, 인스턴싱용)
#  4) 텍스처는 색 1024 한 장만(요철 이미지는 뺌), 눈 자리·눈 둘레 살색은 메시 extras 로(깜빡임·먼 단계 눈 그리기)
import bpy, bmesh, sys, os, json
import numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(__file__))
import miner_cat_parts as P

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, '참고그림', '캐릭터-원본.glb')
WORK = os.path.join(ROOT, '_원본모델', 'miner-cat')
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
STAGE = argv[0] if argv else 'all'  # 'cut' = 자르기까지만 .blend 로 저장(확인용)

H = 1.06          # 게임 키(말랑이와 같음: avatar.ts avatarHeight = U × 1.06)
TEX = 1024        # 게임 텍스처 크기
NEAR_TRIS = 2000  # 가까이 단계
MID_TRIS, FAR_TRIS = 600, 150

os.makedirs(WORK, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
src = [o for o in bpy.data.objects if o.type == 'MESH'][0]
src.name = 'src'
bm = bmesh.new(); bm.from_mesh(src.data)
bm.transform(src.matrix_world)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
uv = bm.loops.layers.uv.active

# ── 크기·자리 맞춤(원본 좌표 → 게임 좌표 직전): 몸통 가운데(머리~배)를 원점, 키를 H 로
V = np.array([tuple(v.co) for v in bm.verts])
mid = V[(V[:, 2] > 0.5 * V[:, 2].max()) & (V[:, 2] < 0.8 * V[:, 2].max())]
cy = float(mid[:, 1].mean())
s = H / float(V[:, 2].max())
bm.transform(Matrix.Translation((0, -cy, -float(V[:, 2].min()))))
bm.transform(Matrix.Scale(s, 4))
V = np.array([tuple(v.co) for v in bm.verts])
fused = bm.copy()  # 중간·멀리 단계용(자르기 전)
print('NORMALIZED scale %.4f  y-shift %.4f' % (s, -cy))

# ── 텍스처: 색 1024 한 장(요철 이미지는 폰에서 효과가 작아 뺌)
img = [i for i in bpy.data.images if 'basecolor' in i.name][0]
img.scale(TEX, TEX)
px = np.empty(TEX * TEX * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(TEX, TEX, 4)
mat = src.data.materials[0]
for nd in list(mat.node_tree.nodes):
    if nd.type == 'TEX_IMAGE' and nd.image is not img or nd.type == 'NORMAL_MAP':
        mat.node_tree.nodes.remove(nd)
for i in [i for i in bpy.data.images if i is not img]:
    bpy.data.images.remove(i)
lum = lambda u: float(px[min(TEX - 1, int(u[1] % 1 * TEX)), min(TEX - 1, int(u[0] % 1 * TEX)), :3] @ np.array([0.3, 0.59, 0.11]))

# ── 조각 자리 찾기(원본 모양을 재서): 귀 끝·귀 사이 오목한 곳, 팔 덩이(몸 옆으로 나온 점), 발(배 바닥 아래)
belly = float(V[np.abs(V[:, 0]) < 0.03 * H][:, 2].min())  # 배 바닥 높이
top = V[:, 2].max()
notch = float(V[(np.abs(V[:, 0]) < 0.01) & (V[:, 2] > 0.7 * H)][:, 2].max())  # 두 귀 사이 머리 꼭대기
parts = {}
EAR_SLOPE = 0.35
ARM_R = 0.24      # 팔 자르는 범위(가운데에서 반지름)  # 귀 자르는 평면 기울기(가운데 오목한 곳에서 바깥 아래로)
for side, sg in (('L', 1), ('R', -1)):
    # 귀: 귀 사이 오목한 곳 조금 위를 지나 바깥으로 내려가는 평면
    tip = V[(V[:, 0] * sg > 0) & (V[:, 2] > notch)]
    ey = float(tip[:, 1].mean())
    n = Vector((sg * EAR_SLOPE, 0, 1)).normalized()
    co = Vector((sg * 0.01 * H, ey, notch + 0.006 * H))
    reg = (lambda sg: lambda p: p.z > 0.75 * H and p.x * sg > -0.005)(sg)
    parts['ear_' + side] = (co, n, reg, 0.6)
    # 팔: 몸 옆으로 튀어나온 점 덩이의 가운데·길이 방향 → 바깥을 향한 평면
    arm = V[(V[:, 0] * sg > 0.262 * s) & (V[:, 2] > 0.2 * H) & (V[:, 2] < 0.7 * H) & (V[:, 1] < 0.1 * H)]
    c = Vector(arm.mean(0)); ax = Vector(np.linalg.svd(arm - arm.mean(0))[2][0]).normalized()
    out = Vector((sg, 0, 0)); out = (out - ax * out.dot(ax)).normalized()
    co = c + out * (0.254 * s - c.x * sg) / max(0.3, out.x * sg)
    reg = (lambda c: lambda p: (p - c).length < ARM_R * H)(c)
    parts['arm_' + side] = (co, out, reg, 0.9)
    # 발: 배 바닥 조금 아래의 수평면
    sole = V[(V[:, 2] < 0.04 * H) & (V[:, 0] * sg > 0)]
    fc = sole[:, :2].mean(0); fr = float(np.hypot(*(sole[:, :2] - fc).T).max()) + 0.08 * H
    co = Vector((0, 0, belly - 0.012 * H))
    reg = (lambda fc, fr, sg: lambda p: p.z < belly + 0.03 * H and p.x * sg > 0 and (p.x - fc[0]) ** 2 + (p.y - fc[1]) ** 2 < fr * fr)(fc, fr, sg)
    parts['foot_' + side] = (co, Vector((0, 0, -1)), reg, 0.3)  # 발 윗부분을 얕게 접어 몸 밖으로 안 삐져나오게

pieces = {}
for name, (co, n, reg, k) in parts.items():
    pbm, center, nb, nf = P.cut_part(bm, uv, co, n, reg, k, lum)
    pieces[name] = (pbm, center, n)
    print('CUT %-7s faces %5d  rim %3d  hole tris %3d  center (%.3f %.3f %.3f)' % (name, len(pbm.faces), nb, nf, *center))
print('BODY faces', len(bm.faces), 'islands', len(P.islands(bm)))


def to_obj(name, b):
    me = bpy.data.meshes.new(name); b.to_mesh(me)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    for p in me.polygons:
        p.use_smooth = True
    return o


objs = {'body': to_obj('body', bm)}
for name, (pbm, _, _) in pieces.items():
    objs[name] = to_obj(name, pbm)
for o in objs.values():
    o.data.materials.append(mat)
bpy.data.objects.remove(src)

if STAGE == 'cut':
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'cut.blend'))
    print('SAVED cut.blend')
    sys.exit(0)
import miner_cat_rig as R
import miner_cat_lod as L

# ── 눈 자리(텍스처의 진한 점) + 눈 둘레 살색 → extras(게임 좌표)
eyes, skin = L.find_eyes(objs['body'], px, H)
print('EYES', json.dumps(eyes), 'SKIN', skin)

# ── 가까이 단계: 조각마다 같은 비율로 줄이기 → 뼈대·가중치 → 한 메시로 합침
total = sum(len(o.data.polygons) for o in objs.values())
for o in objs.values():
    L.decimate(o, NEAR_TRIS / total)
near, rig, J = R.build(objs, pieces, H)
near['eyes'] = eyes; near['skin'] = skin
tris = sum(len(p.vertices) - 2 for p in near.data.polygons)
print('NEAR TRIS', tris, 'VERTS', len(near.data.vertices))
if STAGE == 'rig':
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'rig.blend'))
L.export_near(near, rig, os.path.join(WORK, 'miner-cat.glb'))

# ── 중간·멀리 단계(한 덩어리, 꼭짓점 색)
for nm, t in (('miner-cat-lod1', MID_TRIS), ('miner-cat-lod2', FAR_TRIS)):
    o = L.make_lod(fused, nm, t, px, eyes, skin, H)
    o['eyes'] = eyes; o['skin'] = skin
    L.export_lod(o, os.path.join(WORK, nm + '.glb'))
    print('LOD', nm, 'TRIS', len(o.data.polygons))

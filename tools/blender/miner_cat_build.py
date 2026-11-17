# 새 광부 고양이(게임 캐릭터) 만들기: 참고그림/캐릭터-원본.glb(Tripo, 뼈 없음·한 덩어리) → public/models/miner-cat*.glb
# 사용: sh tools/blender/build_miner_cat.sh  (블렌더 배경 실행 → gltfpack 압축). 다시 돌리면 같은 결과.
#  1) 가져오기 → 겹친 점 합치기 → 크림색을 기준 그림(참고그림/캐릭터-파츠-전신.png)에 맞게 밝고 덜 복숭아빛으로
#  2) 평면으로 팔·발·꼬리 떼기(귀는 몸과 한 겉면으로 두고 가중치만, 원본은 떨어진 섬이 없어 위치로 자름, miner_cat_parts.py). 꼬리는 따로 조각(뿌리를 막음) + 뭉툭 꼬리(둥근 뿌리)
#  3) 게임 크기(키 1.06, 발바닥 y=0, 앞 = 게임 +z) → 가까이 단계 줄이기(약 2,150 삼각형) → 뼈대 21개·가중치(miner_cat_rig.py)
#  4) 중간·멀리 단계: 자르기 전 한 덩어리를 줄이고(약 500·150) 텍스처 색을 꼭짓점 색으로 굽고, 꼬리 점마다 UV.x = 꼬리 따라 잰 길이(0 뿌리 ~ 1 끝)
#     → 게임 셰이더가 꼬리를 접거나(뭉툭) 흔든다. 떼어 낸 꼬리(약 120 삼각형, 든 꼬리·떨어진 꼬리·황금 꼬리 공용)는 miner-cat-tail.glb
#  5) 텍스처는 색 1024 한 장만, 눈 자리·눈 둘레 살색·꼬리 뿌리는 메시 extras 로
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

H = 1.06          # 게임 키(avatar.ts avatarHeight = U × 1.06)
TEX = 1024        # 게임 텍스처 크기
NEAR_TRIS = 2000  # 가까이 단계(뭉툭 꼬리 포함, 2,300 이하. 40명일 때 캐릭터 몫 3만 삼각형 안에 들게)
MID_TRIS, FAR_TRIS, TAIL_TRIS = 460, 150, 120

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

# ── 텍스처: 색 1024 한 장(요철 이미지는 폰에서 효과가 작아 뺌) + 크림색 고치기
img = [i for i in bpy.data.images if 'basecolor' in i.name][0]
img.scale(TEX, TEX)
px = np.empty(TEX * TEX * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(TEX, TEX, 4)
# 크림색(채도 낮은 밝은 털): 원본(254,220,182)은 기준 그림 배 색(약 252,228,203)보다 복숭아빛 → 채도만 조금 줄이고 고르게 밝힘.
#  예전엔 파랑 쪽으로 밀어(×1.06) 회색빛이 돌았음 → 따뜻한 크림(채도 약 0.2) 유지. 그늘 쪽 따뜻함은 게임 셰이더(cat2Mat 의 cat2Warm)가 더함.
#  주황 털(채도 0.45 넘음)은 그대로(팀 회색 셰이더가 채도로 주황을 고름)
rgb = px[..., :3]; mx = rgb.max(-1, keepdims=True); mn = rgb.min(-1, keepdims=True)
sat = (mx - mn) / np.maximum(mx, 1e-3)
k = 1 - np.clip((sat - 0.3) / (0.46 - 0.3), 0, 1); k = k * k * (3 - 2 * k)  # 1 = 크림, 0 = 주황
lumv = rgb @ np.array([0.3, 0.59, 0.11], np.float32)
cream = lumv[..., None] + (rgb - lumv[..., None]) * 0.74  # 채도 74%
cream = cream * np.array([1.03, 1.03, 1.02], np.float32) + 0.012  # 고르게 살짝 밝게(색조는 그대로 따뜻하게)
px[..., :3] = np.clip(rgb + (cream - rgb) * k * (mx > 0.35), 0, 1)
img.pixels.foreach_set(px.ravel())
mat = src.data.materials[0]
for nd in list(mat.node_tree.nodes):
    if nd.type == 'TEX_IMAGE' and nd.image is not img or nd.type == 'NORMAL_MAP':
        mat.node_tree.nodes.remove(nd)
for i in [i for i in bpy.data.images if i is not img]:
    bpy.data.images.remove(i)
lum = lambda u: float(px[min(TEX - 1, int(u[1] % 1 * TEX)), min(TEX - 1, int(u[0] % 1 * TEX)), :3] @ np.array([0.3, 0.59, 0.11]))

# ── 조각 자리 찾기(원본 모양을 재서): 귀 끝·귀 사이 오목한 곳, 팔 덩이(몸 옆으로 나온 점), 발(배 바닥 아래), 꼬리(몸 뒤 가운데 줄)
belly = float(V[np.abs(V[:, 0]) < 0.03 * H][:, 2].min())  # 배 바닥 높이
notch = float(V[(np.abs(V[:, 0]) < 0.01) & (V[:, 2] > 0.7 * H)][:, 2].max())  # 두 귀 사이 머리 꼭대기
parts, ears = {}, {}
EAR_SLOPE = 0.35  # 귀 자르는 평면 기울기(가운데 오목한 곳에서 바깥 아래로)
ARM_R = 0.24      # 팔 자르는 범위(가운데에서 반지름)
for side, sg in (('L', 1), ('R', -1)):
    tip = V[(V[:, 0] * sg > 0) & (V[:, 2] > notch)]
    ey = float(tip[:, 1].mean())
    n = Vector((sg * EAR_SLOPE, 0, 1)).normalized()
    co = Vector((sg * 0.01 * H, ey, notch + 0.006 * H))
    reg = (lambda sg: lambda p: p.z > 0.75 * H and p.x * sg > -0.005)(sg)
    ears[side] = (co, n, reg)  # 귀는 떼지 않음(몸과 한 겉면 → 뿌리에 이음매·톱니 없음). 평면 위쪽 점만 귀 뼈 가중치(miner_cat_rig.py)
    arm = V[(V[:, 0] * sg > 0.262 * s) & (V[:, 2] > 0.2 * H) & (V[:, 2] < 0.7 * H) & (V[:, 1] < 0.1 * H)]
    c = Vector(arm.mean(0)); ax = Vector(np.linalg.svd(arm - arm.mean(0))[2][0]).normalized()
    out = Vector((sg, 0, 0)); out = (out - ax * out.dot(ax)).normalized()
    co = c + out * (0.254 * s - c.x * sg) / max(0.3, out.x * sg)
    reg = (lambda c: lambda p: (p - c).length < ARM_R * H)(c)
    parts['arm_' + side] = (co, out, reg, 0.9, 1.0)
    sole = V[(V[:, 2] < 0.04 * H) & (V[:, 0] * sg > 0)]
    fc = sole[:, :2].mean(0); fr = float(np.hypot(*(sole[:, :2] - fc).T).max()) + 0.08 * H
    co = Vector((0, 0, belly - 0.012 * H))
    reg = (lambda fc, fr, sg: lambda p: p.z < belly + 0.03 * H and p.x * sg > 0 and (p.x - fc[0]) ** 2 + (p.y - fc[1]) ** 2 < fr * fr)(fc, fr, sg)
    parts['foot_' + side] = (co, Vector((0, 0, -1)), reg, 0.3, 0.8)  # 발 윗부분을 얕게 접고 오므려 몸 밖으로 안 삐져나오게(밝은 턱 없앰)

# 꼬리: 몸 뒤로 나온 꼬리 가운데 줄 → 몸에서 나오는 곳(T0)에서 줄 방향으로 자름
TP, TR = P.tail_line(V, H)
TS = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(TP, axis=0), axis=1))])
tat = lambda x: Vector([float(np.interp(x, TS, TP[:, k])) for k in range(3)])
T_CUT = float(os.environ.get("TCUT", "0.07")) * H
T0 = tat(T_CUT)
TN = (tat(T_CUT + 0.06 * H) - tat(max(0.0, T_CUT - 0.03 * H))); TN.z *= 0.5; TN.normalize()  # 아래로 숙인 만큼은 덜(엉덩이를 덜 먹게)
treg = lambda p: P.line_dist(TP, np.array(p))[0] < TR * 1.9 and p.z < 0.42 * H
parts['tail'] = (T0, TN, treg, 0.15, 0.12)  # 뿌리 막음: 휜 꼬리 전체를 평면에 비추면 넓은 판이 몸 밖으로 나와서, 안쪽 반은 가운데로 오므린 둥근 마개로

pieces = {}
for name, (co, n, reg, k, shr) in parts.items():
    pbm, center, nb, nf = P.cut_part(bm, uv, co, n, reg, k, lum, shr)
    pieces[name] = (pbm, center, n)
    print('CUT %-7s faces %5d  rim %3d  hole tris %3d  center (%.3f %.3f %.3f)' % (name, len(pbm.faces), nb, nf, *center))
print('BODY faces', len(bm.faces), 'islands', len(P.islands(bm)))
body_cut = bm.copy()  # 꼬리 뗀 몸(중간·멀리 단계에서 꼬리 점 가리기)


def to_obj(name, b):
    me = bpy.data.meshes.new(name); b.to_mesh(me)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    for p in me.polygons:
        p.use_smooth = True
    return o


objs = {'body': to_obj('body', bm)}
for name, (pbm, _, _) in pieces.items():
    objs[name] = to_obj(name, pbm)
# 뭉툭 꼬리: 자른 자리에 둥근 혹(꼬리가 없을 때만 보임)
tail_full = pieces['tail'][0].copy()
objs['tail_stub'] = to_obj('tail_stub', P.stub(Vector(pieces['tail'][1]), TN, TR, tail_full))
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
TC = Vector(pieces['tail'][1])  # 꼬리 뿌리(자른 고리 가운데)
troot = L.G(TC)

# ── 가까이 단계: 조각마다 같은 비율로 줄이기 → 뼈대·가중치 → 한 메시로 합침
stub_tris = len(objs['tail_stub'].data.polygons)
total = sum(len(o.data.polygons) for n_, o in objs.items() if n_ != 'tail_stub')
ear_info = R.ear_info(objs['body'], ears, H)  # 줄이기 전(촘촘한 겉면)에서 귀 뿌리 고리·끝을 잼
for n_, o in objs.items():
    if n_ != 'tail_stub':
        hi = L.hi_copy(o)  # 줄이기 전 겉면: 법선을 옮겨 와 줄인 뒤에도 매끈하게(각진 면 줄임)
        L.decimate(o, (NEAR_TRIS - stub_tris) / total)
        L.transfer_normals(o, hi)
near, rig, J = R.build(objs, pieces, H, TP, TC, ear_info)
near['eyes'] = eyes; near['skin'] = skin; near['tailRoot'] = troot
tris = sum(len(p.vertices) - 2 for p in near.data.polygons)
print('NEAR TRIS', tris, 'VERTS', len(near.data.vertices))
if STAGE == 'rig':
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'rig.blend'))
L.export_near(near, rig, os.path.join(WORK, 'miner-cat.glb'))

# ── 중간·멀리 단계(한 덩어리, 꼭짓점 색, UV.x = 꼬리 길이)
for nm, t in (('miner-cat-lod1', MID_TRIS), ('miner-cat-lod2', FAR_TRIS)):
    o = L.make_lod(fused, nm, t, px, eyes, skin, H)
    L.tail_param(o, tail_full, body_cut, TP, TC)
    o['eyes'] = eyes; o['skin'] = skin; o['tailRoot'] = troot
    L.export_lod(o, os.path.join(WORK, nm + '.glb'), uv=True)
    print('LOD', nm, 'TRIS', len(o.data.polygons))

# ── 떼어 낸 꼬리(가벼운 모양, 뿌리 = 원점)
o = L.make_lod(tail_full, 'miner-cat-tail', TAIL_TRIS, px, [], skin, H)
o.data.transform(Matrix.Translation(-TC))
o['tailRoot'] = troot
L.export_lod(o, os.path.join(WORK, 'miner-cat-tail.glb'))
print('LOD tail TRIS', len(o.data.polygons))

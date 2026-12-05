# 거실 품질 견본: 바탕 질감 만들기(그냥 파이썬 + PIL + numpy, 블렌더 아님).
# 받은 CC0 사진 질감(Poly Haven, _원본모델/house/dl/ph)에서 '결(명암 무늬)'만 뽑아 우리 색표(색 3~5개)로 다시 칠한다.
# 결과: _원본모델/house/tex/*.jpg → house_room.py 가 재질에 붙이고, glTF 로 내보낼 때 WebP 로 바뀐다.
# 사용: python tools/blender/house_tex.py   (build_house.sh 가 부름)
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, '_원본모델', 'house', 'dl', 'ph')
OUT = os.path.join(ROOT, '_원본모델', 'house', 'tex')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)


def load(name, size=1024):
    im = Image.open(os.path.join(SRC, name + '_diff_1k.jpg')).convert('RGB')
    if im.size != (size, size):
        im = im.resize((size, size), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255.0


def hexc(h):
    return np.array([int(h[i:i + 2], 16) / 255.0 for i in (1, 3, 5)], np.float32)


def lum(a):
    return a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722


def detail(a, contrast):
    """명암 무늬만: 평균 1 둘레로 contrast 배만큼 흔들림"""
    L = lum(a)
    L = L / max(L.mean(), 1e-4)
    return 1.0 + (L - 1.0) * contrast


def save(a, name, q=90):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, name), quality=q)
    print('TEX', name, a.shape)


def recolor(a, col, contrast, warm=0.0):
    d = detail(a, contrast)[..., None]
    return col[None, None, :] * d


# 1) 마루: 밝은 오크 강마루(laminate_floor_02 의 결 + 원래 색을 따뜻하게 당김). 한 장 = 1.6 m
fl = load('laminate_floor_02')
L = lum(fl)[..., None]
oak = hexc('#c9a680')
f = fl / np.maximum(fl.mean(axis=(0, 1)), 1e-4) * oak  # 원래 판마다 색 차이는 살리고 평균 색만 옮김
f = f * 0.55 + oak * (L / L.mean()) * 0.45
save(f, 'floor.jpg')

# 2) 오크 무늬목(거실장·협탁·소파 다리): oak_veneer_01, 조금 밝게
ov = load('oak_veneer_01')
save(ov / ov.mean(axis=(0, 1)) * hexc('#cfae86'), 'oak.jpg')

# 3) 소파 천(그레이지 리넨): rough_linen 의 결
save(recolor(load('rough_linen'), hexc('#b7ada0'), 0.9), 'linen.jpg')

# 4) 쿠션 천(테라코타): hessian 결은 굵어서 bi_stretch 결
save(recolor(load('bi_stretch'), hexc('#bd7650'), 1.4), 'cushion.jpg')

# 5) 러그(크림 + 테두리 띠): knitted_fleece 결을 4번 반복해 1024 한 장 = 러그 전체(2.0 × 1.4 m)
kf = load('knitted_fleece', 512)
kd = detail(kf, 1.6)
k4 = np.tile(kd, (2, 2))
rug = hexc('#e7dccb')[None, None, :] * k4[..., None]
H, W = rug.shape[:2]
yy, xx = np.mgrid[0:H, 0:W]
u, v = xx / W * 2.0, yy / H * 1.4  # 미터
edge = np.minimum(np.minimum(u, 2.0 - u), np.minimum(v, 1.4 - v))
band = ((edge > 0.10) & (edge < 0.135)) | ((edge > 0.155) & (edge < 0.165))
rug[band] *= hexc('#b9a586') / hexc('#e7dccb')
save(rug, 'rug.jpg')

# 6) 아트월 포셀린 타일(밝은 그레이지, 옅은 결): 한 장 = 타일 2장(가로 0.6 × 2, 세로 1.2 m), 줄눈 2 mm
def fbm(n, octaves=5, seed=0):
    r = np.random.default_rng(seed)
    acc = np.zeros((n, n), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        s = 4 * 2 ** o
        g = r.normal(0, 1, (s, s)).astype(np.float32)
        g = np.asarray(Image.fromarray(g).resize((n, n), Image.BICUBIC), np.float32)
        acc += g * amp; tot += amp; amp *= 0.5
    return acc / tot


T = np.empty((1024, 1024), np.float32)
for half, sd in ((slice(0, 512), 1), (slice(512, 1024), 2)):  # 타일 두 장의 결을 다르게
    n = fbm(1024, 6, sd)[:, :512]
    yy, xx = np.mgrid[0:1024, 0:512].astype(np.float32)
    w = fbm(1024, 4, sd + 10)[:, :512]
    vein = np.abs(np.sin((xx * 0.55 + yy * 0.32) / 1024 * 9.0 + w * 5.0)) ** 0.25  # 가늘고 옅은 결
    T[:, half] = 1.0 + n * 0.035 - (1.0 - vein) * 0.07
tile = hexc('#dcd7cf')[None, None, :] * T[..., None]
g = 2  # 줄눈 두께(px) ≈ 1024 px / 1.2 m 에서 2 mm 남짓
grout = hexc('#b9b2a8')
for x0 in (0, 511, 1022):
    tile[:, max(0, x0):x0 + g] = grout
tile[:g, :] = grout
tile[-g:, :] = grout
save(tile, 'tile.jpg')

# 7) 벽지(실크 벽지 느낌의 아주 옅은 결) · 천장(무늬 없음은 단색)
wp = load('beige_wall_001', 512)
wd = detail(wp, 2.0)
noise = rng.normal(0, 1, (512, 512)).astype(np.float32)
noise = np.asarray(Image.fromarray(((noise * 0.15 + 0.5) * 255).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255 - 0.5
# 벽지: 실제 사진처럼 거의 흰 벽(살짝 따뜻하게)
wall = hexc('#f1efea')[None, None, :] * (wd + noise * 0.05)[..., None]
save(wall, 'wall.jpg')

# 8) 바깥 맞은편 아파트 동(먼 배경): 옅은 하늘빛 안개 속 창문 줄. 1024×512
B = np.ones((512, 1024, 3), np.float32) * hexc('#dfe6ec')
for fy in range(0, 512, 26):
    for wx in range(8, 1024, 64):
        B[fy + 8:fy + 20, wx:wx + 40] = hexc('#b9c6d2')
        B[fy + 8:fy + 20, wx + 44:wx + 56] = hexc('#cfd8e0')
    B[fy + 22:fy + 25, :] = hexc('#eef1f3')
save(B, 'apt.jpg', 85)

# 9) 스탠드 에어컨 앞판(무풍 구멍): 흰 판에 아주 작은 회색 점 격자. 한 장 = 0.3 × 0.6 m
A = np.ones((512, 256, 3), np.float32) * hexc('#f2f1ee')
yy, xx = np.mgrid[0:512, 0:256]
dots = ((xx % 8 - 3.5) ** 2 + (yy % 8 - 3.5) ** 2) < 3.2
A[dots] = hexc('#c9ccd0')
save(A, 'acgrill.jpg', 92)

# 10) 주방 상판(흰 엔지니어드 스톤, 11-23): 거의 흰 바탕 + 아주 작은 회색·베이지 알갱이 + 옅은 구름 결. 한 장 = 1 m
Q = hexc('#f0eee9')[None, None, :] * (1.0 + fbm(512, 5, 21)[..., None] * 0.025)
qr = np.random.default_rng(3)
for _ in range(2600):
    y, x = qr.integers(0, 512, 2)
    s = qr.integers(1, 3)
    Q[y:y + s, x:x + s] = hexc(['#cfcac2', '#b8b2a8', '#e2dbd0', '#a9a39a'][qr.integers(0, 4)])
save(Q, 'quartz.jpg', 88)

# 11) 라탄 빨래 바구니 결: 가로 씨줄이 세로 날줄 위아래로 엇갈려 지나감(바구니 엮음), 따뜻한 등나무 색. 한 장 = 0.3 m
n = 256
yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
row, col = (yy // 16).astype(int), (xx // 16).astype(int)
over = (row + col) % 2 == 0
fy, fx = (yy % 16) / 16, (xx % 16) / 16
weft = np.sin(fy * np.pi) ** 0.6          # 가로 줄 둥근 단면
warp = np.sin(fx * np.pi) ** 0.6
sh = np.where(over, 0.55 + 0.45 * weft * (0.75 + 0.25 * np.sin(fx * np.pi)), 0.55 + 0.45 * warp * (0.75 + 0.25 * np.sin(fy * np.pi)))
fib = 1.0 + fbm(n, 4, 31) * 0.08
W_ = hexc('#c9a678')[None, None, :] * (sh * fib)[..., None]
save(W_, 'weave.jpg', 88)

# 12) 사이잘 밧줄(캣타워 기둥): 가로로 감긴 굵은 줄(한 줄 약 1 cm) + 비스듬한 꼬임 + 거친 섬유. 한 장 = 0.25 m
n = 256
yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
band = np.sin((yy % 10) / 10 * np.pi) ** 0.5
twist = 0.85 + 0.15 * np.sin((xx * 0.35 + yy * 1.2) * 0.9)
fib = 1.0 + fbm(n, 5, 41) * 0.12
S_ = hexc('#cdb58e')[None, None, :] * (0.55 + 0.45 * band * twist * fib)[..., None]
save(S_, 'sisal.jpg', 88)

# ---- 골목 끝 장면(11-24, tools/blender/alley_*.py) ----
# 13) 붉은 벽돌(한국 빌라 적벽돌): 길이쌓기 무늬를 직접 그림(한 장 = 2 m, 벽돌 20 × 6 cm · 줄눈 8 mm, 장마다 붉은 갈색 조금씩 다름)
#     + brick_wall_02 사진 밝기를 거친 결로만 얹음
n = 1024
br = load('brick_wall_02')
grit = detail(br, 0.35)
yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
row = (yy // 32).astype(int)
bx = (xx + (row % 2) * 51.2) % 102.4
by = yy % 32
joint = (bx < 4) | (by < 4)
bid = (row * 10 + ((xx + (row % 2) * 51.2) // 102.4).astype(int) % 10) % 9973
rr = np.random.default_rng(13)
pal = np.array([hexc(c) for c in ('#8e4536', '#7f3d31', '#96503d', '#874234', '#7a3a2f', '#9a5642')])
cols = pal[rr.integers(0, len(pal), 9973)] * rr.uniform(0.9, 1.08, (9973, 1))
B2 = np.where(joint[..., None], hexc('#a8a197')[None, None, :], cols[bid]) * grit[..., None]
save(B2, 'brick_kr.jpg', 86)
# 14) 골목 아스팔트(조금 어둡게, 금 간 결 그대로). 한 장 = 3 m
asp = load('asphalt_02')
save(asp / asp.mean(axis=(0, 1)) * hexc('#5d5d5c'), 'asphalt.jpg', 84)
# 15) 콘크리트(배수로·필로티 기둥·담장 갓): 밝은 회색으로. 한 장 = 1.5 m
co = load('concrete_floor_01', 512)
save(recolor(co, hexc('#a9a6a0'), 0.35), 'concrete.jpg', 84)
# 16) 바깥 미장 벽(베이지): beige_wall_001 결. 한 장 = 2 m
save(recolor(load('beige_wall_001', 512), hexc('#d9cbb2'), 1.6), 'plaster.jpg', 86)

# ---- 아이방(11-27, tools/blender/house_kids.py) ----
# 17) 아이방 벽지: 거실 벽지 결 그대로, 아주 연한 세이지
save(hexc('#e3eadf')[None, None, :] * (wd + noise * 0.05)[..., None], 'kwall.jpg')
# 18) 자작(이층 침대·서랍장 상판·책상): 오크 무늬목 결을 더 밝고 노르스름하게
save(np.asarray(Image.fromarray((np.clip(ov / ov.mean(axis=(0, 1)) * hexc('#e4cda6'), 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS), np.float32) / 255, 'birch.jpg')  # 512 = 아이방 받는 양 줄이기
# 19) 아이 이불(하늘빛 리넨 결)
save(recolor(load('rough_linen', 512), hexc('#bcd3e2'), 0.9), 'kbed.jpg')
# 20) 아이방 러그(연한 하늘 회색 니트 + 크림 테두리 띠). 한 장 = 러그 전체(1.4 × 1.2 m)
kr = hexc('#d8e2e4')[None, None, :] * k4[..., None]
H2, W2 = kr.shape[:2]
yy, xx = np.mgrid[0:H2, 0:W2]
u, v = xx / W2 * 1.4, yy / H2 * 1.2
edge = np.minimum(np.minimum(u, 1.4 - u), np.minimum(v, 1.2 - v))
kr[edge < 0.07] *= hexc('#f3ede2') / hexc('#d8e2e4')
kr[(edge > 0.1) & (edge < 0.112)] *= hexc('#efd48f') / hexc('#d8e2e4')
save(np.asarray(Image.fromarray((np.clip(kr, 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS), np.float32) / 255, 'krug.jpg')

# ---- 서재(11-28, tools/blender/house_study.py) ----
# 21) 호두나무 무늬목(책장·책상 상판·액자): 오크 무늬목 결을 짙은 호두색으로(대비를 조금 키움)
wv = ov / ov.mean(axis=(0, 1))
wv = 1.0 + (wv - 1.0) * 1.35
save(np.asarray(Image.fromarray((np.clip(wv * hexc('#7a5639'), 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS), np.float32) / 255, 'walnut.jpg')
# 22) 서재 러그(짙은 청회색 니트 + 크림 테두리 띠 둘). 한 장 = 러그 전체(2.1 × 1.6 m)
sr = hexc('#5b6670')[None, None, :] * k4[..., None]
u, v = xx / W2 * 2.1, yy / H2 * 1.6
edge = np.minimum(np.minimum(u, 2.1 - u), np.minimum(v, 1.6 - v))
sr[(edge > 0.08) & (edge < 0.1)] *= hexc('#e8dcc4') / hexc('#5b6670')
sr[(edge > 0.125) & (edge < 0.133)] *= hexc('#cf9f55') / hexc('#5b6670')
save(np.asarray(Image.fromarray((np.clip(sr, 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS), np.float32) / 255, 'srug.jpg')

# ---- 안방(11-28, tools/blender/house_bed.py) ----
# 23) 안방 벽지: 거실 벽지 결 그대로, 아주 연한 따뜻한 분홍 베이지
save(hexc('#ece2da')[None, None, :] * (wd + noise * 0.05)[..., None], 'bwall.jpg')
# 24) 이불(귀리색 리넨 결)
save(recolor(load('rough_linen', 512), hexc('#e6dccb'), 0.9), 'bbed.jpg')
# 25) 안방 러그(모래색 니트 + 테라코타 테두리 띠). 한 장 = 러그 전체(2.05 × 1.25 m)
br = hexc('#d9cdb8')[None, None, :] * k4[..., None]
u, v = xx / W2 * 2.05, yy / H2 * 1.25
edge = np.minimum(np.minimum(u, 2.05 - u), np.minimum(v, 1.25 - v))
br[(edge > 0.07) & (edge < 0.095)] *= hexc('#c4825f') / hexc('#d9cdb8')
br[(edge > 0.12) & (edge < 0.128)] *= hexc('#8fae94') / hexc('#d9cdb8')
save(np.asarray(Image.fromarray((np.clip(br, 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS), np.float32) / 255, 'brug.jpg')

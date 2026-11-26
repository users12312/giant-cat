# 시장 바탕 질감 만들기(그냥 파이썬 + PIL + numpy, 블렌더 아님). house_tex.py 와 같은 방식:
# 받은 CC0 사진 질감(Poly Haven, _원본모델/house/dl/ph)에서 '결(명암 무늬)'만 뽑아 시장 색표로 다시 칠하거나, 무늬를 코드로 그린다.
# 결과: _원본모델/house/tex/mk_*.jpg (house_lib.mat 이 같은 폴더에서 읽음) → market_build.py 재질 → glTF 로 내보낼 때 WebP.
# 사용: python tools/blender/market_tex.py   (build_market.sh 가 부름). 글자·상표 없음.
import os
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, '_원본모델', 'house', 'dl', 'ph')
OUT = os.path.join(ROOT, '_원본모델', 'house', 'tex')
os.makedirs(OUT, exist_ok=True)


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
    L = lum(a)
    L = L / max(L.mean(), 1e-4)
    return 1.0 + (L - 1.0) * contrast


def fbm(n, octaves=5, seed=0, m=None, base=4):
    r = np.random.default_rng(seed)
    m = m or n
    acc = np.zeros((n, m), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        s = base * 2 ** o
        g = r.normal(0, 1, (s, s)).astype(np.float32)
        g = np.asarray(Image.fromarray(g).resize((m, n), Image.BICUBIC), np.float32)
        acc += g * amp; tot += amp; amp *= 0.5
    return acc / tot


def save(a, name, q=88):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, name), quality=q)
    print('TEX', name, a.shape)


# 1) 시장 바닥: 따뜻한 회색 콘크리트(오래 닦인 결) + 3 m 마다 줄눈 + 물 얼룩. 한 장 = 3 m
#    (v2) 점무늬가 시끄럽지 않게: 사진 결은 흐리게·약하게, 대신 큰 닳음·물 자국(낮은 주파수)과 가는 금
n = 1024
co = np.asarray(Image.fromarray((load('concrete_floor_01') * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6)), np.float32) / 255.0
d = detail(co, 0.13)
wear = fbm(n, 3, 53) * 0.07 + fbm(n, 5, 51) * 0.035          # 큰 닳음(밝고 어두운 넓은 얼룩)
wet = np.clip(fbm(n, 4, 52) * 2.2 - 0.55, 0, 1) * 0.07         # 물 자국(가끔 짙게)
F = hexc('#9e978b')[None, None, :] * (d + wear - wet)[..., None]
rr = np.random.default_rng(54)
for _ in range(14):                                            # 가는 금(짧은 꺾인 선)
    x, y = rr.uniform(0, n, 2); a = rr.uniform(0, np.pi)
    for k in range(int(rr.uniform(40, 160))):
        a += rr.normal(0, 0.25); x = (x + np.cos(a)) % n; y = (y + np.sin(a)) % n
        F[int(y), int(x)] *= 0.78
F[:3, :] *= 0.7; F[:, :3] *= 0.7       # 줄눈(한 장 끝)
F[-2:, :] *= 0.8; F[:, -2:] *= 0.8
save(F, 'mk_floor.jpg', 84)

# 2) 천막 띠 그림(차양 4색을 한 장에 가로 띠로): 띠마다 세로 줄무늬 · 단색. v = 띠 번호(0 위 → 3 아래), u 는 1 m 반복
#    0 파랑·흰 줄(생선) · 1 테라코타 단색(과일) · 2 초록·크림 줄(채소) · 3 크림 단색(곡물·떡)
W, Hb = 512, 128
lin_ = detail(load('rough_linen', 512), 1.0)
bands = []
specs = [('#4a6c88', '#e4dfd3', 6), ('#a8664c', None, 0), ('#5f7d58', '#ddd5c0', 5), ('#d2c7ad', None, 0)]   # (v2) 채도 낮춤
xx = np.arange(W)[None, :].repeat(Hb, 0)
for k, (a, b, nstr) in enumerate(specs):
    col = np.empty((Hb, W, 3), np.float32); col[:] = hexc(a)
    if b:
        stripe = ((xx * nstr // W) % 2 == 1)
        col[stripe] = hexc(b)
    sh = lin_[k * Hb:(k + 1) * Hb, :W][..., None] * 0.6 + 0.4 * (1 + fbm(Hb, 3, 60 + k, W)[..., None] * 0.08)
    sun = 1.0 - 0.05 * np.linspace(0, 1, Hb)[:, None, None]   # 바깥 끝(아래)이 살짝 바램
    bands.append(col * sh * sun)
save(np.concatenate(bands, 0), 'mk_awning.jpg', 88)

# 3) 셔터(골진 아연 판): 가로 골 8 cm + 세로 흐른 때 + 아래쪽 녹. 한 장 = 1 m
n = 512
yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
rib = 0.86 + 0.14 * np.sin((yy % 41) / 41 * np.pi * 2)
streak = 1 + fbm(n, 5, 71)[..., None] * 0.06
grime = np.clip(fbm(n, 3, 72) * 0.5 + 0.2, 0, 1)[..., None]
S = hexc('#a9adae')[None, None, :] * rib[..., None] * streak
S = S * (1 - grime * 0.25) + hexc('#8a7d6c') * grime * 0.25
save(S, 'mk_shutter.jpg', 86)

# 4) 흰 타일(생선 가게 안 벽): 10 cm 정사각 · 회색 줄눈 3 mm, 장마다 미세하게 다름. 한 장 = 1 m
n = 1024
yy, xx = np.mgrid[0:n, 0:n]
tid = (yy // 102) * 11 + (xx // 102)
rr = np.random.default_rng(8)
tv = rr.uniform(0.96, 1.02, 200)[tid % 200]
T = hexc('#ece9e2')[None, None, :] * tv[..., None] * (1 + fbm(n, 4, 81)[..., None] * 0.02)
g = ((yy % 102) < 3) | ((xx % 102) < 3)
T[g] = hexc('#b7b2a8')
save(T, 'mk_tile.jpg', 86)

# 5) 나무 판(평상·좌판·말통): 오래 쓴 소나무 판, 판 폭 15 cm. 한 장 = 1 m
#    (v2) 옹이 점이 많던 바닥재 사진 대신 고른 나뭇결(wood_table_001 의 결만) + 15 cm 판 이음 + 판마다 다른 밝기·닳은 가장자리
wt = load('wood_table_001')
Wd = hexc('#a48262')[None, None, :] * detail(wt, 0.45)[..., None]
xx_ = np.arange(1024)[None, :].repeat(1024, 0)
plank = (xx_ // 154)
Wd *= np.random.default_rng(97).uniform(0.9, 1.06, 8)[plank % 8][..., None]
edge = np.minimum(xx_ % 154, 153 - xx_ % 154)
Wd[edge < 2] *= 0.55
Wd[(edge >= 2) & (edge < 6)] *= 0.9
Wd *= (1 - 0.08 * np.clip(fbm(1024, 4, 98, base=6) * 2, 0, 1))[..., None]
save(Wd, 'mk_wood.jpg', 86)

# 5b) 좌판 합판(v2: 원색 초록 판 대신): 밝은 합판 결 + 가장자리·물 닿은 곳 짙은 얼룩 + 칼자국. 한 장 = 1.2 m
ov = load('oak_veneer_01')
ply = hexc('#b49a76')[None, None, :] * detail(ov, 0.55)[..., None]
stain = np.clip(fbm(1024, 4, 95, base=8) * 2.0 - 0.3, 0, 1)
ply = ply * (1 - 0.12 * stain[..., None])
ply[:6] *= 0.75; ply[-6:] *= 0.75   # 판 이음
rr = np.random.default_rng(96)
for _ in range(60):
    x, y, L, a = rr.uniform(0, 1024), rr.uniform(0, 1024), rr.uniform(10, 50), rr.uniform(0, np.pi)
    for t in np.linspace(0, L, int(L)):
        ply[int(y + np.sin(a) * t) % 1024, int(x + np.cos(a) * t) % 1024] *= 0.8
save(ply, 'mk_ply.jpg', 86)

# 5c) 밖(아스팔트·벽돌)은 거실·골목 그림을 작게(받는 양 줄이기)
for src_, dst_, sz in (('asphalt.jpg', 'mk_asphalt.jpg', 512), ('brick_kr.jpg', 'mk_brick.jpg', 512)):
    Image.open(os.path.join(OUT, src_)).convert('RGB').resize((sz, sz), Image.LANCZOS).save(os.path.join(OUT, dst_), quality=82)
    print('TEX', dst_)

# 6) 지붕 밑 골 철판(데크): 옅은 회백색 · 골 20 cm 마다 그늘 줄. 한 장 = 2 m(u = 골 방향 가로)
n = 512
xx = np.mgrid[0:n, 0:n][1].astype(np.float32)
rib = 0.9 + 0.1 * np.abs(np.sin(xx / n * np.pi * 10)) ** 0.5
D = hexc('#d4d0c8')[None, None, :] * rib[..., None] * (1 + fbm(n, 4, 91)[..., None] * 0.03)
save(D, 'mk_deck.jpg', 86)

# 7) 바깥벽·뒷골목 벽(칠한 시멘트 블록 39 × 19 cm): 크림 칠, 아래 1 m 는 짙은 띠(오염). 한 장 = 2 m
n = 1024
bw = load('beige_wall_001', n)
dd = detail(bw, 1.2)
yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
row = (yy // 97).astype(int)
bx = (xx + (row % 2) * 100) % 200
joint = (bx < 3) | ((yy % 97) < 3)
B = hexc('#ddd3c0')[None, None, :] * dd[..., None]
B[joint] *= 0.86
# (v2) 밋밋함 덜기: 세로로 흘러내린 물때(가로로 좁고 세로로 긴 잡음) + 넓은 때 + 블록마다 칠 얼룩
rr = np.random.default_rng(73)
streak = np.zeros((n, n), np.float32)
for _ in range(70):                       # 세로 물때 줄: 폭 3~14 px, 위에서 아래로 길이 제각각, 점점 옅어짐
    x0, w_, L = int(rr.uniform(0, n)), int(rr.uniform(3, 14)), rr.uniform(0.15, 0.9) * n
    y0 = rr.uniform(0, 0.4) * n
    ys = np.arange(n, dtype=np.float32)
    prof = np.clip(1 - (ys - y0) / L, 0, 1) * (ys >= y0) * rr.uniform(0.3, 1.0)
    for dx in range(w_):
        streak[:, (x0 + dx) % n] = np.maximum(streak[:, (x0 + dx) % n], prof * (1 - abs(dx - w_ / 2) / (w_ / 2 + 1)))
streak *= 1 + fbm(n, 4, 78, base=16) * 0.5
streak = np.asarray(Image.fromarray((np.clip(streak, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4)), np.float32) / 255 * 1.4
grime = np.clip(fbm(n, 3, 74) * 1.5 + 0.1, 0, 1)
bid = (row * 31 + ((xx + (row % 2) * 100) // 200).astype(int) * 13) % 97
blk = np.random.default_rng(75).uniform(0.965, 1.025, 97)[bid]
B = B * blk[..., None] * (1 - 0.1 * streak[..., None] - 0.07 * grime[..., None])
B = B * (1 - 0.06 * streak[..., None]) + hexc('#7d6e58') * 0.04 * streak[..., None]
save(B, 'mk_block.jpg', 86)

# 7b) 벽 아래 칠한 띠(허리 높이 1.1 m 까지, 옛 시장 벽처럼 짙은 초록회색 페인트): 칠 벗겨진 자리·발길에 닿은 때. 한 장 = 2 m
pt = detail(bw, 0.6)
chip = np.clip(fbm(n, 4, 76, base=48) * 3.2 - 2.0, 0, 1)                    # 벗겨진 자리(밑 시멘트)
P_ = hexc('#76817a')[None, None, :] * pt[..., None] * (1 + fbm(n, 4, 77)[..., None] * 0.06)
P_ = P_ * (1 - chip[..., None]) + hexc('#c9bfae') * dd[..., None] * chip[..., None]
P_ *= (1 - 0.18 * np.clip((yy / n - 0.55) * 2.2, 0, 1))[..., None] # 그림 아래쪽(바닥 가까이) = 발길 때
save(P_, 'mk_paint.jpg', 86)

# 8) 플라스틱 상자 옆면(격자 구멍): 흰 바탕(색은 팔레트 대신 재질 띠 — 4색 띠 한 장, 위부터 빨강·파랑·초록·노랑). 한 장 = 상자 옆 0.6 m
W, Hb = 256, 64
bands = []
for k, c in enumerate(('#a5493f', '#46698e', '#56805a', '#c49c4a')):   # (v2) 채도 낮춤
    a = np.empty((Hb, W, 3), np.float32); a[:] = hexc(c)
    y, x = np.mgrid[0:Hb, 0:W]
    hole = ((x % 21) > 6) & ((x % 21) < 17) & ((y % 21) > 6) & ((y % 21) < 17) & (y > 8) & (y < Hb - 8)
    a[hole] *= 0.35
    a[(y < 6) | (y > Hb - 6)] *= 1.08
    a *= (1 + fbm(Hb, 3, 90 + k, W)[..., None] * 0.07)   # (v2) 긁힘·바램
    bands.append(a)
save(np.concatenate(bands, 0), 'mk_crate.jpg', 90)


# 9) 진열 더미 그림(mk_heap.jpg 2048 × 1024 = 칸 8개, 칸 하나 = 0.75 m 정사각): 둥근 더미 윗면에 위에서 내려 비춤.
#    공 하나하나를 그림에 음영까지 그려 넣음(삼각형 없이 '과일이 수북한' 모습). 칸: 0 귤 · 1 사과 · 2 잎채소 · 3 양배추 · 4 무 · 5 쌀 · 6 좁쌀 · 7 콩
CELL = 512
LIGHT = np.array([-0.35, -0.45, 0.82]); LIGHT = LIGHT / np.linalg.norm(LIGHT)


def balls(img, rng_, n, rmin, rmax, cols, spec=0.0, elong=1.0, tip=None, speck=0.0, soft=0.0):
    """칸 그림 위에 공(또는 길쭉한 알) n 개를 뒤에서 앞으로 그림: 구 법선으로 밝기 · 가장자리 어둡게 · 반짝"""
    H_, W_ = img.shape[:2]
    for _ in range(n):
        r = rng_.uniform(rmin, rmax)
        cx, cy = rng_.uniform(0, W_), rng_.uniform(0, H_)
        ang = rng_.uniform(0, np.pi)
        col = cols[rng_.integers(0, len(cols))] * rng_.uniform(0.9, 1.08)
        R = int(r * max(1, elong)) + 2
        for ox in (-W_, 0, W_):          # 가로·세로 이어지게(칸 안에서 반복해도 이음매 없음)
            for oy in (-H_, 0, H_):
                x0, x1 = int(cx + ox - R), int(cx + ox + R)
                y0, y1 = int(cy + oy - R), int(cy + oy + R)
                if x1 < 0 or y1 < 0 or x0 >= W_ or y0 >= H_:
                    continue
                xs, ys = np.arange(max(0, x0), min(W_, x1)), np.arange(max(0, y0), min(H_, y1))
                X, Y = np.meshgrid(xs - (cx + ox), ys - (cy + oy))
                u = (X * np.cos(ang) + Y * np.sin(ang)) / (r * elong)
                v = (-X * np.sin(ang) + Y * np.cos(ang)) / r
                d2 = u * u + v * v
                inside = d2 < 1
                if not inside.any():
                    continue
                nz = np.sqrt(np.clip(1 - d2, 0, 1))
                nx = X / (r * max(1, elong)); ny = Y / r
                lam = np.clip(nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2], 0, 1)
                sh = 0.42 + 0.58 * lam
                sh = sh + (1 - sh) * soft
                c = np.broadcast_to(col, inside.shape + (3,)).copy()
                if tip is not None:   # 길쭉한 알의 한쪽 끝 색(무 = 초록 어깨)
                    c = c * (1 - np.clip(u, 0, 1)[..., None] ** 2) + tip * np.clip(u, 0, 1)[..., None] ** 2
                if speck:
                    c = c * (1 + speck * rng_.normal(0, 1, inside.shape)[..., None])
                out_ = c * sh[..., None] + spec * np.clip(lam, 0, 1)[..., None] ** 24
                sub = img[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1]
                sub[inside] = out_[inside]


def leaves(img, rng_, n, cols):
    """잎채소: 길쭉한 잎 겹침(가운데 잎맥 밝은 줄)"""
    H_, W_ = img.shape[:2]
    for _ in range(n):
        L_, w_ = rng_.uniform(40, 70), rng_.uniform(14, 22)
        cx, cy, ang = rng_.uniform(0, W_), rng_.uniform(0, H_), rng_.uniform(0, np.pi)
        col = cols[rng_.integers(0, len(cols))] * rng_.uniform(0.85, 1.1)
        R = int(L_) + 2
        x0, y0 = int(cx - R), int(cy - R)
        xs, ys = np.arange(max(0, x0), min(W_, x0 + 2 * R)), np.arange(max(0, y0), min(H_, y0 + 2 * R))
        if not len(xs) or not len(ys):
            continue
        X, Y = np.meshgrid(xs - cx, ys - cy)
        u = (X * np.cos(ang) + Y * np.sin(ang)) / L_
        v = (-X * np.sin(ang) + Y * np.cos(ang)) / w_
        inside = (u * u + v * v) < 1
        sh = 0.55 + 0.45 * np.sqrt(np.clip(1 - v * v, 0, 1)) * (0.8 + 0.2 * u)
        c = col * sh[..., None]
        c[np.abs(v) < 0.08] *= 1.25
        sub = img[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1]
        sub[inside] = c[inside]


def grains(img, rng_, base, cols, n, r):
    """곡식: 바탕 + 작은 알 아주 많이(점 + 그늘)"""
    img[:] = base * (1 + fbm(CELL, 4, int(rng_.integers(0, 999)))[..., None] * 0.08)
    ys, xs = rng_.integers(0, CELL, n), rng_.integers(0, CELL, n)
    for k in range(n):
        c = cols[k % len(cols)] * rng_.uniform(0.85, 1.1)
        img[max(0, ys[k] - r):ys[k] + r, max(0, xs[k] - r):xs[k] + r] = c
        img[ys[k] + r:ys[k] + r + 1, max(0, xs[k] - r):xs[k] + r] *= 0.7


heap = np.zeros((2 * CELL, 4 * CELL, 3), np.float32)
rr = np.random.default_rng(21)
cells = []
for k in range(8):
    c = np.zeros((CELL, CELL, 3), np.float32)
    if k == 0:
        c[:] = hexc('#5a2c0c'); balls(c, rr, 220, 24, 28, [hexc('#e8892a'), hexc('#f0962c'), hexc('#d9741c')], spec=0.25, speck=0.04)
    elif k == 1:
        c[:] = hexc('#3a1210'); balls(c, rr, 190, 26, 31, [hexc('#a8302a'), hexc('#b93a2c'), hexc('#c0532e'), hexc('#9a2a26')], spec=0.35)
    elif k == 2:
        c[:] = hexc('#24401c'); leaves(c, rr, 420, [hexc('#6f9a48'), hexc('#5d8a3c'), hexc('#83ad55'), hexc('#4e7a3a')])
    elif k == 3:
        c[:] = hexc('#3e5a28'); balls(c, rr, 70, 56, 64, [hexc('#b9d18f'), hexc('#a9c77f'), hexc('#c6da9e')], spec=0.1)
    elif k == 4:
        c[:] = hexc('#4a5a3a'); balls(c, rr, 110, 22, 26, [hexc('#ece9dc'), hexc('#f2efe6')], elong=3.0, tip=hexc('#a9c27a'))
    elif k == 5:
        grains(c, rr, hexc('#e8e1cf'), [hexc('#f4efe2'), hexc('#d9d0ba')], 9000, 2)
    elif k == 6:
        grains(c, rr, hexc('#d6b35a'), [hexc('#e3c46a'), hexc('#c39a40')], 9000, 2)
    else:
        c[:] = hexc('#3a2418'); balls(c, rr, 1400, 7, 9, [hexc('#8a5a3a'), hexc('#7a4c30'), hexc('#9a6a44')], spec=0.15)
    r_, k_ = divmod(k, 4)
    heap[r_ * CELL:(r_ + 1) * CELL, k_ * CELL:(k_ + 1) * CELL] = c
heap_ = Image.fromarray((np.clip(heap, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((1024, 512), Image.LANCZOS)   # (v2) 곡식·잎만 남아 작게
heap_.save(os.path.join(OUT, 'mk_heap.jpg'), quality=86); print('TEX mk_heap.jpg')

# 10) 얼음(mk_fishice.jpg 512 × 256 = 1.6 × 0.8 m): (v2) 생선은 그림 대신 모델(인스턴싱)로 올리므로 잘게 부순 얼음만
FI = np.zeros((256, 512, 3), np.float32)
ice = fbm(256, 6, 77, 512)
FI[:] = hexc('#d4e1e8') * (1 + ice[..., None] * 0.12)
rr = np.random.default_rng(31)
balls(FI, rr, 1800, 3, 6, [hexc('#e3ecf0'), hexc('#cfdce4'), hexc('#eef3f6'), hexc('#c2d3dc')], spec=0.05, elong=1.8, soft=0.75)    # 얼음 알갱이
save(FI, 'mk_fishice.jpg', 86)

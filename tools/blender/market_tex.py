# 시장 바탕 질감 만들기(그냥 파이썬 + PIL + numpy, 블렌더 아님). house_tex.py 와 같은 방식:
# 받은 CC0 사진 질감(Poly Haven, _원본모델/house/dl/ph)에서 '결(명암 무늬)'만 뽑아 시장 색표로 다시 칠하거나, 무늬를 코드로 그린다.
# 결과: _원본모델/house/tex/mk_*.jpg (house_lib.mat 이 같은 폴더에서 읽음) → market_build.py 재질 → glTF 로 내보낼 때 WebP.
# 사용: python tools/blender/market_tex.py   (build_market.sh 가 부름). 글자·상표 없음.
import os
import numpy as np
from PIL import Image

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


def fbm(n, octaves=5, seed=0, m=None):
    r = np.random.default_rng(seed)
    m = m or n
    acc = np.zeros((n, m), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        s = 4 * 2 ** o
        g = r.normal(0, 1, (s, s)).astype(np.float32)
        g = np.asarray(Image.fromarray(g).resize((m, n), Image.BICUBIC), np.float32)
        acc += g * amp; tot += amp; amp *= 0.5
    return acc / tot


def save(a, name, q=88):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, name), quality=q)
    print('TEX', name, a.shape)


# 1) 시장 바닥: 따뜻한 회색 콘크리트(오래 닦인 결) + 3 m 마다 줄눈 + 물 얼룩. 한 장 = 3 m
n = 1024
co = load('concrete_floor_01')
d = detail(co, 0.28)
stain = fbm(n, 6, 51) * 0.06 + fbm(n, 3, 52) * 0.05
F = hexc('#a49d92')[None, None, :] * (d + stain)[..., None]
F[:3, :] *= 0.72; F[:, :3] *= 0.72       # 줄눈(한 장 끝)
F[-2:, :] *= 0.8; F[:, -2:] *= 0.8
save(F, 'mk_floor.jpg', 86)

# 2) 천막 띠 그림(차양 4색을 한 장에 가로 띠로): 띠마다 세로 줄무늬 · 단색. v = 띠 번호(0 위 → 3 아래), u 는 1 m 반복
#    0 파랑·흰 줄(생선) · 1 테라코타 단색(과일) · 2 초록·크림 줄(채소) · 3 크림 단색(곡물·떡)
W, Hb = 512, 128
lin_ = detail(load('rough_linen', 512), 1.0)
bands = []
specs = [('#3f6f9a', '#e9e4d8', 6), ('#c06a45', None, 0), ('#5e8a52', '#e6dcc3', 5), ('#dccfb2', None, 0)]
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
pl = load('plank_flooring_02')
save(hexc('#ad8458')[None, None, :] * detail(pl, 0.8)[..., None], 'mk_wood.jpg', 86)   # 결(밝기)만 — 원래 색의 분홍기를 뺌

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
B = hexc('#e2d8c6')[None, None, :] * dd[..., None]
B[joint] *= 0.9
save(B, 'mk_block.jpg', 86)

# 8) 플라스틱 상자 옆면(격자 구멍): 흰 바탕(색은 팔레트 대신 재질 띠 — 4색 띠 한 장, 위부터 빨강·파랑·초록·노랑). 한 장 = 상자 옆 0.6 m
W, Hb = 256, 64
bands = []
for k, c in enumerate(('#b8433a', '#3e6b9c', '#4e8a4f', '#d6a63a')):
    a = np.empty((Hb, W, 3), np.float32); a[:] = hexc(c)
    y, x = np.mgrid[0:Hb, 0:W]
    hole = ((x % 21) > 6) & ((x % 21) < 17) & ((y % 21) > 6) & ((y % 21) < 17) & (y > 8) & (y < Hb - 8)
    a[hole] *= 0.35
    a[(y < 6) | (y > Hb - 6)] *= 1.08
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
save(heap, 'mk_heap.jpg', 88)

# 10) 얼음 위 생선 그림(mk_fishice.jpg, 1024 × 512 = 가로 1.6 m(반복) × 세로 0.8 m): 잘게 부순 얼음 + 고등어 두 줄(머리가 아래 = 길 쪽)
FI = np.zeros((512, 1024, 3), np.float32)
ice = fbm(512, 6, 77, 1024)
FI[:] = hexc('#d9e6ec') * (1 + ice[..., None] * 0.12)
rr = np.random.default_rng(31)
balls(FI, rr, 700, 6, 12, [hexc('#e3ecf0'), hexc('#d3e0e7'), hexc('#eef3f6')], spec=0.08, elong=1.4, soft=0.7)    # 얼음 알갱이
for row, cy in enumerate((150, 360)):
    for k in range(7):
        cx = 70 + k * 146 + row * 60
        X, Y = np.meshgrid(np.arange(1024) - cx, np.arange(512) - cy)
        ang = 0.3 if (k + row) % 2 else -0.25
        u = (X * np.sin(ang) + Y * np.cos(ang)) / 118.0    # 몸 길이 방향(세로)
        v = (X * np.cos(ang) - Y * np.sin(ang)) / 30.0
        body = (u * u + v * v * (1 + 0.6 * np.clip(-u, 0, 1))) < 1
        tail = (u < -0.95) & (u > -1.3) & (np.abs(v) < (-u - 0.9) * 2.2)
        side = np.clip(v, -1, 1)
        back = hexc('#2f4a52') * (0.85 + 0.3 * (np.sin(u * 30 + v * 4) > 0.3))[..., None]
        belly = hexc('#c9ced2')
        t_ = np.clip((side + 0.2) * 1.6, 0, 1)[..., None]
        col = back * t_ + belly * (1 - t_)
        sh = 0.6 + 0.4 * np.sqrt(np.clip(1 - v * v, 0, 1))[..., None]
        col = col * sh + 0.25 * (np.clip(1 - np.abs(v + 0.35) * 4, 0, 1) ** 3)[..., None]
        FI[body] = col[body]
        FI[tail] = hexc('#3b5560')
        eye = ((u - 0.78) ** 2 * 900 + (v + 0.1) ** 2 * 60) < 1
        FI[eye] = hexc('#1d2226')
save(FI, 'mk_fishice.jpg', 88)

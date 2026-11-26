# 시장 끝 장면 세트(지붕 위 동네) 질감: 그냥 파이썬 + PIL + numpy(블렌더 아님). market_tex.py 와 같은 방식(CC0 사진 결 + 코드로 그림).
# 받은 CC0 사진 질감(Poly Haven, _원본모델/house/dl/ph): concrete_floor_01 · beige_wall_001 · rough_linen 의 결만 씀.
# 결과: _원본모델/house/tex/mk_roof.jpg(골함석 2장 띠) · mk_poly.jpg(골진 채광 판 바깥) · mk_green.jpg(옥상 초록 방수 칠) ·
#       mk_giwa.jpg(시멘트 기와 2색 띠) · mk_win.jpg(창 유리 4종: 하늘 비침·커튼·블라인드·어두운 방)
# 무늬는 모두 이어 붙여도 이음이 안 보이게(주기 잡음). 글자·상표 없음. 사용: python tools/blender/market_end_tex.py (build_market.sh 가 부름)
import os
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, '_원본모델', 'house', 'dl', 'ph')
OUT = os.path.join(ROOT, '_원본모델', 'house', 'tex')
os.makedirs(OUT, exist_ok=True)


def hexc(h):
    return np.array([int(h[i:i + 2], 16) / 255.0 for i in (1, 3, 5)], np.float32)


def load(name, size):
    im = Image.open(os.path.join(SRC, name + '_diff_1k.jpg')).convert('L').resize((size, size), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255.0
    return a / max(a.mean(), 1e-4)


def tn(h, w, k, seed):
    """이어지는 잡음(주기 = 그림 크기): 흰 잡음을 주파수 k 아래만 남김 → -1~1 근처"""
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.normal(0, 1, (h, w)))
    fy = np.fft.fftfreq(h)[:, None] * h; fx = np.fft.fftfreq(w)[None, :] * w
    f *= np.exp(-(fx ** 2 + fy ** 2) / (2 * k * k))
    a = np.real(np.fft.ifft2(f)).astype(np.float32)
    return a / (a.std() + 1e-6) * 0.5


def soft_tile(a):
    """사진 결(이음 있음) → 가장자리를 맞은편과 섞어 이어지게"""
    n = a.shape[0]
    w = np.minimum(np.arange(n), n - 1 - np.arange(n)) / (n * 0.25)
    w = np.clip(w, 0, 1).astype(np.float32)
    b = np.roll(np.roll(a, n // 2, 0), n // 2, 1)
    m = np.minimum(w[:, None], w[None, :])
    return a * m + b * (1 - m)


def vstretch(a, k=8):
    """세로로 늘인 무늬(흘러내린 때·녹 줄): 가로는 그대로, 세로 해상도만 1/k 로 줄였다 키움"""
    h, w = a.shape
    return np.asarray(Image.fromarray(a).resize((w, max(2, h // k)), Image.BICUBIC).resize((w, h), Image.BICUBIC), np.float32)


def cluster(h, w, seed, k_where=3, k_shape=14, amount=1.0):
    """뭉친 얼룩: 넓은 '있는 곳'(낮은 주파수) × 작은 모양(높은 주파수) — 고르게 흩뿌린 점(얼룩말 무늬)이 안 되게"""
    where = np.clip(tn(h, w, k_where, seed) * 1.6 - 0.35, 0, 1)
    shape = np.clip(tn(h, w, k_shape, seed + 1) * 1.8 - 0.2, 0, 1)
    return np.clip(where * shape * amount, 0, 1)


def save(a, name, q=86):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, name), quality=q)
    print('TEX', name)


# 1) 골함석 지붕(바깥): 골 76 mm(한 장 = 2 m 에 골 26개, u = 골을 가로지름, v = 물 흐르는 쪽). 위 띠 = 아연 회색(녹 흐름), 아래 띠 = 바랜 청색 칠(칠 벗겨짐)
#    판 이음: 가로 0.8 m 마다 겹친 골(짙은 줄), 세로 2 m 마다 겹침(가는 그늘)
W, Hh = 512, 512
u = np.arange(W)[None, :] / W
v = np.arange(Hh)[:, None] / Hh
rib = np.sin(u * 26 * 2 * np.pi)
shade = 0.9 + 0.1 * rib + 0.05 * np.maximum(0, np.sin(u * 26 * 2 * np.pi + 0.9)) ** 8   # 골 마루가 해를 받아 밝은 줄
co = soft_tile(load('concrete_floor_01', W))
bands = []
for k, (base, dirt, rust) in enumerate((('#9da3a5', '#6f6a60', 0.55), ('#6f8ea2', '#5d6460', 0.35))):
    a = np.ones((Hh, W, 3), np.float32) * hexc(base)
    a *= (shade * (0.94 + 0.06 * (co - 1)))[..., None]
    streak = np.clip(tn(Hh, W, 3, 10 + k) * 0.6 + tn(Hh, W, 40, 20 + k) * 0.25 * (0.5 + 0.5 * rib), -1, 1)   # 골 따라 흘러내린 때(세로로 긺)
    streak = np.repeat(np.asarray(Image.fromarray(streak).resize((W, Hh // 8), Image.BICUBIC).resize((W, Hh), Image.BICUBIC)), 1, 0)
    a *= (1 + 0.07 * streak)[..., None]
    rs = np.clip(vstretch(tn(Hh, W, 24, 30 + k), 10) * 1.4 - 0.2, 0, 1) * np.clip(tn(Hh, W, 2, 33 + k) * 1.4, 0, 1) * rust  # 녹: 골 따라 흘러내린 줄, 어떤 판에만
    a = a * (1 - rs[..., None] * 0.6) + hexc('#8a5236') * rs[..., None] * 0.6
    gr = np.clip(tn(Hh, W, 2, 40 + k) * 0.8 + 0.3, 0, 1)[..., None] * 0.18                         # 넓은 먼지
    a = a * (1 - gr) + hexc(dirt) * gr
    if k == 1:   # 칠 벗겨진 자리 = 밑 아연
        chip = cluster(Hh, W, 55, 2, 20, 0.8)[..., None]
        a = a * (1 - chip) + hexc('#a3a7a6') * shade[..., None] * chip
    a[:, (np.arange(W) % 205) < 5] *= 0.72   # 0.8 m 판 겹침
    a[:3] *= 0.8                              # 세로 겹침(2 m)
    bands.append(a)
save(np.concatenate(bands, 0), 'mk_roof.jpg')

# 2) 골진 채광 판(폴리카보네이트) 바깥: 젖빛 흰색에 옅은 초록, 골 7개/m, 아래(처마)쪽 물때·먼지 띠, 가끔 이끼 점. 한 장 = 1 m(u 골 가로)
W = 256
u = np.arange(W)[None, :] / W
v = np.arange(W)[:, None] / W
rib = 0.86 + 0.14 * np.power(np.abs(np.sin(u * 7 * np.pi)), 0.6)
a = np.ones((W, W, 3), np.float32) * hexc('#d9dfd8') * rib[..., None]
dirt = np.clip(tn(W, W, 3, 61) * 0.7 + 0.25, 0, 1) * 0.22
a = a * (1 - dirt[..., None]) + hexc('#8f8f83') * dirt[..., None]
dirt = np.maximum(dirt, np.clip(vstretch(tn(W, W, 10, 63), 8) * 0.5, 0, 1) * 0.12)
moss = cluster(W, W, 62, 2, 30, 0.5)[..., None] * 0.35
a = a * (1 - moss) + hexc('#6e7a55') * moss
save(a, 'mk_poly.jpg')

# 3) 옥상 초록 방수 칠(우레탄): 붓 자국 결 + 덧칠 얼룩 + 갈라짐 + 물 고였던 자리(짙음). 한 장 = 4 m
W = 512
co = soft_tile(load('concrete_floor_01', W))
a = np.ones((W, W, 3), np.float32) * hexc('#5f8a6a') * (0.93 + 0.07 * (co - 1))[..., None]
a *= (1 + 0.08 * tn(W, W, 4, 71))[..., None]
pud = np.clip(tn(W, W, 3, 72) * 1.4 - 0.5, 0, 1)[..., None] * 0.35
a = a * (1 - pud) + hexc('#3f5d4a') * pud
wear = cluster(W, W, 73, 2, 24, 0.9)[..., None] * 0.5
a = a * (1 - wear) + hexc('#9b998f') * (0.95 + 0.05 * (co[..., None] - 1)) * wear   # 칠 벗겨진 시멘트
save(a, 'mk_green.jpg')

# 4) 시멘트 기와(옛 단독주택 지붕): 둥근 골 기와 줄(가로 0.3 m · 세로 0.33 m 단). 위 띠 = 바랜 청기와, 아래 띠 = 주황 기와. 한 장 = 2 m
W, Hh = 512, 512
u = np.arange(W)[None, :] / W
v = np.arange(Hh)[:, None] / Hh
col = np.abs(np.sin(u * 6.5 * 2 * np.pi / 2 * 2))           # 골(둥근 등)
row = (v * 6) % 1.0                                         # 단(아래 끝이 겹쳐 그늘)
ti = (0.72 + 0.28 * np.power(col, 0.5)) * (0.82 + 0.18 * np.clip(row * 3, 0, 1)) * (1 - 0.25 * np.clip((row - 0.9) * 10, 0, 1))
bands = []
for k, (c, d) in enumerate((('#4f6f86', '#59625e'), ('#b0613f', '#6b5a4a'))):
    a = np.ones((Hh, W, 3), np.float32) * hexc(c) * ti[..., None]
    a *= (1 + 0.06 * tn(Hh, W, 24, 80 + k))[..., None]
    g = np.clip(tn(Hh, W, 3, 82 + k) * 0.8 + 0.2, 0, 1)[..., None] * 0.3
    a = a * (1 - g) + hexc(d) * g
    bands.append(a)
save(np.concatenate(bands, 0), 'mk_giwa.jpg')

# 5) 창 4종(가로로 4칸, 칸 하나 = 틀까지 그린 창 한 장): 0 하늘 비침(위 밝음) · 1 커튼 반쯤 · 2 블라인드 · 3 노을 비침
W, Hh = 512, 128
a = np.zeros((Hh, W, 3), np.float32)
v = np.arange(Hh)[:, None] / Hh
for k in range(4):
    c = a[:, k * 128:(k + 1) * 128]
    uu = np.arange(128)[None, :] / 128
    sky = hexc('#9fb5c6') * (1 - v[..., None]) + hexc('#3f4c57') * v[..., None]          # 유리에 비친 하늘(위 밝음 → 아래 어둠)
    sky = sky * (1 + 0.12 * np.clip(1 - np.abs(uu - v * 0.8 - 0.1) * 6, 0, 1)[..., None])  # 비스듬한 빛 띠
    room = np.ones((Hh, 128, 3), np.float32) * hexc('#2c3238')
    if k == 0:
        c[:] = sky
    elif k == 1:
        cur = np.where(uu < 0.42, 1.0, 0.0)[..., None] * (0.9 + 0.1 * np.sin(uu * 60)[..., None])
        c[:] = room * (1 - cur) + hexc('#d9c9a8') * cur
        c[:] = c * 0.75 + sky * 0.25
    elif k == 2:
        sl = 0.8 + 0.2 * np.sin(v * 60)[..., None] * np.ones((1, 128, 1))
        c[:] = hexc('#c8c4b8') * sl * np.where(v < 0.7, 1.0, 0.0)[..., None] + room * np.where(v < 0.7, 0.0, 1.0)[..., None]
        c[:] = c * 0.8 + sky * 0.2
    else:   # 노을 비침(따뜻한 하늘 + 맞은편 지붕선이 비친 짙은 아래쪽)
        warm = hexc('#d9c1a6') * (1 - v[..., None]) + hexc('#5a5650') * v[..., None]
        c[:] = warm * (0.9 + 0.1 * np.clip(1 - np.abs(uu - v * 0.6 - 0.2) * 5, 0, 1)[..., None])
        c[int(Hh * 0.62):] *= 0.72
for k in range(4):   # 알루미늄 창틀(둘레 8 px ≈ 7 cm) + 가운데 미닫이 겹침 살
    c = a[:, k * 128:(k + 1) * 128]
    al = hexc('#c3c6c8')
    c[:8] = al; c[-8:] = al * 0.86; c[:, :8] = al * 0.94; c[:, -8:] = al * 0.94
    c[:, 61:67] = al * 0.9
    c[8:10, 8:-8] *= 0.6   # 틀 안쪽 그늘
save(a, 'mk_win.jpg', 92)

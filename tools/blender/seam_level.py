# 냥님 색 텍스처 이음새 고르기(seam leveling) — 시스템 파이썬(numpy·scipy·Pillow), Blender 필요 없음
#
# 왜: Meshy 텍스처는 UV 조각(섬)마다 색이 조금씩 다르고, 조각 경계 근처 띠에는 옆 섬 색·여백 채움이 넘쳐 들어와 있어
#     볼·주둥이·눈가에 삐죽한 삼각형 조각이 보인다(46배로 키우면 아주 잘 보임). 진단 기록은 seam_repair.py 머리말.
# 방법:
#   1) 조각 밝기 맞추기(Lempitsky & Ivanov 2007 seam leveling, 꼭짓점 단위는 Waechter 2014 꼴): 정점마다 색 보정값 g 를
#      두고, 이음새 양쪽 '띠 바깥(inset px 안쪽)' 색이 같아지도록 + 조각 안 라플라시안 + 작게, 최소제곱으로 푼다.
#      아주 큰 차이(진짜 무늬)는 덜 믿는다(Huber). g 는 삼각형 위 선형 보간으로 텍스처에 더한다.
#   2) 이음새 띠 고르기(seam_repair.band_relevel): 띠 안 저주파만 건너편까지 이은 라플라스 보간으로 바꾸고 털결은 남김.
#      눈동자처럼 어둡거나 대비가 큰 무늬는 손대지 않는다.
#   3) 조각 밖 여백은 가장 가까운 조각 텍셀의 고친 색으로 채운다(mipmap 에서 남의 색이 번지지 않게).
# 쓰는 곳: build_all.sh / build_king.sh 에서 export.py 다음, gltfpack 앞(풀린 GLB 의 색 그림만 바꿈, 크기 그대로, WebP 85).
# 사용: python tools/blender/seam_level.py --color <원본 색 PNG> [--debug 폴더] <기준(최고) GLB> [같은 텍스처 쓰는 GLB ...]
#   기준 GLB 의 메시로 풀고, 나열한 GLB 모두의 색 그림을 바꿔 씀(제자리). --color(무손실 원본)에서 시작하므로 여러 번
#   돌려도 보정이 겹치지 않는다. 숫자: --band(띠 px) --inset(밝기 비교 깊이) --lam --eps --blur
import sys, os, json, struct, io, argparse, time
import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spla
from scipy.sparse.csgraph import connected_components
from scipy import ndimage
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import seam_repair as R  # noqa: E402

# ---------- GLB 읽기·쓰기 ----------
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def glb_read(path):
    b = open(path, 'rb').read()
    assert b[:4] == b'glTF', path
    jl = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + jl])
    o = 20 + jl
    bl = struct.unpack('<I', b[o:o + 4])[0]
    return j, bytearray(b[o + 8:o + 8 + bl])


def glb_write(path, j, bins):
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    bins = bytes(bins) + b'\0' * (-len(bins) % 4)
    total = 12 + 8 + len(js) + 8 + len(bins)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total))
        f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
        f.write(struct.pack('<I4s', len(bins), b'BIN\0')); f.write(bins)


def accessor(j, bins, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]
    dt = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = v.get('byteStride', 0) or dt.itemsize * n
    raw = np.frombuffer(bins, np.uint8, count=stride * (a['count'] - 1) + dt.itemsize * n, offset=off)
    if stride == dt.itemsize * n:
        return raw.view(dt).reshape(a['count'], n).copy()
    rows = np.lib.stride_tricks.as_strided(raw, (a['count'], dt.itemsize * n), (stride, 1))
    return rows.copy().view(dt).reshape(a['count'], n)


def color_image_index(j):
    t = j['textures'][j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]
    return t.get('source', t.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))


def load_mesh(j, bins):
    """모든 프리미티브를 이어 붙임(정점 번호는 프리미티브마다 따로라 이어 붙일 때 밀어 줌)."""
    P, U, T = [], [], []; base = 0
    for m in j['meshes']:
        for p in m['primitives']:
            pos = accessor(j, bins, p['attributes']['POSITION']).astype(np.float64)
            uv = accessor(j, bins, p['attributes']['TEXCOORD_0']).astype(np.float64)
            idx = accessor(j, bins, p['indices']).reshape(-1, 3).astype(np.int64)
            P.append(pos); U.append(uv); T.append(idx + base); base += len(pos)
    return np.concatenate(P), np.concatenate(U), np.concatenate(T)


def replace_image(j, bins, img_i, data, mime):
    """그림 하나의 bufferView 내용을 바꾸고 모든 bufferView 를 다시 줄 세움(4바이트 정렬)."""
    tgt = j['images'][img_i]['bufferView']
    out = bytearray()
    for k, v in enumerate(j['bufferViews']):
        o = v.get('byteOffset', 0)
        chunk = data if k == tgt else bins[o:o + v['byteLength']]
        out += b'\0' * (-len(out) % 4)
        v['byteOffset'] = len(out); v['byteLength'] = len(chunk)
        out += chunk
    j['buffers'][0]['byteLength'] = len(out)
    j['images'][img_i]['mimeType'] = mime
    return out


def image_bytes(j, bins, img_i):
    v = j['bufferViews'][j['images'][img_i]['bufferView']]
    o = v.get('byteOffset', 0)
    return bytes(bins[o:o + v['byteLength']])


# ---------- 메시 정리: 같은 자리·같은 UV 정점은 하나의 미지수 ----------
def build_unknowns(pos, uv, tris, W, H):
    wid = np.unique(np.round(pos / 1e-5).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
    uvk = np.round(uv * np.array([W, H]) * 8).astype(np.int64)  # 1/8 텍셀 안이면 같은 UV
    key = np.stack([wid, uvk[:, 0], uvk[:, 1]], 1)
    _, first, uid = np.unique(key, axis=0, return_index=True, return_inverse=True)
    uid = uid.ravel()
    return wid, uid, first


def charts_of(uid, tris, n):
    t = uid[tris]
    r = np.concatenate([t[:, 0], t[:, 1], t[:, 2]]); c = np.concatenate([t[:, 1], t[:, 2], t[:, 0]])
    g = sp.coo_matrix((np.ones(len(r)), (r, c)), shape=(n, n))
    return connected_components(g, directed=False)[1]


def seam_pairs(wid, uid, tris):
    """3D 로는 같은 변인데 UV 정점이 다른 변 쌍 → (A0, A1, B0, B1) 미지수 번호(끝점은 3D 자리로 짝지음)."""
    tw = wid[tris]; tu = uid[tris]
    ea = np.concatenate([tw[:, [0, 1]], tw[:, [1, 2]], tw[:, [2, 0]]])
    eu = np.concatenate([tu[:, [0, 1]], tu[:, [1, 2]], tu[:, [2, 0]]])
    et = np.tile(np.arange(len(tris)), 3)
    sw = ea[:, 0] > ea[:, 1]
    ea[sw] = ea[sw][:, ::-1]; eu[sw] = eu[sw][:, ::-1]
    order = np.lexsort((ea[:, 1], ea[:, 0]))
    ea, eu, et = ea[order], eu[order], et[order]
    same = np.all(ea[1:] == ea[:-1], 1)
    i = np.nonzero(same)[0]
    diff = np.any(eu[i] != eu[i + 1], 1)
    i = i[diff]
    return np.concatenate([eu[i], eu[i + 1]], 1), et[i], et[i + 1]  # (k, 4), A 쪽 삼각형, B 쪽 삼각형


# ---------- 래스터: 텍셀마다 어느 삼각형인지 ----------
def raster_tri_ids(tri_px, W, H):
    img = Image.new('I', (W, H), 0); d = ImageDraw.Draw(img)
    for k, t in enumerate(tri_px):
        d.polygon([(t[0, 0], t[0, 1]), (t[1, 0], t[1, 1]), (t[2, 0], t[2, 1])], fill=k + 1, outline=k + 1)
    return np.asarray(img, np.int64) - 1  # -1 = 비어 있음


def sample_masked(col, chart_map, pts, charts, r):
    """pts(픽셀 좌표) 둘레 반지름 r 창에서 같은 조각 텍셀만 평균(무늬 결을 지우고 낮은 주파수만 봄)."""
    H, W = chart_map.shape
    oy, ox = np.mgrid[-r:r + 1, -r:r + 1]
    keep = (ox ** 2 + oy ** 2) <= r * r + 0.5
    ox, oy = ox[keep], oy[keep]
    x = np.clip(np.round(pts[:, 0:1] + ox[None]).astype(np.int64), 0, W - 1)
    y = np.clip(np.round(pts[:, 1:2] + oy[None]).astype(np.int64), 0, H - 1)
    m = (chart_map[y, x] == charts[:, None]).astype(np.float64)
    cnt = m.sum(1)
    val = (col[y, x] * m[..., None]).sum(1) / np.maximum(cnt, 1)[:, None]
    return val, cnt


# ---------- 풀기 ----------
def _inward(x0, x1, x2):
    """변 x0→x1 에 수직이고 셋째 점 x2 쪽(조각 안쪽)을 향하는 단위 벡터(픽셀, (k,2))."""
    d = (x1 - x0) / np.maximum(np.abs(x1 - x0), 1e-9)
    nrm = d * 1j
    s = np.sign(np.real(np.conj(nrm) * (x2 - x0)))
    nrm = nrm * np.where(s == 0, 1, s)
    return np.stack([nrm.real, nrm.imag], 1)


def solve(uid, tris, uv_px, col, chart_v, chart_map, pairs, lam, eps, blur, offA, offB, ksamp=6, huber=20.0):
    n = uid.max() + 1
    rows, cols, vals, rhs = [], [], [], []
    r = 0
    # 이음새: 변 위 점 ksamp 개, 양쪽 조각에서 색을 뽑아 차이를 g 로 메움
    ts = (np.arange(ksamp) + 0.5) / ksamp
    A0, A1, B0, B1 = pairs.T
    used = 0
    for t in ts:
        pa = uv_px[A0] * (1 - t) + uv_px[A1] * t + offA
        pb = uv_px[B0] * (1 - t) + uv_px[B1] * t + offB
        fa, ca = sample_masked(col, chart_map, pa, chart_v[A0], blur)
        fb, cb = sample_masked(col, chart_map, pb, chart_v[B0], blur)
        ok = (ca >= 3) & (cb >= 3)
        k = np.nonzero(ok)[0]; m = len(k); used += m
        ri = r + np.arange(m)
        diff = fb[k] - fa[k]
        hw = 1.0 / np.maximum(1.0, np.abs(diff).max(1) / huber)  # 아주 큰 차이(눈 테두리 등 진짜 무늬)는 덜 믿음
        for idx, w in ((A0, 1 - t), (A1, t), (B0, -(1 - t)), (B1, -t)):
            rows.append(ri); cols.append(idx[k]); vals.append(w * hw)
        rhs.append(diff * hw[:, None]); r += m
    # 조각 안 매끄러움: 미지수끼리 이어진 변마다 lam*(g_i - g_j)
    tu = uid[tris]
    e = np.concatenate([tu[:, [0, 1]], tu[:, [1, 2]], tu[:, [2, 0]]])
    e = np.unique(np.sort(e, 1), axis=0); e = e[e[:, 0] != e[:, 1]]
    m = len(e); ri = r + np.arange(m)
    rows += [ri, ri]; cols += [e[:, 0], e[:, 1]]; vals += [np.full(m, lam), np.full(m, -lam)]
    rhs.append(np.zeros((m, 3))); r += m
    # 작게: eps*g
    ri = r + np.arange(n)
    rows.append(ri); cols.append(np.arange(n)); vals.append(np.full(n, eps)); rhs.append(np.zeros((n, 3))); r += n
    A = sp.csr_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(r, n))
    b = np.concatenate(rhs)
    N = (A.T @ A).tocsc()
    lu = spla.splu(N)
    g = np.stack([lu.solve(A.T @ b[:, c]) for c in range(3)], 1)
    # 남은 이음새 차이(전·후) — 숫자로 확인
    k = len(rhs[0]) if rhs else 0
    seam_rows = sum(len(x) for x in rhs[:ksamp])
    before = np.abs(b[:seam_rows]).mean()
    after = np.abs(A[:seam_rows] @ g - b[:seam_rows]).mean()
    return g, used, before, after


def paint(g, uid, tris, tri_px, tri_map, W, H):
    """텍셀마다 삼각형 위 무게중심 좌표로 g 를 보간. 빈 텍셀은 가장 가까운 칠한 텍셀 값."""
    cov = tri_map >= 0
    yy, xx = np.nonzero(cov)
    t = tri_map[yy, xx]
    p = np.stack([xx + 0.5, yy + 0.5], 1)
    a, b_, c = tri_px[t, 0], tri_px[t, 1], tri_px[t, 2]
    v0, v1, v2 = b_ - a, c - a, p - a
    den = v0[:, 0] * v1[:, 1] - v1[:, 0] * v0[:, 1]
    den = np.where(np.abs(den) < 1e-12, 1e-12, den)
    l1 = (v2[:, 0] * v1[:, 1] - v1[:, 0] * v2[:, 1]) / den
    l2 = (v0[:, 0] * v2[:, 1] - v2[:, 0] * v0[:, 1]) / den
    lw = np.clip(np.stack([1 - l1 - l2, l1, l2], 1), 0, 1)
    lw /= np.maximum(lw.sum(1, keepdims=True), 1e-9)
    gv = g[uid[tris[t]]]  # (k,3,3)
    out = np.zeros((H, W, 3))
    out[yy, xx] = (gv * lw[..., None]).sum(1)
    _, (iy, ix) = ndimage.distance_transform_edt(~cov, return_indices=True)
    return out[iy, ix], cov, (iy, ix)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('glbs', nargs='+')
    ap.add_argument('--color', help='무손실 원본 색 PNG(없으면 기준 GLB 의 그림)')
    ap.add_argument('--debug', help='보정값·조각 그림을 남길 폴더')
    ap.add_argument('--lam', type=float, default=0.6)
    ap.add_argument('--eps', type=float, default=0.02)
    ap.add_argument('--blur', type=int, default=4)
    ap.add_argument('--gutter', type=int, default=0, help='조각 밖 몇 px 까지 원래 텍셀을 두고, 그 밖은 가까운 조각 색으로 채움')
    ap.add_argument('--quality', type=int, default=85)
    ap.add_argument('--band', type=int, default=12, help='이음새 띠 너비 px(0 = 띠 고르기 끔)')
    ap.add_argument('--inset', type=float, default=10, help='조각 밝기 비교를 이음새에서 몇 px 안쪽에서')
    a = ap.parse_args()
    t0 = time.time()
    j, bins = glb_read(a.glbs[0])
    ci = color_image_index(j)
    src = Image.open(a.color) if a.color else Image.open(io.BytesIO(image_bytes(j, bins, ci)))
    col = np.asarray(src.convert('RGB'), np.float64)
    H, W = col.shape[:2]
    pos, uv, tris = load_mesh(j, bins)
    tris = tris[(tris[:, 0] != tris[:, 1]) & (tris[:, 1] != tris[:, 2]) & (tris[:, 0] != tris[:, 2])]
    wid, uid, first = build_unknowns(pos, uv, tris, W, H)
    n = uid.max() + 1
    uv_px_v = uv * np.array([W, H])           # glTF UV: (0,0) = 그림 왼쪽 위
    uv_px = uv_px_v[first]                     # 미지수별 픽셀 좌표
    chart_u = charts_of(uid, tris, n)
    tri_px = uv_px_v[tris]
    tri_map = raster_tri_ids(tri_px, W, H)
    tri_chart = chart_u[uid[tris[:, 0]]]
    chart_map = np.where(tri_map >= 0, tri_chart[np.maximum(tri_map, 0)], -1)
    pairs, tri_a, tri_b = seam_pairs(wid, uid, tris)
    nchart = chart_u.max() + 1
    cov = tri_map >= 0
    print('GLB %s  정점 %d  미지수 %d  삼각형 %d  조각 %d  이음새 변 %d  칠한 텍셀 %.1f%%' % (
        os.path.basename(a.glbs[0]), len(pos), n, len(tris), nchart, len(pairs), 100 * cov.mean()))
    he = R.half_edges(pairs, tri_a, tri_b, uid, tris, uv_px, chart_u)
    # 1) 조각끼리 밝기 맞추기: 이음새에서 inset px 안쪽(띠 바깥) 색끼리 비교 → 정점 보정값(낮은 주파수)
    k = len(pairs)
    nA = _inward(he['x0'][:k], he['x1'][:k], he['x2'][:k]); nB = _inward(he['x0'][k:], he['x1'][k:], he['x2'][k:])
    g, used, before, after = solve(uid, tris, uv_px, col, chart_u, chart_map, pairs, a.lam, a.eps, a.blur, nA * a.inset, nB * a.inset)
    print('조각 밝기(이음새 %dpx 안쪽) 차이 평균: 전 %.2f → 후 %.2f  (표본 %d)  보정 평균 %.2f 최대 %.1f' % (
        a.inset, before, after, used, np.abs(g).mean(), np.abs(g).max()))
    corr, _, _ = paint(g, uid, tris, tri_px, tri_map, W, H)
    col0 = col
    col = col + corr
    col1 = col
    # 2) 이음새 띠: 띠 안 저주파를 양쪽 안쪽 색 사이로 이음(털결 유지)
    band = np.zeros((H, W), bool)
    if a.band > 0:
        best, dist = R.nearest_edge(he, chart_map, nchart, cov, a.band + 2)
        col, band = R.band_relevel(col, chart_map, cov, he, best, dist, a.band)
        print('이음새 띠 %dpx: %.1f%% 텍셀 손봄' % (a.band, 100 * band.sum() / cov.sum()))
    _, (iy, ix) = ndimage.distance_transform_edt(~cov, return_indices=True)
    fixed = np.clip(col, 0, 255)
    # 여백 늘리기: 조각에서 gutter px 넘게 떨어진 텍셀은 가장 가까운 조각 텍셀의 고친 색으로
    dist = ndimage.distance_transform_edt(~cov)
    far = dist > a.gutter
    fixed[far] = fixed[iy[far], ix[far]]
    out = Image.fromarray(np.round(fixed).astype(np.uint8))
    buf = io.BytesIO(); out.save(buf, 'WEBP', quality=a.quality, method=6); data = buf.getvalue()
    if a.debug:
        os.makedirs(a.debug, exist_ok=True)
        Image.fromarray(np.clip(corr * 4 + 128, 0, 255).astype(np.uint8)).save(os.path.join(a.debug, 'correction.png'))
        out.save(os.path.join(a.debug, 'leveled.png'))
        Image.fromarray(np.clip(col1, 0, 255).astype(np.uint8)).save(os.path.join(a.debug, 'step1.png'))
        Image.fromarray(np.clip(col0, 0, 255).astype(np.uint8)).save(os.path.join(a.debug, 'step0.png'))
        rng = np.random.default_rng(1).integers(40, 255, (chart_u.max() + 2, 3))
        Image.fromarray(np.where(chart_map[..., None] >= 0, rng[chart_map], 0).astype(np.uint8)).save(os.path.join(a.debug, 'charts.png'))
        st = np.asarray(src.convert('RGB')).copy() // 2
        st[band] = st[band] // 2 + [100, 0, 100]
        Image.fromarray(st.astype(np.uint8)).save(os.path.join(a.debug, 'band.png'))
    for path in a.glbs:
        jj, bb = glb_read(path)
        k = color_image_index(jj)
        nb = replace_image(jj, bb, k, data, 'image/webp')
        old = os.path.getsize(path)
        glb_write(path, jj, nb)
        print('WROTE %s  색 그림 %d KB  파일 %d → %d KB' % (path, len(data) // 1024, old // 1024, os.path.getsize(path) // 1024))
    print('끝 %.1f초' % (time.time() - t0))


if __name__ == '__main__':
    main()

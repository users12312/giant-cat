# 이음새 띠 고르기 — seam_level.py 가 부름(텍셀 단위, 이음새 근처 몇 px 띠만)
#
# 알게 된 것(2026-11-18, 사진·디버그 텍스처로 확인): 조각 사이 밝기 차이는 작다(이음새 위 색 차이 중앙값 1.3/255).
# 진짜 문제는 '이음새 근처 띠': Meshy 가 구운 색이 조각 경계를 넘쳐 옆 조각 자리까지 들어가 있고(남의 섬 색·여백 채움),
# 조각 경계가 톱니 모양이라, 경계 띠의 색이 조각 안쪽과 달라 흰 털 속 주황 쐐기·주황 볼 속 흰 쐐기처럼 삐죽하게 보인다.
# 방법: 이음새에서 d px 안의 띠를 '모르는 값'으로 두고, 띠 바깥(조각 안쪽)의 흐린 색(저주파)을 경계값으로 해서
#   조각 안 4-이웃 + 이음새 건너편 이웃(같은 3D 자리)으로 이은 라플라스 방정식을 푼다(= 띠 안 저주파를 양쪽 안쪽 색 사이로
#   부드럽게 이음, 이음새를 건너도 끊기지 않음). 새 색 = 원래 색 − 원래 저주파 + 푼 저주파 → 털결(고주파)은 그대로 남는다.
#   눈동자처럼 아주 어두운 곳은 바꾸지 않는다(눈·코 무늬 보호).
import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spla
from scipy import ndimage


def half_edges(pairs, tri_a, tri_b, uid, tris, upx, chart_u):
    """이음새 변 쌍 → 양쪽 방향 반쪽 변 목록: X 쪽 끝점·셋째 점, Y 쪽 끝점·셋째 점, X/Y 조각."""
    A0, A1, B0, B1 = pairs.T
    def third(t, a, b):
        tv = uid[tris[t]]
        return np.where((tv[:, 0] != a) & (tv[:, 0] != b), tv[:, 0], np.where((tv[:, 1] != a) & (tv[:, 1] != b), tv[:, 1], tv[:, 2]))
    A2 = third(tri_a, A0, A1); B2 = third(tri_b, B0, B1)
    X0 = np.concatenate([A0, B0]); X1 = np.concatenate([A1, B1]); X2 = np.concatenate([A2, B2])
    Y0 = np.concatenate([B0, A0]); Y1 = np.concatenate([B1, A1]); Y2 = np.concatenate([B2, A2])
    z = lambda i: upx[i, 0] + 1j * upx[i, 1]
    he = dict(x0=z(X0), x1=z(X1), x2=z(X2), y0=z(Y0), y1=z(Y1), y2=z(Y2), cx=chart_u[X0], cy=chart_u[Y0])
    # X → Y 닮음 변환(변 끝점끼리 겹침). 옮긴 셋째 점이 Y 삼각형과 같은 쪽이면 거울 → 뒤집힌 닮음
    d = he['x1'] - he['x0']; d = np.where(np.abs(d) < 1e-9, 1e-9, d)
    he['r'] = (he['y1'] - he['y0']) / d
    he['rc'] = (he['y1'] - he['y0']) / np.conj(d)
    side = lambda p, q0, q1: np.imag(np.conj(q1 - q0) * (p - q0))
    m2 = he['y0'] + (he['x2'] - he['x0']) * he['r']
    he['mirror'] = np.sign(side(m2, he['y0'], he['y1'])) == np.sign(side(he['y2'], he['y0'], he['y1']))
    return he


def map_xy(he, h, z):
    """반쪽 변 h 의 변환으로 X 쪽 점 z 를 Y 쪽 UV 로."""
    a = he['y0'][h] + (z - he['x0'][h]) * he['r'][h]
    b = he['y0'][h] + np.conj(z - he['x0'][h]) * he['rc'][h]
    return np.where(he['mirror'][h], b, a)


def nearest_edge(he, chart_map, nchart, bad, radius):
    """조각마다: 그 조각 쪽 반쪽 변을 0.5px 간격으로 찍어 거리 변환 → 텍셀별 가장 가까운 반쪽 변 번호·거리."""
    H, W = chart_map.shape
    nh = len(he['cx'])
    ts = np.linspace(0, 1, 9)
    pts = he['x0'][:, None] * (1 - ts) + he['x1'][:, None] * ts  # (nh, 9)
    L = np.abs(he['x1'] - he['x0'])
    extra = np.maximum(0, np.ceil(L * 2).astype(int) - 9)
    hid = np.repeat(np.arange(nh), 9); pz = pts.ravel()
    if extra.sum():  # 긴 변은 점을 더
        hh = np.repeat(np.arange(nh), extra)
        tt = np.random.default_rng(0).random(len(hh))
        hid = np.concatenate([hid, hh]); pz = np.concatenate([pz, he['x0'][hh] * (1 - tt) + he['x1'][hh] * tt])
    px = np.clip(np.floor(pz.real).astype(int), 0, W - 1); py = np.clip(np.floor(pz.imag).astype(int), 0, H - 1)
    pc = he['cx'][hid]
    best = np.full((H, W), -1, np.int64); dist = np.full((H, W), np.inf)
    by = ndimage.find_objects(np.where(chart_map >= 0, chart_map + 1, 0), max_label=nchart)
    for c, sl in enumerate(by):
        if sl is None:
            continue
        y0, y1 = max(sl[0].start - radius, 0), min(sl[0].stop + radius, H)
        x0, x1 = max(sl[1].start - radius, 0), min(sl[1].stop + radius, W)
        sel = pc == c
        if not sel.any():
            continue
        tgt = bad[y0:y1, x0:x1] & (chart_map[y0:y1, x0:x1] == c)
        if not tgt.any():
            continue
        lab = np.full((y1 - y0, x1 - x0), -1, np.int64)
        lab[py[sel] - y0, px[sel] - x0] = hid[sel]
        d, (iy, ix) = ndimage.distance_transform_edt(lab < 0, return_indices=True)
        best[y0:y1, x0:x1][tgt] = lab[iy, ix][tgt]
        dist[y0:y1, x0:x1][tgt] = d[tgt]
    return best, dist


def lowpass(col, cov, sigma):
    """칠한 텍셀만으로 흐림(조각 밖 여백 색이 섞이지 않게)."""
    w = ndimage.gaussian_filter(cov.astype(float), sigma)
    out = np.stack([ndimage.gaussian_filter(col[..., c] * cov, sigma) for c in range(3)], 2)
    return np.where(cov[..., None], out / np.maximum(w, 1e-6)[..., None], col)


def band_relevel(col, chart_map, cov, he, best, dist, d, sigma=2.0, dark=80.0, sharp=45.0):
    """이음새 띠(d px 안)의 저주파를 건너편까지 이은 라플라스 보간으로 바꾼다. 돌려줌: 새 색, 띠 마스크."""
    H, W = chart_map.shape
    L = lowpass(col, cov, sigma)
    band = cov & (best >= 0) & (dist < d)
    n = int(band.sum())
    idx = np.full((H, W), -1, np.int64); idx[band] = np.arange(n)
    yy, xx = np.nonzero(band); i = idx[yy, xx]
    rows, cols, vals = [], [], []; rhs = np.zeros((n, 3)); diag = np.zeros(n)

    def link(ii, jy, jx, wt):
        j = idx[jy, jx]; u = j >= 0
        np.add.at(diag, ii, wt)
        rows.append(ii[u]); cols.append(j[u]); vals.append(-wt[u])
        k = ~u
        np.add.at(rhs, ii[k], L[jy[k], jx[k]] * wt[k, None])

    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        jy, jx = yy + dy, xx + dx
        ok = (jy >= 0) & (jy < H) & (jx >= 0) & (jx < W)
        k = np.nonzero(ok)[0]
        k = k[chart_map[jy[k], jx[k]] == chart_map[yy[k], xx[k]]]
        link(i[k], jy[k], jx[k], np.ones(len(k)))
    # 이음새 건너편: 변에서 1.5px 안 → 건너편 변 직선에 대해 뒤집은 점(건너편 조각 안 같은 거리)
    k = np.nonzero(dist[yy, xx] <= 1.5)[0]
    h = best[yy[k], xx[k]]
    z = map_xy(he, h, (xx[k] + 0.5) + 1j * (yy[k] + 0.5))
    q0, q1 = he['y0'][h], he['y1'][h]
    u = (q1 - q0) / np.maximum(np.abs(q1 - q0), 1e-9)
    z = q0 + np.conj((z - q0) / u) * u
    jx = np.clip(np.floor(z.real).astype(int), 0, W - 1); jy = np.clip(np.floor(z.imag).astype(int), 0, H - 1)
    kk = np.nonzero(chart_map[jy, jx] == he['cy'][h])[0]
    link(i[k[kk]], jy[kk], jx[kk], np.full(len(kk), 2.0))
    # 대칭으로(건너편도 이쪽을 봄) — 둘 다 띠 안이면 반대 방향 식도 넣는다
    j = idx[jy[kk], jx[kk]]; both = j >= 0
    np.add.at(diag, j[both], 2.0); rows.append(j[both]); cols.append(i[k[kk]][both]); vals.append(np.full(both.sum(), -2.0))
    eps = 1e-4
    diag += eps; rhs += eps * L[yy, xx]
    rows.append(i); cols.append(i); vals.append(diag)
    A = sp.csr_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(n, n))
    P = np.zeros((n, 3))
    Mi = sp.diags(1.0 / A.diagonal())
    for c in range(3):
        P[:, c], _ = spla.cg(A, rhs[:, c], x0=L[yy, xx, c], rtol=1e-6, maxiter=3000, M=Mi)
    out = col.copy()
    new = col[yy, xx] - L[yy, xx] + P
    # 눈·코처럼 어둡거나 또렷한 무늬는 그대로: 원래·새 저주파 중 하나라도 어둡거나, 둘레 대비가 크면 손대지 않음
    lum = np.minimum(L[yy, xx].mean(1), P.mean(1))
    g = col.mean(2)
    sd = np.sqrt(np.maximum(ndimage.uniform_filter(g * g, 7) - ndimage.uniform_filter(g, 7) ** 2, 0))
    sd = ndimage.maximum_filter(sd, 5)[yy, xx]
    keep = np.clip((lum - dark) / 30.0, 0, 1) * np.clip((sharp - sd) / 10.0, 0, 1)
    keep = keep[:, None]
    out[yy, xx] = col[yy, xx] * (1 - keep) + new * keep
    return out, band

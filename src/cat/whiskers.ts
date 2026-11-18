// 냥님 수염 손질(createCat 이 모델을 받자마자 부름 → 광장·꼬리 뺏기·마을·오르기 고양이 모두).
// Meshy 모델은 수염을 몸에 붙은 굵은 관(불투명, 단면 3~4각)으로 만들어 두어서, 크게 키우거나 밑에서 보면 흰 덩어리로 보이고
// 한쪽은 짧게 잘려 있다. 그래서:
//  1) 머리·턱 뼈에 붙은 점 가운데 '가는 관'(바로 뒤 짧은 거리에 반대쪽을 보는 겉면이 있음)이 하나라도 든 삼각형을 지우고(색인만 뺌),
//     관이 볼과 만나던 자리에 생긴 구멍은 테두리 고리를 찾아 부채꼴로 메운다(무늬는 구멍 가운데 볼 색 한 점 → 주황·회색 조각 없음)
//  2) 지운 수염의 뿌리·방향·길이로, 긴 쪽을 거울에 비춰 양쪽에 가는 수염 12가닥씩을 다시 그린다:
//     끝으로 갈수록 가늘어지는 3각 관(가까이서 두께가 보임) + 1화소 선(멀리서도 가는 선이 남음). 머리 뼈에 붙어 같이 움직인다.
// 주소 ?whisker=old 면 손대지 않음(비교용), ?whisker=0 이면 지우기만.
import * as THREE from 'three';

const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
const MODE = Q?.get('whisker') ?? null;
const R_K = 0.03; // 관 판정 거리 = 머리 크기 × 이 값(0.05 도 밑동 판은 못 잡고, 0.08 은 볼에 구멍을 냄)
const ROWS = [0.035, 0.012, -0.012, -0.035], COLS = [-0.035, 0, 0.035]; // 뿌리 자리(머리 크기 비율): 위아래 줄 × 앞뒤
const ROW_ANG = [0.18, 0.05, -0.08, -0.22], COL_ANG = [0.2, 0, -0.2]; // 줄마다 위아래로 펼침 · 앞뒤로 펼침(라디안)
const KEEP_N = 1; // 관 점이 이만큼 든 삼각형을 지움. 1 = 하나라도(3 이면 뿌리 둘레 삼각형이 관 무늬·꺾인 모양으로 볼에 남아 회색·주황 조각이 됐음)
const SEG = 8, R0 = 0.0008; // 한 가닥 마디 수 · 뿌리 반지름(머리 크기 비율)

interface Found { tris: Set<number>; thin: Uint8Array; head: number[]; size: number }

/** 머리·턱 뼈에 붙은 점 중 가는 관인 점(thin)과, 세 점 중 둘 이상이 관인 삼각형 */
function findThin(mesh: THREE.SkinnedMesh, bones: number[]): Found {
  const geo = mesh.geometry, idx = geo.getIndex()!, P = geo.getAttribute('position'), N = geo.getAttribute('normal');
  const SI = geo.getAttribute('skinIndex'), SW = geo.getAttribute('skinWeight');
  const head: number[] = [], box = new THREE.Box3(), v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    let w = 0; for (let k = 0; k < 4; k++) if (bones.includes(SI.getComponent(i, k))) w += SW.getComponent(i, k);
    if (w >= 0.5) { head.push(i); box.expandByPoint(v.fromBufferAttribute(P, i)); }
  }
  const sz = box.getSize(new THREE.Vector3()), size = Math.max(sz.x, sz.y, sz.z), r = size * R_K;
  const cell = new Map<string, number[]>(), ck = (x: number, y: number, z: number) => `${Math.floor(x / r)},${Math.floor(y / r)},${Math.floor(z / r)}`;
  for (const i of head) { const k = ck(P.getX(i), P.getY(i), P.getZ(i)); let c = cell.get(k); if (!c) cell.set(k, (c = [])); c.push(i); }
  const thin = new Uint8Array(P.count), n1 = new THREE.Vector3(), n2 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3();
  for (const i of head) {
    p1.fromBufferAttribute(P, i); n1.fromBufferAttribute(N, i).normalize();
    const cx = Math.floor(p1.x / r), cy = Math.floor(p1.y / r), cz = Math.floor(p1.z / r);
    search: for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const j of cell.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) {
        if (j === i) continue;
        p2.fromBufferAttribute(P, j); if (p2.distanceToSquared(p1) > r * r) continue;
        n2.fromBufferAttribute(N, j).normalize();
        if (n1.dot(n2) < -0.5 && p2.sub(p1).dot(n1) < 0) { thin[i] = 1; break search; }
      }
    }
  }
  const tris = new Set<number>();
  for (let t = 0; t < idx.count / 3; t++) if (thin[idx.getX(t * 3)] + thin[idx.getX(t * 3 + 1)] + thin[idx.getX(t * 3 + 2)] >= KEEP_N) tris.add(t);
  return { tris, thin, head, size };
}

/** 뼈의 쉬는 자세 자리(메시 좌표) */
function bindPos(mesh: THREE.SkinnedMesh, i: number) {
  return new THREE.Vector3().applyMatrix4(mesh.skeleton.boneInverses[i].clone().invert()).applyMatrix4(mesh.bindMatrix.clone().invert()); // bindMatrixInverse 는 'attached' 방식에서 매 프레임 바뀌므로 쓰지 않음
}

/** 끝으로 갈수록 가늘어지는 3각 관 + 같은 길의 선을 한 모양에 모은다 */
function strand(tube: number[], tIdx: number[], line: number[], pts: THREE.Vector3[], r0: number) {
  const base = tube.length / 3, n = pts.length;
  const t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), ref = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    t.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    a.crossVectors(t, ref).normalize(); b.crossVectors(t, a).normalize();
    const r = r0 * Math.pow(1 - i / (n - 1), 0.8) + r0 * 0.08;
    for (let k = 0; k < 3; k++) {
      const an = (k / 3) * Math.PI * 2;
      tube.push(pts[i].x + (a.x * Math.cos(an) + b.x * Math.sin(an)) * r, pts[i].y + (a.y * Math.cos(an) + b.y * Math.sin(an)) * r, pts[i].z + (a.z * Math.cos(an) + b.z * Math.sin(an)) * r);
    }
    if (i > 0) { line.push(...pts[i - 1].toArray(), ...pts[i].toArray()); for (let k = 0; k < 3; k++) { const p = base + (i - 1) * 3, k2 = (k + 1) % 3; tIdx.push(p + k, p + k2, p + 3 + k, p + k2, p + 3 + k2, p + 3 + k); } }
  }
}

/** 지운 관이 얼굴과 만나던 자리의 구멍을 찾는다(구멍이 남으면 그 너머 하늘·머릿속 면이 볼 위에 푸른·주황 조각으로 보였다).
 *  지운 자리 둘레의 테두리 변(반대 방향 짝이 없는 변)을 모아 이어진 덩어리마다 하나의 구멍으로. 같은 자리 점(무늬 이음매로 나뉜 점)은 하나로 본다.
 *  변은 메울 면이 겉을 보는 방향(남은 삼각형 변의 반대)으로 [시작, 끝] 점 번호 */
type Hole = [number, number][];
function findHoles(P: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, idx: THREE.BufferAttribute, f: Found, keep: number[]): Hole[] {
  const eps = f.size * 1e-4, key = (i: number) => `${Math.round(P.getX(i) / eps)},${Math.round(P.getY(i) / eps)},${Math.round(P.getZ(i) / eps)}`;
  const near = new Set<string>(); // 지운 삼각형에 들었던 자리
  for (const t of f.tris) for (let c = 0; c < 3; c++) near.add(key(idx.getX(t * 3 + c)));
  const half = new Set<string>(), edges: [number, number, string, string][] = [];
  for (let t = 0; t < keep.length / 3; t++) for (let c = 0; c < 3; c++) {
    const a = keep[t * 3 + c], b = keep[t * 3 + (c + 1) % 3], ka = key(a), kb = key(b);
    half.add(ka + '|' + kb); if (near.has(ka) && near.has(kb) && ka !== kb) edges.push([a, b, ka, kb]);
  }
  const open = edges.filter(([, , ka, kb]) => !half.has(kb + '|' + ka));
  const up = new Map<string, string>(), root = (k: string): string => { let r = k; while (up.has(r) && up.get(r) !== r) r = up.get(r)!; return r; };
  for (const [, , ka, kb] of open) { const ra = root(ka), rb = root(kb); if (ra !== rb) up.set(ra, rb); }
  const groups = new Map<string, Hole>();
  for (const [a, b, ka] of open) { const r = root(ka); let g = groups.get(r); if (!g) groups.set(r, (g = [])); g.push([b, a]); }
  return [...groups.values()].filter((g) => g.length >= 3);
}

/** 구멍마다 가운데 점 하나를 두고 테두리 변마다 삼각형 하나로 메운다(테두리가 오목하거나 갈라져도 빈틈 없음).
 *  테두리 점은 새 점으로 복사하되(자리·뼈 가중치·면 방향은 그대로) 무늬 자리(uv)는 구멍 가운데에서 가장 가까운
 *  깨끗한 얼굴 점 하나의 값으로 통일 → 메운 면 안에서 무늬가 이음매를 건너 줄무늬로 늘어나지 않음 */
function capHoles(geo: THREE.BufferGeometry, holes: Hole[], f: Found, dirty: Uint8Array) {
  type Attr = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  const attrs = { ...geo.attributes } as Record<string, Attr>;
  if (!holes.length) return;
  const P = attrs.position, n0 = P.count;
  const face = f.head.filter((i) => !f.thin[i] && !dirty[i]), c = new THREE.Vector3(), v = new THREE.Vector3();
  const src: number[] = [], look: number[] = [], mid = new Map<number, THREE.Vector3>(), tri: number[] = Array.from(geo.getIndex()!.array as ArrayLike<number>);
  for (const hole of holes) {
    const pts = [...new Set(hole.flat())], at = new Map<number, number>();
    c.set(0, 0, 0); for (const i of pts) c.add(v.fromBufferAttribute(P, i)); c.divideScalar(pts.length);
    let best = pts[0], bd = Infinity;
    for (const j of face) { const d = v.fromBufferAttribute(P, j).distanceToSquared(c); if (d < bd) { bd = d; best = j; } }
    for (const i of pts) { at.set(i, n0 + src.length); src.push(i); look.push(best); }
    const cv = n0 + src.length; mid.set(src.length, c.clone()); src.push(pts[0]); look.push(best); // 가운데 점: 뼈 가중치는 테두리 첫 점 것
    for (const [a, b] of hole) tri.push(cv, at.get(a)!, at.get(b)!);
  }
  const add = src.length;
  const LOOK = /^(uv\d*|tangent|color)$/; // 면 방향(normal)은 테두리 점 제 것 → 둘레와 같은 빛으로 이어짐(한 점 것으로 하면 밝은 판처럼 떠 보임)
  const get = (a: Attr, i: number, q: number) => (q === 0 ? a.getX(i) : q === 1 ? a.getY(i) : q === 2 ? a.getZ(i) : a.getW(i));
  const grow = (a: Attr, isLook: boolean) => { // 섞어 담은(interleaved) 것도 따로 담은 새 배열로 풀어 늘림(같은 숫자 형식)
    const T = ((a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (a as THREE.InterleavedBufferAttribute).data.array : (a as THREE.BufferAttribute).array).constructor as new (n: number) => THREE.TypedArray;
    const g = new THREE.BufferAttribute(new T((n0 + add) * a.itemSize), a.itemSize, a.normalized); g.name = a.name;
    for (let i = 0; i < n0; i++) for (let q = 0; q < a.itemSize; q++) g.setComponent(i, q, get(a, i, q));
    for (let k = 0; k < add; k++) { const from = isLook ? look[k] : src[k]; for (let q = 0; q < a.itemSize; q++) g.setComponent(n0 + k, q, get(a, from, q)); }
    if (a === P) for (const [k, p] of mid) g.setXYZ(n0 + k, p.x, p.y, p.z);
    return g;
  };
  for (const [name, a] of Object.entries(attrs)) geo.setAttribute(name, grow(a, LOOK.test(name)));
  const MA = geo.morphAttributes as Record<string, Attr[]>;
  for (const name of Object.keys(MA)) MA[name] = MA[name].map((a) => grow(a, false));
  geo.setIndex(new THREE.BufferAttribute(n0 + add > 65535 ? new Uint32Array(tri) : new Uint16Array(tri), 1));
  // 면 방향: 구멍 둘레 점·메운 점은 가장 가까운 깨끗한 얼굴 점 것으로(옛 관 쪽으로 기운 방향이 남으면 하늘빛을 받아 푸른 얼룩이 됐다)
  const NP = geo.getAttribute('position'), NN = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!NN) return;
  for (let i = 0; i < n0 + add; i++) {
    if (i < n0 && !dirty[i]) continue;
    v.fromBufferAttribute(NP, i);
    let best = -1, bd = Infinity;
    for (const j of face) { const d = c.fromBufferAttribute(NP, j).distanceToSquared(v); if (d < bd) { bd = d; best = j; } }
    if (best >= 0) NN.setXYZ(i, NN.getX(best), NN.getY(best), NN.getZ(best));
  }
  NN.needsUpdate = true;
}

/** 모델 하나의 수염을 손질한다. 지운 삼각형 수를 돌려줌(0 = 수염을 못 찾아 그대로) */
export function fixWhiskers(model: THREE.Object3D): number {
  if (MODE === 'old') return 0;
  let removed = 0;
  model.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || mesh.userData.whiskerDone) return;
    mesh.userData.whiskerDone = true;
    const bones = mesh.skeleton.bones, bi = (n: string) => bones.findIndex((b) => b.name === n);
    const hi = bi('head'), el = bi('ear_L'), er = bi('ear_R');
    if (hi < 0 || el < 0 || er < 0) return;
    const geo = mesh.geometry, idx = geo.getIndex(); if (!idx) return;
    const f = findThin(mesh, [hi, bi('jaw')].filter((i) => i >= 0));
    if (!f.tris.size || f.tris.size > idx.count / 3 * 0.05) return; // 못 찾았거나 너무 많으면(다른 모양 모델) 손대지 않음
    // 1) 지울 삼각형 = 관(점 하나라도 관인 삼각형). 뿌리 점(rim)은 지우기 전에 기억
    const nV = geo.getAttribute('position').count, P = geo.getAttribute('position');
    const dirty = new Uint8Array(nV), rim = new Uint8Array(nV); // 지운 삼각형에 들었던 점 · 그중 볼과 맞닿았던 관 점(= 뿌리)
    for (const t of f.tris) {
      const v3 = [0, 1, 2].map((c) => idx.getX(t * 3 + c));
      if (v3.some((i) => !f.thin[i])) for (const i of v3) if (f.thin[i]) rim[i] = 1;
    }
    // 2) 방향: 귀 두 개로 옆(lat)·가운데 면, 위 = 모델 y, 앞 = 머리가 엉덩이보다 앞
    const eL = bindPos(mesh, el), eR = bindPos(mesh, er), mid = eL.clone().add(eR).multiplyScalar(0.5);
    const lat = eL.clone().sub(eR).normalize(), up = new THREE.Vector3(0, 1, 0);
    const fwd = new THREE.Vector3().crossVectors(lat, up).normalize();
    const hips = bi('hips') >= 0 ? bindPos(mesh, bi('hips')) : bindPos(mesh, 0);
    if (fwd.dot(bindPos(mesh, hi).sub(hips)) < 0) fwd.negate();
    // 쪽마다: 뿌리 = 지운 점 중 남은 몸에도 붙은 점의 평균 · 끝 = 뿌리에서 가장 먼 점
    const sides = [1, -1].map((s) => {
      const root = new THREE.Vector3(); let n = 0; const v = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) if (rim[i] && v.fromBufferAttribute(P, i).sub(mid).dot(lat) * s > 0) { root.add(v.add(mid)); n++; }
      if (!n) return null;
      root.divideScalar(n);
      let far = 0; const tip = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) if (f.thin[i] && v.fromBufferAttribute(P, i).sub(mid).dot(lat) * s > 0) { const d = v.add(mid).distanceTo(root); if (d > far) { far = d; tip.copy(v); } }
      return { s, root, dir: tip.sub(root).normalize(), len: far };
    }).filter((x): x is NonNullable<typeof x> => !!x && x.len > 0);
    const keep: number[] = [];
    for (let t = 0; t < idx.count / 3; t++) {
      if (f.tris.has(t)) continue;
      for (let c = 0; c < 3; c++) keep.push(idx.getX(t * 3 + c));
    }
    for (const t of f.tris) for (let c = 0; c < 3; c++) dirty[idx.getX(t * 3 + c)] = 1;
    const holes = findHoles(P, idx, f, keep);
    geo.setIndex(new THREE.BufferAttribute(idx.count > 65535 || nV > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1));
    removed += f.tris.size;
    if (MODE === '0') { capHoles(geo, holes, f, dirty); return; }
    capHoles(geo, holes, f, dirty);
    if (!sides.length) return;
    const best = sides.reduce((a, b) => (b.len > a.len ? b : a));
    const mirror = (p: THREE.Vector3, point: boolean) => { const q = point ? p.clone().sub(mid) : p.clone(); q.addScaledVector(lat, -2 * q.dot(lat)); return point ? q.add(mid) : q; };
    const tube: number[] = [], tIdx: number[] = [], line: number[] = [];
    const H = f.size, len = Math.max(best.len, H * 0.45);
    const other = sides.find((x) => x !== best); // 짧은 쪽: 뿌리는 제 자리(있으면), 방향·길이는 긴 쪽을 거울로
    for (const side of [best, { s: -best.s, root: other ? other.root : mirror(best.root, true), dir: mirror(best.dir, false), len }]) {
      const out = mid.clone().sub(side.root); // 뿌리를 머리 안쪽으로 조금 묻음(떠 보이지 않게)
      const root0 = side.root.clone().addScaledVector(out, 0.06);
      ROWS.forEach((ro, r) => COLS.forEach((co, c) => {
        const root = root0.clone().addScaledVector(up, ro * H).addScaledVector(fwd, co * H);
        const d = side.dir.clone().addScaledVector(up, Math.tan(ROW_ANG[r])).addScaledVector(fwd, -Math.tan(COL_ANG[c])).normalize(); // 줄은 위아래로, 뒤쪽 뿌리는 뒤로 펼침
        const L = len * (1 - r * 0.07 - Math.abs(c - 1) * 0.06) * (0.95 + ((r * 3 + c) % 4) * 0.03);
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= SEG; i++) { const t = i / SEG; pts.push(root.clone().addScaledVector(d, L * t).addScaledVector(up, -0.16 * L * t * t).addScaledVector(fwd, -0.08 * L * t * t)); }
        strand(tube, tIdx, line, pts, R0 * H);
      }));
    }
    // 3) 머리 뼈에 붙임: 메시 좌표 → 뼈 좌표 = boneInverse × bindMatrix
    const toBone = mesh.skeleton.boneInverses[hi].clone().multiply(mesh.bindMatrix);
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tube, 3)); tg.setIndex(tIdx); tg.applyMatrix4(toBone); tg.computeVertexNormals();
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(line, 3)); lg.applyMatrix4(toBone);
    const tm = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ color: 0xf6f1e8, roughness: 0.45 }));
    const lm = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xfbf7ef, transparent: true, opacity: 0.8 }));
    for (const w of [tm, lm]) { w.name = 'whiskers'; w.userData.whisker = true; w.userData.noShadow = true; w.castShadow = false; w.frustumCulled = false; bones[hi].add(w); }
  });
  return removed;
}

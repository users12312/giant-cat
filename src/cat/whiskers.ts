// 냥님 수염 손질(createCat 이 모델을 받자마자 부름 → 광장·꼬리 뺏기·마을·오르기 고양이 모두).
// Meshy 모델은 수염을 몸에 붙은 굵은 관(불투명, 단면 3~4각)으로 만들어 두어서, 크게 키우거나 밑에서 보면 흰 덩어리로 보이고
// 한쪽은 짧게 잘려 있다. 그래서:
//  1) 머리·턱 뼈에 붙은 점 가운데 '가는 관'(바로 뒤 짧은 거리에 반대쪽을 보는 겉면이 있음)인 삼각형을 찾아 지우고(색인만 뺌),
//     뿌리 둘레에 남은 관 점은 가장 가까운 얼굴 점 자리로 옮겨 붙인다(구멍·흰 조각 없음)
//  2) 지운 수염의 뿌리·방향·길이로, 긴 쪽을 거울에 비춰 양쪽에 가는 수염 12가닥씩을 다시 그린다:
//     끝으로 갈수록 가늘어지는 3각 관(가까이서 두께가 보임) + 1화소 선(멀리서도 가는 선이 남음). 머리 뼈에 붙어 같이 움직인다.
// 주소 ?whisker=old 면 손대지 않음(비교용), ?whisker=0 이면 지우기만.
import * as THREE from 'three';

const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
const MODE = Q?.get('whisker') ?? null;
const R_K = 0.03; // 관 판정 거리 = 머리 크기 × 이 값(0.05 도 밑동 판은 못 잡고, 0.08 은 볼에 구멍을 냄)
const ROWS = [0.035, 0.012, -0.012, -0.035], COLS = [-0.035, 0, 0.035]; // 뿌리 자리(머리 크기 비율): 위아래 줄 × 앞뒤
const ROW_ANG = [0.18, 0.05, -0.08, -0.22], COL_ANG = [0.2, 0, -0.2]; // 줄마다 위아래로 펼침 · 앞뒤로 펼침(라디안)
const KEEP_N = 3; // 세 점이 모두 관인 삼각형만 지움(둘만 관이면 뿌리 둘레라 지우면 구멍이 보임)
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

/** 남은 수염 점(뿌리 둘레)을 가장 가까운 얼굴 점 자리로 옮겨 붙인다(위치·뼈 가중치·모양 키 모두) → 지운 자리에 구멍·흰 조각이 안 남음 */
function collapse(geo: THREE.BufferGeometry, f: Found, used: Uint8Array) {
  const P = geo.getAttribute('position') as THREE.BufferAttribute, SI = geo.getAttribute('skinIndex') as THREE.BufferAttribute, SW = geo.getAttribute('skinWeight') as THREE.BufferAttribute;
  const face = f.head.filter((i) => !f.thin[i]), a = new THREE.Vector3(), b = new THREE.Vector3();
  const morph = Object.values(geo.morphAttributes).flat() as THREE.BufferAttribute[];
  for (let i = 0; i < P.count; i++) {
    if (!f.thin[i] || !used[i]) continue;
    a.fromBufferAttribute(P, i);
    let best = -1, bd = Infinity;
    for (const j of face) { const d = b.fromBufferAttribute(P, j).distanceToSquared(a); if (d < bd) { bd = d; best = j; } }
    if (best < 0) continue;
    P.setXYZ(i, P.getX(best), P.getY(best), P.getZ(best));
    for (let k = 0; k < 4; k++) { SI.setComponent(i, k, SI.getComponent(best, k)); SW.setComponent(i, k, SW.getComponent(best, k)); }
    for (const m of morph) m.setXYZ(i, m.getX(best), m.getY(best), m.getZ(best));
  }
  P.needsUpdate = SI.needsUpdate = SW.needsUpdate = true;
  for (const m of morph) m.needsUpdate = true;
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
    // 1) 지우기: 남길 삼각형만 새 색인으로
    const keep: number[] = [], used = new Uint8Array(geo.getAttribute('position').count);
    for (let t = 0; t < idx.count / 3; t++) {
      if (f.tris.has(t)) continue;
      for (let c = 0; c < 3; c++) { const i = idx.getX(t * 3 + c); keep.push(i); used[i] = 1; }
    }
    geo.setIndex(new THREE.BufferAttribute(idx.count > 65535 || geo.getAttribute('position').count > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1));
    removed += f.tris.size;
    if (MODE === '0') { collapse(geo, f, used); return; }
    // 2) 방향: 귀 두 개로 옆(lat)·가운데 면, 위 = 모델 y, 앞 = 머리가 엉덩이보다 앞
    const P = geo.getAttribute('position'), eL = bindPos(mesh, el), eR = bindPos(mesh, er), mid = eL.clone().add(eR).multiplyScalar(0.5);
    const lat = eL.clone().sub(eR).normalize(), up = new THREE.Vector3(0, 1, 0);
    const fwd = new THREE.Vector3().crossVectors(lat, up).normalize();
    const hips = bi('hips') >= 0 ? bindPos(mesh, bi('hips')) : bindPos(mesh, 0);
    if (fwd.dot(bindPos(mesh, hi).sub(hips)) < 0) fwd.negate();
    // 쪽마다: 뿌리 = 지운 점 중 남은 몸에도 붙은 점의 평균 · 끝 = 뿌리에서 가장 먼 점
    const sides = [1, -1].map((s) => {
      const root = new THREE.Vector3(); let n = 0; const v = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) if (f.thin[i] && used[i] && v.fromBufferAttribute(P, i).sub(mid).dot(lat) * s > 0) { root.add(v.add(mid)); n++; }
      if (!n) return null;
      root.divideScalar(n);
      let far = 0; const tip = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) if (f.thin[i] && v.fromBufferAttribute(P, i).sub(mid).dot(lat) * s > 0) { const d = v.add(mid).distanceTo(root); if (d > far) { far = d; tip.copy(v); } }
      return { s, root, dir: tip.sub(root).normalize(), len: far };
    }).filter((x): x is NonNullable<typeof x> => !!x && x.len > 0);
    collapse(geo, f, used);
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

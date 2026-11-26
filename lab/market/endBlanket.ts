// 거실 꿈 담요(endDream 이 씀, 엔딩 2차): 잠든 아기 고양이 몸을 한 번 재어(뼈로 움직인 꼭짓점) 그 위에 둥글게 덮인 천을 만듦.
//  머리 뼈(head 와 그 아래 귀·턱) 꼭짓점은 빼고 잼 → 귀·머리만 담요 밖으로 나옴 · 몸 둘레보다 skirt 만큼 크고 가장자리는 소파 면으로 처짐(주름 조금).
//  모양 = 극좌표 판(가운데 1 + 고리 R × 살 S): 손에 접혀 있을 때 판 좌표(flat)와 덮었을 때 세계 자리(target)를 같이 줌. 숫자 shared/rules/marketEnding.ts dream.blanket.
import * as THREE from 'three';

const R = 10, S = 36;
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

export interface CatShape {
  /** 몸 가운데(머리 뺀 점의 평균, y = 몸 꼭대기) */
  c: THREE.Vector3;
  /** 머리 가운데(못 찾으면 null) */
  head: THREE.Vector3 | null;
  /** 몸 둘레 평균 반지름(m, 바닥에서 본) */
  r: number;
}
export interface BlanketShape { geo: THREE.BufferGeometry; flat: Float32Array; target: Float32Array; shape: CatShape; ring: number; spokes: number }

/** 잠든 고양이 몸 재기: 몸 점(머리 빼고)과 머리 점(세계 좌표) */
function measure(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const body: number[] = [], head: number[] = [];
  const hb: THREE.Bone[] = [];
  root.traverse((o) => { if ((o as THREE.Bone).isBone && o.name.toLowerCase() === 'head') hb.push(o as THREE.Bone); });
  const headSet = new Set<THREE.Object3D>();
  hb[0]?.traverse((b) => { headSet.add(b); });
  const v = new THREE.Vector3(), si = new THREE.Vector4(), sw = new THREE.Vector4();
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || !m.visible || !m.skeleton) return;
    const g = m.geometry, P = g.getAttribute('position'), SI = g.getAttribute('skinIndex'), SW = g.getAttribute('skinWeight');
    if (!P || !SI || !SW) return;
    const isHead = m.skeleton.bones.map((b) => headSet.has(b));
    const step = Math.max(1, Math.floor(P.count / 7000)); // 점 약 7천 개만
    for (let i = 0; i < P.count; i += step) {
      si.fromBufferAttribute(SI as THREE.BufferAttribute, i); sw.fromBufferAttribute(SW as THREE.BufferAttribute, i);
      let hw = 0;
      for (let k = 0; k < 4; k++) if (isHead[si.getComponent(k)]) hw += sw.getComponent(k);
      m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); // 뼈 자세를 입힌 자리
      (hw > 0.35 ? head : body).push(v.x, v.y, v.z);
    }
  });
  if (body.length < 90) { // 못 잼(뼈 없는 옛 모델): 둘레 상자 속 반타원 점으로 대신
    body.length = 0;
    const b = new THREE.Box3().setFromObject(root), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    for (let i = 0; i < 400; i++) {
      const a = i * 2.39996, r = Math.sqrt((i + 0.5) / 400), x = Math.cos(a) * r, z = Math.sin(a) * r;
      body.push(c.x + x * s.x / 2, b.min.y + s.y * Math.sqrt(Math.max(0, 1 - r * r)), c.z + z * s.z / 2);
    }
  }
  return { body, head };
}

/** 담요 만들기(고양이를 잠든 자세로 놓은 뒤 부름) · seat = 소파 면 높이 */
export function makeBlanket(root: THREE.Object3D, seat: number, o: { w: number; d: number; skirt: number; thick: number; ball: number; folds: number }): BlanketShape {
  const { body, head } = measure(root);
  const n = body.length / 3;
  const c = new THREE.Vector3();
  let top = seat;
  for (let p = 0; p < n; p++) { c.x += body[p * 3]; c.z += body[p * 3 + 2]; top = Math.max(top, body[p * 3 + 1]); }
  c.x /= n; c.z /= n; c.y = top;
  let hc: THREE.Vector3 | null = null, headR = 0;
  if (head.length >= 30) {
    hc = new THREE.Vector3();
    const hn = head.length / 3;
    for (let p = 0; p < hn; p++) hc.add(new THREE.Vector3(head[p * 3], head[p * 3 + 1], head[p * 3 + 2]));
    hc.divideScalar(hn);
    for (let p = 0; p < hn; p++) headR = Math.max(headR, Math.hypot(head[p * 3] - hc.x, head[p * 3 + 2] - hc.z));
  }
  // 살마다 몸 끝까지 거리(바닥에서 본 둘레) → 이웃과 고름
  const rb = new Float32Array(S);
  for (let p = 0; p < n; p++) {
    const dx = body[p * 3] - c.x, dz = body[p * 3 + 2] - c.z;
    const j = Math.floor((((Math.atan2(dz, dx) / (Math.PI * 2)) + 1) % 1) * S) % S;
    rb[j] = Math.max(rb[j], Math.hypot(dx, dz));
  }
  const at = (a: Float32Array, j: number) => a[((j % S) + S) % S];
  const r1 = rb.map((_, j) => Math.max(at(rb, j - 1), at(rb, j), at(rb, j + 1)));
  const r2 = r1.map((_, j) => (at(r1, j - 1) + 2 * at(r1, j) + at(r1, j + 1)) / 4);
  const mean = r2.reduce((s, x) => s + x, 0) / S;
  const ah = hc ? Math.atan2(hc.z - c.z, hc.x - c.x) : 0, dh = hc ? Math.hypot(hc.x - c.x, hc.z - c.z) : 0;
  const rj = new Float32Array(S), sk = new Float32Array(S);
  for (let j = 0; j < S; j++) {
    const a = j / S * Math.PI * 2, f = hc ? Math.cos(a - ah) : 0; // 1 = 머리 쪽
    let r = Math.max(r2[j], mean * 0.7);
    if (hc) r = r + (Math.min(r, Math.max(mean * 0.45, dh - headR * 0.6)) - r) * sm((f - 0.3) / 0.5); // 머리 쪽은 목에서 멈춤(머리·앞발 위는 안 덮음)
    rj[j] = r;
    sk[j] = o.skirt * (1 - 0.8 * sm((f - 0.2) / 0.6)); // 머리 쪽은 거의 안 처짐(얼굴을 가리지 않게)
  }
  // 몸 위 높이: 몸 점들 위로 공(반지름 ball)을 굴린 면 = 털 울퉁불퉁은 고르고 둥글게
  const k = o.ball, k2 = k * k;
  const env = (x: number, z: number) => {
    let h = -Infinity;
    for (let p = 0; p < n; p++) {
      const dx = body[p * 3] - x, dz = body[p * 3 + 2] - z, d2 = dx * dx + dz * dz;
      if (d2 < k2) { const y = body[p * 3 + 1] + Math.sqrt(k2 - d2); if (y > h) h = y; }
    }
    return h - k;
  };
  const count = 1 + R * S, flat = new Float32Array(count * 3), target = new Float32Array(count * 3), floor = new Float32Array(count);
  const base = seat + 0.006; // 가장자리가 닿는 소파 면(살짝 위 — 깜빡임 없게)
  const fill = (rr: number, r: number) => base + (top - base) * 0.6 * Math.max(0, 1 - (rr / r) ** 2); // 몸 점 사이 빈틈을 메우는 낮은 둥근 판
  const cy = Math.max(env(c.x, c.z), fill(0, 1)) + o.thick;
  target.set([c.x, cy, c.z], 0); floor[0] = cy;
  for (let i = 1; i <= R; i++) for (let j = 0; j < S; j++) {
    const v = 1 + (i - 1) * S + j, a = j / S * Math.PI * 2, ri = i / R, ca = Math.cos(a), sa = Math.sin(a);
    flat[v * 3] = ca * ri * o.w / 2; flat[v * 3 + 2] = sa * ri * o.d / 2;
    const rr = ri * (rj[j] + sk[j]);
    let x: number, z: number, y: number;
    if (rr <= rj[j] || sk[j] < 1e-3) {
      x = c.x + ca * rr; z = c.z + sa * rr;
      y = Math.max(env(x, z), fill(rr, rj[j]), base) + o.thick;
    } else { // 몸 끝 밖: 끝 높이에서 소파 면으로 처짐 · 가장자리는 물결(주름)
      const t = (rr - rj[j]) / sk[j], wave = 1 + 0.07 * Math.sin(a * 5 + 0.7) * sm(t);
      x = c.x + ca * rr * wave; z = c.z + sa * rr * wave;
      const ex = c.x + ca * rj[j], ez = c.z + sa * rj[j];
      const yEdge = Math.max(env(ex, ez), fill(rj[j] * 0.98, rj[j]), base) + o.thick;
      y = base + (yEdge - base) * Math.pow(1 - sm(t), 1.3) + o.folds * Math.sin(a * 7 + 1.3) * 4 * t * (1 - t);
    }
    target[v * 3] = x; target[v * 3 + 1] = y; target[v * 3 + 2] = z; floor[v] = Math.min(y, Math.max(env(x, z) + o.thick, base));
  }
  // 높이만 이웃과 두 번 고름(둥글게) — 몸 위로는 못 내려감(floor)
  const id = (i: number, j: number) => (i === 0 ? 0 : 1 + (i - 1) * S + (((j % S) + S) % S));
  for (let it = 0; it < 2; it++) {
    const ys = new Float32Array(count);
    for (let v = 0; v < count; v++) ys[v] = target[v * 3 + 1];
    for (let i = 1; i < R; i++) for (let j = 0; j < S; j++) { // 가장 바깥 고리(소파 면)는 그대로
      const v = id(i, j), nb = (ys[id(i - 1, j)] + ys[id(i + 1, j)] + ys[id(i, j - 1)] + ys[id(i, j + 1)]) / 4;
      target[v * 3 + 1] = Math.max(floor[v], ys[v] * 0.5 + nb * 0.5);
    }
  }
  // 면 · 꼭짓점 색(가장자리·아래쪽은 조금 어둡게 = 둥근 볼록이 읽히게)
  const idx: number[] = [], col = new Float32Array(count * 3);
  for (let j = 0; j < S; j++) idx.push(0, id(1, j + 1), id(1, j));
  for (let i = 1; i < R; i++) for (let j = 0; j < S; j++) {
    const a = id(i, j), b = id(i, j + 1), cc = id(i + 1, j), e = id(i + 1, j + 1);
    idx.push(a, b, cc, b, e, cc);
  }
  for (let v = 0; v < count; v++) { const s = 0.72 + 0.28 * sm((target[v * 3 + 1] - base) / Math.max(0.01, top - base)); col[v * 3] = col[v * 3 + 1] = col[v * 3 + 2] = s; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from(target), 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return { geo, flat, target, shape: { c, head: hc, r: mean }, ring: R, spokes: S };
}

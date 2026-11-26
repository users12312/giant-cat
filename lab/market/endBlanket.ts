// 거실 꿈 담요(endDream 이 씀, 3차 11-27): 잠든 아기 고양이 몸을 한 번 재어(뼈로 움직인 꼭짓점) 고양이보다 큰 둥근 천(지름 size)을 덮음.
//  머리 뼈(head 와 그 아래 귀·턱) 꼭짓점은 빼고 잼 · 담요 가운데 = 몸 가운데에서 머리 반대쪽(엉덩이 쪽)으로 shift → 머리 쪽 살은 목에서 멈춤(머리·귀는 밖).
//  높이 = 몸 위로 굴린 공 면(털 울퉁불퉁 고름)과 둥근 언덕(dome) 중 높은 쪽 → 가장자리는 소파 면. 색 = 한 색 + 가장자리 안쪽 진한 줄 하나(꼭짓점 색).
//  모양 = 극좌표 판(가운데 1 + 고리 × 살 S): 손에 접혀 있을 때 판 좌표(flat)와 덮었을 때 세계 자리(target)를 같이 줌. 숫자 shared/rules/marketEnding.ts dream.blanket.
import * as THREE from 'three';

const S = 36;
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

export interface CatShape {
  /** 몸 가운데(머리 뺀 점의 평균, y = 몸 꼭대기) */
  c: THREE.Vector3;
  /** 머리 가운데(못 찾으면 null) */
  head: THREE.Vector3 | null;
  /** 담요 반지름(m) */
  r: number;
  /** 담요 가운데(y = 몸 꼭대기) */
  bc: THREE.Vector3;
  /** 화면 맞추기용 몸·머리 점(세계 좌표 x,y,z 이어서, 최대 400개) */
  pts: Float32Array;
}
export interface BlanketOpts {
  size: number; shift: number; neck: number; dome: number; w: number; d: number;
  color: string; edge: string; stripe: readonly number[]; thick: number; ball: number; folds: number;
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

/** 고리 반지름 몫: 고르게 + 진한 줄 경계 두 겹(색이 칼같이 바뀌게) */
function ringFracs(stripe: readonly number[]) {
  const s0 = stripe[0], s1 = stripe[1], out: number[] = [];
  for (let i = 1; i / 10 < s0 - 0.07; i++) out.push(i / 10);
  out.push(s0 - 0.02, s0, s1, Math.min(0.985, s1 + 0.02), 1);
  return out;
}

/** 담요 만들기(고양이를 잠든 자세로 놓은 뒤 부름) · seat = 소파 면 높이 */
export function makeBlanket(root: THREE.Object3D, seat: number, o: BlanketOpts): BlanketShape {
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
    for (let p = 0; p < hn; p++) { hc.x += head[p * 3]; hc.y += head[p * 3 + 1]; hc.z += head[p * 3 + 2]; }
    hc.divideScalar(hn);
    for (let p = 0; p < hn; p++) headR = Math.max(headR, Math.hypot(head[p * 3] - hc.x, head[p * 3 + 2] - hc.z));
  }
  // 담요 가운데: 머리 반대쪽(엉덩이 쪽)으로 밀어 머리·귀가 밖으로 나오게
  const bc = c.clone();
  if (hc) {
    const hx = hc.x - c.x, hz = hc.z - c.z, hl = Math.hypot(hx, hz);
    if (hl > 1e-4) { bc.x -= hx / hl * o.shift; bc.z -= hz / hl * o.shift; }
  }
  const R0 = o.size / 2;
  const ah = hc ? Math.atan2(hc.z - bc.z, hc.x - bc.x) : 0, dh = hc ? Math.hypot(hc.x - bc.x, hc.z - bc.z) : 0;
  const rNeck = Math.min(R0, Math.max(R0 * 0.3, dh - headR * o.neck));
  const rj = new Float32Array(S), cutK = new Float32Array(S);
  for (let j = 0; j < S; j++) {
    const a = j / S * Math.PI * 2, h = hc ? sm((Math.cos(a - ah) - 0.35) / 0.5) : 0; // 1 = 머리 쪽(목에서 멈춤)
    rj[j] = R0 * (1 + 0.03 * Math.sin(a * 3 + 0.4)) * (1 - h) + rNeck * h;
    cutK[j] = h;
  }
  // 몸 위 높이: 몸 점들 위로 공(반지름 ball)을 굴린 면
  const k = o.ball, k2 = k * k;
  const env = (x: number, z: number) => {
    let h = -Infinity;
    for (let p = 0; p < n; p++) {
      const dx = body[p * 3] - x, dz = body[p * 3 + 2] - z, d2 = dx * dx + dz * dz;
      if (d2 < k2) { const y = body[p * 3 + 1] + Math.sqrt(k2 - d2); if (y > h) h = y; }
    }
    return h - k;
  };
  const base = seat + 0.008; // 가장자리가 닿는 소파 면(살짝 위 — 깜빡임 없게)
  const dome = (t: number) => base + (top - base) * o.dome * (1 - sm(t)); // 둥근 언덕(가운데 → 가장자리 소파 면)
  const RF = ringFracs(o.stripe), R = RF.length;
  const count = 1 + R * S, flat = new Float32Array(count * 3), target = new Float32Array(count * 3), floor = new Float32Array(count);
  const cy = Math.max(env(bc.x, bc.z), dome(0)) + o.thick;
  target.set([bc.x, cy, bc.z], 0); floor[0] = cy;
  for (let i = 1; i <= R; i++) for (let j = 0; j < S; j++) {
    const v = 1 + (i - 1) * S + j, a = j / S * Math.PI * 2, t = RF[i - 1], ca = Math.cos(a), sa = Math.sin(a);
    flat[v * 3] = ca * t * o.w / 2; flat[v * 3 + 2] = sa * t * o.d / 2;
    const wave = 1 + 0.04 * Math.sin(a * 5 + 0.7) * t * (1 - cutK[j]); // 가장자리 물결
    const x = bc.x + ca * t * rj[j] * wave, z = bc.z + sa * t * rj[j] * wave;
    const e = env(x, z) + o.thick, dm = dome(t) + o.thick * (1 - t);
    let y = Math.max(e, dm, base);
    if (dm >= e) y += o.folds * Math.sin(a * 7 + 1.3) * 4 * t * (1 - t) * (1 - cutK[j]); // 몸에서 떨어진 처진 곳만 주름
    target[v * 3] = x; target[v * 3 + 1] = y; target[v * 3 + 2] = z;
    floor[v] = Math.min(y, Math.max(e, base));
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
  // 면 · 꼭짓점 색(본색 / 진한 줄 × 아래쪽 살짝 어둡게 = 볼록이 읽히게)
  const idx: number[] = [], col = new Float32Array(count * 3);
  for (let j = 0; j < S; j++) idx.push(0, id(1, j + 1), id(1, j));
  for (let i = 1; i < R; i++) for (let j = 0; j < S; j++) {
    const a = id(i, j), b = id(i, j + 1), cc = id(i + 1, j), e = id(i + 1, j + 1);
    idx.push(a, b, cc, b, e, cc);
  }
  const main = new THREE.Color(o.color), edge = new THREE.Color(o.edge);
  for (let v = 0; v < count; v++) {
    const t = v === 0 ? 0 : RF[Math.floor((v - 1) / S)], band = t >= o.stripe[0] - 1e-4 && t <= o.stripe[1] + 1e-4;
    const s = 0.82 + 0.18 * sm((target[v * 3 + 1] - base) / Math.max(0.01, top - base)), cl = band ? edge : main;
    col[v * 3] = cl.r * s; col[v * 3 + 1] = cl.g * s; col[v * 3 + 2] = cl.b * s;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from(target), 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // 화면 맞추기용 점(몸 + 머리, 최대 400개)
  const all = body.concat(head), na = all.length / 3, step = Math.max(1, Math.ceil(na / 400)), pts: number[] = [];
  for (let p = 0; p < na; p += step) pts.push(all[p * 3], all[p * 3 + 1], all[p * 3 + 2]);
  return { geo, flat, target, shape: { c, head: hc, r: R0, bc, pts: Float32Array.from(pts) }, ring: R, spokes: S };
}

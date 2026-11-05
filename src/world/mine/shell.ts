// 굴 껍데기: 갱도 관 + 동굴 돔 + 동굴 바닥. 면은 모두 '안쪽'을 바라본다(한쪽 면 재질).
// 그래서 카메라가 벽·천장 밖으로 나가면 그 벽은 안 보이고 안쪽이 그대로 보인다.
import * as THREE from 'three';
import { Bag, hash } from './kit';
import { MINE, floorAt, caveR, RING_H, RING_F } from './layout';

const { D, CZ, ZEND } = MINE;
export const ROCK_COLS = [0xab9086, 0xb69a8e, 0x9d847c, 0xa68b80];
const DIRT = [0xa38d78, 0x9a8470, 0xab9782];
/** 바닥 색: 큰 얼룩(삼각형마다 제각각이면 별 무늬가 생긴다) */
const dirtAt = (x: number, z: number) => { const v = Math.sin(x * 0.35 + 1) * Math.cos(z * 0.3) + 0.5 * Math.sin(x * 0.9 - z * 0.7); return DIRT[v > 0.45 ? 2 : v < -0.45 ? 1 : 0]; };
const pick = (arr: number[], a: number, b = 0) => arr[Math.floor(hash(a, b, 3.3) * arr.length)];

// 갱도 단면(오른쪽 반, 바닥에서): 평평한 바닥 → 약간 볼록한 벽 → 둥근 천장
const HALF: [number, number][] = [[3.08, 1.4], [3.04, 3.0], [2.82, 4.25], [2.2, 5.2], [1.2, 5.75], [0, 5.9]];
const PROF: [number, number][] = [
  [-3, 0], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [3, 0],
  ...HALF, ...HALF.slice(0, -1).reverse().map(([x, y]) => [-x, y] as [number, number]),
];

/** 세 점을 axis 쪽을 보게 감아 넣는다 */
function push(out: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, axis: THREE.Vector3) {
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
  const cen = new THREE.Vector3().add(a).add(b).add(c).multiplyScalar(1 / 3);
  if (n.dot(axis.clone().sub(cen)) < 0) [b, c] = [c, b];
  out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
}

export function buildShell(bag: Bag) {
  // ── 갱도 관
  const zs: number[] = [];
  for (let z = 0.4; z > ZEND + 0.5; z -= 1.45) zs.push(z);
  zs.push(ZEND);
  const ring = (k: number) => PROF.map(([px, py], i) => {
    const z = zs[k], wall = py > 0.01;
    const edge = k === 0 || k === zs.length - 1;
    let x = px, y = py;
    if (wall && !edge) {
      const len = Math.hypot(px, py - 2.6), j = (hash(k, i, 1) - 0.5) * 0.55 + Math.sin(k * 1.7 + i) * 0.12;
      x += (px / len) * j; y += ((py - 2.6) / len) * j;
    }
    // 마지막 고리의 바닥은 동굴 바닥과 겹치지 않게 조금 앞에서 끝
    const zz = !wall && k === zs.length - 1 ? -36.7 : z;
    return new THREE.Vector3(x, floorAt(zz) + y + (wall ? 0 : 0.02), zz);
  });
  const floorT: number[] = [], wallT: number[] = [];
  let prev = ring(0);
  for (let k = 1; k < zs.length; k++) {
    const cur = ring(k);
    for (let i = 0; i < PROF.length; i++) {
      const i2 = (i + 1) % PROF.length;
      const isFloor = PROF[i][1] < 0.01 && PROF[i2][1] < 0.01;
      const axis = new THREE.Vector3(0, floorAt(zs[k]) + 2.4, (zs[k] + zs[k - 1]) / 2);
      const out = isFloor ? floorT : wallT;
      push(out, prev[i], prev[i2], cur[i2], axis);
      push(out, prev[i], cur[i2], cur[i], axis);
    }
    prev = cur;
  }
  bag.tris(floorT, (c) => dirtAt(c.x, c.z));
  bag.tris(wallT, (c) => pick(ROCK_COLS, Math.round(c.x * 1.3 + c.y), Math.round(c.z * 0.9)));

  // ── 동굴 돔: 기둥(각도) × 고리(높이). 갱도가 들어오는 곳은 아래 3칸을 비운다
  const N = 64;
  let thh = 0.2;
  for (let i = 0; i < 30; i++) thh = Math.asin(3.05 / caveR(thh));
  const th: number[] = [];
  for (let j = 0; j < N; j++) th.push((j / N) * Math.PI * 2 - Math.PI);
  // 구멍 가장자리 기둥을 정확히 ±thh 에
  const near = (v: number) => th.reduce((bi, t, i) => (Math.abs(t - v) < Math.abs(th[bi] - v) ? i : bi), 0);
  th[near(thh)] = thh; th[near(-thh)] = -thh;
  th.sort((a, b) => a - b);
  const inHole = (t: number) => Math.abs(t) <= thh + 1e-6;
  const V = th.map((t, j) => RING_H.map((h, k) => {
    const top = k === RING_H.length - 1;
    const quiet = k === 0 || (inHole(t) && k <= 4);
    const r = top ? 0 : caveR(t) * RING_F[k] + (quiet ? 0 : (hash(j, k, 2) - 0.5) * 1.1 + Math.sin(t * 5 + k) * 0.35);
    const y = -D + h + (quiet || top ? 0 : (hash(j, k, 5) - 0.5) * 0.45);
    return new THREE.Vector3(r * Math.sin(t), y, CZ + r * Math.cos(t));
  }));
  const domeT: number[] = [], wallLowT: number[] = [];
  for (let j = 0; j < N; j++) {
    const j2 = (j + 1) % N;
    const hole = inHole(th[j]) && inHole(th[j2]);
    for (let k = 0; k < RING_H.length - 1; k++) {
      if (hole && k < 4) continue;
      const axis = new THREE.Vector3(0, -D + 3, CZ);
      const out = k < 3 ? wallLowT : domeT;
      const a = V[j][k], b = V[j2][k], c = V[j2][k + 1], d = V[j][k + 1];
      push(out, a, b, c, axis);
      if (k < RING_H.length - 2) push(out, a, c, d, axis);
    }
  }
  bag.tris(wallLowT, (c) => pick(ROCK_COLS, Math.round(c.x * 0.8), Math.round(c.z * 0.8 + c.y)));
  bag.tris(domeT, (c) => pick(ROCK_COLS, Math.round(c.x * 0.6 + c.y), Math.round(c.z * 0.6)));

  // ── 동굴 바닥(평평, 가장자리만 살짝 울퉁)
  // 안쪽 고리일수록 칸 수를 줄여(8→16→32→64) 가늘고 긴 삼각형(별 무늬)을 없앤다
  const FR = [0.13, 0.27, 0.42, 0.56, 0.69, 0.8, 0.9, 1];
  const SEG = [8, 16, 32, 32, 64, 64, 64, 64];
  const ringPts = (k: number) => {
    if (SEG[k] === N) return th.map((t) => { const r = caveR(t) * FR[k]; return new THREE.Vector3(r * Math.sin(t), -D, CZ + r * Math.cos(t)); });
    return Array.from({ length: SEG[k] }, (_, j) => { const t = (j / SEG[k]) * Math.PI * 2 - Math.PI + (k % 2) * 0.05, r = caveR(t) * FR[k]; return new THREE.Vector3(r * Math.sin(t), -D, CZ + r * Math.cos(t)); });
  };
  const floorC: number[] = [];
  const up = new THREE.Vector3(0, 100, CZ);
  const cen = new THREE.Vector3(0, -D, CZ);
  let inn = ringPts(0);
  for (let j = 0; j < inn.length; j++) push(floorC, cen, inn[j], inn[(j + 1) % inn.length], up);
  for (let k = 1; k < FR.length; k++) {
    const out = ringPts(k), n = inn.length, m = out.length, r = m / n;
    for (let j = 0; j < n; j++) {
      const a = inn[j], b = inn[(j + 1) % n];
      for (let s = 0; s < r; s++) push(floorC, a, out[(j * r + s) % m], out[(j * r + s + 1) % m], up);
      push(floorC, a, out[((j + 1) * r) % m], b, up);
    }
    inn = out;
  }
  bag.tris(floorC, (c) => dirtAt(c.x, c.z));
}

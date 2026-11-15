// 굴 껍데기: 입구 갱도 관 + 방 사이 통로 관 + 방마다 돔·바닥(buildRoom 한 함수로 세 번). 면은 모두 '안쪽'을 바라본다(한쪽 면 재질).
// 그래서 카메라가 벽·천장 밖으로 나가면 그 벽은 안 보이고 안쪽이 그대로 보인다.
import * as THREE from 'three';
import { Bag, hash } from './kit';
import { MINE, ROOMS, floorAt, roomR, RING_H, RING_F } from './layout';

const { D, ZEND, HW, GAP } = MINE;
export const ROCK_COLS = [0xab9086, 0xb69a8e, 0x9d847c, 0xa68b80];
const DIRT = [0xa38d78, 0x9a8470, 0xab9782];
/** 바닥 색: 큰 얼룩(삼각형마다 제각각이면 별 무늬가 생긴다) */
const dirtAt = (x: number, z: number) => { const v = Math.sin(x * 0.35 + 1) * Math.cos(z * 0.3) + 0.5 * Math.sin(x * 0.9 - z * 0.7); return DIRT[v > 0.45 ? 2 : v < -0.45 ? 1 : 0]; };
const pick = (arr: number[], a: number, b = 0) => arr[Math.floor(hash(a, b, 3.3) * arr.length)];

// 관 단면(오른쪽 반, 바닥에서, 반폭 3 기준): 평평한 바닥 → 약간 볼록한 벽 → 둥근 천장. 반폭이 다르면 x 만 늘린다
const HALF: [number, number][] = [[3.08, 1.4], [3.04, 3.0], [2.82, 4.25], [2.2, 5.2], [1.2, 5.75], [0, 5.9]];
const profile = (hw: number): [number, number][] => {
  const k = hw / 3, h = HALF.map(([x, y]) => [x * k, y] as [number, number]);
  return [
    ...[-3, -2, -1, 0, 1, 2, 3].map((x) => [x * k, 0] as [number, number]),
    ...h, ...h.slice(0, -1).reverse().map(([x, y]) => [-x, y] as [number, number]),
  ];
};

/** 세 점을 axis 쪽을 보게 감아 넣는다 */
function push(out: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, axis: THREE.Vector3) {
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
  const cen = new THREE.Vector3().add(a).add(b).add(c).multiplyScalar(1 / 3);
  if (n.dot(axis.clone().sub(cen)) < 0) [b, c] = [c, b];
  out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
}

/** 관 하나(z0 → z1, -z 쪽으로). 바닥은 floorAt 을 따름. floorEnd = 바닥 끝 z(그 너머는 방 바닥이 덮음) */
function tube(bag: Bag, z0: number, z1: number, hw: number, floorEnd: number, seed: number) {
  const PROF = profile(hw);
  const zs: number[] = [];
  for (let z = z0; z > z1 + 0.5; z -= 1.45) zs.push(z);
  zs.push(z1);
  const ring = (k: number) => PROF.map(([px, py], i) => {
    const z = zs[k], wall = py > 0.01;
    const edge = k === 0 || k === zs.length - 1;
    let x = px, y = py;
    if (wall && !edge) {
      const len = Math.hypot(px, py - 2.6), j = (hash(k + seed, i, 1) - 0.5) * 0.55 + Math.sin(k * 1.7 + i + seed) * 0.12;
      x += (px / len) * j; y += ((py - 2.6) / len) * j;
    }
    const zz = !wall ? Math.max(Math.min(z, z0), floorEnd) : z;
    return new THREE.Vector3(x, floorAt(zz) + y + (wall ? 0 : 0.03), zz);
  });
  const floorT: number[] = [], wallT: number[] = [];
  let prev = ring(0);
  for (let k = 1; k < zs.length; k++) {
    const cur = ring(k);
    for (let i = 0; i < PROF.length; i++) {
      const i2 = (i + 1) % PROF.length;
      const isFloor = PROF[i][1] < 0.01 && PROF[i2][1] < 0.01;
      if (isFloor && zs[k - 1] <= floorEnd) continue;
      const axis = new THREE.Vector3(0, floorAt(zs[k]) + 2.4, (zs[k] + zs[k - 1]) / 2);
      const out = isFloor ? floorT : wallT;
      push(out, prev[i], prev[i2], cur[i2], axis);
      push(out, prev[i], cur[i2], cur[i], axis);
    }
    prev = cur;
  }
  bag.tris(floorT, (c) => dirtAt(c.x, c.z));
  bag.tris(wallT, (c) => pick(ROCK_COLS, Math.round(c.x * 1.3 + c.y), Math.round(c.z * 0.9)));
}

/** 방 벽의 구멍(통로가 들어오는 곳): 각도 th 쪽, 반폭 hw */
export interface Hole { th: number; hw: number }
/** 방 i 의 구멍들: 입구 쪽(0)은 갱도 또는 앞 통로, 안쪽(π)은 다음 방이 있으면 통로 */
export function roomHoles(i: number): Hole[] {
  const h: Hole[] = [{ th: 0, hw: i === 0 ? HW : GAP }];
  if (i < ROOMS.length - 1) h.push({ th: Math.PI, hw: GAP });
  return h;
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** 구멍의 각도 반폭(방 벽에서) */
export const holeAng = (i: number, h: Hole) => Math.asin(Math.min(0.95, (h.hw + 0.05) / roomR(i, h.th)));
/** th 가 방 i 의 구멍 안(+extra 라디안)인가 */
export const inHole = (i: number, th: number, extra = 0) => roomHoles(i).some((h) => Math.abs(wrap(th - h.th)) <= holeAng(i, h) + extra + 1e-6);

/** 방 하나: 돔(기둥 × 고리, 구멍 자리는 아래 4칸을 비움) + 평평한 바닥 */
function buildRoom(bag: Bag, i: number) {
  const cz = ROOMS[i].z, holes = roomHoles(i);
  const N = 64;
  const th: number[] = [];
  for (let j = 0; j < N; j++) th.push((j / N) * Math.PI * 2 - Math.PI + 0.01);
  // 구멍 가장자리 기둥을 정확히 각도 반폭에(가까운 기둥을 옮김)
  const near = (v: number) => th.reduce((bi, t, k) => (Math.abs(wrap(t - v)) < Math.abs(wrap(th[bi] - v)) ? k : bi), 0);
  for (const h of holes) { const a = holeAng(i, h); th[near(h.th + a)] = wrap(h.th + a); th[near(h.th - a)] = wrap(h.th - a); }
  th.sort((a, b) => a - b);
  const hole = (t: number) => inHole(i, t);
  const V = th.map((t, j) => RING_H.map((hh, k) => {
    const top = k === RING_H.length - 1;
    const quiet = k === 0 || (hole(t) && k <= 4);
    const r = top ? 0 : roomR(i, t) * RING_F[k] + (quiet ? 0 : (hash(j + i * 64, k, 2) - 0.5) * 1.0 + Math.sin(t * 5 + k + i) * 0.3);
    const y = -D + hh + (quiet || top ? 0 : (hash(j + i * 64, k, 5) - 0.5) * 0.45);
    return new THREE.Vector3(r * Math.sin(t), y, cz + r * Math.cos(t));
  }));
  const domeT: number[] = [], wallLowT: number[] = [];
  const axis = new THREE.Vector3(0, -D + 3, cz);
  for (let j = 0; j < N; j++) {
    const j2 = (j + 1) % N;
    const inH = hole(th[j]) && hole(th[j2]);
    for (let k = 0; k < RING_H.length - 1; k++) {
      if (inH && k < 4) continue;
      const out = k < 3 ? wallLowT : domeT;
      const a = V[j][k], b = V[j2][k], c = V[j2][k + 1], d = V[j][k + 1];
      push(out, a, b, c, axis);
      if (k < RING_H.length - 2) push(out, a, c, d, axis);
    }
  }
  bag.tris(wallLowT, (c) => pick(ROCK_COLS, Math.round(c.x * 0.8), Math.round(c.z * 0.8 + c.y)));
  bag.tris(domeT, (c) => pick(ROCK_COLS, Math.round(c.x * 0.6 + c.y), Math.round(c.z * 0.6)));

  // 바닥(평평). 안쪽 고리일수록 칸 수를 줄여(8→16→32→64) 가늘고 긴 삼각형(별 무늬)을 없앤다
  const FR = [0.13, 0.27, 0.42, 0.56, 0.69, 0.8, 0.9, 1];
  const SEG = [8, 16, 32, 32, 64, 64, 64, 64];
  const ringPts = (k: number) => {
    if (SEG[k] === N) return th.map((t) => { const r = roomR(i, t) * FR[k]; return new THREE.Vector3(r * Math.sin(t), -D, cz + r * Math.cos(t)); });
    return Array.from({ length: SEG[k] }, (_, j) => { const t = (j / SEG[k]) * Math.PI * 2 - Math.PI + (k % 2) * 0.05, r = roomR(i, t) * FR[k]; return new THREE.Vector3(r * Math.sin(t), -D, cz + r * Math.cos(t)); });
  };
  const floorC: number[] = [];
  const up = new THREE.Vector3(0, 100, cz);
  const cen = new THREE.Vector3(0, -D, cz);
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

export function buildShell(bag: Bag) {
  // 입구 갱도(내리막). 바닥은 방 1 벽 조금 안까지
  tube(bag, 0.4, ZEND, HW, ROOMS[0].z + ROOMS[0].r - 0.6, 0);
  // 방 사이 통로(평평): 양쪽 방 벽 속으로 0.8m 씩 들어감. 바닥은 방 바닥과 살짝 겹침(높이 차 3cm)
  for (let i = 0; i + 1 < ROOMS.length; i++) {
    const a = ROOMS[i].z - ROOMS[i].r + 0.8, b = ROOMS[i + 1].z + ROOMS[i + 1].r - 0.8;
    tube(bag, a, b, GAP, b - 0.1, 40 + i * 20);
  }
  for (let i = 0; i < ROOMS.length; i++) buildRoom(bag, i);
}

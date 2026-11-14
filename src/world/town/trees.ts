// 저폴리 나무·덤불: 둥근 잎 나무(둥근 덩어리 4개), 소나무(원뿔 3단), 덤불
import * as THREE from 'three';
import { Kit, M, cyl } from '../shops/kit';
import { SOFT, blobNormals, mixHex } from '../soft';

const LEAF = { a: 0x5f9a3e, b: 0x7db44c, c: 0x9fcc58 };
const GOLD = { a: 0xd9a63f, b: 0xe8bd52, c: 0xf2d06a }; // 가끔 노란 잎
const FLOWER = [0xf4a3b5, 0xffffff, 0xfff1a8];
const ball6 = () => new THREE.SphereGeometry(1, 6, 4), ball5 = () => new THREE.SphereGeometry(1, 5, 3);

/** ?soft=1 잎 덩어리: 매끈한 공을 놓고, 법선을 수관 가운데(c)에서 바깥으로 섞어 여러 덩어리가 한 덩어리처럼 부드럽게.
 *  돌려주는 도형은 이미 놓인 자리(나무 기준 좌표) */
export function softBlob(at: [number, number, number], r: [number, number, number], w: number, h: number, c: THREE.Vector3, yaw = 0) {
  const g = new THREE.SphereGeometry(1, w, h);
  g.deleteAttribute('uv');
  g.applyMatrix4(M(at, r, [0, yaw, 0]));
  return blobNormals(g, c, 0.6);
}
/** 높이에 따라 아래 어두운 잎 → 위 밝은 잎으로 매끈하게(층 진 색 띠 없음) */
export const leafGrad = (pal: { a: number; b: number; c: number }, y0: number, y1: number) => (p: THREE.Vector3) => {
  const t = Math.min(1, Math.max(0, (p.y - y0) / (y1 - y0)));
  return t < 0.5 ? mixHex(pal.a, pal.b, t * 2) : mixHex(pal.b, pal.c, (t - 0.5) * 2);
};

/** ?soft=1 활엽수: 밑동(뚜껑 없는 원기둥) + 큰 공 하나·옆 공 하나(가까이는 큰 공 + 옆 둘). 삼각형 수는 예전과 비슷 */
function roundTreeSoft(k: Kit, rand: () => number, x: number, z: number, s: number, n: number) {
  const pal = rand() < 0.1 ? GOLD : LEAF, h = 2.2 * s;
  k.add(cyl(0.22 * s, 0.38 * s, h, 6, true), 0x8a5a34, M([x, h / 2, z]));
  const c = new THREE.Vector3(0, h + 1.2 * s, 0), yaw = rand() * 3;
  const blobs: [[number, number, number], number, number, number][] = n > 4
    ? [[[0, 1.45, 0], 1.75, 9, 6], [[1.05, 0.85, 0.35], 1.15, 7, 5], [[-1.0, 0.95, -0.35], 1.2, 7, 5]]
    : [[[0, 1.4, 0], 1.75, 7, 5], [[0.95, 0.85, 0.3], 1.15, 6, 4]];
  const paint = leafGrad(pal, h - 0.2 * s, h + 3.2 * s);
  for (const [[bx, by, bz], br, w, hh] of blobs) {
    const g = softBlob([bx * s, h + by * s, bz * s], [br * s, br * s * 0.92, br * s], w, hh, c, yaw);
    k.add(g, paint, M([x, 0, z], 1, [0, yaw, 0]), 0.04);
  }
  for (let i = 2 * n - 1 - blobs.length; i > 0; i--) rand(); // 난수 쓰는 횟수를 예전과 같게(뒤에 놓이는 소품 자리가 soft 0/1 에서 같도록)
}

/** 폭신한 활엽수: 굵은 밑동 + 둥근 잎 덩어리 n개(멀리 4, 가까이 7)(아래 어둡고 위 밝음). 참고 그림처럼 크고 둥근 수관 */
export function roundTree(k: Kit, rand: () => number, x: number, z: number, s = 1, n = 4) {
  if (SOFT) { roundTreeSoft(k, rand, x, z, s, n); return; }
  const pal = rand() < 0.1 ? GOLD : LEAF, h = 2.2 * s;
  k.add(cyl(0.22 * s, 0.38 * s, h, 6), 0x8a5a34, M([x, h / 2, z]));
  if (n > 4) k.add(cyl(0.1 * s, 0.14 * s, 0.9 * s, 4), 0x8a5a34, M([x + 0.3 * s, h + 0.2 * s, z], 1, [0, 0, -0.7]), 0);
  const blobs = [[0, 1.3, 0, 1.55], [1.1, 0.8, 0.3, 1.1], [-1.05, 0.9, -0.3, 1.2], [0.2, 2.2, 0.1, 1.1], [0.5, 1.2, -1.0, 1.0], [-0.4, 1.0, 1.0, 1.05], [-0.1, 1.9, -0.7, 0.8]]; // 앞 n개만 쓴다
  for (const [bx, by, bz, br] of blobs.slice(0, n)) {
    k.add(n > 4 ? ball6() : ball5(), (p) => (p.y > 0.35 ? pal.c : p.y > -0.3 ? pal.b : pal.a), M([x + bx * s, h + by * s, z + bz * s], [br * s, br * s * 0.9, br * s], [0, rand() * 3, 0]), 0.05);
  }
}

/** 소나무: 원뿔 3단(속 빈 원뿔이라 삼각형이 적다). lite = 먼 숲용(2단·밑동 없음, 약 10개) */
export function pine(k: Kit, rand: () => number, x: number, z: number, s = 1, lite = false) {
  const tones = [0x4f8a55, 0x5d9b5c, 0x6aa860];
  const j = rand() * 0.06, n = lite ? 2 : 3, seg = lite ? 5 : 6;
  if (!lite) k.add(cyl(0.14 * s, 0.2 * s, 1.0 * s, 4), 0x7a5232, M([x, 0.5 * s, z]), 0);
  for (let i = 0; i < n; i++) {
    const r = (1.7 - i * (lite ? 0.7 : 0.45)) * s, hh = (2.0 - i * 0.2) * s;
    k.add(new THREE.CylinderGeometry(0.02, r, hh, seg, 1, true), tones[i], M([x, (1.3 + i * 1.05 * (lite ? 1.2 : 1)) * s + hh / 2 - 0.5 * s, z], 1, [0, rand() * 3, 0]), 0.03 + j);
  }
}

/** 덤불(둥근 덩어리 2~3개) + 가끔 작은 분홍·하양 꽃 */
export function bush(k: Kit, rand: () => number, x: number, z: number, s = 1) {
  const n = 2 + (rand() < 0.5 ? 1 : 0), fl = rand() < 0.5;
  const c = new THREE.Vector3(x + 0.1 * s, 0.1 * s, z);
  for (let i = 0; i < n; i++) {
    const r = s * (0.55 + rand() * 0.3), px = x + (i - 0.6) * s * 0.7, pz = z + (rand() - 0.5) * 0.5 * s;
    if (SOFT) k.add(softBlob([px, r * 0.55, pz], [r, r * 0.82, r], 6, 3, c, rand() * 3), leafGrad(LEAF, 0, s * 1.1), undefined, 0.05);
    else k.add(ball5(), (p) => (p.y > 0.3 ? LEAF.c : p.y > -0.2 ? LEAF.b : LEAF.a), M([px, r * 0.6, pz], [r, r * 0.8, r], [0, rand() * 3, 0]), 0.06);
    if (fl) for (let j = 0; j < 1; j++) k.add(new THREE.OctahedronGeometry(0.1, 0), FLOWER[(i + j) % 3], M([px + (j - 0.5) * r * 0.9, r * 1.1, pz + r * 0.5]), 0);
  }
}

// 저폴리 나무·덤불: 둥근 잎 나무(둥근 덩어리 4개), 소나무(원뿔 3단), 덤불
import * as THREE from 'three';
import { Kit, M, cyl } from '../shops/kit';

const LEAF = { a: 0x6faa4e, b: 0x86bd5a, c: 0x9fce68 };
const GOLD = { a: 0xd9a63f, b: 0xe8bd52, c: 0xf2d06a }; // 가끔 노란 잎
const ico = () => new THREE.IcosahedronGeometry(1, 0);

/** 둥근 잎 나무: 밑동 (x,z), 크기 s. 아래는 어둡고 위는 밝게 */
export function roundTree(k: Kit, rand: () => number, x: number, z: number, s = 1) {
  const pal = rand() < 0.14 ? GOLD : LEAF, h = 2.1 * s;
  k.add(cyl(0.2 * s, 0.32 * s, h, 6), 0x8a5a34, M([x, h / 2, z]));
  const blobs = [[0, 1.2, 0, 1.7], [0.95, 0.7, 0.3, 1.2], [-0.9, 0.8, -0.4, 1.3], [0.1, 2.1, 0.1, 1.15]];
  for (const [bx, by, bz, br] of blobs) {
    k.add(ico(), (p) => (p.y > 0.35 ? pal.c : p.y > -0.3 ? pal.b : pal.a), M([x + bx * s, h + by * s, z + bz * s], [br * s, br * s * 0.88, br * s], [0, rand() * 3, 0]), 0.05);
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

/** 덤불(둥근 덩어리 2~3개) */
export function bush(k: Kit, rand: () => number, x: number, z: number, s = 1) {
  const n = 2 + (rand() < 0.5 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const r = s * (0.55 + rand() * 0.3);
    k.add(ico(), (p) => (p.y > 0.3 ? LEAF.c : p.y > -0.2 ? LEAF.b : LEAF.a), M([x + (i - 0.6) * s * 0.7, r * 0.6, z + (rand() - 0.5) * 0.5 * s], [r, r * 0.8, r], [0, rand() * 3, 0]), 0.06);
  }
}

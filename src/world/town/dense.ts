// 마을 빽빽하게: 낮은 돌담, 꽃 상자, 꽃 핀 덤불, 꽃 통. 전부 낮은 삼각형으로 마을 몸체에 합친다.
import * as THREE from 'three';
import { Kit, M, box, cyl, ball } from '../shops/kit';
import { STONE, STONE_D } from './props';

const FL = [0xf4a3b5, 0xfff1a8, 0xffffff, 0xffb45e, 0xd7b6f0];
const oct = () => new THREE.OctahedronGeometry(0.12, 0);

/** 낮은 돌담 한 토막(길이 len, 높이 0.55): 몸체 + 윗덮개 + 이음 돌 하나. yaw = 방향 */
export function wallSeg(k: Kit, x: number, z: number, yaw: number, len = 2.4) {
  k.push(M([x, 0, z], 1, [0, yaw, 0]));
  k.add(box(len, 0.5, 0.62), STONE, M([0, 0.25, 0]), 0.05);
  k.add(box(len + 0.1, 0.12, 0.74), STONE_D, M([0, 0.56, 0]), 0.05);
    k.pop();
}

/** 가벼운 꽃 상자: 나무 상자 + 풀 덩어리 3 + 꽃 3. 벽 위/바닥 y 에 놓음 */
export function flowerBox(k: Kit, x: number, y: number, z: number, yaw: number, ci = 0, len = 1.3) {
  k.push(M([x, y, z], 1, [0, yaw, 0]));
  k.add(box(len, 0.36, 0.5), 0xa8703f, M([0, 0.18, 0]));
  for (let i = 0; i < 3; i++) {
    const px = (i - 1) * len * 0.32;
    k.add(ball(0.21, 4, 3), 0x5f9f48, M([px, 0.42, 0]), 0.05);
    k.add(oct(), FL[Math.abs(ci + i) % 5], M([px, 0.64 + (i % 2) * 0.05, (i - 1) * 0.05]), 0);
  }
  k.pop();
}

/** 꽃 핀 통(둥근 나무통 + 꽃) */
export function flowerBarrel(k: Kit, x: number, z: number, ci = 0) {
  k.push(M([x, 0, z]));
  k.add(cyl(0.42, 0.36, 0.7, 7), 0x9a6438, M([0, 0.35, 0]));
  k.add(cyl(0.44, 0.44, 0.08, 7), 0x5b5550, M([0, 0.52, 0]), 0);
  k.add(ball(0.34, 5, 3), 0x5f9f48, M([0, 0.78, 0], [1, 0.8, 1]), 0.05);
  for (let i = 0; i < 3; i++) k.add(oct(), FL[Math.abs(ci + i) % 5], M([Math.sin(i * 2.1) * 0.2, 0.98 + (i % 2) * 0.05, Math.cos(i * 2.1) * 0.2]), 0);
  k.pop();
}

/** 꽃 핀 덤불: 둥근 초록 덩어리 2 + 꽃 5 */
export function flowerBush(k: Kit, rand: () => number, x: number, z: number, s = 1) {
  for (let i = 0; i < 2; i++) {
    const r = s * (0.62 + rand() * 0.2), px = x + (i - 0.5) * s * 0.8;
    k.add(new THREE.SphereGeometry(1, 5, 3), (p) => (p.y > 0.3 ? 0x8cc455 : p.y > -0.2 ? 0x6fae45 : 0x4f8a3a), M([px, r * 0.62, z + (rand() - 0.5) * 0.4], [r, r * 0.8, r], [0, rand() * 3, 0]), 0.05);
    for (let j = 0; j < 2; j++) k.add(oct(), FL[Math.floor(rand() * 5)], M([px + (rand() - 0.5) * r * 1.5, r * (0.9 + rand() * 0.4), z + (rand() - 0.2) * r]), 0);
  }
}

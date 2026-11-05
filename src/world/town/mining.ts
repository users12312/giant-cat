// 광산 마을 느낌 소품: 레일 토막, 곡괭이 걸이, 통나무 버팀 광석 더미, 광산 등(나무 기둥 + 등불), 반짝 광석.
// 길가에 조금만 둔다. 반짝임(glow)은 g Kit, 나머지는 s Kit.
import * as THREE from 'three';
import { Kit, M, box, cyl, lantern } from '../shops/kit';
import { WOOD_D, STONE_D } from './props';

const ORE = [0xd2b0a2, 0xc9a497, 0xa9c6d8];
const GLINT = [0x8fe8ff, 0xffe27a, 0xffc6ff];
const ico = (r: number) => new THREE.IcosahedronGeometry(r, 0), oct = (r: number) => new THREE.OctahedronGeometry(r, 0);

/** 반짝 광석(불빛 재질로 그려 어두워도 빛남) */
export function glints(g: Kit, x: number, y: number, z: number, n: number, spread: number, rand: () => number) {
  for (let i = 0; i < n; i++) g.add(oct(0.1 + rand() * 0.08), GLINT[i % 3], M([x + (rand() - 0.5) * spread, y + rand() * 0.12, z + (rand() - 0.5) * spread * 0.7], 1, [rand() * 3, rand() * 3, 0]), 0);
}

/** 레일 토막: 침목 5개 + 쇠 레일 둘. 길이 len, 방향 yaw */
export function railStub(s: Kit, x: number, z: number, yaw: number, len = 3) {
  s.push(M([x, 0, z], 1, [0, yaw, 0]));
  const n = Math.max(3, Math.round(len / 0.9));
  for (let i = 0; i < n; i++) s.add(box(1.0, 0.07, 0.2), 0x7a5232, M([-len / 2 + (i + 0.5) * len / n, 0.05, 0]), 0.03);
  for (const sz of [-0.34, 0.34]) s.add(box(len, 0.08, 0.07), 0x6b6670, M([0, 0.12, sz]), 0);
  s.pop();
}

/** 곡괭이 걸이: 기둥 둘 + 가로대 + 곡괭이 3자루 */
export function pickRack(s: Kit, x: number, z: number, yaw: number) {
  s.push(M([x, 0, z], 1, [0, yaw, 0]));
  for (const sx of [-0.8, 0.8]) s.add(box(0.14, 1.5, 0.14), WOOD_D, M([sx, 0.75, 0]));
  s.add(box(1.8, 0.12, 0.16), WOOD_D, M([0, 1.45, 0]), 0);
  s.add(box(1.7, 0.1, 0.12), 0x9a6438, M([0, 0.75, 0.05]), 0);
  for (let i = 0; i < 3; i++) {
    s.add(box(0.06, 1.25, 0.06), 0xa57b4a, M([-0.45 + i * 0.45, 0.9, 0.12], 1, [0.12, 0, (i - 1) * 0.06]), 0);
    s.add(box(0.5, 0.09, 0.08), 0x8e949e, M([-0.45 + i * 0.45, 1.5, 0.2], 1, [0, 0, (i - 1) * 0.06]), 0);
  }
  s.pop();
}

/** 통나무 버팀 광석 더미: 광석 덩어리 + 기둥 둘 + 가로 널 + 반짝이 */
export function orePile(s: Kit, g: Kit, x: number, z: number, yaw: number, rand: () => number) {
  s.push(M([x, 0, z], 1, [0, yaw, 0]));
  s.add(box(1.8, 0.14, 1.2), STONE_D, M([0, 0.07, 0]), 0);
  for (let i = 0; i < 6; i++) s.add(ico(0.32 + rand() * 0.18), ORE[i % 3], M([-0.6 + (i % 3) * 0.6, 0.3 + (i > 2 ? 0.4 : 0), (i > 2 ? 0.05 : 0.2) - 0.2 * (i % 2)], [1.2, 0.9, 1], [rand() * 3, rand() * 3, 0]), 0.06);
  for (const sx of [-1, 1]) s.add(cyl(0.1, 0.1, 1.5, 5), 0x8a5a34, M([sx * 1.0, 0.75, -0.5]), 0);
  s.add(box(2.2, 0.12, 0.1), 0x9a6438, M([0, 1.45, -0.5]), 0);
  s.add(box(2.0, 0.5, 0.08), 0xa57b4a, M([0, 0.4, -0.55]), 0);
  glints(g, 0, 0.75, 0.1, 4, 1.4, rand);
  s.pop();
}

/** 광산 등: 나무 기둥 + 쇠 팔 + 걸린 등불(참고 그림 가로등의 광산 버전) */
export function mineLamp(s: Kit, g: Kit, x: number, z: number, yaw: number) {
  s.push(M([x, 0, z], 1, [0, yaw, 0]));
  s.add(cyl(0.12, 0.16, 2.4, 5), 0x8a5a34, M([0, 1.2, 0]), 0);
  s.add(box(0.7, 0.08, 0.08), 0x4a4452, M([0.3, 2.3, 0]), 0);
  s.add(box(0.08, 0.5, 0.08), 0x4a4452, M([0.5, 2.05, 0]), 0);
  s.add(box(0.5, 0.1, 0.1), WOOD_D, M([0, 0.2, 0]), 0);
  s.pop();
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  lantern(s, g, x + 0.62 * c, 1.28, z - 0.62 * sn, 1.0, 0);
}

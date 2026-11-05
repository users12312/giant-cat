// 마을 소품: 발바닥 무늬, 울타리, 가로등, 상자, 수레, 우물, 바위, 벤치, 이정표, 고양이 귀 대문
// 모두 Kit(도형 모음)에 색을 입혀 쌓는다 → 나중에 한 덩어리로 합쳐 그리기 1번.
import * as THREE from 'three';
import { Kit, M, box, cyl, ball, lantern } from '../shops/kit';
import { glints } from './mining';

export const WOOD = 0x9a6a3e, WOOD_D = 0x6e4a2e, STONE = 0xd2bf9c, STONE_D = 0xb59f7c;
const ROCKS = [0xc9a497, 0xbe988a, 0xd2b0a2, 0xb48f82];

/** 발바닥 무늬(+z 를 보는 납작한 원 5개). m = 놓을 자리·방향, s = 크기 */
export function pawAt(k: Kit, color: number, m: THREE.Matrix4, s: number) {
  k.push(m);
  const P = [[0, -0.12, 0.42, 1.15, 0.92], [-0.5, 0.32, 0.17, 1, 1.15], [0.5, 0.32, 0.17, 1, 1.15], [-0.19, 0.55, 0.18, 1, 1.15], [0.19, 0.55, 0.18, 1, 1.15]];
  for (const [px, py, r, sx, sy] of P) k.add(new THREE.CircleGeometry(1, 6), color, M([px * s, py * s, 0], [r * s * sx, r * s * sy, 1]), 0);
  k.pop();
}

/** 울타리 한 줄(기둥 + 가로대 2개). 시작·끝 기둥은 돌기둥 */
export function fenceRun(k: Kit, rand: () => number, x1: number, z1: number, x2: number, z2: number, bay = 3.4) {
  const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / bay));
  const ux = (x2 - x1) / len, uz = (z2 - z1) / len, yaw = Math.atan2(-uz, ux), step = len / n;
  for (let i = 0; i <= n; i++) {
    const px = x1 + ux * step * i, pz = z1 + uz * step * i;
    if (i === 0 || i === n) {
      k.add(box(0.55, 1.5, 0.55), STONE, M([px, 0.75, pz], 1, [0, yaw, 0]));
      k.add(box(0.7, 0.14, 0.7), STONE_D, M([px, 1.55, pz], 1, [0, yaw, 0]), 0);
    } else k.add(box(0.2, 1.1 + rand() * 0.12, 0.2), WOOD, M([px, 0.56, pz], 1, [0, yaw, 0]));
    if (i < n) {
      const mx = px + ux * step / 2, mz = pz + uz * step / 2;
      k.add(box(step, 0.13, 0.08), WOOD_D, M([mx, 0.42, mz], 1, [0, yaw, 0.01]));
      k.add(box(step, 0.13, 0.08), WOOD_D, M([mx, 0.82, mz], 1, [0, yaw, -0.01]));
    }
  }
}

/** 가로등: 쇠 기둥 + 따뜻한 등불(불빛은 glow) */
export function lampPost(s: Kit, g: Kit, x: number, z: number) {
  const iron = 0x4a4452;
  s.add(cyl(0.2, 0.26, 0.3, 6), STONE_D, M([x, 0.15, z]), 0);
  s.add(cyl(0.06, 0.09, 2.4, 5), iron, M([x, 1.5, z]), 0);
  s.add(box(0.5, 0.06, 0.06), iron, M([x, 2.3, z]), 0);
  lantern(s, g, x, 2.62, z, 1.1, 0);
}

/** 나무 상자 */
export function crate(k: Kit, x: number, y: number, z: number, sz = 0.8, yaw = 0) {
  k.push(M([x, y + sz / 2, z], 1, [0, yaw, 0]));
  k.add(box(sz, sz, sz), 0xc08c55);
  for (const t of [-0.34, 0.34]) k.add(box(sz * 1.03, sz * 0.12, sz * 1.03), WOOD_D, M([0, t * sz, 0]), 0);
  k.pop();
}

/** 광석 수레(바퀴 4, 광석 더미) */
export function cart(k: Kit, rand: () => number, x: number, z: number, yaw: number, g?: Kit) {
  k.push(M([x, 0, z], 1, [0, yaw, 0]));
  k.add(box(1.7, 0.7, 1.05), 0x7b5133, M([0, 0.62, 0]));
  k.add(box(1.8, 0.1, 1.15), WOOD_D, M([0, 0.98, 0]), 0);
  k.add(box(1.0, 0.1, 0.1), 0x55504d, M([0, 0.4, 0]), 0);
  for (const sx of [-0.6, 0.6]) for (const sz of [-0.58, 0.58]) k.add(cyl(0.24, 0.24, 0.1, 7).rotateX(Math.PI / 2), 0x3f3a40, M([sx, 0.26, sz]), 0);
  const ore = [0xd2b0a2, 0xf2c14e, 0xa9c6d8, 0xc9a497];
  for (let i = 0; i < 5; i++) k.add(new THREE.IcosahedronGeometry(1, 0), ore[i % 4], M([-0.55 + (i % 3) * 0.55, 1.1 + rand() * 0.12, (i < 3 ? -0.2 : 0.22)], 0.3 + rand() * 0.12, [rand() * 3, rand() * 3, 0]), 0.05);
  if (g) { g.push(M([x, 0, z], 1, [0, yaw, 0])); glints(g, 0, 1.25, 0, 4, 0.9, rand); g.pop(); } // 반짝 광석
  k.pop();
}

/** 우물: 돌 테두리 + 물 + 기둥 + 작은 지붕 */
export function well(k: Kit, x: number, z: number) {
  k.push(M([x, 0, z]));
  k.add(cyl(1.0, 1.1, 0.85, 10), STONE, M([0, 0.42, 0]));
  k.add(cyl(0.78, 0.78, 0.05, 10), 0x6fb6d6, M([0, 0.8, 0]), 0);
  for (const sx of [-0.95, 0.95]) k.add(box(0.14, 1.7, 0.14), WOOD_D, M([sx, 1.5, 0]));
  k.add(box(2.2, 0.12, 0.12), WOOD_D, M([0, 2.3, 0]));
  for (const sx of [-1, 1]) k.add(box(1.5, 0.1, 1.5), 0x7a5348, M([sx * 0.55, 2.55, 0], 1, [0, 0, -sx * 0.55]));
  k.add(cyl(0.18, 0.15, 0.28, 6), WOOD, M([0.2, 1.8, 0.0]), 0);
  k.pop();
}

/** 분홍빛 바위 무더기(서쪽 능선과 같은 색) */
export function rocks(k: Kit, rand: () => number, x: number, z: number, s = 1) {
  for (let i = 0; i < 3; i++) {
    const r = s * (0.45 + rand() * 0.5);
    k.add(new THREE.IcosahedronGeometry(1, 0), ROCKS[Math.floor(rand() * 4)], M([x + (rand() - 0.5) * 1.6 * s, r * 0.35, z + (rand() - 0.5) * 1.4 * s], [r * 1.2, r * 0.7, r], [0, rand() * 3, 0]), 0.05);
  }
}

/** 벤치(등받이 없음) — yaw 방향을 바라봄 */
export function bench(k: Kit, x: number, z: number, yaw: number) {
  k.push(M([x, 0, z], 1, [0, yaw, 0]));
  k.add(box(1.7, 0.12, 0.55), 0xc08c55, M([0, 0.55, 0]));
  k.add(box(1.7, 0.5, 0.1), 0xb07c48, M([0, 0.9, -0.24]));
  for (const sx of [-0.7, 0.7]) k.add(box(0.12, 0.55, 0.5), WOOD_D, M([sx, 0.27, 0]), 0);
  k.pop();
}

/** 장작 더미 */
export function logs(k: Kit, x: number, z: number, yaw: number) {
  k.push(M([x, 0, z], 1, [0, yaw, 0]));
  for (const [px, py] of [[-0.3, 0.2], [0.3, 0.2], [0, 0.55]]) {
    k.add(cyl(0.2, 0.2, 1.3, 6).rotateZ(Math.PI / 2), 0x9a6a3e, M([0, py, px]));
    k.add(cyl(0.16, 0.16, 0.02, 6).rotateZ(Math.PI / 2), 0xe3c48f, M([0.66, py, px]), 0);
  }
  k.pop();
}

/** 이정표(고양이 발바닥 판) */
export function signpost(k: Kit, x: number, z: number, yaw: number) {
  k.push(M([x, 0, z], 1, [0, yaw, 0]));
  k.add(cyl(0.1, 0.13, 2.7, 5), WOOD_D, M([0, 1.35, 0]));
  k.add(box(1.5, 0.42, 0.08), 0xd9b27a, M([0.1, 2.15, 0.1], 1, [0, 0, 0.06]));
  k.add(box(1.3, 0.38, 0.08), 0xd9b27a, M([-0.1, 1.6, 0.1], 1, [0, 0, -0.05]));
  pawAt(k, 0x7a4f2c, M([-0.1, 1.6, 0.15]), 0.17);
  pawAt(k, 0x7a4f2c, M([0.1, 2.15, 0.15]), 0.19);
  k.pop();
}

/** 고양이 귀 달린 돌기둥 대문(남쪽 입구) */
export function gatePillar(s: Kit, g: Kit, x: number, z: number) {
  s.add(box(1.1, 2.4, 1.1), STONE, M([x, 1.2, z]));
  s.add(box(1.4, 0.2, 1.4), STONE_D, M([x, 2.5, z]), 0);
  for (const sx of [-1, 1]) {
    s.add(cyl(0, 0.34, 0.8, 4).rotateY(Math.PI / 4), 0xf0a35a, M([x + sx * 0.38, 3.0, z], [1, 1, 0.5], [0, 0, -sx * 0.18]), 0);
    s.add(cyl(0, 0.2, 0.5, 4).rotateY(Math.PI / 4), 0xf4aab4, M([x + sx * 0.38, 2.9, z + 0.1], [1, 1, 0.4], [0, 0, -sx * 0.18]), 0);
  }
  pawAt(s, 0x6e4a2e, M([x, 1.5, z - 0.56], 1, [0, Math.PI, 0]), 0.32);
  g.add(box(0.5, 0.35, 0.05), 0xffc76a, M([x, 0.6, z - 0.56]), 0);
}

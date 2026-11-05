// 굴 안 꾸밈: 갱도 나무틀·천장 판자·랜턴·벽 바위·수정 / 동굴 랜턴 기둥·수정·광맥·잔돌·종유석·광차·상자.
// 광석 자리(oreSpots)와 막힘(blockers)도 여기서 정한다.
import * as THREE from 'three';
import { Bag, hash } from './kit';
import { MINE, floorAt, caveR, wallF } from './layout';
import { Bags, WOOD, WOOD_D, WOOD_L, IRON, GOLD, CYAN, RED, ORE_GRAY, box, rbox, lantern, wallLantern, crystals, boulder, cart, crate, barrel } from './props';
import { ROCK_COLS } from './shell';
import type { OreType } from './ores';

const { D, CZ, HW, TH, LINTEL, RAIL_X } = MINE;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export interface Blocker { x: number; z: number; r: number }
export interface OreSpot { pos: THREE.Vector3; type: OreType }
/** 동굴 바닥의 각도 th, 반지름 배율 f 자리 */
export const cave = (th: number, f: number, dy = 0) => { const r = caveR(th) * f; return V(r * Math.sin(th), -D + dy, CZ + r * Math.cos(th)); };
const deg = (d: number) => (d * Math.PI) / 180;

export const FRAME_Z = [-1.6, -5.6, -9.6, -13.6, -17.6, -21.6, -25.6, -29.6, -33.6];

export function buildTunnel(B: Bags, blockers: Blocker[]) {
  const PX = 2.62;
  FRAME_Z.forEach((z, i) => {
    const y = floorAt(z);
    for (const s of [-1, 1]) {
      box(B.s, WOOD, [s * PX, y + LINTEL / 2, z], [0.42, LINTEL, 0.42]);
      box(B.s, WOOD_D, [s * PX, y + 0.25, z], [0.52, 0.5, 0.52]);
      // 모서리 비스듬 받침
      box(B.s, WOOD_D, [s * (PX - 0.55), y + LINTEL - 0.45, z], [0.26, 1.25, 0.3], [0, 0, s * 0.8]);
    }
    box(B.s, WOOD_L, [0, y + LINTEL + 0.24, z], [PX * 2 + 0.9, 0.5, 0.5]);
    // 천장 판자(다음 틀까지)
    if (i < FRAME_Z.length - 1) {
      const z2 = FRAME_Z[i + 1], y2 = floorAt(z2), pitch = Math.atan2(y2 - y, z - z2);
      for (const x of [-1.6, -0.8, 0, 0.8, 1.6]) {
        const h = y + (y2 - y) / 2 + LINTEL + 0.56 - (Math.abs(x) > 1 ? 0.12 : 0);
        box(B.s, hash(i, x, 2) > 0.5 ? WOOD : WOOD_D, [x, h, (z + z2) / 2], [0.76, 0.12, 4.1], [-pitch, 0, Math.sign(x) * (Math.abs(x) > 1 ? 0.3 : 0)]);
      }
    }
    // 랜턴: 틀마다 번갈아
    const s = i % 2 ? -1 : 1;
    if (i > 0) wallLantern(B, V(s * (PX - 0.2), y + 3.6, z + 0.25), V(-s, 0, 0.25).normalize());
    blockers.push({ x: -PX, z, r: 0.3 }, { x: PX, z, r: 0.3 });
  });
  // 벽에 박힌 둥근 바위(울퉁불퉁 덩어리 느낌)
  for (let i = 0; i < 9; i++) {
    for (const s of [-1, 1]) {
      const z = -3.6 - i * 4 + (hash(i, s) - 0.5) * 1.4, y = floorAt(z);
      if (z < -35.5) continue;
      boulder(B.s, ROCK_COLS[(i + (s > 0 ? 1 : 0)) % 4], V(s * (HW + 0.95), y + 0.6 + hash(i, s, 2) * 1.6, z), 1.1 + hash(i, s, 3) * 0.4, i * 13 + s, [0.9, 1, 1.2], i % 2);
      if (hash(i, s, 4) > 0.5) boulder(B.s, ROCK_COLS[(i + 2) % 4], V(s * (HW + 0.35), y + TH - 2.2, z + 1.5), 0.9, i * 7 + s * 3, [1, 0.8, 1.2], 0);
    }
  }
  // 갱도 수정(벽 아래쪽)
  const cs: [number, number, number, number][] = [[-1, -7.6, GOLD, 0.9], [1, -11.6, CYAN, 1.0], [-1, -19.6, RED, 0.7], [1, -23.6, GOLD, 1.0], [-1, -27.6, CYAN, 1.1], [1, -31.6, GOLD, 0.8], [1, -4.0, GOLD, 0.6]];
  cs.forEach(([s, z, c, sz], i) => crystals(B, V(s * (HW - 0.05), floorAt(z) + 0.25, z), V(-s * 0.8, 1, 0), c, sz, 4, i * 3.7));
  // 굴 가장자리 잔돌
  for (let i = 0; i < 14; i++) {
    const s = i % 2 ? 1 : -1, z = -2.5 - i * 2.4 - hash(i) * 1.2;
    boulder(B.s, ROCK_COLS[i % 4], V(s * (HW - 0.2), floorAt(z) + 0.1, z), 0.28 + hash(i, 5) * 0.2, i + 50, [1, 0.6, 1], 0);
  }
}

export function buildCavern(B: Bags, blockers: Blocker[]) {
  // 갱도 입구 큰 나무틀(동굴 쪽에서 보이는 테두리)
  const mz = -37.5;
  for (const s of [-1, 1]) {
    rbox(B.s, WOOD, [s * 3.25, -D + 2.9, mz], [0.7, 5.8, 0.7]);
    box(B.s, IRON, [s * 3.25, -D + 0.6, mz - 0.36], [0.4, 0.4, 0.05]);
    boulder(B.s, ROCK_COLS[s > 0 ? 1 : 2], V(s * 4.7, -D + 0.6, mz + 0.4), 1.4, 300 + s, [1, 1.1, 1]);
    boulder(B.s, ROCK_COLS[s > 0 ? 3 : 0], V(s * 4.5, -D + 3.3, mz + 0.7), 1.3, 310 + s, [1, 1, 1]);
    boulder(B.s, ROCK_COLS[s > 0 ? 0 : 3], V(s * 3.6, -D + 6.6, mz + 0.6), 1.3, 320 + s, [1.2, 0.8, 1]);
  }
  rbox(B.s, WOOD_L, [0, -D + 6.15, mz], [8.2, 0.8, 0.85]);
  // 모서리 받침 + 위 구석 바위(갱도 관과 동굴 구멍 사이 틈 가리기)
  for (const s of [-1, 1]) {
    box(B.s, WOOD_D, [s * 2.35, -D + 5.0, mz + 0.05], [0.6, 2.2, 0.5], [0, 0, s * 0.75]);
    boulder(B.s, ROCK_COLS[2], V(s * 2.7, -D + 5.5, mz + 0.9), 1.0, 340 + s, [1, 0.9, 1.3], 0);
  }
  boulder(B.s, ROCK_COLS[1], V(0, -D + 7.1, mz + 0.5), 1.5, 330, [1.6, 0.7, 1]);
  for (const s of [-1, 1]) box(B.s, IRON, [s * 3.2, -D + 6.15, mz - 0.44], [0.42, 0.42, 0.05]);
  blockers.push({ x: -3.25, z: mz, r: 0.45 }, { x: 3.25, z: mz, r: 0.45 });

  // 랜턴 기둥(동굴 둘레)
  const posts = [24, -24, 88, -88, 136, -136];
  // 벽 랜턴(동굴을 따뜻하게)
  for (const d of [52, -54, 112, -110, 160, -160]) {
    const p = cave(deg(d), wallF(3.6) - 0.02, 3.6), toC = V(-p.x, 0, CZ - p.z).normalize();
    wallLantern(B, p, toC, true);
  }
  posts.forEach((d, i) => {
    const p = cave(deg(d), 0.86), h = 3.4;
    const toC = V(-p.x, 0, CZ - p.z).normalize();
    box(B.s, WOOD, [p.x, p.y + h / 2, p.z], [0.32, h, 0.32]);
    box(B.s, WOOD_D, [p.x, p.y + 0.2, p.z], [0.48, 0.4, 0.48]);
    const arm = p.clone().setY(p.y + h - 0.15);
    box(B.s, WOOD_D, [arm.x + toC.x * 0.35, arm.y, arm.z + toC.z * 0.35], [0.16, 0.16, 0.16]);
    wallLantern(B, arm, toC, true);
    blockers.push({ x: p.x, z: p.z, r: 0.35 });
    if (i < 2) B.lights.push({ p: V(p.x, -D + 0.5, p.z), c: 0xffa860, i: 0.3, r: 4 });
  });
  // 천장에 매달린 랜턴 몇 개(줄)
  for (const [x, z, y] of [[0, -44, 6.4], [-5, -53, 7.2], [5.5, -54, 7.0], [0, -60, 6.0]]) {
    const p = V(x, -D + y, z);
    box(B.s, 0x5a4a40, [x, p.y + 1.6, z], [0.04, 2.6, 0.04]);
    lantern(B, p, 1.15);
  }

  // 큰 수정(벽에서 자람): 금빛·하늘빛, 끝에 큰 하늘빛, 붉은 것 조금
  const big: [number, number, number, number][] = [
    [58, GOLD, 1.5, 0.4], [-60, GOLD, 1.3, 0.3], [112, CYAN, 1.6, 0.6], [-114, CYAN, 1.5, 0.4],
    [150, RED, 1.0, 0.3], [-155, GOLD, 1.4, 1.6], [172, CYAN, 2.1, 0.5], [-178, CYAN, 1.7, 2.2], [40, CYAN, 0.9, 2.6], [-40, RED, 0.8, 0.5],
  ];
  big.forEach(([d, c, sz, dy], i) => {
    const b = cave(deg(d), wallF(dy) + 0.03, dy), toC = V(-b.x, 0, CZ - b.z).normalize();
    crystals(B, b.addScaledVector(toC, 0.2), toC.clone().multiplyScalar(0.9).setY(dy > 1 ? 0.4 : 1), c, sz, 5, 40 + i * 2.3);
  });
  // 천장 작은 수정
  for (let i = 0; i < 6; i++) {
    const th = deg(i * 60 + 20), p = cave(th, 0.5, 9.0 + hash(i) * 0.6);
    crystals(B, p, V(0, -1, 0), i % 2 ? CYAN : GOLD, 0.6, 3, 90 + i, i % 2 === 0);
  }
  // 벽 광맥(장식): 회색 돌·구리·금·하늘빛
  for (let i = 0; i < 16; i++) {
    const d = 30 + (i / 16) * 300 + hash(i, 1) * 8, th = deg(d), a = Math.abs(((d + 180) % 360) - 180);
    const kind = a < 70 ? 'stone' : a < 115 ? 'copper' : a < 150 ? 'gold' : 'diamond';
    const vy = 1.2 + hash(i, 2) * 3.2, p = cave(th, wallF(vy) + 0.07, vy);
    for (let k = 0; k < 3; k++) {
      const q = p.clone().add(V((hash(i, k, 3) - 0.5) * 1.4, (hash(i, k, 4) - 0.5) * 1.2, (hash(i, k, 5) - 0.5) * 1.4));
      const r = 0.22 + hash(i, k, 6) * 0.2;
      if (kind === 'stone') boulder(B.s, ORE_GRAY, q, r * 1.3, i * 9 + k, [1, 0.9, 1], 0);
      else if (kind === 'copper') boulder(B.s, 0xd27a3e, q, r * 1.2, i * 9 + k, [1, 0.9, 1], 0);
      else B.g.add(new THREE.IcosahedronGeometry(r, 0), kind === 'gold' ? GOLD : CYAN, new THREE.Matrix4().makeTranslation(q.x, q.y, q.z), { glow: 1 });
    }
  }
  // 벽 아래 둥근 바위 + 잔돌(벽과 바닥 이음매 가리기)
  for (let i = 0; i < 30; i++) {
    const d = 22 + (i / 30) * 316 + hash(i, 7) * 6, th = deg(d);
    const big = i % 2 === 0;
    boulder(B.s, ROCK_COLS[i % 4], cave(th, big ? 1.02 : 0.95, big ? 0.5 : 0.1), big ? 1.3 + hash(i) * 0.6 : 0.4 + hash(i) * 0.3, 200 + i, big ? [1.2, 1, 1] : [1, 0.6, 1], big ? 1 : 0);
  }
  // 종유석
  for (let i = 0; i < 12; i++) {
    const th = deg(i * 30 + 10 + hash(i) * 12), f = 0.45 + hash(i, 2) * 0.35;
    const p = cave(th, f), h = 10.6 - f * 7.5;
    const len = 0.9 + hash(i, 3) * 1.3;
    B.s.add(new THREE.ConeGeometry(0.35 + hash(i, 4) * 0.2, len, 5).rotateX(Math.PI), ROCK_COLS[i % 4], new THREE.Matrix4().makeTranslation(p.x, -D + h - len / 2 + 0.3, p.z));
  }
  // 레일 끝 광차·멈춤목, 짐 더미
  cart(B, V(RAIL_X, -D, -42.6), 0, 'gold', 7);
  box(B.s, WOOD_D, [RAIL_X, -D + 0.35, -44.6], [1.3, 0.5, 0.35]);
  blockers.push({ x: RAIL_X, z: -42.6, r: 1.0 }, { x: RAIL_X, z: -44.6, r: 0.6 });
  const pile = cave(deg(-62), 0.78);
  crate(B, pile, 1.0, 0.4, 'gray', 11);
  crate(B, pile.clone().add(V(0.3, 1.0, 0.1)), 0.8, 0.9, false, 12);
  barrel(B, pile.clone().add(V(1.2, 0, 0.9)), 1, 'gold', 13);
  blockers.push({ x: pile.x + 0.4, z: pile.z + 0.4, r: 1.3 });
  const pile2 = cave(deg(61), 0.9);
  barrel(B, pile2, 1, 'gray', 14);
  barrel(B, pile2.clone().add(V(0.6, 0, -0.8)), 0.9, false, 15);
  blockers.push({ x: pile2.x + 0.3, z: pile2.z - 0.4, r: 1.0 });
}

/** 광석 자리: 입구 쪽 돌, 깊을수록 구리·금, 맨 끝 다이아 */
export function oreSpots(): OreSpot[] {
  const S: OreSpot[] = [];
  const wall: [number, OreType][] = [
    [34, 'stone'], [-36, 'stone'], [52, 'stone'], [-50, 'stone'],
    [72, 'copper'], [-74, 'copper'], [100, 'copper'], [-100, 'copper'],
    [120, 'gold'], [-124, 'gold'], [146, 'gold'], [-146, 'gold'],
    [164, 'diamond'], [-166, 'diamond'], [180, 'diamond'],
  ];
  for (const [d, t] of wall) S.push({ pos: cave(deg(d), 0.8), type: t });
  const floor: [number, number, OreType][] = [[4.5, -46, 'stone'], [-4, -47.5, 'stone'], [7, -52.5, 'copper'], [-7.5, -53, 'copper'], [3.6, -57.2, 'gold'], [-4, -58.5, 'gold']];
  for (const [x, z, t] of floor) S.push({ pos: V(x, -D, z), type: t });
  return S;
}

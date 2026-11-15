// 굴 안 꾸밈: 갱도 나무틀·천장 판자·랜턴·벽 바위·수정 / 방마다 통로 어귀 나무틀·벽 랜턴·수정·광맥·잔돌·종유석 / 광차.
// 방마다 분위기: 방 1 주황 등불(돌·구리) · 방 2 금빛 수정 · 방 3 하늘빛 수정(다이아). 빛은 모두 굽는다(실시간 조명 없음).
// 광석 자리(oreSpots)는 shared/mineShape.ts MINE_ORES 표 그대로, 막힘(blockers)은 여기서 정한다.
import * as THREE from 'three';
import { hash } from './kit';
import { MINE, ROOMS, floorAt, roomR, wallF } from './layout';
import { roomHoles, inHole } from './shell';
import { Bags, WOOD, WOOD_D, WOOD_L, IRON, GOLD, CYAN, RED, ORE_GRAY, box, rbox, lantern, wallLantern, crystals, boulder, cart } from './props';
import { ROCK_COLS } from './shell';
import { MINE_ORES } from '../../../shared/mineShape';
import type { OreType } from './ores';

const { D, HW, TH, LINTEL, RAIL_X } = MINE;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export interface Blocker { x: number; z: number; r: number }
export interface OreSpot { pos: THREE.Vector3; type: OreType }
/** 방 i 바닥의 각도 th, 반지름 배율 f 자리 */
export const roomPt = (i: number, th: number, f: number, dy = 0) => { const r = roomR(i, th) * f; return V(r * Math.sin(th), -D + dy, ROOMS[i].z + r * Math.cos(th)); };
const deg = (d: number) => (d * Math.PI) / 180;
/** 방 가운데를 향하는 수평 방향 */
const toCenter = (i: number, p: THREE.Vector3) => V(-p.x, 0, ROOMS[i].z - p.z).normalize();

export const FRAME_Z = [-1.6, -5.6, -9.6, -13.6, -17.6, -21.6, -25.6, -29.6, -33.6];

export function buildTunnel(B: Bags, blockers: Blocker[]) {
  const PX = HW - 0.38, k = HW / 3;
  FRAME_Z.forEach((z, i) => {
    const y = floorAt(z);
    for (const s of [-1, 1]) {
      box(B.s, WOOD, [s * PX, y + LINTEL / 2, z], [0.42, LINTEL, 0.42]);
      box(B.s, WOOD_D, [s * PX, y + 0.25, z], [0.52, 0.5, 0.52]);
      // 모서리 비스듬 받침
      box(B.s, WOOD_D, [s * (PX - 0.6), y + LINTEL - 0.45, z], [0.26, 1.35, 0.3], [0, 0, s * 0.8]);
    }
    box(B.s, WOOD_L, [0, y + LINTEL + 0.24, z], [PX * 2 + 0.9, 0.5, 0.5]);
    // 천장 판자(다음 틀까지)
    if (i < FRAME_Z.length - 1) {
      const z2 = FRAME_Z[i + 1], y2 = floorAt(z2), pitch = Math.atan2(y2 - y, z - z2);
      for (const x of [-2.4, -1.2, 0, 1.2, 2.4]) {
        const h = y + (y2 - y) / 2 + LINTEL + 0.56 - (Math.abs(x) > 1.5 ? 0.14 : 0);
        box(B.s, hash(i, x, 2) > 0.5 ? WOOD : WOOD_D, [x, h, (z + z2) / 2], [1.14, 0.12, 4.1], [-pitch, 0, Math.sign(x) * (Math.abs(x) > 1.5 ? 0.3 : 0)]);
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
      if (z < -34.5) continue;
      boulder(B.s, ROCK_COLS[(i + (s > 0 ? 1 : 0)) % 4], V(s * (HW + 0.95), y + 0.6 + hash(i, s, 2) * 1.6, z), 1.1 + hash(i, s, 3) * 0.4, i * 13 + s, [0.9, 1, 1.2], i % 2);
      if (hash(i, s, 4) > 0.5) boulder(B.s, ROCK_COLS[(i + 2) % 4], V(s * (HW * 0.8 + 0.35), y + TH - 2.2, z + 1.5), 0.9, i * 7 + s * 3, [1, 0.8, 1.2], 0);
    }
  }
  // 갱도 수정(벽 아래쪽)
  const cs: [number, number, number, number][] = [[-1, -7.6, GOLD, 0.9], [1, -11.6, CYAN, 1.0], [-1, -19.6, RED, 0.7], [1, -23.6, GOLD, 1.0], [-1, -27.6, CYAN, 1.1], [1, -31.6, GOLD, 0.8], [1, -4.0, GOLD, 0.6]];
  cs.forEach(([s, z, c, sz], i) => crystals(B, V(s * (HW * 1.02 - 0.05), floorAt(z) + 0.25, z), V(-s * 0.8, 1, 0), c, sz, 4, i * 3.7));
  // 굴 가장자리 잔돌
  for (let i = 0; i < 14; i++) {
    const s = i % 2 ? 1 : -1, z = -2.5 - i * 2.4 - hash(i) * 1.2;
    boulder(B.s, ROCK_COLS[i % 4], V(s * (HW - 0.2 * k), floorAt(z) + 0.1, z), 0.28 + hash(i, 5) * 0.2, i + 50, [1, 0.6, 1], 0);
  }
}

/** 통로 어귀 큰 나무틀(방 쪽에서 보이는 테두리). z = 틀 자리, hw = 통로 반폭, dir = 방 안쪽(+1 이면 +z 쪽이 방) */
function portalFrame(B: Bags, blockers: Blocker[], z: number, hw: number, dir: 1 | -1, seed: number) {
  const px = hw + 0.25, dz = -dir * 0.4; // dz: 통로 쪽으로 살짝
  for (const s of [-1, 1]) {
    rbox(B.s, WOOD, [s * px, -D + 2.9, z], [0.7, 5.8, 0.7]);
    box(B.s, IRON, [s * px, -D + 0.6, z + dir * 0.36], [0.4, 0.4, 0.05]);
    boulder(B.s, ROCK_COLS[s > 0 ? 1 : 2], V(s * (px + 1.45), -D + 0.6, z + dz), 1.4, seed + s, [1, 1.1, 1]);
    boulder(B.s, ROCK_COLS[s > 0 ? 3 : 0], V(s * (px + 1.25), -D + 3.3, z + dz * 1.7), 1.3, seed + 10 + s, [1, 1, 1]);
    boulder(B.s, ROCK_COLS[s > 0 ? 0 : 3], V(s * (px + 0.35), -D + 6.6, z + dz * 1.5), 1.3, seed + 20 + s, [1.2, 0.8, 1]);
    box(B.s, WOOD_D, [s * (px - 0.9), -D + 5.0, z + dir * 0.05], [0.6, 2.2, 0.5], [0, 0, s * 0.75]);
    boulder(B.s, ROCK_COLS[2], V(s * (px - 0.55), -D + 5.5, z - dir * 0.9), 1.0, seed + 40 + s, [1, 0.9, 1.3], 0);
    box(B.s, IRON, [s * (px - 0.05), -D + 6.15, z + dir * 0.44], [0.42, 0.42, 0.05]);
  }
  rbox(B.s, WOOD_L, [0, -D + 6.15, z], [px * 2 + 1.7, 0.8, 0.85]);
  boulder(B.s, ROCK_COLS[1], V(0, -D + 7.1, z - dir * 0.5), 1.5, seed + 30, [1.6, 0.7, 1]);
  blockers.push({ x: -px, z, r: 0.45 }, { x: px, z, r: 0.45 });
  // 어귀 랜턴(통로 쪽에서 다음 방이 밝게 보이게)
  wallLantern(B, V(px - 0.1, -D + 4.2, z + dir * 0.4), V(-0.5, 0, dir).normalize());
}

/** 방마다 분위기: 수정 색·광맥 종류·벽 랜턴 각도(±)·가운데 장식 */
interface Look { crys: number[]; vein: ('stone' | 'copper' | 'gold' | 'diamond')[]; lamps: number[]; bigCrys: number }
const LOOK: Look[] = [
  { crys: [RED, GOLD], vein: ['stone', 'copper'], lamps: [56, 100, 150], bigCrys: 0.9 },
  { crys: [GOLD], vein: ['gold', 'copper', 'gold'], lamps: [56, 102, 152], bigCrys: 1.3 },
  { crys: [CYAN, CYAN, GOLD], vein: ['gold', 'diamond'], lamps: [64, 120, 180], bigCrys: 1.6 },
];

function buildRoomDecor(B: Bags, blockers: Blocker[], i: number) {
  const L = LOOK[i], m = ROOMS[i];
  // 통로 어귀 나무틀(방 안쪽 벽에)
  for (const h of roomHoles(i)) {
    if (h.th === 0) portalFrame(B, blockers, m.z + m.r - 1.5, h.hw, -1, 300 + i * 50);
    else portalFrame(B, blockers, m.z - m.r + 1.5, h.hw, 1, 320 + i * 50);
  }
  // 벽 랜턴(양쪽 거울)
  for (const a of L.lamps) for (const s of a === 180 ? [1] : [-1, 1]) {
    const th = deg(s * a), p = roomPt(i, th, wallF(3.6) - 0.02, 3.6);
    wallLantern(B, p, toCenter(i, p), true);
  }
  // 천장에 매달린 랜턴 2개(줄)
  for (const [x, dz, y] of [[-3.5, 3, 7.0], [3.5, -3, 7.2]]) {
    const p = V(x, -D + y, m.z + dz);
    box(B.s, 0x5a4a40, [x, p.y + 1.4, p.z], [0.04, 2.2, 0.04]);
    lantern(B, p, 1.1);
  }
  // 큰 수정(벽 높은 곳에서 안쪽·위로): 방 색
  for (let k = 0; k < 8; k++) {
    const a = 30 + (k / 8) * 300 + hash(i, k, 9) * 12, th = deg(a);
    if (inHole(i, th, 0.12)) continue;
    const dy = 2.4 + hash(i, k, 3) * 3.4, b = roomPt(i, th, wallF(dy) + 0.03, dy), tc = toCenter(i, b);
    crystals(B, b.addScaledVector(tc, 0.2), tc.clone().multiplyScalar(0.9).setY(0.5), L.crys[k % L.crys.length], L.bigCrys * (0.8 + hash(i, k, 4) * 0.5), 5, 40 + i * 30 + k * 2.3);
  }
  // 천장 작은 수정
  for (let k = 0; k < 4; k++) {
    const th = deg(k * 90 + 45), p = roomPt(i, th, 0.5, 8.6 + hash(i, k) * 0.5);
    crystals(B, p, V(0, -1, 0), L.crys[k % L.crys.length], 0.55, 3, 90 + i * 10 + k, k % 2 === 0);
  }
  // 벽 광맥(장식): 방 종류에 맞게
  for (let k = 0; k < 12; k++) {
    const a = 30 + (k / 12) * 300 + hash(i, k, 1) * 8, th = deg(a);
    if (inHole(i, th, 0.1)) continue;
    const kind = L.vein[k % L.vein.length];
    const vy = 1.6 + hash(i, k, 2) * 3.4, p = roomPt(i, th, wallF(vy) + 0.07, vy);
    for (let q = 0; q < 3; q++) {
      const o = p.clone().add(V((hash(i * 7 + k, q, 3) - 0.5) * 1.4, (hash(i * 7 + k, q, 4) - 0.5) * 1.2, (hash(i * 7 + k, q, 5) - 0.5) * 1.4));
      const r = 0.22 + hash(i * 7 + k, q, 6) * 0.2;
      if (kind === 'stone') boulder(B.s, ORE_GRAY, o, r * 1.3, i * 99 + k * 9 + q, [1, 0.9, 1], 0);
      else if (kind === 'copper') boulder(B.s, 0xd27a3e, o, r * 1.2, i * 99 + k * 9 + q, [1, 0.9, 1], 0);
      else B.g.add(new THREE.IcosahedronGeometry(r, 0), kind === 'gold' ? GOLD : CYAN, new THREE.Matrix4().makeTranslation(o.x, o.y, o.z), { glow: 1 });
    }
  }
  // 벽 밑 둥근 바위 + 잔돌(벽과 바닥 이음매 가리기). 통로 구멍은 비움
  for (let k = 0; k < 26; k++) {
    const th = deg((k / 26) * 360 + hash(i, k, 7) * 6 - 180);
    if (inHole(i, th, 0.05)) continue;
    const big = k % 2 === 0;
    boulder(B.s, ROCK_COLS[k % 4], roomPt(i, th, big ? 1.02 : 0.95, big ? 0.5 : 0.1), big ? 1.2 + hash(i, k) * 0.5 : 0.35 + hash(i, k) * 0.3, 200 + i * 40 + k, big ? [1.2, 1, 1] : [1, 0.6, 1], big ? 1 : 0);
  }
  // 종유석
  for (let k = 0; k < 9; k++) {
    const th = deg(k * 40 + 10 + hash(i, k) * 12), f = 0.4 + hash(i, k, 2) * 0.35;
    const p = roomPt(i, th, f), h = 10.6 - f * 7.5;
    const len = 0.9 + hash(i, k, 3) * 1.2;
    B.s.add(new THREE.ConeGeometry(0.33 + hash(i, k, 4) * 0.2, len, 5).rotateX(Math.PI), ROCK_COLS[k % 4], new THREE.Matrix4().makeTranslation(p.x, -D + h - len / 2 + 0.3, p.z));
  }
}

export function buildRooms(B: Bags, blockers: Blocker[]) {
  for (let i = 0; i < ROOMS.length; i++) buildRoomDecor(B, blockers, i);
  // 방 1: 레일 끝 광차·멈춤목
  cart(B, V(RAIL_X, -D, -39.4), 0, 'gold', 7);
  box(B.s, WOOD_D, [RAIL_X, -D + 0.35, -41.2], [1.3, 0.5, 0.35]);
  blockers.push({ x: RAIL_X, z: -39.4, r: 1.0 }, { x: RAIL_X, z: -41.2, r: 0.6 });
  // 방 3: 뒷벽 앞 큰 하늘빛 수정 무더기(막다른 방의 보물)
  const r3 = ROOMS[2], c3 = V(0, -D, r3.z - 4.6);
  crystals(B, c3, V(0, 1, 0.15), CYAN, 2.2, 6, 777);
  crystals(B, c3.clone().add(V(1.1, 0, 0.4)), V(0.5, 1, 0.2), CYAN, 1.2, 4, 778);
  crystals(B, c3.clone().add(V(-1.1, 0, 0.4)), V(-0.5, 1, 0.2), CYAN, 1.2, 4, 779);
  blockers.push({ x: c3.x, z: c3.z, r: 1.3 });
}

/** 광석 자리: shared/mineShape.ts MINE_ORES 표 그대로(방 1 돌·구리 / 방 2 금 / 방 3 다이아) */
export function oreSpots(): OreSpot[] {
  return MINE_ORES.map((o) => ({ pos: V(o.x, -D, o.z), type: o.type }));
}

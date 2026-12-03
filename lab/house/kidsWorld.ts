// 복도 + 아이방(11-27)의 '고양이가 보는 방 모양'·방 구역·장치 자리. three 좌표(x 같음, z = -블렌더 y, 위 = y).
// 치수는 tools/blender/house_kids.py 와 같게 옮겨 적음(방을 고치면 여기도). 거실 뒤 벽(z -2.4) 너머: 복도 z -3.52~-2.52 · 아이방 x -2.7~-0.12, z -5.6~-2.52.
// 쓰는 곳: catHouseWorld.houseWorld(고양이 상자표) · humanNav(아빠 길) · houseRooms(방마다 그리기·문) · catChainKids(장치 자리).
import type { Solid } from '../../shared/houseWorld';
import { studyWalls, studyFurniture } from './studyWorld';
import { bedWalls, bedFurniture } from './bedWorld';

const B = (name: string, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, round = false): Solid => ({ name, x0, x1, z0, z1, y0, y1, round });
/** 블렌더 좌표 사각형(x0..x1, y0..y1) 그대로 → three 상자 */
const K = (name: string, x0: number, x1: number, by0: number, by1: number, y0: number, y1: number) => B(name, x0, x1, -by1, -by0, y0, y1);
const KR = (name: string, cx: number, cy: number, r: number, y0: number, y1: number) => B(name, cx - r, cx + r, -cy - r, -cy + r, y0, y1, true);

const HT = 2.35;
/** 집 전체(거실 + 복도 + 아이방 + 11-28 서재 · 안방) 바닥 범위(three) — 앞 벽 너머(안방·현관)는 bedWorld 가 상자로 막음 */
export const ROOMS_BOUNDS = { x0: -2.7, x1: 7.3, z0: -6.2, z1: 6.04, ceil: HT };
/** 문 구멍(three): 거실 → 복도(벽 z -2.52~-2.4) · 복도 → 아이방(벽 x -0.12~0) */
export const DOORS = {
  living: { x0: 2.95, x1: 3.85, z0: -2.52, z1: -2.4, h: 2.1 },
  kids: { x0: -0.12, x1: 0.0, z0: -3.42, z1: -2.62, h: 2.1 },
};
/** 방 구역(three 바닥 사각형): 카메라·고양이가 어느 방인가(houseRooms 그리기) */
export type Zone = 'living' | 'hall' | 'kids' | 'study' | 'bed';
export function zoneAt(x: number, z: number): Zone {
  if (z > 2.46 && x > 4.64) return 'bed'; // 11-28 안방(문 구멍 가운데에서 나눔)
  if (z > -2.46) return 'living';
  if (x < -0.06) return 'kids';
  return z < -3.58 ? 'study' : 'hall'; // 서재 문 구멍(벽 z -3.64~-3.52) 가운데에서 나눔
}

/** 벽(문 구멍 빼고)·안 지은 곳(서재 자리·그 너머)을 채운 상자 — 고양이·아빠·카메라·물리가 같이 봄 */
function walls(): Solid[] {
  const L = DOORS.living, D = DOORS.kids;
  return [
    B('wall', -2.7, L.x0, L.z0, L.z1, 0, HT), B('wall', L.x1, 7.3, L.z0, L.z1, 0, HT), B('wallTop', L.x0, L.x1, L.z0, L.z1, L.h, HT),
    B('wall', D.x0, D.x1, D.z1, -2.52, 0, HT), B('wall', D.x0, D.x1, -3.52, D.z0, 0, HT), B('wallTop', D.x0, D.x1, D.z0, D.z1, D.h, HT),
    B('wall', 4.9, 7.3, -3.64, -2.52, 0, HT), // 복도 동쪽 끝 너머
    ...studyWalls(), // 11-28 복도 북쪽 벽(서재 문 구멍) · 서재 벽 · 안 지은 곳(studyWorld.ts)
    ...bedWalls(), // 11-28 거실 앞 벽(안방 문 구멍)·안방 벽·안 지은 곳·현관 입구(bedWorld.ts)
  ];
}

/** 아이방·복도 가구(house_kids.py BUNK·DRESSER·DESK·SHELF·LEDGE·RUG 등) */
function furniture(): Solid[] {
  const s: Solid[] = [
    // 창대(창 아래 넓은 판, 고양이 앉는 곳) — 밑은 비어 아기는 지나감
    K('ledge', -2.7, -2.42, 3.25, 4.65, 0.62, 0.72),
    // 이층 침대: 아래 매트(0.42) · 위층(밑면 1.10 ~ 매트 1.36) · 머리·발판 · 기둥 넷 · 위층 난간(뒤 전체 · 앞은 사다리 자리 비움) · 사다리
    K('bunkLow', -2.615, -0.765, 4.62, 5.58, 0, 0.42), K('bunkTop', -2.615, -0.765, 4.62, 5.58, 1.10, 1.36),
    K('bunkEnd', -2.68, -2.615, 4.62, 5.58, 0, 0.52), K('bunkEnd', -0.765, -0.70, 4.62, 5.58, 0, 0.52),
    K('bunkEnd', -2.68, -2.615, 4.62, 5.58, 1.04, 1.62), K('bunkEnd', -0.765, -0.70, 4.62, 5.58, 1.04, 1.62),
    K('bunkGuard', -2.615, -0.765, 5.54, 5.58, 1.36, 1.61), K('bunkGuard', -2.615, -1.185, 4.62, 4.66, 1.36, 1.61),
    K('ladder', -1.17, -0.78, 4.57, 4.61, 0, 1.62),
    // 서랍장(0.9) + 위 버섯 등 · 그림책
    K('dresser', -0.58, -0.12, 4.70, 5.50, 0, 0.9), KR('lamp', -0.35, 5.34, 0.09, 0.9, 1.115), K('drBooks', -0.415, -0.245, 4.785, 4.87, 0.9, 1.12),
    // 아이 책상(윗면 0.45, 밑으로 다님) + 다리 넷 · 둥근 의자(0.28)
    K('desk', -2.36, -1.76, 3.55, 4.35, 0.392, 0.45),
    ...[[-2.31, 3.6], [-1.81, 3.6], [-2.31, 4.3], [-1.81, 4.3]].map(([x, y]) => KR('deskLeg', x, y, 0.022, 0, 0.42)),
    KR('stool', -2.06, 3.3, 0.15, 0, 0.28),
    // 교구장(0.62) · 러그(1.2 cm) · 열린 아이방 문짝(남쪽 벽에 붙음)
    K('toyShelf', -2.62, -1.32, 2.52, 2.84, 0, 0.62), K('kidsRug', -1.85, -0.45, 3.25, 4.45, 0, 0.012),
    K('kdoorLeaf', -0.92, -0.13, 2.56, 2.61, 0, 2.09),
    ...studyFurniture(), // 11-28 서재 가구
    ...bedFurniture(), // 11-28 안방 가구
  ];
  return s;
}

/** 복도·아이방·서재 상자 전부(벽 + 가구) */
export function roomSolids(): Solid[] { return [...walls(), ...furniture()]; }
/** 문이 닫혀 있는 동안 막는 상자(자산을 다 받으면 houseRooms 가 뺌) */
export const DOOR_SHUT: Solid = { name: 'doorShut', x0: DOORS.living.x0, x1: DOORS.living.x1, z0: DOORS.living.z0, z1: DOORS.living.z1, y0: 0, y1: HT };

/** 장치 자리(three): E 블록 탑 둘(책상 위) · F S자 도미노(러그 위, 끝 = 실로폰) · G 볼링(공 = 교구장 위, 핀 = 복도 동쪽 끝) */
export const KIDS_SPOTS = {
  desk: { y: 0.45, towers: [[-2.08, -3.78], [-2.08, -4.14]] as [number, number][] },
  /** S자 길: t 0~1 → (x, z) */
  domino: (t: number): [number, number] => [-1.69 + 0.92 * t, -(3.95 + 0.26 * Math.sin(Math.PI * 2 * t))], // 첫 개 = 책상 동쪽 끝 바로 앞(블록이 쏟아지는 곳)
  rug: 0.012,
  xylo: { x: -0.66, z: -3.95 },
  shelfTop: 0.62, ball: { x: -1.42, z: -2.7 },
  pins: { x: 4.25, z: -3.02, dx: 0.078, dz: 0.09 },
  lane: { z: -3.02, x0: -0.4, x1: 4.15 }, // 빠른 판 아이방 시작 자리는 rules quick.kidsStart
};

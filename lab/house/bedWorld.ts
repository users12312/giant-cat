// 안방(11-28)의 '고양이가 보는 방 모양'·문·장치 자리. three 좌표(x 같음, z = -블렌더 y, 위 = y).
// 치수는 tools/blender/house_bed.py 와 같게 옮겨 적음(방을 고치면 여기도). 거실 앞 벽(z 2.4~2.52) 너머: 안방 x 4.70~7.3, z 2.52~5.92.
// 앞 벽이 이제 방 경계가 아니므로(집 범위 z 6.04 까지) 안 지은 곳·현관 입구를 상자로 막음. 현관 입구 막힘 ENTRY_SHUT 은 끝 장면(houseOutro)이 잠깐 뺌.
// 쓰는 곳: kidsWorld.roomSolids(벽·가구를 같이 돌려줌) · houseRooms(문·그리기) · catChainBed(장치 자리).
import type { Solid } from '../../shared/houseWorld';

const B = (name: string, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, round = false): Solid => ({ name, x0, x1, z0, z1, y0, y1, round });
const R = (name: string, cx: number, cz: number, r: number, y0: number, y1: number) => B(name, cx - r, cx + r, cz - r, cz + r, y0, y1, true);
const HT = 2.35;

/** 안방 바닥(three) · 문 구멍(거실 앞 벽) · 문짝 경첩(방 쪽 면, 서쪽 문설주) */
export const BEDROOM = { x0: 4.70, x1: 7.3, z0: 2.52, z1: 5.92 };
export const BDOOR = { x0: 5.62, x1: 6.47, z0: 2.4, z1: 2.52, h: 2.1, hinge: [5.62, 2.5] as [number, number] };
/** 계단식 화분대(동쪽 창 아래): 칸마다 x 범위·윗면(방 쪽이 낮음) · z 범위 */
export const STAND = { z0: 2.66, z1: 3.82, tiers: [{ x0: 6.68, x1: 6.88, top: 0.3 }, { x0: 6.88, x1: 7.08, top: 0.55 }, { x0: 7.08, x1: 7.28, top: 0.8 }] };
export const BED = { x0: 5.4, x1: 6.75, z0: 3.92, z1: 5.92, top: 0.5, head: 0.45 };
export const VANITY = { x0: 4.73, x1: 5.33, z0: 5.46, z1: 5.9, h: 0.74 };

/** 벽(문 구멍 빼고) · 안 지은 곳(거실 앞 벽 너머 서쪽 · 현관과 안방 사이) */
export function bedWalls(): Solid[] {
  const D = BDOOR;
  return [
    B('wall', -2.7, 2.75, 2.4, 4.2, 0, HT), // 거실 앞 벽 너머(소파 뒤 · 안 지은 곳)
    B('wall', 4.10, 4.58, 2.4, 4.2, 0, HT), // 현관 동쪽 벽 ~ 안방 서쪽 벽 사이
    B('wall', 4.58, D.x0, D.z0, D.z1, 0, HT), B('wall', D.x1, 7.3, D.z0, D.z1, 0, HT), B('wallTop', D.x0, D.x1, D.z0, D.z1, D.h, HT), // 거실 앞 벽(안방 문 구멍)
    B('wall', 4.58, 4.70, D.z1, 6.04, 0, HT), // 안방 서쪽 벽
    B('wall', 4.58, 7.3, 5.92, 6.04, 0, HT), // 안방 남쪽 벽
    ENTRY_SHUT,
  ];
}

/** 안방 가구(물리·아빠 길·카메라가 같이 봄) */
export function bedFurniture(): Solid[] {
  return [
    // 계단식 화분대: 칸마다 통 상자(밑으로 못 들어감) · 창턱(고양이 앉는 곳)
    ...STAND.tiers.map((t) => B('plantStand', t.x0, t.x1, STAND.z0, STAND.z1, 0, t.top)),
    B('bwinSill', 7.1, 7.3, 2.65, 3.85, 0.92, 0.95),
    // 침대: 이불 쪽(0.5) · 머리 쪽 매트(0.45) · 베개 둘 · 머리판
    B('bed', BED.x0, BED.x1, BED.z0, 5.3, 0, BED.top), B('bed', BED.x0, BED.x1, 5.3, 5.84, 0, BED.head),
    B('bedPillow', 5.5, 6.66, 5.45, 5.78, BED.head, 0.6), B('headboard', 5.35, 6.8, 5.83, 5.92, 0, 1.1),
    // 협탁(0.5) + 켜진 스탠드
    B('nightstand', 6.85, 7.27, 5.5, 5.9, 0, 0.5), R('bedLamp', 7.06, 5.7, 0.07, 0.5, 0.72), R('bedShade', 7.06, 5.7, 0.135, 0.7, 0.88),
    // 화장대(밑은 비어 지나감): 상판 · 서랍 몸 · 다리 넷 · 앞 의자
    B('vanity', VANITY.x0, VANITY.x1, VANITY.z0, VANITY.z1, 0.71, VANITY.h), B('vanityBox', VANITY.x0 + 0.02, VANITY.x1 - 0.02, VANITY.z0 + 0.02, VANITY.z1 - 0.02, 0.59, 0.71),
    ...[[4.77, 5.5], [5.29, 5.5], [4.77, 5.86], [5.29, 5.86]].map(([x, z]) => B('vanityLeg', x - 0.015, x + 0.015, z - 0.015, z + 0.015, 0, 0.59)),
    R('stool', 5.03, 5.34, 0.165, 0.42, 0.45), R('stoolLeg', 5.03, 5.34, 0.1, 0, 0.42),
    B('bedRug', 5.0, 7.05, 3.45, 4.7, 0, 0.01),
    // 열린 문짝(방 안, 경첩에서 남쪽으로) — 닫혀 있는 동안은 문 구멍 막힘(BED_SHUT)이 따로
    B('bdoorLeaf', 5.62, 5.66, 2.5, 3.33, 0, 2.09),
  ];
}
/** 안방 문이 닫혀 있는 동안 막는 상자(houseRooms 가 열면 뺌) */
export const BED_SHUT: Solid = { name: 'bedShut', x0: BDOOR.x0, x1: BDOOR.x1, z0: BDOOR.z0, z1: BDOOR.z1, y0: 0, y1: HT };
/** 현관 입구 막힘(방묘문 자리 — 예전엔 집 경계 z 2.4 가 막았음). 끝 장면이 현관으로 나갈 때 houseOutro 가 잠깐 뺌 */
export const ENTRY_SHUT: Solid = { name: 'entryShut', x0: 2.75, x1: 4.10, z0: 2.4, z1: 2.5, y0: 0, y1: HT };

/** 장치 자리(three): N 화분 계단(칸마다 화분 셋, 맨 위 → 아래) · L 화장대 앞 끝 병 줄 · O 침대 머리맡 쿠션 줄 */
export const BED_SPOTS = {
  pots: STAND.tiers.slice().reverse().map((t) => ({ x: (t.x0 + t.x1) / 2, y: t.top, z: [2.86, 3.24, 3.62] })), // [0] = 맨 위 칸
  vanity: { y: VANITY.h, z: 5.53, x: [4.8, 4.87, 4.94, 5.01, 5.08, 5.16, 5.24] },
  pillows: { x: 6.07, z: 4.95, y: BED.top },
};

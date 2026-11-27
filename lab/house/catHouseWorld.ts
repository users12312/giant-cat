// 집(32평 LDK: 거실 + 식탁 + 주방)의 '고양이가 보는 방 모양': 가구 윗면·막힘 상자 목록(HouseWorld). three 좌표(x 같음, z = -블렌더 y, 위 = y).
// 치수는 tools/blender/house_room.py(거실)·house_kitchen.py(식탁·주방)·house_more.py(바구니·로봇·캣타워·책장)와 같게 옮겨 적음(방을 고치면 여기도).
// 둥근 것(협탁·화분·기둥)은 round. 블렌더 숫자 그대로 적으려고 K(블렌더 x0,x1,y0,y1)를 씀.
import type { HouseWorld, Solid } from '../../shared/houseWorld';
import { roomSolids, ROOMS_BOUNDS } from './kidsWorld';

const B = (name: string, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, round = false): Solid => ({ name, x0, x1, z0, z1, y0, y1, round });
const R = (name: string, cx: number, cz: number, r: number, y0: number, y1: number) => B(name, cx - r, cx + r, cz - r, cz + r, y0, y1, true);
/** 블렌더 좌표 사각형(x0..x1, y0..y1) 그대로 → three 상자 */
const K = (name: string, x0: number, x1: number, by0: number, by1: number, y0: number, y1: number) => B(name, x0, x1, -by1, -by0, y0, y1);
/** 블렌더 좌표 둥근 기둥 */
const KR = (name: string, cx: number, cy: number, r: number, y0: number, y1: number) => R(name, cx, -cy, r, y0, y1);

/** 긴 벽 선반 2단(소파 뒤 벽, 깊이 0.2 m, 두께 3 cm): 아래 단은 소파 등받이에서 뛰어오르고, 위 단은 아래 단 오른쪽 끝에서·커튼에서 건너감.
 *  모델 tools/blender/house_props.py SHELVES 와 같게 */
export const SHELVES = [{ x0: -0.4, x1: 2.2, top: 1.2 }, { x0: -1.8, x1: 0.9, top: 1.55 }];
export const SHELF_Z = [2.2, 2.4];

/** 고양이 방석(잡히면 여기서 다시 시작) */
export const CAT_BED = { x: -1.9, z: 0.15, r: 0.26, h: 0.07 };
/** 방석 앞 낮은 원목 상(11-23 사장님 '바로 앞에 넘어뜨릴 걸'): 처음 시점 왼쪽 앞, 아기가 바닥에서 앞발로 닿는 높이(RULES.houseMission.topple.up).
 *  앞으로 곧장 걸으면 긴 옆면(x0)에 닿아 옆면을 따라 미끄러지므로 위 물건(머그·귤·책, catItems ITEMS)이 늘 앞발 닿는 데 있음. 모양은 catHouse.ts(만든 것) */
export const TRAY = { x0: -1.03, x1: -0.73, z0: 0.62, z1: 1.30, h: 0.16 };
export const CAT_START = { yaw: 53 }; // 스툴이 고양이 몸에 가리지 않게 살짝 오른쪽에 보이도록

/** 방 전체(three): 거실 x -2.7~2.7 + 식탁·주방 x 2.7~7.3 */
export const HOUSE_BOUNDS = { x0: -2.7, x1: 7.3, z0: -2.4, z1: 2.4, ceil: 2.35 };

/** 숨을 곳 소품(11-26 ⑤, tools/blender/house_props_hide.py — 치수 같게, 움직이지 않음, 그림은 catHide.ts).
 *  BOX = 뜯어 둔 택배 상자(거실장 오른쪽 끝과 에어컨 사이 벽 앞, 위가 열림 — 뛰어 들어감) · PERCH = 창가 벽 선반(통창 왼쪽 끝 옆 벽, 커튼·벽 타기로 오름) */
export const BOX = { x: 1.70, z: -2.19, L: 0.44, D: 0.34, H: 0.28, t: 0.008 };
export const PERCH = { x0: -2.70, x1: -2.38, z0: 2.01, z1: 2.39, y0: 1.236, top: 1.285 };

/** 숨는 곳 종류(실제 고양이가 숨는 곳 조사 docs/기록/조사-고양이-숨는곳.md): 아빠 반응이 다름(lab/house/humanHunt.ts)
 *  narrow = 좁은 틈(쭈그려 들여다보고 손을 넣어 보지만 못 꺼냄) · under = 밑(식탁 밑, 의자에 막혀 못 꺼냄) · box = 막힌 곳(어디 숨었는지 모름 — 근처 숨을 곳을 하나씩 뒤짐, 찾으면 꺼냄)
 *  behind = 커튼 뒤(들여다봄). 높은 곳은 상자가 아니라 발 높이로 가름(HOUSE_HUMAN.hunt.reach) */
export type HideKind = 'narrow' | 'under' | 'box' | 'behind';
/** 숨는 곳(three, 바닥 사각형 + 그 안에서 발 높이 상한): 집사가 못 봄 */
export const HIDES: { name: string; label: string; kind: HideKind; x0: number; x1: number; z0: number; z1: number; maxY: number }[] = [
  { name: 'underTable', label: '식탁 밑', kind: 'under', x0: 3.78, x1: 4.52, z0: -1.42, z1: -0.08, maxY: 0.05 },
  { name: 'basket', label: '빨래 바구니', kind: 'box', x0: 4.17, x1: 4.68, z0: 2.0, z1: 2.34, maxY: 0.2 },
  { name: 'fridgeGap', label: '냉장고 옆 틈', kind: 'narrow', x0: 6.45, x1: 7.3, z0: 1.48, z1: 1.6, maxY: 0.05 },
  { name: 'box', label: '택배 상자', kind: 'box', x0: BOX.x - BOX.L / 2 + BOX.t, x1: BOX.x + BOX.L / 2 - BOX.t, z0: BOX.z - BOX.D / 2 + BOX.t, z1: BOX.z + BOX.D / 2 - BOX.t, maxY: 0.05 },
  { name: 'sofaGap', label: '소파·캣타워 사이 틈', kind: 'narrow', x0: 1.55, x1: 1.71, z0: 1.5, z1: 2.4, maxY: 0.05 },
  { name: 'sofaCorner', label: '소파 끝 구석(협탁 뒤)', kind: 'narrow', x0: -1.46, x1: -0.85, z0: 2.1, z1: 2.4, maxY: 0.05 },
  { name: 'curtainA', label: '커튼 뒤', kind: 'behind', x0: -2.7, x1: -2.48, z0: -1.95, z1: -0.55, maxY: 0.05 },
  { name: 'curtainB', label: '커튼 뒤', kind: 'behind', x0: -2.7, x1: -2.48, z0: 1.2, z1: 2.0, maxY: 0.05 },
];
/** (x, z, 발 높이) 가 숨는 곳 안이면 그 곳 */
export const hideAt = (x: number, z: number, y: number) => HIDES.find((h) => x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1 && y < h.maxY) ?? null;

/** 숨을 곳 소품의 막힘 상자(고양이·집사 길 같이): 상자 바닥·벽 넷(위는 열림) · 창가 선반 판(방석 윗면까지) */
export function hideProps(): Solid[] {
  const b = BOX, x0 = b.x - b.L / 2, x1 = b.x + b.L / 2, z0 = b.z - b.D / 2, z1 = b.z + b.D / 2;
  return [
    B('boxFloor', x0, x1, z0, z1, 0, b.t),
    B('boxWall', x0, x1, z0, z0 + b.t, 0, b.H), B('boxWall', x0, x1, z1 - b.t, z1, 0, b.H),
    B('boxWall', x0, x0 + b.t, z0, z1, 0, b.H), B('boxWall', x1 - b.t, x1, z0, z1, 0, b.H),
    B('perch', PERCH.x0, PERCH.x1, PERCH.z0, PERCH.z1, PERCH.y0, PERCH.top),
  ];
}

/** 다음 단계('재택근무하는 아빠의 관심 끌기')에서 쓸 자리·물체 이름(three 좌표). 물체 이름 = house-room.glb 마디 이름 · 물리 물건 id */
export const HOUSE_SPOTS = {
  dadChair: { x: 4.88, z: -0.40, yaw: -Math.PI / 2 + 0.14, seat: 0.45 }, // 아빠 의자(식탁 동쪽, 조금 빼 둠, 서쪽 = -x 를 봄)
  laptop: { node: 'laptop', screen: 'laptop_screen', x: 4.27, y: 0.72, z: -0.40 }, // 열린 노트북(사용자 = +x 쪽)
  mouse: { node: 'mouse', x: 4.40, y: 0.72, z: -0.67 },
  dadMug: { item: 'mug3' }, pen: { item: 'pen' },
  robot: { node: 'robot', x: 5.30, z: 2.13, r: 0.175, dock: { x: 5.30, z: 2.36 } }, // 로봇청소기(지금은 가만히) · 충전대
  basket: { x: 4.425, z: 2.17, fill: 0.15 }, // 빨래 바구니(속 = 갠 빨래 윗면)
  fridgeTop: { x: 6.84, y: 1.85, z: 1.025 }, towerTop: { x: 1.92, y: 1.40, z: 1.97 }, bookcaseTop: { x: 2.5, y: 1.85, z: 2.25 },
  coffee: { x: 6.12, y: 0.90, z: -2.2 }, kettle: { x: 6.45, y: 0.90, z: -2.16 },
  // 현관(11-24, tools/blender/house_entry.py): 앞 벽(+z) x 2.75~4.10 을 터서 붙인 한 단(12 cm) 낮은 타일 현관. 들어가는 곳에 방묘문(끝 장면 전까지 막힘 — 방 경계 z 2.4).
  //  4단계 고양이 몸 앞끝이 x0~x1 · z 가까이(GR.door)에 오면 catGrow 'door' → catHouse onReachDoor → 끝 장면(houseOutro.playOutro).
  //  spot = 끝 장면이 고양이를 세우는 자리 · frame = 현관문 구멍(안쪽 면 z) · gate/node = house-room.glb 마디 이름(원점 = 경첩, rotation.y 를 + 로 돌리면 열림)
  door: { x0: 2.75, x1: 4.10, z: 2.4, spot: { x: 3.59, z: 1.75, yaw: 0 }, gate: 'pet_gate', node: 'front_door', frame: { x0: 3.12, x1: 4.06, z: 4.0 } },
} as const;

/** 식탁·주방(house_kitchen.py RUN_A·RUN_B·SINK·FRIDGE·PANTRY·TABLE·CHAIRS 등) */
export function kitchen(): Solid[] {
  const s: Solid[] = [
    // 하부장 + 상판(높이 0.90): 뒤 벽 줄 · 끝 벽 줄(싱크 볼 둘레 네 조각) · 싱크 볼 바닥(0.68)
    K('counter', 4.28, 7.3, 1.78, 2.4, 0, 0.9),
    K('counter', 6.68, 6.80, -0.57, 1.78, 0, 0.9), K('counter', 7.20, 7.3, -0.57, 1.78, 0, 0.9),
    K('counter', 6.80, 7.20, -0.57, 0.40, 0, 0.9), K('counter', 6.80, 7.20, 1.20, 1.78, 0, 0.9),
    K('sink', 6.80, 7.20, 0.40, 1.20, 0, 0.68),
    KR('faucet', 7.245, 0.80, 0.03, 0.9, 1.21),
    K('cooktop', 4.75, 5.35, 1.86, 2.36, 0.9, 0.906),
    K('coffee', 6.02, 6.22, 2.04, 2.36, 0.9, 1.23), KR('kettle', 6.45, 2.16, 0.085, 0.9, 1.11), KR('towel', 4.45, 2.2, 0.075, 0.9, 1.15),
    K('board', 5.57, 5.93, 2.33, 2.39, 0.9, 1.16),
    // 상부장(1.45 ~ 천장) + 후드(인덕션 위 1.40)
    K('upper', 4.3, 6.7, 2.05, 2.4, 1.45, 2.35), K('hood', 4.75, 5.35, 2.05, 2.4, 1.40, 1.45),
    // 냉장고(윗면 1.85, 오를 수 있음) · 키큰장(천장까지) — 사이 12 cm 틈(숨는 곳)
    K('fridge', 6.38, 7.3, -1.48, -0.57, 0, 1.85), K('pantry', 6.7, 7.3, -2.4, -1.60, 0, 2.35),
    // 식탁(윗면 0.72, 판 두께 3 cm — 밑으로 다님) + 다리 넷 · 펜던트 갓
    K('table', 3.75, 4.55, 0.05, 1.45, 0.69, 0.72),
    ...[[3.81, 0.11], [4.49, 0.11], [3.81, 1.39], [4.49, 1.39]].map(([x, y]) => K('tableLeg', x - 0.025, x + 0.025, y - 0.025, y + 0.025, 0, 0.69)),
    KR('pendant', 4.15, 0.75, 0.19, 1.55, 2.35),
    // 아빠 노트북(얇은 몸은 그냥 밟고 올라섬 · 화면은 막힘) · 마우스
    K('laptop', 4.1625, 4.3775, 0.245, 0.555, 0.72, 0.735), K('laptopLid', 4.12, 4.14, 0.245, 0.555, 0.735, 0.94), // 화면은 얇게(2 cm): 위에 서지 못하고 넘어감
    KR('mouse', 4.40, 0.67, 0.03, 0.72, 0.754),
  ];
  // 의자 넷(앉는 면 0.45, 판 밑으로 다님): 앉는 판 · 등받이(판 위) · 다리(앞 0.40 · 뒤 등받이까지)
  for (const [cx, cy, face] of [[3.57, 0.40, 1], [3.57, 1.10, 1], [4.88, 0.40, -1], [4.73, 1.10, -1]]) {
    s.push(K('chair', cx - 0.22, cx + 0.22, cy - 0.22, cy + 0.22, 0.40, 0.45));
    const bx = cx - face * 0.195;
    s.push(K('chairBack', bx - 0.02, bx + 0.02, cy - 0.21, cy + 0.21, 0.45, 0.82));
    for (const fy of [-0.19, 0.19]) for (const fx of [0.19, -0.19]) {
      const lx = cx + face * fx, ly = cy + fy;
      s.push(K('chairLeg', lx - 0.016, lx + 0.016, ly - 0.016, ly + 0.016, 0, 0.40));
    }
  }
  return s;
}

/** 빨래 바구니(속 빔: 벽 넷 + 갠 빨래 윗면) · 로봇청소기 · 충전대 · 캣타워 · 책장(house_more.py) */
export function more(): Solid[] {
  return [
    K('basketWall', 4.15, 4.70, -2.36, -2.34, 0, 0.33), K('basketWall', 4.15, 4.70, -2.00, -1.98, 0, 0.33),
    K('basketWall', 4.15, 4.17, -2.34, -2.00, 0, 0.33), K('basketWall', 4.68, 4.70, -2.34, -2.00, 0, 0.33),
    K('laundry', 4.17, 4.68, -2.34, -2.00, 0, 0.15),
    KR('robot', 5.30, -2.13, 0.175, 0, 0.095), KR('robotLidar', 5.30, -2.19, 0.042, 0.095, 0.117),
    K('dock', 5.18, 5.42, -2.40, -2.32, 0, 0.11),
    K('towerBase', 1.70, 2.30, -2.30, -1.70, 0, 0.035),
    K('towerA', 1.72, 2.12, -2.12, -1.74, 0.37, 0.40), K('towerB', 1.96, 2.32, -2.10, -1.72, 0.82, 0.85), K('towerC', 1.70, 2.14, -2.18, -1.76, 1.37, 1.40),
    KR('towerPost', 1.92, -1.95, 0.05, 0.035, 1.37), KR('towerPost', 2.15, -1.90, 0.05, 0.035, 0.82),
    K('bookcase', 2.30, 2.70, -2.40, -2.10, 0, 1.85),
  ];
}

export function houseWorld(withButler: boolean): HouseWorld {
  const solids: Solid[] = [
    B('artwall', -1.6, 2.0, -2.4, -2.375, 0, 2.35),
    // 낮은 거실장(높이 0.40) + 위의 책 더미·꽃병·사운드바(구운 것이라 움직이지 않음)
    B('stand', -0.95, 1.35, -2.385, -1.975, 0, 0.40),
    B('books', 0.86, 1.14, -2.32, -2.11, 0.40, 0.493),
    R('vase', 1.02, -2.215, 0.062, 0.493, 0.678),
    R('vase2', -0.6, -2.215, 0.07, 0.40, 0.55),
    B('soundbar', -0.25, 0.65, -2.205, -2.115, 0.40, 0.465),
    B('aircon', 2.12, 2.48, -2.35, -2.05, 0, 1.79),
    // 구석 화분(잎은 못 올라감)
    R('pot', -2.2, -2.05, 0.212, 0, 0.38),
    R('leaves', -2.2, -2.05, 0.3, 0.40, 1.4),
    // 소파(앉는 면 0.42 · 팔걸이 0.63 · 등받이 0.83) + 기대 놓인 쿠션 둘
    B('sofaArm', -0.85, -0.65, 1.43, 2.33, 0, 0.63),
    B('sofaArm', 1.35, 1.55, 1.43, 2.33, 0, 0.63),
    B('sofaSeat', -0.65, 1.35, 1.43, 2.03, 0, 0.42),
    B('sofaBack', -0.65, 1.35, 2.03, 2.33, 0, 0.83),
    B('pillow', -0.71, -0.27, 1.74, 1.88, 0.42, 0.84),
    B('pillow', 0.97, 1.35, 1.74, 1.88, 0.42, 0.84),
    // 원형 협탁(윗면 0.505)
    R('sideTop', -1.2, 1.95, 0.23, 0.48, 0.505),
    R('sidePost', -1.2, 1.95, 0.03, 0, 0.48),
    R('sideFoot', -1.2, 1.95, 0.165, 0, 0.016),
    // 러그(1.2 cm 턱) · 고양이 방석
    B('rug', -0.95, 1.45, 0.15, 1.75, 0, 0.012),
    R('catBed', CAT_BED.x, CAT_BED.z, CAT_BED.r, 0, CAT_BED.h),
    B('lowTable', TRAY.x0, TRAY.x1, TRAY.z0, TRAY.z1, 0, TRAY.h),
    ...SHELVES.map((s) => B('shelf', s.x0, s.x1, SHELF_Z[0], SHELF_Z[1], s.top - 0.03, s.top)),
    ...kitchen(), ...more(), ...hideProps(),
    ...roomSolids(), // 11-27 거실 뒤 벽(문 구멍)·복도·아이방(kidsWorld.ts) — 문은 자산을 받기 전까지 막힘(houseRooms DOOR_SHUT)
  ];
  // 견본의 앉은 집사(소파 오른쪽): 사람 몸 자리는 못 올라감. 집사 담당이 움직이는 집사로 바꾸면 이 줄은 뺀다
  if (withButler) solids.push(B('butler', 0.52, 1.04, 1.45, 2.1, 0.42, 1.35));
  // 커튼 두 폭(창가, 걷힌 가운데 칸 빼고): 발톱으로 오름. house_room.py curtains 와 같은 자리(주름 앞면)
  const climbs = [{ x: -2.56, z0: -1.93, z1: -0.55, top: 2.3 }, { x: -2.56, z0: 1.2, z1: 1.98, top: 2.3 }];
  const b = ROOMS_BOUNDS; // 거실 + 복도 + 아이방(안 지은 곳은 벽 상자로 채움)
  return { solids, x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, ceil: b.ceil, climbs };
}

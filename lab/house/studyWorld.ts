// 서재(11-28)의 '고양이가 보는 방 모양'·문·장치 자리. three 좌표(x 같음, z = -블렌더 y, 위 = y).
// 치수는 tools/blender/house_study.py 와 같게 옮겨 적음(방을 고치면 여기도). 복도 북쪽 벽(z -3.64~-3.52) 너머: 서재 x 0~3.0, z -6.2~-3.64.
// 쓰는 곳: kidsWorld.roomSolids(벽·가구를 같이 돌려줌) · houseRooms(문·그리기) · catChainStudy(장치 자리) · catHouse(책장 앞 막힘은 물리 뒤에).
import type { Solid } from '../../shared/houseWorld';

const B = (name: string, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, round = false): Solid => ({ name, x0, x1, z0, z1, y0, y1, round });
const R = (name: string, cx: number, cz: number, r: number, y0: number, y1: number) => B(name, cx - r, cx + r, cz - r, cz + r, y0, y1, true);
const HT = 2.35;

/** 서재 바닥(three) · 문 구멍(복도 북쪽 벽) · 문짝 경첩(서재 쪽 면) */
export const STUDY = { x0: 0.0, x1: 3.0, z0: -6.2, z1: -3.64 };
export const SDOOR = { x0: 1.3, x1: 2.15, z0: -3.64, z1: -3.52, h: 2.1, hinge: [2.15, -3.62] as [number, number] };
/** 책장(남쪽 벽, 앞 = -z): 바닥 사각형 · 높이 · 옆판 · 뒤판 · 칸 바닥 높이(아래 → 위) · 칸 안 높이 */
export const CASE = { x0: 0.06, x1: 1.22, z0: -3.985, z1: -3.645, h: 2.02, side: 0.026, back: 0.012, rows: [0.095, 0.475, 0.855, 1.235, 1.615], rowH: 0.355 };
export const DESK = { x0: 0.92, x1: 2.38, z0: -6.18, z1: -5.56, h: 0.74 };

/** 벽(문 구멍 빼고) · 안 지은 곳 채움(아이방 북쪽 뒤 · 서재 동쪽 너머) */
export function studyWalls(): Solid[] {
  const D = SDOOR;
  return [
    B('wall', -2.7, -0.12, -6.2, -5.6, 0, HT), // 아이방 북쪽 벽 뒤(안 지은 곳)
    B('wall', -0.12, 0, -6.2, -3.52, 0, HT), // 아이방 동쪽 벽 = 서재 서쪽 벽
    B('wall', 0, D.x0, D.z0, D.z1, 0, HT), B('wall', D.x1, 4.9, D.z0, D.z1, 0, HT), B('wallTop', D.x0, D.x1, D.z0, D.z1, D.h, HT), // 복도 북쪽 벽(서재 문 구멍)
    B('wall', 3.0, 7.3, -6.2, D.z0, 0, HT), // 서재 동쪽 너머
  ];
}

/** 서재 가구(물리·아빠 길·카메라가 같이 봄). 책장은 얇은 판으로(책이 칸 안에 들어감) — 고양이에게는 따로 앞을 막는 상자 CASE_FRONT */
export function studyFurniture(): Solid[] {
  const c = CASE, t = c.side, x0 = c.x0 + t, x1 = c.x1 - t, zb = c.z1 - c.back;
  return [
    B('caseSide', c.x0, x0, c.z0, c.z1, 0, c.h - 0.02), B('caseSide', x1, c.x1, c.z0, c.z1, 0, c.h - 0.02),
    B('caseBack', x0, x1, zb, c.z1, 0, c.h - 0.02),
    B('caseShelf', x0, x1, c.z0, zb, 0, c.rows[0]),
    ...c.rows.slice(1).map((y) => B('caseShelf', x0, x1, c.z0, zb, y - 0.025, y)),
    B('caseShelf', x0, x1, c.z0, zb, c.rows[4] + c.rowH, c.rows[4] + c.rowH + 0.025),
    B('caseTop', c.x0 - 0.01, c.x1 + 0.01, c.z0 - 0.012, c.z1, c.h - 0.03, c.h),
    // 책상: 상판(밑으로 다님) · 다리 넷 · 오른쪽 서랍 · 모니터 · 스탠드 · 서류 받침
    B('desk', DESK.x0, DESK.x1, DESK.z0, DESK.z1, DESK.h - 0.03, DESK.h),
    ...[[0.98, -5.61], [2.32, -5.61], [0.98, -6.13], [2.32, -6.13]].map(([x, z]) => B('deskLeg', x - 0.02, x + 0.02, z - 0.02, z + 0.02, 0, DESK.h - 0.03)),
    B('deskDrawer', 1.88, 2.28, -6.13, -5.61, 0.57, DESK.h - 0.03),
    B('monitor', 1.22, 1.84, -6.06, -5.99, DESK.h, 1.27), B('monitorFoot', 1.42, 1.64, -6.125, -5.955, DESK.h, DESK.h + 0.012),
    R('lampBase', 2.18, -6.02, 0.07, DESK.h, DESK.h + 0.024), B('lampPost', 2.172, 2.188, -6.028, -6.012, DESK.h, 1.1), R('lampShade', 1.94, -5.94, 0.085, 1.02, 1.13),
    B('tray', 0.99, 1.25, -6.125, -5.795, DESK.h, DESK.h + 0.026),
    // 바퀴 의자(구움): 별 다리 · 기둥 · 방석(0.47) · 등받이(남쪽)
    R('chairBase', 1.62, -5.02, 0.29, 0, 0.09), R('chairPost', 1.62, -5.02, 0.03, 0.09, 0.4),
    B('chairSeat', 1.38, 1.86, -5.25, -4.79, 0.4, 0.47), B('chairBack', 1.40, 1.84, -4.80, -4.70, 0.6, 1.06),
    B('studyRug', 0.55, 2.65, -5.95, -4.35, 0, 0.01),
    // 열린 문짝(서재 안, 경첩에서 북쪽으로) — 닫혀 있는 동안은 문 구멍 막힘(houseRooms STUDY_SHUT)이 따로
    B('sdoorLeaf', 2.11, 2.15, -4.47, -3.62, 0, 2.09),
  ];
}
/** 책장 앞을 고양이에게만 막는 상자(물리 몸은 없음 — 책이 칸 안에 있음): 물리를 만든 뒤 세상 상자표에 넣음(catHouse) */
export const CASE_FRONT: Solid = { name: 'bookcase', x0: CASE.x0, x1: CASE.x1, z0: CASE.z0, z1: CASE.z1 - CASE.back, y0: 0, y1: CASE.h };
/** 서재 문이 닫혀 있는 동안 막는 상자(houseRooms 가 열면 뺌) */
export const STUDY_SHUT: Solid = { name: 'studyShut', x0: SDOOR.x0, x1: SDOOR.x1, z0: SDOOR.z0, z1: SDOOR.z1, y0: 0, y1: HT };

/** 장치 자리(three): I 책장 칸마다 책 줄(칸 · 줄 x 범위 · 시작 끝 방향 +1/-1) · J 책상 앞 끝 줄 · K 서류 상자 탑(책상 동쪽 끝 옆 바닥) */
export const STUDY_SPOTS = {
  // 계단처럼 이어짐: 맨 위 줄 끝(x 0.6) 아래에서 다음 줄이 시작 → … → 맨 아래 줄
  rows: [
    { row: 4, x0: 0.10, x1: 0.60, dir: 1 },
    { row: 3, x0: 0.66, x1: 1.18, dir: 1 },
    { row: 2, x0: 0.66, x1: 1.18, dir: -1 },
    { row: 1, x0: 0.10, x1: 0.64, dir: -1 },
    { row: 0, x0: 0.10, x1: 0.64, dir: 1 },
  ],
  front: CASE.z0 + 0.008, // 책 앞 끝(z)
  desk: { y: DESK.h, z: -5.625, x: [1.0, 1.13, 1.235, 1.29, 1.46, 1.63, 1.69, 1.84] },
  files: { x: 2.7, z: -5.7 },
};

// 광장 배치(화면 자리, 세상 m, 북 = -z). 둥근 돌 광장 가운데에 전국 고양이, 북 놀이 문(1층 열림 + 2~5층 잠김), 남 호수·나루 둘, 동 옷장 가게, 서 기록판.
// 걷기 막기(둥근 땅·호수·막힘 원)도 여기 한 곳. 게임 숫자(걷는 반지름·속도·층 문턱)는 shared/rules.ts hub.
import { RULES } from '../../shared/rules';
import { catBodyRadius } from '../../shared/rules';
import { faceGap } from '../../shared/mapPoints';
import { nationView } from './hubNation';

const H = RULES.hub;
export interface XZ { x: number; z: number }
export interface Circle { x: number; z: number; r: number }

/** 돌 광장(길 셰이더 원판) */
export const PLAZA = { x: 0, z: 0, r: 15.5 };
/** 고양이 몸 가운데(남쪽을 봄). 크기가 바뀌어도 몸 가운데 고정(광장 한가운데), 얼굴 앞은 크기 따라 */
export const CAT_C = { x: 0, z: -2 };
export const CAT_DIR = { x: 0, z: 1 };
/** 단 반지름: 지금 크기(+ 한 판 자람 여유)의 몸 막힘 원 + 여유. 시즌 동안 고양이가 커지면 다음에 들어올 때 단도 커진다 */
export const DAIS_R = catBodyRadius(Math.min(H.catSize[1], nationView().size + 0.3)) + 0.7;
export const DAIS_H = 0.62; // 단 두 칸 높이 합(방석 아래)
/** 크기 s 일 때 고양이 얼굴 앞(mapCats 고정 자리 face): 몸 가운데 + 앞으로 faceGap */
export const catFace = (s: number): XZ => ({ x: CAT_C.x + CAT_DIR.x * faceGap(s), z: CAT_C.z + CAT_DIR.z * faceGap(s) });

/** 놀이 문: 1층(열림)은 북쪽 한가운데, 2~5층(잠김)은 북쪽 호를 따라 좌우로(위 층일수록 받침이 높음) */
export interface GateSpot { layer: number; x: number; z: number; yaw: number; lift: number; s: number }
export const GATES: GateSpot[] = (() => {
  const out: GateSpot[] = [{ layer: 1, x: 0, z: -21.5, yaw: 0, lift: 0, s: 1 }];
  const R = 20.5, o = { x: 0, z: -1 };
  [[2, -34], [3, 34], [4, -62], [5, 62]].forEach(([layer, deg]) => {
    const a = (deg * Math.PI) / 180, x = o.x + Math.sin(a) * R, z = o.z - Math.cos(a) * R;
    out.push({ layer, x, z, yaw: Math.atan2(o.x - x, o.z - z), lift: 0.35 + (layer - 2) * 0.32, s: 0.78 });
  });
  return out;
})();

/** 오르기 문(고양이 앞발 왼쪽 앞, 남쪽을 봄) → game.html?game=climb. 작은 분홍 아치 */
export const CLIMB_DOOR = { x: -6.2, z: 7.4, yaw: 0.35, s: 0.6 };

/** 호수(남쪽) + 나루 둘: 뭍 쪽 끝 (x, z) 에서 남쪽으로 pierLen */
export const POND = { x: 0, z: 30.5, rx: 16, rz: 9.5, piers: [[-5, 20.4], [5, 20.4]] as [number, number][], pierLen: 6.2 };
/** 낚시 자리(나루 끝, 반지름 rules.fish.spotR) */
export const FISH_AT: XZ[] = POND.piers.map(([x, z]) => ({ x, z: z + POND.pierLen - 1.3 }));

/** 옷장 가게(동, 서쪽을 봄) · 기록판(서, 동쪽을 봄). at = 건물 가운데, front = 손님이 서는 곳 */
export const CLOSET = { at: { x: 22, z: 3 }, yaw: -Math.PI / 2, front: { x: 17.6, z: 3 } };
export const BOARD = { at: { x: -21.5, z: 3 }, yaw: Math.PI / 2, front: { x: -17.8, z: 3 } };
/** 처음 서는 곳(고양이 정면 남쪽, 북쪽을 봄) */
export const SPAWN = { x: 0, z: 15.5 };

/** 걷는 땅: 둥근 땅 안 · 호수 물 밖(나루 위는 됨) */
export function inWater(x: number, z: number, k = 1) {
  return ((x - POND.x) / (POND.rx * k)) ** 2 + ((z - POND.z) / (POND.rz * k)) ** 2 < 1;
}
function onPier(x: number, z: number) {
  return POND.piers.some(([px, pz]) => Math.abs(x - px) < 1.0 && z > pz - 0.5 && z < pz + POND.pierLen - 0.25);
}
/** 나루 위인가(발 높이) */
export const pierAt = onPier;

/** 막힘 원(건물·문 기둥·소품). hubWorld 가 채움 */
export const BLOCKERS: Circle[] = [];

/** 자리 p 를 걷는 땅 안으로(반지름 r 몸) */
export function constrain(p: { x: number; z: number }, r: number, catR: number) {
  let pier = false;
  for (const [px, pz] of POND.piers) { // 나루 위: 옆으로 안 떨어지게 판자 폭 안으로, 끝 말뚝 앞까지
    if (p.z > pz + 0.4 && Math.abs(p.x - px) < 1.7 && p.z < pz + POND.pierLen + 1) {
      p.x = Math.min(px + 0.9, Math.max(px - 0.9, p.x)); p.z = Math.min(p.z, pz + POND.pierLen - 0.35); pier = true;
    }
  }
  const L = Math.hypot(p.x, p.z), R = H.walkR - r;
  if (!pier && L > R) { p.x *= R / L; p.z *= R / L; }
  if (!pier && inWater(p.x, p.z, 1.0)) { // 물가로 밀어냄(타원 위 가장 가까운 점 어림: 가운데에서 바깥으로)
    const dx = (p.x - POND.x) / POND.rx, dz = (p.z - POND.z) / POND.rz, d = Math.hypot(dx, dz) || 1;
    p.x = POND.x + (dx / d) * POND.rx * 1.001; p.z = POND.z + (dz / d) * POND.rz * 1.001;
  }
  const push = (c: Circle) => {
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
    if (d < m) { const k = d > 1e-4 ? m / d : 0; p.x = c.x + (d > 1e-4 ? dx * k : m); p.z = c.z + dz * k; }
  };
  push({ x: CAT_C.x, z: CAT_C.z, r: catR });
  for (const c of BLOCKERS) push(c);
}

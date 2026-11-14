// 반짝 광맥 계산(순수 함수). 서버(server/src/roomVein.ts·roomActs·roomBots)와 혼자 모드(lab/mapVein.ts)가 같이 쓴다.
// 시간표는 판 시작 시각만으로 정해지고(메시지 없이 셈), 어느 광석인지만 서버가 골라 시작 때 한 번 알린다. 숫자는 shared/rules.ts vein.
import { RULES } from './rules';
import { MAP_POINTS, type OreType } from './mapPoints';

const V = RULES.vein;
const TYPES: OreType[] = ['stone', 'copper', 'gold', 'diamond'];

/** start(판 시작 ms) 기준 지금 몇 번째 광맥 칸인지와 그 칸의 시작·끝(ms). 첫 광맥 전이면 null. scale = 시험용 시간 배율(서버 ROUND_SCALE) */
export function veinSlot(start: number, now: number, scale = 1): { k: number; from: number; end: number } | null {
  const t = (now - start) / 1000 / scale - V.firstSec;
  if (t < 0) return null;
  const k = Math.floor(t / V.everySec);
  const from = start + (V.firstSec + k * V.everySec) * 1000 * scale;
  return { k, from, end: from + V.lastSec * 1000 * scale };
}

/** k 번째 다음 광맥이 시작하는 시각(k = -1 이면 첫 광맥) */
export function veinNextAt(start: number, k: number, scale = 1): number {
  return start + (V.firstSec + (k + 1) * V.everySec) * 1000 * scale;
}

/** 다음 광맥 광석: 종류(돌·구리·금·다이아)를 먼저 고르게 뽑고 그 안에서 하나. 직전(prev)과는 다른 것. rnd = 0~1 난수 */
export function pickVeinOre(prev: number, rnd: () => number): number {
  for (let k = 0; k < 8; k++) {
    const t = TYPES[Math.min(TYPES.length - 1, Math.floor(rnd() * TYPES.length))];
    const list: number[] = [];
    MAP_POINTS.ores.forEach((o, i) => { if (o === t && i !== prev) list.push(i); });
    if (list.length) return list[Math.min(list.length - 1, Math.floor(rnd() * list.length))];
  }
  return (prev + 1) % MAP_POINTS.ores.length;
}

/** 광석 하나 깨서 받는 값 = (반짝 광맥이면 vein.value, 아니면 원래 값) × 곡괭이 힘 × (신바람 fever.valueMul) × mul(연속·대박, shared/oreClaim.ts). 정수로 */
export function oreGain(type: OreType, power: number, vein: boolean, fever: boolean, mul = 1): number {
  return Math.round((vein ? V.value[type] : RULES.town.ore.value[type]) * power * (fever ? RULES.fever.valueMul : 1) * mul);
}

/** 깨진 뒤 다시 생기는 시간(초) */
export const oreRespawnSec = (vein: boolean): number => (vein ? V.respawnSec : RULES.town.ore.respawnSec);

/** AI 무리 안 번호(0부터)로 정해 둔 '광맥으로 달려가는 사람'인가(약 1/botEvery) */
export const veinChaser = (slot: number): boolean => slot % V.botEvery === 0;

/** i 번 광석이 반짝 광맥일 때 값이 평소의 몇 배인가(광석 머리 위 고리 표시용) */
export const veinMulOf = (i: number): number => V.value[MAP_POINTS.ores[i]] / RULES.town.ore.value[MAP_POINTS.ores[i]];

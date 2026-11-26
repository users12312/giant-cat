// 고양이 걸음 박자(순수 계산, 11-26 걸음·뛰기 구분): 속도 → 걸음 종류 비율(걷기·트롯·갤럽) · 한 바퀴 거리 · 다리마다 디딤 위상 · 디딘 몫.
// 숫자와 근거는 RULES.houseSize.stride(shared/rules/catStride.ts). 크기가 달라도 같은 모양(프루드): 어른 빠르기 v̂ = v/√배율.
// 다리 순서는 늘 HL HR FL FR(왼뒤·오른뒤·왼앞·오른앞). 위상 0 = 왼뒷발 디딤(걷기·뛰기 동작도 같음).
import { RULES } from './rules';
import { HR, catScale } from './houseScale';

const S = RULES.houseSize.stride;
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
export const LEGS = ['HL', 'HR', 'FL', 'FR'] as const;
export type LegKey = typeof LEGS[number];
export interface GaitMix { walk: number; trot: number; gallop: number }

/** 속도 v(m/s) → 걸음 종류 비율(합 1). 지금 크기 단계의 걷기·뛰기 최고 속도 사이에서 정함 */
export function gaitMix(v: number, out: GaitMix = { walk: 1, trot: 0, gallop: 0 }): GaitMix {
  const lo = HR.move.walk * 1.05, hi = HR.move.run;
  const g = hi > lo ? (v - lo) / (hi - lo) : 0;
  const gal = smooth((g - S.gallop[0]) / (S.gallop[1] - S.gallop[0]));
  const tro = smooth(g / S.trot) * (1 - gal);
  out.walk = 1 - tro - gal; out.trot = tro; out.gallop = gal;
  return out;
}
/** 한 바퀴 거리(m): 어른 표를 v̂ 로 읽고 × 배율 */
export function strideLen(v: number) {
  const k = catScale(), vh = Math.max(0, v) / Math.sqrt(k), t = S.len;
  if (vh >= t[t.length - 1][0]) return t[t.length - 1][1] * k;
  let i = 0; while (i < t.length - 2 && vh > t[i + 1][0]) i++;
  const [a, la] = t[i], [b, lb] = t[i + 1];
  return (la + (lb - la) * (vh - a) / (b - a)) * k;
}
/** 다리 한 바퀴 빠르기(1초에 몇 바퀴) = 속도 / 한 바퀴 거리 */
export const strideHz = (v: number) => Math.max(0, v) / strideLen(v);
/** 디딘 몫 */
export const dutyOf = (m: GaitMix) => S.duty.walk * m.walk + S.duty.trot * m.trot + S.duty.gallop * m.gallop;
/** 다리마다 디딤 위상(0~1, 순서 LEGS) */
export function legPhases(m: GaitMix, out: number[] = [0, 0, 0, 0]) {
  const P = S.phase;
  for (let i = 0; i < 4; i++) { const x = P.walk[i] * m.walk + P.trot[i] * m.trot + P.gallop[i] * m.gallop; out[i] = x - Math.floor(x); }
  return out;
}
/** 발 드는 높이(m): 앞·뒤 */
export function liftOf(m: GaitMix, front: boolean) {
  const j = front ? 0 : 1, L = S.lift;
  return (L.walk[j] * m.walk + L.trot[j] * m.trot + L.gallop[j] * m.gallop) * catScale();
}
/** 다리 위상 u(0 = 디딤)와 디딘 몫 beta → 동작(walk·run) 시간 몫(0~1): 그 동작의 같은 다리가 같은 순간에 있는 자리 */
export function clipPhase(clip: 'walk' | 'run', leg: number, u: number, beta: number) {
  const c = S.clip[clip], uc = u < beta ? u / beta * c.duty : c.duty + (u - beta) / (1 - beta) * (1 - c.duty);
  const x = c.phase[leg] + uc;
  return x - Math.floor(x);
}

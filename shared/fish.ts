// 낚시 계산 한 곳: 물고기 종류 뽑기 · 무는 시각 · 당기기 판정 · 값. 서버(server/src/roomFish.ts)·AI(roomBots.ts)·혼자 모드(lab/mapFish.ts)·가상 시합이 같이 쓴다.
// 숫자는 shared/rules.ts fish. 값은 곡괭이·신바람·광맥·연속·대박 배수 없이 그대로 지갑의 광석으로 들어간다.
import { RULES } from './rules';

const F = RULES.fish;
/** 물고기 종류 번호(= rules.fish.kinds 순서): 0 작은 · 1 큰 · 2 황금 */
export type FishKind = 0 | 1 | 2;
export const FISH_KINDS = F.kinds;
/** 당기기 결과: 'ok' 낚음 · 'early' 너무 일찍(물기 전) · 'late' 늦음 */
export type ReelResult = 'ok' | 'early' | 'late';

/** 던질 때 서버(혼자 모드는 화면)가 뽑는 것: 물고기 종류와 던진 뒤 무는 때(ms) */
export function rollFish(rnd: () => number): { k: FishKind; waitMs: number } {
  let x = rnd(), k = 0;
  for (; k < F.kinds.length - 1; k++) { x -= F.kinds[k].p; if (x < 0) break; }
  const [a, b] = F.waitSec;
  return { k: k as FishKind, waitMs: Math.round((a + rnd() * (b - a)) * 1000) };
}

/** 물고기 값(광석) */
export const fishValue = (k: FishKind): number => F.kinds[k]?.value ?? 0;

/** 당기기 판정: at = 당긴 시각, bite = 무는 시각(같은 시계, ms). slack = 통신 여유를 더하나(서버 true, 혼자 모드 false) */
export function reelJudge(at: number, bite: number, slack: boolean): ReelResult {
  if (at < bite - F.earlySec * 1000) return 'early';
  if (at > bite + (F.windowSec + (slack ? F.slackSec : 0)) * 1000) return 'late';
  return 'ok';
}

/** 무는 시각에서 이만큼(ms) 지나도 안 당기면 놓친 것으로 끝낸다 */
export const lateAfterMs = (slack: boolean) => (F.windowSec + (slack ? F.slackSec : 0)) * 1000;

/** 던진 자리에서 너무 멀리 움직였나(낚시 그만) */
export const fishMovedAway = (x0: number, z0: number, x: number, z: number) => Math.hypot(x - x0, z - z0) > F.cancelM;

/** AI 가 당길 시각(ms): 보통은 무는 시각 + 반응 시간, 솜씨가 낮으면 가끔 너무 일찍·늦게 */
export function aiReelAt(bite: number, skill: number, rnd: () => number): number {
  const miss = rnd() < (1 - skill) * F.aiMiss;
  if (miss) return rnd() < 0.5 ? bite - (0.4 + rnd()) * 1000 : bite + (F.windowSec + 0.3 + rnd()) * 1000;
  const [a, b] = F.aiReact;
  return bite + (a + rnd() * (b - a)) * 1000;
}

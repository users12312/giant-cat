// 간식 배달 계산(순수, THREE 없음 — 화면 lab/climb/climbSnack.ts 와 가상 시험 tools/climb-sim.ts 가 같이 씀). 설계 docs/배달-설계.md 1·3장. 숫자 RULES.climb.snack.
// 등에 진 간식(위가 마지막) · 발판 위 간식(판마다 같은 자리 + 떨어뜨린 것) · 무게 → 점프 · 떨어지면 맨 위 하나가 굴러갈 발판 · 통통함.
import { RULES } from './rules';
import { ALL, fromOf, MOUTH_PATH } from './climbCourse';

const S = RULES.climb.snack;
export type SnackKind = keyof typeof S.kinds;

/** 발판 위 간식 자리(발판 번호, 판마다 같음). 본길은 길 위 발판에만 몇 개, 꼬리 옆길에는 더 촘촘히(무거워짐·잃을 위험 vs 더 큰 배달). 숨·그네 발판은 피함 */
const id = (s: string) => ALL.findIndex((h) => h.id === s);
export const SNACK_SPOTS: readonly number[] = [
  5, 18, 24, 33, // 본길: 1층 털실 공 · 2층 숨 발판 뒤 리본 · 3층 엉덩이 리본 · 3층 등 구름
  id('s2'), id('s4'), id('gift'), // 꼬리 옆길: 셋
];

/** 짐 무게(0~maxLoad): 종류마다 weight 를 더함 → climbMove 의 Mover.load */
export function loadOf(stack: readonly SnackKind[]): number {
  let w = 0;
  for (const k of stack) w += S.kinds[k].weight;
  return Math.min(S.maxLoad, w);
}

/** 먹였을 때 자람 합(+N) */
export const growOf = (stack: readonly SnackKind[]) => stack.reduce((a, k) => a + S.kinds[k].grow, 0);

/** 떨어졌을 때(깃발 rest 로 돌아감) 맨 위 간식이 굴러가 놓일 발판: 깃발에서 길을 두 칸 거슬러 간 발판(본길은 아래, 다시 주우러 잠깐 내려감).
 * 배달 길 깃발은 목줄 쪽으로. 거슬러 갈 곳이 없으면 깃발 자신 */
export function dropHold(rest: number): number {
  if (rest < 0) return -1;
  let i = rest;
  for (let k = 0; k < 2; k++) { const f = fromOf(i); if (f < 0) break; i = f; }
  if (ALL[i]?.swing) i = fromOf(i) >= 0 ? fromOf(i) : rest; // 숨·그네 발판은 피함
  return i;
}

/** 배달 길 위인가(목줄 끝 다음 ~ 입 앞) */
export const onMouthPath = (hold: number) => MOUTH_PATH.includes(hold);

/** 거대 고양이 통통함(0~1, 모양 키 chubby·fluffy 에 같은 값): 시작 값(전국 고양이 층 안 진행도) + 이번 접속에서 먹인 자람.
 * TODO(D 단계): 진짜 값은 서버가 정함 — 이 함수 하나만 바꾸면 된다 */
export function fatOf(layerFrac: number, fedGrow: number): number {
  const f0 = Number.isFinite(layerFrac) ? Math.max(0, Math.min(1, layerFrac)) : 0;
  return Math.min(1, f0 + Math.max(0, fedGrow) * S.fatStep);
}

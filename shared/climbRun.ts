// 오르기 한 판 규칙(순수 계산, THREE 없음): 어디까지 왔나(밟은 발판 중 가장 앞 번호) · 깃발(쉬는 발판) · 떨어지면 깃발로 · 층 처음 도착 · 귀끝 ·
// 몸 털기 시간표(구역 안에 있는 동안만: 예고 warn 초 → 털기 len 초 → 다음까지 every 초). 숫자는 RULES.climb.course·shake. 화면은 lab/climb/climbMain.ts.
import { RULES } from './rules';
import { ALL, GOAL, SHAKE_ZONES, isSide } from './climbCourse';

const K = RULES.climb.course, S = RULES.climb.shake;

export type ShakePhase = 'off' | 'warn' | 'shake';
export interface RunEvents {
  /** 처음 밟은 발판(앞으로 나아감): 몇 번째 새 발판인지(음 높이용) */
  step?: number;
  rest?: number; layer?: number; top?: boolean;
  /** 옆길 끝 선물 털실을 이번 판 처음 밟음(그 발판 번호) */
  gift?: number;
  /** 깃발로 돌려보냄(그 깃발 번호, -1 = 시작 풀밭) */
  rescue?: number;
  warn?: boolean; shake?: boolean; shakeEnd?: boolean;
}

export interface Run {
  progress: number; // 밟은 발판 중 가장 앞 번호(-1 = 아직 없음)
  rest: number; // 마지막 깃발(-1 = 시작 풀밭)
  reached: Set<number>; // 닿은 깃발
  gifts: Set<number>; // 이번 판에 밟은 선물
  layer: number; // 닿은 가장 높은 층
  steps: number; // 새로 밟은 발판 수
  falls: number;
  time: number; done: boolean;
  stood: number; // 마지막으로 서 있던 발 높이(배달 길처럼 깃발보다 아래로 내려가는 길에서 떨어짐 판정 기준)
  phase: ShakePhase; phaseT: number; zone: number; nextShake: number;
}

export function newRun(): Run {
  return { progress: -1, rest: -1, reached: new Set(), gifts: new Set(), layer: 1, steps: 0, falls: 0, time: 0, done: false, stood: 0, phase: 'off', phaseT: 0, zone: -1, nextShake: 0 };
}

/** 지금 깃발(돌아갈 곳)의 발 높이 */
export const restY = (r: Run, holdY: (i: number) => number) => (r.rest >= 0 ? holdY(r.rest) : 0);

/** 발판 i 에 내려앉음 */
export function onLand(r: Run, i: number): RunEvents {
  const ev: RunEvents = {};
  if (i < 0 || i >= ALL.length) return ev;
  const d = ALL[i];
  if (isSide(i)) { // 옆길: 어디까지 왔나에는 안 셈. 끝의 선물 · 배달 길의 깃발만
    if (d.kind === 'gift' && !r.gifts.has(i)) { r.gifts.add(i); ev.gift = i; }
    if (d.kind === 'rest') { if (!r.reached.has(i)) { r.reached.add(i); ev.rest = i; } r.rest = i; }
    return ev;
  }
  if (i > r.progress) { r.progress = i; r.steps++; ev.step = r.steps; }
  if (d.kind === 'rest' && !r.reached.has(i)) { r.reached.add(i); ev.rest = i; }
  if (d.kind === 'rest' && i > r.rest) r.rest = i;
  if (d.layer > r.layer) { r.layer = d.layer; ev.layer = d.layer; }
  if (i === GOAL && !r.done) { r.done = true; ev.top = true; }
  return ev;
}

/** 매 프레임: 시간·몸 털기 시간표·떨어짐. y = 내 발 높이, air = 공중에 있나, rnd = 0~1 난수 */
export function tick(r: Run, dt: number, y: number, air: boolean, holdY: (i: number) => number, rnd: () => number): RunEvents {
  const ev: RunEvents = {};
  if (!r.done) r.time += dt;
  // 떨어짐: 마지막 깃발과 마지막으로 선 곳 둘 다보다 fallBelow 넘게 아래(공중에서) → 그 깃발로.
  // (오르는 길에선 선 곳이 깃발보다 높아 예전과 같음. 배달 길처럼 깃발 아래로 내려가는 길에서만 선 곳이 기준)
  if (!air) r.stood = y;
  if (air && y < Math.min(restY(r, holdY), r.stood) - K.fallBelow && r.rest >= 0) { r.falls++; ev.rescue = r.rest; r.stood = holdY(r.rest); }
  // 몸 털기: 지금 어느 구역인가
  const z = SHAKE_ZONES.findIndex((s) => r.progress >= s.from && r.progress <= s.to);
  if (z !== r.zone) {
    r.zone = z;
    if (z >= 0 && r.phase === 'off') r.nextShake = S.firstDelay;
  }
  if (r.phase === 'off') {
    if (r.zone >= 0 && !r.done) { r.nextShake -= dt; if (r.nextShake <= 0) { r.phase = 'warn'; r.phaseT = S.warn; ev.warn = true; } }
  } else {
    r.phaseT -= dt;
    if (r.phaseT <= 0) {
      if (r.phase === 'warn') { r.phase = 'shake'; r.phaseT = S.len; ev.shake = true; }
      else { r.phase = 'off'; r.nextShake = S.every[0] + rnd() * (S.every[1] - S.every[0]); ev.shakeEnd = true; }
    }
  }
  return ev;
}

/** 털기 중 이 발판 위에 있으면 튕겨 나가나(쉬는 발판은 안전) */
export const knockable = (hold: number) => hold < 0 || ALL[hold]?.kind !== 'rest';

// 광석 다툼·연속 채굴·대박 계산(순수 함수). 서버(server/src/roomClaim.ts → roomActs·roomBots)·혼자 모드(lab/mapLab.ts)·가상 시합(tools/*-sim.ts)이 같이 쓴다.
// 광석마다 누가(팀·사람) 얼마나 깎았는지 세고, 깨지는 순간 더 많이 깎은 팀(같으면 마지막에 친 팀)에서
// 가장 많이 깎은 사람(같으면 마지막에 친 사람, 그다음 먼저 친 사람)이 가져간다. 숫자는 shared/rules.ts oreClaim.
import { RULES } from './rules';
import type { TeamId } from './round';

const C = RULES.oreClaim;

/** 한 사람이 이 광석을 깎은 양 */
export interface OreCut { n: number; team: TeamId; cut: number }
/** 광석 하나의 깎인 기록(다시 생기면 비움). cuts = 처음 친 순서 · team = 팀별 합(팀 번호 순) · last = 마지막에 친 사람 번호(-1 = 없음) */
export interface OreTally { cuts: OreCut[]; team: [number, number]; last: number }

export const newTally = (): OreTally => ({ cuts: [], team: [0, 0], last: -1 });

export function clearTally(t: OreTally): void { t.cuts.length = 0; t.team[0] = 0; t.team[1] = 0; t.last = -1; }

/** n 번(팀 team)이 cut 만큼 깎음. cut 은 남은 체력을 넘지 않게(부르는 쪽이 자름) */
export function tallyHit(t: OreTally, n: number, team: TeamId, cut: number): void {
  let c = t.cuts.find((x) => x.n === n);
  if (!c) { c = { n, team, cut: 0 }; t.cuts.push(c); }
  c.cut += cut; t.team[c.team] += cut; t.last = n;
}

/** 깨지는 순간 가져갈 팀·사람. here(n) = 아직 방에 있나(나간 사람 몫은 빼고 셈). 아무도 없으면 null */
export function claimPick(t: OreTally, here: (n: number) => boolean = () => true): { team: TeamId; n: number } | null {
  const cuts = t.cuts.filter((c) => c.cut > 0 && here(c.n));
  if (!cuts.length) return null;
  const sum = [0, 0];
  for (const c of cuts) sum[c.team] += c.cut;
  const lastTeam = cuts.find((c) => c.n === t.last)?.team ?? cuts[cuts.length - 1].team;
  const team: TeamId = sum[0] === sum[1] ? lastTeam : sum[0] > sum[1] ? 0 : 1;
  let best: OreCut | null = null; // 먼저 친 순서로 보며, 더 많이 깎았거나 같은데 마지막에 친 사람이면 바꿈
  for (const c of cuts) if (c.team === team && (!best || c.cut > best.cut || (c.cut === best.cut && c.n === t.last))) best = c;
  return best ? { team, n: best.n } : null;
}

/** 연속 채굴: k = 지금 연속 수 · at = 마지막으로 가져간 시각(ms) */
export interface Streak { k: number; at: number }
export const newStreak = (): Streak => ({ k: 0, at: 0 });

/** 광석을 가져감: 연속 수를 올려 돌려준다(마지막으로 가져간 뒤 streakSec 넘게 지났으면 1부터) */
export function streakClaim(s: Streak, now: number): number {
  s.k = s.k > 0 && now - s.at <= C.streakSec * 1000 ? s.k + 1 : 1;
  s.at = now;
  return s.k;
}

/** 연속 k 번째에 곱하는 값(표의 가장 높은 닿은 칸) */
export function streakMul(k: number): number {
  let m = 1;
  for (const [at, x] of C.streak) if (k >= at) m = x;
  return m;
}

/** 연속 수가 막 표의 한 칸(3·6·10)에 닿았나(알림 한 번) */
export const streakStep = (k: number): boolean => C.streak.some(([at]) => at === k);

/** 대박 판정(깨질 때 한 번). rnd = 0~1 난수 */
export const jackpotRoll = (rnd: () => number = Math.random): boolean => rnd() < C.jackpotChance;

/** 연속·대박을 합친 값 배수(shared/vein.ts oreGain 의 mul) */
export const claimMul = (k: number, jackpot: boolean): number => streakMul(k) * (jackpot ? C.jackpotMul : 1);

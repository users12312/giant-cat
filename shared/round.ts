// 팀 대결의 규칙 계산(화면·서버 부품 없는 순수 함수). 서버 방(server/src/roomRound.ts)과 시험(tools/round-sim.ts)이 같이 쓴다.
// 한 판: lobby(대기실: 준비 누른 사람이 생기길 기다림) → wait(첫 준비 뒤 카운트다운) → count(3·2·1) → play(최대 8분) → result(승패) → next(다음 판 기다림) → count …
// 준비한 사람이 한 명도 없으면(AI 만 남으면) 어느 단계에서든 곧바로 lobby 로 초기화. 한 번 준비한 사람은 다음 판도 자동 준비(쉬기로 빠짐).
import { RULES } from './rules';

const R = RULES.round;

export type Phase = 'lobby' | 'wait' | 'count' | 'play' | 'result' | 'next';
export type TeamId = 0 | 1;

/** 단계별 길이(초). play 는 최대 길이(먼저 목표에 닿으면 일찍 끝남) */
export const PHASE_SEC: Record<Phase, number> = { lobby: 0, wait: R.waitSec, count: R.countSec, play: R.playSec, result: R.resultSec, next: R.nextSec };
const ORDER: Phase[] = ['lobby', 'wait', 'count', 'play', 'result', 'next'];

/** 다음 단계. next 가 끝나면 곧바로 count(자동 준비). lobby 는 시간으로 안 넘어가고 첫 준비가 들어올 때 방이 wait 로 바꿈 */
export function nextPhase(p: Phase): Phase {
  return p === 'next' ? 'count' : ORDER[ORDER.indexOf(p) + 1];
}

/** 한 팀의 냥님(몸무게·크기). 크기는 growth.ts currentSize 로 계산한 값 */
export interface TeamCat { mass: number; size: number }

/** 승자. 크기 차가 tieSize 보다 작으면 몸무게, 그것도 같으면 무승부(-1) */
export function winner(a: TeamCat, b: TeamCat): TeamId | -1 {
  if (Math.abs(a.size - b.size) >= R.tieSize) return a.size > b.size ? 0 : 1;
  if (a.mass !== b.mass) return a.mass > b.mass ? 0 : 1;
  return -1;
}

/** 목표 크기에 먼저 닿은 팀(둘 다면 더 큰 쪽). 없으면 null */
export function reached(a: TeamCat, b: TeamCat): TeamId | null {
  const ra = a.size >= R.targetSize, rb = b.size >= R.targetSize;
  if (ra && rb) return a.size >= b.size ? 0 : 1;
  return ra ? 0 : rb ? 1 : null;
}

/**
 * 츄르 1개의 성장 반영 배율 = 기본 배율 × 팀 인원 보정 × 뒤진 팀 응원 × 마지막 1분.
 * members = 이 팀 인원(사람+AI). 인원이 많으면 한 사람 몫이 작아지게(판 길이가 비슷하도록).
 */
export function feedFactor(members: number, mine: TeamCat, rival: TeamCat, remainSec: number): number {
  let f = R.feedMul * (R.baseTeam / Math.max(R.teamMin, members));
  if (mine.mass < rival.mass * R.underdogRatio) f *= R.underdogMul;
  if (remainSec <= R.finalSec) f *= R.finalMul;
  return f;
}

/** 새로 들어온 사람 팀: 사람이 적은 팀, 같으면 뒤지고 있는 팀(몸무게 작은 쪽), 그래도 같으면 0 */
export function pickTeam(humans: [number, number], mass: [number, number]): TeamId {
  if (humans[0] !== humans[1]) return humans[0] < humans[1] ? 0 : 1;
  if (mass[0] !== mass[1]) return mass[0] < mass[1] ? 0 : 1;
  return 0;
}

/** 팀마다 채울 AI 수: 목표 인원 = max(많은 쪽 사람 수, teamMin), 최대 teamMax */
export function botsNeeded(humans: [number, number]): [number, number] {
  const target = Math.min(R.teamMax, Math.max(humans[0], humans[1], R.teamMin));
  return [Math.max(0, target - humans[0]), Math.max(0, target - humans[1])];
}

/**
 * 판 사이 다시 섞기: 사람을 조공 많은 순으로 놓고 0,1,1,0,0,1… 순서로 나눈다(실력 쏠림 방지, 인원 차 1 이하).
 * 입력 = [아이디, 지난 판 조공 수] 목록. 출력 = 아이디 → 팀. 현재 팀과 같게 나오는 사람이 최대한 많도록 결과 팀 번호를 뒤집을지 고른다.
 */
export function rebalance(list: { id: string; fed: number; team: TeamId }[]): Map<string, TeamId> {
  const sorted = [...list].sort((p, q) => q.fed - p.fed);
  const out = new Map<string, TeamId>();
  const snake: TeamId[] = [0, 1, 1, 0];
  sorted.forEach((p, i) => out.set(p.id, snake[i % 4]));
  let same = 0;
  for (const p of list) if (out.get(p.id) === p.team) same++;
  if (same < list.length / 2) for (const [id, t] of out) out.set(id, t === 0 ? 1 : 0); // 뒤집는 쪽이 이동이 적음
  return out;
}

/** 서버가 폰에 보내는 판 상태(shared/protocol.ts 'round' 메시지와 같은 모양) */
export interface RoundState { phase: Phase; round: number; startedAt: number; endsAt: number }

// 신바람 게이지 계산(순수 함수). 서버(roomActs·roomBots)와 폰(lab/mapFever.ts, 혼자 모드·온라인 미리 그리기)이 같은 식을 쓴다.
// 끊기지 않고 캐면 차고, 가득 차면 fever.feverSec 동안 신바람(치는 간격 × swingMul, 값 × valueMul). 숫자는 shared/rules.ts fever.
// 시각은 모두 ms(서버는 서버 시계, 폰은 내 시계). 상태는 칠 때만 바뀌고, 사이 값은 시각으로 계산한다(메시지 없이).
import { RULES } from './rules';

const F = RULES.fever;

/** g = 마지막으로 칠 때의 게이지(0~1) · at = 그 시각 · until = 신바람 끝 시각(0 = 신바람 아님) */
export interface FeverState { g: number; at: number; until: number }

export const newFever = (): FeverState => ({ g: 0, at: 0, until: 0 });

/** 지금 신바람 중인가 */
export const feverOn = (s: FeverState, now: number): boolean => now < s.until;

/** 치는 간격에 곱하는 값(신바람이면 swingMul, 아니면 1) */
export const feverSwingMul = (s: FeverState, now: number): number => (feverOn(s, now) ? F.swingMul : 1);

/** 받는 값에 곱하는 값 */
export const feverValueMul = (s: FeverState, now: number): number => (feverOn(s, now) ? F.valueMul : 1);

/** 화면 막대 값(0~1). 신바람 중이면 남은 시간 비율, 아니면 찬 정도(graceSec 넘게 쉬면 줄어듦) */
export function feverGauge(s: FeverState, now: number): number {
  if (s.until) return now < s.until ? (s.until - now) / (F.feverSec * 1000) : 0;
  const idle = (now - s.at) / 1000 - F.graceSec;
  return Math.max(0, s.g - (idle > 0 ? idle * F.decayPerSec : 0));
}

/**
 * 한 번 침(서버는 받아 준 타격만). 신바람이 시작되면 true.
 * canStart = false 면 가득 차도 시작하지 않고 0.99 에서 멈춘다(온라인 폰: 시작은 서버가 알려 줄 때만 — 깜빡임 방지).
 */
export function feverHit(s: FeverState, now: number, canStart = true): boolean {
  if (now < s.until) { s.at = now; return false; } // 신바람 중엔 그대로
  if (s.until) { s.until = 0; s.g = 0; s.at = 0; } // 끝났으면 0부터
  const dt = s.at ? Math.min(F.gapCapSec, Math.max(0, (now - s.at) / 1000)) : 0;
  s.g = Math.min(1, feverGauge(s, now) + dt / F.fillSec);
  s.at = now;
  if (s.g < 1) return false;
  if (!canStart) { s.g = 0.99; return false; }
  s.g = 0; s.until = now + F.feverSec * 1000;
  return true;
}

/** 캐기 응답('hp'·'mined')에 싣는 값: g = 게이지 0~100(정수), fe = 신바람 끝 시각(신바람일 때만) */
export function feverWire(s: FeverState, now: number): { g: number; fe?: number } {
  return feverOn(s, now) ? { g: 0, fe: s.until } : { g: Math.round(feverGauge(s, now) * 100) };
}

// 기차 시간표: 위치는 '시계'만으로 계산한다(서버 시각을 맞춘 시계 → 모두에게 같은 기차, 추가 메시지 0개).
// 폰(lab/mapTrain.ts)과 서버(server/src/roomCheck.ts 이동 검사)가 같은 함수를 쓴다. 숫자는 rules.train.
import { RULES } from './rules';

const R = RULES.train;

export interface TrainState {
  /** 지나가는 중(머리가 들어온 뒤 꼬리가 나갈 때까지) */
  passing: boolean;
  /** 0~1: 차단기 내림 정도(경보 시작~지나간 뒤) */
  barrier: number;
  /** 경보 중(차단기 내려오는 중·내려와 있음) */
  alarm: boolean;
  /** 기차 머리(동쪽 끝) x. 지나가는 중이 아니면 NaN */
  head: number;
  /** 다음 기차까지 남은 초(지나가는 중이면 0) */
  untilSec: number;
}

/** 시각(ms, 서버와 맞춘 시계) → 기차 상태 */
export function trainAt(nowMs: number): TrainState {
  const P = R.periodSec, t = ((nowMs / 1000) % P + P) % P; // 이번 주기 안의 초. 기차는 주기의 맨 끝 passSec 구간이 아니라 주기 시작 warnSec 뒤에 온다
  const start = R.warnSec; // 이 초에 머리가 들어옴
  const end = start + R.passSec;
  const untilSec = t < start ? start - t : t < end ? 0 : P - t + start;
  const passing = t >= start && t < end;
  const head = passing ? R.xMin + ((t - start) / R.passSec) * (R.xMax - R.xMin + R.len) : NaN;
  const alarm = t < end + R.clearSec;
  // 내려오는 데 약 1.2초, 올라가는 데 약 1.2초
  const down = Math.min(1, t / 1.2), up = Math.min(1, Math.max(0, (end + R.clearSec - t) / 1.2));
  return { passing, alarm, barrier: Math.min(down, up), head, untilSec };
}

/** (x, z) 가 기차 몸체 안인가. margin > 0 이면 그만큼 넓게, < 0 이면 좁게 */
export function inTrain(s: TrainState, x: number, z: number, margin = 0): boolean {
  if (!s.passing) return false;
  return Math.abs(z - R.z) < R.halfD + margin && x < s.head + margin && x > s.head - R.len - margin;
}

/** (x, z) 가 건널목(차단기가 내려와 막힌 큰길 구간) 안인가 */
export function inBarrier(s: TrainState, x: number, z: number, margin = 0): boolean {
  if (!s.alarm || s.barrier < 0.7) return false;
  return Math.abs(x) < R.roadHalfW + margin && Math.abs(z - R.z) < R.barrierDz + margin;
}

/** 막힘(기차 몸체 + 내려온 차단기) */
export function trainBlocked(nowMs: number, x: number, z: number, margin = 0): boolean {
  const s = trainAt(nowMs);
  return inTrain(s, x, z, margin) || inBarrier(s, x, z, margin);
}

// 판 진행표(방마다 하나). 시계만 든 작은 상태기계: 단계 · 판 번호 · 끝나는 시각.
// 폰에는 단계가 바뀔 때만 알리고(사이 시간은 폰이 스스로 셈) 서버는 알람을 단계 끝 시각에 맞춘다 → 3초마다 깨울 필요가 없다.
import { RULES } from '../../shared/rules';
import { PHASE_SEC, nextPhase, pickTeam, type Phase, type TeamId } from '../../shared/round';
import type { CatGrowthState } from '../../shared/growth';
import type { Nick, RoundMsg } from '../../shared/protocol';

export class RoundCtl {
  phase: Phase = 'wait';
  round = 0;
  startedAt = 0;
  endsAt = 0; // 0 = 멈춤(방에 사람이 없음)

  get idle(): boolean { return this.endsAt === 0; }
  get playing(): boolean { return this.phase === 'play' && this.endsAt > 0; }

  /** 사람이 처음 들어왔다: 대기부터 */
  open(now: number) {
    this.set('wait', now);
  }

  /** 사람이 모두 나갔다: 멈춤(다음 사람이 오면 open) */
  close() {
    this.phase = 'wait'; this.startedAt = 0; this.endsAt = 0;
  }

  set(p: Phase, now: number, sec = PHASE_SEC[p]) {
    this.phase = p; this.startedAt = now; this.endsAt = now + sec * 1000;
    if (p === 'count') this.round++;
  }

  /** 시각이 단계 끝을 넘었으면 다음 단계로. 바뀐 새 단계를 돌려준다(여러 단계를 건너뛰지 않고 한 번에 하나) */
  due(now: number): Phase | null {
    if (this.idle || now < this.endsAt) return null;
    const next = nextPhase(this.phase);
    this.set(next, this.endsAt); // 늦게 깨어났어도 시간표가 밀리지 않게 끝 시각 기준
    return next;
  }

  /** play 가 남은 초 */
  remainSec(now: number): number {
    return this.phase === 'play' ? Math.max(0, (this.endsAt - now) / 1000) : 0;
  }
}

/** 폰에 보내는 판 상태(받는 사람의 팀 team 기준) */
export function makeRoundMsg(
  ctl: RoundCtl, teams: [{ size: number }, { size: number }], members: [number, number], last: RoundResult, team: TeamId, now: number,
): RoundMsg {
  const m: RoundMsg = {
    phase: ctl.phase, round: ctl.round, endsAt: ctl.endsAt, serverTime: now, team,
    sizes: [Math.round(teams[0].size * 1000) / 1000, Math.round(teams[1].size * 1000) / 1000], target: RULES.round.targetSize, members,
  };
  if (ctl.phase === 'result' || ctl.phase === 'next') { m.win = last.win; m.byTarget = last.byTarget; m.mvp = last.mvp; }
  return m;
}

/** 판 상태를 storage 에 저장/읽기(방이 잠들었다 깨도 이어가게). 냥님 몸무게·판 시계·마지막 결과만 */
export interface RoundSnap { ctl: { phase: Phase; round: number; startedAt: number; endsAt: number }; g: [CatGrowthState, CatGrowthState]; day: string; last: RoundResult; resultRound: number }
export const saveSnap = (st: DurableObjectStorage, s: RoundSnap) => st.put('rs', s);
export const loadSnap = (st: DurableObjectStorage) => st.get<RoundSnap>('rs');
export interface RoundResult { win: TeamId | -1; byTarget: boolean; mvp: Nick | null }

/**
 * 들어오는 사람의 팀: 같은 판에서 방금 끊겼다 돌아온 사람은 원래 팀, 팀 옮기기 예약이 있으면 그 팀, 없으면 사람이 적은 팀(같으면 뒤진 팀).
 * 둘 다 꽉 차면 null. cnt = 팀별 사람 수.
 */
export function chooseTeam(cnt: [number, number], mass: [number, number], back: TeamId | null, force: TeamId | null): TeamId | null {
  let t: TeamId = back ?? force ?? pickTeam(cnt, mass);
  if (cnt[t] >= RULES.round.teamMax) t = t === 0 ? 1 : 0;
  return cnt[t] >= RULES.round.teamMax ? null : t;
}

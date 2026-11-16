// 판 진행표(방마다 하나). 시계만 든 작은 상태기계: 단계 · 판 번호 · 끝나는 시각.
// 폰에는 단계가 바뀔 때만 알리고(사이 시간은 폰이 스스로 셈) 서버는 알람을 단계 끝 시각에 맞춘다 → 3초마다 깨울 필요가 없다.
import { RULES } from '../../shared/rules';
import { PHASE_SEC, nextPhase, pickTeam, type Phase, type TeamId } from '../../shared/round';
import type { CatGrowthState } from '../../shared/growth';
import type { Nick, RoundMsg } from '../../shared/protocol';
import type { FeederRow } from './cat';
import type { PlayerSave } from './db';

export class RoundCtl {
  phase: Phase = 'lobby';
  round = 0;
  startedAt = 0;
  endsAt = 0; // 0 = 시간 없음(대기실이거나 방이 멈춤)
  active = false; // 방에 사람이 있어 판 시계가 돌 수 있는 상태
  scale = 1; // 시험용: 단계 길이에 곱하는 값(내 컴퓨터 .dev.vars 의 ROUND_SCALE. 실제 서버는 항상 1)
  onChange?: () => void; // 단계가 바뀐 뒤 부름(반짝 광맥 roomVein 이 판 시작·끝을 안다)

  get idle(): boolean { return !this.active; }
  get playing(): boolean { return this.active && this.phase === 'play'; }
  /** 자유 시간(대기실): 판이 없어도 누구나 캐고·사고·바쳐서 냥님을 키운다(목표 크기에서 멈춤, 승패 없음). AI·반짝 광맥은 쉰다 */
  get free(): boolean { return this.active && this.phase === 'lobby'; }
  /** 판 중이고 판 끝 시각 전인가. 끝 시각 ~ 알람 사이(알람이 조금 늦게 옴)의 캐기·사기·조공을 받지 않으려고 */
  live(now: number): boolean { return this.playing && now < this.endsAt; }

  /** 사람이 처음 들어왔다: 대기실부터 */
  open() { this.active = true; this.toLobby(); }

  /** 사람이 모두 나갔다: 멈춤(다음 사람이 오면 open) */
  close() { this.active = false; this.toLobby(); }

  /** 대기실로(준비한 사람이 없을 때). 시간 없이 첫 준비를 기다림 */
  toLobby() { this.phase = 'lobby'; this.startedAt = 0; this.endsAt = 0; this.onChange?.(); }

  set(p: Phase, now: number, sec = PHASE_SEC[p] * this.scale) {
    this.phase = p; this.startedAt = now; this.endsAt = now + sec * 1000;
    if (p === 'count') this.round++;
    this.onChange?.();
  }

  /** 시각이 단계 끝을 넘었으면 다음 단계로. 바뀐 새 단계를 돌려준다(여러 단계를 건너뛰지 않고 한 번에 하나) */
  due(now: number): Phase | null {
    if (!this.active || this.endsAt === 0 || now < this.endsAt) return null;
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
  ready: { me: boolean; n: number },
): RoundMsg {
  const m: RoundMsg = {
    phase: ctl.phase, round: ctl.round, endsAt: ctl.endsAt, serverTime: now, team,
    sizes: [Math.round(teams[0].size * 1000) / 1000, Math.round(teams[1].size * 1000) / 1000], target: RULES.round.targetSize, members, ready: ready.me, readyN: ready.n,
  };
  if (ctl.phase === 'result' || ctl.phase === 'next') { m.win = last.win; m.byTarget = last.byTarget; m.mvp = last.mvp; }
  return m;
}

/** 판 상태를 storage 에 저장/읽기(방이 잠들었다 깨도 이어가게). 냥님 몸무게·판 시계·마지막 결과만 */
// pend·best = 고양이 서버에 아직 안 보낸 조공 수·가장 큰 냥님 · ores = 광석 [체력, 다시 생기는 시각] · left = 나간 사람 중 아직 안 알린 조공 · uns = D1 에 아직 못 쓴 나간 사람
// (뒤 다섯 칸은 옛 저장본에 없을 수 있다 → 읽는 쪽이 기본값)
export interface RoundSnap {
  ctl: { phase: Phase; round: number; startedAt: number; endsAt: number; active: boolean }; g: [CatGrowthState, CatGrowthState]; day: string; last: RoundResult; resultRound: number;
  pend?: number; best?: number; ores?: [number, number][]; left?: FeederRow[]; uns?: PlayerSave[];
}
export const saveSnap = (st: DurableObjectStorage, s: RoundSnap) => st.put('rs', s);
/** 저장할 판 상태 한 묶음(room.ts persist). 나간 사람 목록은 너무 커지지 않게 뒤에서 100개까지 */
export function makeSnap(
  c: RoundCtl, g: [CatGrowthState, CatGrowthState], link: { day: string; pending: number; best: number; left: FeederRow[] }, last: RoundResult, resultRound: number,
  ores: { hp: number; back: number }[], uns: PlayerSave[],
): RoundSnap {
  return {
    ctl: { phase: c.phase, round: c.round, startedAt: c.startedAt, endsAt: c.endsAt, active: c.active },
    g, day: link.day, last, resultRound, pend: link.pending, best: link.best,
    ores: ores.map((o) => [o.hp, o.back]), left: link.left.slice(-100), uns: uns.slice(-100),
  };
}
export const loadSnap = (st: DurableObjectStorage) => st.get<RoundSnap>('rs');
export const dropSnap = (st: DurableObjectStorage) => st.delete('rs'); // 방이 비면 지운다(다음 사람은 새 대기실부터)
export interface RoundResult { win: TeamId | -1; byTarget: boolean; mvp: Nick | null }

/**
 * 들어오는 사람의 팀: 같은 판에서 방금 끊겼다 돌아온 사람은 원래 팀(back), 아니면 사람이 적은 팀(같으면 뒤진 팀).
 * 그 팀이 꽉 찼으면 다른 팀, 둘 다 꽉 차면 null. cnt = 팀별 사람 수.
 */
export function chooseTeam(cnt: [number, number], mass: [number, number], back: TeamId | null): TeamId | null {
  let t: TeamId = back ?? pickTeam(cnt, mass);
  if (cnt[t] >= RULES.round.teamMax) t = t === 0 ? 1 : 0;
  return cnt[t] >= RULES.round.teamMax ? null : t;
}

/** 이긴 팀 사람 중 이번 판 조공 1등의 닉네임(아무도 안 바쳤으면 null) */
export function pickMvp(winners: { rfed: number; nick: Nick }[]): Nick | null {
  let best = 0, mvp: Nick | null = null;
  for (const p of winners) if (p.rfed > best) { best = p.rfed; mvp = p.nick; }
  return mvp;
}

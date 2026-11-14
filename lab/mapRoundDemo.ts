// 시험용(혼자 모드 ?round=…): 서버 없이 판 화면만 흉내 낸다. 화면 사진·모양 확인용이며 게임 값은 바꾸지 않는다.
// lobby · ready(준비 누른 대기실) · wait · count · play · spect(구경 중) · result(우리 승리) · lose(상대 승리) · tie
import type { RoundBar } from '../src/ui/roundBar';
import type { RoundMsg } from '../shared/protocol';
import { RULES } from '../shared/rules';

export function demoRound(bar: RoundBar, what: string): void {
  const R = RULES.round, now = Date.now();
  const base: RoundMsg = { phase: 'play', round: 7, endsAt: now + 245_000, serverTime: now, team: 0, sizes: [5.2, 3.8], target: R.targetSize,
    members: [5, 4], ready: true, readyN: 6 };
  const m: Record<string, Partial<RoundMsg>> = {
    lobby: { phase: 'lobby', ready: false, sizes: [1, 1], endsAt: now },
    ready: { phase: 'lobby', ready: true, sizes: [1, 1], endsAt: now },
    wait: { phase: 'wait', endsAt: now + 7_000, sizes: [1, 1] },
    count: { phase: 'count', endsAt: now + 2_600, sizes: [1, 1] },
    play: {},
    spect: { ready: false },
    result: { phase: 'result', endsAt: now + 9_000, sizes: [12, 8.4], win: 0, byTarget: true, mvp: [3, 5] },
    lose: { phase: 'result', endsAt: now + 9_000, sizes: [7.1, 12], win: 1, byTarget: true, mvp: [8, 2] },
    tie: { phase: 'result', endsAt: now + 9_000, sizes: [6.4, 6.4], win: -1, byTarget: false, mvp: null },
  };
  const msg = { ...base, ...(m[what] ?? {}) } as RoundMsg;
  bar.setRound(msg, 0);
  bar.setMyFed(12);
}

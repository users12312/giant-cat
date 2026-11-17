// 폰 ↔ 서버 HTTP 약속(전국 고양이·내 진행). 서버 server/src/me.ts, 폰 src/net/progressApi.ts.
//   GET  /nation          → NationInfo(짧게 보관)
//   POST /me              → 내 진행 읽기 (+ 처음 한 번 이 브라우저 기록 옮기기 migrate)
//   POST /me/match        → 꼬리 뺏기 판 하나 { m: { steals, delivers, golds, win, score:[우리, 상대] } }
//   POST /me/fish         → 낚시 한 마리 { kind }
//   POST /me/climb        → 오르기 사건 { run, e: { height?, layer?, top?, time?, gift? } } (run = 페이지마다 새 번호)
//   POST /me/buy · /me/equip → { id } · { slot, id }
// 몸은 JSON 글(text/plain 으로 보내 미리 묻기(preflight) 없이), 신분증은 몸의 tk. 털실 수는 서버가 셈(폰은 보내지 않음).
import type { Nick } from './protocol';
import type { RewardState, ItemId } from './reward';
import type { ClimbRecord } from './climbReward';

export interface SeasonRec {
  season: number; startedAt: number; endedAt: number; total: number; adds: number; th: number[];
  pioneers: Record<string, Nick[]>; // 층 → 먼저 꼭대기에 닿은 사람 별명
}
export interface NationInfo {
  season: number; pts: number; th: number[]; layer: number; startedAt: number; serverTime: number;
  pioneers: Record<string, Nick[]>; history: SeasonRec[];
}
/** 서버가 아는 내 진행(폰이 그대로 보여 줌) */
export interface MeView { st: RewardState; climb: ClimbRecord; fish: { day: string; yarn: number }; day: { matchYarn: number; nationPts: number } }
export interface MeReply {
  ok: boolean; why?: string; me?: MeView;
  /** 이번 요청으로 받은 털실 · 새 꾸미기 · 전국 고양이에 보탠 몫 */
  gained?: number; newItems?: ItemId[]; nation?: number;
  /** 오르기: 받아들이지 않은 부분 이유 */
  drop?: string[];
}

// ───────── 전국 고양이 층

/** 쌓인 몫 → 층(1~5)과 이 층 안 비율. th = 층 시작 문턱 5개(1층 = 0) */
export function layerOf(pts: number, th: readonly number[]): { layer: number; have: number; need: number; frac: number; last: boolean } {
  let i = 0; while (i + 1 < th.length && pts >= th[i + 1]) i++;
  const last = i + 1 >= th.length, lo = th[i], hi = last ? lo : th[i + 1];
  return { layer: i + 1, have: pts - lo, need: hi - lo, frac: last ? 1 : (pts - lo) / (hi - lo), last };
}

/** 문턱 설정 글("6000,20000,60000,150000" = 2~5층)을 읽음. 틀리면 null(기본값 씀) */
export function parseTh(s: string | undefined | null): number[] | null {
  if (!s) return null;
  const v = s.split(',').map((x) => Number(x.trim()));
  if (v.length !== 4 || v.some((x) => !Number.isFinite(x) || x <= 0) || v.some((x, i) => i > 0 && x <= v[i - 1])) return null;
  return [0, ...v.map(Math.floor)];
}

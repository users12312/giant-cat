// 전국 고양이(시즌) 상태와 계산. 고양이 서버(CatDO, 전국에 하나)가 저장소 'nation' 에 넣어 두고 이 함수들로 바꾼다.
// 몫 더하기 → 5층(우주) 문턱에 닿으면 시즌 넘김(지난 시즌은 history + D1 nation_seasons) · 오르기 층 꼭대기 개척자(시즌·층마다 먼저 N명).
// 숫자는 RULES.nation · 기본 층 문턱 RULES.hub.nation.layers(설정 NATION_TH 로 바꿈).
import { RULES } from '../../shared/rules';
import type { Nick } from '../../shared/protocol';
import { layerOf, parseTh, type NationInfo, type SeasonRec } from '../../shared/nationApi';

const N = RULES.nation;

export interface NationState {
  season: number; pts: number; th: number[]; startedAt: number; adds: number;
  /** 층(1~5) → 먼저 꼭대기에 닿은 사람 [아이디, 앞말, 뒷말] (최대 pioneerN) */
  pioneers: Record<string, [string, number, number][]>;
  history: SeasonRec[]; // 최근 것부터, historyKeep 개
  pending: SeasonRec[]; // 아직 D1 에 못 쓴 지난 시즌
}

export const thOf = (env: { NATION_TH?: string }): number[] => parseTh(env.NATION_TH) ?? [...RULES.hub.nation.layers];

export function freshNation(season: number, now: number, th: number[]): NationState {
  return { season, pts: N.seasonStart, th, startedAt: now, adds: 0, pioneers: {}, history: [], pending: [] };
}

/** 몫 더하기. 우주(마지막 문턱)에 닿으면 시즌을 넘기고 넘긴 시즌 기록을 돌려줌 */
export function addPts(s: NationState, pts: number, now: number, th: number[]): SeasonRec | null {
  s.th = th; // 설정이 바뀌면 지금 시즌부터
  const add = Math.max(0, Math.floor(pts));
  if (add <= 0) return null;
  s.pts += add; s.adds++;
  if (s.pts < s.th[s.th.length - 1]) return null;
  const rec: SeasonRec = {
    season: s.season, startedAt: s.startedAt, endedAt: now, total: s.pts, adds: s.adds, th: [...s.th],
    pioneers: Object.fromEntries(Object.entries(s.pioneers).map(([k, v]) => [k, v.map(([, a, b]) => [a, b] as Nick)])),
  };
  const keep = s.history, pend = s.pending;
  Object.assign(s, freshNation(s.season + 1, now, th));
  s.history = [rec, ...keep].slice(0, N.historyKeep);
  s.pending = [...pend, rec];
  return rec;
}

/** 오르기 층 꼭대기: 이번 시즌 이 층의 먼저 N명 안이면 true(같은 사람은 다시 물어도 true) */
export function pioneer(s: NationState, pid: string, nick: Nick, layer: number): boolean {
  if (!Number.isInteger(layer) || layer < 1 || layer > 5) return false;
  const k = String(layer), list = (s.pioneers[k] ??= []);
  if (list.some(([id]) => id === pid)) return true;
  if (list.length >= N.pioneerN) return false;
  list.push([pid, nick[0], nick[1]]);
  return true;
}

/** 폰에 주는 모양(아이디는 빼고 별명만) */
export function infoOf(s: NationState, now: number): NationInfo {
  const l = layerOf(s.pts, s.th);
  return {
    season: s.season, pts: s.pts, th: s.th, layer: l.layer, startedAt: s.startedAt, serverTime: now,
    pioneers: Object.fromEntries(Object.entries(s.pioneers).map(([k, v]) => [k, v.map(([, a, b]) => [a, b] as Nick)])),
    history: s.history,
  };
}

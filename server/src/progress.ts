// 내 진행(털실·꾸미기·기록·오늘 상한) 계산. 순수(저장은 me.ts 가 D1 progress 표에). 털실 식은 shared/reward.ts·climbReward.ts 그대로.
// 폰이 보낸 값은 shared/nationCheck.ts 로 자르고, 하루 상한·통(버킷)·횟수 제한은 서버 시각으로 센다. 숫자 RULES.nation.
import { RULES } from '../../shared/rules';
import {
  applyMatch, buy as buyItem, equip as equipItem, grantPioneer, sanitize, newState, itemOf, dayKey, SLOTS,
  type RewardState, type ItemId, type Slot, type Lifetime,
} from '../../shared/reward';
import { applyClimb, newClimbRecord, sanitizeClimb, type ClimbRecord } from '../../shared/climbReward';
import { checkMatch, checkClimb, takeToken, newClimbRun, climbLimits, MATCH_GAP_SEC, FISH_GAP_SEC, type Bucket, type ClimbRun } from '../../shared/nationCheck';
import type { MeView } from '../../shared/nationApi';

const N = RULES.nation;

export interface Progress {
  v: 1;
  st: RewardState;
  climb: ClimbRecord;
  fish: { day: string; yarn: number };
  day: string; matchYarn: number; nationPts: number; // 오늘(dayKey) 받은 판 털실 · 보탠 전국 몫
  bMatch?: Bucket; bFish?: Bucket;
  run: ClimbRun | null;
  rl: [at: number, n: number]; // 1분 횟수
  migrated: boolean;
}

export function newProgress(): Progress {
  return { v: 1, st: newState(), climb: newClimbRecord(), fish: { day: '', yarn: 0 }, day: '', matchYarn: 0, nationPts: 0, run: null, rl: [0, 0], migrated: false };
}

/** D1 에서 읽은 글 → Progress(모양이 틀리면 고침) */
export function parseProgress(text: string | null): Progress {
  const p = newProgress();
  if (!text) return p;
  try {
    const o = JSON.parse(text) as Partial<Progress>;
    p.st = sanitize(o.st); p.climb = sanitizeClimb(o.climb);
    if (o.fish && typeof o.fish.day === 'string' && Number.isFinite(o.fish.yarn)) p.fish = { day: o.fish.day, yarn: Math.max(0, Math.floor(o.fish.yarn)) };
    if (typeof o.day === 'string') { p.day = o.day; p.matchYarn = Math.max(0, Number(o.matchYarn) || 0); p.nationPts = Math.max(0, Number(o.nationPts) || 0); }
    if (Array.isArray(o.bMatch)) p.bMatch = o.bMatch as Bucket;
    if (Array.isArray(o.bFish)) p.bFish = o.bFish as Bucket;
    if (o.run && typeof o.run === 'object' && typeof o.run.id === 'string') p.run = { ...o.run, got: Array.isArray(o.run.got) ? o.run.got : [] };
    if (Array.isArray(o.rl)) p.rl = o.rl as [number, number];
    p.migrated = o.migrated === true;
  } catch { /* 새것으로 */ }
  return p;
}

/** 날짜가 바뀌었으면 오늘 상한을 0 으로 */
function today(p: Progress, now: number): string {
  const d = dayKey(new Date(now));
  if (p.day !== d) { p.day = d; p.matchYarn = 0; p.nationPts = 0; }
  return d;
}

/** 한 사람 1분 횟수 제한. 넘으면 false */
export function rateOk(p: Progress, now: number): boolean {
  if (now - p.rl[0] > 60_000) p.rl = [now, 0];
  return ++p.rl[1] <= N.rate.idPerMin;
}

/** 전국 고양이 몫: 하루 상한까지만. 실제로 보탤 양 */
function nationTake(p: Progress, want: number): number {
  const n = Math.max(0, Math.min(Math.floor(want), N.day.nationPts - p.nationPts));
  p.nationPts += n;
  return n;
}

export const view = (p: Progress): MeView => ({ st: p.st, climb: p.climb, fish: p.fish, day: { matchYarn: p.matchYarn, nationPts: p.nationPts } });

export interface Out { ok: boolean; why?: string; gained?: number; newItems?: ItemId[]; nation?: number; drop?: string[]; topped?: number | null }

/** 꼬리 뺏기 판 하나 */
export function doMatch(p: Progress, raw: unknown, now: number): Out {
  const c = checkMatch(raw);
  if (!c.ok) return { ok: false, why: c.why };
  const b = takeToken(p.bMatch, now, MATCH_GAP_SEC, N.match.burst);
  if (!b) return { ok: false, why: 'fast' };
  p.bMatch = b;
  const day = today(p, now);
  const r = applyMatch(p.st, c.m, day);
  // 하루 판 털실 상한: 넘는 만큼 털실만 뺌(판 수·뺏기 등 기록은 셈)
  const room = Math.max(0, N.day.matchYarn - p.matchYarn), gained = Math.min(r.gained, room);
  const after = r.after;
  if (gained < r.gained) { after.yarn -= r.gained - gained; after.life.yarnEarned -= r.gained - gained; }
  p.matchYarn += gained; p.st = sanitize(after);
  return { ok: true, gained, newItems: r.newItems.filter((id) => p.st.owned.includes(id)), nation: nationTake(p, c.gain) };
}

/** 낚시 한 마리(kind = rules.fish.kinds 순서) */
export function doFish(p: Progress, kind: unknown, now: number): Out {
  const F = RULES.reward.fish;
  if (typeof kind !== 'number' || !Number.isInteger(kind) || kind < 0 || kind >= F.yarn.length) return { ok: false, why: 'shape' };
  const b = takeToken(p.bFish, now, FISH_GAP_SEC, N.fishBurst);
  if (!b) return { ok: false, why: 'fast' };
  p.bFish = b;
  const day = dayKey(new Date(now));
  if (p.fish.day !== day) p.fish = { day, yarn: 0 };
  const n = Math.max(0, Math.min(F.yarn[kind], F.dayCap - p.fish.yarn));
  if (n > 0) { p.fish.yarn += n; p.st = sanitize({ ...p.st, yarn: p.st.yarn + n, life: { ...p.st.life, yarnEarned: p.st.life.yarnEarned + n } }); }
  return { ok: true, gained: n };
}

/**
 * 오르기 사건. run = 폰이 정한 이번 판 번호(다르면 새 판, 시작 시각 = 지금). 개척자(topped 층)는 부른 쪽이 고양이 서버에 물어서 grantTop 으로 줌
 */
export function doClimb(p: Progress, runId: unknown, raw: unknown, now: number): Out {
  if (typeof runId !== 'string' || !/^[0-9a-z]{6,24}$/.test(runId)) return { ok: false, why: 'run' };
  if (!raw || typeof raw !== 'object') return { ok: false, why: 'shape' };
  if (!p.run || p.run.id !== runId) p.run = newClimbRun(runId, now);
  const v = checkClimb(p.run, raw as Record<string, unknown>, now);
  p.run = v.run;
  const day = today(p, now);
  const r = applyClimb(p.climb, p.st, v.e, day, false);
  p.climb = r.rec; p.st = r.state;
  return { ok: true, gained: r.gained, newItems: [], nation: nationTake(p, v.pts), drop: v.why, topped: v.topped };
}

/** 개척자 기념품(고양이 서버가 '먼저 N명 안'이라고 답했을 때) */
export function grantTop(p: Progress, layer: number): ItemId[] {
  const g = grantPioneer(p.st, layer);
  p.st = g.state;
  return g.newItems;
}

export function doBuy(p: Progress, id: unknown): Out {
  const it = typeof id === 'string' ? itemOf(id) : null;
  if (!it) return { ok: false, why: 'item' };
  const n = buyItem(p.st, it.id);
  if (!n) return { ok: false, why: p.st.owned.includes(it.id) ? 'owned' : it.how.k !== 'yarn' ? 'notsale' : 'yarn' };
  p.st = n;
  return { ok: true, newItems: [it.id] };
}

export function doEquip(p: Progress, slot: unknown, id: unknown): Out {
  if (typeof slot !== 'string' || !(SLOTS as readonly string[]).includes(slot)) return { ok: false, why: 'slot' };
  if (id !== null) {
    const it = typeof id === 'string' ? itemOf(id) : null;
    if (!it || it.slot !== slot) return { ok: false, why: 'item' };
    if (!p.st.owned.includes(it.id)) return { ok: false, why: 'locked' };
  }
  p.st = equipItem(p.st, slot as Slot, id as ItemId | null);
  return { ok: true };
}

/**
 * 처음 한 번: 이 브라우저(혼자 모드) 기록 옮기기. 숫자는 RULES.nation.migrate 까지 자르고, 개척자는 옮기지 않음(서버가 줌).
 * 털실로 사는 물건은 그대로(꾸미기뿐), 누적 문턱 물건은 자른 누적으로 다시 계산.
 */
export function doMigrate(p: Progress, raw: unknown): boolean {
  if (p.migrated) return false;
  p.migrated = true;
  if (!raw || typeof raw !== 'object') return true;
  const o = raw as { st?: unknown; climb?: unknown };
  const M = N.migrate, s = sanitize(o.st);
  const life = { ...s.life };
  for (const k of Object.keys(life) as (keyof Lifetime)[]) life[k] = Math.min(life[k], (M as Record<string, number>)[k] ?? 0);
  const owned = s.owned.filter((id) => { const it = itemOf(id); return it && (it.how.k === 'yarn' || it.how.k === 'free'); });
  const merged: RewardState = sanitize({
    ...p.st, yarn: p.st.yarn + Math.min(s.yarn, M.yarn),
    life: Object.fromEntries(Object.keys(life).map((k) => [k, Math.max(p.st.life[k as keyof Lifetime], life[k as keyof Lifetime])])) as unknown as Lifetime,
    owned: [...new Set([...p.st.owned, ...owned])], equip: s.equip, lastDay: p.st.lastDay || s.lastDay,
  });
  p.st = merged;
  const c = sanitizeClimb(o.climb, M.climbBest, M.tops), cur = p.climb;
  p.climb = { ...cur, best: Math.max(cur.best, c.best), layers: [...new Set([...cur.layers, ...c.layers])], tops: Math.max(cur.tops, c.tops), bestTime: cur.bestTime || (c.bestTime ? Math.max(c.bestTime, minClimbSec()) : 0) };
  return true;
}

/** 귀끝까지 계산한 최소 초(옮겨 온 걸린 시간이 이보다 짧으면 이 값으로) */
const minClimbSec = () => { const L = climbLimits(); return L.minSec.reduce((a, b) => a + b, 0) + L.topSec; };

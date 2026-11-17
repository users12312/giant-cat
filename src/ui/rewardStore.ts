// 보상 저장 창구(작은 약속 하나): 지금은 이 브라우저의 localStorage 에만. 계산은 shared/reward.ts(순수).
// TODO server: 이 파일만 바꾸면 된다. 서버가 붙으면 ① recordMatch 는 서버가 판 결과로 셈한 MatchReward 를 받아 보여 주기만,
//   ② buy·setEquip 은 서버 메시지 → 답으로 온 상태로 바꿈, ③ load 는 서버 값을 먼저(브라우저 값은 처음 한 번 옮기기용).
//   지금 값은 폰이 스스로 셈해서 고칠 수 있다(시제품이라 괜찮음: 힘을 주지 않는 꾸미기뿐). 브라우저 기록을 지우면 사라진다.
import { RULES } from '../../shared/rules';
import {
  applyMatch, itemOf, buy as buyItem, equip as equipItem, grantPioneer as grant, sanitize, dayKey,
  type RewardState, type MatchIn, type MatchReward, type ItemId, type Slot,
} from '../../shared/reward';

const KEY = 'gc-reward-v1';
const FISH_KEY = 'gc-fish-v1'; // 광장 낚시 오늘 받은 털실 { day, yarn } (하루 상한 rules.reward.fish.dayCap)
let cur: RewardState | null = null;
const subs = new Set<(s: RewardState) => void>();

function read(): RewardState {
  let raw: unknown = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { raw = null; }
  return sanitize(raw);
}
function write(s: RewardState) {
  cur = s;
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 사생활 창 등: 이번 접속 동안만 기억 */ }
  for (const f of subs) f(s);
}

export interface RewardStore {
  get(): RewardState;
  /** 판 하나 끝: 털실·누적·새로 열린 것. 꼬리 뺏기 결과 카드가 부른다 */
  recordMatch(m: MatchIn): MatchReward;
  /** 털실로 사기(사면 바로 입음). 못 사면 false */
  buy(id: ItemId): boolean;
  setEquip(slot: Slot, id: ItemId | null): void;
  /** 새 층이 열렸을 때(서버가 알려 줄 자리). 새로 받은 물건 목록 */
  grantPioneer(layer: number): ItemId[];
  /** 광장 낚시 한 마리(kind = rules.fish.kinds 순서): 받은 털실(하루 상한에 닿으면 0)·오늘 낚시로 받은 양·상한 */
  recordFish(kind: number): FishReward;
  /** 오늘 낚시로 받은 털실(기록판·낚시 단추) */
  fishToday(): { got: number; cap: number };
  /** 오르기(game.html?game=climb): 높이 기록·층 처음 도착·귀끝 도착. 털실·새 꾸미기(귀끝 처음 = 개척자 깃발)·새 기록 여부 */
  recordClimb(e: ClimbEvent): ClimbReward;
  /** 오르기 내 기록(이 브라우저) */
  climbRecord(): ClimbRecord;
  /** 바뀔 때마다 부름. 돌려준 함수로 끊음 */
  on(f: (s: RewardState) => void): () => void;
}
export interface FishReward { gained: number; today: number; cap: number }
/** height = 지금 높이(최고 기록 갱신) · layer = 처음 닿은 층 번호 · top = 귀끝 도착(time = 걸린 초) · gift = 옆길 선물 털실 번호(하루 한 번씩) */
export interface ClimbEvent { height?: number; layer?: number; top?: boolean; time?: number; gift?: number }
export interface ClimbRecord { best: number; layers: number[]; tops: number; topDay: string; bestTime: number; giftDay: string; gifts: number[] }
export interface ClimbReward { gained: number; newItems: ItemId[]; newBest: boolean; first: boolean; rec: ClimbRecord }
const CLIMB_KEY = 'gc-climb-v1';
let climbMem: ClimbRecord | null = null;
function climbRead(): ClimbRecord {
  if (climbMem) return climbMem;
  const z: ClimbRecord = { best: 0, layers: [], tops: 0, topDay: '', bestTime: 0, giftDay: '', gifts: [] };
  try {
    const o = JSON.parse(localStorage.getItem(CLIMB_KEY) ?? 'null') as Partial<ClimbRecord> | null;
    if (o && typeof o === 'object') {
      const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
      z.best = Math.min(200, n(o.best)); z.tops = Math.floor(n(o.tops)); z.bestTime = n(o.bestTime);
      z.topDay = typeof o.topDay === 'string' ? o.topDay.slice(0, 12) : '';
      z.giftDay = typeof o.giftDay === 'string' ? o.giftDay.slice(0, 12) : '';
      if (Array.isArray(o.gifts)) z.gifts = o.gifts.filter((v, i, a) => Number.isInteger(v) && v >= 0 && v < 999 && a.indexOf(v) === i).slice(0, 20);
      if (Array.isArray(o.layers)) z.layers = o.layers.filter((v, i, a) => Number.isInteger(v) && v >= 1 && v <= 5 && a.indexOf(v) === i);
    }
  } catch { /* 없음 */ }
  return (climbMem = z);
}
function climbWrite(r: ClimbRecord) { climbMem = r; try { localStorage.setItem(CLIMB_KEY, JSON.stringify(r)); } catch { /* 이번 접속만 */ } }

let fishMem = { day: '', yarn: 0 }; // 저장이 막힌 창(사생활 창)에서도 이번 접속 동안은 상한을 지킴
function fishDay(): { day: string; yarn: number } {
  const day = dayKey(new Date());
  if (fishMem.day === day) return { ...fishMem };
  try {
    const o = JSON.parse(localStorage.getItem(FISH_KEY) ?? 'null') as { day?: unknown; yarn?: unknown } | null;
    if (o && o.day === day && typeof o.yarn === 'number' && Number.isFinite(o.yarn)) return { day, yarn: Math.max(0, Math.floor(o.yarn)) };
  } catch { /* 없음 */ }
  return { day, yarn: 0 };
}

export const rewardStore: RewardStore = {
  get: () => (cur ??= read()),
  recordMatch(m) { const r = applyMatch(rewardStore.get(), m, dayKey(new Date())); write(r.after); return r; },
  buy(id) { const n = buyItem(rewardStore.get(), id); if (!n) return false; write(n); return true; },
  setEquip(slot, id) { write(equipItem(rewardStore.get(), slot, id)); },
  grantPioneer(layer) { const r = grant(rewardStore.get(), layer); if (r.newItems.length || r.state !== cur) write(r.state); return r.newItems; },
  recordFish(kind) {
    const F = RULES.reward.fish, d = fishDay(), cap = F.dayCap;
    const want = F.yarn[Math.max(0, Math.min(F.yarn.length - 1, Math.floor(kind) || 0))];
    const n = Math.max(0, Math.min(want, cap - d.yarn));
    if (n > 0) {
      const s = rewardStore.get();
      write(sanitize({ ...s, yarn: s.yarn + n, life: { ...s.life, yarnEarned: s.life.yarnEarned + n } }));
      fishMem = { day: d.day, yarn: d.yarn + n };
      try { localStorage.setItem(FISH_KEY, JSON.stringify(fishMem)); } catch { /* 이번 접속만 */ }
    }
    return { gained: n, today: d.yarn + n, cap };
  },
  fishToday: () => ({ got: fishDay().yarn, cap: RULES.reward.fish.dayCap }),
  recordClimb(e) {
    const R = RULES.climb.reward, rec = { ...climbRead(), layers: [...climbRead().layers], gifts: [...climbRead().gifts] };
    let gained = 0, newBest = false, first = false, newItems: ItemId[] = [];
    if (e.height !== undefined && e.height > rec.best + 0.05) { newBest = rec.best > 0; rec.best = Math.min(200, e.height); }
    if (e.layer && !rec.layers.includes(e.layer)) { rec.layers.push(e.layer); gained += R.layer[e.layer - 1] ?? 0; first = true; }
    if (e.gift !== undefined) { // 옆길 선물: 하루에 선물마다 한 번
      const day = dayKey(new Date());
      if (rec.giftDay !== day) { rec.giftDay = day; rec.gifts = []; }
      if (!rec.gifts.includes(e.gift)) { rec.gifts.push(e.gift); gained += R.gift; }
    }
    if (e.top) {
      const day = dayKey(new Date());
      first = rec.tops === 0;
      if (first) gained += R.top; else if (rec.topDay !== day) gained += R.topAgain;
      rec.tops++; rec.topDay = day;
      if (e.time && (!rec.bestTime || e.time < rec.bestTime)) rec.bestTime = e.time;
    }
    let st = rewardStore.get();
    if (e.top && first) { const g = grant(st, 5); st = g.state; newItems = g.newItems; } // 귀끝(5층 꼭대기) 처음 = 개척자 깃발
    if (gained > 0 || newItems.length) write(sanitize({ ...st, yarn: st.yarn + gained, life: { ...st.life, yarnEarned: st.life.yarnEarned + gained } }));
    climbWrite(rec);
    return { gained, newItems, newBest, first, rec };
  },
  climbRecord: () => climbRead(),
  on(f) { subs.add(f); return () => subs.delete(f); },
};

/** 새 층 개척자 기념품(껍데기). 서버 붙이기 전까지는 시험 주소에서만 부른다 */
export const grantPioneer = (layer: number) => rewardStore.grantPioneer(layer);

/** 시험용: 저장 지우기(?closet=1&reset=1) · 털실·누적 채우기(&rich=1) · 갖고 입기(&wear=tail_stripe,ear_crown) */
export function rewardDebug(q: URLSearchParams) {
  if (q.get('reset') === '1') { try { localStorage.removeItem(KEY); } catch { /* 없음 */ } cur = null; }
  if (q.get('rich') === '1') {
    const s = rewardStore.get();
    write(sanitize({ ...s, yarn: 130, life: { ...s.life, matches: 12, wins: 7, steals: 34, delivers: 41, yarnEarned: 520 }, owned: [...s.owned, 'tail_stripe', 'ear_flower'] }));
  }
  const wear = q.get('wear');
  if (wear) {
    const s = rewardStore.get(), ids = wear.split(',') as ItemId[];
    let n = sanitize({ ...s, owned: [...s.owned, ...ids] });
    for (const id of ids) { const it = itemOf(id); if (it) n = equipItem(n, it.slot, id); }
    write(n);
  }
}

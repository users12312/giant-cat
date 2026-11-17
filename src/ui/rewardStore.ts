// 보상 저장 창구(작은 약속 하나). 계산은 shared/reward.ts·climbReward.ts(순수).
// 두 가지 길(쓰는 쪽은 몰라도 됨, 같은 함수):
//   ① 혼자(VITE_ONLINE 이 아님): 이 브라우저 localStorage 에만 — 예전 그대로. 폰이 스스로 셈(고칠 수 있지만 꾸미기뿐).
//   ② 온라인(src/net/progressApi.ts ONLINE): 서버(server/src/me.ts)가 진짜 값. 폰은 같은 식으로 먼저 보여 주고(낙관),
//      서버 답이 오면 그 값으로 맞춘다(보낼 것이 다 끝났을 때). 털실 수는 보내지 않음 — 서버가 판 요약으로 셈.
//      서버에 못 닿으면 판·낚시·사기·입기는 보낼 줄(outbox)에 두었다가 다음에 보냄. 처음 연결 때 ①의 기록을 한 번 옮김(서버가 상한으로 자름).
import { RULES } from '../../shared/rules';
import {
  applyMatch, itemOf, buy as buyItem, equip as equipItem, grantPioneer as grant, sanitize, dayKey,
  type RewardState, type MatchIn, type MatchReward, type ItemId, type Slot,
} from '../../shared/reward';
import { applyClimb, newClimbRecord, sanitizeClimb, type ClimbEvent, type ClimbRecord, type ClimbReward } from '../../shared/climbReward';
import type { MeReply, MeView } from '../../shared/nationApi';
import { ONLINE, post, myId } from '../net/progressApi';

export type { ClimbEvent, ClimbRecord, ClimbReward };
const KEY = 'gc-reward-v1';
const FISH_KEY = 'gc-fish-v1'; // 광장 낚시 오늘 받은 털실 { day, yarn } (하루 상한 rules.reward.fish.dayCap)
const CLIMB_KEY = 'gc-climb-v1';
const SRV_KEY = 'gc-srv-me-v1'; // 온라인: 마지막으로 받은 서버 값(다음에 열 때 바로 보여 주기용)
const OUT_KEY = 'gc-srv-out-v1'; // 온라인: 아직 못 보낸 것
const MIG_KEY = 'gc-srv-migrated'; // 온라인: 이 아이디로 옮기기를 끝냄
let cur: RewardState | null = null;
const subs = new Set<(s: RewardState) => void>();
const itemSubs = new Set<(ids: ItemId[]) => void>();

const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 사생활 창 등: 이번 접속 동안만 */ } };

function read(): RewardState {
  let raw: unknown = null;
  try { raw = JSON.parse(lsGet(KEY) ?? 'null'); } catch { raw = null; }
  return sanitize(raw);
}
function write(s: RewardState) {
  cur = s;
  if (ONLINE) saveSrv(); else lsSet(KEY, JSON.stringify(s));
  for (const f of subs) f(s);
}

export interface RewardStore {
  get(): RewardState;
  /** 판 하나 끝: 털실·누적·새로 열린 것. 꼬리 뺏기 결과 카드가 부른다. score = [우리 팀, 상대 팀](온라인은 서버가 전국 몫 계산에 씀) */
  recordMatch(m: MatchIn & { score?: [number, number] }): MatchReward;
  /** 털실로 사기(사면 바로 입음). 못 사면 false */
  buy(id: ItemId): boolean;
  setEquip(slot: Slot, id: ItemId | null): void;
  /** 새 층이 열렸을 때 개척자 기념품(혼자 모드 시험용. 온라인은 서버가 줌 → 빈 목록) */
  grantPioneer(layer: number): ItemId[];
  /** 광장 낚시 한 마리(kind = rules.fish.kinds 순서): 받은 털실(하루 상한에 닿으면 0)·오늘 낚시로 받은 양·상한 */
  recordFish(kind: number): FishReward;
  /** 오늘 낚시로 받은 털실(기록판·낚시 단추) */
  fishToday(): { got: number; cap: number };
  /** 오르기(game.html?game=climb): 높이 기록·층 처음 도착·귀끝 도착. 털실·새 꾸미기(혼자 모드: 귀끝 처음 = 개척자 깃발)·새 기록 여부 */
  recordClimb(e: ClimbEvent): ClimbReward;
  /** 오르기 내 기록. 온라인: 부를 때마다 새 오르기 판으로 셈(오르기 시작·다시 하기에서 부름) */
  climbRecord(): ClimbRecord;
  /** 바뀔 때마다 부름. 돌려준 함수로 끊음 */
  on(f: (s: RewardState) => void): () => void;
  /** 서버가 나중에 준 꾸미기(개척자 등). 돌려준 함수로 끊음 */
  onItems(f: (ids: ItemId[]) => void): () => void;
}
export interface FishReward { gained: number; today: number; cap: number }

// ───────── 오르기 기록(혼자 = localStorage, 온라인 = 서버 값 사본)
let climbMem: ClimbRecord | null = null;
function climbRead(): ClimbRecord {
  if (climbMem) return climbMem;
  let o: unknown = null;
  try { o = JSON.parse(lsGet(CLIMB_KEY) ?? 'null'); } catch { o = null; }
  return (climbMem = sanitizeClimb(o));
}
function climbWrite(r: ClimbRecord) { climbMem = r; if (ONLINE) saveSrv(); else lsSet(CLIMB_KEY, JSON.stringify(r)); }

let fishMem = { day: '', yarn: 0 }; // 저장이 막힌 창(사생활 창)에서도 이번 접속 동안은 상한을 지킴
function fishDay(): { day: string; yarn: number } {
  const day = dayKey(new Date());
  if (fishMem.day === day) return { ...fishMem };
  if (ONLINE) return { day, yarn: 0 };
  try {
    const o = JSON.parse(lsGet(FISH_KEY) ?? 'null') as { day?: unknown; yarn?: unknown } | null;
    if (o && o.day === day && typeof o.yarn === 'number' && Number.isFinite(o.yarn)) return { day, yarn: Math.max(0, Math.floor(o.yarn)) };
  } catch { /* 없음 */ }
  return { day, yarn: 0 };
}

// ───────── 온라인: 서버 값 사본·보낼 줄·맞추기
function saveSrv() { lsSet(SRV_KEY, JSON.stringify({ id: myId(), st: cur, climb: climbMem, fish: fishMem })); }
function loadSrv() {
  try {
    const o = JSON.parse(lsGet(SRV_KEY) ?? 'null') as { id?: string; st?: unknown; climb?: unknown; fish?: { day?: unknown; yarn?: unknown } } | null;
    if (!o || (o.id && o.id !== myId())) return;
    cur = sanitize(o.st); climbMem = sanitizeClimb(o.climb);
    if (o.fish && typeof o.fish.day === 'string' && typeof o.fish.yarn === 'number') fishMem = { day: o.fish.day, yarn: o.fish.yarn };
  } catch { /* 없음 */ }
}
let pending = 0, latest: MeView | null = null;
/** 서버 값으로 맞춤(보낼 것이 남아 있으면 다 끝날 때까지 기다림 — 먼저 보여 준 값이 깜빡이지 않게) */
function adopt(me: MeView | undefined) {
  if (me) latest = me;
  if (pending > 0 || !latest) return;
  const m = latest; latest = null;
  climbMem = sanitizeClimb(m.climb); fishMem = { day: m.fish.day, yarn: m.fish.yarn };
  write(sanitize(m.st));
}
interface OutItem { path: string; body: Record<string, unknown> }
function outbox(): OutItem[] { try { const a = JSON.parse(lsGet(OUT_KEY) ?? '[]') as OutItem[]; return Array.isArray(a) ? a : []; } catch { return []; } }
let chain: Promise<unknown> = Promise.resolve();
/** 차례대로 보냄(앞 요청 답을 받은 뒤 다음). keep = 못 닿으면 보낼 줄에 둠 */
function send(path: string, body: Record<string, unknown>, keep: boolean, then?: (r: MeReply) => void) {
  pending++;
  chain = chain.then(async () => {
    const r = await post(path, body);
    pending--;
    if (!r) { if (keep) lsSet(OUT_KEY, JSON.stringify([...outbox(), { path, body }].slice(-20))); adopt(undefined); return; }
    then?.(r.j);
    if (r.j.newItems?.length && path === '/me/climb') for (const f of itemSubs) f(r.j.newItems);
    adopt(r.j.me);
  });
}
/** 처음 연결: 못 보낸 것 보내기 → 내 진행 읽기(+ 이 브라우저 기록 한 번 옮기기) */
function sync() {
  const left = outbox(); lsSet(OUT_KEY, '[]');
  for (const o of left) send(o.path, o.body, true);
  const id = myId(), done = id !== null && lsGet(MIG_KEY) === id;
  const local = done ? undefined : { st: read(), climb: (() => { try { return sanitizeClimb(JSON.parse(lsGet(CLIMB_KEY) ?? 'null')); } catch { return newClimbRecord(); } })() };
  send('/me', local ? { migrate: local } : {}, false, (j) => { if (j.ok) { const nid = myId(); if (nid) lsSet(MIG_KEY, nid); } });
}

// 오르기 판 번호(서버가 이 판 시작 시각을 기억해 그럴듯함을 잼) · 높이만 바뀐 것은 모아서 가끔 보냄
const runId = () => Math.random().toString(36).slice(2, 12).padEnd(8, '0');
let run = runId(), runUsed = false, lastH = 0, lastHAt = 0, heldH: number | null = null, hTimer: ReturnType<typeof setTimeout> | null = null;
const H_GAP_MS = 4000;
function sendClimb(e: ClimbEvent) {
  const body: ClimbEvent = { ...e };
  if (heldH !== null && body.height === undefined) body.height = heldH;
  heldH = null; if (hTimer) { clearTimeout(hTimer); hTimer = null; }
  if (body.height !== undefined) { lastH = Math.max(lastH, body.height); lastHAt = Date.now(); }
  runUsed = true;
  send('/me/climb', { run, e: body }, false);
}

if (ONLINE) { loadSrv(); sync(); }

export const rewardStore: RewardStore = {
  get: () => (cur ??= read()),
  recordMatch(m) {
    const { score, ...mi } = m;
    const r = applyMatch(rewardStore.get(), mi, dayKey(new Date()));
    write(r.after);
    if (ONLINE) send('/me/match', { m: { steals: mi.steals, delivers: mi.delivers, golds: mi.golds ?? 0, win: mi.win, score: score ?? [0, 0] } }, true);
    return r;
  },
  buy(id) {
    const n = buyItem(rewardStore.get(), id); if (!n) return false; write(n);
    if (ONLINE) send('/me/buy', { id }, true);
    return true;
  },
  setEquip(slot, id) {
    write(equipItem(rewardStore.get(), slot, id));
    if (ONLINE) send('/me/equip', { slot, id }, true);
  },
  grantPioneer(layer) {
    if (ONLINE) return [];
    const r = grant(rewardStore.get(), layer); if (r.newItems.length || r.state !== cur) write(r.state); return r.newItems;
  },
  recordFish(kind) {
    const F = RULES.reward.fish, d = fishDay(), cap = F.dayCap;
    const want = F.yarn[Math.max(0, Math.min(F.yarn.length - 1, Math.floor(kind) || 0))];
    const n = Math.max(0, Math.min(want, cap - d.yarn));
    fishMem = { day: d.day, yarn: d.yarn + n };
    if (n > 0) {
      const s = rewardStore.get();
      write(sanitize({ ...s, yarn: s.yarn + n, life: { ...s.life, yarnEarned: s.life.yarnEarned + n } }));
      if (!ONLINE) lsSet(FISH_KEY, JSON.stringify(fishMem));
    }
    if (ONLINE) send('/me/fish', { kind: Math.floor(kind) || 0 }, true);
    return { gained: n, today: d.yarn + n, cap };
  },
  fishToday: () => ({ got: fishDay().yarn, cap: RULES.reward.fish.dayCap }),
  recordClimb(e) {
    const r = applyClimb(climbRead(), rewardStore.get(), e, dayKey(new Date()), !ONLINE);
    if (r.state !== rewardStore.get()) write(r.state);
    climbWrite(r.rec);
    if (ONLINE) {
      const onlyH = e.layer === undefined && !e.top && e.gift === undefined;
      if (!onlyH) sendClimb(e);
      else if (e.height !== undefined && e.height > lastH + 1) {
        heldH = Math.max(heldH ?? 0, e.height);
        const wait = H_GAP_MS - (Date.now() - lastHAt);
        if (wait <= 0) sendClimb({});
        else hTimer ??= setTimeout(() => { hTimer = null; if (heldH !== null) sendClimb({}); }, wait);
      }
    }
    const { state: _s, ...out } = r;
    return out;
  },
  climbRecord() {
    if (ONLINE && runUsed) { run = runId(); runUsed = false; lastH = 0; heldH = null; } // 다시 오르기 = 새 판
    return climbRead();
  },
  on(f) { subs.add(f); return () => subs.delete(f); },
  onItems(f) { itemSubs.add(f); return () => itemSubs.delete(f); },
};

/** 새 층 개척자 기념품(혼자 모드 시험 주소에서만 의미 있음) */
export const grantPioneer = (layer: number) => rewardStore.grantPioneer(layer);

/** 시험용(혼자 모드): 저장 지우기(?closet=1&reset=1) · 털실·누적 채우기(&rich=1) · 갖고 입기(&wear=tail_stripe,ear_crown). 온라인이면 화면만 바뀌고 서버 값이 다시 덮음 */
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

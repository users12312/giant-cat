// 보상(꾸미기만, 힘 없음): 털실 식 · 꾸미기 물건 목록 · 사기·입기·누적 문턱·개척자 기념품. 순수 계산(저장 안 함, 화면 없음).
// 설계 docs/꼬리잡기-설계.md 0·5장. 숫자는 rules.ts reward 한 곳.
// TODO server: 지금은 폰(src/ui/rewardStore.ts → localStorage)이 이 함수를 불러 스스로 셈한다 = 고칠 수 있는 임시 시제품.
//   서버를 붙이면 판 결과(뺏기·갖다 줌·황금·승패)를 서버가 알고 있으니 서버가 applyMatch 를 돌려 RewardState 를 D1 에 저장하고,
//   폰은 받은 값만 보여 준다(CLAUDE.md "숫자는 서버가 계산"). 사기·입기(buy·equip)도 서버 메시지로 바꾼다. 이 파일은 그대로 같이 쓴다.
import { RULES } from './rules';

const R = RULES.reward;
/** 칸 목록(옷장 칸 순서). 새 칸 = 여기와 SLOT_KO 에 한 줄. 몸에 입는 칸(WEAR_SLOTS)은 src/miner/cat2Cos.ts 가 3D 로 붙임, 배지는 이름 옆 */
export const SLOTS = ['tail', 'ear', 'neck', 'back', 'badge'] as const;
export type Slot = typeof SLOTS[number];
export const WEAR_SLOTS = ['tail', 'ear', 'neck', 'back'] as const;
export type WearSlot = typeof WEAR_SLOTS[number];
export type StatKey = 'matches' | 'wins' | 'steals' | 'delivers' | 'golds' | 'yarnEarned';
export type ItemId =
  | 'tail_stripe' | 'tail_fluff' | 'tail_ribbon' | 'tail_star'
  | 'ear_flower' | 'ear_bow' | 'ear_crown' | 'ear_pioneer'
  | 'neck_bowtie' | 'neck_bell' | 'back_pack'
  | 'badge_sprout' | 'badge_hunter' | 'badge_boss' | 'badge_legend';

/** 어떻게 여나: 털실로 사기 · 누적 문턱 · 처음부터 · 새 층 개척자 */
export type How = { k: 'yarn'; price: number } | { k: 'mile'; stat: StatKey; at: number } | { k: 'free' } | { k: 'pioneer' };
export interface RewardItem { id: ItemId; slot: Slot; name: string; how: How; line: string }

const price = (id: keyof typeof R.price): How => ({ k: 'yarn', price: R.price[id] });
const mile = (id: keyof typeof R.mile): How => ({ k: 'mile', stat: R.mile[id].stat as StatKey, at: R.mile[id].at });

/** 물건 15개(꼬리 4 · 귀 4 · 목 2 · 등 1 · 배지 4). 순서 = 옷장에 보이는 순서. 새 물건 = 한 줄 + ItemId + (3D 면) cat2Cos.ts NODE·placeOf + rules.reward.price */
export const ITEMS: readonly RewardItem[] = [
  { id: 'tail_stripe', slot: 'tail', name: '줄무늬', how: price('tail_stripe'), line: '진한 줄 세 개' },
  { id: 'tail_fluff', slot: 'tail', name: '솜털 끝', how: price('tail_fluff'), line: '꼬리 끝이 몽실몽실' },
  { id: 'tail_ribbon', slot: 'tail', name: '꼬리 리본', how: price('tail_ribbon'), line: '꼬리에 분홍 리본' },
  { id: 'tail_star', slot: 'tail', name: '별빛 끝', how: mile('tail_star'), line: '꼬리 끝에 은은한 별' },
  { id: 'ear_flower', slot: 'ear', name: '꽃 한 송이', how: price('ear_flower'), line: '왼쪽 귀에 꽃' },
  { id: 'ear_bow', slot: 'ear', name: '귀 리본', how: price('ear_bow'), line: '오른쪽 귀에 리본' },
  { id: 'ear_crown', slot: 'ear', name: '작은 왕관', how: mile('ear_crown'), line: '귀 사이에 금빛 왕관' },
  { id: 'ear_pioneer', slot: 'ear', name: '개척자 깃발', how: { k: 'pioneer' }, line: '새 층이 열릴 때 함께한 기념' },
  { id: 'neck_bowtie', slot: 'neck', name: '나비넥타이', how: price('neck_bowtie'), line: '목에 파란 나비넥타이' },
  { id: 'neck_bell', slot: 'neck', name: '방울 목걸이', how: price('neck_bell'), line: '빨간 띠에 금방울' },
  { id: 'back_pack', slot: 'back', name: '작은 배낭', how: price('back_pack'), line: '등에 하늘색 배낭' },
  { id: 'badge_sprout', slot: 'badge', name: '새싹', how: { k: 'free' }, line: '처음 온 고양이' },
  { id: 'badge_hunter', slot: 'badge', name: '꼬리 사냥꾼', how: mile('badge_hunter'), line: '꼬리를 많이 뺏은 고양이' },
  { id: 'badge_boss', slot: 'badge', name: '골목 대장', how: mile('badge_boss'), line: '판을 많이 한 고양이' },
  { id: 'badge_legend', slot: 'badge', name: '전설의 꼬리', how: mile('badge_legend'), line: '털실을 아주 많이 모은 고양이' },
];
export const itemOf = (id: string) => ITEMS.find((i) => i.id === id) ?? null;
export const STAT_KO: Record<StatKey, string> = { matches: '판', wins: '이긴 판', steals: '뺏은 꼬리', delivers: '갖다 준 꼬리', golds: '황금 꼬리', yarnEarned: '모은 털실' };
export const SLOT_KO: Record<Slot, string> = { tail: '꼬리', ear: '귀', neck: '목', back: '등', badge: '배지' };

export interface Lifetime { matches: number; wins: number; steals: number; delivers: number; golds: number; yarnEarned: number; bestSteals: number }
export interface RewardState {
  v: 1;
  yarn: number; // 지금 가진 털실(쓰면 줄어듦)
  life: Lifetime; // 누적(줄지 않음)
  owned: ItemId[];
  equip: Record<Slot, ItemId | null>; // 칸마다 입은 것(배지는 늘 하나, 없으면 새싹)
  lastDay: string; // 마지막으로 판을 한 날(YYYY-MM-DD, 한국 시각 4시 기준) — 그날 첫 판 덤
  pioneer: number[]; // 개척자로 함께한 층 번호
}
/** 판 하나에서 내가 한 것(꼬리 뺏기 결과에서). win: true 이김 · false 짐 · null 비김 */
export interface MatchIn { steals: number; delivers: number; golds?: number; win: boolean | null }
export interface YarnPart { label: string; n: number }
export interface MatchReward { gained: number; parts: YarnPart[]; newItems: ItemId[]; before: RewardState; after: RewardState }

const emptyEquip = () => Object.fromEntries(SLOTS.map((k) => [k, k === 'badge' ? 'badge_sprout' : null])) as Record<Slot, ItemId | null>;

export function newState(): RewardState {
  return {
    v: 1, yarn: 0, life: { matches: 0, wins: 0, steals: 0, delivers: 0, golds: 0, yarnEarned: 0, bestSteals: 0 },
    owned: ['badge_sprout'], equip: emptyEquip(), lastDay: '', pioneer: [],
  };
}

const int = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);
/** 저장된 값(믿지 않음)을 모양에 맞게 고침. 모르는 물건·이상한 숫자는 버림 */
export function sanitize(raw: unknown): RewardState {
  const s = newState();
  if (!raw || typeof raw !== 'object') return s;
  const o = raw as Partial<RewardState>;
  s.yarn = int(o.yarn);
  const l = (o.life ?? {}) as Partial<Lifetime>;
  for (const k of Object.keys(s.life) as (keyof Lifetime)[]) s.life[k] = int(l[k]);
  const ids = new Set(ITEMS.map((i) => i.id as string));
  if (Array.isArray(o.owned)) for (const id of o.owned) if (ids.has(id) && !s.owned.includes(id)) s.owned.push(id);
  if (Array.isArray(o.pioneer)) s.pioneer = o.pioneer.map(int).filter((n, i, a) => n > 0 && a.indexOf(n) === i);
  if (typeof o.lastDay === 'string' && /^\d{4}-\d\d-\d\d$/.test(o.lastDay)) s.lastDay = o.lastDay;
  const e = (o.equip ?? {}) as Partial<RewardState['equip']>;
  for (const slot of SLOTS) {
    const id = e[slot]; const it = id ? itemOf(id) : null;
    s.equip[slot] = it && it.slot === slot && s.owned.includes(it.id) ? it.id : slot === 'badge' ? 'badge_sprout' : null;
  }
  return unlockMiles(s).state;
}

const clone = (s: RewardState): RewardState => ({ ...s, life: { ...s.life }, owned: [...s.owned], equip: { ...s.equip }, pioneer: [...s.pioneer] });

/** 판 하나의 털실(식은 rules.reward.yarn). 순수 */
export function yarnFor(m: MatchIn, firstToday: boolean): { total: number; parts: YarnPart[] } {
  const y = R.yarn, parts: YarnPart[] = [{ label: '참여', n: y.base }];
  const st = int(m.steals), de = int(m.delivers), go = Math.min(int(m.golds), de);
  if (st) parts.push({ label: `뺏은 꼬리 ${st}`, n: st * y.steal });
  if (de) parts.push({ label: `갖다 준 꼬리 ${de}`, n: de * y.deliver });
  if (go) parts.push({ label: `황금 꼬리 ${go}`, n: go * y.gold });
  if (m.win === true) parts.push({ label: '이김', n: y.win });
  else if (m.win === null) parts.push({ label: '비김', n: y.draw });
  if (firstToday) parts.push({ label: '오늘 첫 판', n: y.firstOfDay });
  const sum = parts.reduce((a, p) => a + p.n, 0);
  return { total: Math.min(y.max, sum), parts };
}

/** 누적 문턱을 넘은 물건을 연다(새로 열린 것 목록) */
function unlockMiles(s: RewardState): { state: RewardState; opened: ItemId[] } {
  const opened: ItemId[] = [];
  for (const it of ITEMS) if (it.how.k === 'mile' && !s.owned.includes(it.id) && s.life[it.how.stat as keyof Lifetime] >= it.how.at) { s.owned.push(it.id); opened.push(it.id); }
  return { state: s, opened };
}

/** 판 하나 반영: 털실 + 누적 + 문턱 열기. day = 오늘(YYYY-MM-DD, dayKey) */
export function applyMatch(before: RewardState, m: MatchIn, day: string): MatchReward {
  const s = clone(before);
  const first = s.lastDay !== day;
  const { total, parts } = yarnFor(m, first);
  s.lastDay = day; s.yarn += total;
  const L = s.life;
  L.matches++; if (m.win === true) L.wins++;
  L.steals += int(m.steals); L.delivers += int(m.delivers); L.golds += Math.min(int(m.golds), int(m.delivers));
  L.yarnEarned += total; L.bestSteals = Math.max(L.bestSteals, int(m.steals));
  const { opened } = unlockMiles(s);
  return { gained: total, parts, newItems: opened, before, after: s };
}

/** 털실로 사기. 못 사면 null(이미 있음·털실 모자람·파는 물건 아님) */
export function buy(s: RewardState, id: ItemId): RewardState | null {
  const it = itemOf(id);
  if (!it || it.how.k !== 'yarn' || s.owned.includes(id) || s.yarn < it.how.price) return null;
  const n = clone(s); n.yarn -= it.how.price; n.owned.push(id); n.equip[it.slot] = id; // 사면 바로 입음
  return n;
}

/** 입기(가진 것만) / 벗기(id = null). 배지는 벗으면 새싹으로 */
export function equip(s: RewardState, slot: Slot, id: ItemId | null): RewardState {
  const n = clone(s);
  if (id === null) { n.equip[slot] = slot === 'badge' ? 'badge_sprout' : null; return n; }
  const it = itemOf(id);
  if (it && it.slot === slot && s.owned.includes(id)) n.equip[slot] = id;
  return n;
}

/** 새 층이 열렸을 때 보탠 사람에게 개척자 기념품(같은 층은 한 번만). 지금은 껍데기: 서버가 층 열림을 알려 줄 때 부른다 */
export function grantPioneer(s: RewardState, layer: number): { state: RewardState; newItems: ItemId[] } {
  layer = int(layer);
  if (layer < 1 || s.pioneer.includes(layer)) return { state: s, newItems: [] };
  const n = clone(s); n.pioneer.push(layer);
  const fresh = !n.owned.includes('ear_pioneer');
  if (fresh) n.owned.push('ear_pioneer');
  return { state: n, newItems: fresh ? ['ear_pioneer'] : [] };
}

export interface Goal { item: RewardItem; have: number; need: number; frac: number; unit: string }
/** 다음에 열릴 것(가장 가까운 것 하나: 살 수 있는 값 또는 누적 문턱). 다 가졌으면 null */
export function nextGoal(s: RewardState): Goal | null {
  let best: Goal | null = null;
  for (const it of ITEMS) {
    if (s.owned.includes(it.id)) continue;
    let g: Goal | null = null;
    if (it.how.k === 'yarn') g = { item: it, have: s.yarn, need: it.how.price, frac: s.yarn / it.how.price, unit: '털실' };
    else if (it.how.k === 'mile') { const h = s.life[it.how.stat as keyof Lifetime]; g = { item: it, have: h, need: it.how.at, frac: h / it.how.at, unit: STAT_KO[it.how.stat] }; }
    if (g && (!best || Math.min(1, g.frac) > Math.min(1, best.frac) || (g.frac >= 1 && best.frac >= 1 && g.need < best.need))) best = g;
  }
  if (best) best.frac = Math.min(1, best.frac);
  return best;
}

/** 물건 하나를 어떻게 여는지 한 줄(옷장 카드 아래) */
export function howText(it: RewardItem): string {
  const h = it.how;
  return h.k === 'yarn' ? `털실 ${h.price}` : h.k === 'mile' ? `${STAT_KO[h.stat]} ${h.at}` : h.k === 'free' ? '처음부터' : '새 층 개척자';
}

/** 한국 시각 4시 기준 날짜(YYYY-MM-DD). shared/coat.ts gameDayKst 와 같은 기준 */
export function dayKey(now: Date): string {
  return new Date(now.getTime() + 9 * 3600e3 - 4 * 3600e3).toISOString().slice(0, 10);
}

// 보상 저장 창구(작은 약속 하나): 지금은 이 브라우저의 localStorage 에만. 계산은 shared/reward.ts(순수).
// TODO server: 이 파일만 바꾸면 된다. 서버가 붙으면 ① recordMatch 는 서버가 판 결과로 셈한 MatchReward 를 받아 보여 주기만,
//   ② buy·setEquip 은 서버 메시지 → 답으로 온 상태로 바꿈, ③ load 는 서버 값을 먼저(브라우저 값은 처음 한 번 옮기기용).
//   지금 값은 폰이 스스로 셈해서 고칠 수 있다(시제품이라 괜찮음: 힘을 주지 않는 꾸미기뿐). 브라우저 기록을 지우면 사라진다.
import {
  applyMatch, itemOf, buy as buyItem, equip as equipItem, grantPioneer as grant, sanitize, dayKey,
  type RewardState, type MatchIn, type MatchReward, type ItemId, type Slot,
} from '../../shared/reward';

const KEY = 'gc-reward-v1';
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
  /** 바뀔 때마다 부름. 돌려준 함수로 끊음 */
  on(f: (s: RewardState) => void): () => void;
}

export const rewardStore: RewardStore = {
  get: () => (cur ??= read()),
  recordMatch(m) { const r = applyMatch(rewardStore.get(), m, dayKey(new Date())); write(r.after); return r; },
  buy(id) { const n = buyItem(rewardStore.get(), id); if (!n) return false; write(n); return true; },
  setEquip(slot, id) { write(equipItem(rewardStore.get(), slot, id)); },
  grantPioneer(layer) { const r = grant(rewardStore.get(), layer); if (r.newItems.length || r.state !== cur) write(r.state); return r.newItems; },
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

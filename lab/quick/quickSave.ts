// 빠른 판 저장(이 브라우저 localStorage 하나): 동전 · 능력 셋 단계 · 능력마다 집중 게이지 · 최고 기록 · 전 판 · 판 수.
// 저장이 막혀도(사생활 창 등) 게임은 그대로(try/catch, 메모리에만). 읽은 값이 망가졌거나 너무 크면 처음부터.
// 강화 셈(값·확률·성공/실패·떨어짐)도 여기: 숫자는 shared/rules/quick.ts.
import { RULES } from '../../shared/rules';

const QR = RULES.quick;
export type Ability = 'paw' | 'shock' | 'size';
export const ABILITIES: readonly Ability[] = ['paw', 'shock', 'size'];
export interface QuickSave {
  v: 1; coins: number; lv: Record<Ability, number>; pity: Record<Ability, number>;
  best: number; last: number; rounds: number; firstDone: boolean;
}

const fresh = (): QuickSave => ({ v: 1, coins: 0, lv: { paw: 0, shock: 0, size: 0 }, pity: { paw: 0, shock: 0, size: 0 }, best: 0, last: -1, rounds: 0, firstDone: false });
const int = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** 읽은 글을 검사: 모양·범위가 하나라도 틀리면 null(→ 처음부터) */
export function parseSave(raw: string | null): QuickSave | null {
  if (!raw || raw.length > QR.save.maxBytes) return null;
  try {
    const o = JSON.parse(raw) as Partial<QuickSave>;
    if (!o || o.v !== 1 || !int(o.coins, 0, QR.save.maxCoins) || !int(o.best, 0, QR.save.maxCoins) || !int(o.last, -1, QR.save.maxCoins) || !int(o.rounds, 0, 1e7)) return null;
    if (!o.lv || !o.pity || typeof o.firstDone !== 'boolean') return null;
    for (const a of ABILITIES) if (!int(o.lv[a], 0, QR.maxLv) || !int(o.pity[a], 0, 100)) return null;
    return { v: 1, coins: o.coins!, lv: { paw: o.lv.paw, shock: o.lv.shock, size: o.lv.size }, pity: { paw: o.pity.paw, shock: o.pity.shock, size: o.pity.size },
      best: o.best!, last: o.last!, rounds: o.rounds!, firstDone: o.firstDone };
  } catch { return null; }
}

let cur: QuickSave | null = null;
/** 지금 저장(처음 부르면 읽음) */
export function load(): QuickSave {
  if (cur) return cur;
  let raw: string | null = null;
  try { raw = localStorage.getItem(QR.save.key); } catch { /* 저장 막힘 */ }
  cur = parseSave(raw) ?? fresh();
  return cur;
}
export function save() {
  if (!cur) return;
  try { localStorage.setItem(QR.save.key, JSON.stringify(cur)); } catch { /* 저장 막힘: 메모리에만 */ }
}
/** 시험·처음부터: 지우고 새로 */
export function resetSave() { cur = fresh(); save(); return cur; }

// ---- 강화 셈 ----
export const costOf = (lv: number) => Math.round(QR.cost.base * Math.pow(QR.cost.grow, lv));
export const safeCostOf = (lv: number) => costOf(lv) * QR.cost.safeMul;
/** 도전 성공 확률(%) = 표 + 집중 게이지(100 넘지 않게) */
export const chanceOf = (lv: number, pity: number) => Math.min(100, (QR.chance[Math.min(lv, QR.chance.length - 1)] ?? 35) + pity);
/** 실패하면 한 단계 떨어지나(설정 dropOnFail · +dropFrom 부터) */
export const dropsAt = (lv: number) => QR.dropOnFail && lv >= QR.dropFrom;

export type UpResult = { ok: boolean; from: number; to: number; chance: number; cost: number; safe: boolean } | { ok: false; reason: 'max' | 'coins' };
/** 강화 한 번: 동전을 쓰고 확률로 성공(roll = 0~1, 기본 Math.random) · 저장까지 */
export function upgrade(a: Ability, safe: boolean, roll = Math.random()): UpResult {
  const s = load(), lv = s.lv[a];
  if (lv >= QR.maxLv) return { ok: false, reason: 'max' };
  const cost = safe ? safeCostOf(lv) : costOf(lv);
  if (s.coins < cost) return { ok: false, reason: 'coins' };
  const chance = safe ? 100 : chanceOf(lv, s.pity[a]);
  s.coins -= cost;
  const ok = roll * 100 < chance;
  if (ok) { s.lv[a] = lv + 1; s.pity[a] = 0; } else {
    s.pity[a] = Math.min(100, s.pity[a] + QR.pity);
    if (dropsAt(lv)) s.lv[a] = lv - 1;
  }
  save();
  return { ok, from: lv, to: s.lv[a], chance, cost, safe };
}
/** 판 끝: 동전 넣고 기록 → { best 갱신?, 전 판 } */
export function addRound(coins: number) {
  const s = load(), prev = s.last, newBest = coins > s.best;
  s.coins = Math.min(QR.save.maxCoins, s.coins + coins);
  if (newBest) s.best = coins;
  s.last = coins; s.rounds++; s.firstDone = true;
  save();
  return { prev, newBest, best: s.best };
}

// ---- 능력 → 놀이 숫자 ----
/** 몸 크기 단계 → 무대: house(거실) · market(시장 어른) · bigcat(시장 빅캣) */
export const stageOfSize = (lv: number) => (lv >= QR.stage.bigcat ? 'bigcat' : lv >= QR.stage.market ? 'market' : 'house');
export type QuickStage = ReturnType<typeof stageOfSize>;
/** 거실 시작 배율 */
export const houseScaleOf = (lv: number) => QR.size[Math.min(lv, QR.size.length - 1)];
export const pawPushOf = (lv: number) => 1 + QR.paw.push * lv;
export const pawBumpOf = (lv: number) => 1 + QR.paw.bump * lv;
export const heavierOf = (lv: number) => QR.paw.heavier.filter((h) => lv >= h).length;
/** 쿵 범위: 몸길이 몇 배(0 = 없음) */
export const shockOf = (lv: number) => (lv <= 0 ? 0 : QR.shock.base + QR.shock.per * lv);

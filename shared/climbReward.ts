// 오르기 보상 계산(순수, 저장 안 함): 높이 기록·층 처음 도착·귀끝·옆길 선물 → 털실. 폰 혼자 모드(src/ui/rewardStore.ts)와 서버(server/src/progress.ts)가 같이 쓴다.
// 숫자는 RULES.climb.reward. 개척자 깃발: 혼자 모드는 귀끝 처음에 바로 주고(pioneerOnTop), 서버는 시즌마다 먼저 닿은 N명에게만 따로 준다.
import { RULES } from './rules';
import { grantPioneer, sanitize, type ItemId, type RewardState } from './reward';

/** height = 지금 높이(최고 기록 갱신) · layer = 처음 닿은 층 번호 · top = 귀끝 도착(time = 걸린 초) · gift = 옆길 선물 털실 번호(하루 한 번씩) */
export interface ClimbEvent { height?: number; layer?: number; top?: boolean; time?: number; gift?: number }
export interface ClimbRecord { best: number; layers: number[]; tops: number; topDay: string; bestTime: number; giftDay: string; gifts: number[] }
export interface ClimbReward { gained: number; newItems: ItemId[]; newBest: boolean; first: boolean; rec: ClimbRecord }

export const newClimbRecord = (): ClimbRecord => ({ best: 0, layers: [], tops: 0, topDay: '', bestTime: 0, giftDay: '', gifts: [] });

/** 저장된 값(믿지 않음)을 모양에 맞게. best·tops 상한은 부르는 쪽이 정함 */
export function sanitizeClimb(raw: unknown, bestMax = 200, topsMax = Infinity): ClimbRecord {
  const z = newClimbRecord();
  const o = raw as Partial<ClimbRecord> | null;
  if (!o || typeof o !== 'object') return z;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  z.best = Math.min(bestMax, n(o.best)); z.tops = Math.min(topsMax, Math.floor(n(o.tops))); z.bestTime = n(o.bestTime);
  z.topDay = typeof o.topDay === 'string' ? o.topDay.slice(0, 12) : '';
  z.giftDay = typeof o.giftDay === 'string' ? o.giftDay.slice(0, 12) : '';
  if (Array.isArray(o.gifts)) z.gifts = o.gifts.filter((v, i, a) => Number.isInteger(v) && v >= 0 && v < 999 && a.indexOf(v) === i).slice(0, 20);
  if (Array.isArray(o.layers)) z.layers = o.layers.filter((v, i, a) => Number.isInteger(v) && v >= 1 && v <= 5 && a.indexOf(v) === i);
  return z;
}

/** 오르기 한 사건 반영. day = dayKey(오늘). 털실이 생기면 state 도 바뀐 것을 돌려줌 */
export function applyClimb(recIn: ClimbRecord, stIn: RewardState, e: ClimbEvent, day: string, pioneerOnTop: boolean): ClimbReward & { state: RewardState } {
  const R = RULES.climb.reward, rec: ClimbRecord = { ...recIn, layers: [...recIn.layers], gifts: [...recIn.gifts] };
  let gained = 0, newBest = false, first = false, newItems: ItemId[] = [];
  if (e.height !== undefined && e.height > rec.best + 0.05) { newBest = rec.best > 0; rec.best = Math.min(200, e.height); }
  if (e.layer && !rec.layers.includes(e.layer)) { rec.layers.push(e.layer); gained += R.layer[e.layer - 1] ?? 0; first = true; }
  if (e.gift !== undefined) { // 옆길 선물: 하루에 선물마다 한 번
    if (rec.giftDay !== day) { rec.giftDay = day; rec.gifts = []; }
    if (!rec.gifts.includes(e.gift)) { rec.gifts.push(e.gift); gained += R.gift; }
  }
  if (e.top) {
    first = rec.tops === 0;
    if (first) gained += R.top; else if (rec.topDay !== day) gained += R.topAgain;
    rec.tops++; rec.topDay = day;
    if (e.time && (!rec.bestTime || e.time < rec.bestTime)) rec.bestTime = e.time;
  }
  let st = stIn;
  if (pioneerOnTop && e.top && first) { const g = grantPioneer(st, 5); st = g.state; newItems = g.newItems; } // 귀끝(5층 꼭대기) 처음 = 개척자 깃발
  if (gained > 0 || newItems.length) st = sanitize({ ...st, yarn: st.yarn + gained, life: { ...st.life, yarnEarned: st.life.yarnEarned + gained } });
  return { gained, newItems, newBest, first, rec, state: st };
}

// 방(room.ts)이 쓰는 행동 처리 중 지갑만 만지는 것들(500줄 제한 때문에 분리). 성공이면 null, 안 되면 이유를 돌려준다.
import { RULES, pickaxeSpec, pickaxeUpgradeCost } from '../../shared/rules';
import { MAP_POINTS } from '../../shared/mapPoints';
import type { NoReason, Wallet } from '../../shared/protocol';
import { nearSpot, nearOre } from './roomCheck';
import { feverHit, feverOn, feverSwingMul, feverWire, type FeverState } from '../../shared/fever';
import { oreGain, oreRespawnSec } from '../../shared/vein';

const T = RULES.town;

interface Who { x: number; z: number; w: Wallet; dirty: boolean }

/** 츄르 사기: want 0 이면 살 수 있는 만큼 */
export function buyChuru(a: Who, want: number): NoReason | null {
  if (!nearSpot(a.x, a.z, MAP_POINTS.snackShop)) return 'far';
  const afford = Math.floor(a.w.ore / T.churuPrice);
  const room = T.walletMax.churu - a.w.churu;
  const n = Math.min(want === 0 ? afford : want, afford, room);
  if (n <= 0) return room <= 0 ? 'max' : 'poor';
  a.w.ore -= n * T.churuPrice;
  a.w.churu += n;
  a.dirty = true;
  return null;
}

/** 곡괭이 올리기 */
export function upgradePick(a: Who): NoReason | null {
  if (!nearSpot(a.x, a.z, MAP_POINTS.pickaxeShop)) return 'far';
  const cost = pickaxeUpgradeCost(a.w.pick); // rules.pickaxe 표. 최대 단계면 null
  if (!cost) return 'max';
  if (a.w.fur < cost.fur || a.w.ore < cost.ore) return 'poor';
  a.w.fur -= cost.fur;
  a.w.ore -= cost.ore;
  a.w.pick = pickaxeSpec(a.w.pick).level + 1;
  a.dirty = true;
  return null;
}

interface OreLike { hp: number; back: number }
interface Miner { x: number; z: number; w: Wallet; hitAt: number; dirty: boolean; furMin: number; furCnt: number; fv: FeverState }

/**
 * 광석 치기. no = 안 됨 이유 · hp = 아직 안 깨짐(남은 체력) · got/back = 깨짐(받은 값 · 다시 생기는 시각) · fv = 신바람 게이지(응답에 실음).
 * vein = 이 광석이 지금 반짝 광맥인가(값 ×5, 금방 다시 생김). 치는 간격 검사는 신바람일 때만 절반까지 허용
 */
export function mineHit(ores: OreLike[], a: Miner, i: number, now: number, vein: boolean): { no?: NoReason; hp?: number; got?: number; back?: number; fv?: { g: number; fe?: number } } {
  const ore = ores[i];
  if (!ore) return {};
  const pk = pickaxeSpec(a.w.pick);
  if (now - a.hitAt < pk.swingSec * feverSwingMul(a.fv, now) * RULES.net.cooldownSlack * 1000) return {}; // 이보다 빠른 치기는 조용히 무시
  if (ore.back > now) return { no: 'gone' };
  if (ore.back !== 0) { ore.back = 0; ore.hp = T.ore.hp[MAP_POINTS.ores[i]]; } // 다시 생김
  if (!nearOre(a.x, a.z, i)) return { no: 'far' };
  a.hitAt = now;
  feverHit(a.fv, now);
  const fv = feverWire(a.fv, now);
  ore.hp -= pk.power;
  if (ore.hp > 0) return { hp: ore.hp, fv };
  const got = oreGain(MAP_POINTS.ores[i], pk.power, vein, feverOn(a.fv, now));
  a.w.ore = Math.min(T.walletMax.ore, a.w.ore + got);
  a.dirty = true;
  ore.hp = 0;
  ore.back = now + oreRespawnSec(vein) * 1000;
  return { got, back: ore.back, fv };
}

/** 털 줍기(성공하면 털 목록에서 지움) */
export function pickFur(furs: Map<number, { x: number; z: number }>, a: Miner, id: number, now: number): NoReason | null {
  const f = furs.get(id);
  if (!f) return 'gone'; // 먼저 주운 사람이 있음
  if (Math.hypot(a.x - f.x, a.z - f.z) > T.fur.pickReach + RULES.net.reachSlack) return 'far';
  if (now - a.furMin > 60_000) { a.furMin = now; a.furCnt = 0; }
  if (a.furCnt >= T.fur.maxPicksPerMin || a.w.fur >= T.walletMax.fur) return 'max';
  a.furCnt++;
  furs.delete(id);
  a.w.fur++;
  a.dirty = true;
  return null;
}

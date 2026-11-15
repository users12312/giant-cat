// 진상품 사기 · 조공 · 곡괭이 올리기. mapLab 의 기본 행동(F·스페이스·클릭·행동 단추)과 행동 카드(mapPanel) 단추가 같이 쓴다.
// 혼자 모드: 여기서 계산(값은 shared/rules.ts town·pickaxe). 온라인: 서버에 "하려고 한다"만 보낸다(된 양은 서버 지갑이 알려 줌).
import type * as THREE from 'three';
import { RULES, pickaxeSpec, pickaxeUpgradeCost } from '../shared/rules';
import type { Miner } from '../src/miner/miner';
import type { LabStats, Online } from './mapOnline';

const T = RULES.town;

/** 츄르 snacks 개를 가졌을 때 n 개 바치기(0 = 한 번에 바칠 수 있는 만큼)가 실제로 몇 개인가 */
export function tributeCount(snacks: number, n: number): number {
  return Math.max(0, Math.min(snacks, n === 0 ? T.tributeMax : n, T.tributeMax));
}

export interface ShopCtx {
  st: LabStats;
  me: Miner;
  pos: THREE.Vector3;
  online(): Online | null;
  toast(s: string): void;
  throwSnack(from: THREE.Vector3, mine: boolean): void;
  /** 혼자 모드 조공 연출(지갑 츄르 칸 → 내 광부). 온라인은 서버 'fed' 를 받은 mapOnline 이 부름 */
  paid?(n: number): void;
  /** 집사 정장을 입었나(조공은 정장만, mapOutfit) */
  suit(): boolean;
  /** 정장 없이 조공하려 함: 알림 + 옷장 화살표 */
  needSuit(): void;
}
export interface MapShop {
  /** 츄르 n 개 사기(0 = 살 수 있는 만큼) */
  buy(n: number): void;
  /** 츄르 n 개 바치기(0 = 한 번에 바칠 수 있는 만큼, 최대 town.tributeMax) */
  tribute(n: number): void;
  upgrade(): void;
  /** 혼자 모드에서 오늘 바친 츄르(온라인은 서버 값 online.view().todayFed) */
  readonly fed: number;
}

export function createMapShop(c: ShopCtx): MapShop {
  const st = c.st;
  let fed = 0;
  return {
    buy(want) {
      const on = c.online();
      if (on) { on.buy(want); return; } // 몇 개 샀는지는 서버가 지갑으로 알려 준다
      const afford = Math.floor(st.coins / T.churuPrice), room = T.walletMax.churu - st.snacks;
      const n = Math.min(want === 0 ? afford : want, afford, room);
      if (n > 0) { st.coins -= n * T.churuPrice; st.snacks += n; c.me.hop(); c.toast(`츄르 ${n}개 샀다`); }
      else c.toast(room <= 0 ? '츄르가 가득 찼어요' : `광석이 모자라요 (츄르 1개 = 광석 ${T.churuPrice})`);
    },
    tribute(want) {
      if (!c.suit()) { c.needSuit(); return; } // 정장이어야 조공(온라인은 서버도 확인)
      const n = tributeCount(st.snacks, want);
      if (n <= 0) { c.toast('바칠 츄르가 없어요'); return; }
      const on = c.online();
      if (on) { on.tribute(n); on.noteTribute(); c.me.toss(); return; } // 날아가는 츄르는 서버가 "누가 바쳤다(fed)"고 알려 줄 때 보인다
      st.snacks -= n; fed += n; c.paid?.(n);
      c.me.toss(() => { for (let i = 0; i < n; i++) setTimeout(() => c.throwSnack(c.pos, true), i * 70); }); // 손이 앞으로 나오는 순간 날림
    },
    upgrade() {
      const on = c.online();
      if (on) { on.upgrade(); return; } // 털·광석이 되는지는 서버가 정한다
      const cost = pickaxeUpgradeCost(st.pick); // 다음 단계에 필요한 털·광석 (최대 단계면 null)
      if (!cost) { c.toast(`곡괭이가 최고 단계(${RULES.pickaxe.maxLevel}단계)예요`); return; }
      if (st.fur >= cost.fur && st.coins >= cost.ore) {
        st.fur -= cost.fur; st.coins -= cost.ore; st.pick++;
        c.me.setPickTier(pickaxeSpec(st.pick).headTier); c.me.hop(); c.toast(`곡괭이 ${st.pick}단계!`);
      } else c.toast(`필요: 냥님 털 ${cost.fur} · 광석 ${cost.ore}`);
    },
    get fed() { return fed; },
  };
}

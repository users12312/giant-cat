// 화면 UI 연결: 지갑 줄·냥님 서랍(src/ui/statusBar) · 행동 시트(src/ui/actionPanel) · 큰 행동 단추(src/ui/actButton) · 광석 머리 위 고리(src/ui/oreTag).
// 주 단추 하나: 시트의 주 단추(primary) = 폰 큰 행동 단추(같은 글자·상태). 광석 앞에서는 시트 없이 큰 단추만 '캐기'.
// mapLab 은 createMapPanel 한 번 + 매 프레임 update 한 줄만 한다. 여기서는 지갑·냥님 값을 "보이는 글자"로 바꾸기만 하고,
// 사고팔기 계산은 mapShop(혼자) / 서버(온라인)가 한다. 숫자는 shared/rules.ts(town·pickaxe·ui).
import * as THREE from 'three';
import { RULES, pickaxeSpec, pickaxeUpgradeCost } from '../shared/rules';
import { GROWTH, type CatGrowthState } from '../shared/growth';
import { createActionPanel, type PanelButton, type PanelView } from '../src/ui/actionPanel';
import { createStatusBar } from '../src/ui/statusBar';
import { createOreTag } from '../src/ui/oreTag';
import { createActButton, type ActView } from '../src/ui/actButton';
import { GC_ICONS } from '../src/ui/icons';
import { ORE_VALUE, oreHp, type OreType, type Zone } from './mapWorld';
import type { MineArea } from './mapMine';
import type { LabStats, Online } from './mapOnline';
import { tributeCount, type MapShop } from './mapShop';
import { SUIT_TEXT, type MapOutfit } from './mapOutfit';

const T = RULES.town;
const ORE_NAME: Record<OreType, string> = { stone: '돌', copper: '구리', gold: '금', diamond: '다이아' };
const SIDE_KEYS = ['Z', 'X', 'C']; // 기본 단추(F) 말고 다른 단추의 PC 글쇠. 감정 숫자키 1~8 과 안 겹친다

export interface PanelCtx {
  /** 화면 덮개(#ui) */
  ui: HTMLElement;
  /** 지갑 줄 자리(#hud) */
  hud: HTMLElement;
  /** 폰 큰 행동 단추(#act) */
  act: HTMLElement;
  st: LabStats;
  shop: MapShop;
  /** 옷(집사 옷장 카드 · 조공 카드의 정장 확인) */
  outfit: MapOutfit;
  area: MineArea;
  online(): Online | null;
  toast(s: string): void;
}
export interface FrameInfo {
  near: Zone | null;
  camera: THREE.Camera;
  /** 화면에 보이는 냥님 크기 */
  size: number;
  growth: CatGrowthState;
  /** 냥님이 먹는 중(조공 카드에 '냠냠') */
  eating: boolean;
  /** ?stats=1 시험 글자(아니면 null) */
  debug: string | null;
  /** 팀 대결 목표 크기(온라인일 때) */
  goal?: number;
  /** 팀 대결: 이번 판에 내가 바친 츄르(있으면 냥님 카드가 '이번 판' 줄로) */
  roundFed?: number;
  /** 광석 값 배율(반짝 광맥 × 신바람). 없으면 1 */
  oreMul?: (index: number) => number;
  /** 광석 번호 → 두 팀이 깎은 양(팀 번호 순, 온라인만). 광석 고리가 두 팀 비율을 팀 색으로 보임 */
  oreShare?: (index: number) => [number, number] | null;
  /** 낚시 단추(나루 끝·낚시 중일 때만, lab/mapFish.ts). 다른 행동 구역이 없을 때 큰 단추가 이것 */
  fish?: ActView | null;
  /** 새 한 바퀴(?loop=2, lab/loop2.ts): 냥님 앞은 시트 없이 큰 단추 [먹이기] 하나, 광석 고리 값은 loop2 식 */
  l2?: { feed: ActView; tag(z: Zone): { hits: number; maxHits: number; value: number } };
}
export interface MapPanel {
  update(f: FrameInfo): void;
  /** 행동 시트가 떠 있나(PC 'F 캐기' 칩은 시트가 없을 때만) */
  readonly open: boolean;
}

/** "광석 3개 더" 같은 짧은 이유 */
const more = (what: string, n: number) => `${what} ${n.toLocaleString('ko-KR')}개 더`;
const perSec = (sec: number) => (1 / sec).toFixed(1);

export function createMapPanel(c: PanelCtx): MapPanel {
  const bar = createStatusBar(c.hud);
  const tag = createOreTag(c.ui);
  const actBtn = createActButton(c.act);
  const panel = createActionPanel(c.ui, (id) => {
    const [what, num] = id.split(':');
    const n = Number(num) || 0;
    if (what === 'buy') c.shop.buy(n);
    else if (what === 'trib') c.shop.tribute(n);
    else if (what === 'up') c.shop.upgrade();
    else if (what === 'wear') c.outfit.change(num === 'butler' ? 'butler' : 'miner');
    else if (what === 'suit') c.outfit.needSuit(); // 정장 없을 때 조공 카드: 옷장 화살표
  }, (why) => c.toast(why));
  const v3 = new THREE.Vector3();

  const fmt = (n: number) => n.toLocaleString('ko-KR');

  function snackView(): PanelView {
    const st = c.st, price = T.churuPrice;
    const room = T.walletMax.churu - st.snacks;
    const afford = Math.max(0, Math.min(Math.floor(st.coins / price), room));
    const full = room <= 0;
    const btn = (n: number, key: string): PanelButton => {
      const off = full || st.coins < n * price;
      return { id: `buy:${n}`, label: `${n}개`, key, sub: `광석 ${n * price}`, off, why: full ? '가득 찼어요' : more('광석', n * price - st.coins) };
    };
    const buttons = RULES.ui.buySteps.map((n, i) => btn(n, SIDE_KEYS[i]));
    buttons.push({ id: 'buy:0', label: '사기', key: 'F', primary: true, sub: `${afford}개`, off: afford < 1, why: full ? '가득 찼어요' : more('광석', price - st.coins) });
    return {
      kind: 'snack', title: '진상품 가게', icon: GC_ICONS.churu,
      have: { icon: GC_ICONS.ore, value: fmt(st.coins), label: '내 광석' },
      note: `츄르 1개 = 광석 ${price}`,
      rows: [],
      buttons,
    };
  }

  function pickView(): PanelView {
    const st = c.st, now = pickaxeSpec(st.pick), cost = pickaxeUpgradeCost(st.pick);
    if (!cost) {
      return {
        kind: 'pickMax', title: '곡괭이 상점', icon: GC_ICONS.pickaxe,
        have: { icon: GC_ICONS.pickaxe, value: `${now.level}단계`, label: '내 곡괭이' },
        rows: [],
        note: `최고 단계예요 · 힘 ${now.power} · 1초에 ${perSec(now.swingSec)}번`,
        buttons: [{ id: 'up', label: '최고', key: 'F', primary: true, off: true, why: '더 못 올려요' }],
      };
    }
    const nx = pickaxeSpec(st.pick + 1);
    const needFur = Math.max(0, cost.fur - st.fur), needOre = Math.max(0, cost.ore - st.coins);
    const why = needFur > 0 ? more('털', needFur) : needOre > 0 ? more('광석', needOre) : '';
    return {
      kind: 'pick', title: '곡괭이 상점', icon: GC_ICONS.pickaxe,
      have: { icon: GC_ICONS.pickaxe, value: `${now.level}단계`, label: '내 곡괭이' },
      note: `${nx.level}단계: 힘 ${now.power} → ${nx.power} · 1초에 ${perSec(now.swingSec)} → ${perSec(nx.swingSec)}번`,
      rows: [
        { icon: GC_ICONS.fur, label: '털', value: `${st.fur}/${cost.fur}`, bar: st.fur / cost.fur, warn: needFur > 0, half: true },
        { icon: GC_ICONS.ore, label: '광석', value: `${st.coins}/${cost.ore}`, bar: st.coins / cost.ore, warn: needOre > 0, half: true },
      ],
      buttons: [{ id: 'up', label: '올리기', key: 'F', primary: true, sub: `${nx.level}단계로`, off: why !== '', why }],
    };
  }

  /** 집사 옷장: F(큰 단추) = 정장 입기, Z = 광부복 */
  function wardrobeView(): PanelView {
    const suit = c.outfit.wear() === 'butler';
    return {
      kind: 'wardrobe', title: '집사 옷장', icon: GC_ICONS.bowtie,
      have: { icon: GC_ICONS.bowtie, value: suit ? '정장' : '광부복', label: '지금 옷' },
      note: suit ? '이제 냥님께 조공할 수 있어요' : '정장을 입어야 냥님께 조공할 수 있어요',
      rows: [],
      buttons: [
        { id: 'wear:miner', label: '광부복', key: SIDE_KEYS[0], off: !suit, why: '입고 있어요' },
        { id: 'wear:butler', label: '정장 입기', key: 'F', primary: true, off: suit, why: '입고 있어요' },
      ],
    };
  }

  function catView(eating: boolean, todayFed: number): PanelView {
    const s = c.st.snacks;
    const have = { icon: GC_ICONS.churu, value: fmt(s), label: '가진 츄르' };
    if (c.outfit.wear() !== 'butler') { // 정장이 아니면 조공 대신 옷장 안내
      return {
        kind: 'catNoSuit', title: '냥님께 조공', icon: GC_ICONS.bowl, have, rows: [],
        note: SUIT_TEXT,
        buttons: [{ id: 'suit', label: '옷장으로', key: 'F', primary: true, sub: '길 안내' }],
      };
    }
    const buttons: PanelButton[] = RULES.ui.tributeSteps.map((n, i) => {
      const k = Math.min(n, T.tributeMax);
      return { id: `trib:${k}`, label: `${k}개`, key: SIDE_KEYS[i], off: s < k, why: s <= 0 ? '츄르 없음' : more('츄르', k - s) };
    });
    const all = tributeCount(s, 0);
    buttons.push({ id: 'trib:0', label: '바치기', key: 'F', primary: true, sub: all > 0 ? `${all}개` : '', off: all < 1, why: '츄르 없음' });
    return {
      kind: 'cat', title: '냥님께 조공', icon: GC_ICONS.bowl, have, rows: [],
      note: eating ? '냠냠… 냥님이 맛있게 먹고 있어요' : s <= 0 ? '진상품 가게에서 츄르를 사 와요' : `한 번에 ${T.tributeMax}개까지 · 오늘 바친 츄르 ${fmt(todayFed)}개`,
      buttons,
    };
  }

  /** 가까이 간 광석 머리 위: 남은 타격 고리 + 종류·값 */
  function oreTag(z: Zone, camera: THREE.Camera, mul = 1, share: [number, number] | null = null, l2?: FrameInfo['l2']) {
    const o = z.ore;
    if (!o || o.respawn > 0) { tag.set(null); return; }
    const power = pickaxeSpec(c.st.pick).power;
    v3.set(z.pos.x, (c.area.groundY(z.pos.x, z.pos.z) ?? 0) + RULES.ui.oreTagLift, z.pos.z).project(camera);
    if (v3.z > 1 || v3.z < -1) { tag.set(null); return; } // 카메라 뒤
    const t2 = l2?.tag(z);
    tag.set({
      x: (v3.x * 0.5 + 0.5) * innerWidth, y: (-v3.y * 0.5 + 0.5) * innerHeight,
      hits: t2 ? t2.hits : Math.ceil(Math.max(0, o.hp) / power), maxHits: t2 ? t2.maxHits : Math.ceil(oreHp(o.type) / power),
      name: ORE_NAME[o.type], value: t2 ? t2.value : Math.round(ORE_VALUE[o.type] * power * mul), share,
    });
  }

  return {
    update(f) {
      const on = c.online(), ov = on ? on.view() : null;
      const todayFed = ov ? ov.todayFed : c.shop.fed;
      const k = f.near?.kind;
      const view = f.l2 && k === 'cat' ? null : k === 'snack' ? snackView() : k === 'pickaxe' ? pickView() : k === 'cat' ? catView(f.eating, todayFed)
        : k === 'wardrobe' ? wardrobeView() : null;
      panel.show(view);
      // 큰 행동 단추 = 시트의 주 단추(없으면 구역 이름 그대로, 광석은 '캐기')
      const p = view?.buttons.find((b) => b.primary);
      actBtn.set(!f.near ? f.fish ?? null : f.l2 && k === 'cat' ? f.l2.feed : p ? { label: p.label, sub: p.off ? p.why : p.sub, off: p.off } : { label: f.near.label });
      if (k === 'ore' && f.near) oreTag(f.near, f.camera, f.near.ore ? f.oreMul?.(f.near.ore.index) : 1, f.near.ore ? f.oreShare?.(f.near.ore.index) ?? null : null, f.l2); else tag.set(null);
      bar.update({
        ore: c.st.coins, churu: c.st.snacks, fur: c.st.fur, pick: c.st.pick,
        size: f.size, stage: f.growth.stageIndex, eaten: f.growth.mass - GROWTH.M0, todayFed,
        net: ov ? { text: ov.text, bad: ov.bad } : null,
        debug: f.debug, goal: f.goal, roundFed: f.roundFed,
      });
    },
    get open() { return panel.open; },
  };
}

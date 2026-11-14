// 옷 갈아입기: 조공은 집사 정장을 입어야만 된다. 가게 줄 양쪽 '집사 옷장' 두 채(src/world/shops/wardrobe.ts, 아무 쪽이나 씀)에서 [정장 입기] · [광부복].
// 광산(굴 안·입구 문턱)에 들어가면 저절로 광부복. 바꿀 때마다 0.5초 뿅 연기(src/miner/puff.ts) + 효과음 + 옷 바뀜.
// 정장 없이 조공 자리에 가거나 조공하려 하면 알림 + 가까운 옷장 쪽 화살표(src/ui/guideArrow.ts).
// 온라인: 바꾼 옷을 서버에 알린다(mapOnline). 서버가 정해 준 옷(광산이라 바뀜·거절됨)은 fromServer 로 받는다. 숫자는 shared/rules.ts outfit.
import type * as THREE from 'three';
import type { Miner, Outfit } from '../src/miner/miner';
import { createPuffs } from '../src/miner/puff';
import { uiSfx } from '../src/ui/soundBtn';
import { createGuide, type GuideTarget } from '../src/ui/guideArrow';
import { RULES } from '../shared/rules';
import type { Zone } from './mapWorld';
import type { MineArea } from './mapMine';
import type { Online } from './mapOnline';

const R = RULES.outfit;
export const SUIT_TEXT = '정장을 입어야 조공할 수 있어요';

export interface OutfitCtx {
  scene: THREE.Scene;
  /** 화면 덮개(#ui) */
  ui: HTMLElement;
  me: Miner;
  /** 광부 키(m) — 연기 크기 */
  minerH: number;
  /** 내 자리(mapLab 이 매 프레임 고치는 그 객체) */
  pos: THREE.Vector3;
  area: MineArea;
  zones: Zone[];
  online(): Online | null;
  toast(s: string): void;
  /** 처음 안내가 지금 가리키는 곳(같은 곳을 화살표 두 개로 가리키지 않게) */
  guideTarget(): string | null;
}

export interface MapOutfit {
  /** 지금 옷(연기 중이어도 바뀔 옷) */
  wear(): Outfit;
  /** 옷 바꾸기(연기·소리·서버 알림). 이미 그 옷이면 아무것도 안 함 */
  change(o: Outfit): void;
  /** 옷장 앞 기본 행동(F·스페이스·행동 단추) = 정장 입기 */
  wearSuit(): void;
  /** 정장 없이 조공하려 함: 알림 + 옷장 화살표 */
  needSuit(): void;
  /** 서버가 정해 준 내 옷(서버에 다시 안 보냄) */
  fromServer(o: Outfit): void;
  /** 남의 광부 옷 바뀜(온라인). 보이는 사람이면 연기도 */
  other(m: Miner, o: Outfit): void;
  /** 매 프레임, 카메라가 정해진 뒤에 */
  update(dt: number, near: Zone | null, camera: THREE.Camera): void;
}

export function createMapOutfit(c: OutfitCtx): MapOutfit {
  const puffs = createPuffs(c.scene);
  const sfx = uiSfx(); // 소리 단추와 같은 묶음(그래야 단추로 끄면 같이 꺼짐)
  const arrow = createGuide(c.ui);
  const wards = c.zones.filter((z) => z.kind === 'wardrobe');
  const tWard: GuideTarget = { id: 'wardrobe', label: '집사 옷장', pos: c.pos.clone() };
  /** 화살표 = 내 자리에서 가까운 옷장 */
  const aimWard = () => {
    let best = Infinity;
    for (const w of wards) { const d = Math.hypot(w.pos.x - c.pos.x, w.pos.z - c.pos.z); if (d < best) { best = d; tWard.pos.set(w.pos.x, 3, w.pos.z); } }
  };
  arrow.setTargets([tWard]);

  let want: Outfit = c.me.outfit(); // 바뀔 옷(곧바로 규칙에 쓰임)
  let swapT = -1; // 0 이상이면 이 초 뒤에 몸 옷을 바꿈(연기에 가려서)
  let hintT = 0, sayT = 0; // 옷장 화살표 남은 시간 · 같은 알림을 너무 자주 띄우지 않게
  let lastKind: string | null = null;

  /** 연기 + 소리 + 잠깐 뒤 옷 바꾸기 */
  function show(o: Outfit) {
    want = o;
    puffs.puff(c.me.root, c.minerH);
    sfx.poof();
    c.me.hop();
    swapT = R.swapAt;
  }
  function change(o: Outfit) {
    if (o === want) return;
    show(o);
    c.online()?.outfit(o);
    if (o === 'butler') { hintT = 0; c.toast('집사 정장을 입었어요'); }
  }
  function needSuit() {
    hintT = R.hintSec;
    if (sayT <= 0) { c.toast(SUIT_TEXT); sayT = 1.5; }
  }

  return {
    wear: () => want,
    change,
    wearSuit() { if (want === 'butler') c.toast('이미 정장을 입었어요'); else change('butler'); },
    needSuit,
    fromServer(o) { if (o !== want) show(o); },
    other(m, o) {
      if (m.outfit() === o) return;
      if (m.root.visible) puffs.puff(m.root, c.minerH);
      setTimeout(() => m.setOutfit(o), R.swapAt * 1000);
    },
    update(dt, near, camera) {
      puffs.update(dt);
      sayT -= dt;
      if (swapT >= 0) { swapT -= dt; if (swapT < 0) c.me.setOutfit(want); }
      // 광산에 들어가면 저절로 광부복(온라인이면 서버도 같은 규칙으로 바꾼다)
      if (want === 'butler' && c.area.open(c.pos.x, c.pos.z)) { change('miner'); c.toast('광산이라 광부복으로 갈아입었어요'); }
      // 정장 없이 조공 자리에 들어서면 알림 + 화살표
      const kind = near?.kind ?? null;
      if (kind === 'cat' && lastKind !== 'cat' && want !== 'butler') needSuit();
      if (kind === 'wardrobe' || want === 'butler') hintT = 0; // 옷장에 왔거나 입었으면 끔
      lastKind = kind;
      hintT = Math.max(0, hintT - dt);
      if (hintT > 0) aimWard();
      arrow.setActive(hintT > 0 && c.guideTarget() !== 'wardrobe' ? 'wardrobe' : null);
      arrow.update(camera, c.pos);
    },
  };
}

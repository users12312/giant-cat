// 빠른 판 흐름(약 80초 고리): 판(60초, quickRound) → 정산(5초, quickSettle) → 강화소(quickShop + 받침대 quickStage) → [바로 한 판].
// 첫 무대 = 몸 크기 단계(quickSave.stageOfSize): 거실 → +5 시장 → +8 빅캣. 거실 → 시장은 같은 화면에서 거실을 치우고 시장을 띄움(houseToMarket 과 같은 정리).
// 거실·시장 놀이 코드는 그대로 쓰고 quick 고리(사건·잡힘)만 붙임. 시험 손잡이 window.__quick.
import * as THREE from 'three';
import type { CatHouse, QuickHooks } from '../house/catHouse';
import { createQuickHud } from './quickHud';
import { createQuickRound, type RoundStats } from './quickRound';
import { houseHost, houseValue, marketHost, marketValue, type QuickHost } from './quickHosts';
import { showSettle } from './quickSettle';
import { openShop } from './quickShop';
import { createStage, type QuickStageView } from './quickStage';
import { quickView } from './quickView';
import { quickSfx } from './quickSfx';
import { load, addRound, stageOfSize, type QuickStage } from './quickSave';

export interface QuickCtx {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement;
  q: URLSearchParams; info: HTMLElement; catUrl: string;
  /** 거실 놀이 만들기(이야기 판과 같은 집사 붙이기까지, houseMain) */
  buildHouse(hooks: QuickHooks): Promise<CatHouse>;
  /** 거실 그리기 멈춤·집사 치우기(houseMain) */
  stopHouse(): void;
}

export async function startQuick(c: QuickCtx) {
  document.body.classList.add('quick');
  const hud = createQuickHud(c.camera, c.canvas);
  let host: QuickHost | null = null, stage: QuickStageView | null = null;
  const round = createQuickRound({
    hud, coinSfx: (n) => quickSfx.coin(n),
    valueOf: (k, id) => (host?.kind === 'house' ? houseValue(k, id) : marketValue(k, id)),
    onEnd: (s) => void finish(s),
  });
  const hooks: QuickHooks = { event: (k, id, at) => round.event(k, id, at), ate: (pts, at) => round.ate(pts, at), caught: () => round.caught() };
  const fade = document.createElement('div');
  fade.style.cssText = 'position:fixed;inset:0;background:#1d1712;opacity:0;pointer-events:none;transition:opacity .35s;z-index:70';
  document.body.appendChild(fade);
  const dark = (on: boolean) => new Promise<void>((r) => { fade.style.opacity = on ? '1' : '0'; setTimeout(r, 380); });

  /** 무대 띄우기: 거실(처음 한 번) · 시장(거실을 치우고) */
  async function mount(kind: QuickStage) {
    if (kind === 'house') { host = houseHost(await c.buildHouse(hooks), round); return; }
    quickView.pause = true;
    if (host?.kind === 'house' || !host) { // 거실 → 시장: 어둠 속에서 거실을 치우고 같은 화면에 시장
      c.stopHouse();
      const keep = new Set<Element>([c.canvas, c.info, fade, document.getElementById('bar')!].filter(Boolean));
      for (const el of [...document.body.children]) if (!keep.has(el) && el.tagName !== 'SCRIPT' && !/^(qk-|qp|qs-)/.test(el.className)) el.remove();
      const { disposeAll } = await import('../house/houseToMarket');
      disposeAll(c.scene);
      const boot = await import('../market/marketBoot');
      const mk = await boot.bootMarket({ renderer: c.renderer, camera: c.camera, canvas: c.canvas, q: c.q, info: c.info, catUrl: c.catUrl, quick: true });
      mkRef = mk;
    }
    host = marketHost(mkRef!.api, mkRef!.scene, mkRef!.big, round, kind === 'bigcat');
  }
  let mkRef: Awaited<ReturnType<typeof import('../market/marketBoot').bootMarket>> | null = null;

  /** 한 판 시작: 무대 되돌리기 + 능력 적용 + 60초 */
  function begin() {
    host!.reset();
    quickView.pause = false;
    hud.show(true);
    round.start();
    hud.stage(host!.kind, host!.name());
    const sv = load(), touch = matchMedia('(pointer: coarse)').matches || c.q.get('device') === 'touch';
    hud.go(host!.kind === 'bigcat' ? '빅캣!' : '시작!');
    if (sv.rounds === 0) { // 첫 판만: 한 줄 안내
      hud.tip(touch ? '<b>[앞발]</b> 로 앞의 물건을 톡!' : '<b>클릭(F)</b> 으로 앞의 물건을 톡!');
      setTimeout(() => hud.tip(null), 7000);
    } else hud.tip(null);
  }

  /** 판 끝: 장면 멈춤 → 정산 → 강화소 → 다음 판(무대가 바뀌었으면 옮김) */
  async function finish(s: RoundStats) {
    quickView.pause = true;
    hud.tip(null);
    const rec = addRound(s.coins);
    await showSettle(s, rec);
    await dark(true);
    hud.show(false);
    stage ??= await createStage(c.renderer, c.catUrl, load().lv.size);
    stage.setSize(load().lv.size);
    const st = stage;
    const layout = () => {
      const w = c.canvas.clientWidth, h = c.canvas.clientHeight;
      if (w > h) st.layout(w, h, Math.max(0.3, (w - (w >= 1200 ? 560 : 500)) / 2 / w), 0.54); else st.layout(w, h, 0.5, 0.25);
    };
    layout(); addEventListener('resize', layout);
    quickView.scene = st.scene; quickView.camera = st.camera;
    const tick0 = quickView.tick;
    quickView.tick = (dt) => { tick0?.(dt); st.update(dt); };
    await dark(false);
    const go = await openShop({ stage: st, onLayout: layout });
    removeEventListener('resize', layout);
    quickView.tick = tick0;
    if (go === 'title') { await dark(true); location.href = location.pathname.startsWith('/play') ? '/play/' : `${location.pathname}?title=1&fs=0`; return; }
    const want = stageOfSize(load().lv.size);
    await dark(true);
    quickView.scene = null; quickView.camera = null;
    if (want !== host!.kind) await mount(want);
    begin();
    await dark(false);
  }

  // 매 화면: 놀이 중이면 판 시계·무대(쿵 범위·빅캣 조각)
  quickView.tick = (dt) => { if (!quickView.pause && !quickView.scene && host) { round.update(dt); host.update(dt); } };
  await mount(stageOfSize(load().lv.size));
  begin();
  await dark(false);
  const api = {
    round, get host() { return host; }, get stage() { return stage; },
    get phase() { return quickView.scene ? 'shop' : quickView.pause ? 'settle' : 'play'; },
    save: () => load(),
  };
  (window as unknown as { __quick: unknown }).__quick = api;
  return api;
}

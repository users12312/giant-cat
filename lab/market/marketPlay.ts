// 시장 놀이(lab/market.html — 1차 판: 고양이·물건·성장·끝 + 상인 3명 merchants.ts · 거실 끝 장면에서 이어 들어오면 from = 거실 결과(lab/house/houseToMarket.ts)).
// 거실 것을 그대로 붙임: 조작 고양이 lab/catmove/catPlayer · 물리 lab/house/catPhysics(+ catShatter 깨짐) · 몸으로 밀기·앞발 돕기 catTopple ·
//   부술수록 커짐 catGrow(시장 표·끝 게이지) · 먹기 catEat · 넘어뜨릴 물건 빛 houseMark. 시장 것: 모양 marketSolids · 물건 marketItems ·
//   게이지·카드 marketHud · 끝 장면 marketEnd · 소리 marketSfx. 숫자 shared/rules/houseMarket.ts.
//
// 크기 계산(11-26 사장님: 놀이는 실제 크기만): 시장도 고양이도 실제 크기 — 거실 끝 단계(어른 고양이, 배율 1.0) 한 칸 그대로(rules houseMarket.stages = useStages).
//   말썽 게이지(catGrow topFill: 한 구간)가 가득 = '가득' 신호(onFull · window 'market-mischief-full') → 다음 담당이 빅캣 20초를 붙임.
//   붙이기 전 기본은 옛 천창 끝 장면(빛 고리 → 천창 아래에 서면 marketEnd, 또는 endWait 초 뒤).
//   (옛 ×3 → ×5 판: 설계 2장의 '0.133배 줄이기' 대신 실제 크기 세상에 고양이 배율만 키움 — 물리 크기·중력을 거실과 같게 두려고. 그 까닭은 그대로 유효)
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { useStages, setCatScale, catScale } from '../../shared/houseScale';
import { createCatPlayer, CatPlayer } from '../catmove/catPlayer';
import { createHousePhysics } from '../house/catPhysics';
import { createTopple } from '../house/catTopple';
import { createGrow } from '../house/catGrow';
import { createEat } from '../house/catEat';
import { createMark } from '../house/houseMark';
import { captureProbe, applyEnv, contactShadow } from '../house/houseLight';
import { loadMarketWorld } from './marketSolids';
import { buildMarketItems, marketRule } from './marketItems';
import { createMarketRound } from './marketHud';
import { createMarketEnd } from './marketEnd';
import { createMarketSfx } from './marketSfx';
import { createMerchants } from './merchants';
import { hideAt } from './merchantPlan';
import { createCrowd } from './endPose';
import { createWinEnd, type WinEnd } from './endWin';
import { createFailEnd, type FailEnd } from './endFail';
import { stamp } from '../../src/ui/stamps';
import { say, storyOn } from '../../src/ui/storyLine';
import { STORY_RULES as SR } from '../../shared/rules/story';
import type { Market, MarketMeta } from './marketWorld';
import type { MarketProps } from './marketProps';
import type { HouseCarry } from './marketHud';

const MR = RULES.houseMarket;
/** 빛 탐침 자리(three, 바닥 위 1.2 m): 입구·생선·광장·북쪽 큰길·옆길 남북·가로길·서·동 뒷골목 */
const PROBES: [number, number][] = [[11.5, -3], [11.3, -10], [14.5, -10.5], [11.5, -20], [11.5, -26], [22, -4], [22, -21], [17, -16.4], [1.5, -10], [32, -10]];

export interface MarketPlayOpts {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement;
  meta: MarketMeta; market: Market; props: MarketProps; catUrl: string; touchUi: boolean;
  /** 거실에서 이어 들어옴: 거실 결과(시장 끝 결과 카드에 같이) */
  from?: HouseCarry | null;
  /** false = 상인 없이(?npc=0) */
  npc?: boolean;
}

export async function createMarketPlay(o: MarketPlayOpts) {
  useStages(MR.stages, MR.maxScale, MR.wallClimb);
  setCatScale(MR.stages[0].scale);
  const mw = await loadMarketWorld();
  const world = mw.world;
  const probes = PROBES.map(([x, z]) => ({ x, z, env: captureProbe(o.renderer, o.scene, new THREE.Vector3(x, 1.2, z), 128).env }));
  const envAt = (x: number, z: number) => { let b = probes[0], bd = 1e9; for (const p of probes) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; b = p; } } return b.env; };
  const sfx = createMarketSfx();
  const items = buildMarketItems(o.scene, o.meta, o.props, envAt);

  let player: CatPlayer | null = null, sndT = 0;
  let storyHold = false; // 이야기 자막 동안(시장 첫 화면·빅캣 직전 — src/ui/storyLine): 상인 머리·시계 멈춤, 고양이는 멈춰 섬
  // 엔딩(11-26): 이김 뒷부분(endWin — 지붕 위 한 바퀴·올려다봄·잠·거실 꿈) · 실패(endFail — 이동장·낮잠) · 꿈 동안 그릴 장면(view, null = 시장)
  let win: WinEnd | null = null, fail: FailEnd | null = null, view: THREE.Scene | null = null;
  const ending = () => end.active || !!fail?.active;
  let topple: ReturnType<typeof createTopple> | null = null;
  let eat: ReturnType<typeof createEat> | null = null;
  let round: ReturnType<typeof createMarketRound> | null = null;
  let grow: ReturnType<typeof createGrow> | null = null;
  const physics = createHousePhysics({
    scene: o.scene, world, models: items.models, envAt, items: items.items, maxAwake: MR.maxAwake,
    rugAt: () => false,
    onImpact: (mat, v, at) => {
      if (!player) return;
      const now = performance.now(); // 와르르 때 소리가 한꺼번에 쏟아지지 않게(초당 약 14번까지)
      sndT = Math.max(sndT, now - 1000); if (sndT > now) return; sndT += 70;
      if (mat === 'shatter') { player.sfx.impact('shatter', v); player.emitNoise(at, 0.9, 'shatter'); } else player.noiseProp(mat, v, at);
    },
    afterSync: () => { eat?.step(1 / 60); items.flush(); topple?.step(); },
    onEvent: (kind, id, at) => round?.add(kind, at, id),
    needOf: (id) => marketRule(id).need,
    onLocked: (id, at) => grow?.locked(id, at),
  });
  items.setView(o.camera.position, MR.itemFar); // 먼 움직이는 물건은 안 그림(물리는 그대로)
  items.flush();
  topple = createTopple(physics, () => player);
  const S = MR.start;
  mw.focus(S.x, S.z, true); // 이제부터 조작·카메라는 고양이 둘레 상자만
  const p = player = await createCatPlayer({
    scene: o.scene, camera: o.camera, canvas: o.canvas, world, props: physics, model: o.catUrl, touchUi: o.touchUi,
    start: { x: S.x, z: S.z, yawDeg: S.yaw, ground: 0 },
  });
  let envNow = envAt(S.x, S.z);
  applyEnv(p.cat.root, envNow, 0.9);
  const g = grow = createGrow({
    player: p, physics, world, camera: o.camera, scene: o.scene, canvas: o.canvas, paused: () => ending() || !!round?.over,
    rules: MR.grow, rule: marketRule, door: false, topFill: true,
  });
  // '가득' 신호: 다음 담당(빅캣 20초)이 setFull 로 바꿔 끼움. 기본 = 천창 끝 장면(빛 고리 → 천창 아래)
  let skyOn = false;
  let onFull: () => void = () => { skyOn = true; };
  g.on((e) => { if (e === 'max') { dispatchEvent(new Event('market-mischief-full')); onFull(); } });
  eat = createEat({ player: p, physics, stage: () => g.stage, ate: (pts, id) => round?.ate(pts, id), rule: marketRule });
  const blob = contactShadow(0.36, 0.24, 0.5); // 배율 1 크기 → 매 화면 지금 배율로
  o.scene.add(blob);
  const mark = createMark(o.scene, physics, () => p.state, topple.focus, () => !ending() && !round?.over, o.camera);
  const end = createMarketEnd({ player: p, camera: o.camera, scene: o.scene, market: o.market.group, burst: () => sfx.burst(), done: () => round?.win(),
    daylight: (at) => { p.cat.root.visible = false; blob.visible = false; const pr = captureProbe(o.renderer, o.scene, at, 128); p.cat.root.visible = true; applyEnv(p.cat.root, pr.env, MR.end.light); envNow = pr.env; },
    restoreEnv: () => { envNow = envAt(S.x, S.z); applyEnv(p.cat.root, envNow, 0.9); },
  });
  const far0 = o.camera.far;
  round = createMarketRound({
    bigLen: () => api.bigLen(), bigCount: () => api.bigCount(), // 빅캣 20초(lab/market/bigcat.ts)를 했으면 결과 카드 몸길이에 '빅캣'
    grow: g, sfx: p.sfx, chime: () => sfx.chime(), tick: () => sfx.tick(), labelOf: (id) => physics.labelOf(id), from: o.from ?? null, skyHint: () => skyOn && !end.active,
    timeUp: () => { if (api.bigOn()) return; if (fail) fail.begin('nap'); else round?.lose(); }, // 시간 끝 = 낮잠 엔딩(빅캣 중엔 시계가 멈춰 안 옴 — 그래도 한 번 더 막음)
    restart: () => {
      api.onRestart(); // 빅캣 되돌리기(먼저: 단계 표·막힘 상자를 시장 것으로)
      if (storyHold) api.hold(false);
      end.reset(); fail?.reset(); physics.restoreAll(); g.reset(); skyOn = false; p.hold(null); p.reset(S.x, S.z, S.yaw, 0); mw.focus(S.x, S.z, true); npc?.reset();
      o.camera.far = far0; o.camera.updateProjectionMatrix(); peek = null;
    },
  });

  // 상인 3명(거실 아빠 코드 그대로 — merchants.ts): 끝 장면·결과 카드 동안 멈춤 · 잡히면 입구로 + 게이지 깎임
  const npc = o.npc === false ? null : await createMerchants({
    scene: o.scene, camera: o.camera, world, stat: mw.all(), player: p, physics, grow: g, envAt, start: { x: S.x, z: S.z, yaw: S.yaw },
    paused: () => ending() || !!round?.over,
    onCaught: () => { // 잡혀 입구로 · catchMax 번째면 이동장 엔딩(어둠이 걷히며 바로)
      const r = round!;
      r.caught();
      if (fail && !r.over && !ending() && !api.bigOn() && r.caughtCount >= RULES.marketEnding.catchMax) { r.freeze(true); fail.begin('carrier'); } // 빅캣이 이미 커지는 중이면 안 함(엔딩은 하나만)
    },
  });
  const crowd = createCrowd(npc);
  win = createWinEnd({ player: p, camera: o.camera, renderer: o.renderer, scene: o.scene, crowd, showInside: (s) => end.showInside(s),
    setView: (s) => { view = s; }, chime: () => sfx.chime(), done: () => round!.win() });
  end.setWin(win);
  fail = createFailEnd({ player: p, camera: o.camera, renderer: o.renderer, scene: o.scene, crowd, start: { x: S.x, z: S.z, yaw: S.yaw }, envAt,
    done: (k) => { if (k === 'carrier') round!.carrier(); else round!.lose(); } });
  stamp('m_arrive');

  // 장치 E: 단계가 오르는 순간 광장 앞 상자 벽(이제 밀림)을 2초 비춤(옛 ×5 — 실제 크기 판은 한 단계라 안 나옴, 빅캣용)
  let peek: { t: number } | null = null;
  g.on((e, stage) => { if (e === 'stage' && stage >= 1 && !api.manual) peek = { t: 0 }; });
  const gate = new THREE.Vector3(MR.gate.x, 0.45, MR.gate.z);

  const api = {
    player: p, physics, world, mw, grow: g, round, end, eat, sfx, items, camera: o.camera, npc,
    /** 시험 도구가 걸음을 직접 돌릴 때 true(화면은 그리기만) · npcSim = 그때 상인도 같은 고정 걸음으로(아니면 시험 동안 상인 멈춤) */
    manual: false, npcSim: false,
    /** 시험용 고정 걸음(1/60초 n 번): 둘레 상자 고르기 → 커지기 → 조작 한 걸음(점프·앞발은 첫 걸음만) */
    sim(n: number, inp: Partial<{ mx: number; mz: number; run: boolean; jump: boolean; paw: boolean; jumpHeld: boolean }> = {}) {
      for (let i = 0; i < n; i++) {
        mw.focus(p.state.x, p.state.z);
        g.update(1 / 60);
        if (p.held) p.update(1 / 60); // 안겨 가는 중: 손 자리를 따라감(버둥 입력은 실제 키)
        else p.sim(1, i === 0 ? inp : { ...inp, jump: false, paw: false });
        if (this.npcSim) npc?.update(1 / 60);
      }
    },
    /** 말썽 게이지 가득일 때 할 일을 바꿔 끼움(빅캣 20초 — 다음 담당). 안 부르면 천창 끝 장면 */
    setFull(fn: () => void) { onFull = fn; },
    /** 빅캣(lab/market/bigcat.ts)이 바꿔 끼움: 결과 카드 몸길이(m) · [한 판 더] 때 되돌리기 */
    bigLen: (): number | null => null,
    bigCount: (): number | null => null,
    /** 빅캣이 커지기 시작함(기다림 빼고) — 그동안 실패 엔딩을 시작하지 않음(marketBoot 가 바꿔 끼움) */
    bigOn: (): boolean => false,
    onRestart: () => {},
    get skyOn() { return skyOn; },
    /** 엔딩: 이김 뒷부분(endWin) · 실패(endFail) · 꿈 동안 그릴 장면(marketBoot 가 읽음, null = 시장) */
    win: win!, fail: fail!,
    get view() { return view; },
    /** 이야기 자막 동안 멈춤(상인·시계, 고양이는 멈춰 섬) — 시장 첫 화면 · 빅캣 직전 */
    hold(on: boolean) { storyHold = on; p.setStill(on); round!.freeze(on); for (const m of npc?.list ?? []) m.h.brain.paused = on; }, // 상인은 머리만 쉼(몸·멀리 모양·화면 밖 빼기는 그대로)
    get holding() { return storyHold; },
    /** 시장 첫 화면 자막(거실에서 이어 와 밝아질 때 houseToMarket 이 부름 · market.html 은 ?story=1 일 때만): 자막 동안 멈춤 */
    async story() {
      if (!storyOn() || storyHold || ending() || round!.over) return;
      this.hold(true);
      await new Promise((r) => setTimeout(r, SR.market.delay * 1000));
      await say(SR.lines.market);
      if (storyHold) this.hold(false);
      if (!ending() && !round!.over) round!.tip(SR.lines.marketTip.replace('3번', `${RULES.marketEnding.catchMax}번`), SR.tipSecs); // 무엇을 할지 한 줄(12-04 점검)
    },
    /** 끝 장면을 시작(천창 아래에 섰거나 기다림이 끝남) */
    finish() { if (ending() || round!.over) return; round!.freeze(true); end.begin(); },
    update(dt: number) {
      const s = p.state, owned = end.ownsCat || !!fail?.ownsCat; // 엔딩이 고양이를 움직이는 동안 조작 쉼
      mw.focus(s.x, s.z);
      if (!this.manual) g.update(dt);
      if (this.manual) p.camUpdate(dt); else if (!owned) p.update(dt);
      if (!this.manual) npc?.update(dt);
      if (round!.update(dt) && skyOn) this.finish(); // 말썽 가득 뒤 기다림이 끝남
      // 끝(기본): 말썽 가득 + 천창 아래 바닥에 섬
      if (skyOn && !ending() && !round!.over && s.ground < 0.05 && s.mode !== 'air' && mw.underSky(s.x, s.z)) this.finish();
      end.update(dt, skyOn && !round!.over);
      fail?.update(dt);
      mark.update(dt);
      if (!owned) sfx.update(dt); // 엔딩 장면 동안 시장 바탕 소리 쉼
      if (!ending() && !p.held && hideAt(s.x, s.z, s.ground)?.kind === 'narrow') stamp('m_hide');
      if (!end.active) o.props.cullDeco(o.camera.position, MR.decoFar); // 먼 진열 장식은 안 그림(세상 삼각형 5만)
      items.setView(end.active ? null : o.camera.position, MR.itemFar); // 화면 밖 물건은 BatchedMesh 가 뺌
      if (owned) items.flush(); // 엔딩이 고양이를 쥔 동안은 물리 걸음이 안 불러 줌(카메라가 돌면 다시 골라야)
      if (peek && !ending()) { // 상자 벽 비추기: 고양이 쪽 위에서 상자 벽을 봄
        peek.t += dt;
        const u = Math.min(1, peek.t / 0.6) * Math.min(1, (MR.gate.secs - peek.t) / 0.6);
        const cp = o.camera.position.clone(), want = new THREE.Vector3(gate.x - 5.5, 3.4, gate.z + 1.2);
        o.camera.position.lerpVectors(cp, want, Math.max(0, u));
        const look = new THREE.Vector3().lerpVectors(new THREE.Vector3(s.x, s.ground + 1, s.z), gate, Math.max(0, u));
        o.camera.lookAt(look);
        if (peek.t >= MR.gate.secs) peek = null;
      }
      const gl = !peek && !ending() ? npc?.glance() : null; // 장치 C: 생선 상인 쪽을 잠깐 봄
      if (gl) { const cur = new THREE.Vector3(); o.camera.getWorldDirection(cur).multiplyScalar(gl.at.distanceTo(o.camera.position)).add(o.camera.position); o.camera.lookAt(cur.lerp(gl.at, gl.w)); }
      blob.visible = !end.active && fail?.kind !== 'carrier';
      blob.position.set(s.x, s.ground + 0.004, s.z);
      blob.rotation.z = s.yaw + Math.PI / 2;
      const ks = catScale(), k = s.mode === 'air' ? Math.max(0.25, 1 - (s.y - s.ground) * 2 / Math.max(1, ks / 0.4)) : 1;
      blob.scale.setScalar(k * ks);
      const e = envAt(s.x, s.z);
      if (!end.active && e !== envNow) { envNow = e; applyEnv(p.cat.root, e, 0.9); } // 끝 장면 동안은 지붕 위 빛 그대로
    },
  };
  // 시험 손잡이(엔딩): 상태 · 건너뛰기 · 실패 엔딩 바로 보기
  Object.assign(window as unknown as Record<string, unknown>, {
    __ending: {
      win, fail, end,
      skip: () => { end.skip(); fail?.skip(); },
      carrier: () => { if (!ending() && !round!.over && !api.bigOn()) { round!.freeze(true); fail!.begin('carrier'); } },
      nap: () => { if (!ending() && !round!.over && !api.bigOn()) round!.skipTo(MR.round.secs); },
      /** 엔딩 겹침 검사용: 실패 엔딩·빅캣·끝 장면 중 몇 개가 켜졌나(늘 0 또는 1이어야 함) */
      overlap: () => [!!fail?.active, api.bigOn(), end.active && !api.bigOn()].filter(Boolean).length,
      info: () => ({ win: win!.info(), fail: fail!.info(), end: end.info(), view: !!view, over: round!.over, grade: round!.grade() }),
      perf: () => win!.perf(), // 이김 엔딩 단계마다 가장 많은 삼각형·그리기(world = 고양이 뺀 세상)
    },
  });
  round.intro();
  return api;
}
export type MarketPlay = Awaited<ReturnType<typeof createMarketPlay>>;

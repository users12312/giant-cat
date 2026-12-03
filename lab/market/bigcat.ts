// 빅캣 20초(사장님 11-26): 시장 말썽 게이지가 가득(marketPlay.setFull) → 번쩍·우르르 1.5초 동안 실제 크기 어른 → scale 배로 커짐 →
//  20초 동안 못 막는 거대 고양이로 큰길·광장을 마음껏 부숨(좌판·천막·간판·상자·진열이 진짜로 부서져 날아감 — bigcatBreak) · 상인은 비명 대신 기겁해 도망(잡지 않음) →
//  시간이 다 되면 천창 가운데로 뛰어가(자동) 지붕을 뚫음 = 원래 천창 끝 장면(marketEnd) → 결과 카드(몸길이 줄에 '빅캣' — marketPlay.bigLen).
// 조작은 거실·시장 고양이 그대로(catPlayer): 단계 표를 빅캣 한 칸(rules bigCat.stage)으로 바꿔 끼움(shared/houseScale useStages) — 속도·점프·카메라가 같이 커짐.
//  못 막음 = 날뛰는 곳 안 좌판·상자 막힘 상자를 뺌(가게 덩어리·지붕·바깥벽 + 보이지 않는 벽 walls 만 남음) · 상인 몸 막힘도 뺌.
// 흔들림·발걸음 쿵·착지 쿵(점프 뒤 둘레 와르르)·앞발(앞쪽 와르르)·먼지·소리 = bigcatFx. 숫자 shared/rules/bigCat.ts.
// 부르는 곳: lab/market/marketBoot.ts(시장 띄우기 — market.html 놀이 판·거실에서 이어 옴 둘 다). 시험 tools/bigcat-test.mjs(`window.__bigcat`).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { useStages, setCatScale, catScale, HR } from '../../shared/houseScale';
import type { Solid } from '../../shared/houseWorld';
import type { MarketPlay } from './marketPlay';
import type { Market } from './marketWorld';
import type { MarketProps } from './marketProps';
import { createBreaker } from './bigcatBreak';
import { createViewCone } from './viewCone';
import { createDust, createBigSfx, createBigHud } from './bigcatFx';
import { createFlee } from './bigcatFlee';
import { createOverhead, createFloorPatches } from './bigcatScene';
import { createBackHide } from './bigcatHide';
import { createBigPerf } from './bigcatPerf';
import { stamp } from '../../src/ui/stamps';
import { say, hush, storyOn } from '../../src/ui/storyLine';
import { STORY_RULES as SR } from '../../shared/rules/story';

const BC = RULES.bigCat, MR = RULES.houseMarket, SH = BC.shake;
type Phase = 'idle' | 'wait' | 'line' | 'grow' | 'rage' | 'run' | 'end'; // line = 커지기 직전 이야기 자막('나도 크면… 다들 나를 봐 줄까?') 동안 멈칫
const ease = (u: number) => u * u * (3 - 2 * u);

export function createBigcat(o: { api: MarketPlay; scene: THREE.Scene; market: Market; props: MarketProps }) {
  const { api } = o, p = api.player, camera = api.camera;
  const dust = createDust(o.scene), sfx = createBigSfx(), hud = createBigHud();
  let landN = 0, landT = 0;
  const cone = createViewCone(camera); // 진열 화면 밖 빼기(그리기 90)
  const breaker = createBreaker({
    scene: o.scene, market: o.market, props: o.props, physics: api.physics, stat: api.mw.all(), cone,
    ev: {
      onBreak(at, n, power, domino) {
        dust.puff(at, domino ? 2 : 5, domino ? 1 : 1.3);
        sfx.crash(power, n);
        trauma = Math.min(1, trauma + SH.crash * (domino ? 0.45 : 1));
      },
      onFloor: (foot) => floor.show(foot),
      onLand(at, v, size) { // 큰 조각만 먼지(잦으면 거름)
        if (clock - landT > 0.6) { landT = clock; landN = 0; }
        if (++landN > 6) return;
        if (size > 0.35) dust.puff(at, 1, Math.min(1, size) * 0.7);
        sfx.thump(v);
      },
    },
  });
  setTimeout(() => { if (phase === 'idle') { breaker.build(); over.build(); } }, 1500); // 부서질 조각은 시장이 뜬 뒤 쉴 때 미리 만들어 둠(시작 순간 멈칫 줄임)
  // 진열 장식 고르기(marketProps.cullDeco)는 빅캣 동안 쉼: 조각으로 날아가는 인스턴스를 이 모듈이 직접 씀
  const cull0 = o.props.cullDeco.bind(o.props);
  o.props.cullDeco = (c, f) => { if (phase === 'idle') cull0(c, f); };
  const walls: Solid[] = BC.walls.map(([x0, x1, z0, z1]) => ({ name: 'item:bigwall', x0, x1, z0, z1, y0: 0, y1: 20 })); // 'item:' = 카메라는 안 막음(catCam)
  let humanBoxes: Solid[] = [];
  let phase: Phase = 'idle', t = 0, clock = 0, k0 = 1, trauma = 0, did = false, moved = false;
  let lineT = 0, lineDone = false;
  let lastSwipe: object | null = null, airTop = -1, stepDist = 0, lastX = 0, lastZ = 0, runT = 0;
  const flee = createFlee(api), over = createOverhead(o.scene, o.market), floor = createFloorPatches(o.scene);
  const backs = createBackHide(o.market), perf = createBigPerf(p.cat.root, camera); // 빅캣 동안 볼 수 없는 뒷면 빼기 · 시험용 단계별 성능
  const tv = new THREE.Vector3(), cat = new THREE.Vector3();

  function begin() {
    phase = 'grow'; t = 0; did = true; moved = false; k0 = catScale(); perf.reset();
    stamp('bigcat'); // 말썽 도장(src/ui/stamps.ts)
    api.round.freeze(true);
    hud.start(BC.grow.flash); sfx.rumble(BC.grow.rumble);
    trauma = SH.grow;
    useStages([BC.stage], BC.scale * 1.05, false);
    setCatScale(k0);
    over.arm(); breaker.arm(); // 철골 먼저 접고 → 부서짐 쪽이 접힌 삼각형을 한 번에 빼냄
    p.setFadeLock(true); p.setMaxSteps(BC.camera.maxSteps); // 큰 몸은 반투명으로 만들지 않음(화면은 카메라 자리·머리 위 철골 녹이기로)
    api.physics.setStage(3); // 쌀자루·손수레·상자 벽도 밀림
    const ws = api.world.solids;
    humanBoxes = ws.filter((s) => s.name === 'human');
    for (const b of humanBoxes) ws.splice(ws.indexOf(b), 1);
    ws.push(...walls);
    api.mw.focus(p.state.x, p.state.z, true);
    flee.start();
  }

  /** 몸·앞발·착지로 부숨 + 발걸음 쿵 */
  function smashStep() {
    const s = p.state, MV = HR.move;
    cat.set(s.x, s.ground, s.z);
    breaker.body(s.x, s.z, s.yaw, MV.half, MV.radius, s.mode === 'move' ? s.speed : 0, MV.height, cat);
    const sw = s.mode === 'swipe' ? s.swipe : null; // 앞발: 앞쪽 둘레 와르르
    if (sw && sw !== lastSwipe && s.t > 0.12) {
      lastSwipe = sw;
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), r = MV.half + MV.radius;
      tv.set(s.x + fx * r * 1.3, s.ground, s.z + fz * r * 1.3);
      breaker.blast(tv, BC.break.pawR, BC.break.paw);
      trauma = Math.min(1, trauma + 0.3); sfx.step(1.3); dust.puff(tv, 3, 1);
    }
    if (s.mode === 'air') airTop = Math.max(airTop, s.y);
    else if (airTop >= 0) { // 착지: 높이만큼 쿵 + 둘레 와르르
      const fall = airTop - s.ground; airTop = -1;
      if (fall > 0.45) {
        const k = Math.min(1, fall / 1.3);
        breaker.blast(cat, BC.break.landR, BC.break.land * (0.5 + 0.5 * k));
        trauma = Math.min(1, trauma + SH.land * k); sfx.land();
        for (let i = 0; i < 6; i++) dust.puff(tv.set(s.x + Math.cos(i) * 1.6, 0.2, s.z + Math.sin(i) * 1.6), 1, 1.2);
      }
    }
    if (s.mode === 'move' && s.ground < 0.3) { // 발걸음(보폭마다 쿵)
      stepDist += Math.hypot(s.x - lastX, s.z - lastZ);
      if (stepDist > SH.stride * (s.speed > HR.move.walk * 1.2 ? 1.25 : 1)) { stepDist = 0; trauma = Math.min(1, trauma + SH.step); sfx.step(); }
    }
    lastX = s.x; lastZ = s.z;
  }

  /** 시간 끝: 천창 가운데로 자동으로 뜀(대본 걸음) */
  function runToSky(dt: number) {
    runT += dt;
    const s = p.state, [sx, sz] = BC.end.sky, dx = sx - s.x, dz = sz - s.z, d = Math.hypot(dx, dz);
    if ((api.mw.underSky(s.x, s.z) && d < 1.6) || runT > BC.end.autoRun) { phase = 'end'; hud.stop(); backs.reset(); api.finish(); return; } // 뒷면 되돌린 뒤 끝 장면(지붕 위 빛 탐침·카메라가 지붕 위로)
    if (p.scriptLeft() < 3) p.script([{ mx: dx / d, mz: dz / d, run: d > 2.5, n: 4 }]);
  }

  /** 카메라 다듬기(조작 카메라가 놓은 뒤): 움직이면 부드럽게 등 뒤로 따라 돎(끌어 돌리면 잠깐 쉼) · 철골 보 밑으로 높이 제한(보는 점은 그대로) */
  function frame(dt: number) {
    const s = p.state, CC = BC.camera;
    if (phase !== 'grow' && s.mode === 'move' && s.speed > CC.followFrom) p.cam.follow(s.yaw, dt, CC.follow, CC.hold);
    if (!moved || camera.position.y <= CC.maxY) return;
    const H = HR.cam.height * (camera.aspect < 1 ? HR.cam.tallHeight : 1);
    camera.position.y = CC.maxY;
    camera.lookAt(tv.set(s.x, s.ground + H, s.z));
  }
  /** 흔들림(끝 장면 동안은 marketEnd 카메라 그대로): 조작이 놓은 카메라 자리에 더함(다음 화면에 카메라가 다시 계산 — 쌓이지 않음) */
  function shake(dt: number) {
    trauma = Math.max(0, trauma - SH.decay * dt);
    if (trauma < 0.001 || phase === 'end' || phase === 'idle') return;
    const a = SH.amp * trauma * trauma, c = clock;
    camera.position.x += a * (Math.sin(c * 41) + 0.6 * Math.sin(c * 23.7 + 1)) / 1.6;
    camera.position.y += a * (Math.sin(c * 37.3 + 2) + 0.6 * Math.sin(c * 19.1)) / 1.6;
    camera.position.z += a * (Math.sin(c * 33.1 + 4) + 0.6 * Math.sin(c * 27.9 + 3)) / 1.6;
    camera.rotateZ(a * 0.05 * Math.sin(c * 29));
  }
  /** 번쩍 빛이 가장 밝을 때: 큰 몸이 들어갈 가까운 자리로 옮기고(뒤 카메라가 큰길을 따라 물러날 곳) 카메라를 등 뒤로 */
  function place() {
    const s = p.state;
    const [x, z, yaw] = [...BC.spots].sort((a, b) => Math.hypot(a[0] - s.x, a[1] - s.z) - Math.hypot(b[0] - s.x, b[1] - s.z))[0];
    p.reset(x, z, yaw, 0);
    api.mw.focus(x, z, true);
    lastX = x; lastZ = z;
  }
  /** 커지는 동안 카메라를 더 멀리(w = 0~1 몫) + 늦게 물러나는 카메라를 빨리 따라오게(조작 카메라를 몇 번 더 돌림) */
  function pullCam(dt: number, w: number) {
    const C = HR.cam, GC = BC.cam;
    const d0 = C.dist, h0 = C.height;
    C.dist = d0 * (1 + (GC.pull - 1) * w); C.height = h0 * (1 + (GC.pull - 1) * 0.5 * w);
    for (let i = 1; i < GC.catch; i++) p.camUpdate(dt);
    C.dist = d0; C.height = h0;
  }

  return {
    get phase() { return phase; },
    get active() { return phase !== 'idle'; },
    /** 커지기 시작한 뒤(기다림 빼고): 이때는 실패 엔딩을 시작하지 않음(marketPlay bigOn) */
    get running() { return phase !== 'idle' && phase !== 'wait'; },
    /** marketPlay.setFull 이 부름: 안겨 있으면 내려온 뒤 시작 */
    start() { if (phase === 'idle') phase = 'wait'; },
    /** 결과 카드 몸길이(m): 빅캣을 했으면 */
    len: () => (did ? BC.scale * 0.5 : null),
    /** 결과 카드 '빅캣 와장창'(부순 조각 수) */
    count: () => (did ? breaker.broken : null),
    /** 매 화면(api.update 뒤, 그리기 전): 흔들림은 카메라 자리에 더함(다음 화면에 카메라가 다시 계산) */
    update(dt: number) {
      clock += dt;
      if (phase === 'wait') { // 엔딩은 하나만: 실패 엔딩(낮잠·이동장)이 먼저 시작됐으면 빅캣 취소 · 잡힘 어둠(0.42초) 중이면 끝날 때까지 기다림
        if (api.fail.active || api.round.over) phase = 'idle';
        else if (!p.held && !api.end.active && !api.npc?.busy) {
          if (!storyOn()) begin();
          else { phase = 'line'; lineT = 0; lineDone = false; api.hold(true); void say(SR.lines.bigcat).then(() => { lineDone = true; }); } // 이야기: 멈칫 + 자막 한 줄 → 커짐
        }
      }
      if (phase === 'line') { lineT += dt; if (lineDone && lineT >= SR.bigcat.hold) { api.hold(false); begin(); } }
      if (phase === 'grow') {
        t += dt;
        const GC = BC.cam;
        if (!moved) { if (t < GC.at) return shake(dt); moved = true; place(); backs.arm(); } // 자리 잡은 뒤: 카메라는 시장 안·철골 밑 → 볼 수 없는 뒷면 빼기
        const u = Math.min(1, (t - GC.at) / BC.grow.secs), e = ease(u), G = BC.grow;
        setCatScale(k0 * Math.pow(BC.scale / k0, e));
        api.physics.resizeCat();
        p.setGrowing(true, 1 + G.over * Math.sin(Math.PI * u) * (1 - u) * 2, 1 + G.squash * Math.sin(Math.PI * G.wobble * u) * (1 - u));
        const s = p.state;
        breaker.body(s.x, s.z, s.yaw, HR.move.half, HR.move.radius, 0, HR.move.height, cat.set(s.x, 0, s.z)); // 커지는 몸에 닿는 좌판부터 와르르
        trauma = Math.max(trauma, 0.35 * (1 - u));
        if (u >= 1) { setCatScale(BC.scale); p.setGrowing(false); api.physics.resizeCat(); phase = 'rage'; t = 0; hud.show(true); lastX = s.x; lastZ = s.z; }
        pullCam(dt, 1);
      } else if (phase === 'rage') {
        t += dt;
        if (t < BC.cam.back) pullCam(dt, 1 - ease(t / BC.cam.back));
        smashStep();
        hud.set(BC.secs - t, breaker.broken);
        if (breaker.broken >= RULES.marketEnding.bigStamp) stamp('big');
        if (t >= BC.secs) { phase = 'run'; runT = 0; hud.go(true); }
      } else if (phase === 'run') {
        smashStep();
        hud.set(0, breaker.broken);
        runToSky(dt);
      }
      if (phase === 'grow' || phase === 'rage' || phase === 'run') { flee.update(dt); frame(dt); }
      if (backs.on && (phase === 'end' || api.end.active)) backs.reset(); // 어떤 길로든 끝 장면이 시작됐으면 되돌림
      cone.update(); breaker.update(dt, camera.position); // 진열은 카메라 둘레·화면 안 것만(rules bigCat.break.decoFar · houseMarket.viewPad)
      dust.update(dt); floor.update(dt);
      shake(dt);
    },
    /** [한 판 더](marketPlay restart 맨 앞): 모두 되돌림 */
    reset() {
      if (phase === 'idle') return;
      if (phase === 'line') { hush(); api.hold(false); }
      phase = 'idle'; did = false; trauma = 0; airTop = -1; lastSwipe = null;
      hud.stop(); dust.clear(); backs.reset(); breaker.reset(); // 바꿔 끼운 색인은 나중 것부터 되돌림(뒷면 → 부서짐)
      const ws = api.world.solids;
      for (const w of walls) { const i = ws.indexOf(w); if (i >= 0) ws.splice(i, 1); }
      for (const b of humanBoxes) if (!ws.includes(b)) ws.push(b);
      humanBoxes = [];
      flee.reset(); over.reset(); floor.reset(); p.setFadeLock(false); p.setMaxSteps(6);
      useStages(MR.stages, MR.maxScale, MR.wallClimb);
      setCatScale(MR.stages[0].scale); api.physics.resizeCat(); p.setGrowing(false);
    },
    /** 그린 직후(marketBoot): 단계별 가장 많은 삼각형·그리기 기록(grow·rage·run · end = 천창 솟기 · win = 이김 엔딩 폴짝부터) */
    measure(info: { render: { triangles: number; calls: number } }) {
      const key = phase === 'grow' || phase === 'rage' || phase === 'run' ? phase : phase === 'end' ? (api.win.phase === 'rise' ? 'end' : 'win') : null;
      perf.measure(key, info, api.view ?? o.scene);
    },
    /** 시험 손잡이(__bigcat.perf): 단계마다 { tris 최대 · calls 최대 · world = 고양이 뺀 세상 최대 · cat · worst(세상 최대 화면의 덩어리별 '삼각형/물체') } · 뺀 뒷면 삼각형 수 */
    perf: () => ({ phases: perf.info(), backCut: backs.count() }),
    /** 시험·사진용: (x,y,z) 에 먼지 n 장 */
    puff: (x: number, y: number, z: number, n = 6, k = 1.3) => dust.puff(new THREE.Vector3(x, y, z), n, k),
    info: () => ({ phase, t: +t.toFixed(2), k: +catScale().toFixed(2), trauma: +trauma.toFixed(2), dust: dust.count(), hud: hud.state(), ...breaker.info(),
      flee: flee.info(), overhead: over.count(), patches: floor.count(), camY: +camera.position.y.toFixed(2), alpha: p.fadeAlpha }),
  };
}
export type Bigcat = ReturnType<typeof createBigcat>;

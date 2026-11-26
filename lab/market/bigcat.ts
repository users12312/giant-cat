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
import { createDust, createBigSfx, createBigHud } from './bigcatFx';

const BC = RULES.bigCat, MR = RULES.houseMarket, SH = BC.shake;
type Phase = 'idle' | 'wait' | 'grow' | 'rage' | 'run' | 'end';
const ease = (u: number) => u * u * (3 - 2 * u);

export function createBigcat(o: { api: MarketPlay; scene: THREE.Scene; market: Market; props: MarketProps }) {
  const { api } = o, p = api.player, camera = api.camera;
  const dust = createDust(o.scene), sfx = createBigSfx(), hud = createBigHud();
  let landN = 0, landT = 0;
  const breaker = createBreaker({
    scene: o.scene, market: o.market, props: o.props, physics: api.physics, stat: api.mw.all(),
    ev: {
      onBreak(at, n, power, domino) {
        dust.puff(at, domino ? 2 : 5, domino ? 1 : 1.3);
        sfx.crash(power, n);
        trauma = Math.min(1, trauma + SH.crash * (domino ? 0.45 : 1));
      },
      onLand(at, v, size) { // 큰 조각만 먼지(잦으면 거름)
        if (clock - landT > 0.6) { landT = clock; landN = 0; }
        if (++landN > 6) return;
        if (size > 0.35) dust.puff(at, 1, Math.min(1, size) * 0.7);
        sfx.thump(v);
      },
    },
  });
  setTimeout(() => { if (phase === 'idle') breaker.build(); }, 1500); // 부서질 조각은 시장이 뜬 뒤 쉴 때 미리 만들어 둠(시작 순간 멈칫 줄임)
  // 진열 장식 고르기(marketProps.cullDeco)는 빅캣 동안 쉼: 조각으로 날아가는 인스턴스를 이 모듈이 직접 씀
  const cull0 = o.props.cullDeco.bind(o.props);
  o.props.cullDeco = (c, f) => { if (phase === 'idle') cull0(c, f); };
  const walls: Solid[] = BC.walls.map(([x0, x1, z0, z1]) => ({ name: 'item:bigwall', x0, x1, z0, z1, y0: 0, y1: 20 })); // 'item:' = 카메라는 안 막음(catCam)
  let humanBoxes: Solid[] = [];
  let phase: Phase = 'idle', t = 0, clock = 0, k0 = 1, trauma = 0, did = false, moved = false;
  let lastSwipe: object | null = null, airTop = -1, stepDist = 0, lastX = 0, lastZ = 0, runT = 0;
  const flee: { h: NonNullable<MarketPlay['npc']>['list'][number]['h']; path: { x: number; z: number }[]; lx: number; lz: number; chk: number; alt: number }[] = [];
  const tv = new THREE.Vector3(), cat = new THREE.Vector3();

  function begin() {
    phase = 'grow'; t = 0; did = true; moved = false; k0 = catScale();
    api.round.freeze(true);
    hud.start(BC.grow.flash); sfx.rumble(BC.grow.rumble);
    trauma = SH.grow;
    useStages([BC.stage], BC.scale * 1.05, false);
    setCatScale(k0);
    breaker.arm();
    api.physics.setStage(3); // 쌀자루·손수레·상자 벽도 밀림
    const ws = api.world.solids;
    humanBoxes = ws.filter((s) => s.name === 'human');
    for (const b of humanBoxes) ws.splice(ws.indexOf(b), 1);
    ws.push(...walls);
    api.mw.focus(p.state.x, p.state.z, true);
    startFlee();
  }

  /** 상인: 기겁 → 고양이에서 가장 먼 도망 자리로 뜀(사람 조작 머리로 바꿔 길 따라 몲 — 잡기 없음) */
  function startFlee() {
    flee.length = 0;
    if (!api.npc) return;
    const c = p.catPos();
    for (const x of api.npc.list) {
      const h = x.h, m = h.brain.mover;
      h.setDriver('player'); h.icon('shock', 2.4);
      const spots = [...BC.flee].sort((a, b) => Math.hypot(b[0] - c.x, b[1] - c.z) - Math.hypot(a[0] - c.x, a[1] - c.z) + (Math.hypot(a[0] - m.pos.x, a[1] - m.pos.z) - Math.hypot(b[0] - m.pos.x, b[1] - m.pos.z)) * 0.5);
      let path: { x: number; z: number }[] = [];
      for (const [fx, fz] of spots) { const r = h.nav.path({ x: m.pos.x, z: m.pos.z }, { x: fx, z: fz }); if (r && r.length) { path = r.slice(); break; } }
      flee.push({ h, path, lx: m.pos.x, lz: m.pos.z, chk: 0, alt: 0 });
    }
  }
  function steerFlee(dt: number) {
    const c = p.catPos();
    for (const f of flee) {
      const m = f.h.brain.mover, inp = f.h.input;
      while (f.path.length && Math.hypot(f.path[0].x - m.pos.x, f.path[0].z - m.pos.z) < 0.35) f.path.shift();
      if ((f.chk += dt) > 0.5) { // 모서리에 걸려 안 움직이면 가로만·세로만으로 비껴 봄
        f.alt = f.path.length && Math.hypot(m.pos.x - f.lx, m.pos.z - f.lz) < 0.12 ? (f.alt + 1) % 3 : 0;
        f.chk = 0; f.lx = m.pos.x; f.lz = m.pos.z;
      }
      if (f.path.length) {
        let dx = f.path[0].x - m.pos.x, dz = f.path[0].z - m.pos.z;
        if (f.alt === 1) dz *= 0.1; else if (f.alt === 2) dx *= 0.1;
        const l = Math.hypot(dx, dz) || 1; inp.x = dx / l; inp.z = dz / l; inp.run = true;
        if (f.alt === 2 && f.chk > 0.25) { m.pos.x += inp.x * 1.1 * dt; m.pos.z += inp.z * 1.1 * dt; } // 그래도 걸리면 모서리를 살짝 비집고 지나감(드묾)
      }
      else { // 다 옴: 서서 고양이 쪽을 봄(떨며)
        inp.x = inp.z = 0; inp.run = false;
        const want = Math.atan2(c.x - m.pos.x, c.z - m.pos.z);
        m.yaw += Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw)) * (1 - Math.exp(-dt * 4));
      }
    }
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
    if ((api.mw.underSky(s.x, s.z) && d < 1.6) || runT > BC.end.autoRun) { phase = 'end'; hud.stop(); api.finish(); return; }
    if (p.scriptLeft() < 3) p.script([{ mx: dx / d, mz: dz / d, run: d > 2.5, n: 4 }]);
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
    /** marketPlay.setFull 이 부름: 안겨 있으면 내려온 뒤 시작 */
    start() { if (phase === 'idle') phase = 'wait'; },
    /** 결과 카드 몸길이(m): 빅캣을 했으면 */
    len: () => (did ? BC.scale * 0.5 : null),
    /** 매 화면(api.update 뒤, 그리기 전): 흔들림은 카메라 자리에 더함(다음 화면에 카메라가 다시 계산) */
    update(dt: number) {
      clock += dt;
      if (phase === 'wait' && !p.held && !api.end.active && !api.round.over) begin();
      if (phase === 'grow') {
        t += dt;
        const GC = BC.cam;
        if (!moved) { if (t < GC.at) return shake(dt); moved = true; place(); }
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
        if (t >= BC.secs) { phase = 'run'; runT = 0; hud.go(true); }
      } else if (phase === 'run') {
        smashStep();
        hud.set(0, breaker.broken);
        runToSky(dt);
      }
      if (phase === 'grow' || phase === 'rage' || phase === 'run') steerFlee(dt);
      breaker.update(dt);
      dust.update(dt);
      shake(dt);
    },
    /** [한 판 더](marketPlay restart 맨 앞): 모두 되돌림 */
    reset() {
      if (phase === 'idle') return;
      phase = 'idle'; did = false; trauma = 0; airTop = -1; lastSwipe = null;
      hud.stop(); dust.clear(); breaker.reset();
      const ws = api.world.solids;
      for (const w of walls) { const i = ws.indexOf(w); if (i >= 0) ws.splice(i, 1); }
      for (const b of humanBoxes) if (!ws.includes(b)) ws.push(b);
      humanBoxes = [];
      for (const f of flee) { f.h.input.x = f.h.input.z = 0; f.h.input.run = false; f.h.setDriver('ai'); }
      flee.length = 0;
      useStages(MR.stages, MR.maxScale, MR.wallClimb);
      setCatScale(MR.stages[0].scale); api.physics.resizeCat(); p.setGrowing(false);
    },
    /** 시험·사진용: (x,y,z) 에 먼지 n 장 */
    puff: (x: number, y: number, z: number, n = 6, k = 1.3) => dust.puff(new THREE.Vector3(x, y, z), n, k),
    info: () => ({ phase, t: +t.toFixed(2), k: +catScale().toFixed(2), trauma: +trauma.toFixed(2), dust: dust.count(), hud: hud.state(), ...breaker.info(),
      flee: flee.map((f) => ({ left: f.path.length, x: +f.h.brain.mover.pos.x.toFixed(1), z: +f.h.brain.mover.pos.z.toFixed(1) })) }),
  };
}
export type Bigcat = ReturnType<typeof createBigcat>;

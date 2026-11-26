// 빅캣 20초 — 상인 도망(lab/market/bigcat.ts 가 부름). 상인 코드(merchants.ts)는 건드리지 않고 그 몸만 잠깐 빌려 씀:
//  머리(brain)를 쉬게 하고(paused) 이 파일이 길(상인 nav A*)을 따라 직접 옮김 → 잡기·쫓기 없음.
//  깜짝(Idle_No 짧게 + 뒤로 젖힘 + 놀람 표시) → 진짜 달리기(merchantRun: 걷기 동작을 빠르게 + 큰 보폭·뒤꿈치 듦·몸 출렁임, 상체 앞으로) ·
//  팔은 머리 감싸기와 흔들며 뛰기를 번갈아 · 가끔 뒤돌아 고양이를 봄 → 먼 곳에 닿으면 웅크려 떪(고양이 쪽을 봄).
//  숫자 shared/rules/houseMarket.ts merchant.run · 도망 자리 shared/rules/bigCat.ts flee
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import type { MarketPlay } from './marketPlay';
import { createRun, type MerchantRun } from './merchantRun';

const BC = RULES.bigCat, FR = RULES.houseMarket.merchant.run;
type Human = NonNullable<MarketPlay['npc']>['list'][number]['h'];
interface One { h: Human; run: MerchantRun; path: { x: number; z: number }[]; t: number; v: number; top: number; arm: number; lx: number; lz: number; chk: number; alt: number; state: 'shock' | 'run' | 'hide' }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function createFlee(api: MarketPlay) {
  const list: One[] = [];
  const runs = new WeakMap<Human, MerchantRun>(); // 몸마다 하나(한 판 더 때도 다시 씀)
  const hp = new THREE.Vector3(), tv = new THREE.Vector3(), cat = new THREE.Vector3();
  const sv = new THREE.Vector3(), fv = new THREE.Vector3(), pole = new THREE.Vector3(); // 매 화면 새로 만들지 않게(reach 는 값을 복사함)

  function hands(o: One, w: number) { // 머리 감싸기(두 손을 머리 옆으로)
    const b = o.h.body, m = o.h.brain.mover, s = sv.set(Math.cos(m.yaw), 0, -Math.sin(m.yaw)), f = fv.set(Math.sin(m.yaw), 0, Math.cos(m.yaw));
    b.headPos(hp);
    b.reach('L', tv.copy(hp).addScaledVector(f, 0.1).addScaledVector(s, 0.12).setY(hp.y - 0.06), pole.copy(hp).addScaledVector(s, 0.45).setY(hp.y - 0.45), w);
    b.reach('R', tv.copy(hp).addScaledVector(f, 0.1).addScaledVector(s, -0.12).setY(hp.y - 0.06), pole.copy(hp).addScaledVector(s, -0.45).setY(hp.y - 0.45), w);
  }

  return {
    /** 시작: 모든 상인이 깜짝 → 고양이에서 가장 먼 도망 자리로 */
    start() {
      list.length = 0;
      if (!api.npc) return;
      const c = api.player.catPos(), n = api.npc.list.length;
      api.npc.list.forEach((x, idx) => {
        const h = x.h, m = h.brain.mover;
        h.brain.paused = true; h.icon('shock', 2.4);
        h.body.play('Idle_No_Loop', { fade: 0.15, rate: 1.6 });
        h.body.lean(-10);
        const spots = [...BC.flee].sort((a, b) => Math.hypot(b[0] - c.x, b[1] - c.z) - Math.hypot(a[0] - c.x, a[1] - c.z) + (Math.hypot(a[0] - m.pos.x, a[1] - m.pos.z) - Math.hypot(b[0] - m.pos.x, b[1] - m.pos.z)) * 0.5);
        let path: { x: number; z: number }[] = [];
        for (const [fx, fz] of spots) { const r = h.nav.path({ x: m.pos.x, z: m.pos.z }, { x: fx, z: fz }); if (r && r.length) { path = r.slice(); break; } }
        let run = runs.get(h);
        if (!run) { run = createRun(h.body); runs.set(h, run); }
        run.stop();
        const top = FR.speed[0] + (FR.speed[1] - FR.speed[0]) * (n > 1 ? idx / (n - 1) : 0.5); // 상인마다 조금씩 다른 빠르기
        list.push({ h, run, path, t: 0, v: 0, top, arm: Math.random() * (FR.cover + FR.pump), lx: m.pos.x, lz: m.pos.z, chk: 0, alt: 0, state: 'shock' });
      });
    },
    update(dt: number) {
      api.player.catPos(cat);
      for (const o of list) {
        const h = o.h, m = h.brain.mover, b = h.body;
        o.t += dt;
        if (o.state === 'shock') {
          const want = Math.atan2(cat.x - m.pos.x, cat.z - m.pos.z);
          m.yaw += wrap(want - m.yaw) * (1 - Math.exp(-dt * 10));
          b.lookAt(tv.copy(cat).setY(cat.y + 2), 1);
          if (o.t > FR.shock) { o.state = 'run'; b.lean(FR.lean); }
        } else if (o.state === 'run') {
          while (o.path.length && Math.hypot(o.path[0].x - m.pos.x, o.path[0].z - m.pos.z) < 0.35) o.path.shift();
          if (!o.path.length) { o.state = 'hide'; o.t = 0; o.v = m.v = 0; o.run.stop(); b.play('Crouch_Idle_Loop', { fade: 0.3 }); continue; }
          if ((o.chk += dt) > 0.4) { // 모서리에 걸리면 가로만·세로만으로 비껴 봄 → 그래도면 살짝 비집음
            o.alt = Math.hypot(m.pos.x - o.lx, m.pos.z - o.lz) < 0.15 ? (o.alt + 1) % 3 : 0;
            o.chk = 0; o.lx = m.pos.x; o.lz = m.pos.z;
          }
          let dx = o.path[0].x - m.pos.x, dz = o.path[0].z - m.pos.z;
          if (o.alt === 1) dz *= 0.1; else if (o.alt === 2) dx *= 0.1;
          const yaw = Math.atan2(dx, dz), turn = Math.abs(wrap(yaw - m.yaw));
          m.yaw += wrap(yaw - m.yaw) * (1 - Math.exp(-dt * FR.turn));
          o.v = Math.min(o.top * (turn > 1.2 ? 0.5 : 1), o.v + FR.accel * dt);
          const nx = m.pos.x + Math.sin(m.yaw) * o.v * dt, nz = m.pos.z + Math.cos(m.yaw) * o.v * dt;
          if (h.nav.free({ x: nx, z: nz }) || o.alt === 2) { m.pos.x = nx; m.pos.z = nz; } else o.v *= 0.5;
          // 팔: 머리 감싸기(cover 초) ↔ 흔들며 뛰기(pump 초) 번갈아
          o.arm = (o.arm + dt) % (FR.cover + FR.pump);
          const pump = o.arm > FR.cover;
          if (pump) { b.reach('L', null); b.reach('R', null); } else hands(o, 0.85);
          b.lean(pump ? FR.lean + 4 : FR.lean);
          b.lookAt(!pump && Math.sin(o.t * 1.3) > 0.55 ? tv.copy(cat).setY(cat.y + 2) : null, 0.8); // 가끔 뒤돌아 봄(머리 감쌀 때만)
          // 다리: 몸 자리를 먼저 정한 뒤 달리기 자세를 얹음(믹서 뒤 · 그리기 전)
          h.root.position.copy(m.pos); h.root.rotation.y = m.yaw;
          const rate = o.run.update(dt, o.v, true, pump);
          b.play('Walk_Loop', { fade: 0.2, rate });
        } else {
          const want = Math.atan2(cat.x - m.pos.x, cat.z - m.pos.z);
          m.yaw += wrap(want - m.yaw) * (1 - Math.exp(-dt * 4));
          b.lean(14 + Math.sin(o.t * 26) * 1.6); hands(o, 0.8); b.lookAt(tv.copy(cat).setY(cat.y + 2), 0.9);
        }
        m.v = o.v;
        h.root.position.copy(m.pos); h.root.rotation.y = m.yaw; // 머리가 쉬는 동안은 몸 자리를 여기서
      }
    },
    /** [한 판 더]: 머리를 돌려줌(상인 자리·일과는 merchants.reset 이 되돌림) */
    reset() {
      for (const o of list) { const b = o.h.body; o.run.stop(); b.lean(0); b.reach('L', null); b.reach('R', null); b.lookAt(null); o.h.brain.paused = false; }
      list.length = 0;
    },
    /** 시험용(window.__bigcat.info().flee): 상태·빠르기·달리기(run: 섞임 w · 팔 흔들기 arm · 배속 rate · 1배속 빠르기 perRate · 뜬 높이 bob) */
    info: () => list.map((o) => ({ state: o.state, left: o.path.length, v: +o.v.toFixed(2), x: +o.h.brain.mover.pos.x.toFixed(1), z: +o.h.brain.mover.pos.z.toFixed(1), run: o.run.info() })),
  };
}

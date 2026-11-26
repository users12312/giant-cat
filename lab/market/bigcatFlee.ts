// 빅캣 20초 — 상인 도망(lab/market/bigcat.ts 가 부름). 상인 코드(merchants.ts)는 건드리지 않고 그 몸만 잠깐 빌려 씀:
//  머리(brain)를 쉬게 하고(paused) 이 파일이 길(상인 nav A*)을 따라 직접 옮김 → 잡기·쫓기 없음.
//  깜짝(Idle_No 짧게 + 뒤로 젖힘 + 놀람 표시) → 머리를 감싸고 허리 숙여 빠르게 종종걸음(걷기 동작을 빠르기에 맞춰 빨리 — 뛰기 동작이 없는 모델) ·
//  가끔 뒤돌아 고양이를 봄 → 먼 곳에 닿으면 웅크려 떪(고양이 쪽을 봄). 숫자 shared/rules/bigCat.ts flee·fleeRun.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import type { MarketPlay } from './marketPlay';

const BC = RULES.bigCat, FR = BC.fleeRun;
type Human = NonNullable<MarketPlay['npc']>['list'][number]['h'];
interface One { h: Human; path: { x: number; z: number }[]; t: number; v: number; lx: number; lz: number; chk: number; alt: number; state: 'shock' | 'run' | 'hide' }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function createFlee(api: MarketPlay) {
  const list: One[] = [];
  const hp = new THREE.Vector3(), tv = new THREE.Vector3(), cat = new THREE.Vector3();

  function hands(o: One, w: number) { // 머리 감싸기(두 손을 머리 옆으로)
    const b = o.h.body, m = o.h.brain.mover, s = new THREE.Vector3(Math.cos(m.yaw), 0, -Math.sin(m.yaw)), f = new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw));
    b.headPos(hp);
    b.reach('L', tv.copy(hp).addScaledVector(f, 0.1).addScaledVector(s, 0.12).setY(hp.y - 0.06), hp.clone().addScaledVector(s, 0.45).setY(hp.y - 0.45), w);
    b.reach('R', tv.copy(hp).addScaledVector(f, 0.1).addScaledVector(s, -0.12).setY(hp.y - 0.06), hp.clone().addScaledVector(s, -0.45).setY(hp.y - 0.45), w);
  }

  return {
    /** 시작: 모든 상인이 깜짝 → 고양이에서 가장 먼 도망 자리로 */
    start() {
      list.length = 0;
      if (!api.npc) return;
      const c = api.player.catPos();
      for (const x of api.npc.list) {
        const h = x.h, m = h.brain.mover;
        h.brain.paused = true; h.icon('shock', 2.4);
        h.body.play('Idle_No_Loop', { fade: 0.15, rate: 1.6 });
        h.body.lean(-10);
        const spots = [...BC.flee].sort((a, b) => Math.hypot(b[0] - c.x, b[1] - c.z) - Math.hypot(a[0] - c.x, a[1] - c.z) + (Math.hypot(a[0] - m.pos.x, a[1] - m.pos.z) - Math.hypot(b[0] - m.pos.x, b[1] - m.pos.z)) * 0.5);
        let path: { x: number; z: number }[] = [];
        for (const [fx, fz] of spots) { const r = h.nav.path({ x: m.pos.x, z: m.pos.z }, { x: fx, z: fz }); if (r && r.length) { path = r.slice(); break; } }
        list.push({ h, path, t: 0, v: 0, lx: m.pos.x, lz: m.pos.z, chk: 0, alt: 0, state: 'shock' });
      }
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
          if (!o.path.length) { o.state = 'hide'; o.t = 0; b.play('Crouch_Idle_Loop', { fade: 0.3 }); continue; }
          if ((o.chk += dt) > 0.4) { // 모서리에 걸리면 가로만·세로만으로 비껴 봄 → 그래도면 살짝 비집음
            o.alt = Math.hypot(m.pos.x - o.lx, m.pos.z - o.lz) < 0.15 ? (o.alt + 1) % 3 : 0;
            o.chk = 0; o.lx = m.pos.x; o.lz = m.pos.z;
          }
          let dx = o.path[0].x - m.pos.x, dz = o.path[0].z - m.pos.z;
          if (o.alt === 1) dz *= 0.1; else if (o.alt === 2) dx *= 0.1;
          const yaw = Math.atan2(dx, dz), turn = Math.abs(wrap(yaw - m.yaw));
          m.yaw += wrap(yaw - m.yaw) * (1 - Math.exp(-dt * FR.turn));
          o.v = Math.min(FR.speed * (turn > 1.2 ? 0.5 : 1), o.v + FR.accel * dt);
          const nx = m.pos.x + Math.sin(m.yaw) * o.v * dt, nz = m.pos.z + Math.cos(m.yaw) * o.v * dt;
          if (h.nav.free({ x: nx, z: nz }) || o.alt === 2) { m.pos.x = nx; m.pos.z = nz; } else o.v *= 0.5;
          b.play('Walk_Loop', { fade: 0.2, rate: Math.max(1, o.v / FR.stride) });
          hands(o, 0.85);
          b.lookAt(Math.sin(o.t * 1.3) > 0.55 ? tv.copy(cat).setY(cat.y + 2) : null, 0.8); // 가끔 뒤돌아 봄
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
      for (const o of list) { const b = o.h.body; b.lean(0); b.reach('L', null); b.reach('R', null); b.lookAt(null); o.h.brain.paused = false; }
      list.length = 0;
    },
    info: () => list.map((o) => ({ state: o.state, left: o.path.length, v: +o.v.toFixed(2), x: +o.h.brain.mover.pos.x.toFixed(1), z: +o.h.brain.mover.pos.z.toFixed(1) })),
  };
}

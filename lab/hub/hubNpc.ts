// 광장을 돌아다니는 AI 고양이 몇(rules.hub.npc): 꾸미기를 아무거나 입고, 광장 안 아무 곳으로 걸어가 잠깐 서서 두리번(가끔 고양이를 올려다봄)·
// 고양이 앞에선 가끔 만세. 곡괭이는 없음(옷 'butler' = 곡괭이 숨김). 몸은 lod.ts 가 거리별로(광장은 사람이 적어 거의 가까이 단계).
import * as THREE from 'three';
import { createAvatar } from '../../src/miner/avatar';
import type { MinerLod } from '../../src/miner/lod';
import type { Cat2Miner } from '../../src/miner/cat2';
import { dressCat2 } from '../../src/miner/cat2Cos';
import { ITEMS, type ItemId } from '../../shared/reward';
import { RULES } from '../../shared/rules';
import { rng } from '../../src/world/shops/kit';
import { CAT_C, constrain, inWater } from './hubPlace';

const HAT = RULES.duel.teamHat;
const WALK = 2.6, TURN = 8; // 걷기 m/초 · 몸 돌리기(1/초)

interface Npc { m: Cat2Miner; x: number; z: number; tx: number; tz: number; wait: number; yaw: number; v: number; look: THREE.Vector3 | null }

export function createHubNpcs(scene: THREE.Scene, lod: MinerLod, ms: number, catR: () => number) {
  const rand = rng(Date.now() % 100000);
  const pick = (slot: 'tail' | 'ear' | 'neck' | 'back') => { const l = ITEMS.filter((i) => i.slot === slot); return l.length ? (l[Math.floor(rand() * l.length)].id as ItemId) : null; };
  const list: Npc[] = [];
  const spot = (out: { x: number; z: number }) => { // 광장 안 빈 곳(고양이 몸·호수 밖)
    for (let i = 0; i < 20; i++) {
      const a = rand() * Math.PI * 2, r = 8 + rand() * 13; out.x = Math.sin(a) * r; out.z = Math.cos(a) * r;
      if (!inWater(out.x, out.z, 1.1) && Math.hypot(out.x - CAT_C.x, out.z - CAT_C.z) > catR() + 2) return out;
    }
    out.x = 10; out.z = 8; return out;
  };
  for (let i = 0; i < RULES.hub.npc; i++) {
    const col = HAT[i % 3 === 2 ? 1 : 0], m = createAvatar(col) as Cat2Miner;
    m.root.scale.setScalar(ms); m.setOutfit('butler');
    if (m.body) dressCat2(m, { tail: rand() < 0.7 ? pick('tail') : null, ear: rand() < 0.6 ? pick('ear') : null, neck: rand() < 0.4 ? pick('neck') : null, back: rand() < 0.25 ? pick('back') : null });
    scene.add(m.root); lod.track(m, col);
    const p = spot({ x: 0, z: 0 }), n: Npc = { m, x: p.x, z: p.z, tx: p.x, tz: p.z, wait: rand() * 3, yaw: rand() * 6, v: 0, look: null };
    m.root.position.set(n.x, 0, n.z); m.root.rotation.y = n.yaw;
    list.push(n);
  }
  const look = new THREE.Vector3();
  return {
    update(dt: number, me: THREE.Vector3) {
      for (const n of list) {
        const dx = n.tx - n.x, dz = n.tz - n.z, d = Math.hypot(dx, dz);
        if (n.wait > 0) {
          n.wait -= dt; n.v = Math.max(0, n.v - dt * 6);
          if (n.wait <= 0) { const t = spot({ x: 0, z: 0 }); n.tx = t.x; n.tz = t.z; n.look = null; n.m.lookAt(null); }
        } else if (d < 0.4) { // 닿음: 잠깐 서서 고양이를 올려다보거나 나를 봄, 고양이 가까이면 가끔 만세
          n.wait = 2 + rand() * 5;
          const nearCat = Math.hypot(n.x - CAT_C.x, n.z - CAT_C.z) < catR() + 6;
          if (rand() < 0.55) { n.look = look.set(CAT_C.x, 9 + rand() * 3, CAT_C.z).clone(); n.m.lookAt(n.look); }
          else if (Math.hypot(me.x - n.x, me.z - n.z) < 8) n.m.lookAt(me.clone().setY(1.2));
          if (nearCat && rand() < 0.35) n.m.cheer(); else if (rand() < 0.15) n.m.hop();
        } else {
          n.v = Math.min(WALK, n.v + dt * 5);
          n.x += (dx / d) * n.v * dt; n.z += (dz / d) * n.v * dt;
          const want = Math.atan2(dx, dz), diff = Math.atan2(Math.sin(want - n.yaw), Math.cos(want - n.yaw));
          n.yaw += diff * Math.min(1, TURN * dt);
        }
        const p = { x: n.x, z: n.z }; constrain(p, 0.45, catR());
        if (Math.hypot(p.x - n.x, p.z - n.z) > 0.02 && n.wait <= 0) { n.tx = p.x; n.tz = p.z; } // 막히면 그 자리를 목표로(다음에 새로 고름)
        n.x = p.x; n.z = p.z;
        n.m.root.position.set(n.x, 0, n.z); n.m.root.rotation.y = n.yaw;
        n.m.setWalk(n.v > 0.1 ? 1.2 * (n.v / WALK) : 0);
        n.m.update(dt);
      }
    },
  };
}

// 맵 시험용 NPC 광부: 광산 → 진상품 가게 → 냥님 앞 → (반복). 사람이 몰린 느낌·성능 확인용.
import * as THREE from 'three';
import { createMiner, Miner } from '../src/miner/miner';
import { MAP, Zone, Blocker } from './mapWorld';

type Step = 'toMine' | 'mine' | 'toShop' | 'shop' | 'toCat' | 'throw';
interface Npc { m: Miner; pos: THREE.Vector3; target: THREE.Vector3; step: Step; wait: number; speed: number }

const HATS = [0xf0b030, 0x7fc4ff, 0xff8fa3, 0x9be08a, 0xffa85c, 0xc9a2ff];

export function createNpcs(scene: THREE.Scene, count: number, zones: Zone[], minerScale: number,
  onThrow: (from: THREE.Vector3) => void) {
  const ores = zones.filter((z) => z.kind === 'ore');
  const shop = zones.find((z) => z.kind === 'snack')!;
  const cat = zones.find((z) => z.kind === 'cat')!;
  const npcs: Npc[] = [];
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const jitter = (p: THREE.Vector3, r: number) => p.clone().add(new THREE.Vector3(rnd(-r, r), 0, rnd(-r, r)));
  const steps: Step[] = ['toMine', 'mine', 'toShop', 'shop', 'toCat', 'throw'];

  for (let i = 0; i < count; i++) {
    const m = createMiner(HATS[i % HATS.length]);
    m.root.scale.setScalar(minerScale);
    const pos = new THREE.Vector3(rnd(-MAP.halfW + 2, MAP.halfW - 2), 0, rnd(-4 * 1.6, MAP.south - 3));
    scene.add(m.root);
    const n: Npc = { m, pos, target: pos.clone(), step: steps[Math.floor(Math.random() * 6)], wait: rnd(0, 2), speed: rnd(7, 10) };
    pick(n); npcs.push(n);
  }

  function pick(n: Npc) {
    if (n.step === 'toMine') n.target = jitter(ores[Math.floor(Math.random() * ores.length)].pos, 1.2).add(new THREE.Vector3(1.2, 0, 0));
    else if (n.step === 'toShop') n.target = jitter(shop.pos, 2);
    else if (n.step === 'toCat') n.target = jitter(cat.pos, cat.r * 0.8);
  }

  return {
    update(dt: number, blockers: Blocker[]) {
      for (const n of npcs) {
        const moving = n.step === 'toMine' || n.step === 'toShop' || n.step === 'toCat';
        if (moving) {
          const d = n.target.clone().sub(n.pos); d.y = 0;
          const dist = d.length();
          if (dist < 0.4) { n.step = steps[(steps.indexOf(n.step) + 1) % 6]; n.wait = n.step === 'mine' ? rnd(2, 4) : rnd(0.6, 1.5); }
          else {
            d.multiplyScalar(Math.min(dist, n.speed * dt) / dist);
            n.pos.add(d);
            n.m.root.rotation.y = Math.atan2(d.x, d.z);
            pushOut(n.pos, blockers, 0.5);
          }
          n.m.setWalk(dist < 0.4 ? 0 : 1.4);
        } else {
          n.m.setWalk(0);
          n.wait -= dt;
          if (n.step === 'mine' && Math.random() < dt * 1.6) n.m.swing();
          if (n.step === 'throw' && Math.random() < dt * 5) { onThrow(n.pos); n.m.root.rotation.y = Math.atan2(MAP.catPos.x - n.pos.x, MAP.catPos.z - n.pos.z); }
          if (n.wait <= 0) { n.step = steps[(steps.indexOf(n.step) + 1) % 6]; pick(n); }
        }
        n.m.root.position.copy(n.pos);
        n.m.root.position.y = groundY(n.pos);
        n.m.update(dt);
      }
    },
  };
}

/** 원 모양 막힘에서 밀어내기 */
export function pushOut(p: THREE.Vector3, blockers: Blocker[], r: number) {
  for (const b of blockers) {
    const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), min = b.r + r;
    if (d < min && d > 1e-4) { p.x = b.x + (dx / d) * min; p.z = b.z + (dz / d) * min; }
  }
}

/** 앞마당 단 위는 높이 1.2 */
export function groundY(p: THREE.Vector3) {
  return Math.hypot(p.x - MAP.catPos.x, p.z - MAP.catPos.z) < MAP.daisR ? MAP.daisH : 0;
}

// 집사 손에 드는 물건(catPhysics 에서 나눔, 11-26 ⑤): 들고 감 carryProp · 제자리 restoreProp · 새 자리로 옮겨 놓음 secureProp(안전장치·의자 가져오기)
//  · 닫힌 수납장에 치워 넣음 stowProp(잡힌 뒤 아빠가 근처 물건을 치움 — 한 판 동안 사라짐) · 한 판 새로 시작하면 옮긴 제자리를 처음대로 resetHomes.
import type * as THREE from 'three';
import * as CANNON from 'cannon-es';

interface CarryItem {
  id: string; body: CANNON.Body; mesh: THREE.Object3D; home: CANNON.Vec3; homeQ: CANNON.Quaternion; home0?: CANNON.Vec3;
  broken: boolean; eaten?: boolean; hand: THREE.Object3D | null; big?: unknown;
  shards: { body: CANNON.Body; mesh: THREE.Mesh }[]; rubble?: THREE.Mesh | null;
}
interface Ctx<T extends CarryItem> {
  items: T[]; w: CANNON.World; scene: THREE.Scene;
  big: { restore(it: T): void; step(it: T, dt: number): void };
  restore(it: T): void; surfaceUnder(x: number, z: number): number;
  clearBreak?(id: string): void; // 작은 물건 조각·자국 치우기(catShatter)
}

export function makeCarry<T extends CarryItem>(c: Ctx<T>) {
  const find = (id: string) => c.items.find((i) => i.id === id);
  const keep = (it: T) => { if (!it.home0) it.home0 = it.home.clone(); };
  return {
    /** 집사가 주워 들고 감(hand = 손 자리) / null 이면 제자리에 내려놓음. 깨진 것은 조각을 치우고 온전한 것을 들고 감(새 것으로 바꿔 놓는 셈) */
    carryProp(id: string, hand: THREE.Object3D | null) {
      const it = find(id); if (!it) return;
      if (hand) {
        for (const s of it.shards) { c.w.removeBody(s.body); c.scene.remove(s.mesh); s.mesh.geometry.dispose(); }
        it.shards = [];
        if (it.rubble) { c.scene.remove(it.rubble); it.rubble.geometry.dispose(); it.rubble = null; }
        c.clearBreak?.(id);
        if (!it.broken) c.w.removeBody(it.body);
        it.broken = true; // 물리에서 빠진 상태(목록·칠 대상에서 빠짐)
        it.mesh.visible = true; it.hand = hand;
        if (it.big) { c.big.restore(it); it.mesh.quaternion.set(it.homeQ.x, it.homeQ.y, it.homeQ.z, it.homeQ.w); c.big.step(it, 0); } // 바로 세워 듦(막힘 상자는 비움)
      } else { it.hand = null; c.restore(it); }
    },
    restoreProp(id: string) { const it = find(id); if (it) c.restore(it); },
    /** 안전장치·의자 가져오기: 아빠가 물건을 이 자리(at = 놓는 면 높이)로 옮김 → 그 자리가 새 제자리(한 판 새로 시작하면 처음 자리로) */
    secureProp(id: string, at: THREE.Vector3) {
      const it = find(id); if (!it) return;
      keep(it);
      const h0 = it.home0!;
      it.home.set(at.x, at.y + (h0.y - (it.big ? 0 : c.surfaceUnder(h0.x, h0.z))), at.z);
      c.restore(it);
    },
    /** 닫힌 수납장에 치워 넣음(들고 있던 것): 한 판 동안 사라짐(칠 것·치울 것에서 빠짐) */
    stowProp(id: string) {
      const it = find(id); if (!it) return;
      if (!it.broken) c.w.removeBody(it.body);
      it.hand = null; it.broken = true; it.eaten = true; it.mesh.visible = false;
    },
    /** 한 판 새로: 옮겨 둔 제자리를 처음대로(부르고 나서 모두 restore) */
    resetHomes() { for (const it of c.items) if (it.home0) { it.home.copy(it.home0); it.home0 = undefined; } },
  };
}

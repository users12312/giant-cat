// 내 광부 발맛: 발이 땅에 닿는 박자(miner.onStep)마다 작은 발소리 + 발밑 먼지 한 줌.
// 땅 종류 셋(풀 · 벽돌길·광장 · 광산)마다 소리와 먼지 색이 다르다. 달리면 조금 크게, 멈출 때·방향을 확 틀 때 먼지를 조금 더.
// 먼지는 mapBits 풀(미리 만든 칸, 그리기 1번). 남의 광부는 소리·먼지 없음(소리가 겹쳐 시끄럽고 폰이 힘듦).
import * as THREE from 'three';
import { uiSfx } from '../src/ui/soundBtn';
import { roadSegs } from '../src/world/town/village';
import { PLAZA } from '../shared/mapPoints';
import { createBits, facetGeo } from './mapBits';
import type { Miner } from '../src/miner/miner';
import type { MineArea } from './mapMine';

/** 연출 숫자(게임 숫자 아님) */
export const STEP_FX = {
  vol: [0.5, 0.8] as const, // 걷기 · 달리기 발소리 크기
  pitchVar: 0.05, // 걸음마다 음 높이 ±
  pool: 20,
  size: [0.13, 0.19] as const, // 먼지 한 줌 크기(m): 걷기 · 달리기
  life: 0.32,
  stopN: 4, turnN: 3, // 멈춤 · 방향 틂 먼지 수
  turnRad: 1.5, // 이만큼(라디안) 확 틀면 먼지
  color: { grass: 0xdcd2ad, road: 0xd9d0c6, mine: 0xa99a88 } as Record<Ground, number>,
};
type Ground = 'grass' | 'road' | 'mine';

export interface Footsteps { update(dt: number, pos: THREE.Vector3, baseSpeed: number): void }

export function createFootsteps(scene: THREE.Scene, area: MineArea, me: Miner): Footsteps {
  const F = STEP_FX, sfx = uiSfx();
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, opacity: 0.8, depthWrite: false });
  const dust = createBits(scene, facetGeo(1, 0.8), mat, F.pool, 'fx-dust');
  const segs = roadSegs();
  function ground(x: number, z: number): Ground {
    if (area.open(x, z)) return 'mine';
    if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r) return 'road';
    for (const s of segs) { // 선분까지 거리 ≤ 너비/2
      const dx = s.x2 - s.x1, dz = s.z2 - s.z1, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - s.x1) * dx + (z - s.z1) * dz) / L2));
      if (Math.hypot(x - s.x1 - dx * t, z - s.z1 - dz * t) <= s.w / 2) return 'road';
    }
    return 'grass';
  }

  const p = new THREE.Vector3(), v = new THREE.Vector3();
  let side = 1;
  /** 발밑 먼지 n 줌. push = 앞(+)·뒤(-)로 밀리는 세기 */
  function puff(n: number, size: number, push: number, g: Ground) {
    const r = me.root, yaw = r.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (let i = 0; i < n; i++) {
      const sx = n > 1 ? (i / (n - 1) - 0.5) * 0.5 : side * 0.12;
      p.set(r.position.x + fz * sx + fx * 0.05, r.position.y + 0.06, r.position.z - fx * sx + fz * 0.05);
      v.set(fx * push + (Math.random() - 0.5) * 0.5, 0.35 + Math.random() * 0.3, fz * push + (Math.random() - 0.5) * 0.5);
      dust.spawn(p, v, { size: size * (0.8 + Math.random() * 0.4), life: F.life * (0.85 + Math.random() * 0.3), color: F.color[g], mode: 1, g: -0.4, drag: 3 });
    }
  }
  me.onStep((run) => {
    const g = ground(me.root.position.x, me.root.position.z);
    sfx.footstep(g, run > 0.5 ? F.vol[1] : F.vol[0], 1 + (Math.random() * 2 - 1) * F.pitchVar);
    side = -side;
    puff(run > 0.5 ? 2 : 1, run > 0.5 ? F.size[1] : F.size[0], -0.6 - run * 0.6, g);
  });

  const last = new THREE.Vector3(), lag = new THREE.Vector2();
  let first = true, fastAgo = 9, stopped = true, turnCd = 0;
  return {
    update(dt, pos, base) {
      if (first) { last.copy(pos); first = false; }
      const vx = (pos.x - last.x) / Math.max(dt, 1e-3), vz = (pos.z - last.z) / Math.max(dt, 1e-3), sp = Math.hypot(vx, vz);
      last.copy(pos);
      turnCd -= dt; fastAgo += dt;
      if (sp > base * 0.7) { fastAgo = 0; stopped = false; }
      // 멈춤: 빨리 가다가 0.2초 안에 거의 섬 → 앞으로 미끄러지는 먼지
      if (!stopped && sp < base * 0.2) { stopped = true; if (fastAgo < 0.2) puff(F.stopN, F.size[1], 0.9, ground(pos.x, pos.z)); }
      // 방향 틂: 지금 방향과 조금 전 방향(천천히 따라오는 값)이 크게 다르면
      if (sp > base * 0.4) {
        const a = Math.atan2(vx, vz);
        if (lag.lengthSq() > 0) {
          let d = Math.abs(a - Math.atan2(lag.x, lag.y)); if (d > Math.PI) d = 2 * Math.PI - d;
          if (d > F.turnRad && turnCd <= 0) { turnCd = 0.4; puff(F.turnN, F.size[1], -0.4, ground(pos.x, pos.z)); }
        }
        const k = 1 - Math.exp(-8 * dt);
        lag.x += (vx / sp - lag.x) * k; lag.y += (vz / sp - lag.y) * k;
      } else lag.set(0, 0);
      dust.update(dt);
    },
  };
}

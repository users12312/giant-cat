// 맵 속 광산: 광산 모델을 맵에 놓고, 세계 ↔ 광산 로컬 좌표·바닥 높이·이동 막기·카메라를 맡는다.
// 광산 로컬: 입구 = 원점, +z = 바깥, 굴은 -z. 맵에서는 y축으로 90도 돌려 놓아 로컬 +z 가 세계 +x(동쪽, 광장 쪽)가 된다.
// 광산은 이미 실제 m 단위라 맵 배율(K) 그룹이 아니라 scene 에 바로 넣는다.
import * as THREE from 'three';
import { buildMine, FOOTPRINT } from '../src/world/mine/index';
import type { Mine } from '../src/world/mine/index';

const ROT = Math.PI / 2;
const C = Math.cos(ROT), S = Math.sin(ROT);

export interface XZ { x: number; z: number }
export interface MineArea {
  mine: Mine;
  /** 산이 땅을 덮는 둘레(세계 x,z). 맵 땅에 이 모양 구멍을 낸다 */
  footprint: [number, number][];
  toLocal(x: number, z: number, out?: XZ): XZ;
  toWorld(lx: number, lz: number, out?: XZ): XZ;
  /** 굴 안 바닥 높이(세계 좌표를 넣는다). 굴 밖이면 null */
  groundY(x: number, z: number): number | null;
  /** 굴 안이거나 입구 문턱이면 true (서쪽 경계선을 넘어도 되는 곳) */
  open(x: number, z: number): boolean;
  /** 굴 깊은 곳(조명을 줄일 곳) */
  deep(x: number, z: number): boolean;
  /** 입구 근처·굴 안이면 로컬에서 벽·산·소품 막기를 적용하고 true. 멀면 건드리지 않고 false */
  constrain(pos: THREE.Vector3, r?: number): boolean;
  /** 굴 안에서 카메라가 벽·천장 밖으로 안 나가게(세계 좌표 그대로 넣는다) */
  fitCamera(head: THREE.Vector3, cam: THREE.Vector3): void;
}

/** (ox, oz) = 입구의 세계 자리 */
export function createMineArea(scene: THREE.Scene, ox: number, oz: number): MineArea {
  const mine = buildMine();
  mine.group.position.set(ox, 0, oz);
  mine.group.rotation.y = ROT;
  scene.add(mine.group);

  const toLocal = (x: number, z: number, out: XZ = { x: 0, z: 0 }): XZ => {
    const dx = x - ox, dz = z - oz;
    out.x = dx * C - dz * S; out.z = dx * S + dz * C;
    return out;
  };
  const toWorld = (lx: number, lz: number, out: XZ = { x: 0, z: 0 }): XZ => {
    out.x = ox + lx * C + lz * S; out.z = oz - lx * S + lz * C;
    return out;
  };

  const _a: XZ = { x: 0, z: 0 };
  const _p = new THREE.Vector3(), _h = new THREE.Vector3(), _c = new THREE.Vector3();

  const footprint = FOOTPRINT.map(([x, z]) => { const w = toWorld(x, z); return [w.x, w.z] as [number, number]; });

  return {
    mine, footprint, toLocal, toWorld,
    groundY(x, z) { const l = toLocal(x, z, _a); return mine.groundY(l.x, l.z); },
    open(x, z) {
      const l = toLocal(x, z, _a);
      return mine.inside(l.x, l.z) || (Math.abs(l.x) < 4 && l.z < 3 && l.z > -1);
    },
    deep(x, z) { const l = toLocal(x, z, _a); return l.z < -4 && mine.inside(l.x, l.z); },
    constrain(pos, r = 0.5) {
      const l = toLocal(pos.x, pos.z, _a);
      if (Math.abs(l.x) > 30 || l.z > 12 || l.z < -80) return false;
      _p.set(l.x, pos.y, l.z);
      mine.clampInside(_p, r);
      for (const b of mine.blockers) {
        const dx = _p.x - b.x, dz = _p.z - b.z, d = Math.hypot(dx, dz), m = b.r + r;
        if (d < m && d > 1e-4) { _p.x = b.x + (dx / d) * m; _p.z = b.z + (dz / d) * m; }
      }
      const w = toWorld(_p.x, _p.z, _a);
      pos.x = w.x; pos.z = w.z;
      return true;
    },
    fitCamera(head, cam) {
      const lh = toLocal(head.x, head.z, _a); _h.set(lh.x, head.y, lh.z);
      const lc = toLocal(cam.x, cam.z, _a); _c.set(lc.x, cam.y, lc.z);
      mine.fitCamera(_h, _c);
      const w = toWorld(_c.x, _c.z, _a);
      cam.set(w.x, _c.y, w.z);
    },
  };
}

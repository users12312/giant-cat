// 냥님 털 덩어리: 떨어뜨리기(냥님이 클수록 덩어리도 크게) · 개수 상한(넘으면 오래된 것부터 사라짐) · 줍기.
import * as THREE from 'three';
import { RULES } from '../shared/rules';
import { MAP } from './mapWorld';
import { groundY } from './mapNpc';
import type { MineArea } from './mapMine';

const CFG = RULES.fur;
const PICK_R = 1.3; // 줍는 거리(덩어리 반지름에 더해진다)

interface Fur { m: THREE.Mesh; r: number; seed: number }

export interface FurSet {
  /** 냥님 둘레 바닥에 n 개 떨어뜨린다. catLen = 냥님 몸길이(m), size = 지금 크기 배율 */
  drop(n: number, catLen: number, size: number): void;
  /** 매 프레임: 둥실 돌리고, pos 가 닿은 털을 주워 개수를 돌려준다 */
  update(dt: number, pos: THREE.Vector3): number;
  readonly count: number;
}

/** 크기 배율 → 털 덩어리 반지름(m) */
export function furRadius(size: number) {
  return Math.min(CFG.maxRadius, CFG.baseRadius * (1 + Math.max(0, size - 1) * CFG.sizeGrow));
}

export function createFurSet(scene: THREE.Scene, area: MineArea): FurSet {
  const geo = new THREE.SphereGeometry(1, 8, 6); // 단위 구, 크기는 mesh.scale 로
  const mat = new THREE.MeshStandardMaterial({ color: 0xffd9a8, roughness: 1, emissive: 0x553311 });
  const furs: Fur[] = [];
  const p = new THREE.Vector3();

  return {
    get count() { return furs.length; },
    drop(n, catLen, size) {
      const r = furRadius(size);
      const bodyR = catLen * 0.38 + 0.6; // 냥님 몸 막힘 원(mapLab pushOut)과 같게: 안쪽에 떨어지면 못 줍는다
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, d = bodyR + 1 + Math.random() * (catLen * 0.4 + 2);
        const m = new THREE.Mesh(geo, mat);
        p.set(
          THREE.MathUtils.clamp(MAP.catPos.x + Math.cos(a) * d, -MAP.halfW + 1.5, MAP.halfW - 1.5),
          0,
          Math.min(MAP.catPos.z + Math.abs(Math.sin(a)) * d * 0.9 + 2, MAP.south - 2),
        );
        m.position.copy(p); m.scale.set(r, r * 0.75, r); m.castShadow = true;
        scene.add(m); furs.push({ m, r, seed: Math.random() * 6 });
        while (furs.length > CFG.maxCount) scene.remove(furs.shift()!.m); // 오래된 것부터 사라짐
      }
    },
    update(dt, pos) {
      let got = 0;
      const now = performance.now() / 300;
      for (let i = furs.length - 1; i >= 0; i--) {
        const f = furs[i];
        f.m.rotation.y += dt * 2;
        f.m.position.y = groundY(f.m.position, area) + f.r * 0.75 + 0.05 + Math.sin(now + f.seed) * 0.08 * (1 + f.r);
        if (Math.hypot(f.m.position.x - pos.x, f.m.position.z - pos.z) < PICK_R + f.r) {
          scene.remove(f.m); furs.splice(i, 1); got++;
        }
      }
      return got;
    },
  };
}

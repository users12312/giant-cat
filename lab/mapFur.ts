// 냥님 털 덩어리: 떨어뜨리기(냥님이 클수록 덩어리도 크게) · 개수 상한(넘으면 오래된 것부터 사라짐) · 줍기.
// 혼자 모드: 가까이 가면 바로 줍는다. 온라인 모드(mapOnline.ts): 털은 서버가 정해 주고(put), 가까이 가면 서버에 "줍겠다"고 물어본다(update 의 ask).
// 지우는 것도 서버가 "누가 주웠다"고 알려 줄 때(take)만 한다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RULES, catBodyRadius } from '../shared/rules';
import { MAP } from './mapWorld';
import { groundY } from './mapNpc';
import { headZ } from './mapGiant';
import type { MineArea } from './mapMine';

const CFG = RULES.fur;
const PICK_R = RULES.town.fur.pickReach; // 줍는 거리(m). 혼자 모드는 덩어리 반지름을 더한다
const ASK_SEC = 0.6; // 온라인: 같은 털을 서버에 다시 물어보기까지

/** id 0 = 혼자 모드 털, 1 이상 = 서버 털 번호. p = 자리, rot = y축 돌림, d2 = 카메라까지 거리²(그리는 순서용) */
interface Fur { p: THREE.Vector3; rot: number; r: number; seed: number; id: number; asked: number; d2: number }

const _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const AXIS_Y = new THREE.Vector3(0, 1, 0);

export interface FurSet {
  /** 냥님 둘레 바닥에 n 개 떨어뜨린다. catLen = 냥님 몸길이(m), size = 지금 크기 배율 */
  drop(n: number, catLen: number, size: number): void;
  /** 온라인: 서버가 정한 털 하나를 (x, z) 에 놓는다. size = 냥님 크기 배율(덩어리 크기용) */
  put(id: number, x: number, z: number, size: number): void;
  /** 온라인: 서버가 없앤 털 지우기 */
  take(id: number): void;
  /** 모두 지우기(다시 접속해서 서버가 털 목록을 새로 줄 때) */
  clear(): void;
  /**
   * 매 프레임: 둥실 돌리고, 닿은 털을 줍는다.
   * ask 가 없으면(혼자 모드) 바로 주워서 개수를 돌려준다. ask 가 있으면 서버 털은 줍지 않고 ask(id) 로 물어보기만 한다(0 을 돌려줌).
   */
  update(dt: number, pos: THREE.Vector3, ask?: (id: number) => void): number;
  readonly count: number;
}

/** 크기 배율 → 털 덩어리 반지름(m) */
export function furRadius(size: number) {
  return Math.min(CFG.maxRadius, CFG.baseRadius * (1 + Math.max(0, size - 1) * CFG.sizeGrow));
}

export function createFurSet(scene: THREE.Scene, area: MineArea): FurSet {
  // 솜털 뭉치: 작은 구 3개를 합친 모양(단위 크기, 실제 크기는 인스턴스 행렬의 크기로)
  const geo = mergeGeometries(([[0, 0, 0, 1], [0.55, -0.12, 0.2, 0.62], [-0.45, -0.1, -0.3, 0.55]] as const).map(([x, y, z, s]) =>
    new THREE.SphereGeometry(s, 8, 5).translate(x, y, z)), false)!;
  const mat = new THREE.MeshStandardMaterial({ color: CFG.color, roughness: 1, emissive: 0x8a7458, emissiveIntensity: 0.35, transparent: true, opacity: CFG.opacity });
  const furs: Fur[] = []; // 오래된 것부터(상한을 넘으면 앞에서 지움)

  // 모든 털을 InstancedMesh 하나로 그린다(그리기 1번). 칸 수 = 털 상한
  const im = new THREE.InstancedMesh(geo, mat, CFG.maxCount);
  im.name = 'fur';
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.count = 0; im.visible = false;
  im.frustumCulled = false; // 흩어져 있어서 한 덩어리로 자르지 않는다
  scene.add(im);
  // 반투명이라 먼 털부터 그린다(따로 그릴 때 렌더러가 하던 정렬). 카메라 자리는 지난번 그릴 때 것
  const camPos = new THREE.Vector3();
  let haveCam = false;
  im.onBeforeRender = (_r, _sc, cam) => { camPos.setFromMatrixPosition(cam.matrixWorld); haveCam = true; };
  const order: Fur[] = [];

  /** 털 목록 → 인스턴스 칸 */
  function sync() {
    const n = furs.length;
    im.count = n; im.visible = n > 0;
    if (n === 0) return;
    order.length = 0;
    for (const f of furs) { f.d2 = haveCam ? f.p.distanceToSquared(camPos) : 0; order.push(f); }
    if (haveCam) order.sort((a, b) => b.d2 - a.d2);
    for (let i = 0; i < n; i++) {
      const f = order[i];
      im.setMatrixAt(i, _m.compose(f.p, _q.setFromAxisAngle(AXIS_Y, f.rot), _s.set(f.r, f.r * 0.8, f.r)));
    }
    im.instanceMatrix.addUpdateRange(0, n * 16);
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere(); // 다른 반투명 물체와의 그리는 순서용
  }

  function add(id: number, x: number, z: number, r: number) {
    furs.push({ p: new THREE.Vector3(x, 0, z), rot: 0, r, seed: Math.random() * 6, id, asked: 0, d2: 0 });
    while (furs.length > CFG.maxCount) furs.shift(); // 오래된 것부터 사라짐
    sync();
  }

  return {
    get count() { return furs.length; },
    drop(n, catLen, size) {
      const r = furRadius(size);
      const bodyR = catBodyRadius(size); // 냥님 몸 막힘 원(mapLab pushOut)과 같은 식: 안쪽에 떨어지면 못 줍는다
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, d = bodyR + 1 + Math.random() * (catLen * 0.4 + 2);
        if (size >= RULES.giant.anchor.startSize) { // 거대: 몸이 북쪽으로 밀려났으니 입(앞끝) 앞 마당에 떨어진다
          const sp = Math.min(MAP.halfW - 3, 4 + catLen * 0.12);
          add(0, THREE.MathUtils.clamp(MAP.catPos.x + Math.cos(a) * sp * Math.random(), -MAP.halfW + 1.5, MAP.halfW - 1.5), Math.min(headZ(size) + 5 + Math.abs(Math.sin(a)) * (4 + catLen * 0.08), MAP.south - 2), r);
          continue;
        }
        add(
          0,
          THREE.MathUtils.clamp(MAP.catPos.x + Math.cos(a) * d, -MAP.halfW + 1.5, MAP.halfW - 1.5),
          Math.min(MAP.catPos.z + Math.abs(Math.sin(a)) * d * 0.9 + 2, MAP.south - 2),
          r,
        );
      }
    },
    put(id, x, z, size) {
      if (furs.some((f) => f.id === id)) return;
      add(id, x, z, furRadius(size));
    },
    take(id) {
      const i = furs.findIndex((f) => f.id === id);
      if (i < 0) return;
      furs.splice(i, 1);
      sync();
    },
    clear() {
      furs.length = 0;
      sync();
    },
    update(dt, pos, ask) {
      let got = 0;
      const t = performance.now();
      const bob = t / 300;
      for (let i = furs.length - 1; i >= 0; i--) {
        const f = furs[i];
        f.rot += dt * 2;
        f.p.y = groundY(f.p, area) + f.r * 0.75 + 0.05 + Math.sin(bob + f.seed) * 0.08 * (1 + f.r);
        const d = Math.hypot(f.p.x - pos.x, f.p.z - pos.z);
        if (f.id !== 0 && ask) {
          // 서버 털: 서버 검사(pickReach + 여유) 안에 들어오게 덩어리 반지름은 더하지 않는다
          if (d < PICK_R && t - f.asked > ASK_SEC * 1000) { f.asked = t; ask(f.id); }
        } else if (d < PICK_R + f.r) {
          furs.splice(i, 1); got++;
        }
      }
      sync();
      return got;
    },
  };
}

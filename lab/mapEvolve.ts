// 진화 연출(청년냥 → 왕냥): 0.6초 동안 하얀 빛 구 + 옛 모델 작아짐 → 새 모델 통통 튀며 커짐.
import * as THREE from 'three';
import type { Cat } from '../src/cat/cat';

export const EVO_TIME = 0.6; // 연출 길이(초)

/** 뒤로 살짝 넘쳤다 돌아오는 곡선 (0 → 1, 중간에 1.1쯤) */
function easeOutBack(x: number) {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export interface Evolution {
  readonly active: boolean;
  /** from 을 to 로 바꾼다. center·radius = 빛 구의 자리와 기준 반지름. onSwap = 절반쯤 모델이 바뀐 순간 */
  start(from: Cat, to: Cat, center: THREE.Vector3, radius: number, onSwap: (now: Cat) => void): void;
  /** 매 프레임 호출. 지금 보이는 고양이에 곱할 크기 배율을 돌려준다(연출 중이 아니면 1) */
  update(dt: number): number;
}

export function createEvolution(scene: THREE.Scene): Evolution {
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false,
  });
  const glow = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), glowMat);
  glow.visible = false;
  scene.add(glow);

  let from: Cat | null = null, to: Cat | null = null;
  let t = 0, radius = 1, swapped = false;
  let onSwap: (now: Cat) => void = () => {};

  return {
    get active() { return from !== null; },
    start(a, b, center, r, cb) {
      from = a; to = b; t = 0; radius = r; swapped = false; onSwap = cb;
      glow.position.copy(center);
      glow.visible = true;
    },
    update(dt) {
      if (!from || !to) return 1;
      t += dt;
      const p = Math.min(t / EVO_TIME, 1);
      // 빛: 커지면서 가운데에서 가장 밝고 끝에서 사라짐
      glow.scale.setScalar(radius * (0.3 + 1.1 * p));
      glowMat.opacity = Math.sin(Math.PI * p) * 0.95;
      // 절반: 모델 바꿔치기. 지금 동작·자리·방향을 새 모델로 이어 줌
      if (!swapped && p >= 0.5) {
        swapped = true;
        to.root.position.copy(from.root.position);
        to.root.quaternion.copy(from.root.quaternion);
        const now = from.current();
        to.play(to.available.includes(now) ? now : 'idle', 0);
        scene.remove(from.root);
        scene.add(to.root);
        onSwap(to);
      }
      let mul: number;
      if (p < 0.5) { const x = p / 0.5; mul = 1 - x * x; } // 옛 모델: 작아지며 사라짐
      else mul = easeOutBack((p - 0.5) / 0.5); // 새 모델: 통통 튀며 커짐
      if (p >= 1) { glow.visible = false; from = to = null; return 1; }
      return mul;
    },
  };
}

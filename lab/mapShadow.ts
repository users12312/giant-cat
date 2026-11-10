// 그림자 판 맞추기: 진짜 그림자는 냥님(과 큰 밥그릇)만 드리우므로, 그림자 카메라를 내 광부가 아니라 냥님 몸에 딱 맞춘다.
//  - 좁게 잡으니 같은 판 크기로 훨씬 또렷하다(예전: 내 둘레 80m 를 2048 판에 → 이제 1배 냥님은 28m).
//  - 그 상자 밖 화소는 그림자 계산(5번 읽기)을 건너뛴다 → 화면 대부분인 땅·건물이 가벼워진다.
//  - 냥님이 거대해져도 몸 전체 그림자가 잘리지 않는다(예전엔 내 둘레 80m 밖은 그림자가 끊겼다).
// 빛이 비추는 방향(SUN_OFFSET)은 그대로라 밝기·색은 달라지지 않는다.
import * as THREE from 'three';
import { SUN_OFFSET } from './mapLook';

const MIN_R = 14; // 상자 반폭 하한(m). 너무 좁으면 가장자리가 칼같이 날카로워져서 부드러운 느낌이 죽는다
const BODY_K = 0.8, BODY_PAD = 3; // 반폭 = 몸길이 × BODY_K + BODY_PAD (꼬리·기지개까지 들어오게)
const BACK = 10; // 빛 자리는 상자 뒤로 이만큼 더 물러남(m)
const SOFT_M = 0.045; // 그림자 가장자리 부드러움(m). 판 한 칸 크기가 달라져도 이 폭이 되게 radius 를 맞춘다
const BIAS_M = 0.06; // 깊이 여유(m). 예전 값(-0.0004 × 깊이 범위 150m)과 같은 거리
const REFIT = 0.02; // 반폭·깊이가 이 비율 넘게 달라질 때만 다시 맞춘다(자랄 때 그림자가 떨리지 않게)

export interface ShadowFit {
  /** 매 프레임. center = 냥님 몸 가운데(x·z, 바닥 기준), len = 몸길이(m), baseY = 앉은 높이, extraR = 밥그릇까지 넣을 반폭(없으면 0) */
  update(center: THREE.Vector3, len: number, baseY: number, extraR: number): void;
}

export function createShadowFit(sun: THREE.DirectionalLight): ShadowFit {
  const cam = sun.shadow.camera, dir = new THREE.Vector3(), c = new THREE.Vector3();
  let r0 = -1, far0 = -1, size0 = -1;
  return {
    update(center, len, baseY, extraR) {
      const r = Math.max(MIN_R, len * BODY_K + BODY_PAD, extraR);
      dir.copy(SUN_OFFSET).normalize();
      c.set(center.x, baseY + len * 0.35, center.z);
      const d = r + BACK;
      sun.target.position.copy(c);
      sun.position.copy(c).addScaledVector(dir, d);
      // 멀리: 몸 꼭대기에서 땅까지 빛 방향으로 내려간 거리(해가 낮을수록 그림자가 길다)
      const far = d + (c.y + r) / Math.max(0.15, dir.y) + 5;
      const size = sun.shadow.mapSize.x;
      if (Math.abs(r - r0) <= r0 * REFIT && Math.abs(far - far0) <= far0 * REFIT && size === size0) return;
      r0 = r; far0 = far; size0 = size;
      cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.near = 1; cam.far = far;
      cam.updateProjectionMatrix();
      sun.shadow.bias = -BIAS_M / (far - 1);
      sun.shadow.radius = THREE.MathUtils.clamp(SOFT_M / ((2 * r) / size), 1, 2.5);
    },
  };
}

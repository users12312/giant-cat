// 화면 안 고르기(11-27 그리기 줄이기): 카메라 절두체 + 여유(기본 m + 거리 × 몫 — 카메라가 조금 돌거나 흔들려도 가장자리에서 튀어나오지 않게).
//  쓰는 곳: bigcatPieces(빅캣 동안 진열 — 종류마다 화면 밖 인스턴스 빼기 → 다 빠진 종류는 그리기 호출도 없음). 움직이는 물건은 marketItems 의 BatchedMesh 가 스스로 뺌.
//  숫자 rules/houseMarket.ts viewPad.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';

const VP = RULES.houseMarket.viewPad;

export function createViewCone(camera: THREE.Camera) {
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sp = new THREE.Sphere();
  const dir = new THREE.Vector3(), lastDir = new THREE.Vector3(), lastPos = new THREE.Vector3(1e9, 0, 0);
  return {
    /** 매 화면 한 번(지난 화면 카메라 행렬로 — 여유가 그 차이를 덮음) */
    update() {
      pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      fr.setFromProjectionMatrix(pm);
      dir.set(0, 0, -1).applyQuaternion(camera.quaternion);
    },
    /** 자리 p · 반지름 r(m) 인 것이 화면 안(여유 포함)인가 */
    sees(p: THREE.Vector3, r: number) {
      sp.center.copy(p);
      sp.radius = r + VP.base + p.distanceTo(camera.position) * VP.k;
      return fr.intersectsSphere(sp);
    },
    /** 지난 고르기 뒤 카메라가 move m 넘게 움직였거나 여유 각의 반 넘게 돌았나(그렇다면 지금 자리를 기억) */
    moved(move: number) {
      const turned = dir.dot(lastDir) < Math.cos(Math.atan(VP.k) * 0.5);
      if (!turned && camera.position.distanceToSquared(lastPos) < move * move) return false;
      lastPos.copy(camera.position); lastDir.copy(dir);
      return true;
    },
  };
}
export type ViewCone = ReturnType<typeof createViewCone>;

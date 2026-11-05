// 머리(+목)가 목표(내 광부·손가락)를 부드럽게 따라봄. 각도 제한이 있어 뒤는 안 봄.
import * as THREE from 'three';

export interface LookAt { setTarget(p: THREE.Vector3 | null): void; update(dt: number): void }

const MAX_YAW = THREE.MathUtils.degToRad(55);
const MAX_PITCH = THREE.MathUtils.degToRad(30);

export function createLookAt(head: THREE.Bone, neck: THREE.Bone | null): LookAt {
  let target: THREE.Vector3 | null = null;
  let weight = 0; // 0 = 동작 그대로, 1 = 완전히 봄
  const yawPitch = new THREE.Vector2();
  const want = new THREE.Vector2();
  const headPos = new THREE.Vector3();
  const local = new THREE.Vector3();
  const parentInv = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  // 모델마다 머리 '앞' 방향이 다름 → 처음 자세에서 머리→머리끝 방향을 앞쪽으로 추정
  const fwd = new THREE.Vector3(0, 0, 1);
  const child = head.children.find((c) => (c as THREE.Bone).isBone);
  if (child && child.position.lengthSq() > 1e-10) fwd.copy(child.position).normalize();
  const baseQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), fwd);
  const baseInv = baseQ.clone().invert();

  return {
    setTarget(p) { target = p ? p.clone() : null; },
    update(dt) {
      weight += ((target ? 1 : 0) - weight) * Math.min(1, dt * 3);
      if (weight < 0.01) return;
      if (target) {
        head.getWorldPosition(headPos);
        parentInv.copy(head.parent!.matrixWorld).invert();
        local.copy(target).applyMatrix4(parentInv).sub(head.position);
        local.applyQuaternion(baseInv); // 모델 앞방향 기준으로
        want.set(
          THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -MAX_YAW, MAX_YAW),
          THREE.MathUtils.clamp(-Math.atan2(local.y, Math.hypot(local.x, local.z)), -MAX_PITCH, MAX_PITCH),
        );
      }
      // 고양이는 머리를 '휙' 돌리고 멈춤 → 빠른 따라가기 + 강한 감쇠
      yawPitch.lerp(want, Math.min(1, dt * 6));
      const share = neck ? 0.6 : 1;
      e.set(yawPitch.y * share * weight, yawPitch.x * share * weight, 0);
      q.setFromEuler(e);
      head.quaternion.multiply(baseQ.clone().multiply(q).multiply(baseInv));
      if (neck) {
        e.set(yawPitch.y * 0.4 * weight, yawPitch.x * 0.4 * weight, 0);
        neck.quaternion.multiply(baseQ.clone().multiply(q.setFromEuler(e)).multiply(baseInv));
      }
    },
  };
}

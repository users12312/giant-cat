// 머리(+목)가 목표(내 광부·손가락)를 부드럽게 따라봄. 각도 제한이 있어 뒤는 안 봄.
import * as THREE from 'three';

export interface LookAt {
  /** engaged=true 면 계속 쳐다봄(쓰다듬기·밥 줄 때). 아니면 잠깐 보고 딴청 */
  setTarget(p: THREE.Vector3 | null, engaged?: boolean): void;
  /** 매 프레임 동작(mixer) 갱신 전에 호출: 지난 프레임에 우리가 더한 회전을 되돌림 */
  begin(): void;
  update(dt: number): void;
}

const MAX_YAW = THREE.MathUtils.degToRad(55);
const MAX_PITCH = THREE.MathUtils.degToRad(30);

export function createLookAt(head: THREE.Bone, neck: THREE.Bone | null): LookAt {
  let target: THREE.Vector3 | null = null;
  let engaged = false;
  let weight = 0; // 0 = 동작 그대로, 1 = 완전히 봄
  // 시선 주기: 잠깐 보고(2~4초) 딴청(3~7초)
  let glancing = false;
  let timer = 1 + Math.random() * 2;
  const headBase = head.quaternion.clone();
  const neckBase = neck ? neck.quaternion.clone() : null;
  const yawPitch = new THREE.Vector2();
  const want = new THREE.Vector2();
  const headPos = new THREE.Vector3();
  const local = new THREE.Vector3();
  const parentInv = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  // 모델마다 머리 '앞' 방향이 다름 → 처음 자세에서 머리→머리끝 방향을 앞쪽으로 추정
  const fwd = new THREE.Vector3(0, 0, 1);
  const kids = head.children.filter((c) => (c as THREE.Bone).isBone);
  const child = kids.find((c) => /end/i.test(c.name)) ?? kids[0]; // 새 모델: head_end = 코끝 방향
  if (child && child.position.lengthSq() > 1e-10) fwd.copy(child.position).normalize();
  const baseQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), fwd);
  const baseInv = baseQ.clone().invert();
  const rot = new THREE.Quaternion(); // 매 프레임 새로 만들지 않는 임시 값

  return {
    setTarget(p, eng = false) {
      if (p) { if (!target) { glancing = true; timer = 2 + Math.random() * 2; } target = target ? target.copy(p) : p.clone(); }
      else target = null;
      engaged = eng;
    },
    begin() {
      head.quaternion.copy(headBase);
      if (neck && neckBase) neck.quaternion.copy(neckBase);
    },
    update(dt) {
      timer -= dt;
      if (timer <= 0) { glancing = !glancing; timer = glancing ? 2 + Math.random() * 2 : 3 + Math.random() * 4; }
      const wantLook = !!target && (engaged || glancing);
      weight += ((wantLook ? 1 : 0) - weight) * Math.min(1, dt * 2.5);
      // 이번 프레임 동작이 만든 자세를 기준으로 저장
      headBase.copy(head.quaternion);
      if (neck && neckBase) neckBase.copy(neck.quaternion);
      if (weight < 0.01) return;
      if (target) {
        head.getWorldPosition(headPos); // headPos 는 안 쓰지만, 아래가 읽는 부모 행렬을 최신으로 만든다(지우지 말 것)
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
      head.quaternion.multiply(rot.copy(baseQ).multiply(q).multiply(baseInv));
      if (neck) {
        e.set(yawPitch.y * 0.4 * weight, yawPitch.x * 0.4 * weight, 0);
        neck.quaternion.multiply(rot.copy(baseQ).multiply(q.setFromEuler(e)).multiply(baseInv));
      }
    },
  };
}

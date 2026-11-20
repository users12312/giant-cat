// 다리 끝 맞추기(두 뼈 IK): 동작이 만든 다리 자세에서 발볼을 delta(세상 좌표)만큼 옮긴다(앞발 치기·디딘 발 고정).
// 위팔(upperarm_L)·아래팔(forearm_L)만 돌리고, 앞발(paw_L)의 세상 방향은 동작 그대로 둔다 → 발 모양은 동작 그대로.
// 팔꿈치가 굽는 면은 동작의 굽음 방향을 따른다. 동작(mixer)이 다음 프레임에 뼈를 다시 쓰므로 쌓이지 않는다.
import * as THREE from 'three';

const v = () => new THREE.Vector3();
const A = v(), B = v(), Cw = v(), T = v(), ab = v(), at = v(), pole = v(), nb = v(), tmp = v();
const q = new THREE.Quaternion(), qw = new THREE.Quaternion(), pawW = new THREE.Quaternion(), pq = new THREE.Quaternion();

export function rotateWorld(bone: THREE.Bone, rot: THREE.Quaternion) {
  bone.getWorldQuaternion(qw);
  qw.premultiply(rot);
  bone.parent!.getWorldQuaternion(pq);
  bone.quaternion.copy(pq.invert().multiply(qw));
  bone.updateMatrixWorld(true);
}

/** 다리 하나: 앞다리 FL·FR(위팔·아래팔·앞발·앞발가락) / 뒷다리 HL·HR(넓적다리·정강이·발·발가락) */
export function createLegIk(bones: Map<string, THREE.Bone>, leg: 'FL' | 'FR' | 'HL' | 'HR') {
  const side = leg[1], front = leg[0] === 'F';
  const up = bones.get((front ? 'upperarm_' : 'thigh_') + side), fore = bones.get((front ? 'forearm_' : 'shin_') + side);
  const paw = bones.get((front ? 'paw_' : 'foot_') + side), toe = bones.get((front ? 'ftoe_' : 'toe_') + side);
  if (!up || !fore || !paw || !toe) return null;
  return {
    /** 발볼(앞발가락 뼈 머리) 세상 위치 */
    ball(out: THREE.Vector3) { return toe.getWorldPosition(out); },
    /** 발볼을 delta 만큼 옮김(세상 좌표). 팔 길이를 넘으면 닿는 데까지 */
    solve(delta: THREE.Vector3) {
      if (delta.lengthSq() < 1e-8) return;
      up.getWorldPosition(A); fore.getWorldPosition(B); paw.getWorldPosition(Cw);
      paw.getWorldQuaternion(pawW);
      T.copy(Cw).add(delta);
      const la = A.distanceTo(B), lb = B.distanceTo(Cw);
      at.subVectors(T, A);
      const d = THREE.MathUtils.clamp(at.length(), Math.abs(la - lb) + 1e-4, la + lb - 1e-4);
      at.normalize();
      // 굽음 방향: 지금 팔꿈치가 어깨-손목 선에서 벗어난 쪽
      ab.subVectors(B, A);
      tmp.subVectors(Cw, A).normalize();
      pole.copy(ab).addScaledVector(tmp, -ab.dot(tmp));
      pole.addScaledVector(at, -pole.dot(at));
      if (pole.lengthSq() < 1e-10) return;
      pole.normalize();
      const cosA = THREE.MathUtils.clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1);
      nb.copy(A).addScaledVector(at, la * cosA).addScaledVector(pole, la * Math.sqrt(1 - cosA * cosA));
      // 위팔: A→B 를 A→새 팔꿈치로
      q.setFromUnitVectors(ab.normalize(), tmp.subVectors(nb, A).normalize());
      rotateWorld(up, q);
      // 아래팔: 새 팔꿈치→손목을 새 팔꿈치→목표로
      fore.getWorldPosition(B); paw.getWorldPosition(Cw);
      q.setFromUnitVectors(ab.subVectors(Cw, B).normalize(), tmp.subVectors(T, B).normalize());
      rotateWorld(fore, q);
      // 앞발 방향은 동작 그대로
      paw.parent!.getWorldQuaternion(pq);
      paw.quaternion.copy(pq.invert().multiply(pawW));
      paw.updateMatrixWorld(true);
    },
  };
}
export const createPawIk = (bones: Map<string, THREE.Bone>) => createLegIk(bones, 'FL');
export type PawIk = NonNullable<ReturnType<typeof createLegIk>>;

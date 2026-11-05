// 꼬리 스프링 사슬: 동작이 정한 꼬리 각도를 '목표'로 두고, 실제 각도는 스프링으로 늦게 따라감.
// 몸이 돌면 꼬리가 휘청하고, 가만있을 땐 끝이 살랑거림.
import * as THREE from 'three';

export interface TailSpring { begin(): void; update(dt: number): void; setMood(m: 'calm' | 'happy' | 'annoyed'): void }

export function createTailSpring(chain: THREE.Bone[]): TailSpring {
  // 뿌리부터 끝 순서로 정렬(부모 깊이)
  const depth = (b: THREE.Object3D) => { let d = 0; let p = b.parent; while (p) { d++; p = p.parent; } return d; };
  const bones = [...chain].sort((a, b) => depth(a) - depth(b));
  const base = bones.map((b) => b.quaternion.clone());
  const state = bones.map(() => ({ q: new THREE.Quaternion(), v: new THREE.Vector3(), init: false }));
  const prevWorld = bones.map(() => new THREE.Quaternion());
  let t = 0;
  let mood: 'calm' | 'happy' | 'annoyed' = 'calm';
  const tmp = new THREE.Quaternion();
  const sway = new THREE.Quaternion();
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisX = new THREE.Vector3(1, 0, 0);

  return {
    setMood(m) { mood = m; },
    begin() { bones.forEach((b, i) => b.quaternion.copy(base[i])); },
    update(dt) {
      if (dt <= 0) return;
      bones.forEach((b, i) => base[i].copy(b.quaternion)); // 동작이 만든 자세 저장
      t += dt;
      const stiff = mood === 'annoyed' ? 90 : 38; // 스프링 세기
      const damp = mood === 'annoyed' ? 9 : 7; // 흔들림 줄이기
      bones.forEach((bone, i) => {
        const s = state[i];
        const f = (i + 1) / bones.length; // 끝으로 갈수록 크게
        // 동작이 정한 목표 + 살랑(끝으로 갈수록 늦게 전달되는 물결)
        const amp = (mood === 'happy' ? 0.28 : mood === 'annoyed' ? 0.45 : 0.12) * f;
        const freq = mood === 'annoyed' ? 3.2 : mood === 'happy' ? 1.6 : 0.7;
        sway.setFromAxisAngle(axisY, Math.sin(t * freq * Math.PI * 2 - i * 0.9) * amp);
        tmp.copy(bone.quaternion).multiply(sway);
        if (!s.init) { s.q.copy(tmp); s.init = true; }
        // 부모가 움직인 만큼 반대로 끌려가는 관성
        bone.parent?.getWorldQuaternion(prevWorld[i]);
        // 각속도 스프링 (쿼터니언 차이를 회전벡터로)
        const diff = tmp.clone().multiply(s.q.clone().invert());
        if (diff.w < 0) { diff.x *= -1; diff.y *= -1; diff.z *= -1; diff.w *= -1; }
        const ang = 2 * Math.acos(Math.min(1, diff.w));
        const sinH = Math.sqrt(Math.max(1e-9, 1 - diff.w * diff.w));
        const err = new THREE.Vector3(diff.x / sinH, diff.y / sinH, diff.z / sinH).multiplyScalar(ang);
        s.v.addScaledVector(err, stiff * (1 - f * 0.4) * dt).multiplyScalar(Math.exp(-damp * dt));
        const w = s.v.length();
        if (w > 1e-6) s.q.premultiply(tmp.setFromAxisAngle(s.v.clone().divideScalar(w), w * dt));
        s.q.normalize();
        bone.quaternion.copy(s.q);
        void axisX;
      });
    },
  };
}

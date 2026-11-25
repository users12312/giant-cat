// 살아 있는 몸 얹기(절차적, 동작 위에): ① 도는 쪽으로 몸을 기울이고(구르기) 척추·목·머리를 그쪽으로 휘고 꼬리는 반대로
// ② 속도가 붙을 때 앞으로 살짝 쏠림(멈출 땐 뒤로) ③ 작은 몸이 빨리 걸을 때 몸통·머리의 잔떨림을 걸러 냄(동작을 7배로 돌리면
//    머리 끄덕임이 20Hz 로 화면 60Hz 에서 깜빡여 보임 → 짧게 늦춰 부드럽게). 값은 모두 부드럽게 따라가서 툭 바뀌지 않음.
// 숫자 RULES.houseSize.lean. 동작(mixer)이 매 프레임 뼈를 다시 쓰므로 쌓이지 않는다.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import type { CatState } from '../../shared/houseMove';
import { runWeight } from '../../shared/houseMove';
import { rotateWorld } from './catIk';

const L = RULES.houseSize.lean, D2R = Math.PI / 180;
const BEND: [string, number][] = [['spine1', 0.12], ['spine2', 0.18], ['chest', 0.2], ['neck', 0.22], ['head', 0.28]]; // 휨을 나눠 줌(머리 쪽이 먼저)
const CALM = ['hips', 'spine1', 'spine2', 'chest', 'neck', 'head']; // 아주 빨리 돌릴 때만(rate > calmFrom). 다리가 끌리는 몫은 발 고정이 붙잡음

export function createLean(root: THREE.Object3D, bones: Map<string, THREE.Bone>) {
  let yaw0 = NaN, speed0 = 0, roll = 0, bend = 0, pitch = 0, calmW = 0;
  const smoothQ = new Map<string, THREE.Quaternion>();
  const UP = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  const follow = (cur: number, want: number, tau: number, dt: number) => cur + (want - cur) * (1 - Math.exp(-dt / tau));

  return {
    reset() { yaw0 = NaN; roll = bend = pitch = 0; smoothQ.clear(); },
    /** 뿌리 기울기(구르기·숙임): catPlayer 가 root.rotation 에 넣음 */
    get roll() { return roll; },
    get pitch() { return pitch; },
    /** 잔떨림 거르기 세기(0~1): 이만큼 발 고정을 넉넉히 */
    get calm() { return calmW; },
    /** 동작·시선을 입힌 뒤, 발 고정 전에 부름 */
    apply(s: CatState, dt: number, rate: number) {
      if (dt <= 0) return;
      const ground = s.mode === 'move' || s.mode === 'stop';
      const w = Number.isNaN(yaw0) ? 0 : Math.atan2(Math.sin(s.yaw - yaw0), Math.cos(s.yaw - yaw0)) / dt; // 도는 빠르기(라디안/초, + = 왼쪽)
      const acc = (s.speed - speed0) / dt;
      yaw0 = s.yaw; speed0 = s.speed;
      // ① 돌 때: 옆으로 쏠리는 힘(속도×도는 빠르기)만큼 안쪽으로 기울고, 도는 빠르기만큼 몸을 휨
      const lat = ground ? s.speed * w : 0;
      roll = follow(roll, THREE.MathUtils.clamp(-lat * L.roll, -L.rollMax * D2R, L.rollMax * D2R), L.tau, dt);
      bend = follow(bend, ground ? THREE.MathUtils.clamp(w * L.bend, -L.bendMax * D2R, L.bendMax * D2R) : 0, L.tau, dt);
      // ② 속도가 붙으면 앞으로(머리 쪽이 아래로), 줄면 뒤로 살짝
      pitch = follow(pitch, s.mode === 'move' ? THREE.MathUtils.clamp(acc * L.pitch, -L.pitchMax * D2R, L.pitchMax * D2R) + RULES.houseSize.gait.runLean * D2R * runWeight(s.speed) : 0, L.tau * 1.5, dt); // + 뛸 때 늘 조금 숙임
      if (Math.abs(bend) > 1e-4) {
        for (const [n, k] of BEND) {
          const b = bones.get(n); if (!b) continue;
          rotateWorld(b, q.setFromAxisAngle(UP, bend * k));
        }
        const t = bones.get('tail1');
        if (t) rotateWorld(t, q.setFromAxisAngle(UP, -bend * 0.5)); // 꼬리는 반대로 휙
      }
      // ③ 빨리 걸을 때 몸통·머리 잔떨림 거르기(재생 빠르기가 클수록 조금 더 늦춤)
      calmW = follow(calmW, s.mode === 'move' ? THREE.MathUtils.smoothstep(rate, L.calmFrom, L.calmFrom + 1.5) : 0, 0.15, dt);
      const tau = Math.min(L.calmMax, L.calm * rate);
      for (const n of CALM) {
        const b = bones.get(n); if (!b) continue;
        let sq = smoothQ.get(n);
        if (!sq) { smoothQ.set(n, sq = b.quaternion.clone()); continue; }
        sq.slerp(b.quaternion, 1 - Math.exp(-dt / Math.max(1e-3, tau)));
        if (calmW > 0.01) b.quaternion.slerp(sq, calmW);
        else sq.copy(b.quaternion);
      }
      root.updateMatrixWorld(true);
    },
  };
}
export type Lean = ReturnType<typeof createLean>;

// 뛰면서 앞발(자세만, 11-27): 걸음·뛰기 동작 위에 한쪽 앞발만 IK 로 얹는다 — 다른 세 다리는 걸음 그대로 디딤.
// 길: 제자리 → 들어 올려 안쪽으로 당김(W) → 물건을 지나(H, 맞는 순간) → 바깥으로 쓸어냄(F) → 제자리. 물건이 없으면 앞 아래쪽 허공을 쓸음.
// 맞히기·힘은 lab/house/catTopple.ts(물리 쪽), 시간·쪽은 shared/houseMove.ts 의 s.swat. 숫자 RULES.houseMission.swat
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import type { CatState } from '../../shared/houseMove';
import { createLegIk } from './catIk';

const SW = RULES.houseMission.swat;
const sm = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

export function createSwatPose(bones: Map<string, THREE.Bone>) {
  const ikL = createLegIk(bones, 'FL'), ikR = createLegIk(bones, 'FR');
  const shL = bones.get('upperarm_L'), shR = bones.get('upperarm_R'), foL = bones.get('forearm_L'), foR = bones.get('forearm_R'), pwL = bones.get('paw_L'), pwR = bones.get('paw_R');
  const S = new THREE.Vector3(), E = new THREE.Vector3(), P = new THREE.Vector3(), ball = new THREE.Vector3();
  const left = new THREE.Vector3(), fwd = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const H = new THREE.Vector3(), Wp = new THREE.Vector3(), F = new THREE.Vector3(), want = new THREE.Vector3(), d = new THREE.Vector3();
  return {
    /** 발 고정에서 뺄 다리 */
    leg: (s: CatState) => (s.swat ? (s.swat.side > 0 ? 'FL' : 'FR') : undefined),
    /** 자세가 정해진 뒤(걸음·발 고정 다음): aim = 칠 물건 맞는 점(세상) 또는 null */
    apply(s: CatState, aim: THREE.Vector3 | null) {
      const sw = s.swat;
      if (!sw) return;
      const L = sw.side > 0;
      const ik = L ? ikL : ikR, sh = L ? shL : shR, fo = L ? foL : foR, pw = L ? pwL : pwR;
      if (!ik || !sh || !fo || !pw) return;
      sh.getWorldPosition(S); fo.getWorldPosition(E); pw.getWorldPosition(P);
      const arm = S.distanceTo(E) + E.distanceTo(P) * 1.25; // 어깨 → 발볼 대충 길이
      ik.ball(ball);
      left.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw)).multiplyScalar(sw.side); // 앞발 쪽 바깥
      fwd.set(Math.sin(s.yaw), 0, Math.cos(s.yaw));
      // 맞는 점 H: 물건(어깨에서 팔 길이 안으로) 또는 앞 아래 허공
      if (aim) {
        H.copy(aim).sub(S);
        if (H.length() > arm * 0.97) H.setLength(arm * 0.97);
        H.add(S);
      } else H.copy(S).addScaledVector(fwd, arm * 0.7).addScaledVector(up, -arm * 0.45).addScaledVector(left, arm * 0.12);
      // 들어 올려 안쪽(W) → H → 바깥으로 쓸어냄(F)
      Wp.copy(H).addScaledVector(left, -arm * 0.32).addScaledVector(up, arm * 0.3).addScaledVector(fwd, -arm * 0.08);
      F.copy(H).addScaledVector(left, arm * 0.42).addScaledVector(up, arm * 0.1).addScaledVector(fwd, arm * 0.08);
      const u = Math.min(1, sw.t / SW.dur), h = SW.hit;
      if (u < h) want.lerpVectors(Wp, H, sm(0.1, 1, u / h));
      else want.lerpVectors(H, F, sm(0, 1, (u - h) / (1 - h) * 1.4));
      const w = sm(0, 0.22, u) * (1 - sm(0.78, 1, u)); // 들고 · 내려놓기
      ik.solve(d.subVectors(want, ball).multiplyScalar(w));
    },
  };
}

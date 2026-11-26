// 아빠 품에 안긴 고양이 자세(11-26 ⑤-4): 사람 몸을 가로질러 안김(고개는 아빠 왼쪽 또는 오른쪽 — 들어 올릴 때 가까운 쪽),
// 배 밑 두 받침점(앞 = 앞다리 바로 뒤 가슴 밑 · 뒤 = 뒷다리 위 엉덩이 밑)이 아빠 두 손에 얹힘 → 서 있는 동작 그대로 다리가 아래로 늘어지고,
// 아빠가 움직이는 쪽 반대로 다리·꼬리가 흔들림(진자) · 꼬리는 아래로 처짐. 무릎 위(lap)는 예전처럼 식빵.
// 수의사 안내(손 하나는 앞다리 뒤 가슴 밑, 다른 손은 엉덩이·뒷다리를 받침, 몸에 붙여 안기)를 따름 — 보고서·docs 참고.
import * as THREE from 'three';
import { HR } from '../../shared/houseScale';
import { rotateWorld } from './catIk';
import type { CatState } from '../../shared/houseMove';
import { WRIGGLE_BONES } from './catWriggle';

const BELLY = 0.37; // 어깨·엉덩이 관절 높이 → 배 밑까지(모델 단위)
const BEHIND = 0.12; // 앞 받침점 = 어깨 관절에서 이만큼 뒤(앞다리 바로 뒤 가슴 밑)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function createHeld(root: THREE.Object3D, bones: Map<string, THREE.Bone>) {
  const B = (n: string) => bones.get(n);
  const v = () => new THREE.Vector3();
  const a = v(), b = v(), f = v(), k = v(), hv = v(), prev = v(), L = v(), F = v();
  const hq = new THREE.Quaternion(), q = new THREE.Quaternion();
  let side = 1, swing = 0, swingV = 0, first = true;
  // 늘어뜨리는 뼈: 동작에 그 뼈 줄이 없으면 믹서가 되돌리지 않아 돌림이 쌓이므로, 돌리기 전 값을 기억했다가 다음 화면 동작 전에 되돌림
  const DANGLE = ['upperarm_L', 'upperarm_R', 'thigh_L', 'thigh_R', 'tail1', 'tail2', 'tail3', ...WRIGGLE_BONES.filter((n) => !n.startsWith('tail2'))]; // + 버둥 몸짓 뼈(catWriggle)
  const saved = new Map<string, THREE.Quaternion>();
  const mid = (n1: string, n2: string, out: THREE.Vector3) => { B(n1)?.getWorldPosition(a); B(n2)?.getWorldPosition(b); return out.copy(a).add(b).multiplyScalar(0.5); };
  /** 배 밑 받침점 둘(세계): 앞(가슴 밑) · 뒤(엉덩이 밑) */
  function points(front: THREE.Vector3, back: THREE.Vector3) {
    const u = HR.unit;
    mid('upperarm_L', 'upperarm_R', front); mid('thigh_L', 'thigh_R', back);
    F.copy(front).sub(back).setY(0).normalize();
    front.addScaledVector(F, -BEHIND * u); front.y -= BELLY * u; back.y -= BELLY * u;
    return [front, back] as const;
  }
  const dadYaw = (held: THREE.Object3D) => { held.getWorldQuaternion(hq); hv.set(0, 0, 1).applyQuaternion(hq); return Math.atan2(hv.x, hv.z); };
  const turn = (bone: THREE.Bone | undefined, axis: THREE.Vector3, ang: number) => { if (bone && Math.abs(ang) > 1e-4) rotateWorld(bone, q.setFromAxisAngle(axis, ang)); };
  return {
    points,
    /** 안기 시작: 고양이가 지금 보는 쪽에 가까운 가로 방향을 고름 */
    start(s: CatState, held: THREE.Object3D) { side = Math.sign(wrap(s.yaw - dadYaw(held))) || 1; swing = swingV = 0; first = true; saved.clear(); },
    /** 내려놓음: 기억한 뼈 값을 되돌림 */
    stop() { for (const [n, sq] of saved) B(n)?.quaternion.copy(sq); saved.clear(); },
    /** 손 자리(held)에 받침점 가운데를 맞춤. pose = 동작을 입힘(applyPose) · after = 늘어뜨린 뒤 더 얹을 몸짓(버둥, L·F = 고양이 왼쪽·앞) */
    place(s: CatState, held: THREE.Object3D, dt: number, pose: (dt: number) => void, after?: (L: THREE.Vector3, F: THREE.Vector3) => void) {
      held.getWorldPosition(k);
      const want = dadYaw(held) + side * Math.PI / 2;
      s.yaw += wrap(want - s.yaw) * (1 - Math.exp(-dt * 6));
      s.mode = 'move'; s.speed = 0;
      s.x = k.x; s.z = k.z; s.y = s.ground = k.y;
      for (const [n, sq] of saved) B(n)?.quaternion.copy(sq);
      pose(dt);
      for (const n of DANGLE) { const bn = B(n); if (bn) saved.set(n, (saved.get(n) ?? new THREE.Quaternion()).copy(bn.quaternion)); }
      const [fr, bk] = points(f, a.clone());
      const cx = (fr.x + bk.x) / 2, cz = (fr.z + bk.z) / 2, cy = (fr.y + bk.y) / 2;
      s.x += k.x - cx; s.z += k.z - cz; s.y += k.y - cy; s.ground = s.y;
      root.position.set(s.x, s.y, s.z);
      root.updateMatrixWorld(true);
      // 늘어진 다리·꼬리: 아빠가 움직이는 쪽 반대로 흔들림(용수철 진자)
      L.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw)); F.set(Math.sin(s.yaw), 0, Math.cos(s.yaw));
      const vel = first || dt <= 0 ? 0 : -(k.x - prev.x) * L.x / dt - (k.z - prev.z) * L.z / dt; // 고양이 오른쪽으로 가는 빠르기
      prev.copy(k); first = false;
      const target = THREE.MathUtils.clamp(vel * 0.45, -0.45, 0.45);
      swingV += ((target - swing) * 55 - swingV * 7) * dt; swing += swingV * dt;
      for (const n of ['upperarm_L', 'upperarm_R']) { turn(B(n), L, -0.1); turn(B(n), F, swing); }
      for (const n of ['thigh_L', 'thigh_R']) { turn(B(n), L, -0.2); turn(B(n), F, swing * 1.2); }
      turn(B('tail1'), L, -0.75); turn(B('tail1'), F, swing * 1.4); turn(B('tail2'), L, -0.3); turn(B('tail3'), L, -0.15);
      after?.(L, F);
    },
  };
}

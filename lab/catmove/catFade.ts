// 카메라가 고양이 몸에 너무 가까우면 몸을 반투명하게(11-26 검토 3순위: 큰 몸이 벽·상부장 앞에서 카메라가 몸속으로 들어가 털·머리 안쪽이 화면 가득).
// 몸 = 등 높이의 가로 캡슐(꼬리 쪽 ~ 머리 쪽). 카메라가 그 겉에서 몸높이 × nearCam.fadeNear 안이면 옅어지기 시작, 안으로 들어가면 fadeMin.
// 재질을 처음 건드릴 때 원래 transparent·opacity 를 기억했다가 다 돌아오면 그대로 되돌림(고화질로 바뀌어 새 재질이 와도 그때 기억).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import type { CatState } from '../../shared/houseMove';

const NC = RULES.houseSize.nearCam;

export function createFade(root: THREE.Object3D) {
  const orig = new Map<THREE.Material, { t: boolean; o: number }>();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), seg = new THREE.Line3(), on = new THREE.Vector3();
  let cur = 1;
  function apply(alpha: number) {
    if (alpha === cur) return;
    cur = alpha;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.material) return;
      for (const mt of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.Material[]) {
        let r = orig.get(mt);
        if (!r) { r = { t: mt.transparent, o: mt.opacity }; orig.set(mt, r); }
        const t = alpha < 1 || r.t;
        if (mt.transparent !== t) { mt.transparent = t; mt.needsUpdate = true; }
        mt.opacity = r.o * alpha;
      }
    });
  }
  return {
    /** 매 화면(카메라를 놓은 뒤): 몸 높이 height(m)·반 길이 half(m) */
    update(cam: THREE.Vector3, s: CatState, height: number, half: number) {
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), y = s.y + height * 0.55;
      seg.set(a.set(s.x - fx * half * 1.1, y, s.z - fz * half * 1.1), b.set(s.x + fx * half * 1.4, y + height * 0.1, s.z + fz * half * 1.4));
      seg.closestPointToPoint(cam, true, on);
      const d = on.distanceTo(cam) - height * 0.5; // 몸 겉까지(안이면 -)
      const u = THREE.MathUtils.smoothstep(d, 0, height * NC.fadeNear);
      const alpha = u > 0.98 ? 1 : Math.round((NC.fadeMin + (1 - NC.fadeMin) * u) * 50) / 50; // 1/50 걸음으로만 바꿈(재질 손대는 횟수 줄임)
      apply(alpha);
      return alpha;
    },
    get alpha() { return cur; },
  };
}

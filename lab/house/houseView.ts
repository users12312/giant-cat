// 거실 품질 견본: 시점 3개(① 고양이 눈높이 ② 고양이 뒤 3인칭 ③ 방 전체) + 손가락·마우스 자유 회전(스스로 돌지 않음).
// 시야 규칙(Cycles 참고 렌더 house_ref.py 와 같음): 세로 시야 = max(vfov, 가로 시야 hfov 를 맞추는 세로 시야), 단 72° 까지 → 세로 폰에서도 옆이 덜 잘림.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { HouseMeta } from './houseRoom';

export type ViewName = 'eye' | 'back' | 'room' | 'top' | 'kitchen'; // top = 위에서 본 평면 · kitchen = 고양이 눈높이 주방(11-23 LDK)

export function fovFor(v: { vfov: number; hfov: number }, aspect: number) {
  const h = THREE.MathUtils.degToRad(v.hfov);
  const need = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(h / 2) / aspect));
  return Math.min(Math.max(v.vfov, need), 72); // 세로 폰에서 너무 넓으면 가장자리가 늘어나 보여서 72° 까지만
}

export function createViews(meta: HouseMeta, camera: THREE.PerspectiveCamera, dom: HTMLElement) {
  const controls = new OrbitControls(camera, dom);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.autoRotate = false;
  controls.enablePan = false;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.7;
  controls.minDistance = 0.25;
  controls.maxDistance = 22;
  controls.maxPolarAngle = Math.PI * 0.495; // 바닥 아래로 안 내려감

  let cur: ViewName = 'back';
  let anim: { t: number; p0: THREE.Vector3; p1: THREE.Vector3; t0: THREE.Vector3; t1: THREE.Vector3; f0: number; f1: number } | null = null;
  const vfov = () => fovFor(meta.views[cur], camera.aspect);

  function go(name: ViewName, instant = false) {
    cur = name;
    const v = meta.views[name];
    const p1 = new THREE.Vector3(...v.pos), t1 = new THREE.Vector3(...v.target);
    if (instant) {
      camera.position.copy(p1); controls.target.copy(t1); camera.fov = vfov(); camera.updateProjectionMatrix();
      anim = null; controls.update();
      return;
    }
    anim = { t: 0, p0: camera.position.clone(), p1, t0: controls.target.clone(), t1, f0: camera.fov, f1: vfov() };
  }

  return {
    controls,
    go,
    current: () => cur,
    resize() { if (!anim) { camera.fov = vfov(); camera.updateProjectionMatrix(); } },
    update(dt: number) {
      if (anim) {
        anim.t = Math.min(1, anim.t + dt / 0.7);
        const k = anim.t * anim.t * (3 - 2 * anim.t); // 부드럽게 시작·끝(어지럽지 않게 0.7초)
        camera.position.lerpVectors(anim.p0, anim.p1, k);
        controls.target.lerpVectors(anim.t0, anim.t1, k);
        camera.fov = THREE.MathUtils.lerp(anim.f0, anim.f1, k);
        camera.updateProjectionMatrix();
        if (anim.t >= 1) anim = null;
      }
      controls.update();
    },
  };
}

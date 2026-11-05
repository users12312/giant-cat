// 거대 냥님 카메라: 앞마당 가까이에서 30배↑이면 뒤로 크게 물러나 '올려다보기'로 얼굴을 담는다. 먼 면·안개도 크기에 맞춰 늘림. 숫자는 shared/rules.ts giant.cam
import * as THREE from 'three';
import { RULES } from '../shared/rules';
import { MAP } from './mapWorld';
import { headZ } from './mapGiant';

const C = RULES.giant.cam, CAT_LEN = RULES.town.catLength;
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export interface GiantCam {
  /** 일반 카메라(camRig)가 자리를 놓은 뒤 부른다. 알맞게 섞어 덮어씀. 돌려주는 값 = 섞은 정도 */
  apply(dt: number, cam: THREE.PerspectiveCamera, o: { size: number; head: THREE.Vector3; yaw: number; zoomRatio: number; catY: number; inMine: boolean; tilt: number }): number;
  /** 크기에 맞춰 먼 면·안개 */
  fit(cam: THREE.PerspectiveCamera, fog: THREE.Fog | null, size: number): void;
}

export function createGiantCam(): GiantCam {
  let g = 0, lastFar = 0;
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3(), rPos = new THREE.Vector3(), rTgt = new THREE.Vector3();
  return {
    apply(dt, cam, o) {
      const L = CAT_LEN * o.size;
      const d = Math.hypot(o.head.x - MAP.catPos.x, o.head.z - (MAP.catPos.z + 10));
      const want = o.inMine ? 0 : sm(C.startSize, C.fullSize, o.size) * (1 - sm(MAP.daisR + C.nearM * 0.4, MAP.daisR + C.nearM * 2.4, d));
      g += (want - g) * (1 - Math.exp(-2.2 * dt));
      if (g < 0.002) return 0;
      const fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw);
      const back = Math.min(C.backMax, L * C.backFrac) * o.zoomRatio;
      const hUp = RULES.giant.cloudY + RULES.giant.camAboveCloud; // 아주 클 땐 구름 위로 올라가 머리가 구름을 뚫은 모습을 본다
      pos.set(o.head.x - fx * back, o.catY + L * C.heightFrac + 3 + (hUp - (o.catY + L * C.heightFrac + 3)) * sm(60, 130, o.size) * (hUp > L * C.heightFrac + 3 ? 1 : 0), o.head.z - fz * back);
      const fy = o.catY + L * C.faceFrac;
      tgt.set(MAP.catPos.x, fy + o.tilt * L * 0.1, headZ(o.size) - L * 0.05);
      rPos.copy(cam.position); rTgt.set(o.head.x + fx * 4, o.head.y - 0.3, o.head.z + fz * 4);
      cam.position.lerpVectors(rPos, pos, g);
      cam.lookAt(tgt.lerp(rTgt, 1 - g));
      return g;
    },
    fit(cam, fog, size) {
      const L = CAT_LEN * size;
      const far = Math.max(400, Math.min(2400, L * 7)), near = size > 30 ? 1.5 : 0.5;
      if (far !== lastFar || cam.near !== near) { lastFar = far; cam.far = far; cam.near = near; cam.updateProjectionMatrix(); }
      if (fog) { fog.near = 110 + 1.6 * Math.max(0, L - 20); fog.far = 260 + 4.5 * Math.max(0, L - 20); }
    },
  };
}

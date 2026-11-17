// 거대 냥님 카메라: 앞마당 가까이에서 30배↑이면 뒤로 크게 물러나 '올려다보기'로 얼굴을 담는다. 먼 면·안개도 크기에 맞춰 늘림. 숫자는 shared/rules.ts giant.cam
// 한 맵 대결은 판 목표가 12배라 온라인에서는 안 켜진다(시험 주소 ?size=40 등에서만). 냥님 자리·방향은 슬롯(mapCats)이 넘긴다 — 서쪽·동쪽 어느 냥님이든 같은 식.
// 영웅 샷(70배~)은 아직 예전 '북쪽 단·남쪽을 봄' 전제라 동·서 냥님에서는 어색하다(12배 판에서는 안 씀, 다듬지 않음).
import * as THREE from 'three';
import { RULES } from '../shared/rules';
import { WALK } from '../shared/mapPoints';
import type { CatPlace } from './mapCats';

const C = RULES.giant.cam, CAT_LEN = RULES.town.catLength, DAIS_R = RULES.duel.daisR;
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export interface GiantCam {
  /** 일반 카메라(camRig)가 자리를 놓은 뒤 부른다. 알맞게 섞어 덮어씀. 돌려주는 값 = 섞은 정도.
   *  cat = 냥님 슬롯 자리(얼굴 앞)·방향, catHead = 슬롯의 지금 입 앞끝(mapCats.ts) */
  apply(dt: number, cam: THREE.PerspectiveCamera, o: { size: number; head: THREE.Vector3; yaw: number; zoomRatio: number; catY: number; inMine: boolean; tilt: number; cat: CatPlace; catHead: THREE.Vector3 }): number;
  /** 크기에 맞춰 먼 면·안개 */
  fit(cam: THREE.PerspectiveCamera, fog: THREE.Fog | null, size: number): void;
}

export function createGiantCam(): GiantCam {
  let g = 0, lastFar = 0;
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3(), hPos = new THREE.Vector3(), hTgt = new THREE.Vector3(), rPos = new THREE.Vector3(), rTgt = new THREE.Vector3();
  return {
    apply(dt, cam, o) {
      const L = CAT_LEN * o.size, p = o.cat, h = o.catHead;
      const d = Math.hypot(o.head.x - p.x, o.head.z - p.z); // 얼굴 앞(조공 자리 가운데) 기준
      const want = o.inMine ? 0 : sm(C.startSize, C.fullSize, o.size) * (1 - sm(DAIS_R + C.nearM * 0.4, DAIS_R + C.nearM * 2.4, d));
      g += (want - g) * (1 - Math.exp(-C.ease * dt)); // 시점이 바뀌는 빠르기: 느릴수록 멀미가 덜함
      if (g < 0.002) return 0;
      const fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw);
      const back = Math.min(C.backMax, L * C.backFrac) * o.zoomRatio;
      pos.set(o.head.x - fx * back, o.catY + L * C.heightFrac + 3, o.head.z - fz * back);
      const fy = o.catY + L * C.faceFrac;
      tgt.set(h.x - p.fx * L * 0.05, fy + o.tilt * L * 0.1, h.z - p.fz * L * 0.05);
      // 아주 클 땐(~150배) 마을 땅바닥 높이에서 올려다보는 '영웅 샷': 작은 마을·광부가 앞에, 몸이 구름 띠를 뚫고 솟는다
      const hero = sm(C.heroStart, C.heroFull, o.size);
      if (hero > 0.001) {
        const hz = Math.min(WALK.maxZ + C.heroOver, Math.max(o.head.z + 8, h.z + C.heroBackFrac * L));
        hPos.set(o.head.x * 0.5, o.catY + C.heroH, hz);
        hTgt.set(h.x - p.fx * C.heroLookZ * L, C.heroLookFrac * L + o.tilt * L * 0.08, h.z - p.fz * C.heroLookZ * L);
        pos.lerp(hPos, hero); tgt.lerp(hTgt, hero);
      }
      const fov = 60 + C.heroFov * hero;
      if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
      rPos.copy(cam.position); rTgt.set(o.head.x + fx * 4, o.head.y - 0.3, o.head.z + fz * 4);
      cam.position.lerpVectors(rPos, pos, g);
      cam.lookAt(tgt.lerp(rTgt, 1 - g));
      return g;
    },
    fit(cam, fog, size) {
      const L = CAT_LEN * size;
      const far = Math.max(400, Math.min(2400, L * 7)), near = size > 30 ? 1.5 : 0.5;
      if (far !== lastFar || cam.near !== near) { lastFar = far; cam.far = far; cam.near = near; cam.updateProjectionMatrix(); }
      if (fog) { fog.near = 170 + 1.6 * Math.max(0, L - 20); fog.far = 430 + 4.5 * Math.max(0, L - 20); } // 광산 산·능선(카메라에서 100m 안쪽)은 안개를 거의 안 받게
    },
  };
}

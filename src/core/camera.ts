// 카메라: 평소엔 내 광부 뒤·위에서 가깝게 따라가고, 두 손가락/[고양이 보기]로 부드럽게 물러나 고양이 전체를 본다.
import * as THREE from 'three';
import { R, PLACES } from './sphere';

const FOLLOW_BACK = 2.8, FOLLOW_UP = 1.1; // 광부 뒤·위 거리
const LOOK_AHEAD = 6, LOOK_UP = 0.3; // 바라보는 점(앞쪽) → 광부가 화면 아래 1/3쯤에 온다
const CAT_VIEW_DIST = 21; // 고양이 몸집 1배일 때 전체가 보이는 거리(세로 화면 기준)

export interface FollowCamera {
  /** 매 프레임: 내 광부의 위치·표면 방향·앞 방향 */
  update(dt: number, minerPos: THREE.Vector3, minerFwd: THREE.Vector3): void;
  /** 두 손가락/휠: ratio > 1 이면 물러남 */
  pinch(ratio: number): void;
  setCatView(on: boolean): void;
  toggleCatView(): void;
  isCatView(): boolean;
  /** 고양이가 커지면 물러날 수 있는 거리도 같이 커진다 */
  setCatScale(s: number): void;
  /** 바위·건물 같은 가림막(둥근 근사). 광부와 카메라 사이에 끼면 카메라를 올린다 */
  setOccluders(list: { c: THREE.Vector3; r: number }[]): void;
  /** 0(가까이)~1(고양이 전체) */
  readonly pull: number;
}

export function createFollowCamera(camera: THREE.PerspectiveCamera): FollowCamera {
  let scale = 1;
  camera.fov = 62; camera.updateProjectionMatrix(); // 세로 화면은 가로가 좁아서 시야를 넓힌다
  let pullTarget = 0, pull = 0;
  const camPos = new THREE.Vector3(), look = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const heading = new THREE.Vector3(0, 0, 1);
  let inited = false, lift = 0;
  let occ: { c: THREE.Vector3; r: number }[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), side = new THREE.Vector3();
  const goalPos = new THREE.Vector3(), goalLook = new THREE.Vector3();

  const api: FollowCamera = {
    update(dt, pos, fwd) {
      n.copy(pos).normalize();
      // 앞 방향을 천천히 따라가기(갑자기 돌아도 카메라는 부드럽게 돈다)
      heading.addScaledVector(n, -heading.dot(n));
      const f = a.copy(fwd).addScaledVector(n, -fwd.dot(n)).normalize();
      if (!inited) heading.copy(f);
      else heading.lerp(f, 1 - Math.exp(-1.8 * dt));
      heading.addScaledVector(n, -heading.dot(n)).normalize();

      // 가까이 보기
      const nearPos = new THREE.Vector3().copy(pos).addScaledVector(heading, -(FOLLOW_BACK - lift * 0.5)).addScaledVector(n, FOLLOW_UP + lift).addScaledVector(side.crossVectors(n, heading), 0.4); // 살짝 옆에서: 광부 몸 옆면이 보인다
      // 가림막 검사: 광부 머리 ~ 카메라 선분이 바위에 닿으면 카메라를 올리고 당긴다
      let blocked = false;
      const head = a.copy(pos).addScaledVector(n, 0.25), seg = b.copy(nearPos).sub(head), segL = seg.lengthSq();
      for (const o of occ) {
        const t = THREE.MathUtils.clamp(side.copy(o.c).sub(head).dot(seg) / segL, 0, 1);
        if (side.copy(head).addScaledVector(seg, t).distanceTo(o.c) < o.r) { blocked = true; break; }
      }
      lift += ((blocked ? 1.6 : 0) - lift) * (1 - Math.exp(-3 * dt));
      const nearLook = new THREE.Vector3().copy(pos).addScaledVector(heading, LOOK_AHEAD).addScaledVector(n, LOOK_UP);

      // 고양이 전체 보기: 고양이 위쪽 하늘에서, 내 광부가 있는 쪽 옆에서 내려다본다
      const catC = b.copy(PLACES.catPark).multiplyScalar(R + 1.6 * scale);
      side.copy(n).addScaledVector(PLACES.catPark, -n.dot(PLACES.catPark));
      if (side.lengthSq() < 1e-4) side.set(0, 0, 1);
      side.normalize();
      const d = CAT_VIEW_DIST * scale;
      const farPos = new THREE.Vector3().copy(catC).addScaledVector(side, d * 0.78).addScaledVector(PLACES.catPark, d * 0.62);

      pull += (pullTarget - pull) * (1 - Math.exp(-4 * dt));
      const e = pull * pull * (3 - 2 * pull); // 부드러운 시작·끝
      goalPos.lerpVectors(nearPos, farPos, e);
      goalLook.lerpVectors(nearLook, catC, e);
      const upGoal = a.copy(n).lerp(PLACES.catPark, e).normalize();

      if (!inited) { camPos.copy(goalPos); look.copy(goalLook); up.copy(upGoal); inited = true; }
      const k = 1 - Math.exp(-6 * dt);
      camPos.lerp(goalPos, k); look.lerp(goalLook, k); up.lerp(upGoal, k).normalize();
      camera.position.copy(camPos);
      camera.up.copy(up);
      camera.lookAt(look);
    },
    pinch(ratio) { pullTarget = THREE.MathUtils.clamp(pullTarget + (ratio - 1) * 1.4, 0, 1); },
    setCatView(on) { pullTarget = on ? 1 : 0; },
    toggleCatView() { pullTarget = pullTarget > 0.5 ? 0 : 1; },
    isCatView: () => pullTarget > 0.5,
    setCatScale(s) { scale = s; },
    setOccluders(l) { occ = l; },
    get pull() { return pull; },
  };
  return api;
}

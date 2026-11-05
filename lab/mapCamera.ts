// 맵 시험장 따라가기 카메라 + 냥님이 커질 때 뒤로 물러나기(계획 5단계).
// 냥님 가까이(앞마당)에 있으면 냥님 머리 꼭대기가 화면 위쪽에 들어올 만큼 거리·높이를 늘리고, 멀어지면 원래 거리로 돌아온다.
// 사용자가 휠·두 손가락으로 바꾼 확대 값(zoom)은 '후퇴 배율'에 곱해서 그대로 유지한다. 광산 안에서는 후퇴하지 않는다.
import * as THREE from 'three';
import { RULES } from '../shared/rules';
import { MAP } from './mapWorld';

const CFG = RULES.camera;
/** 기본 따라가기 거리(m). mapLab 의 zoom 기본값 */
export const CAM_ZOOM0 = CFG.refZoom;
const DIST_MAX = 320; // 카메라 먼 면(400)과 안개 안쪽으로 제한
// 앉은 냥님의 머리 위치 추정(몸길이 L 기준, 방석 윗면에서): 꼭대기 높이·앞뒤(+z = 남쪽, 얼굴이 보는 쪽). 모델 실제 모양과 다르면 여기만 고친다
const HEAD_TOP = 0.85, HEAD_Z = 0.3;

const smooth01 = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

export interface CamInput {
  /** 내 광부 머리 높이 점(세계 좌표) */
  head: THREE.Vector3;
  /** 바라보는 방향 (0 = 북쪽) */
  yaw: number;
  /** 사용자 확대 값(거리, m) */
  zoom: number;
  /** 냥님 몸길이(m) = 기본 길이 × 지금 크기 */
  catLen: number;
  /** 방석 윗면 높이(냥님이 앉은 바닥) */
  catY: number;
  /** 광산 안·입구 문턱이면 true (후퇴 안 함) */
  inMine: boolean;
  /** 굴 안에서 카메라가 벽 밖으로 안 나가게 고치는 함수(선택) */
  fit?: (head: THREE.Vector3, camPos: THREE.Vector3) => void;
}

/** 카메라를 놓는다: 나(head) 뒤 dist 만큼 떨어지고 dist*0.32 만큼 높이 올라가 앞쪽 4m 를 본다 */
function place(cam: THREE.PerspectiveCamera, head: THREE.Vector3, yaw: number, dist: number, fit?: CamInput['fit']) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  cam.position.set(head.x - fx * dist, head.y + 0.9 + dist * 0.32, head.z - fz * dist);
  fit?.(head, cam.position);
  cam.lookAt(head.x + fx * 4, head.y + 0.6, head.z + fz * 4);
}

export interface CameraRig {
  /** 지금 후퇴 배율(1 = 원래 거리) */
  readonly pull: number;
  /** 매 프레임: 후퇴 배율을 부드럽게 갱신하고 카메라를 놓는다 */
  update(dt: number, cam: THREE.PerspectiveCamera, i: CamInput): void;
}

export function createCameraRig(): CameraRig {
  let pull = 1;
  const probe = new THREE.PerspectiveCamera(); // 후퇴 배율을 찾을 때 써 보는 가짜 카메라
  const pt = new THREE.Vector3();

  /** 거리 배율 p 일 때 냥님 머리 꼭대기가 화면 위쪽 한도 안에 들어오나 (뒤에 있어 안 보이면 맞춘 것으로 친다) */
  function fits(p: number, i: CamInput) {
    place(probe, i.head, i.yaw, CFG.refZoom * p);
    probe.updateMatrixWorld();
    pt.set(MAP.catPos.x, i.catY + i.catLen * HEAD_TOP, MAP.catPos.z + i.catLen * HEAD_Z);
    if (pt.clone().applyMatrix4(probe.matrixWorldInverse).z > -0.1) return true; // 카메라 뒤
    return pt.project(probe).y <= CFG.faceTopNdc;
  }

  /** 머리 꼭대기가 한도 안에 들어오는 가장 작은 배율(1 ~ maxPull) */
  function solve(cam: THREE.PerspectiveCamera, i: CamInput) {
    probe.fov = cam.fov; probe.aspect = cam.aspect; probe.near = cam.near; probe.far = cam.far;
    probe.updateProjectionMatrix();
    if (fits(1, i)) return 1;
    let lo = 1, hi = 1;
    while (hi < CFG.maxPull && !fits(hi, i)) { lo = hi; hi = Math.min(CFG.maxPull, hi * 1.3); }
    if (!fits(hi, i)) return CFG.maxPull; // 상한에서도 안 맞으면 상한까지만
    for (let k = 0; k < 8; k++) { const mid = (lo + hi) / 2; if (fits(mid, i)) hi = mid; else lo = mid; }
    return hi;
  }

  return {
    get pull() { return pull; },
    update(dt, cam, i) {
      // 가까움 정도: 앞마당(단·냥님 몸 둘레) 안이면 1, 가장자리에서 fadeM 만큼 멀어지면 0
      const d = Math.hypot(i.head.x - MAP.catPos.x, i.head.z - MAP.catPos.z);
      const inner = Math.max(MAP.daisR, i.catLen * 0.6);
      const w = i.inMine ? 0 : 1 - smooth01((d - inner) / CFG.fadeM);
      const solved = w > 0.001 ? solve(cam, i) : 1;
      const target = 1 + (solved - 1) * w;
      pull += (target - pull) * (1 - Math.exp(-CFG.smooth * dt));
      place(cam, i.head, i.yaw, Math.min(i.zoom * pull, DIST_MAX), i.fit);
    },
  };
}

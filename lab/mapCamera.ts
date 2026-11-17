// 맵 시험장 따라가기 카메라 + 냥님이 커질 때 뒤로 물러나기(계획 5단계) + 냥님 앞에 서면 냥님 쪽으로 돌려 주기.
// 냥님 가까이(단 앞)에 있으면 냥님 머리 꼭대기가 화면 위쪽에 들어올 만큼 거리·높이를 늘리고, 멀어지면 원래 거리로 돌아온다.
// 한 맵 대결: 냥님이 둘(서쪽·동쪽)이라 mapLab 이 가까운 쪽 냥님을 넘긴다. 냥님은 앞발 고정·뒤로 자라므로 머리는 몸 가운데(center) 기준.
// 분수 동상·가게 깡통처럼 키 큰 것이 나와 카메라 사이에 오면 카메라를 위로 올려 넘겨다본다(TALL, liftNeed).
// 사용자가 휠·두 손가락으로 바꾼 확대 값(zoom)은 '후퇴 배율'에 곱해서 그대로 유지한다. 광산 안에서는 후퇴하지 않는다.
import * as THREE from 'three';
import { RULES } from '../shared/rules';
import type { CatPlace } from './mapCats';
import { PLAZA, SHOPS } from '../shared/mapPoints';
import { plazaStatue } from '../src/world/town/village';

const CFG = RULES.camera;
/** 기본 따라가기 거리(m). mapLab 의 zoom 기본값 */
export const CAM_ZOOM0 = CFG.refZoom;
const DIST_MAX = 320; // 카메라 먼 면(400)과 안개 안쪽으로 제한
// 앉은 냥님의 머리 위치 추정(몸길이 L 기준, 방석 윗면에서): 꼭대기 높이·앞뒤(+ = 얼굴이 보는 쪽). 모델 실제 모양과 다르면 여기만 고친다
const HEAD_TOP = 0.85, HEAD_Z = 0.3;
const NEAR_M = 8; // 얼굴 앞(조공 자리 가운데)에서 이 거리(또는 조공 자리 반지름 + 2) 안이면 후퇴를 다 씀. 단의 걷는 쪽 깊이쯤
const ASSIST_K = 1.6; // 냥님 쪽으로 돌리는 빠르기(1/초)
const ASSIST_QUIET = 1.2; // 사용자가 시점을 돌린 뒤 이 초 동안은 돌려 주지 않음

// TALL: things tall enough to hide my character when they sit between me and the camera (treated as cylinders).
const TALL: { x: number; z: number; r: number; h: number }[] = [
  { x: SHOPS.snack.at.x, z: SHOPS.snack.at.z, r: 4.4, h: 7.6 }, // snack shop can + toys on top
  { x: SHOPS.pickaxe.at.x, z: SHOPS.pickaxe.at.z, r: 3.2, h: 5 }, // pickaxe shop
];
const LIFT_SOFT = 1.6; // m: how far outside the cylinder the lift starts to ease in
const LIFT_CLEAR = 0.5; // m: clearance above the top
const LIFT_MAX = 1.4; // extra height cap = dist x this (about 60 degrees)
const LIFT_K = 5; // easing speed (1/s)
// The plaza statue is faded instead of climbed over (it is its own mesh): the walk from the fountain to the shops puts it right behind me.
const STATUE = { x: PLAZA.x, z: PLAZA.z, r: 2.6 };
const SEE_MIN = 0.2, SEE_K = 8; // opacity when fully in the way, easing speed (1/s)

const P0 = Math.atan(0.32); // default elevation angle (rad)
const LOOK_UP = 14; // m the look target rises per rad below the default angle
const smooth01 = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export interface CamInput {
  /** 내 광부 머리 높이 점(세계 좌표) */
  head: THREE.Vector3;
  /** 바라보는 방향 (0 = 북쪽) */
  yaw: number;
  /** user elevation angle (rad, optional). Omitted = default */
  pitch?: number;
  /** 사용자 확대 값(거리, m) */
  zoom: number;
  /** 냥님 몸길이(m) = 기본 길이 × 지금 크기 */
  catLen: number;
  /** 방석 윗면 높이(냥님이 앉은 바닥) */
  catY: number;
  /** 냥님 슬롯 자리(얼굴 앞, 고정)·방향(mapCats.ts) */
  cat: CatPlace;
  /** 냥님 몸 가운데(크기 따라 뒤로 물러남) */
  center: { x: number; z: number };
  /** 조공 자리 반지름(m) */
  faceR: number;
  /** 광산 안·입구 문턱이면 true (후퇴 안 함) */
  inMine: boolean;
  /** 굴 안에서 카메라가 벽 밖으로 안 나가게 고치는 함수(선택) */
  fit?: (head: THREE.Vector3, camPos: THREE.Vector3) => void;
}

/** 카메라를 놓는다: 나(head) 뒤 dist 만큼 떨어지고 dist*0.32 만큼 높이 올라가 앞쪽 4m 를 본다 */
function place(cam: THREE.PerspectiveCamera, head: THREE.Vector3, yaw: number, dist: number, fit?: CamInput['fit'], lift = 0, pitch = P0) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  // pitch = user-chosen elevation. Default P0 gives the old fixed angle (height = dist * 0.32). The camera never goes under the feet.
  const back = pitch === P0 ? dist : dist * Math.cos(pitch) / Math.cos(P0), up = pitch === P0 ? dist * 0.32 : dist * Math.sin(pitch) / Math.cos(P0);
  cam.position.set(head.x - fx * back, Math.max(head.y - 0.7, head.y + 0.9 + up + lift), head.z - fz * back);
  fit?.(head, cam.position);
  // Lower than default = look up (target rises), so the player can look up at the giant cat on their own
  cam.lookAt(head.x + fx * 4, head.y + 0.6 + Math.max(0, P0 - pitch) * LOOK_UP, head.z + fz * 4);
}

export interface CameraRig {
  /** 지금 후퇴 배율(1 = 원래 거리) */
  readonly pull: number;
  /** 매 프레임: 후퇴 배율을 부드럽게 갱신하고 카메라를 놓는다 */
  update(dt: number, cam: THREE.PerspectiveCamera, i: CamInput): void;
}

/** Extra camera height needed so the line from my head to the camera clears every TALL thing standing in between. */
function liftNeed(head: THREE.Vector3, yaw: number, dist: number) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), camY = head.y + 0.9 + dist * 0.32;
  let need = 0;
  for (const o of TALL) {
    const ox = o.x - head.x, oz = o.z - head.z;
    const along = -(ox * fx + oz * fz); // how far behind me (toward the camera) the centre is
    if (along < -o.r || along > dist + o.r) continue;
    const k = smooth01((o.r + LIFT_SOFT - Math.abs(ox * fz - oz * fx)) / LIFT_SOFT); // 0..1: how much it is in the way
    if (k <= 0) continue;
    const far = Math.min(dist, Math.max(0.5, along + o.r)); // far edge as seen from me
    const want = head.y + (o.h + LIFT_CLEAR - head.y) * (dist / far);
    need = Math.max(need, k * Math.max(0, want - camY));
  }
  return Math.min(need, dist * LIFT_MAX);
}

export function createCameraRig(): CameraRig {
  let pull = 1, lift = 0, see = 0;
  const probe = new THREE.PerspectiveCamera(); // 후퇴 배율을 찾을 때 써 보는 가짜 카메라
  const pt = new THREE.Vector3(), pv = new THREE.Vector3();

  /** 거리 배율 p 일 때 냥님 머리 꼭대기가 화면 위쪽 한도 안에 들어오나 (뒤에 있어 안 보이면 맞춘 것으로 친다) */
  function fits(p: number, i: CamInput) {
    place(probe, i.head, i.yaw, CFG.refZoom * p);
    probe.updateMatrixWorld();
    pt.set(i.center.x + i.cat.fx * (i.catLen * HEAD_Z), i.catY + i.catLen * HEAD_TOP, i.center.z + i.cat.fz * (i.catLen * HEAD_Z));
    if (pv.copy(pt).applyMatrix4(probe.matrixWorldInverse).z > -0.1) return true; // 카메라 뒤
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
      // 가까움 정도: 얼굴 앞(단의 걷는 쪽) 안이면 1, 거기서 fadeM 만큼 멀어지면 0
      const d = Math.hypot(i.head.x - i.cat.x, i.head.z - i.cat.z);
      const inner = Math.max(NEAR_M, i.faceR + 2);
      const w = i.inMine ? 0 : 1 - smooth01((d - inner) / CFG.fadeM);
      const solved = CFG.auto && w > 0.001 ? solve(cam, i) : 1; // auto pull-back near the cat is off: the player frames the cat themselves
      const target = 1 + (solved - 1) * w;
      pull += (target - pull) * (1 - Math.exp(-CFG.smooth * dt));
      const dist = Math.min(i.zoom * pull, DIST_MAX);
      lift += ((i.inMine ? 0 : liftNeed(i.head, i.yaw, dist)) - lift) * (1 - Math.exp(-LIFT_K * dt));
      place(cam, i.head, i.yaw, dist, i.fit, lift, i.pitch ?? P0);
      const st = plazaStatue.mesh;
      if (st) {
        const fx = -Math.sin(i.yaw), fz = -Math.cos(i.yaw), ox = STATUE.x - i.head.x, oz = STATUE.z - i.head.z, along = -(ox * fx + oz * fz);
        const k = i.inMine || along < -STATUE.r || along > dist + STATUE.r ? 0 : smooth01((STATUE.r + LIFT_SOFT - Math.abs(ox * fz - oz * fx)) / LIFT_SOFT);
        see += (k - see) * (1 - Math.exp(-SEE_K * dt));
        const mat = st.material as THREE.Material, op = 1 - (1 - SEE_MIN) * see, tr = op < 0.995;
        if (mat.transparent !== tr) { mat.transparent = tr; mat.needsUpdate = true; }
        mat.opacity = op;
      }
    },
  };
}

/**
 * 냥님 쪽으로 시점 돌려 주기: 조공 자리에 멈춰 서면(조이스틱·키를 놓았을 때만) 카메라가 냥님 몸 쪽을 보도록 천천히 돈다.
 * 냥님이 서쪽·동쪽에 있어 처음 시점(북쪽)으로는 옆에 있기 때문. 돌린 만큼은 사용자가 돌린 것처럼 남는다(이동 방향도 같이).
 * 사용자가 시점을 막 돌렸으면(ASSIST_QUIET 초) 손대지 않는다.
 */
export function createYawAssist() {
  let off = 0, lastUser = NaN, quiet = 0;
  return {
    /** 사용자 시점에 더할 값(라디안) */
    get off() { return off; },
    /** userYaw = 사용자 시점, moving = 움직이는 중, look = 바라볼 점(없으면 null = 돌리지 않음) */
    update(dt: number, userYaw: number, moving: boolean, me: { x: number; z: number }, look: { x: number; z: number } | null) {
      if (userYaw !== lastUser) { lastUser = userYaw; quiet = 0; } else quiet += dt;
      if (!look || moving || quiet < ASSIST_QUIET) return;
      const dx = look.x - me.x, dz = look.z - me.z;
      if (dx * dx + dz * dz < 1) return;
      const want = Math.atan2(-dx, -dz); // 카메라 앞 = (-sin yaw, -cos yaw)
      off += angleDiff(want, userYaw + off) * (1 - Math.exp(-ASSIST_K * dt));
    },
  };
}

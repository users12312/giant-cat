// 광산 배치 숫자 + 바닥 높이·천장 높이·안쪽 판정·벽 충돌·카메라 맞추기.
// 좌표(로컬): 입구 = 원점, 입구는 +z 를 바라봄. 갱도는 -z 쪽으로 내려가고, 끝에 둥근 방 3개가 한 줄로(통로로 이어짐).
// 방 자리·반지름·통로 폭·걷는 범위는 shared/mineShape.ts 한 곳(서버 이동 검사도 같은 표). 여기서는 그 표로 그림·카메라를 맞춘다.
import * as THREE from 'three';
import { MINE_ROOMS, MINE_TUNNEL, MINE_GAP_HW, mineDepth, mineClamp, shapeDepth, type Cap } from '../../../shared/mineShape';

export const ROOMS = MINE_ROOMS;
const R0 = MINE_ROOMS[0];
export const MINE = {
  HW: MINE_TUNNEL.hw, // 갱도 벽까지 반폭(바닥 기준)
  WALL: MINE_TUNNEL.hw - 0.25, // 걷는 벽선(몸 가장자리가 여기서 멈춤)
  GAP: MINE_GAP_HW, // 방 사이 통로 반폭
  TH: 5.9, // 갱도 천장 높이
  LINTEL: 5.0, // 갱도 나무틀 가로보 아랫면 높이
  Z0: -3, // 여기까지 평평, 이후 내리막
  Z1: -34, // 내리막 끝
  ZEND: R0.z + R0.r - 0.8, // 갱도 관 끝(방 1 벽 속으로 살짝 들어감)
  D: 7, // 굴 바닥 깊이(입구보다 7m 아래)
  CZ: R0.z, // 방 1 가운데 z(예전 큰 동굴 가운데. 혼자 모드 NPC 가 광석 앞에 설 방향으로 씀)
  CH: 11, // 방 천장 꼭대기 높이(바닥에서)
  RAIL_X: -2.2, // 레일 중심 x(왼쪽)
  HILL: { cz: -60, rx: 28, rz: 60, h: 18 }, // 바위산(반타원체). 방 3 뒤까지 덮는다
} as const;
const { Z0, Z1, D, WALL, HW } = MINE;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const sm = (t: number) => t * t * (3 - 2 * t);

/** 갱도·방 바닥 높이(위치 상관없이 z 로만) */
export function floorAt(z: number) {
  const t = clamp01((Z0 - z) / (Z0 - Z1));
  return -D * (0.5 * t + 0.5 * sm(t));
}
/** 방 i 가운데에서 본 각도(0 = +z, 즉 입구 쪽) */
export const roomTh = (i: number, x: number, z: number) => Math.atan2(x, z - ROOMS[i].z);
/** 방 i 벽 반지름(바닥 높이). 통로 구멍 쪽(0·π)은 정확히 r, 옆으로 갈수록 조금 울퉁불퉁 */
export function roomR(i: number, th: number) {
  const s2 = Math.sin(th) ** 2;
  return ROOMS[i].r + s2 * (0.4 * Math.sin(3 * th + i * 1.7) + 0.25 * Math.sin(7 * th + 1 + i * 2.3));
}
/** z 에 가장 가까운 방 번호 */
export function nearRoom(z: number) {
  let bi = 0;
  for (let i = 1; i < ROOMS.length; i++) if (Math.abs(ROOMS[i].z - z) < Math.abs(ROOMS[bi].z - z)) bi = i;
  return bi;
}
/** 방 벽 고리: 바닥에서의 높이와 반지름 배율(둥근 돔) */
export const RING_H = [0, 1.4, 3.0, 4.6, 6.3, 7.9, 9.3, 10.4, 11];
export const RING_F = [1, 1.04, 1.05, 1.0, 0.9, 0.74, 0.54, 0.3, 0];
/** 방 벽이 높이 h 에서 얼마나 나와 있나(반지름 배율) */
export function wallF(h: number) {
  for (let i = 1; i < RING_H.length; i++) if (h <= RING_H[i]) return RING_F[i - 1] + ((RING_F[i] - RING_F[i - 1]) * (h - RING_H[i - 1])) / (RING_H[i] - RING_H[i - 1]);
  return 0;
}

/** 보이는 굴 껍데기(카메라가 벽 밖으로 나가지 않게 보는 범위): 걷는 표보다 조금 넓다 */
const SHELL: Cap[] = [
  { ax: 0, az: MINE_TUNNEL.door, bx: 0, bz: R0.z, r: HW - 0.1 },
  ...ROOMS.slice(1).map((m, i) => ({ ax: 0, az: ROOMS[i].z, bx: 0, bz: m.z, r: MINE_GAP_HW - 0.1 })),
  ...ROOMS.map((m) => ({ ax: 0, az: m.z, bx: 0, bz: m.z, r: m.r * 0.96 })),
];

// ── 바깥 산 둘레(바깥에서 걸을 때 막는 다각형). 입구 선(z = 0.6, ±WALL)만 뚫려 있다
type P2 = [number, number];
const DOOR_Z = MINE_TUNNEL.door;
const FRONT: P2[] = [[HW + 0.7, 0.9], [HW + 2.6, 1.7], [HW + 5.2, 1.6], [HW + 7.6, 0.2], [HW + 9.4, -2.6]];
/** 산 둘레(마지막 → 처음 변 = 입구 선, 벽으로 치지 않음) */
const OUTLINE: P2[] = [[WALL, DOOR_Z], ...FRONT];
/** 산이 땅을 덮는 둘레(x,z). 바깥 땅에 이 모양 구멍을 내야 내리막 갱도가 땅에 가려지지 않는다 */
export const FOOTPRINT: P2[] = [];
{
  const { cz, rx, rz } = MINE.HILL;
  const arc: P2[] = [];
  for (let a = 30; a <= 330; a += 10) { const r = (a * Math.PI) / 180; arc.push([rx * Math.sin(r), cz + rz * Math.cos(r)]); }
  OUTLINE.push(...arc, ...[...FRONT].reverse().map(([x, z]) => [-x, z] as P2), [-WALL, DOOR_Z]);
  // 땅 구멍은 바위 더미 앞면보다 안쪽으로(빈틈으로 하늘이 비치지 않게)
  const HF: P2[] = [[HW - 0.1, 0.3], [HW + 0.8, 0.2], [HW + 2.2, -0.2], [HW + 4.6, -1.2], [HW + 7.2, -2.6], [HW + 9.4, -3.9]];
  FOOTPRINT.push(...HF, ...arc, ...[...HF].reverse().map(([x, z]) => [-x, z] as P2));
}
const BB = { x0: -32, x1: 32, z0: -124, z1: 3 };
const DEEP = ROOMS[ROOMS.length - 1].z - ROOMS[ROOMS.length - 1].r - 2;

function inPoly(poly: P2[], x: number, z: number) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
const _near = { x: 0, z: 0, d: 0 };
/** 산 둘레에서 가장 가까운 점(입구 선 변은 뺌) */
function nearest(poly: P2[], x: number, z: number) {
  let best = 1e9;
  for (let i = 1; i < poly.length; i++) {
    const [ax, az] = poly[i - 1], [bx, bz] = poly[i];
    const ex = bx - ax, ez = bz - az;
    const t = clamp01(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1));
    const px = ax + ex * t, pz = az + ez * t, d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; _near.x = px; _near.z = pz; }
  }
  _near.d = best;
  return _near;
}

/** 굴(갱도+방+통로) 안인가 */
export function inside(x: number, z: number) {
  return z < DOOR_Z && z > DEEP && x > -16 && x < 16 && mineDepth(x, z) > -1.2;
}
/** 바위 속인가(산·벽) */
export function inRock(x: number, z: number) {
  if (!(x > BB.x0 && x < BB.x1 && z > BB.z0 && z < BB.z1) || !inPoly(OUTLINE, x, z)) return false;
  return !(z < DOOR_Z && shapeDepth(SHELL, x, z) > 0);
}
/** 굴 안 바닥 높이, 밖이면 null */
export function groundY(x: number, z: number): number | null {
  return inside(x, z) ? floorAt(z) : null;
}
/** 굴 안에서 카메라가 올라갈 수 있는 높이(갱도·통로는 나무틀 아래, 방은 돔 아래) */
export function ceilingY(x: number, z: number) {
  if (z > MINE.ZEND + 0.3) return floorAt(z) + MINE.LINTEL;
  const i = nearRoom(z), rr = Math.hypot(x, z - ROOMS[i].z) / roomR(i, roomTh(i, x, z));
  if (rr > 1) return floorAt(z) + MINE.LINTEL;
  for (let k = RING_F.length - 1; k > 2; k--) {
    if (rr <= RING_F[k - 1]) {
      const t = (rr - RING_F[k]) / (RING_F[k - 1] - RING_F[k]);
      return -D + RING_H[k] + (RING_H[k - 1] - RING_H[k]) * t;
    }
  }
  return -D + RING_H[2];
}

const _p = { x: 0, z: 0 };
/** 벽·산을 뚫지 못하게 밀어낸다(r = 몸 반지름). 움직였으면 true. 굴 안은 shared/mineShape.ts 걷는 표, 바깥은 산 둘레 */
export function clampInside(pos: THREE.Vector3, r = 0.5) {
  if (pos.x < BB.x0 - r || pos.x > BB.x1 + r || pos.z < BB.z0 - r || pos.z > BB.z1 + r) return false;
  const inO = inPoly(OUTLINE, pos.x, pos.z);
  if (inO && pos.z < DOOR_Z && mineDepth(pos.x, pos.z) > -1.5) {
    _p.x = pos.x; _p.z = pos.z;
    if (!mineClamp(_p, r)) return false;
    pos.x = _p.x; pos.z = _p.z;
    return true;
  }
  const n = nearest(OUTLINE, pos.x, pos.z);
  if (n.d < 1e-6) { pos.z += 0.01; return true; }
  if (inO) { const k = (n.d + r) / n.d; pos.x += (n.x - pos.x) * k; pos.z += (n.z - pos.z) * k; return true; }
  if (n.d < r) { const k = r / n.d; pos.x = n.x + (pos.x - n.x) * k; pos.z = n.z + (pos.z - n.z) * k; return true; }
  return false;
}

/** 카메라 자리 (x,z) 가 벽에서 margin 넘게 떨어져 있나 */
function camOk(x: number, z: number, margin: number) {
  if (z < DOOR_Z && inPoly(OUTLINE, x, z)) return shapeDepth(SHELL, x, z) >= margin;
  return !(x > BB.x0 && x < BB.x1 && z > BB.z0 && z < BB.z1) || (!inPoly(OUTLINE, x, z) && nearest(OUTLINE, x, z).d >= margin);
}

/** 머리(head)가 굴 안일 때, 카메라(cam)가 벽 너머·천장 위로 나가지 않게 당긴다(cam 을 고침) */
export function fitCamera(head: THREE.Vector3, cam: THREE.Vector3, margin = 0.45) {
  if (!inside(head.x, head.z) && !(Math.abs(head.x) < HW + 1 && head.z < 3 && head.z > -1)) return;
  const steps = 18;
  let ok = 1;
  for (let s = 1; s <= steps; s++) {
    const t = s / steps, x = head.x + (cam.x - head.x) * t, z = head.z + (cam.z - head.z) * t;
    if (!camOk(x, z, margin)) { ok = (s - 1) / steps; break; }
  }
  if (ok < 1) cam.lerpVectors(head, cam, Math.max(ok, 0.12));
  if (inside(cam.x, cam.z)) {
    cam.y = Math.min(cam.y, ceilingY(cam.x, cam.z) - margin);
    cam.y = Math.max(cam.y, floorAt(cam.z) + 0.6);
  }
}

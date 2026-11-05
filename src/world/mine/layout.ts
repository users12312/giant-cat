// 광산 배치 숫자 + 바닥 높이·천장 높이·안쪽 판정·벽 충돌·카메라 맞추기.
// 좌표(로컬): 입구 = 원점, 입구는 +z 를 바라봄. 갱도는 -z 쪽으로 내려가고, 끝에 큰 동굴.
import * as THREE from 'three';

export const MINE = {
  HW: 3.0, // 갱도 벽까지 반폭(바닥 기준)
  WALL: 2.75, // 걷는 벽선(몸 가장자리가 여기서 멈춤)
  TH: 5.9, // 갱도 천장 높이
  LINTEL: 5.0, // 갱도 나무틀 가로보 아랫면 높이
  Z0: -3, // 여기까지 평평, 이후 내리막
  Z1: -34, // 내리막 끝
  ZEND: -36.8, // 갱도 관 끝(동굴 벽 속으로 살짝 들어감)
  D: 7, // 동굴 바닥 깊이(입구보다 7m 아래)
  CZ: -49.5, // 동굴 중심 z
  CH: 11, // 동굴 천장 꼭대기 높이(바닥에서)
  RAIL_X: -1.5, // 레일 중심 x(왼쪽)
  HILL: { cz: -36, rx: 26, rz: 36, h: 17 }, // 바위산(반타원체)
} as const;
const { Z0, Z1, D, CZ, WALL } = MINE;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const sm = (t: number) => t * t * (3 - 2 * t);

/** 갱도·동굴 바닥 높이(위치 상관없이 z 로만) */
export function floorAt(z: number) {
  const t = clamp01((Z0 - z) / (Z0 - Z1));
  return -D * (0.5 * t + 0.5 * sm(t));
}
/** 동굴 중심에서 본 각도(0 = +z, 즉 갱도 쪽) */
export const caveTh = (x: number, z: number) => Math.atan2(x, z - CZ);
/** 동굴 벽 반지름(바닥 높이). 입구 쪽 13.5m, 안쪽으로 갈수록 조금 넓고 울퉁불퉁 */
export function caveR(th: number) {
  const s2 = Math.sin(th / 2) ** 2;
  return 13.5 + 1.6 * s2 + s2 * (0.9 * Math.sin(3 * th) + 0.5 * Math.sin(7 * th + 1));
}
/** 동굴 벽 고리: 바닥에서의 높이와 반지름 배율(둥근 돔) */
export const RING_H = [0, 1.4, 3.0, 4.6, 6.3, 7.9, 9.3, 10.4, 11];
export const RING_F = [1, 1.04, 1.05, 1.0, 0.9, 0.74, 0.54, 0.3, 0];
/** 동굴 벽이 높이 h 에서 얼마나 나와 있나(반지름 배율) */
export function wallF(h: number) {
  for (let i = 1; i < RING_H.length; i++) if (h <= RING_H[i]) return RING_F[i - 1] + ((RING_F[i] - RING_F[i - 1]) * (h - RING_H[i - 1])) / (RING_H[i] - RING_H[i - 1]);
  return 0;
}

// ── 충돌용 다각형
type P2 = [number, number];
const WALLF = 0.94;
const caveWall = (th: number): P2 => { const r = caveR(th) * WALLF; return [r * Math.sin(th), CZ + r * Math.cos(th)]; };
let ths = 0.2;
for (let i = 0; i < 30; i++) ths = Math.asin(WALL / (caveR(ths) * WALLF));
/** 걸을 수 있는 굴 안(입구 선 z=0.6 으로 닫힘) */
const INTERIOR: P2[] = [[WALL, 0.6]];
for (let i = 0; i <= 60; i++) INTERIOR.push(caveWall(ths + ((Math.PI * 2 - 2 * ths) * i) / 60));
INTERIOR.push([-WALL, 0.6]);
/** 바위(못 들어가는 곳): 산 바깥 둘레 + 굴 안 벽. 입구 선만 뚫려 있다 */
const FRONT: P2[] = [[3.7, 0.9], [5.6, 1.7], [8.2, 1.6], [10.6, 0.2], [12.4, -2.6]];
const ROCK: P2[] = [[WALL, 0.6], ...FRONT];
/** 산이 땅을 덮는 둘레(x,z). 바깥 땅에 이 모양 구멍을 내야 내리막 갱도가 땅에 가려지지 않는다 */
export const FOOTPRINT: P2[] = [];
{
  const { cz, rx, rz } = MINE.HILL;
  for (let a = 30; a <= 330; a += 10) { const r = (a * Math.PI) / 180; ROCK.push([rx * Math.sin(r), cz + rz * Math.cos(r)]); }
  for (const [x, z] of [...FRONT].reverse()) ROCK.push([-x, z]);
  // 땅 구멍은 바위 더미 앞면보다 안쪽으로(빈틈으로 하늘이 비치지 않게)
  const HF: P2[] = [[2.9, 0.3], [3.8, 0.2], [5.2, -0.2], [7.6, -1.2], [10.2, -2.6], [12.4, -3.9]];
  FOOTPRINT.push(...HF, ...ROCK.slice(FRONT.length + 1, FRONT.length + 1 + 31), ...[...HF].reverse().map(([x, z]) => [-x, z] as P2));
  ROCK.push(...[...INTERIOR].reverse().slice(0, -1));
}
const BB = { x0: -28, x1: 28, z0: -74, z1: 3 };

function inPoly(poly: P2[], x: number, z: number) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
const _near = { x: 0, z: 0, d: 0 };
function nearest(poly: P2[], x: number, z: number) {
  let best = 1e9;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[j], [bx, bz] = poly[i];
    const ex = bx - ax, ez = bz - az;
    const t = clamp01(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1));
    const px = ax + ex * t, pz = az + ez * t, d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; _near.x = px; _near.z = pz; }
  }
  _near.d = best;
  return _near;
}

/** 굴(갱도+동굴) 안인가 */
export function inside(x: number, z: number) {
  return x > -16 && x < 16 && z < 0.6 && z > -66 && inPoly(INTERIOR, x, z);
}
/** 바위 속인가(산·벽) */
export function inRock(x: number, z: number) {
  return x > BB.x0 && x < BB.x1 && z > BB.z0 && z < BB.z1 && inPoly(ROCK, x, z);
}
/** 굴 안 바닥 높이, 밖이면 null */
export function groundY(x: number, z: number): number | null {
  return inside(x, z) ? floorAt(z) : null;
}
/** 굴 안에서 카메라가 올라갈 수 있는 높이(갱도는 나무틀 아래, 동굴은 돔 아래) */
export function ceilingY(x: number, z: number) {
  const th = caveTh(x, z), rr = Math.hypot(x, z - CZ) / caveR(th);
  if (z > -36.5 || rr > 1) return floorAt(z) + MINE.LINTEL;
  for (let i = RING_F.length - 1; i > 2; i--) {
    if (rr <= RING_F[i - 1]) {
      const t = (rr - RING_F[i]) / (RING_F[i - 1] - RING_F[i]);
      return -D + RING_H[i] + (RING_H[i - 1] - RING_H[i]) * t;
    }
  }
  return -D + RING_H[2];
}

/** 벽·산을 뚫지 못하게 밀어낸다(r = 몸 반지름). 움직였으면 true */
export function clampInside(pos: THREE.Vector3, r = 0.5) {
  let moved = false;
  for (let it = 0; it < 2; it++) {
    if (pos.x < BB.x0 - r || pos.x > BB.x1 + r || pos.z < BB.z0 - r || pos.z > BB.z1 + r) return moved;
    const inR = inPoly(ROCK, pos.x, pos.z);
    const n = nearest(ROCK, pos.x, pos.z);
    if (n.d < 1e-6) { pos.z += 0.01; continue; }
    if (inR) { const k = (n.d + r) / n.d; pos.x += (n.x - pos.x) * k; pos.z += (n.z - pos.z) * k; moved = true; }
    else if (n.d < r) { const k = r / n.d; pos.x = n.x + (pos.x - n.x) * k; pos.z = n.z + (pos.z - n.z) * k; moved = true; }
    else return moved;
  }
  return moved;
}

/** 머리(head)가 굴 안일 때, 카메라(cam)가 벽 너머·천장 위로 나가지 않게 당긴다(cam 을 고침) */
export function fitCamera(head: THREE.Vector3, cam: THREE.Vector3, margin = 0.45) {
  if (!inside(head.x, head.z) && !(Math.abs(head.x) < 4 && head.z < 3 && head.z > -1)) return;
  const steps = 18;
  let ok = 1;
  for (let s = 1; s <= steps; s++) {
    const t = s / steps, x = head.x + (cam.x - head.x) * t, z = head.z + (cam.z - head.z) * t;
    if (inRock(x, z) || nearest(ROCK, x, z).d < margin) { ok = (s - 1) / steps; break; }
  }
  if (ok < 1) cam.lerpVectors(head, cam, Math.max(ok, 0.12));
  if (inside(cam.x, cam.z)) {
    cam.y = Math.min(cam.y, ceilingY(cam.x, cam.z) - margin);
    cam.y = Math.max(cam.y, floorAt(cam.z) + 0.6);
  }
}

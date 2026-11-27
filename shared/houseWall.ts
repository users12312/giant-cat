// 집고양이 벽 타기(순수 계산, 11-23 사장님: '스파이더맨처럼'): 방 벽·가구 옆면(작은 물건 빼고)·커튼에 붙어 오르내리고 옆으로 감.
// 면(Wall) = 축에 나란한 세운 판: 바깥쪽 방향 n(nx,nz) · 면 자리 p(x 또는 z) · 옆 범위 a0~a1(다른 축) · 아래 y0 · 위 top.
//  open = 위가 올라설 수 있는 가구 윗면(위 끝까지 오르면 그 위로 올라섬) · hang = 커튼(위 끝에서 매달려 있음). 방 벽은 천장에 닿으면 놓고 떨어짐.
// 몸 자리: 뿌리 = 면 + n × (face × 단위 + gap), 뿌리 높이 y(뒷발 = y + foot × 단위, 앞발 끝 = y + reach × 단위) — climb_curtain 동작 숫자와 같게.
// 숫자 RULES.houseSize.climb · 빠르기 HR.air.climb(단계마다)
import { RULES } from './rules';
import { HR } from './houseScale';
import { HouseWorld, Solid, surfaceAt, ceilingAt, pushCapsule, bodyBlockers } from './houseWorld';

const CL = RULES.houseSize.climb, MV = HR.move, D2R = Math.PI / 180;

export interface Wall { nx: number; nz: number; p: number; a0: number; a1: number; y0: number; top: number; open: boolean; hang: boolean }
export interface WallGrip { wall: Wall; v: number; side: number; phase: number; run?: { t: number; T: number; v0: number; off: number } } // 오르는 빠르기(+ 위) · 옆 빠르기 · 동작 위상 · run = 두 번째 점프로 후다닥 오르는 중(지난 시간·오르는 시간·처음 빠르기·면에서 아직 남은 거리 → 빨리 줄여 붙음)

const U = () => HR.unit;
const isX = (wl: Wall) => wl.nx !== 0; // 면이 x = p 에 있음(옆 축 = z)
/** 면에서 바깥으로 off 떨어진, 옆 자리 a 의 바닥 좌표 */
export function wallPoint(wl: Wall, a: number, off: number) {
  return isX(wl) ? { x: wl.p + wl.nx * off, z: a } : { x: a, z: wl.p + wl.nz * off };
}
export const wallYaw = (wl: Wall) => Math.atan2(-wl.nx, -wl.nz); // 면을 봄
export const sideOf = (wl: Wall, x: number, z: number) => (isX(wl) ? z : x);
const off0 = () => CL.face * U() + CL.gap; // 뿌리가 면에서 떨어진 거리
const lo = (y: number) => y + CL.foot * U(); // 뒷발 높이
const hi = (y: number) => y + CL.reach * U(); // 앞발 끝 높이
/** 이 면에서 뿌리가 갈 수 있는 가장 높은 곳 */
export const wallMax = (wl: Wall) => wl.top - CL.reach * U() - CL.topGap;
/** 뒷발이 y 에 있을 때의 뿌리 높이 */
export const rootFromFeet = (feet: number) => feet - CL.foot * U();

/** (x,z) 에서 dir 쪽(단위 벡터)으로 dist 안에 있는 세운 면: 높이 [y+턱, y+몸높이] 에 걸치는 가구 상자(둥근 것·작은 물건 빼고)·방 벽·커튼. 정면에서 aim 도 안만 */
export function findWall(w: HouseWorld, x: number, y: number, z: number, dx: number, dz: number, dist: number): Wall | null {
  const cos = Math.cos(CL.aim * D2R);
  let best: Wall | null = null, bt = dist;
  const tryFace = (nx: number, nz: number, p: number, a0: number, a1: number, y0: number, top: number, open: boolean) => {
    const dn = -(dx * nx + dz * nz); // 면 쪽으로 가는 몫
    if (dn < cos) return;
    const t = nx !== 0 ? (p - x) / dx : (p - z) / dz;
    if (!(t >= -0.02 && t <= bt)) return;
    const a = nx !== 0 ? z + dz * t : x + dx * t;
    if (a < a0 || a > a1) return;
    if (top - Math.max(y, y0) <= MV.stepUp * 1.5) return; // 턱은 그냥 넘어감
    bt = t; best = { nx, nz, p, a0, a1, y0, top, open, hang: false };
  };
  tryFace(1, 0, w.x0, w.z0, w.z1, 0, w.ceil, false); tryFace(-1, 0, w.x1, w.z0, w.z1, 0, w.ceil, false);
  tryFace(0, 1, w.z0, w.x0, w.x1, 0, w.ceil, false); tryFace(0, -1, w.z1, w.x0, w.x1, 0, w.ceil, false);
  for (const s of w.solids) {
    if (s.round || s.name?.startsWith('item:') || s.name === 'human' || s.y1 <= y + MV.stepUp || s.y0 >= y + MV.height) continue;
    tryFace(-1, 0, s.x0, s.z0, s.z1, s.y0, s.y1, true); tryFace(1, 0, s.x1, s.z0, s.z1, s.y0, s.y1, true);
    tryFace(0, -1, s.z0, s.x0, s.x1, s.y0, s.y1, true); tryFace(0, 1, s.z1, s.x0, s.x1, s.y0, s.y1, true);
  }
  const b = best as Wall | null;
  if (b && b.nx === 1 && !b.open && w.climbs) { // 커튼(-x 벽 앞): 그 자리 면·위 끝, 위 끝에서 매달려 있음
    const a = z + dz * bt;
    const c = w.climbs.find((k) => a >= k.z0 && a <= k.z1);
    if (c) return { ...b, p: c.x, a0: c.z0, a1: c.z1, top: c.top, hang: true };
  }
  return b;
}

/** 면 앞 몸 자리(바깥 radius×2 두께, 옆 ±radius, 높이 yb~yt)에 걸리는 상자 */
function bodyHit(w: HouseWorld, wl: Wall, a: number, yb: number, yt: number): Solid | null {
  const r = MV.radius * 0.8, n0 = 0.005, n1 = MV.radius * 2;
  for (const s of w.solids) {
    if (s.y0 >= yt || s.y1 <= yb) continue;
    const [m0, m1, l0, l1] = isX(wl) ? [s.x0, s.x1, s.z0, s.z1] : [s.z0, s.z1, s.x0, s.x1];
    const nn = isX(wl) ? wl.nx : wl.nz;
    const f0 = Math.min(wl.p + nn * n0, wl.p + nn * n1), f1 = Math.max(wl.p + nn * n0, wl.p + nn * n1);
    if (m1 <= f0 || m0 >= f1 || l1 <= a - r || l0 >= a + r) continue;
    return s;
  }
  return null;
}

/** 서 있을 수 있나(그 높이 면 위 · 머리 위 공간 · 옆 가구에 안 박힘) */
function standsAt(w: HouseWorld, x: number, z: number, yaw: number, h: number) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  for (const k of [-1, 0, 1]) if (Math.abs(surfaceAt(w, x + fx * MV.half * k * 0.9, z + fz * MV.half * k * 0.9, h + MV.stepUp) - h) > MV.stepUp) return false;
  if (ceilingAt(w, x, z, h) - h < MV.height) return false;
  return !pushCapsule(bodyBlockers(w, h + MV.stepUp, h + MV.height, MV.radius * 0.5), x, z, fx, fz, MV.half, MV.radius);
}

/** 이 면 옆 자리 a·뿌리 높이 y 에 붙을 수 있나(앞에 다른 가구가 없음) */
export const canGrip = (w: HouseWorld, wl: Wall, a: number, y: number) =>
  a >= wl.a0 + MV.radius * 0.5 && a <= wl.a1 - MV.radius * 0.5 && !bodyHit(w, wl, a, Math.max(lo(y), wl.y0) + 0.01, hi(y));

export type GripResult =
  | { k: 'stay' }
  | { k: 'top'; x: number; z: number; y: number; yaw: number } // 위로 올라섬
  | { k: 'down'; x: number; z: number; y: number; yaw: number } // 아래 면에 내려섬(면을 등지고)
  | { k: 'drop'; vx: number; vz: number }; // 놓고 떨어짐

/** 위 끝(또는 머리 위 얇은 판)에 올라설 자리: 면 안쪽 판 위(open) / 머리 위 판(선반) 위 */
function topSpot(w: HouseWorld, wl: Wall, a: number, h: number, inward: boolean, side: number) {
  const yawIn = wallYaw(wl);
  if (inward) { // 가구 윗면: 면 안쪽으로 몸 반 + 조금
    for (const d of [MV.half + 0.02, MV.half * 1.6, MV.half * 0.95]) {
      const q = wallPoint(wl, a, -d);
      if (standsAt(w, q.x, q.z, yawIn, h)) return { x: q.x, z: q.z, y: h, yaw: yawIn };
    }
    // 윗면이 몸길이보다 얕으면(어른 고양이 · 책장 깊이 0.3 m) 옆으로 돌아서 섬(누르는 쪽 먼저, 없으면 오른쪽)
    const right = Math.atan2(-Math.cos(yawIn), Math.sin(yawIn)), left = right + Math.PI;
    for (const d of [MV.radius + 0.02, MV.half * 0.95, MV.half + 0.02]) {
      const q = wallPoint(wl, a, -d);
      for (const y of side < 0 ? [left, right] : [right, left]) if (standsAt(w, q.x, q.z, y, h)) return { x: q.x, z: q.z, y: h, yaw: y };
    }
    return null;
  }
  // 머리 위 판(벽에 붙은 선반): 면 바깥 판 위, 옆으로 보고(누르는 쪽, 없으면 오른쪽)
  const right = Math.atan2(-Math.cos(yawIn), Math.sin(yawIn)) /* 면을 볼 때 오른쪽 */, left = right + Math.PI;
  for (const d of [MV.radius + 0.02, MV.radius * 2, MV.radius * 3]) {
    const q = wallPoint(wl, a, d);
    for (const y of side < 0 ? [left, right] : [right, left]) if (standsAt(w, q.x, q.z, y, h)) return { x: q.x, z: q.z, y: h, yaw: y };
  }
  return null;
}

/** 붙어 있는 한 걸음. up·side = 면 기준 입력(-1~1, 위·오른쪽 +). pos.y = 뿌리 높이 · force = 오르는 빠르기를 이 값으로 바로(후다닥 오르기, 입력 안 봄) */
export function gripStep(g: WallGrip, pos: { x: number; y: number; z: number }, w: HouseWorld, up: number, side: number, dt: number, force?: number): GripResult {
  const wl = g.wall, sp = HR.air.climb;
  const wantV = Math.abs(up) > 0.15 ? Math.sign(up) * sp * Math.min(1, Math.abs(up)) : 0;
  const wantS = Math.abs(side) > 0.15 ? Math.sign(side) * sp * CL.side * Math.min(1, Math.abs(side)) : 0;
  const k = Math.min(1, dt * 12);
  if (force !== undefined) { g.v = force; g.side *= 1 - k; } else { g.v += (wantV - g.v) * k; g.side += (wantS - g.side) * k; }
  const a = sideOf(wl, pos.x, pos.z), yawIn = wallYaw(wl);
  // 옆: 면을 볼 때 오른쪽 = (-cos yaw, sin yaw) 의 옆 축 몫
  const rs = isX(wl) ? Math.sin(yawIn) : -Math.cos(yawIn);
  let na = a + g.side * rs * dt;
  if (!canGrip(w, wl, na, pos.y)) { na = a; g.side = 0; }
  let ny = pos.y + g.v * dt;
  const max = wallMax(wl);
  if (g.v > 0) {
    // 머리 위에 걸리는 판: 얇으면(선반) 그 위로 올라섬, 두꺼우면 막힘
    const s = bodyHit(w, wl, na, hi(pos.y), hi(ny));
    if (s && s.y0 >= hi(pos.y) - 0.01) {
      if (s.y1 - s.y0 <= MV.height) { const t = topSpot(w, wl, na, s.y1, false, side); if (t) return { k: 'top', ...t }; }
      ny = pos.y; g.v = 0;
    } else if (ny >= max) {
      if (wl.open) { const t = topSpot(w, wl, na, surfaceAt(w, wallPoint(wl, na, -MV.half).x, wallPoint(wl, na, -MV.half).z, wl.top + MV.stepUp), true, side); if (t) return { k: 'top', ...t }; ny = max; g.v = 0; }
      else if (wl.hang) { ny = max; g.v = 0; }
      else return { k: 'drop', vx: wl.nx * CL.out, vz: wl.nz * CL.out }; // 천장: 놓고 떨어짐
    }
  } else if (g.v < 0) {
    // 아래: 뒷발이 발밑 면에 닿으면 면을 등지고 내려섬 · 가구 옆면 밑 끝을 지나면 놓음
    const q = wallPoint(wl, na, off0() + MV.radius);
    const under = surfaceAt(w, q.x, q.z, lo(pos.y) + MV.stepUp);
    if (lo(ny) <= under + 0.005) {
      const out = Math.atan2(wl.nx, wl.nz), d = wallPoint(wl, na, MV.half + MV.radius + 0.02);
      if (standsAt(w, d.x, d.z, out, under)) return { k: 'down', x: d.x, z: d.z, y: under, yaw: out };
      return { k: 'drop', vx: wl.nx * CL.out, vz: wl.nz * CL.out };
    }
    if (lo(ny) < wl.y0 - 0.02) return { k: 'drop', vx: wl.nx * CL.out, vz: wl.nz * CL.out };
  }
  const p = wallPoint(wl, na, off0());
  pos.x = p.x; pos.z = p.z; pos.y = ny;
  // 동작 위상 = 움직인 거리(너무 빠르면 1초 cycle 바퀴까지)
  const dist = Math.hypot(g.v, g.side) * dt, stride = CL.stride * U();
  g.phase = (((g.phase + Math.sign(g.v || g.side) * Math.min(dist / stride, (g.run ? RULES.houseSize.scramble.cycle : CL.cycle) * dt)) % 1) + 1) % 1;
  return { k: 'stay' };
}

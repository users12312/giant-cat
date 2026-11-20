// 집고양이 방 모양(순수 계산): 가구 = 축에 나란한 상자(Solid). 윗면은 올라설 수 있는 면, 옆면은 막힘.
// 고양이 조작(houseMove.ts)·물건(lab/catmove/catProps.ts)·카메라가 같이 쓴다. 좌표: x·z 바닥, y 위. 길이 m.

/** round = 둥근 기둥(상자에 꼭 맞는 원기둥: 협탁·화분) */
export interface Solid { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; name?: string; round?: boolean }
/** 발톱으로 오를 수 있는 세운 면(커튼): 면 x(방 쪽 = +x), 너비 z0~z1, 꼭대기 높이 top */
export interface Climbable { x: number; z0: number; z1: number; top: number }
export interface HouseWorld { solids: Solid[]; x0: number; x1: number; z0: number; z1: number; ceil: number; climbs?: Climbable[] }

const EPS = 0.004;

export function inside(s: Solid, x: number, z: number, m = 0) {
  if (s.round) return Math.hypot(x - (s.x0 + s.x1) / 2, z - (s.z0 + s.z1) / 2) < (s.x1 - s.x0) / 2 - m;
  return x > s.x0 + m && x < s.x1 - m && z > s.z0 + m && z < s.z1 - m;
}

/** (x,z) 에서 높이 maxY(+약간) 이하로 가장 높은 윗면. 방 밖이면 -1(벽) */
export function surfaceAt(w: HouseWorld, x: number, z: number, maxY = 99, margin = 0): number {
  if (x < w.x0 || x > w.x1 || z < w.z0 || z > w.z1) return -1;
  let h = 0;
  for (const s of w.solids) if (s.y1 <= maxY + EPS && s.y1 > h && inside(s, x, z, margin)) h = s.y1;
  return h;
}

/** (x,z) 위 높이 y 에서 머리 위로 가장 가까운 판 밑면(없으면 천장) */
export function ceilingAt(w: HouseWorld, x: number, z: number, y: number): number {
  let c = w.ceil;
  for (const s of w.solids) if (s.y0 > y + EPS && s.y0 < c && inside(s, x, z)) c = s.y0;
  return c;
}

/** 점에서 상자(바닥 평면 위 사각형)까지 거리 + 가장 가까운 점 방향(밀어내기) */
function rectPush(s: Solid, x: number, z: number) {
  if (s.round) {
    const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2, r = (s.x1 - s.x0) / 2;
    const dx = x - cx, dz = z - cz, l = Math.hypot(dx, dz) || 1e-6;
    return { d: l - r, nx: dx / l, nz: dz / l };
  }
  const cx = Math.max(s.x0, Math.min(x, s.x1)), cz = Math.max(s.z0, Math.min(z, s.z1));
  let dx = x - cx, dz = z - cz;
  let d = Math.hypot(dx, dz);
  if (d < 1e-6) { // 안쪽: 가장 가까운 변으로
    const o = [x - s.x0, s.x1 - x, z - s.z0, s.z1 - z];
    const i = o.indexOf(Math.min(...o));
    dx = i === 0 ? -1 : i === 1 ? 1 : 0; dz = i === 2 ? -1 : i === 3 ? 1 : 0;
    return { d: -o[i], nx: dx, nz: dz };
  }
  return { d, nx: dx / d, nz: dz / d };
}

/** 높이 [lo, hi] 사이에 걸치는 상자 = 이 높이에서 걷는 몸을 막는 것 */
export function blockers(w: HouseWorld, lo: number, hi: number) {
  return w.solids.filter((s) => s.y1 > lo + EPS && s.y0 < hi);
}

/** 캡슐(가운데 x,z · 방향 fx,fz · 앞뒤 half · 반지름 r)을 막는 상자 밖으로 밀어낸 위치. 바뀌지 않으면 null */
export function pushCapsule(list: Solid[], x: number, z: number, fx: number, fz: number, half: number, r: number) {
  let px = x, pz = z, moved = false;
  for (let it = 0; it < 3; it++) {
    let any = false;
    for (const s of list) {
      for (const k of [-1, -0.5, 0, 0.5, 1]) {
        const qx = px + fx * half * k, qz = pz + fz * half * k;
        const p = rectPush(s, qx, qz);
        if (p.d < r) { px += p.nx * (r - p.d); pz += p.nz * (r - p.d); any = moved = true; }
      }
    }
    if (!any) break;
  }
  return moved ? { x: px, z: pz } : null;
}

/** 몸 앞·가운데·뒤 세 점이 모두 높이 ground 의 같은 면 위에 있나(턱 stepUp 이하 차이), 머리 위 공간도 있나 */
export function standsOn(w: HouseWorld, x: number, z: number, fx: number, fz: number, half: number, ground: number,
  stepUp: number, height: number, margin: number) {
  for (const k of [-1, 0, 1]) {
    const qx = x + fx * half * k, qz = z + fz * half * k;
    const h = surfaceAt(w, qx, qz, ground + stepUp, ground > 0.01 ? margin : 0);
    if (h < 0 || Math.abs(h - ground) > stepUp) return false;
    if (ceilingAt(w, qx, qz, ground) - ground < height) return false;
  }
  return true;
}

/** 선분과 상자의 첫 만남(0~1), 없으면 null. 카메라 가림 검사용 */
export function segHit(s: Solid, ax: number, ay: number, az: number, bx: number, by: number, bz: number, pad = 0, padY = pad): number | null {
  let t0 = 0, t1 = 1;
  const d = [bx - ax, by - ay, bz - az], a = [ax, ay, az];
  const lo = [s.x0 - pad, s.y0 - padY, s.z0 - pad], hi = [s.x1 + pad, s.y1 + padY, s.z1 + pad];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (a[i] < lo[i] || a[i] > hi[i]) return null; continue; }
    let u = (lo[i] - a[i]) / d[i], v = (hi[i] - a[i]) / d[i];
    if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    if (t0 > t1) return null;
  }
  return t0;
}

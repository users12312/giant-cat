// 집고양이 '도와주는 점프' 계획(순수 계산): 바라보는 쪽 가까운 윗면을 찾아 착지 자리·방향·포물선을 정한다.
// 오르기: 가장자리까지 reach 안, 높이 minUp~maxUp → 가장자리 안쪽 inset 에 착지(몸이 안 들어가면 판의 긴 쪽으로 돌려 앉힘)
// 내리기: 높은 곳에서 가장자리가 downEdge 안 → 가장자리 밖 downOut 에 착지. 둘 다 없으면 제자리 콩.
// 11-23 LDK: 건너뛰기(앞이 낮아져도 reach 안에 더 높은 면이 있으면 그리로: 식탁 → 조리대, 소파 등받이 → 캣타워)
//  · 테 넘기(빨래 바구니 가장자리·의자 등받이처럼 설 수 없는 얇은 테는 넘어서 그 안·너머에 내림).
import { HR } from './houseScale';
import { HouseWorld, Solid, surfaceAt, ceilingAt, standsOn, inside, pushCapsule, bodyBlockers } from './houseWorld';

const J = HR.jump, MV = HR.move, G = 9.81, D2R = Math.PI / 180;

export interface JumpPlan {
  kind: 'up' | 'down' | 'hop';
  x0: number; y0: number; z0: number; x1: number; y1: number; z1: number;
  yaw0: number; yaw1: number; // 뛰는 방향 · 착지 뒤 바라볼 방향
  vy: number; T: number; edge: number; // 처음 위로 속도 · 체공 시간 · 가장자리까지 거리(오르기)
}

/** 포물선: 높이 y0 → y1, 수평 L. 오를 때는 뿌리가 가장자리(edge - lead)를 지날 때 윗면(over, 테를 넘을 땐 테 높이)보다 2cm 위에 있도록 꼭대기를 올림 */
export function ballistic(y0: number, y1: number, L: number, edge: number | null, clear: number, over = y1) {
  for (let c = clear; c < 0.6; c += 0.01) {
    const A = Math.max(y0, y1, over) + c;
    const vy = Math.sqrt(2 * G * (A - y0));
    const T = vy / G + Math.sqrt(2 * (A - y1) / G);
    if (edge !== null && over > y0 && L > 1e-3) {
      const te = Math.max(0, (edge - J.edgeLead) / (L / T));
      if (y0 + vy * te - 0.5 * G * te * te < over + 0.02) continue;
    }
    return { vy, T };
  }
  const A = Math.max(y0, y1, over) + 0.6, vy = Math.sqrt(2 * G * (A - y0));
  return { vy, T: vy / G + Math.sqrt(2 * (A - y1) / G) };
}

/** 착지 자리에 몸이 들어가나: 같은 면 위 · 머리 위 공간 · 그 높이의 가구(TV 등)에 안 박힘 */
const fits = (w: HouseWorld, x: number, z: number, yaw: number, h: number) =>
  surfaceAt(w, x, z, h) >= h - 0.004 && standsOn(w, x, z, Math.sin(yaw), Math.cos(yaw), MV.half, h, MV.stepUp, MV.height, MV.edge)
  && !pushCapsule(bodyBlockers(w, h + MV.stepUp, h + MV.height, MV.radius * 0.5), x, z, Math.sin(yaw), Math.cos(yaw), MV.half + 0.02, MV.radius + 0.01);

/** 착지 자리 (x,z) 를 품은 윗면 상자 */
function topBox(w: HouseWorld, x: number, z: number, h: number): Solid | undefined {
  return w.solids.find((s) => Math.abs(s.y1 - h) < 0.005 && inside(s, x, z));
}

/** 몸이 바라보는 방향으로 안 들어가면: 판의 긴 쪽 방향(바라보던 쪽에 가까운 것)으로 돌리고, 짧은 쪽에서 들어가는 자리(가운데부터)에 놓음 */
function alongBox(w: HouseWorld, x: number, z: number, yaw: number, h: number) {
  const s = topBox(w, x, z, h);
  if (!s) return null;
  const alongX = s.x1 - s.x0 > s.z1 - s.z0;
  const m = MV.half + MV.radius;
  const cands = alongX ? [Math.PI / 2, -Math.PI / 2] : [0, Math.PI];
  cands.sort((a, b) => Math.abs(wrap(a - yaw)) - Math.abs(wrap(b - yaw)));
  const lo = alongX ? s.z0 : s.x0, hi = alongX ? s.z1 : s.x1, mid = (lo + hi) / 2;
  for (let k = 0; k <= 12; k++) { // 가운데 → 양쪽으로 2cm 씩(TV 앞 좁은 자리 같은 곳)
    const c = mid + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.02;
    if (c < lo || c > hi) continue;
    const nx = alongX ? Math.min(Math.max(x, s.x0 + m), s.x1 - m) : c;
    const nz = alongX ? c : Math.min(Math.max(z, s.z0 + m), s.z1 - m);
    for (const y of cands) if (fits(w, nx, nz, y, h)) return { x: nx, z: nz, yaw: y };
  }
  return null;
}

export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** (x,z) 에서 높이 y 의 고양이가 볼 '다음 면': 위로 겹친 판(선반 두 단)이 있으면 가장 가까운 위 판, 없으면 지금 높이 근처나 아래 면 */
function firstSurface(w: HouseWorld, x: number, z: number, y: number) {
  let up = Infinity;
  for (const s of w.solids) if (s.y1 > y + MV.stepUp && s.y1 <= y + J.maxUp + 0.004 && inside(s, x, z)) up = Math.min(up, s.y1);
  return up < Infinity ? up : surfaceAt(w, x, z, y + MV.stepUp);
}

/** (x,z) 에 지금 높이 y 에서 못 넘는 벽(닿는 높이보다 큰 가구)이 서 있나 — 건너뛰기 찾을 때 그 너머는 안 봄 */
const wallAt = (w: HouseWorld, x: number, z: number, y: number) =>
  w.solids.some((s) => s.y1 > y + J.maxUp + 0.004 && s.y0 < y + MV.height && inside(s, x, z));

/** 지금 자리(x,y,z)·방향 yaw 에서 갈 곳 찾기. speed = 걷던 속도(콩 점프 앞으로 거리) */
export function planJump(w: HouseWorld, x: number, y: number, z: number, yaw: number, speed: number): JumpPlan {
  const roof = ceilingAt(w, x, z, y);
  for (const a of J.cone) {
    const yy = yaw + a * D2R, fx = Math.sin(yy), fz = Math.cos(yy);
    let e = -1, h1 = y;
    for (let d = 0.04; d <= Math.max(J.reach, J.downEdge) + 0.02; d += 0.02) {
      const h = firstSurface(w, x + fx * d, z + fz * d, y);
      if (h < 0) break;
      if (Math.abs(h - y) > MV.stepUp) { e = d; h1 = h; break; }
    }
    if (e < 0) continue;
    if (h1 < y - MV.stepUp) { // 건너뛰기: 낮아진 너머 reach 안에 더 높은 면
      for (let d = e + 0.02; d <= J.reach + 0.02; d += 0.02) {
        const px = x + fx * d, pz = z + fz * d;
        if (wallAt(w, px, pz, y)) break;
        const h = firstSurface(w, px, pz, y);
        if (h < 0) break;
        if (h >= y + J.minUp) { e = d; h1 = h; break; }
      }
    }
    if (h1 >= y + J.minUp) { // 오르기
      if (e > J.reach || e < MV.half * 0.75 || roof - y < h1 - y + MV.height) continue;
      if (roof < h1 + 0.3) continue;
      // 바라보는 방향 그대로 들어가는 자리를 먼저(가장자리에서 가까운 것부터), 없으면 판의 긴 쪽으로 돌려 앉힘
      let land: { x: number; z: number; yaw: number } | null = null;
      for (let dl = e + J.inset; dl < e + J.inset + 0.3 && !land; dl += 0.03) {
        const lx = x + fx * dl, lz = z + fz * dl;
        if (Math.abs(surfaceAt(w, lx, lz, h1) - h1) > 0.004) break;
        if (fits(w, lx, lz, yy, h1)) land = { x: lx, z: lz, yaw: yy };
      }
      const ex = x + fx * (e + J.inset), ez = z + fz * (e + J.inset);
      if (!land && Math.abs(surfaceAt(w, ex, ez, h1) - h1) < 0.004) land = alongBox(w, ex, ez, yy, h1);
      let rim = -1; // 테 넘기: 설 수 없는 얇은 테(높이 0.4 m 이하) 너머·안쪽 면에 내림
      if (!land && h1 - y <= 0.4) {
        for (let dl = e + 0.04; dl < e + J.inset + 0.3 && !land; dl += 0.03) {
          const lx = x + fx * dl, lz = z + fz * dl;
          const sl = surfaceAt(w, lx, lz, h1 - MV.stepUp);
          if (sl < 0) break;
          if (fits(w, lx, lz, yy, sl)) { land = { x: lx, z: lz, yaw: yy }; rim = sl; }
        }
      }
      if (!land) continue;
      // 공중에서 몸을 돌려 앉히면 앞발이 가장자리를 비스듬히 지나므로 조금 더 높이
      const hl = rim >= 0 ? rim : Math.max(h1, surfaceAt(w, land.x, land.z, h1 + MV.stepUp)); // 낮은 턱(사운드바 등) 위면 그 높이에 착지
      const b = ballistic(y, hl, Math.hypot(land.x - x, land.z - z), e, J.clear + (Math.abs(wrap(land.yaw - yy)) > 0.3 ? 0.05 : 0), Math.max(hl, h1));
      return { kind: hl >= y ? 'up' : 'down', x0: x, y0: y, z0: z, x1: land.x, y1: hl, z1: land.z, yaw0: yy, yaw1: land.yaw, vy: b.vy, T: b.T, edge: e };
    } else if (h1 < y - MV.stepUp) { // 내리기
      if (e > J.downEdge) continue;
      for (let dl = e + J.downOut; dl < e + J.downOut + 0.35; dl += 0.05) {
        const lx = x + fx * dl, lz = z + fz * dl;
        const h = surfaceAt(w, lx, lz, y - MV.stepUp);
        if (h < 0) break;
        if (!fits(w, lx, lz, yy, h)) continue;
        const b = ballistic(y, h, dl, null, J.downClear); // 먼저 살짝 떠올라 뒷발이 가장자리에 안 걸리게
        return { kind: 'down', x0: x, y0: y, z0: z, x1: lx, y1: h, z1: lz, yaw0: yy, yaw1: yy, vy: b.vy, T: b.T, edge: e };
      }
    }
  }
  // 갈 곳 없음: 제자리(걷던 만큼 앞으로) 콩
  const fwd = Math.min(J.hopFwd, speed * 0.3);
  let lx = x + Math.sin(yaw) * fwd, lz = z + Math.cos(yaw) * fwd;
  if (!fits(w, lx, lz, yaw, y)) { lx = x; lz = z; }
  const top = Math.min(J.hop, Math.max(0.02, roof - y - MV.height));
  const vy = Math.sqrt(2 * G * top);
  return { kind: 'hop', x0: x, y0: y, z0: z, x1: lx, y1: y, z1: lz, yaw0: yaw, yaw1: yaw, vy, T: 2 * vy / G, edge: 0 };
}

/** 커튼에 매달린 자리(x,y,z)에서 뛰어내리기·건너기: 방향 yaw 둘레 ±60° 안, 지금보다 조금 높은 곳까지 윗면을 찾아 가장 높은(선반) 곳, 없으면 아래 바닥 */
export function planLeap(w: HouseWorld, x: number, y: number, z: number, yaw: number, reach: number): JumpPlan {
  let best: { x: number; z: number; h: number; yaw: number; score: number } | null = null;
  for (const a of [0, 20, -20, 40, -40, 60, -60]) {
    const yy = yaw + a * D2R, fx = Math.sin(yy), fz = Math.cos(yy);
    for (let d = 0.25; d <= reach; d += 0.05) {
      const lx = x + fx * d, lz = z + fz * d;
      const h = surfaceAt(w, lx, lz, y + 0.25);
      if (h < 0) break;
      if (h < 0.05 && d > 0.6) continue; // 바닥은 가까이만
      let ly = yy;
      if (!fits(w, lx, lz, ly, h)) { const al = alongBox(w, lx, lz, yy, h); if (!al) continue; ly = al.yaw; }
      const score = h * 3 - d - Math.abs(a) * 0.01;
      if (!best || score > best.score) best = { x: lx, z: lz, h, yaw: ly, score };
    }
  }
  const t = best ?? { x: x + Math.sin(yaw) * 0.35, z: z + Math.cos(yaw) * 0.35, h: Math.max(0, surfaceAt(w, x + Math.sin(yaw) * 0.35, z + Math.cos(yaw) * 0.35, y)), yaw };
  const b = ballistic(y, t.h, Math.hypot(t.x - x, t.z - z), null, 0.08);
  return { kind: t.h < y - 0.1 ? 'down' : 'up', x0: x, y0: y, z0: z, x1: t.x, y1: t.h, z1: t.z, yaw0: yaw, yaw1: t.yaw, vy: b.vy, T: b.T, edge: 0 };
}

/** 체공 t 초의 뿌리 높이·수평 비율 */
export function airAt(p: JumpPlan, t: number) {
  const u = Math.min(1, Math.max(0, t / p.T));
  const y = t >= p.T ? p.y1 : p.y0 + p.vy * t - 0.5 * G * t * t;
  return { u, y };
}

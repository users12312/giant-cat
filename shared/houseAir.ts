// 집고양이 공중(순수 계산): 누르면 바로 뜨고(서 있으면 0.05초 웅크림), 속도·중력으로 날고, 공중에서도 방향을 바꿈.
// 도와주는 점프는 '부드러운 자석': planJump 가 찾은 오를 곳에 닿게 처음 속도를 맞추고 공중에서 수평 속도를 조금씩 당김(조작은 안 잠금).
// 가장자리에서 걸어 나가면 그냥 떨어짐(코요테 시간 안에 누르면 점프). 숫자 RULES.houseSize.air
import { RULES } from './rules';
import { HR, catScale } from './houseScale';
import { HouseWorld, surfaceAt, ceilingAt, pushCapsule, blockers } from './houseWorld';
import { JumpPlan, planJump, wrap } from './houseJump';

const A = RULES.houseSize.air, MV = HR.move, G = 9.81;
const sz = () => catScale() / RULES.houseSize.at; // 0.4배 기준 값을 지금 배율로

export interface AirState {
  vx: number; vy: number; vz: number; // 속도(m/s)
  v0: number; // 처음 위로 속도(동작 진행: 위로 v0 → 꼭대기 0 → 아래로 -v0)
  g0: number; // 뜬 곳(또는 떨어지기 시작한 곳) 높이
  magnet: { x: number; y: number; z: number; d0: number } | null; // 도와주는 점프가 노리는 착지 자리 · 처음 수평 거리
  cut: boolean; // 단추를 떼서 위로 속도를 이미 줄였나
  coyote: number; // 걸어서 떨어진 경우 남은 점프 받기 시간
}

/** 지금 높이 y 에서 hy 높이로 내려올 때까지 걸릴 시간(위로 vy). 안 닿으면 null */
function timeTo(y: number, vy: number, hy: number) {
  const d = vy * vy + 2 * G * (y - hy);
  if (d < 0) return null;
  return (vy + Math.sqrt(d)) / G;
}

/** 뜀: 오를 곳(또는 내릴 곳)이 있으면 그곳으로 가는 속도, 없으면 걷던 속도 그대로 + 위로(꾹 누르면 hop 높이) */
export function launch(w: HouseWorld, x: number, y: number, z: number, yaw: number, vx: number, vz: number, speed: number, plan?: JumpPlan): AirState {
  const p = plan ?? planJump(w, x, y, z, yaw, speed);
  if (p.kind !== 'hop') {
    const L = Math.hypot(p.x1 - x, p.z1 - z), k = L > 1e-4 ? L / p.T : 0;
    const dx = L > 1e-4 ? (p.x1 - x) / L : 0, dz = L > 1e-4 ? (p.z1 - z) / L : 0;
    return { vx: dx * k, vy: p.vy, vz: dz * k, v0: p.vy, g0: y, magnet: { x: p.x1, y: p.y1, z: p.z1, d0: Math.max(0.05, L) }, cut: true, coyote: 0 };
  }
  const roof = ceilingAt(w, x, z, y);
  const top = Math.min(A.hop * sz(), Math.max(0.02, roof - y - MV.height));
  const vy = Math.sqrt(2 * G * top);
  return { vx, vy, vz, v0: vy, g0: y, magnet: null, cut: false, coyote: 0 };
}

/** 걸어서 가장자리 밖으로: 위로 속도 0 으로 떨어지기 시작 */
export function fallOff(y: number, vx: number, vz: number): AirState {
  return { vx, vy: 0, vz, v0: 2, g0: y, magnet: null, cut: true, coyote: A.coyote };
}

/** 공중 한 걸음. 땅에 닿으면 그 높이를 돌려줌(아니면 null). want = 입력 방향(세상, 크기 0~1)·최고 속도 */
export function airStep(a: AirState, pos: { x: number; y: number; z: number }, yaw: { v: number }, w: HouseWorld,
  inp: { mx: number; mz: number; held: boolean }, maxSpeed: number, dt: number): number | null {
  a.coyote = Math.max(0, a.coyote - dt);
  // 가변 높이: 오르는 중에 떼면 위로 속도를 줄임(자석 점프는 끝까지 도와줌)
  if (!a.cut && !inp.held && a.vy > 0) { a.vy *= A.cut; a.cut = true; }
  // 공중 조작(땅보다 약하게): 입력 쪽 속도로 조금씩
  const mag = Math.min(1, Math.hypot(inp.mx, inp.mz));
  const acc = A.accel * sz() * dt;
  if (mag > 0.05) {
    const tx = inp.mx / Math.max(mag, 1e-6) * maxSpeed * mag, tz = inp.mz / Math.max(mag, 1e-6) * maxSpeed * mag;
    const dx = tx - a.vx, dz = tz - a.vz, dl = Math.hypot(dx, dz);
    if (dl > 1e-6) { const s = Math.min(1, acc / dl); a.vx += dx * s; a.vz += dz * s; }
  }
  // 부드러운 자석: 반대로 밀지 않으면 착지 자리에 닿는 수평 속도로 당김
  if (a.magnet) {
    const m = a.magnet;
    const rx = m.x - pos.x, rz = m.z - pos.z, rl = Math.hypot(rx, rz);
    const oppose = mag > 0.05 && rl > 1e-3 ? -(inp.mx * rx + inp.mz * rz) / (mag * rl) : 0;
    const t = timeTo(pos.y, a.vy, m.y);
    if (oppose > 0.3) a.magnet = null; // 반대로 밀면 놓아 줌
    else if (t && t > 0.03) {
      const k = Math.min(1, A.magnet * dt);
      a.vx += (rx / t - a.vx) * k; a.vz += (rz / t - a.vz) * k;
    }
  }
  a.vy -= G * dt;
  let nx = pos.x + a.vx * dt, nz = pos.z + a.vz * dt;
  const ny = pos.y + a.vy * dt;
  // 머리 위 판에 닿으면 위로 속도 0
  if (a.vy > 0 && ceilingAt(w, nx, nz, pos.y) < ny + MV.height) a.vy = 0;
  // 옆면: 그 높이의 가구·벽에서 미끄러지듯 밀려남(막히지 않음)
  const fx = Math.sin(yaw.v), fz = Math.cos(yaw.v);
  const hook = MV.height * 0.6; // 발보다 이만큼 높은 판 가장자리까지는 걸쳐 올라섬(밀어내지 않음)
  const p = pushCapsule(blockers(w, ny + hook, ny + MV.height), nx, nz, fx, fz, MV.half * 0.8, MV.radius);
  if (p) {
    const ox = p.x - nx, oz = p.z - nz, ol = Math.hypot(ox, oz) || 1;
    const vn = (a.vx * ox + a.vz * oz) / ol; // 벽 쪽 속도만 지움(벽을 따라 미끄러짐)
    if (vn < 0) { a.vx -= vn * ox / ol; a.vz -= vn * oz / ol; }
    nx = p.x; nz = p.z;
  }
  nx = Math.min(w.x1 - MV.radius, Math.max(w.x0 + MV.radius, nx));
  nz = Math.min(w.z1 - MV.radius, Math.max(w.z0 + MV.radius, nz));
  // 바라보는 쪽 = 나는 쪽(빨리)
  const hs = Math.hypot(a.vx, a.vz);
  if (hs > 0.15) yaw.v = wrap(yaw.v + Math.max(-10 * dt, Math.min(10 * dt, wrap(Math.atan2(a.vx, a.vz) - yaw.v))));
  // 착지: 내려오는 중(또는 꼭대기 근처) 발밑 윗면에 닿음 — 발보다 조금 높은 판 끝(hook)은 앞발을 걸쳐 올라섬
  const floor = surfaceAt(w, nx, nz, ny + (a.vy < 0.6 ? hook : 0.02));
  pos.x = nx; pos.z = nz;
  if (a.vy < 0.6 && floor >= 0 && ny <= floor) { pos.y = floor; return floor; }
  pos.y = ny;
  return null;
}

/** 공중 동작 진행(0 = 막 뜸 → 0.5 꼭대기 → 1 착지 직전 자세). 노린 곳이 있으면 다가간 만큼도 봄(높은 곳에 꼭대기 근처에서 닿아도 앞발을 뻗고 내림) */
export function airPhase(a: AirState, x?: number, z?: number) {
  let u = 0.5 - a.vy / (2 * Math.max(0.5, a.v0));
  if (a.magnet && x !== undefined && z !== undefined) u = Math.max(u, 1 - Math.hypot(a.magnet.x - x, a.magnet.z - z) / a.magnet.d0);
  return Math.min(1, Math.max(0, u));
}

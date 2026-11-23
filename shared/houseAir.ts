// 집고양이 공중(순수 계산): 누르면 바로 뜨고(서 있으면 0.03초 웅크림), 속도·중력으로 날고, 공중에서도 방향을 바꿈.
// 누른 시간 = 높이(오르는 중에 떼면 위로 빠르기를 줄임). 게임이 갈 곳을 고르지 않음: 도움은 내려오며 판 끝에 앞발을 거는 것(air.grab)뿐.
// 가장자리에서 걸어 나가면 그냥 떨어짐(코요테 시간 안에 누르면 점프). 숫자 RULES.houseSize.air
import { RULES } from './rules';
import { HR } from './houseScale';
import { HouseWorld, surfaceAt, ceilingAt, pushCapsule, bodyBlockers } from './houseWorld';
import { wrap } from './houseJump';

const A = RULES.houseSize.air, MV = HR.move, G = 9.81;

export interface AirState {
  vx: number; vy: number; vz: number; // 속도(m/s)
  v0: number; // 처음 위로 속도(동작 진행: 위로 v0 → 꼭대기 0 → 아래로 -v0)
  g0: number; // 뜬 곳(또는 떨어지기 시작한 곳) 높이
  cut: boolean; // 단추를 떼서 위로 속도를 이미 줄였나
  coyote: number; // 걸어서 떨어진 경우 남은 점프 받기 시간
}

/** 뜀(내 맘대로): 수평은 넘겨준 빠르기 그대로(바라보는·누르는 쪽), 위로는 '끝까지 꾹' 높이(HR.air.jump)의 빠르기로 바로.
 *  오르는 중에 단추를 떼면 airStep 이 위로 빠르기를 줄임(누른 시간 = 높이). 갈 곳을 고르거나 높이를 바꾸지 않음 */
export function launch(w: HouseWorld, x: number, y: number, z: number, vx: number, vz: number): AirState {
  const roof = ceilingAt(w, x, z, y);
  const top = Math.min(HR.air.jump, Math.max(0.02, roof - y - MV.height));
  const vy = Math.sqrt(2 * G * top);
  return { vx, vy, vz, v0: vy, g0: y, cut: false, coyote: 0 };
}

/** 걸어서 가장자리 밖으로: 위로 속도 0 으로 떨어지기 시작 */
export function fallOff(y: number, vx: number, vz: number): AirState {
  return { vx, vy: 0, vz, v0: 2, g0: y, cut: true, coyote: A.coyote };
}

/** 공중 한 걸음. 땅에 닿으면 그 높이를 돌려줌(아니면 null). want = 입력 방향(세상, 크기 0~1)·최고 속도 */
export function airStep(a: AirState, pos: { x: number; y: number; z: number }, yaw: { v: number }, w: HouseWorld,
  inp: { mx: number; mz: number; held: boolean }, maxSpeed: number, dt: number): number | null {
  a.coyote = Math.max(0, a.coyote - dt);
  // 가변 높이: 오르는 중에 떼면 위로 속도를 줄임(동작 진행이 튀지 않게 v0 도 같이)
  if (!a.cut && !inp.held && a.vy > 0) { a.vy *= A.cut; a.v0 *= A.cut; a.cut = true; }
  // 공중 조작(땅보다 약하게): 입력 쪽 속도로 조금씩
  const mag = Math.min(1, Math.hypot(inp.mx, inp.mz));
  const acc = HR.air.accel * dt;
  if (mag > 0.05) {
    const tx = inp.mx / Math.max(mag, 1e-6) * maxSpeed * mag, tz = inp.mz / Math.max(mag, 1e-6) * maxSpeed * mag;
    const dx = tx - a.vx, dz = tz - a.vz, dl = Math.hypot(dx, dz);
    if (dl > 1e-6) { const s = Math.min(1, acc / dl); a.vx += dx * s; a.vz += dz * s; }
  }
  a.vy -= G * dt;
  let nx = pos.x + a.vx * dt, nz = pos.z + a.vz * dt;
  const ny = pos.y + a.vy * dt;
  // 머리 위 판에 닿으면 위로 속도 0
  if (a.vy > 0 && ceilingAt(w, nx, nz, pos.y) < ny + MV.height) a.vy = 0;
  // 옆면: 그 높이의 가구·벽에서 미끄러지듯 밀려남(막히지 않음)
  const fx = Math.sin(yaw.v), fz = Math.cos(yaw.v);
  const hook = MV.height * A.grab; // 발보다 이만큼 높은 판 가장자리까지는 걸쳐 올라섬(밀어내지 않음)
  const p = pushCapsule(bodyBlockers(w, ny + hook, ny + MV.height, MV.radius * 0.5), nx, nz, fx, fz, MV.half * 0.8, MV.radius);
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

/** 공중 동작 진행(0 = 막 뜸 → 0.5 꼭대기 → 1 착지 직전 자세) */
export function airPhase(a: AirState) {
  return Math.min(1, Math.max(0, 0.5 - a.vy / (2 * Math.max(0.5, a.v0))));
}

// 오르기 조종(순수 계산, THREE 없음): 화면(lab/climb/)과 가상 시험(tools/climb-sim.ts)이 같은 식을 쓴다. 숫자는 RULES.climb.move.
// 몸 = 세운 캡슐(발바닥 y, 반지름 r, 키 h). 밟는 곳 = 발판(Hold: 윗면 원판, 아래에서는 뚫고 올라감 = 한쪽 발판) + 바닥(floorY)
// + 고양이 몸 캡슐(Cap: 밀어내기만, walk 표시된 곳(등·머리 꼭대기·앞발)의 완만한 윗면은 설 수 있음, 나머지는 미끄러짐).
// 손맛: 꾹 누르면 높게(떼면 위 속도 jumpCut) · 코요테 · 점프 예약 · 모서리 봐주기 · 낮은 턱 저절로 오르기 · 움직이는 발판에 태워 같이 감.
// 순서(화면): 동작 믹서 → 뼈 → 발판·몸 캡슐 자리·속도 계산 → stepMover(고정 1/hz 초, 남은 시간은 다음 프레임으로) → 그리기.
import { RULES } from './rules';

const M = RULES.climb.move;

/** 발판: 윗면 가운데(x,y,z) · 반지름 r · 지금 움직이는 속도(m/초, 태워 가기용) */
export interface Hold { x: number; y: number; z: number; r: number; vx: number; vy: number; vz: number }
/** 고양이 몸 캡슐: 선분 a→b · 반지름 r · walk = 완만한 윗면에 설 수 있나 · 움직이는 속도(태워 가기용) */
export interface Cap { ax: number; ay: number; az: number; bx: number; by: number; bz: number; r: number; walk: boolean; vx: number; vy: number; vz: number }
export interface ClimbWorld { holds: Hold[]; caps: Cap[]; floorY: number }
/** 입력: x·z = 가고 싶은 방향(세상 기준, 길이 0~1) · jump = 점프 단추를 누르고 있나 · grip = 꼭 잡기 */
export interface MoveInput { x: number; z: number; jump: boolean; grip: boolean }

/** 서 있는 곳: NONE 공중 · FLOOR 바닥 · 0 이상 = 발판 번호 · CAP0 - i = 몸 캡슐 i */
export const NONE = -1, FLOOR = -2, CAP0 = -3;

export interface Mover {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  ground: number;
  coyote: number; buffer: number;
  held: boolean; // 지난 단계에 점프 단추가 눌려 있었나
  rising: boolean; // 점프로 올라가는 중(떼면 줄일 수 있음)
  air: number; // 공중에 있은 시간
  peak: number; // 이번 공중에서 가장 높았던 발 높이(떨어진 거리 재기용)
  facing: number; // 바라보는 각(atan2(x, z))
  /** 진 짐 무게(0~1): 점프 높이가 이 비율만큼 낮아짐(간식 배달, shared/climbSnack.ts loadOf) */
  load: number;
}
export interface MoveEvents { jumped: boolean; landed: boolean; landSpeed: number; landOn: number; fell: number; left: boolean }

export function newMover(x: number, y: number, z: number): Mover {
  return { x, y, z, vx: 0, vy: 0, vz: 0, ground: FLOOR, coyote: 0, buffer: 0, held: false, rising: false, air: 0, peak: y, facing: 0, load: 0 };
}
/** 짐 무게 load(0~1)일 때 점프 처음 속도: 높이 = v²/2g 이므로 높이를 (1 - load) 배로 */
export const jumpSpeed = (load: number) => M.jumpV * Math.sqrt(Math.max(0, 1 - Math.max(0, load)));
export const grounded = (m: Mover) => m.ground !== NONE;

/** 점 p 에서 선분 a→b 위 가장 가까운 점의 비율 t(0~1) */
function segT(px: number, py: number, pz: number, c: Cap) {
  const dx = c.bx - c.ax, dy = c.by - c.ay, dz = c.bz - c.az, L = dx * dx + dy * dy + dz * dz;
  if (L < 1e-9) return 0;
  return Math.max(0, Math.min(1, ((px - c.ax) * dx + (py - c.ay) * dy + (pz - c.az) * dz) / L));
}

/** 세운 선분(x, y0~y1, z)과 캡슐 선분 사이 가장 가까운 두 점 → [몸 쪽 점, 캡슐 쪽 점] (몇 번 번갈아 맞춤, 우리 크기에서 충분) */
function closest(x: number, y0: number, y1: number, z: number, c: Cap, out: number[]) {
  let py = (y0 + y1) / 2;
  let t = 0;
  for (let i = 0; i < 3; i++) {
    t = segT(x, py, z, c);
    const cy = c.ay + (c.by - c.ay) * t;
    py = Math.max(y0, Math.min(y1, cy));
  }
  t = segT(x, py, z, c);
  out[0] = py; out[1] = c.ax + (c.bx - c.ax) * t; out[2] = c.ay + (c.by - c.ay) * t; out[3] = c.az + (c.bz - c.az) * t;
}
const _c = [0, 0, 0, 0];

/** 점(카메라 등)을 몸 캡슐 밖으로(반지름 + pad). 머리 캡슐(face 표시)은 padFace. 밀었으면 true */
export function pushOutPoint(p: { x: number; y: number; z: number }, caps: readonly Cap[], pad: number, padFace = pad, face?: readonly boolean[]): boolean {
  let moved = false;
  for (let k = 0; k < 2; k++) {
    caps.forEach((c, i) => {
      const t = segT(p.x, p.y, p.z, c), cx = c.ax + (c.bx - c.ax) * t, cy = c.ay + (c.by - c.ay) * t, cz = c.az + (c.bz - c.az) * t;
      const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz, d = Math.hypot(dx, dy, dz), R = c.r + (face?.[i] ? padFace : pad);
      if (d >= R) return;
      const s = d > 1e-5 ? R / d : 0;
      if (s) { p.x = cx + dx * s; p.y = cy + dy * s; p.z = cz + dz * s; } else p.y = cy + R;
      moved = true;
    });
  }
  return moved;
}

/** 고정 시간 한 단계(dt = 1/M.hz). 안에서 M.sub 번 쪼개 움직이고 부딪힘을 본다 */
export function stepMover(m: Mover, inp: MoveInput, w: ClimbWorld, dt: number): MoveEvents {
  const ev: MoveEvents = { jumped: false, landed: false, landSpeed: 0, landOn: NONE, fell: 0, left: false };
  // ── 점프 단추: 누른 순간 예약, 올라가는 중에 떼면 짧게
  if (inp.jump && !m.held) m.buffer = M.buffer;
  m.held = inp.jump;
  if (m.rising && !inp.jump && m.vy > 0) { m.vy *= M.jumpCut; m.rising = false; }
  if (m.vy <= 0) m.rising = false;
  const on = grounded(m);
  const pin = inp.grip && on;
  if (m.buffer > 0 && (on || m.coyote > 0) && !pin) {
    const hv = m.ground >= 0 ? w.holds[m.ground]?.vy ?? 0 : 0;
    m.vy = jumpSpeed(m.load) + Math.max(0, hv); m.ground = NONE; m.coyote = 0; m.buffer = 0; m.rising = true; m.peak = m.y;
    ev.jumped = true;
  }
  m.buffer = Math.max(0, m.buffer - dt);
  m.coyote = Math.max(0, m.coyote - dt);
  // ── 옆 속도: 땅은 빠르게 붙고 멈춤, 공중은 조금만 조종
  const il = Math.hypot(inp.x, inp.z), ix = il > 1 ? inp.x / il : inp.x, iz = il > 1 ? inp.z / il : inp.z;
  const tx = pin ? 0 : ix * M.speed, tz = pin ? 0 : iz * M.speed;
  if (grounded(m)) {
    const a = (il > 0.05 ? M.accel : M.decel) * dt, dx = tx - m.vx, dz = tz - m.vz, d = Math.hypot(dx, dz);
    if (d > 1e-6) { const k = Math.min(1, a / d); m.vx += dx * k; m.vz += dz * k; }
    if (pin) { m.vx = 0; m.vz = 0; }
  } else if (il > 0.05) {
    const a = M.airAccel * dt, dx = tx - m.vx, dz = tz - m.vz, d = Math.hypot(dx, dz);
    if (d > 1e-6) { const k = Math.min(1, a / d); m.vx += dx * k; m.vz += dz * k; }
  } else {
    const s = Math.hypot(m.vx, m.vz), k = s > 1e-6 ? Math.max(0, s - M.airDecel * dt) / s : 0;
    m.vx *= k; m.vz *= k;
  }
  if (il > 0.05 && !pin) m.facing = Math.atan2(ix, iz);

  const h = dt / M.sub;
  for (let s = 0; s < M.sub; s++) sub(m, w, h, ev);
  if (!grounded(m)) m.air += dt; else m.air = 0;
  return ev;
}

function land(m: Mover, ev: MoveEvents, g: number) {
  if (!ev.landed) { ev.landed = true; ev.landSpeed = -Math.min(0, m.vy); ev.landOn = g; ev.fell = Math.max(0, m.peak - m.y); }
  m.ground = g; m.vy = 0; m.rising = false; m.peak = m.y;
}

function sub(m: Mover, w: ClimbWorld, h: number, ev: MoveEvents) {
  // 태워 가기: 서 있는 발판·몸이 움직인 만큼 같이
  if (m.ground >= 0) { const H = w.holds[m.ground]; if (H) { m.x += H.vx * h; m.z += H.vz * h; } }
  else if (m.ground <= CAP0) { const C = w.caps[CAP0 - m.ground]; if (C) { m.x += C.vx * h; m.y += C.vy * h; m.z += C.vz * h; } }
  // 중력(발판·바닥 위는 붙어 있음, 몸 위는 살짝 눌러 붙임)
  if (m.ground === NONE) { m.vy -= M.gravity * (m.vy < 0 ? M.fallMul : 1) * h; m.vy = Math.max(-M.maxFall, m.vy); }
  else if (m.ground <= CAP0) m.vy = 0;
  const prevY = m.y;
  m.x += m.vx * h; m.y += m.vy * h; m.z += m.vz * h;
  if (m.ground <= CAP0) m.y -= 0.02 + Math.hypot(m.vx, m.vz) * h * 1.1; // 몸 위: 자리로만 눌러 붙임(속도로 하면 비탈에서 옆 속도가 불어남)
  if (m.ground === NONE) m.peak = Math.max(m.peak, m.y);

  // ── 발판
  if (m.ground >= 0) {
    const H = w.holds[m.ground];
    if (H && Math.hypot(m.x - H.x, m.z - H.z) <= H.r + 0.05) m.y = H.y;
    else { m.ground = NONE; m.coyote = RULES.climb.move.coyote; ev.left = true; m.peak = m.y; }
  }
  if (m.ground < 0) {
    // 위에서 내려앉기(모서리 봐주기) 또는 걷다가 낮은 턱 오르기. 가장 높은 것
    let best = -1, bestY = -1e9;
    const walking = m.ground !== NONE;
    for (let i = 0; i < w.holds.length; i++) {
      const H = w.holds[i], d = Math.hypot(m.x - H.x, m.z - H.z);
      if (walking) {
        if (d <= H.r && H.y > m.y - 0.05 && H.y <= m.y + M.stepUp && H.y > bestY) { best = i; bestY = H.y; }
      } else if (m.vy <= H.vy + 0.01 && d <= H.r + (m.air > 0.1 ? M.ledge : 0) && prevY >= H.y - H.vy * h - 0.02 && m.y <= H.y && H.y > bestY) { best = i; bestY = H.y; } // 봐주기는 공중에 조금이라도 있었을 때만(걸어 내려갈 때 다시 붙지 않게)
    }
    if (best >= 0) {
      const H = w.holds[best], d = Math.hypot(m.x - H.x, m.z - H.z), inR = H.r * 0.92;
      if (d > inR) { m.x = H.x + (m.x - H.x) * inR / d; m.z = H.z + (m.z - H.z) * inR / d; } // 모서리에 걸쳤으면 발판 안으로 살짝
      m.y = H.y;
      if (m.ground === NONE) land(m, ev, best); else { m.ground = best; m.vy = 0; }
    }
  }
  // ── 바닥
  if (m.y <= w.floorY) {
    m.y = w.floorY;
    if (m.ground === NONE || m.ground <= CAP0) land(m, ev, FLOOR);
  } else if (m.ground === FLOOR && m.y > w.floorY + 0.02) { m.ground = NONE; m.coyote = M.coyote; ev.left = true; }

  // ── 몸 캡슐: 밀어내기. 완만한 윗면(walk)은 서 있기, 아니면 미끄러짐
  let capGround = NONE;
  for (let i = 0; i < w.caps.length; i++) {
    const C = w.caps[i];
    closest(m.x, m.y + M.r, m.y + M.h - M.r, m.z, C, _c);
    const dx = m.x - _c[1], dy = _c[0] - _c[2], dz = m.z - _c[3], d = Math.hypot(dx, dy, dz), R = C.r + M.r;
    if (d >= R) continue;
    let nx = 0, ny = 1, nz = 0;
    if (d > 1e-5) { nx = dx / d; ny = dy / d; nz = dz / d; }
    const pen = R - d;
    const stand = ny >= M.walkSlope && C.walk && m.ground < 0 && m.ground !== FLOOR;
    if (stand) { m.y += pen / ny; if (m.vy < 0) m.vy = 0; } // 설 수 있는 비탈: 위로만 밀어 올림(옆으로 밀면 눌러 붙일 때마다 바깥으로 미끄러짐)
    else {
      m.x += nx * pen; m.y += ny * pen; m.z += nz * pen;
      const vn = m.vx * nx + m.vy * ny + m.vz * nz;
      if (vn < 0) { m.vx -= nx * vn; m.vy -= ny * vn; m.vz -= nz * vn; }
    }
    if (m.ground >= 0 || m.ground === FLOOR) continue; // 발판·바닥 위면 벽 노릇만
    if (ny >= M.walkSlope && C.walk) capGround = CAP0 - i;
    else if (ny > 0.05) { // 미끄러운 털 비탈: 바깥·아래로 밀어 냄
      const sx = nx, sz = nz, sl = Math.hypot(sx, sz) || 1;
      m.vx += (sx / sl) * M.slide * h; m.vz += (sz / sl) * M.slide * h;
    }
  }
  if (capGround !== NONE) {
    if (m.ground === NONE) { land(m, ev, capGround); m.vy = 0; } else m.ground = capGround;
  } else if (m.ground <= CAP0) {
    m.ground = NONE; m.coyote = M.coyote; ev.left = true; m.peak = m.y;
  }
}

/** 점프 한 번으로 갈 수 있는 대략 거리(안내·코스 검사용): 높이 차 dy 에서 공중 시간 × 속도 */
export function jumpReach(dy: number): number {
  const up = M.jumpV * M.jumpV / (2 * M.gravity);
  if (dy > up) return 0;
  const tUp = M.jumpV / M.gravity, tDown = Math.sqrt(2 * (up - dy) / (M.gravity * M.fallMul));
  return (tUp + tDown) * M.speed;
}

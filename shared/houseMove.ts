// 집고양이 조작(순수 계산): 입력 → 고양이 자리·방향·상태. 화면(lab/catmove/catPlay*.ts)은 이 상태로 동작을 고르고 섞는다.
// 발 안 미끄러짐 원칙: 걷기·뛰기는 속도만큼 동작 위상을 돌리고(walkPhase·runPhase), 멈추기·돌기·점프는 동작이 정한 만큼만 뿌리를 옮긴다.
//   멈추기 = walk_stop_a·b(걷기 위상 0·0.5 에서 들어감, 뿌리 거리 stopDist), 돌기 = turn_l·r(뿌리 각도 turnAngle) — tools/blender/clips_house_gen.py 와 같은 식.
// 좌표: x·z 바닥, y 위, 방향 yaw(0 = +z 를 봄, + = 왼쪽(+x)으로 돎). 길이 m · 시간 초. dt 는 1/30 이하로 나눠 부른다.
import { RULES } from './rules';
import { HR, catScale, wallClimb } from './houseScale';
import { HouseWorld, surfaceAt, ceilingAt, pushCapsule, bodyBlockers } from './houseWorld';
import { wrap } from './houseJump';
import { strideHz } from './houseGait';
import { AirState, launch, fallOff, airStep } from './houseAir';
import { WallGrip, findWall, gripStep, canGrip, wallPoint, wallYaw, wallMax, sideOf, rootFromFeet } from './houseWall';

const R = HR, C = R.clip, MV = R.move, PW = R.paw, AIR = RULES.houseSize.air, SW = RULES.houseMission.swat, D2R = Math.PI / 180;

export type Mode = 'move' | 'stop' | 'turn' | 'takeoff' | 'air' | 'land' | 'swipe' | 'sitDown' | 'sit' | 'lieDown' | 'loaf' | 'standUp' | 'climb';
export interface MoveInput { mx: number; mz: number; run: boolean; jump: boolean; paw: boolean; jumpHeld?: boolean; padX?: number; padY?: number } // padX·padY = 카메라 안 거친 손 입력(벽에서 W/S = 위아래, A/D = 옆)
/** 앞발로 칠 수 있는 물건(바닥 가운데 x,z, 밑면 높이 y, 반지름 r, 높이 h) */
export interface PawTarget { id: string; x: number; y: number; z: number; r: number; h: number }
/** 뛰면서 앞발(RULES.houseMission.swat): 지난 시간 · 앞발 쪽(1 = 왼앞발, -1 = 오른앞발) · 겨눈 물건(lab 쪽이 고름) · 맞힘 · 골랐나 */
export interface Swat { t: number; side: 1 | -1; id: string | null; hit: boolean; picked: boolean }

export interface CatState {
  x: number; y: number; z: number; yaw: number; ground: number;
  speed: number; // 바라보는 쪽으로 가는 속도(m/s). 멈추기·점프 중에도 실제 뿌리 속도
  mode: Mode; t: number; // 지금 상태 · 그 상태로 지난 시간
  walkPhase: number; runPhase: number; // 걷기·뛰기 동작 위상(0~1)
  idleT: number; restClock: number;
  stop: { side: 'a' | 'b'; rate: number; x: number; z: number } | null;
  turn: { dir: 1 | -1; yaw0: number; scale: number } | null;
  jump: { vx: number; vz: number } | null; // 누른 순간 정한 뛰는 수평 빠르기(누르는 쪽, 없으면 바라보는 쪽) — 서 있으면 웅크린 뒤 이대로 뜸
  swipe: { target: PawTarget | null; yaw0: number; yaw1: number; hit: boolean } | null;
  swat: Swat | null; // 움직이면서 한쪽 앞발 휘두름(상태와 따로, 걸음 위에 얹음)
  runUsed: boolean; runArm: boolean; // 이번에 뜬 동안 두 번째 점프(벽 타고 오르기)를 이미 씀 · 눌렀는데 면이 조금 멀어 닿는 대로 붙으려고 기다림
  stand: 'sit' | 'loaf'; toLie: boolean; // 앉았다 일어나 식빵으로 가는 길인가
  climb: WallGrip | null; // 벽 타기(방 벽·가구 옆면·커튼): 면 · 오르는 속도(+ 위) · 옆 속도 · 동작 위상 — shared/houseWall.ts
  wallPush: number; gripCd: number; // 땅에서 면 쪽으로 밀고 있는 시간 · 다시 붙기까지 남은 시간(벽 점프·떨어진 뒤)
  air: AirState | null; // 공중(속도·중력) — shared/houseAir.ts
  land: { hard: boolean; drop: number } | null; // 착지: 높은 데서 떨어졌나(그때만 살짝 웅크림)
  queued: 'paw' | null;
  jumpBuf: number; pawBuf: number; // 누른 점프·앞발을 잠깐 기억(다른 동작 중에 눌러도 끝나면 바로)
  events: string[]; // 이번 걸음에 생긴 일: takeoff · land:<높이차> · stop · turn · swipe · sit · loaf · stand
}

export const walkClipSpeed = () => C.walkStride * R.unit * C.fps / C.walkFrames; // 걷기 동작 그대로의 속도(m/s)
export const runClipSpeed = () => C.runStride * R.unit * C.fps / C.runFrames;
/** 걷기 ↔ 뛰기 섞는 비율(속도로). 동작 섞기(catAnim)와 발 위상(아래)이 같은 값을 씀 */
export const runWeight = (v: number) => smooth((v - MV.walk * 1.02) / (MV.run * 0.65 - MV.walk * 1.02));
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** 다리 한 바퀴 빠르기(1초에 몇 바퀴) = 속도 / 한 바퀴 거리(실제 고양이 표, shared/houseGait.ts · 11-26 걸음·뛰기 구분).
 *  발은 catStride 가 바닥에 붙여 놓으므로 동작 보폭과 달라도 안 미끄러짐(전에는 동작 보폭 0.2 m 에 맞춰 1초에 3.4~5.5 바퀴 종종걸음) */
export const gaitHz = (v: number) => strideHz(v);
/** 걷기·뛰기 동작 재생 빠르기(동작 그대로 = 1) */
export const gaitRate = (v: number) => { const rw = runWeight(v); return gaitHz(v) * (C.walkFrames * (1 - rw) + C.runFrames * rw) / C.fps; };

/** 멈추기 동작 f 프레임까지 뿌리가 간 거리(m) */
export function stopDist(f: number) {
  const v0 = C.walkStride / C.walkFrames, F = C.stopFrames, g = Math.max(0, Math.min(f, F));
  return v0 * (g - g * g / (2 * F)) * R.unit;
}
/** 돌기 동작 f 프레임까지 돈 각(라디안, 90도 동작 기준) */
export function turnAngle(f: number) {
  return C.turnDeg * D2R * smooth((f - C.turnT0) / (C.turnT1 - C.turnT0));
}

export function createCatState(x: number, z: number, yaw: number, ground = 0): CatState {
  return {
    x, y: ground, z, yaw, ground, speed: 0, mode: 'move', t: 0, walkPhase: 0, runPhase: 0, idleT: 0, restClock: 0,
    stop: null, turn: null, jump: null, swipe: null, swat: null, runUsed: false, runArm: false, stand: 'sit', toLie: false, queued: null, jumpBuf: 0, pawBuf: 0, climb: null, wallPush: 0, gripCd: 0, air: null, land: null, events: [],
  };
}

function setMode(s: CatState, m: Mode) { s.mode = m; s.t = 0; s.events.push(m); }

/** 걷기 위상이 이번에 0 이나 0.5 를 지났나 → 멈추기 동작 쪽 */
function crossed(a: number, b: number): 'a' | 'b' | null {
  if (b < a) return 'a'; // 1 → 0 넘어감
  if (a < 0.5 && b >= 0.5) return 'b';
  return null;
}

/** 몸을 (nx,nz) 로 옮겨 보기: 가구·벽 옆면에 닿으면 멈추지 않고 미끄러지듯 비켜 감(낮은 턱은 넘음).
 *  가장자리는 막지 않음 — 몸 가운데가 낮은 곳 위로 나가면 stepCat 이 떨어지기로 바꿈. 실제로 옮긴 거리 반환 */
function moveTo(s: CatState, w: HouseWorld, nx: number, nz: number) {
  const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
  const ok = (x: number, z: number) => surfaceAt(w, x, z, s.ground + MV.stepUp) >= 0 && ceilingAt(w, x, z, s.ground) - s.ground >= MV.height;
  let x = s.x, z = s.z;
  if (ok(nx, nz)) { x = nx; z = nz; }
  else if (ok(nx, s.z)) x = nx;
  else if (ok(s.x, nz)) z = nz;
  const p = pushCapsule(bodyBlockers(w, s.ground + MV.stepUp, s.ground + MV.height, MV.radius * 0.5), x, z, fx, fz, MV.half, MV.radius);
  if (p && ok(p.x, p.z)) { x = p.x; z = p.z; }
  const d = Math.hypot(x - s.x, z - s.z);
  s.x = x; s.z = z;
  return d;
}

/** 앞발로 칠 물건 고르기: 같은 높이·닿는 거리, 겨눈 자리(왼쪽 앞)에 가까울수록 */
export function pickPawTarget(s: CatState, list: PawTarget[]) {
  const aim = Math.atan2(C.cup[0], C.cup[1]), ideal = Math.hypot(C.cup[0], C.cup[1]) * R.unit;
  let best: PawTarget | null = null, bestScore = 1e9;
  for (const o of list) {
    if (Math.abs(o.y - s.ground) > PW.height) continue;
    const dx = o.x - s.x, dz = o.z - s.z, d = Math.hypot(dx, dz);
    if (d < PW.reach[0] || d > PW.reach[1] + o.r) continue;
    const bear = wrap(Math.atan2(dx, dz) - s.yaw);
    if (Math.abs(bear) > 130 * D2R) continue;
    const score = Math.abs(wrap(bear - aim)) * 0.5 + Math.abs(d - ideal) * 4;
    if (score < bestScore) { bestScore = score; best = o; }
  }
  return best;
}

function startSwipe(s: CatState, t: PawTarget | null) {
  const aim = Math.atan2(C.cup[0], C.cup[1]);
  const yaw1 = t ? s.yaw + wrap(Math.atan2(t.x - s.x, t.z - s.z) - s.yaw - aim) : s.yaw;
  s.swipe = { target: t, yaw0: s.yaw, yaw1, hit: false };
  s.speed = 0;
  setMode(s, 'swipe');
}

function startTurn(s: CatState, diff: number) {
  // 90도 동작을 조금만 늘이고 줄임(많이 바꾸면 발이 미끄러짐). 크게 돌 때는 90도씩 이어서
  const scale = Math.min(MV.turnScale[1], Math.max(MV.turnScale[0], Math.abs(diff) / (C.turnDeg * D2R)));
  s.turn = { dir: diff > 0 ? 1 : -1, yaw0: s.yaw, scale };
  s.speed = 0;
  setMode(s, 'turn');
}

/** 벽에 붙기: 발 높이 feet 에서 (dx,dz) 쪽 몸 앞 grab 안의 세운 면(방 벽·가구 옆면·커튼). 큰 몸(climbMax 넘음)·다시 붙기 대기 중엔 안 붙음 */
function startGrip(s: CatState, w: HouseWorld, dx: number, dz: number, feet: number) {
  if (!wallClimb() || catScale() > RULES.houseSize.climbMax || s.gripCd > 0) return false;
  const CL = RULES.houseSize.climb;
  const wl = findWall(w, s.x, feet, s.z, dx, dz, MV.half + CL.grab);
  if (!wl) return false;
  const y = rootFromFeet(Math.max(feet, wl.y0)), a = sideOf(wl, s.x, s.z);
  if (y > wallMax(wl) || !canGrip(w, wl, a, y)) return false; // 위 끝 가까이면 붙지 않고 착지·걸어 오름
  const p = wallPoint(wl, a, CL.face * R.unit + CL.gap);
  s.climb = { wall: wl, v: 0, side: 0, phase: 0 };
  s.x = p.x; s.z = p.z; s.y = y; s.yaw = wallYaw(wl); s.speed = 0; s.air = null; s.wallPush = 0;
  setMode(s, 'climb');
  return true;
}

/** 두 번째 점프 = 벽 타고 오르기(RULES.houseSize.scramble): 누르는 쪽(없으면 바라보는 쪽) 앞 세운 면에 붙어 후다닥 오름.
 *  벽 타기가 꺼진 곳(시장)도 됨 — 오르는 높이가 정해져 있어 지붕까지는 못 감 */
function startScramble(s: CatState, w: HouseWorld, mx: number, mz: number, far: number, look = false) {
  const SC = RULES.houseSize.scramble, CL = RULES.houseSize.climb, k = catScale();
  if (k > RULES.houseSize.climbMax || s.gripCd > 0 || s.runUsed) return false;
  const m = Math.hypot(mx, mz);
  const dx = m > 0.05 ? mx / m : Math.sin(s.yaw), dz = m > 0.05 ? mz / m : Math.cos(s.yaw);
  const wl = findWall(w, s.x, s.y, s.z, dx, dz, MV.half + SC.reach * far * k / 0.4);
  if (!wl) return false;
  if (look) { // 찾기만(기억해 두고 닿으면 붙음) + 면 쪽으로 몸을 던짐(앞 빠르기를 lunge 까지)
    const a = s.air;
    if (a) { const L = SC.lunge * Math.sqrt(k / 0.4), v = -(a.vx * wl.nx + a.vz * wl.nz); if (v < L) { a.vx -= wl.nx * (L - v); a.vz -= wl.nz * (L - v); } }
    return true;
  }
  const a = sideOf(wl, s.x, s.z), y = Math.max(s.y, rootFromFeet(wl.y0));
  if (!wl.open && y > wallMax(wl)) return false; // 방 벽 꼭대기(천장) 가까이: 붙을 곳 없음
  if (!canGrip(w, wl, a, Math.min(y, wallMax(wl)))) return false;
  const p = wallPoint(wl, a, CL.face * R.unit + CL.gap);
  const gain = Math.min(SC.max, SC.gain * Math.sqrt(k / 0.4)), v0 = 2 * gain / SC.time; // 처음 v0 → 끝 0 으로 줄면 gain 만큼 오름
  const off = Math.max(0, (s.x - p.x) * wl.nx + (s.z - p.z) * wl.nz); // 몸이 서며 면으로 붙는 거리: 한 번에 옮기지 않고 몇 걸음에 걸쳐
  s.climb = { wall: wl, v: v0, side: 0, phase: 0, run: { t: 0, T: SC.time, v0, off } };
  s.x = p.x + wl.nx * off; s.z = p.z + wl.nz * off; s.y = y; s.yaw = wallYaw(wl); s.speed = 0; s.air = null; s.wallPush = 0; s.runUsed = true;
  setMode(s, 'climb'); s.events.push('scramble');
  return true;
}

/** 점프(내 맘대로): 누르는 쪽(없으면 바라보는 쪽)으로, 걷던 빠르기(서 있었으면 fwd)로. 높이는 누른 시간(houseAir).
 *  움직이는 중이면 웅크림 없이 바로, 서 있으면 아주 짧게 웅크렸다(takeoff) 뜀 */
function startJump(s: CatState, w: HouseWorld, mx: number, mz: number) {
  const m = Math.hypot(mx, mz), d = m > 0.05 ? Math.atan2(mx, mz) : s.yaw;
  const v = Math.max(s.speed, HR.air.fwd);
  s.jump = { vx: Math.sin(d) * v, vz: Math.cos(d) * v };
  if (s.speed > HR.air.runFrom) takeOff(s, w);
  else setMode(s, 'takeoff');
}
function takeOff(s: CatState, w: HouseWorld) {
  const j = s.jump ?? { vx: Math.sin(s.yaw) * s.speed, vz: Math.cos(s.yaw) * s.speed };
  s.air = launch(w, s.x, s.ground, s.z, j.vx, j.vz);
  setMode(s, 'air');
}

export function stepCat(s: CatState, inp: MoveInput, w: HouseWorld, dt: number, targets: PawTarget[] = []) {
  s.events.length = 0;
  s.t += dt;
  s.restClock += dt;
  const mag = Math.min(1, Math.hypot(inp.mx, inp.mz));
  const want = mag > 0.05 ? Math.atan2(inp.mx, inp.mz) : s.yaw;
  const diff = wrap(want - s.yaw);
  const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
  const wv = walkClipSpeed();
  if (inp.jump) s.jumpBuf = AIR.buffer;
  if (inp.paw) s.pawBuf = R.paw.buffer;
  s.jumpBuf = Math.max(0, s.jumpBuf - dt); s.pawBuf = Math.max(0, s.pawBuf - dt); s.gripCd = Math.max(0, s.gripCd - dt);
  const jumpNow = s.jumpBuf > 0;
  let pawNow = s.pawBuf > 0;
  const busy = mag > 0.05 || jumpNow || pawNow;
  if (s.mode !== 'air' && s.mode !== 'climb' && s.mode !== 'takeoff') s.runUsed = s.runArm = false;
  if (s.swat) { s.swat.t += dt; if (s.swat.t >= SW.dur || !['move', 'stop', 'air', 'land'].includes(s.mode)) s.swat = null; }
  // 뛰면서 앞발: 방향을 누른 채 움직이는 중(또는 공중)이면 멈추지 않고 한쪽 앞발 휘두름
  if (pawNow && !s.swat && ((s.mode === 'move' && mag > 0.05 && s.speed > SW.moveFrom) || s.mode === 'air')) {
    s.pawBuf = 0; s.queued = null;
    s.swat = { t: 0, side: 1, id: null, hit: false, picked: false };
    s.events.push('swat'); pawNow = false;
  }

  switch (s.mode) {
    case 'move': {
      if (jumpNow) { s.jumpBuf = 0; startJump(s, w, inp.mx, inp.mz); break; }
      if (pawNow || s.queued === 'paw') {
        s.pawBuf = 0;
        const t = pickPawTarget(s, targets);
        const need = t ? wrap(Math.atan2(t.x - s.x, t.z - s.z) - s.yaw - Math.atan2(C.cup[0], C.cup[1])) : 0;
        if (s.speed > 0.04) { s.queued = 'paw'; } // 먼저 멈춤
        else if (t && Math.abs(need) > PW.turn * D2R) { s.queued = 'paw'; startTurn(s, need); break; }
        else { s.queued = null; startSwipe(s, t); break; }
      }
      let target = mag > 0.05 && s.queued !== 'paw' ? (inp.run ? MV.run : MV.walk) * mag : 0;
      if (s.speed < 0.04 && target > 0 && Math.abs(diff) > MV.turnInPlace * D2R) { startTurn(s, diff); break; }
      const reversing = s.speed >= 0.04 && Math.abs(diff) > MV.reverse * D2R;
      if (reversing) target = 0; // 크게 뒤돌기 = 빨리 서서(멈추기 동작 없이) 바로 제자리 돌기
      else if (target > 0) {
        const rate = (s.speed > MV.walk * 1.2 ? MV.turnRun : MV.turnWalk) * D2R;
        s.yaw = wrap(s.yaw + Math.max(-rate * dt, Math.min(rate * dt, diff)));
        target *= Math.max(0.4, Math.cos(Math.min(Math.abs(diff), 1.2)));
      }
      // 멈출 때: 걷는 속도 이하가 되면 걷기 위상 0·0.5 에서 멈추기 동작으로(그때까지 속도 유지)
      // (작은 몸은 걷기 동작을 7배로 돌리므로 멈추기 동작은 stopRate 배까지만: 그 속도까지 줄인 뒤 멈추기 → 1~2걸음에 사뿐히)
      const stopV = Math.min(MV.walk * 1.1, wv * RULES.houseSize.stopRate);
      const stopping = !reversing && target === 0 && s.speed > 0.04 && s.speed <= stopV;
      if (!stopping) {
        const a = target > s.speed ? (target > MV.walk ? MV.runAccel : MV.accel) : MV.decel;
        s.speed += Math.max(-a * dt, Math.min(a * dt, target - s.speed));
        if (target === 0 && s.speed < 0.04) s.speed = 0;
      }
      const ph0 = s.walkPhase;
      const step = s.speed * dt, sx = s.x, sz0 = s.z;
      let moved = moveTo(s, w, s.x + fx * step, s.z + fz * step);
      // 면 쪽으로 밀고 걸림이 push 초 이어지면 벽에 붙음(스파이더맨)
      if (step > 1e-4 && moved < step * 0.35 && mag > 0.05) {
        s.wallPush += dt;
        if (s.wallPush >= RULES.houseSize.climb.push && startGrip(s, w, inp.mx / mag, inp.mz / mag, s.ground)) break;
      } else s.wallPush = 0;
      if (step > 1e-4 && moved < step * 0.35) { // 정면으로 걸림: 옆으로 비켜 가는 길을 찾아 미끄러지듯 돌아감(바라보는 쪽은 그대로)
        for (const a of [0.6, -0.6, 1.1, -1.1]) {
          const ax = Math.sin(s.yaw + a), az = Math.cos(s.yaw + a);
          s.x = sx; s.z = sz0;
          const m2 = moveTo(s, w, sx + ax * step, sz0 + az * step);
          if (m2 > step * 0.5) { moved = m2; break; }
          s.x = sx; s.z = sz0;
        }
        if (moved < step * 0.35) moved = moveTo(s, w, sx + fx * step, sz0 + fz * step);
      }
      s.speed = Math.max(0, Math.min(s.speed, moved / dt + 1e-6)); // 벽을 따라 미끄러지면 그 빠르기, 정면으로 막히면 0
      // 가장자리 밖으로 걸어 나감 → 그냥 떨어짐(코요테 시간 안에 누르면 점프)
      const under = surfaceAt(w, s.x, s.z, s.ground + MV.stepUp);
      if (under >= 0 && under < s.ground - MV.stepUp) {
        s.air = fallOff(s.ground, fx * s.speed, fz * s.speed); s.jump = null;
        setMode(s, 'air');
        break;
      }
      // 동작 위상 = 간 거리 / 실제 고양이 한 바퀴 거리(gaitHz)
      // 걷기·뛰기는 한 위상을 같이 씀(둘 다 0 = 왼뒷발 디딤) → 섞는 동안 발 박자가 안 어긋남. 한 바퀴 거리는 섞는 비율만큼 사이 값
      s.walkPhase = s.runPhase = (s.walkPhase + gaitHz(s.speed) * dt) % 1;
      if (stopping) {
        const side = crossed(ph0, s.walkPhase);
        if (side) {
          s.stop = { side, rate: Math.min(RULES.houseSize.stopRate, Math.max(0.35, s.speed / wv)), x: s.x, z: s.z };
          s.walkPhase = side === 'a' ? 0 : 0.5;
          setMode(s, 'stop');
        }
      }
      if (s.mode === 'move' && s.speed === 0 && !busy) {
        s.idleT += dt;
        if (s.idleT > R.rest.sitAfter) { s.stand = 'sit'; s.toLie = false; setMode(s, 'sitDown'); }
      } else s.idleT = 0;
      break;
    }
    case 'stop': {
      const st = s.stop!;
      const f = s.t * C.fps * st.rate;
      const d0 = stopDist(f - dt * C.fps * st.rate);
      const d = stopDist(f);
      moveTo(s, w, st.x + fx * d, st.z + fz * d); // 미끄러져 멈추는 동안에도 벽·가구에 막힘(11-26: 바구니 안에서 커진 뒤 멈추며 벽에 3.7 cm 박히던 것)
      s.speed = (d - d0) / dt;
      if (jumpNow) { s.jumpBuf = 0; s.speed = 0; startJump(s, w, inp.mx, inp.mz); break; }
      if (pawNow) { s.pawBuf = 0; s.queued = 'paw'; } // 멈춘 뒤 바로 치기
      if (mag > 0.05 && Math.abs(diff) < MV.turnInPlace * D2R && s.queued !== 'paw' && f < C.stopFrames) { setMode(s, 'move'); break; } // 다시 걷기
      if (f >= C.stopLen) { s.speed = 0; s.idleT = 0; setMode(s, 'move'); }
      break;
    }
    case 'turn': {
      const tu = s.turn!;
      const f = s.t * C.fps * MV.turnRate;
      s.yaw = wrap(tu.yaw0 + tu.dir * tu.scale * turnAngle(f));
      const p = pushCapsule(bodyBlockers(w, s.ground + MV.stepUp, s.ground + MV.height, MV.radius * 0.5), s.x, s.z, Math.sin(s.yaw), Math.cos(s.yaw), MV.half, MV.radius);
      if (p) { s.x = p.x; s.z = p.z; }
      if (jumpNow) { s.jumpBuf = 0; startJump(s, w, inp.mx, inp.mz); break; } // 돌다가도 바로 뜀
      if (f >= C.turnLen) { s.idleT = 0; setMode(s, 'move'); }
      break;
    }
    case 'takeoff': // 서 있을 때만: 아주 짧은 웅크림(입력 → 뜸 50ms 안)
      s.speed = 0;
      if (s.t >= AIR.crouch) takeOff(s, w);
      break;
    case 'air': {
      const a = s.air!;
      // 두 번째 점프: 앞에 세운 면이 있으면 벽 타고 후다닥 오름(없으면 아무 일 없음 — 미리 누른 점프로 남아 착지에서 뜀)
      //  면이 조금 멀면(arm 안) 눌러 둔 것으로 기억하고 닿는 대로 붙음 — 순간이동 없이 날아가 붙게
      if (jumpNow && a.coyote <= 0 && !s.runUsed) {
        if (startScramble(s, w, inp.mx, inp.mz, 1)) { s.jumpBuf = 0; break; }
        if (startScramble(s, w, inp.mx, inp.mz, RULES.houseSize.scramble.arm, true)) { s.jumpBuf = 0; s.runArm = true; }
      } else if (s.runArm && startScramble(s, w, inp.mx, inp.mz, 1)) break;
      if (jumpNow && a.coyote > 0) { // 가장자리에서 막 떨어진 참: 아직 점프 받음
        s.jumpBuf = 0; s.y = s.ground = a.g0;
        s.speed = Math.hypot(a.vx, a.vz); startJump(s, w, inp.mx, inp.mz); if ((s.mode as Mode) === 'takeoff') takeOff(s, w);
        break;
      }
      const pos = { x: s.x, y: s.y, z: s.z }, yw = { v: s.yaw };
      const landed = airStep(a, pos, yw, w, { mx: inp.mx, mz: inp.mz, held: !!inp.jumpHeld }, inp.run ? MV.run : Math.max(HR.air.walk, Math.hypot(a.vx, a.vz)), dt);
      s.x = pos.x; s.y = pos.y; s.z = pos.z; s.yaw = yw.v;
      // 공중에서 면에 부딪힘: 꼭대기를 지나(또는 거의) 그 면 쪽으로 날거나 밀고 있으면 붙음(낮은 가구는 그냥 넘어 착지)
      if (landed === null && a.hit && a.vy <= 0.3 && s.y - surfaceAt(w, s.x, s.z, s.y + 0.01) > MV.height) { // 발밑 면이 바로 아래면 붙지 않고 내려섬
        const h = a.hit, ax = Math.abs(h.nx) > Math.abs(h.nz), nx = ax ? Math.sign(h.nx) : 0, nz = ax ? 0 : Math.sign(h.nz);
        const pushIn = mag > 0.05 && -(inp.mx * nx + inp.mz * nz) / mag > 0.3;
        if ((h.into > 0.05 || pushIn) && startGrip(s, w, -nx, -nz, s.y)) break;
      }
      const hv = Math.hypot(a.vx, a.vz);
      s.speed = hv;
      if (landed !== null) {
        const drop = a.g0 - landed;
        s.ground = landed; s.y = landed;
        // 공중에선 몸을 조금 줄여 밀어내므로(가장자리에 걸치게), 내려선 순간 온몸 캡슐로 벽·가구 밖으로(큰 몸이 벽에 박힌 채 서지 않게)
        const lp = pushCapsule(bodyBlockers(w, landed + MV.stepUp, landed + MV.height, MV.radius * 0.5), s.x, s.z, Math.sin(s.yaw), Math.cos(s.yaw), MV.half, MV.radius);
        if (lp && surfaceAt(w, lp.x, lp.z, landed + MV.stepUp) >= landed - MV.stepUp) { s.x = lp.x; s.z = lp.z; }
        s.speed = Math.max(0, a.vx * Math.sin(s.yaw) + a.vz * Math.cos(s.yaw));
        s.events.push('land:' + drop.toFixed(2));
        s.land = { hard: drop > HR.air.hard, drop };
        s.air = null;
        // 움직이고 있으면 착지에서 바로 달리기로(짧게 섞기), 높은 데서 떨어졌을 때만 잠깐 웅크림
        // 누르고 있으면 착지에서 바로 달리기로(짧게 섞기), 손을 뗐으면 그 자리에 사뿐히 섬. 높은 데서 떨어졌을 때만 잠깐 웅크림
        if (!s.land.hard && mag > 0.05) { s.speed = Math.min(s.speed, inp.run ? MV.run : MV.walk); s.idleT = 0; setMode(s, 'move'); s.events.push('land'); }
        else { s.speed = 0; setMode(s, 'land'); }
      }
      break;
    }
    case 'land': {
      const lk = s.land?.hard ? AIR.lock : 0;
      if (s.t >= lk && busy) { setMode(s, 'move'); s.idleT = 0; break; } // 점프·앞발은 기억해 둔 것으로 다음 걸음에
      if (s.t * C.fps * R.jump.rate >= C.landLen) { s.idleT = 0; setMode(s, 'move'); }
      break;
    }
    case 'climb': { // 벽에 붙음: W/S 위아래 · A/D 옆(면 기준) · 점프 = 면 반대쪽으로 벽 점프 · 위 끝(가구·선반)이면 올라섬 · 천장·밑 끝이면 놓음
      const g = s.climb!, wl = g.wall, CL = RULES.houseSize.climb;
      const yi = wallYaw(wl), rx = -Math.cos(yi), rz = Math.sin(yi); // 면을 볼 때 오른쪽
      const up = inp.padY ?? -(inp.mx * wl.nx + inp.mz * wl.nz); // 손 입력이 없으면(시험) 세상 입력: 면 쪽 = 위
      const side = inp.padX ?? inp.mx * rx + inp.mz * rz;
      if (jumpNow) { // 벽 점프: 면 바깥으로(옆 입력만큼 기울여) · 높이는 누른 시간
        s.jumpBuf = 0;
        const k = Math.max(-0.8, Math.min(0.8, side));
        let dx = wl.nx + rx * k, dz = wl.nz + rz * k; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
        const y0 = s.y + CL.foot * R.unit + 0.05; // 엉덩이 높이에서 뜀
        const o = wallPoint(wl, sideOf(wl, s.x, s.z), CL.face * R.unit + CL.gap + 0.06);
        s.climb = null; s.yaw = Math.atan2(dx, dz); s.x = o.x; s.z = o.z; s.y = y0; s.gripCd = CL.again;
        s.jump = null;
        s.air = launch(w, s.x, y0, s.z, dx * HR.air.leap, dz * HR.air.leap);
        setMode(s, 'air');
        break;
      }
      const pos = { x: s.x, y: s.y, z: s.z };
      let force: number | undefined;
      if (g.run) { // 후다닥 오르는 중: 처음 빠르고 끝에 멈춤(입력 안 봄)
        g.run.t += dt;
        const u = Math.min(1, g.run.t / g.run.T);
        force = g.run.v0 * (1 - u);
        if (u >= 1) {
          if (wallClimb() && up > 0.3) { g.run = undefined; force = undefined; } // 거실: 위로 누르고 있으면 그대로 벽에 붙어 계속 오름
          else { // 못 올라섬: 놓고 미끄러지듯 떨어짐
            const fy = s.y + CL.foot * R.unit;
            s.climb = null; s.y = fy; s.gripCd = CL.again; s.jump = null;
            s.air = fallOff(fy, wl.nx * RULES.houseSize.scramble.out, wl.nz * RULES.houseSize.scramble.out); s.air.coyote = 0;
            setMode(s, 'air');
            break;
          }
        }
      }
      const r = gripStep(g, pos, w, up, side, dt, force);
      s.speed = Math.hypot(g.v, g.side);
      if (r.k === 'stay') { const o = g.run ? (g.run.off *= Math.exp(-dt * 30)) : 0; s.x = pos.x + wl.nx * o; s.y = pos.y; s.z = pos.z + wl.nz * o; break; }
      s.climb = null;
      if (r.k === 'top' || r.k === 'down') { // 올라섬 · 내려섬
        s.x = r.x; s.z = r.z; s.y = s.ground = r.y; s.yaw = r.yaw; s.speed = 0; s.idleT = 0;
        s.land = { hard: false, drop: 0 };
        setMode(s, r.k === 'top' ? 'land' : 'move');
        break;
      }
      const fy = s.y + CL.foot * R.unit; // 놓음: 뒷발 높이에서 벽 바깥으로 살짝 떨어짐
      s.y = fy; s.gripCd = CL.again; s.jump = null;
      s.air = fallOff(fy, r.vx, r.vz); s.air.coyote = 0;
      setMode(s, 'air');
      break;
    }
    case 'swipe': {
      const sw = s.swipe!;
      s.yaw = wrap(sw.yaw0 + wrap(sw.yaw1 - sw.yaw0) * smooth(s.t / 0.22));
      const f = PW.from + s.t * C.fps * PW.rate;
      if (f >= PW.to) { s.idleT = 0; setMode(s, 'move'); }
      break;
    }
    case 'sitDown':
      if (busy && s.t > 0.2) { setMode(s, 'standUp'); break; }
      if (s.t * C.fps >= C.sitDown) setMode(s, 'sit');
      break;
    case 'sit': // 한참 앉아 있으면 일어나 → 엎드려 식빵(앉은 자세에서 바로 섞으면 발이 끌려서, 있는 동작 둘로 이음)
      if (busy) { setMode(s, 'standUp'); break; }
      if (s.t > R.rest.loafAfter - R.rest.sitAfter) { s.toLie = true; setMode(s, 'standUp'); }
      break;
    case 'lieDown':
      if (busy && s.t > 0.2) { s.stand = 'loaf'; s.toLie = false; setMode(s, 'standUp'); break; }
      if (s.t * C.fps >= C.lieDown) { s.stand = 'loaf'; setMode(s, 'loaf'); }
      break;
    case 'loaf':
      if (busy) { s.toLie = false; setMode(s, 'standUp'); }
      break;
    case 'standUp': {
      const len = s.stand === 'loaf' ? C.lieUp : C.sitUp;
      if (s.toLie && busy) s.toLie = false;
      if (s.toLie ? s.t * C.fps >= len : s.t * C.fps >= len * 0.8) {
        s.idleT = 0;
        if (s.toLie) { s.toLie = false; s.stand = 'sit'; setMode(s, 'lieDown'); } else setMode(s, 'move');
      }
      break;
    }
  }
  // 발밑 높이 따라가기: 낮은 턱(사운드바·방석·러그)은 그냥 올라서고 내려섬(stepUp 안), 더 꺼지면 그 높이로
  if (s.mode === 'move' || s.mode === 'stop' || s.mode === 'turn') {
    const h = surfaceAt(w, s.x, s.z, s.ground + MV.stepUp);
    if (h >= 0 && Math.abs(h - s.ground) <= MV.stepUp) s.ground = h;
  }
  if (s.mode !== 'air' && s.mode !== 'climb') s.y += (s.ground - s.y) * Math.min(1, dt * 14); // 턱을 오르내릴 때 툭 튀지 않게
  return s;
}

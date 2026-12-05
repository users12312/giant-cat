// 집고양이 조작 한 묶음(방과 따로): 고양이 모델·동작 섞기·발 고정·앞발 치기·카메라·입력·소리.
// 어느 방에든 붙인다: 방 모양(HouseWorld: 바닥·윗면·벽 상자 목록)과 물건 주인(PropHost)만 넘기면 된다.
//   lab/catmove/catPlay.ts(시험 방) · 나중에 lab/house(거실 견본)에서 같은 것을 부른다.
// 밖으로 내보내는 것: state(자리·방향·상태) · catPos() · onNoise(소리 났음: 자리·크기 0~1, 집사가 들음) · onEvent.
import * as THREE from 'three';
import { createCat, Cat } from '../../src/cat/cat';
import { HR, catScale } from '../../shared/houseScale';
import { createCatState, stepCat, CatState, MoveInput, PawTarget } from '../../shared/houseMove';
import { HouseWorld, surfaceAt, inside } from '../../shared/houseWorld';
import type { PushTarget } from './catProps';
import { createCatAnim } from './catAnim';
import { createPawIk } from './catIk';
import { createCatCam, CarryView } from './catCam';
import { createFade } from './catFade';
import { createCatInput } from './catInput';
import { createCatSfx } from './catSfx';
import { createMeter } from './catMeter';
import { createFootLock } from './catFootLock';
import { createLean } from './catLean';
import { createGait } from './catGait';
import { createStride } from './catStride';
import { createHeld } from './catHeld';
import { createWriggle } from './catWriggle';
import { createSwatPose } from './catSwat';
import type { AirState } from '../../shared/houseAir';
import { gaitRate } from '../../shared/houseMove';

const R = HR, PW = R.paw, C = R.clip, MV = R.move; // 모델 단위 길이 HR.unit 은 커지면 바뀌므로 그때그때 읽음
export const STEP = 1 / 60;

/** 칠 물건을 가진 쪽(간단 계산 catProps.ts, 나중에 물리 엔진). 물건이 부딪히면 noise 를 불러 줌 */
export interface PropHost {
  targets(): PawTarget[];
  byId(id: string): PushTarget | undefined;
  step?(dt: number): void;
  /** 고양이 몸 자리(물리 엔진이 미는 몸으로 씀) — 매 걸음 */
  setCat?(x: number, y: number, z: number, yaw: number, dt: number, solid: boolean): void;
  /** 고양이 몸(캡슐)이 물건을 밀 때(간단 계산용) */
  bump?(x: number, y: number, z: number, fx: number, fz: number, half: number, radius: number, speed: number): void;
}

export interface CatPlayerOpts {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement; world: HouseWorld; props: PropHost;
  start: { x: number; z: number; yawDeg: number; ground?: number };
  model?: string; touchUi?: boolean;
}

export async function createCatPlayer(o: CatPlayerOpts) {
  const { scene, camera, canvas, world, props } = o;
  const cat: Cat = await createCat({ url: o.model ?? '/models/cat-adult.glb', length: 1 });
  const kUnit = cat.speedOf('walk') / (0.60 / (22 / 30)); // length=1 일 때 모델 1 단위 길이
  cat.setScale(R.unit / kUnit);
  cat.root.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.castShadow = true; });
  scene.add(cat.root);
  const bones = new Map<string, THREE.Bone>();
  cat.root.traverse((b) => { if ((b as THREE.Bone).isBone) bones.set(b.name, b as THREE.Bone); });
  const anim = createCatAnim(cat);
  const ik = createPawIk(bones);
  const feet = createFootLock(bones, world);
  const lean = createLean(cat.root, bones);
  const gait = createGait(cat.root, bones); // 걸음 몸(등 굽힘·뜸·꼬리·찌그러짐)
  const stride = createStride(cat, bones, world); // 발 디딤(실제 고양이 박자, 디딘 발은 바닥에 그대로)
  const carried = createHeld(cat.root, bones); // 아빠 품에 안긴 자세(가로로 · 다리 늘어짐)
  const wriggle = createWriggle(bones); // 안긴 채 버둥(뿌리치기 게이지·몸짓)
  const swat = createSwatPose(bones); // 뛰면서 앞발(한쪽 앞발만 걸음 위에)
  const swatAim = new THREE.Vector3();
  let leapT = 0; // 뿌리치고 뛰어내리는 동안 조작 잠금(초)
  const meter = createMeter(bones, world);
  const cam = createCatCam(camera, world);
  const fade = createFade(cat.root); // 카메라가 몸에 너무 가까우면 반투명
  const carryView: CarryView = { dad: new THREE.Vector3(), dadYaw: 0, catYaw: 0 }, cq = new THREE.Quaternion(), cv = new THREE.Vector3();
  const sfx = createCatSfx();
  const noiseFns: ((p: THREE.Vector3, loud: number, what: string) => void)[] = [];
  const eventFns: ((e: string, s: CatState) => void)[] = [];
  const noise = (p: THREE.Vector3, loud: number, what: string) => { for (const f of noiseFns) f(p.clone(), Math.min(1, loud), what); };

  let s: CatState = createCatState(o.start.x, o.start.z, o.start.yawDeg * Math.PI / 180, o.start.ground ?? 0);
  let growing = false; // 커지는 중(catGrow): 조작을 잠깐 멈추고 발 고정을 풂
  let still = false; // 이야기 자막 동안 멈춰 섬(src/ui/storyLine — 시장 첫 화면·빅캣 직전): 입력만 0, 동작·카메라는 그대로
  let held: THREE.Object3D | null = null, heldPose: 'carry' | 'lap' = 'carry'; // 아빠 품에 안김(hold)

  // ---- 앞발 치기: 팔 끝 맞추기 + 맞는 순간 힘 ----
  const left = new THREE.Vector3(), fwd = new THREE.Vector3(), design = new THREE.Vector3(), delta = new THREE.Vector3();
  const frozen = new THREE.Vector3(), ball = new THREE.Vector3(), tmp = new THREE.Vector3();
  const cupR = () => 0.117 * R.unit; // 동작이 겨눈 컵 반지름
  let swish = false;
  function swipeStep() {
    if (s.mode !== 'swipe' || !s.swipe) return;
    const f = PW.from + s.t * C.fps * PW.rate;
    const t = s.swipe.target ? props.byId(s.swipe.target.id) : undefined;
    if (!t) { if (!swish && f > 64) { swish = true; sfx.swish(); } return; }
    left.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw)); fwd.set(Math.sin(s.yaw), 0, Math.cos(s.yaw));
    if (!s.swipe.hit) {
      design.set(s.x, s.ground, s.z).addScaledVector(left, C.cup[0] * R.unit).addScaledVector(fwd, C.cup[1] * R.unit);
      const ks = catScale(), contactH = THREE.MathUtils.clamp(t.h * 0.45, 0.012 * ks, 0.04 * ks);
      delta.set(t.pos.x - design.x, t.pos.y - s.ground + contactH - 0.033 * ks, t.pos.z - design.z).addScaledVector(left, cupR() - t.r);
      if (delta.length() > PW.maxIk) delta.setLength(PW.maxIk);
    } else delta.copy(frozen);
    const w = THREE.MathUtils.smoothstep(f, PW.from, PW.from + 6) * (1 - THREE.MathUtils.smoothstep(f, 86, 94));
    ik?.solve(tmp.copy(delta).multiplyScalar(w));
    if (!s.swipe.hit && f >= PW.hit[0] && f <= PW.hit[1] && ik) {
      ik.ball(ball);
      const d = Math.hypot(ball.x - t.pos.x, ball.z - t.pos.z);
      if (d <= t.r + 0.024 && ball.y <= t.pos.y + t.h + 0.02) {
        s.swipe.hit = true; frozen.copy(delta);
        const dir = pushDir(t);
        t.push(dir.multiplyScalar(PW.push).add(new THREE.Vector3(0, PW.up, 0)));
        sfx.tap();
        noise(t.pos, 0.15, 'paw');
        s.events.push('hit');
      }
    }
  }

  /** 맞은 물건을 어느 쪽으로 밀까: 동작대로(왼쪽 앞)가 기본, 그쪽이 벽·가구로 막혔으면 가장자리(떨어지는 쪽)로 가는 방향을 고름 */
  const UP = new THREE.Vector3(0, 1, 0);
  function pushDir(t: PushTarget) {
    const base = left.clone().addScaledVector(fwd, 0.25).normalize();
    const rx = t.pos.x - s.x, rz = t.pos.z - s.z, rl = Math.hypot(rx, rz) || 1;
    let best = base, bestScore = -1e9;
    for (const a of [0, -35, 35, -70, 70, -105, -140]) {
      const d = base.clone().applyAxisAngle(UP, a * Math.PI / 180);
      if ((d.x * rx + d.z * rz) / rl < -0.35) continue; // 고양이 쪽으로는 안 밂
      let score = -Math.abs(a) * 0.02;
      for (let k = 0.04; k <= 0.42; k += 0.02) {
        const px = t.pos.x + d.x * k, pz = t.pos.z + d.z * k;
        const h = surfaceAt(world, px, pz, t.pos.y + 0.02);
        const wall = h < 0 || world.solids.some((b) => b.y0 < t.pos.y + 0.03 && b.y1 > t.pos.y + 0.015 && inside(b, px, pz, -t.r * 0.8)); // 물건 크기만큼 넓혀 봄
        if (wall) { score -= 4; break; }
        if (h < t.pos.y - 0.05) { score += 6 - k * 8; break; } // 가장자리: 떨어짐(가까울수록 좋음)
      }
      if (score > bestScore) { bestScore = score; best = d; }
    }
    return best;
  }

  const look = new THREE.Vector3();
  // 먹기(lab/house/catEat.ts 가 eat 으로 부름): eatT 초 동안 멈춰 서서 먹을 것을 보며 고개를 숙이고 오물오물
  let eatT = 0, eatDur = 1, pawHook: (() => boolean) | null = null;
  const eatAt = new THREE.Vector3(), eatAx = new THREE.Vector3(), eatQ = new THREE.Quaternion(), eatW = new THREE.Quaternion(), eatP = new THREE.Quaternion();
  function dip(name: string, a: number) {
    const b = bones.get(name);
    if (!b || !b.parent) return;
    b.getWorldQuaternion(eatW); eatW.premultiply(eatQ.setFromAxisAngle(eatAx, a));
    b.parent.getWorldQuaternion(eatP); b.quaternion.copy(eatP.invert().multiply(eatW)); b.updateMatrixWorld(true);
  }
  function eatPose() {
    if (eatT <= 0) return;
    const t = 1 - eatT / eatDur, a = Math.sin(Math.min(1, t / 0.25) * Math.PI / 2) * (t > 0.8 ? (1 - t) / 0.2 : 1), chew = Math.sin(t * 42) * 0.07 * a;
    eatAx.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw)); // 고양이 왼쪽 축으로 돌리면 앞이 아래로
    dip('chest', 0.12 * a); dip('neck', 0.38 * a); dip('head', 0.22 * a + chew);
  }
  function lookStep() {
    const t = s.mode === 'swipe' && s.swipe?.target ? props.byId(s.swipe.target.id) : undefined;
    const st = s.swat?.id ? props.byId(s.swat.id) : undefined;
    if (eatT > 0) cat.setLookTarget(eatAt, true);
    else if (st) cat.setLookTarget(look.set(st.pos.x, st.pos.y + st.h * 0.5, st.pos.z), true);
    else if (t) cat.setLookTarget(look.set(t.pos.x, t.pos.y + 0.03, t.pos.z), true);
    else if (s.mode === 'air' && s.air && Math.hypot(s.air.vx, s.air.vz) > 0.1) { const a = 0.6 * Math.sqrt(catScale() / 0.4), l = Math.hypot(s.air.vx, s.air.vz); cat.setLookTarget(look.set(s.x + s.air.vx / l * a, s.y + Math.max(-0.3, Math.min(0.3, s.air.vy * 0.08)) * catScale() / 0.4, s.z + s.air.vz / l * a), true); } // 나는 쪽 앞(오를 땐 조금 위)
    else if (s.mode === 'climb' && s.climb) cat.setLookTarget(look.set(s.x + s.climb.wall.nx * 0.3, s.y + 0.6, s.z + s.climb.wall.nz * 0.3), true);
    else if (s.mode === 'move' && s.speed > 0.05) { const g = stride.mix.gallop, a = 1.2 * Math.sqrt(catScale() / 0.4) * (1 + g * 0.6); cat.setLookTarget(look.set(s.x + Math.sin(s.yaw) * a, s.ground + (0.56 - 0.38 * g) * catScale(), s.z + Math.cos(s.yaw) * a), true); } // 앞쪽(몸 크기 비례): 걸을 땐 머리를 어깨선 조금 위로 · 뛸 땐 더 멀리 낮게(머리가 등과 한 줄, Muybridge 720)
    else cat.setLookTarget(null);
  }

  function applyPose(dt: number) {
    cat.root.position.set(s.x, s.y, s.z);
    if (!growing) gait.scale(R.unit / kUnit); // 착지·세게 멈춤 찌그러짐(커지는 동안은 catGrow 가 배율을 맡음)
    if (s.mode === 'climb' && !anim.hasClimb()) cat.root.rotation.set(-Math.PI / 2 * 0.94, s.yaw, 0, 'YXZ'); // 대역: 걷기 동작을 세움(진짜 동작은 몸이 이미 서 있음)
    else cat.root.rotation.set(lean.pitch, s.yaw, lean.roll, 'YXZ'); // 도는 쪽으로 기울고 가속 때 앞으로 쏠림(catLean)
    lookStep();
    anim.apply(s, dt);
    cat.root.updateMatrixWorld(true);
    lean.apply(s, dt, s.mode === 'move' ? gaitRate(s.speed) : 0);
    stride.pose(s, dt); // 다리 모양(다리마다 자기 위상으로 동작 읽기)
    gait.apply(s, dt, stride); // 몸·꼬리
    stride.place(s, dt); // 발 자리(디딘 발 그대로·든 발 포물선)
    feet.apply(dt, s.mode === 'air' || s.mode === 'climb' || growing || !!held, s.mode === 'swipe' ? 'FL' : swat.leg(s), s.mode === 'turn' ? 2.2 : gait.hold(s) + lean.calm, s.mode === 'move' ? gait.lift : undefined); // 커지는 동안은 발 고정을 풂(발이 옛 자리에 붙들리지 않게)
    if (s.mode !== 'climb' && !held) feet.tailClamp();
    if (s.swat && !held) { const t = s.swat.id ? props.byId(s.swat.id) : undefined; swat.apply(s, t ? swatAim.set(t.pos.x, t.pos.y + Math.min(t.h * 0.5, MV.height * 0.35), t.pos.z) : null); }
    eatPose();
    swipeStep();
  }

  /** 계산 한 걸음(1/60초): 조작 → 물건 → 자세 → 앞발 → 점검 */
  function simStep(inp: MoveInput) {
    const was = s.mode, vy0 = s.air ? s.air.vy : 0; // 착지 찌그러짐 = 닿기 직전 아래로 빠르기
    if (eatT > 0) { eatT -= STEP; inp = { mx: 0, mz: 0, run: false, jump: false, paw: false, jumpHeld: false }; } // 먹는 동안은 멈춤
    else if (inp.paw && !['air', 'takeoff', 'land', 'climb', 'swipe'].includes(s.mode) && pawHook?.()) inp = { ...inp, paw: false }; // 앞발 대신 먹기
    stepCat(s, inp, world, STEP, props.targets());
    if (s.mode === 'swipe' && was !== 'swipe') swish = false;
    props.setCat?.(s.x, s.y, s.z, s.yaw, STEP, s.mode !== 'swipe'); // 앞발 치는 동안은 몸이 물건을 붙잡지 않게
    props.step?.(STEP);
    if (s.mode === 'move' || s.mode === 'stop') props.bump?.(s.x, s.ground, s.z, Math.sin(s.yaw), Math.cos(s.yaw), MV.half, MV.radius, s.speed);
    applyPose(STEP);
    for (const e of s.events) {
      if (e === 'air') sfx.takeoff();
      if (e === 'swat') sfx.swish();
      if (e.startsWith('land:')) {
        const drop = Number(e.slice(5));
        sfx.land(drop);
        gait.land(vy0);
        noise(tmp.set(s.x, s.y, s.z), (0.1 + Math.max(0, drop) * 0.35) * Math.min(2.5, Math.sqrt(catScale() / 0.4)), 'land'); // 큰 몸은 쿵(집사가 더 잘 들음)
        meter.land(drop, s.ground, 0);
      }
      for (const f of eventFns) f(e, s);
    }
    meter.check(s.mode, STEP, s.mode === 'swipe');
  }

  // ---- 입력(카메라 기준 방향) ----
  const input = createCatInput(canvas, { rotate: (dx, dy) => cam.rotate(dx, dy), zoom: (k) => cam.zoom(k) }, !!o.touchUi);
  let pendJump = false, pendPaw = false;
  function moveInput(): MoveInput {
    const p = input.read();
    pendJump ||= p.jump; pendPaw ||= p.paw; // 이번 화면에 계산 걸음이 없어도 누른 것을 잃지 않게
    const h = cam.heading();
    const fx = Math.sin(h), fz = Math.cos(h), rx = -Math.cos(h), rz = Math.sin(h);
    return { mx: fx * p.y + rx * p.x, mz: fz * p.y + rz * p.x, run: p.run, jump: false, paw: false, jumpHeld: p.jumpHeld, padX: p.x, padY: p.y };
  }

  function reset(x = o.start.x, z = o.start.z, yawDeg = o.start.yawDeg, ground = o.start.ground ?? 0) {
    s = createCatState(x, z, yawDeg * Math.PI / 180, ground);
    eatT = 0; leapT = 0;
    feet.reset(); anim.reset(); lean.reset(); gait.reset(); stride.reset(); meter.forget(); // 점검 표(meter)는 부르는 쪽이 지움
    cam.reset(x, ground, z, s.yaw);
    applyPose(0);
  }
  reset();

  let acc = 0, fadeLock = false, maxSteps = 6; // maxSteps = 한 화면에 계산 걸음 상한(느린 화면이 걸음을 더 불러 더 느려지는 것 막기)
  const FAR = new THREE.Vector3(0, 1e5, 0);
  const script: (Partial<MoveInput> & { n: number; started?: boolean })[] = [];
  return {
    cat, cam, sfx, meter,
    /** 몸 반투명 정도(1 = 그대로, 시험용) */
    get fadeAlpha() { return fade.alpha; },
    /** true = 카메라가 가까워도 몸을 반투명하게 하지 않음(빅캣 — 화면은 카메라 자리로 해결) */
    setFadeLock(on: boolean) { fadeLock = on; if (on) fade.update(FAR, s, MV.height, MV.half + MV.radius * 0.5); }, // 켤 때 바로 그대로(엔딩은 update 를 안 부름)
    /** 한 화면 계산 걸음 상한(기본 6 · 빅캣 = 무거운 물리라 낮춤: 아주 느린 화면에선 잠깐 느리게 흐름) */
    setMaxSteps(n: number) { maxSteps = n; },
    get state() { return s; },
    /** 고양이 발 자리(세상 좌표) */
    catPos: (out = new THREE.Vector3()) => out.set(s.x, s.y, s.z),
    /** 소리 났음(자리·크기 0~1·무엇: land·paw·prop:<종류>). 물건 소리는 물건 주인이 noiseProp 으로 알려 줌 */
    onNoise(fn: (p: THREE.Vector3, loud: number, what: string) => void) { noiseFns.push(fn); },
    noiseProp(kind: string, v: number, at: THREE.Vector3) { sfx.impact(kind, v); noise(at, Math.min(1, v / 3), 'prop:' + kind); },
    /** 다른 곳에서 난 소리도 같은 신호로(깨짐 등) */
    emitNoise: (at: THREE.Vector3, loud: number, what: string) => noise(at, loud, what),
    /** 잡혔을 때 등: 그 자리로 옮겨 다시 시작(카메라는 그대로 방향만 뒤로) */
    onEvent(fn: (e: string, s: CatState) => void) { eventFns.push(fn); },
    reset,
    /** 화면마다: 실제 시간 dt 를 1/60 걸음으로 나눠 계산 + 카메라 */
    /** 아빠 품에 안김: 고양이를 이 물체(두 손 가운데) 자리에 붙이고 조작을 멈춤 / null 이면 놓음(부르는 쪽이 reset) */
    /** pose 'carry' = 몸을 가로질러 두 손에 얹힘(다리 늘어짐) · 'lap' = 무릎 위 식빵 */
    hold(obj: THREE.Object3D | null, pose: 'carry' | 'lap' = 'carry') {
      if (!obj || pose !== 'carry') carried.stop();
      if (obj !== held) wriggle.reset();
      held = obj; heldPose = pose; acc = 0;
      if (obj) { s.mode = pose === 'lap' ? 'loaf' : 'move'; s.t = 0; s.speed = 0; if (pose === 'carry') carried.start(s, obj); }
    },
    get held() { return !!held; },
    get heldPose() { return heldPose; },
    /** 버둥(뿌리치기): need·on 은 밖에서(lab/house/catEscape.ts), gauge·act·full 을 읽음 */
    wriggle,
    /** 뿌리치고 빠져나옴: 품에서 떨어져 이 빠르기(m/s)로 뛰어내림(갈 곳은 부르는 쪽이 고름) · lock 초 동안 조작 잠금 */
    breakFree(vx: number, vy: number, vz: number, lock: number) {
      carried.stop(); wriggle.reset(); held = null; acc = 0;
      feet.reset(); lean.reset(); stride.reset(); cam.release();
      const air: AirState = { vx, vy, vz, v0: Math.max(0.5, vy), g0: s.y, cut: true, boost: 0, thrust: 0, coyote: 0, hit: null };
      s.air = air; s.ground = s.y; s.speed = Math.hypot(vx, vz); s.jump = null; s.jumpBuf = 0; s.pawBuf = 0;
      s.mode = 'air'; s.t = 0; s.events.push('air');
      leapT = lock; pendJump = pendPaw = false;
    },
    /** 배 밑 받침점 둘(앞 = 앞다리 뒤 가슴 밑 · 뒤 = 엉덩이 밑, 세계 좌표): 아빠 두 손이 여기에 */
    holdPoints: () => carried.points(new THREE.Vector3(), new THREE.Vector3()),
    /** 커지는 중(lab/house/catGrow.ts가 매 화면): 모델을 지금 배율(HR.unit)로 맞추고 vis(늘어남 넘침)·sy(위아래 찌그러짐, 부피 그대로)를 얹음.
     *  on = 조작 잠깐 멈춤·발 고정 풂. 끝나면 setGrowing(false) 로 고른 크기 */
    setGrowing(on: boolean, vis = 1, sy = 1) {
      growing = on;
      const b = R.unit / kUnit * vis, sxz = 1 / Math.sqrt(sy);
      cat.root.scale.set(b * sxz, b * sy, b * sxz);
      sfx.size(catScale());
      if (!on) feet.reset();
    },
    get growing() { return growing; },
    /** 이야기 자막 동안 멈춰 섬(입력만 0 — 걸음·카메라는 그대로) */
    setStill(on: boolean) { still = on; },
    update(dt: number) {
      if (held) { // 안겨 가는 동안: 손 자리를 따라감(carry = 가로로 두 손에 얹혀 다리 늘어짐 · lap = 식빵)
        s.t += dt; s.restClock += dt;
        const pad = input.read();
        if (heldPose === 'carry') { wriggle.input(pad, dt); lean.reset(); carried.place(s, held, dt, applyPose, (L, F) => wriggle.pose(L, F)); } // 몸 휨(도는 빠르기)은 끔: 안긴 채 돌 때 등뼈 돌림이 쌓이지 않게
        else { held.getWorldPosition(tmp); s.x = tmp.x; s.z = tmp.z; s.y = s.ground = tmp.y - 0.04; applyPose(dt); }
        this.camUpdate(dt);
        return;
      }
      acc += dt;
      let inp = moveInput();
      if (growing || still) { inp = { mx: 0, mz: 0, run: false, jump: false, paw: false, jumpHeld: false }; pendJump = pendPaw = false; } // 쑥 커지는 0.6초·이야기 자막 동안은 멈춰 섬
      if (leapT > 0) { if (s.mode !== 'air') leapT -= dt; inp = { mx: 0, mz: 0, run: false, jump: false, paw: false, jumpHeld: false }; pendJump = pendPaw = false; } // 뿌리치고 뛰어내리는 중(+착지 뒤 잠깐)
      let n = 0;
      while (acc >= STEP && n < maxSteps) {
        if (script.length) { // 시험 도구 대본(영상용)
          const c = script[0];
          inp = { mx: c.mx ?? 0, mz: c.mz ?? 0, run: !!c.run, jump: !c.started && !!c.jump, paw: !c.started && !!c.paw, jumpHeld: c.jumpHeld ?? true };
          c.started = true;
          if (--c.n <= 0) script.shift();
        } else { inp.jump = pendJump; inp.paw = pendPaw; pendJump = pendPaw = false; }
        simStep(inp); inp.jump = inp.paw = false; acc -= STEP; n++;
      }
      if (n === maxSteps) acc = 0;
      this.camUpdate(dt);
    },
    camUpdate(dt: number) {
      // 공중: 뜬 높이 위로는 조금 늦게 따라감(콩 점프에 카메라가 출렁이지 않게, 높이 뛰면 따라 올라감), 떨어질 때는 내려감
      const camY = s.mode === 'climb' ? s.y + 0.08 : s.mode === 'air' && s.air ? Math.max(Math.min(s.y, s.air.g0), s.y - HR.air.jump * 0.3) : s.ground;
      if (s.mode === 'climb') cam.face(s.yaw, dt); // 벽에 붙으면 카메라가 천천히 고양이 뒤(방 쪽)로 돌아 몸이 보이게
      let cv0: CarryView | null = null;
      if (held && heldPose === 'carry') { // 안겨 가는 중: 아빠(손 자리의 부모 = 아빠 뿌리) 자리·보는 쪽을 카메라에
        (held.parent ?? held).getWorldPosition(carryView.dad);
        held.getWorldQuaternion(cq); cv.set(0, 0, 1).applyQuaternion(cq);
        carryView.dadYaw = Math.atan2(cv.x, cv.z); carryView.catYaw = s.yaw; cv0 = carryView;
      }
      if (s.mode === 'move') cam.setRun(stride.mix.gallop * stride.on); else if (s.mode !== 'air' && s.mode !== 'takeoff') cam.setRun(0); // 뛸 때 화면 각 조금 넓힘(뛰다 뜬 동안은 그대로)
      const off = s.mode === 'climb' && s.climb ? HR.cam.pad + 0.04 : 0; // 벽에 붙음: 보는 점을 면 밖으로(면에 붙은 보는 점이 가구 막힘 상자 안이라 카메라가 몸속으로 당겨지던 것)
      cam.update(dt, s.x + (s.climb?.wall.nx ?? 0) * off, camY, s.z + (s.climb?.wall.nz ?? 0) * off, cv0);
      fade.update(fadeLock ? FAR : camera.position, s, MV.height, MV.half + MV.radius * 0.5);
    },
    /** 시험용: 같은 입력으로 n 걸음 */
    sim(n: number, inp: Partial<MoveInput> = {}) {
      for (let i = 0; i < n; i++) {
        simStep({ mx: inp.mx ?? 0, mz: inp.mz ?? 0, run: !!inp.run, jump: i === 0 && !!inp.jump, paw: i === 0 && !!inp.paw, jumpHeld: inp.jumpHeld ?? true });
        this.camUpdate(STEP);
      }
    },
    script(list: (Partial<MoveInput> & { n: number })[]) { acc = 0; script.push(...list.map((c) => ({ ...c }))); },
    scriptLeft: () => script.reduce((a, c) => a + c.n, 0),
    animNames: () => anim.names(),
    /** 앞발(F·클릭·[앞발])을 누를 때 먼저 물어봄: true 면 앞발 대신 다른 일(먹기)을 함 */
    setPawHook(fn: (() => boolean) | null) { pawHook = fn; },
    /** 먹기: secs 초 동안 멈춰 서서 at 을 보며 고개 숙여 오물오물 */
    eat(at: THREE.Vector3, secs: number) { eatAt.copy(at); eatDur = eatT = secs; },
    get eating() { return eatT > 0; },
  };
}
export type CatPlayer = Awaited<ReturnType<typeof createCatPlayer>>;

// 집사 몸: house-person.glb(Quaternius 몸·동작 CC0, tools/blender/house_person.py) 불러오기 + 동작 섞기 + 그 위에 코드로 얹는 것
//  - 동작: 하나를 틀고 다음으로 부드럽게 넘김(crossfade). 걷기는 앞으로 가는 빠르기에 맞춰 재생 빠르기를 바꿈(발 안 미끄러지게)
//  - 얹는 것(동작을 섞은 뒤 매 프레임): 고개 돌려 보기(가슴·목·머리 나눠서) · 팔 뻗기(두 마디 IK, 팔꿈치 방향 지정) · 상체 숙이기 · 한숨(어깨)
//  - 손에 드는 것: 폰·물뿌리개(코드로 만든 작은 모양, 그리기 1번씩) · 물건 나르는 자리(두 손 가운데)
//  - 발 미끄러짐 재기: 디딘 발볼이 바닥에서 옆으로 움직인 빠르기(cm/s)
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { makePhone, makeCan } from './humanProps';

export type Clip = 'Idle_Loop' | 'Walk_Loop' | 'Walk_Carry_Loop' | 'Sitting_Enter' | 'Sitting_Idle_Loop' | 'Sitting_Exit' |
  'PickUp_Table' | 'Crouch_Idle_Loop' | 'Interact' | 'Farm_Harvest' | 'Farm_Watering' | 'Idle_FoldArms_Loop' |
  'Idle_No_Loop' | 'Idle_TalkingPhone_Loop' | 'LayToIdle';
export type PropKind = 'none' | 'phone' | 'phoneEar' | 'can';

const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _q = Q(), _q2 = Q(), _q3 = Q();

/** 뼈를 돌려 '뼈 기준 방향 local' 이 세계 방향 dir 을 보게(무게 w 만큼) */
function aim(bone: THREE.Object3D, local: THREE.Vector3, dir: THREE.Vector3, w: number) {
  if (w <= 0) return;
  bone.getWorldQuaternion(_q);
  _a.copy(local).applyQuaternion(_q).normalize();
  _q2.setFromUnitVectors(_a, _b.copy(dir).normalize());
  _q2.slerp(_q3.identity(), 1 - w);
  _q.premultiply(_q2);
  bone.parent!.getWorldQuaternion(_q2).invert();
  bone.quaternion.copy(_q2.multiply(_q));
  bone.updateMatrixWorld(true);
}

export async function loadHumanBody(url = '/models/house-person.glb') {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const root = new THREE.Group();
  root.name = 'human';
  const model = gltf.scene;
  root.add(model);
  const meshes: THREE.Mesh[] = [];
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; // 그림자는 바닥 동그라미(규칙: 진짜 그림자는 고양이만)
    meshes.push(m);
  });
  const bone = (n: string) => model.getObjectByName(n)!;
  const B = {
    root: bone('root'), pelvis: bone('pelvis'), spine1: bone('spine_01'), spine2: bone('spine_02'), spine3: bone('spine_03'),
    neck: bone('neck_01'), head: bone('Head'), clavL: bone('clavicle_l'), clavR: bone('clavicle_r'),
    upL: bone('upperarm_l'), loL: bone('lowerarm_l'), handL: bone('hand_l'),
    upR: bone('upperarm_r'), loR: bone('lowerarm_r'), handR: bone('hand_r'),
    ballL: bone('ball_l'), ballR: bone('ball_r'), palmL: bone('middle_01_l'), palmR: bone('middle_01_r'),
  };
  const mixer = new THREE.AnimationMixer(model);
  const acts = new Map<string, THREE.AnimationAction>();
  for (const c of gltf.animations) acts.set(c.name, mixer.clipAction(c));
  const touched = [B.spine1, B.spine2, B.spine3, B.neck, B.head, B.clavL, B.clavR, B.upL, B.loL, B.upR, B.loR];
  const fingerL = B.palmL.position.clone().normalize(), fingerR = B.palmR.position.clone().normalize(); // 손 뼈 기준 손가락 방향
  const dur = (c: Clip) => acts.get(c)!.getClip().duration;

  // 머리·목·가슴의 '앞' 방향(뼈 기준): 서 있는 자세에서 몸 앞(+z)
  let cur = acts.get('Idle_Loop')!;
  cur.play(); mixer.update(0); root.updateMatrixWorld(true);
  const saved = touched.map((b) => b.quaternion.clone()); // 동작이 쓴 값(코드로 돌리기 전)
  const fwdOf = (b: THREE.Object3D) => new THREE.Vector3(0, 0, 1).applyQuaternion(b.getWorldQuaternion(Q()).invert());
  const fwd = { head: fwdOf(B.head), neck: fwdOf(B.neck), spine3: fwdOf(B.spine3), spine1: fwdOf(B.spine1) };
  const upOf = (b: THREE.Object3D) => new THREE.Vector3(0, 1, 0).applyQuaternion(b.getWorldQuaternion(Q()).invert());
  const up = { spine1: upOf(B.spine1), spine3: upOf(B.spine3) };

  // ---- 손에 드는 것 ----
  const phone = makePhone(), can = makeCan();
  phone.visible = can.visible = false;
  root.add(phone, can);
  const held = new THREE.Object3D(); // 나르는 물건이 붙는 자리(두 손 가운데)
  root.add(held);
  let prop: PropKind = 'none';
  let heldFix: THREE.Vector3 | null = null; // 손 자리를 뿌리 기준 한 점에 고정(무릎 위 고양이 등)

  // ---- 얹는 것 상태(부드럽게 따라감) ----
  const look = { target: null as THREE.Vector3 | null, w: 0, want: 0, dir: new THREE.Vector3(0, 0, 1) };
  const ik = {
    L: { target: V(), pole: V(), w: 0, want: 0 }, R: { target: V(), pole: V(), w: 0, want: 0 },
  };
  let lean = 0, leanWant = 0, sigh = 0, lift = 0, liftWant = 0;

  function play(name: Clip, o: { fade?: number; loop?: boolean; rate?: number; from?: number } = {}) {
    const next = acts.get(name)!;
    const loop = o.loop ?? name.endsWith('_Loop');
    if (next === cur && next.isRunning() && loop) { next.timeScale = o.rate ?? 1; return; }
    next.reset();
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    next.clampWhenFinished = !loop;
    next.timeScale = o.rate ?? 1;
    next.time = o.from ?? 0;
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (cur !== next) next.crossFadeFrom(cur, o.fade ?? 0.25, false);
    cur = next;
  }

  function twoBone(up: THREE.Object3D, lo: THREE.Object3D, hand: THREE.Object3D, target: THREE.Vector3, pole: THREE.Vector3, w: number) {
    if (w <= 0.001) return;
    const S = up.getWorldPosition(V()), E = lo.getWorldPosition(V()), W = hand.getWorldPosition(V());
    const a = S.distanceTo(E), b = E.distanceTo(W);
    const T = _c.copy(W).lerp(target, w);
    const dvec = _d.copy(T).sub(S);
    const d = THREE.MathUtils.clamp(dvec.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3);
    dvec.normalize();
    const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(a * a - x * x, 0));
    const p = _e.copy(pole).sub(S);
    p.addScaledVector(dvec, -p.dot(dvec)).normalize();
    const E2 = S.clone().addScaledVector(dvec, x).addScaledVector(p, h);
    // 위팔: (E-S) → (E2-S)
    up.getWorldQuaternion(_q);
    _q2.setFromUnitVectors(_a.copy(E).sub(S).normalize(), _b.copy(E2).sub(S).normalize());
    _q.premultiply(_q2);
    up.parent!.getWorldQuaternion(_q2).invert();
    up.quaternion.copy(_q2.multiply(_q));
    up.updateMatrixWorld(true);
    // 아래팔: (W'-E2) → (T-E2)
    const E3 = lo.getWorldPosition(V()), W2 = hand.getWorldPosition(V());
    lo.getWorldQuaternion(_q);
    _q2.setFromUnitVectors(_a.copy(W2).sub(E3).normalize(), _b.copy(S).addScaledVector(dvec, d).sub(E3).normalize());
    _q.premultiply(_q2);
    lo.parent!.getWorldQuaternion(_q2).invert();
    lo.quaternion.copy(_q2.multiply(_q));
    lo.updateMatrixWorld(true);
    // 손목은 곧게(손가락이 아래팔 방향으로) — 안 하면 동작 속 손 각도 그대로 남아 손이 엉뚱하게 꺾여 보임
    const fl = hand === B.handL ? fingerL : fingerR;
    aim(hand, fl, _d.copy(hand.getWorldPosition(V())).sub(E3).normalize(), w * 0.85);
  }

  // ---- 발 미끄러짐 재기 ----
  const slip = { prev: [V(), V()], low: [9, 9], sum: 0, time: 0, on: false, gate: false, thr: 0.012, all: [] as number[] };
  function measureSlip(dt: number) {
    if (dt <= 0) return;
    const use = slip.on && slip.gate;
    [B.ballL, B.ballR].forEach((b, i) => {
      const p = b.getWorldPosition(V());
      slip.low[i] = Math.min(slip.low[i] + dt * 0.05, p.y); // 바닥 높이 추정(천천히 올라감)
      if (use && p.y < slip.low[i] + slip.thr && slip.prev[i].y < slip.low[i] + slip.thr) { // 바닥에서 1.2 cm 안 = 디딘 발
        const d = Math.hypot(p.x - slip.prev[i].x, p.z - slip.prev[i].z);
        slip.sum += d; slip.time += dt;
        if (slip.all.length < 4000) slip.all.push(d / dt);
      }
      slip.prev[i].copy(p);
    });
  }

  const tmpM = new THREE.Matrix4();
  function update(dt: number) {
    // 코드로 돌린 뼈를 동작 값으로 되돌린 뒤 섞음. 믹서는 값이 바뀔 때만 써서(안 움직이는 줄은 안 씀)
    // 되돌리지 않으면 고개·팔 회전이 프레임마다 쌓임
    for (let i = 0; i < touched.length; i++) touched[i].quaternion.copy(saved[i]);
    mixer.update(dt);
    for (let i = 0; i < touched.length; i++) saved[i].copy(touched[i].quaternion);
    const k = 1 - Math.exp(-dt * 6);
    lift += (liftWant - lift) * (1 - Math.exp(-dt * 5));
    model.position.y = lift;
    root.updateMatrixWorld(true);
    // 상체 숙이기·한숨(가슴 앞으로/어깨 들썩)
    lean += (leanWant - lean) * k;
    sigh = Math.max(0, sigh - dt);
    const sighK = sigh > 0 ? Math.sin(Math.min(1, (1.6 - sigh) / 1.6) * Math.PI) : 0;
    if (Math.abs(lean) > 0.01 || sighK > 0) {
      const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(root.getWorldQuaternion(_q)); // 몸 옆 축(세계)
      const rotBy = (b: THREE.Object3D, deg: number) => {
        b.getWorldQuaternion(_q); _q2.setFromAxisAngle(ax, THREE.MathUtils.degToRad(deg));
        _q.premultiply(_q2); b.parent!.getWorldQuaternion(_q2).invert(); b.quaternion.copy(_q2.multiply(_q)); b.updateMatrixWorld(true);
      };
      if (Math.abs(lean) > 0.01) { rotBy(B.spine1, lean * 0.45); rotBy(B.spine2, lean * 0.35); rotBy(B.spine3, lean * 0.2); }
      if (sighK > 0) { rotBy(B.spine3, -6 * sighK); rotBy(B.clavL, -5 * sighK); rotBy(B.clavR, -5 * sighK); }
    }
    // 고개: 목표를 향해(몸 기준 좌우 75°·위 35°·아래 55° 까지), 방향도 부드럽게
    look.w += (look.want - look.w) * k;
    if (look.target && look.w > 0.01) {
      const hp = B.head.getWorldPosition(V());
      const want = _c.copy(look.target).sub(hp).normalize();
      const body = new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(_q));
      const yawB = Math.atan2(body.x, body.z);
      let yaw = Math.atan2(want.x, want.z) - yawB;
      yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      yaw = THREE.MathUtils.clamp(yaw, -1.3, 1.3) + yawB;
      const pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(want.y, -1, 1)), -0.95, 0.6);
      want.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      look.dir.lerp(want, 1 - Math.exp(-dt * 7)).normalize();
      aim(B.spine3, fwd.spine3, look.dir, look.w * 0.2);
      aim(B.neck, fwd.neck, look.dir, look.w * 0.45);
      aim(B.head, fwd.head, look.dir, look.w * 0.9);
    }
    // 팔
    for (const s of ['L', 'R'] as const) {
      const c = ik[s];
      c.w += (c.want - c.w) * (1 - Math.exp(-dt * 8));
      if (s === 'L') twoBone(B.upL, B.loL, B.handL, c.target, c.pole, c.w);
      else twoBone(B.upR, B.loR, B.handR, c.target, c.pole, c.w);
    }
    // 드는 것
    const hl = B.palmL.getWorldPosition(V()), hr = B.palmR.getWorldPosition(V());
    root.updateMatrixWorld();
    tmpM.copy(root.matrixWorld).invert();
    if (heldFix) held.position.copy(heldFix);
    else held.position.copy(hl).add(hr).multiplyScalar(0.5).applyMatrix4(tmpM);
    if (prop === 'phone') {
      phone.position.copy(held.position);
      const hp = B.head.getWorldPosition(V()).applyMatrix4(tmpM);
      phone.lookAt(hp.applyMatrix4(root.matrixWorld)); // lookAt 은 세계 좌표
    } else if (prop === 'phoneEar' || prop === 'can') {
      const o = prop === 'can' ? can : phone;
      const at = PROP_ON[prop];
      B.handR.updateMatrixWorld();
      tmpM.copy(root.matrixWorld).invert().multiply(B.handR.matrixWorld);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(...at.pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...at.rot)), new THREE.Vector3(1, 1, 1));
      tmpM.multiply(m);
      const s = V(); tmpM.decompose(o.position, o.quaternion, s);
    }
    measureSlip(dt);
  }

  return {
    root, model, bones: B, meshes, held,
    play, dur,
    clip: () => cur.getClip().name as Clip,
    time: () => cur.time,
    setRate(r: number) { cur.timeScale = r; },
    /** 고개 돌려 볼 곳(null 이면 동작 그대로) */
    lookAt(p: THREE.Vector3 | null, w = 1) { if (p) { look.target = (look.target ?? V()).copy(p); look.want = w; } else look.want = 0; },
    /** 팔 뻗기: 세계 좌표 목표·팔꿈치가 향할 점. null 이면 풂 */
    reach(side: 'L' | 'R', target: THREE.Vector3 | null, pole?: THREE.Vector3, w = 1) {
      const c = ik[side];
      if (!target) { c.want = 0; return; }
      c.target.copy(target); if (pole) c.pole.copy(pole); c.want = w;
    },
    lean(deg: number) { leanWant = deg; },
    /** 장면이 바뀔 때(어둠 속에서 자리 옮김): 숙임·들림·팔 뻗기·고개·섞이던 동작을 다 풀고 바로 clip 자세로(이어 섞지 않음) */
    settle(clip: Clip = 'Idle_Loop') {
      lean = leanWant = 0; lift = liftWant = 0; sigh = 0; model.position.y = 0;
      ik.L.w = ik.L.want = 0; ik.R.w = ik.R.want = 0; look.w = look.want = 0; heldFix = null;
      mixer.stopAllAction();
      cur = acts.get(clip)!; cur.reset(); cur.setLoop(THREE.LoopRepeat, Infinity); cur.timeScale = 1; cur.enabled = true; cur.setEffectiveWeight(1); cur.play();
    },
    sigh() { sigh = 1.6; },
    lift(y: number) { liftWant = y; },
    /** 드는 자리(held)를 뿌리 기준 점에 고정 / null = 두 손 가운데 */
    holdAt(local: THREE.Vector3 | null) { heldFix = local ? local.clone() : null; },
    setProp(k: PropKind) { prop = k; phone.visible = k === 'phone' || k === 'phoneEar'; can.visible = k === 'can'; },
    headPos: (out = V()) => B.head.getWorldPosition(out),
    /** 몸이 보는 방향(머리 앞, 세계) */
    headDir: (out = V()) => out.copy(fwd.head).applyQuaternion(B.head.getWorldQuaternion(Q())).normalize(),
    slipMeter: { start() { slip.on = true; slip.sum = 0; slip.time = 0; slip.all.length = 0; }, stop() { slip.on = false; }, gate(v: boolean) { slip.gate = v; }, thr(v: number) { slip.thr = v; }, read: () => { const a = slip.all.slice().sort((x, y) => x - y); return { cmps: slip.time > 0 ? slip.sum / slip.time * 100 : 0, median: (a[a.length >> 1] ?? 0) * 100, time: slip.time }; } },
    update,
    dispose() {
      mixer.stopAllAction();
      model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
      phone.geometry.dispose(); can.geometry.dispose();
    },
  };
}
export type HumanBody = Awaited<ReturnType<typeof loadHumanBody>>;

/** 손(hand_r)에 붙이는 자리: 뼈 기준 위치(m)·회전(라디안). 사진 보며 맞춤 */
const PROP_ON: Record<'phoneEar' | 'can', { pos: [number, number, number]; rot: [number, number, number] }> = {
  phoneEar: { pos: [0.0, 0.08, 0.03], rot: [0, 0, 0] },
  can: { pos: [0.0, 0.1, 0.05], rot: [0, 0, 0] },
};

// 현관 → 골목 장면(11-24 끝 장면 → 11-26 실제 크기 탈출 장면): 고양이가 방묘문·현관문을 지나 문턱을 넘음 → 빛이 들어옴 → 카메라가 뒤를 따라 문턱을 넘음 → 골목 → onDone.
//  · 탈출(지금 놀이, lab/house/houseEscape.ts 가 부름): 아빠가 문을 엶(ctx.door) · 고양이는 go() 뒤 뛰어나가 아빠 반대쪽(side)으로 비켜 감 · 골목 세트장은 실제 크기(1배, 우리 집 바깥벽은 접어 숨김)
//  · 옛 거대 고양이 끝 장면(배율 1.6 이상 — 빅캣에 다시 쓸 수 있게 남김): 아빠 도망 · 고양이가 문을 밀고 나감 · 골목 4배(고양이가 다시 작아 보임)
// 골목 모델은 이 장면에만 쓰므로 따로 늦게 받음(public/models/alley.glb · alley-lm.webp · alley-meta.json, 만들기 tools/blender/build_alley.sh — 세트장 단위 SCALE 4 로 지음).
// 카메라는 집 놀이의 peek(고정 시점)으로 움직이고, 고양이는 조작 대신 player.sim 으로 걸림(사람 입력과 같은 걷기 동작). 멀미 막기: 흔들림 0, 돌기 느리게.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { HouseWorld } from '../../shared/houseWorld';
import { catScale } from '../../shared/houseScale';
import { captureProbe, applyEnv } from './houseLight';
import type { HouseMeta, Room } from './houseRoom';
import { HOUSE_SPOTS } from './catHouseWorld';

interface AlleyMeta { lm: { file: string; range: number }; scale: number; yaw?: number; origin: number[]; length: number; sky: { top: string; horizon: string } }
type Peek = { x: number; y: number; z: number; d: number; yaw: number; pitch: number };
export interface OutroCtx {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; room: Room; meta: HouseMeta;
  house: { player: { state: { x: number; z: number; yaw: number; ground: number; mode: string }; sim(n: number, inp?: { mx?: number; mz?: number; run?: boolean }): void; reset(x: number, z: number, yawDeg: number, ground?: number): void; cat: { root: THREE.Object3D } };
    world: HouseWorld; manual: boolean; peek: Peek | null };
  /** 집사(옛 끝 장면: 처음에 도망 — human.flee) */
  human?: () => { flee?: () => void } | null;
  /** 끝 장면이 다 끝남(끝 카드를 띄울 때 · 시장으로 넘어갈 때) */
  onDone?: () => void;
  /** (탈출) 현관문 열린 각(라디안, 아빠가 엶) · 고양이가 뛰기 시작할 때 · 뛰기 멈춤 · 방묘문은 이미 열림 · 문 밖에서 비켜 갈 x · 뛰는 세기 · 밖에서 onDone 까지(초) */
  door?: () => number; go?: () => boolean; stopRun?: () => boolean; gateOpen?: boolean; side?: number; run?: number; outSecs?: number;
  /** (탈출) 집을 숨길 때 남길 것(아빠 몸·그늘·봉투) · 밖으로 나간 순간(골목 빛) */
  keep?: () => THREE.Object3D[]; onOutside?: (env: THREE.Texture) => void;
  /** (실제 크기 골목) 밖에서 고양이 빛: 집 해(방향광) 세기 · 골목 빛 탐침 세기 — 집 해 6.5 를 그대로 받으면 골목 하늘 탐침과 겹쳐 털이 하얗게 타 줄무늬가 안 보임 */
  outLight?: { sun: number; env: number };
}

let alleyP: Promise<{ group: THREE.Group; sky: THREE.Mesh; meta: AlleyMeta }> | null = null;
/** 골목 모델을 미리 받기 시작(4단계가 되면 불러 두면 끝 장면이 바로 시작됨) */
export function preloadOutro(base = '/models/') {
  if (!alleyP) alleyP = loadAlley(base);
  return alleyP;
}

async function loadAlley(base: string) {
  const meta: AlleyMeta = await (await fetch(base + 'alley-meta.json')).json();
  const [gltf, lm] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base + 'alley.glb'),
    new THREE.TextureLoader().loadAsync(meta.lm.file),
  ]);
  lm.colorSpace = THREE.SRGBColorSpace; lm.channel = 1; lm.flipY = false; lm.anisotropy = 4;
  const lmK = meta.lm.range * Math.PI;
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const std = m.material as THREE.MeshStandardMaterial;
    if (m.name.startsWith('alley_lines') || std.name === 'wire') { m.material = new THREE.MeshBasicMaterial({ color: 0x1c1d20 }); return; } // 전선: 굽지 않은 짙은 선
    if (std.name === 'pal' && std.map) { std.map.magFilter = THREE.NearestFilter; std.map.minFilter = THREE.NearestFilter; std.map.generateMipmaps = false; std.map.needsUpdate = true; }
    m.material = new THREE.MeshBasicMaterial({ map: std.map, color: std.color, lightMap: lm, lightMapIntensity: lmK });
    m.matrixAutoUpdate = false; m.updateMatrix();
  });
  const group = new THREE.Group();
  group.name = 'alley';
  group.add(gltf.scene);
  group.position.set(meta.origin[0], meta.origin[1], meta.origin[2]);
  group.scale.setScalar(meta.scale); // 고양이 크기에 맞춰 playOutro 가 다시 정함(실제 크기 = 1)
  group.rotation.y = meta.yaw ?? 0; // 골목 앞(+y 블렌더) = 현관 밖
  // 하늘: 위 파랑 → 지평선 옅은 하늘색 + 부드러운 구름(코드로 그림)
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
  const g = cv.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, meta.sky.top); gr.addColorStop(0.62, meta.sky.horizon); gr.addColorStop(1, meta.sky.horizon);
  g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
  const rnd = (s: number) => { const x = Math.sin(s * 127.1) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < 26; i++) {
    const x = rnd(i) * 512, y = 30 + rnd(i + 50) * 110, r = 14 + rnd(i + 90) * 34;
    const c = g.createRadialGradient(x, y, 0, x, y, r); c.addColorStop(0, 'rgba(255,255,255,0.55)'); c.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r * 1.8, r, 0, 0, Math.PI * 2); g.fill();
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(240, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -2; sky.name = 'alley_sky'; sky.frustumCulled = false; // 매 화면 카메라 자리로 옮김(먼 쪽이 카메라 먼 면 300 m 를 넘어 검게 잘리지 않게)
  const fwd = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), meta.yaw ?? 0);
  sky.position.set(meta.origin[0], 0, meta.origin[2]).addScaledVector(fwd, meta.length * meta.scale * 0.5);
  return { group, sky, meta };
}

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 문으로 들어오는 빛(바닥에 깔리는 밝은 사다리꼴, 더하기 섞음). inward = 집 안쪽 z 부호 */
function lightSpill(x0: number, x1: number, zDoor: number, yFloor: number, inward: number) {
  const cv = document.createElement('canvas'); cv.width = 8; cv.height = 128;
  const g = cv.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,246,228,1)'); gr.addColorStop(1, 'rgba(255,246,228,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 8, 128);
  const geo = new THREE.BufferGeometry();
  const L = 3.2, spread = 0.5;
  const zf = zDoor + inward * L;
  const p = [x0, yFloor, zDoor, x1, yFloor, zDoor, x1 + spread, yFloor, zf, x0 - spread, yFloor, zf];
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geo.setIndex(inward > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]);
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 4;
  return m;
}

/** 골목을 실제 크기(1배)로 놓을 때: 세트장의 '우리 집 바깥벽'(현관문 구멍이 1/SCALE 크기)을 접어 숨김 — 문간에서 밖을 볼 때 작은 구멍 벽이 막지 않게. 되돌리기 함수 */
function hideOurWall(g: THREE.Group, meta: AlleyMeta) {
  const undo: { idx: THREE.BufferAttribute; t: number; b: number; c: number }[] = [];
  const v = new THREE.Vector3(), O = meta.origin;
  g.updateMatrixWorld(true);
  g.traverse((m) => {
    const mesh = m as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry.index) return;
    const pos = mesh.geometry.getAttribute('position'), idx = mesh.geometry.index as THREE.BufferAttribute;
    const on = (i: number) => { v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); return Math.abs(v.z - O[2]) < 0.03 && Math.abs(v.x - O[0]) < 3.0 && v.y > O[1] - 0.01; };
    let changed = false;
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
      if (on(a) && on(b) && on(c)) { undo.push({ idx, t, b, c }); idx.setX(t + 1, a); idx.setX(t + 2, a); changed = true; }
    }
    if (changed) idx.needsUpdate = true;
  });
  return () => { for (const u of undo.reverse()) { u.idx.setX(u.t + 1, u.b); u.idx.setX(u.t + 2, u.c); u.idx.needsUpdate = true; } };
}

export function playOutro(ctx: OutroCtx) {
  const { house, scene, room } = ctx;
  const P = house.player, k = catScale();
  const giant = k >= 1.6; // 옛 거대 고양이 끝 장면(골목 4배 · 빅캣에 다시 쓸 수 있게 남김) / 실제 크기(골목 1배)
  const door = HOUSE_SPOTS.door, e = ctx.meta.entry!;
  const F = Math.sign(e.door.z - door.spot.z) || 1; // 현관 밖 쪽 z 부호(지금 앞 벽 = +1)
  const along = (z: number) => F * z; // 밖으로 갈수록 커지는 값
  const doorObj = room.group.getObjectByName(door.node), gateObj = room.group.getObjectByName(door.gate);
  const xLine = (door.frame.x0 + door.frame.x1) / 2; // 현관문 가운데로 걸음
  const alley = preloadOutro();
  let alleyReady: Awaited<typeof alley> | null = null, wallBack: (() => void) | null = null;
  let envOut: THREE.Texture | null = null;
  void alley.then((a) => {
    alleyReady = a;
    a.group.scale.setScalar(giant ? a.meta.scale : 1);
    const fwd = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), a.meta.yaw ?? 0);
    a.sky.position.set(a.meta.origin[0], 0, a.meta.origin[2]).addScaledVector(fwd, a.meta.length * a.group.scale.x * 0.5);
    scene.add(a.group, a.sky);
    if (!giant) wallBack = hideOurWall(a.group, a.meta);
  });
  if (!ctx.door) ctx.human?.()?.flee?.(); // 옛 끝 장면: 아빠는 거대 고양이에게서 도망
  // 조작 멈추고 방묘문 앞에 세움(멀리 있으면 옮김 · 탈출 장면은 houseEscape 가 이미 세움)
  house.manual = true;
  const touchUi = (show: boolean) => document.querySelectorAll<HTMLElement>('.cp-btns, .cp-hint, .gc-joyhint, .joy').forEach((el) => { el.style.visibility = show ? '' : 'hidden'; }); // 끝 장면 동안 폰 [앞발]·[점프]·조이스틱 안내 숨김
  touchUi(false);
  const s = P.state;
  if (!ctx.door && (Math.hypot(s.x - door.spot.x, s.z - door.spot.z) > 0.9 || s.ground > 0.05)) P.reset(door.spot.x, door.spot.z, door.spot.yaw * 180 / Math.PI, 0);
  const world = house.world, wz0 = world.z0, wz1 = world.z1;
  if (F > 0) world.z1 = 80; else world.z0 = -80; // 현관·골목으로 걸어 나갈 수 있게(끝나면 되돌림)
  const shut = world.solids.filter((q) => q.name === 'entryShut'); // 11-28 현관 입구 막힘(bedWorld)도 잠깐 뺌
  for (const q of shut) world.solids.splice(world.solids.indexOf(q), 1);
  const spill = lightSpill(door.frame.x0, door.frame.x1, e.door.z, e.floor + 0.004, -F);
  scene.add(spill);
  const hidden: THREE.Object3D[] = [];
  const hideHouse = (on: boolean) => {
    if (on) {
      const keep = new Set(ctx.keep?.() ?? []);
      for (const o of scene.children) {
        if (!o.visible || o === P.cat.root || o === alleyReady?.group || o === alleyReady?.sky || (o as THREE.Light).isLight || o === ctx.camera || keep.has(o)) continue;
        let kept = false; P.cat.root.traverseAncestors((a) => { if (a === o) kept = true; });
        if (kept) continue;
        o.visible = false; hidden.push(o);
      }
    } else { for (const o of hidden) o.visible = true; hidden.length = 0; }
  };
  let t = 0, last = performance.now(), phase = 0, alive = true, outside = false, going = false;
  const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3(), lastPos = new THREE.Vector3(), lastTgt = new THREE.Vector3(), fromP = new THREE.Vector3(), fromT = new THREE.Vector3();
  let resolveDone!: () => void;
  const done = new Promise<void>((r) => { resolveDone = r; });
  const setCam = (pos: THREE.Vector3, tgt: THREE.Vector3) => {
    const d = pos.distanceTo(tgt);
    house.peek = { x: tgt.x, y: tgt.y, z: tgt.z, d, yaw: Math.atan2(tgt.x - pos.x, tgt.z - pos.z), pitch: Math.asin((pos.y - tgt.y) / d) };
  };
  // 걸음: 현관문 가운데 줄 → (탈출 장면) 문 밖 1.1 m 를 지나면 아빠 반대쪽(side)으로 비켜 뜀
  const walk = (n: number, speed: number) => {
    const past = along(P.state.z) - along(e.door.out), xT = ctx.side !== undefined && past > 1.1 ? ctx.side : xLine;
    P.sim(n, { mx: THREE.MathUtils.clamp((xT - P.state.x) * 2, -0.5, 0.5), mz: F * speed, run: true });
  };
  let tOut = 0;
  const suns: [THREE.DirectionalLight, number][] = []; // 밖에서 낮춘 해 → stop() 에서 되돌림
  const open = (o: THREE.Object3D | undefined, sign: number, a: number) => { if (o) o.rotation.y = sign * a; };
  let doorA = 0;
  const H = 0.3 * k; // 고양이 키(m)
  function frame() {
    if (!alive) return;
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    t += dt;
    const n = Math.max(1, Math.min(3, Math.round(dt * 60)));
    const cs = P.state;
    const toDoor = along(e.door.z) - along(cs.z); // 현관문까지 남은 거리(+ = 아직 안쪽)
    // 고양이: (탈출) go() 뒤 문 밖 골목으로 뛰어나감 / (옛) 문 앞 0.75 m 까지 → 문 열림 기다림 → 문턱 넘어 골목으로 1.8 m(3배 기준)
    if (ctx.door) {
      going = going || (ctx.go?.() ?? true);
      if (going && !ctx.stopRun?.()) walk(n, ctx.run ?? 1); else P.sim(n, {});
    } else if (t > 0.5 && (toDoor > 0.75 || doorA > 1.2) && toDoor > -1.8 * Math.max(1, k / 3)) walk(n, toDoor > 0.75 ? 0.6 : 0.65);
    else P.sim(n, {});
    // 한 단 낮은 현관·골목: 조작 세상은 평평 → 보이는 몸만 내림
    P.cat.root.position.y += e.floor * THREE.MathUtils.smoothstep(along(cs.z), along(e.zIn) + 0.02, along(e.zIn) + 0.3);
    // 방묘문(아빠가 이미 열었거나 0.3~1.2초) → 현관문(아빠가 엶 / 옛: 문 앞 1.6 m 안에 오면, 골목이 다 받아졌을 때)
    open(gateObj, e.gate.open, THREE.MathUtils.degToRad(95) * (ctx.gateOpen ? 1 : ease((t - 0.3) / 0.9)));
    if (ctx.door) { doorA = ctx.door(); open(doorObj, e.door.open, doorA); if (doorA > 0.05) phase = Math.max(phase, 1); }
    else if (doorObj && alleyReady && toDoor < 1.6) { phase = Math.max(phase, 1); doorA = Math.min(doorA + dt * 1.4, THREE.MathUtils.degToRad(100)); open(doorObj, e.door.open, doorA); }
    (spill.material as THREE.MeshBasicMaterial).opacity = Math.min(0.55, doorA / 1.75 * 0.55) * (outside ? 0 : 1);
    if (alleyReady) alleyReady.sky.position.copy(ctx.camera.position);
    const cx = cs.x, cz = cs.z;
    if (!outside) {
      // 안: 고양이 뒤 낮게. 탈출 장면은 처음엔 문간(아빠)을 올려다보다 고양이가 문에 가까울수록 낮고 가깝게
      const thr = THREE.MathUtils.clamp((0.9 - toDoor) / 1.6, 0, 1);
      if (giant) {
        camPos.set(lerp(cx, xLine, thr), lerp(1.45 * H, 0.75 * H, thr), cz - F * lerp(2.0 * H, 1.3 * H, thr));
        camTgt.set(cx, lerp(0.9 * H, 1.0 * H, thr), cz + F * 2.2 * H);
      } else {
        const up = THREE.MathUtils.clamp((toDoor - 0.6) / 1.4, 0, 1); // 문에서 멀면 문간(아빠 키)을 봄
        camPos.set(lerp(cx, xLine, thr), lerp(0.42, 0.3, thr), cz - F * lerp(0.95, 0.7, thr));
        camTgt.set(lerp(cx, xLine, 0.6), lerp(0.32, 0.95, up), cz + F * lerp(1.4, 2.2, up));
      }
      if (along(camPos.z) > along(e.door.out) + 0.05 && alleyReady) { // 카메라가 문턱을 넘음 → 집은 숨기고 골목 빛을 고양이에
        outside = true; tOut = 0; lastPos.set(camPos.x - cx, camPos.y, camPos.z - cz); lastTgt.set(camTgt.x - cx, camTgt.y, camTgt.z - cz); // 고양이 기준 자리로 남김
        hideHouse(true);
        if (!envOut) envOut = captureProbe(ctx.renderer, scene, new THREE.Vector3(cx, 1.5, cz + F * 4)).env;
        applyEnv(P.cat.root, envOut, ctx.outLight?.env ?? 1.0);
        if (ctx.outLight) scene.traverse((o) => { const l = o as THREE.DirectionalLight; if (l.isDirectionalLight) { suns.push([l, l.intensity]); l.intensity = ctx.outLight!.sun; } }); // 골목은 건물 그늘(굽기 해 4.2 · 길은 그늘)
        ctx.onOutside?.(envOut);
      }
      setCam(camPos, camTgt);
    } else {
      tOut += dt;
      const u = ease(tOut / 6); // 6초 동안 아주 천천히 물러나며 조금 올라감(돌기 없음)
      if (giant) {
        camPos.set(cx + lerp(0.95, 1.25, u) * H, lerp(0.42, 0.55, u) * H, cz - F * lerp(2.0, 3.0, u) * H); // 꼬리가 화면을 가리지 않게 옆뒤로 조금 더
        camTgt.set(cx - 0.1 * H, lerp(2.2, 3.0, u) * H + 2.5, cz + F * 9 * H);
      } else { // 실제 크기: 고양이 옆뒤에서 골목 앞쪽을 봄
        // 11-26: 고양이 키보다 조금 위·옆뒤에서 등을 살짝 내려다봄(등 줄무늬·옆얼굴이 보이게 — 낮게 엉덩이만 보면 무늬 없는 덩어리처럼 보임)
        camPos.set(cx + lerp(0.2, 0.26, u), lerp(0.48, 0.54, u), cz - F * lerp(0.95, 1.1, u));
        camTgt.set(cx - 0.05, lerp(-0.1, 0.15, u), cz + F * 2.2);
      }
      const b = ease(tOut / 1.0); // 문턱을 넘은 뒤 1초 동안 안쪽 시점에서 부드럽게 이어 감(끊김 없게)
      camPos.lerpVectors(fromP.set(cx + lastPos.x, lastPos.y, cz + lastPos.z), camPos, b); camTgt.lerpVectors(fromT.set(cx + lastTgt.x, lastTgt.y, cz + lastTgt.z), camTgt, b); // 이어 가는 동안도 고양이를 따라감(11-26: 문턱 자리에 남아 있어 고양이가 2 m 앞 작은 덩어리로 보였음)
      setCam(camPos, camTgt);
      if (tOut > (ctx.outSecs ?? 5.2) && phase < 3) { phase = 3; ctx.onDone?.(); resolveDone(); }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return {
    done,
    /** 시험용: 지금 어디까지(0 시작 · 1 문 열림 · 3 끝) · 카메라가 밖인가 */
    info: () => ({ phase, outside, t: +t.toFixed(2), doorA: +doorA.toFixed(2), cat: [+P.state.x.toFixed(2), +P.state.z.toFixed(2)] }),
    /** 이 장면의 매 화면 움직임만 멈춤(골목·카메라 자리는 그대로 — 시장으로 넘어가는 장면 houseToMarket 이 이어받음) */
    release() { alive = false; },
    /** 되돌리기([한 판 더]): 집 다시 보이기·문 닫기·조작 돌려주기 */
    stop() {
      alive = false;
      hideHouse(false);
      for (const [l, i] of suns) l.intensity = i;
      suns.length = 0;
      wallBack?.(); wallBack = null;
      if (alleyReady) scene.remove(alleyReady.group, alleyReady.sky);
      scene.remove(spill);
      open(doorObj, 1, 0); open(gateObj, 1, 0);
      world.z0 = wz0; world.z1 = wz1; world.solids.push(...shut);
      house.peek = null; house.manual = false;
      touchUi(true);
    },
  };
}

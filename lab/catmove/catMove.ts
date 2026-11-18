// 집고양이 동작 시험장(lab/catmove.html): 걸어와 → 식탁 위로 점프 → 착지 → 컵을 앞발로 쳐서 떨어뜨림, 반복.
// 고양이는 실제 크기(몸길이 약 45cm, 1 모델 단위 = 0.30 m). 궤적은 catClips.ts 가 동작 단계와 맞춰 계산.
// 주소 값: ?speed=0.25 · ?view=side|q34|front|follow · ?part=jump|swipe(그 구간만 반복) · ?h=0.75(식탁)|0.9(소파 등받이)
//   · ?freeze=<초>(그 시각에 멈춘 화면, 사진용) · ?model=<glb> · ?ui=0(단추 숨김) · ?stats=1(뚫음·미끄러짐 표시)
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createCat, CatAction } from '../../src/cat/cat';
import { makeTimeline, Layout } from './catClips';
import { buildRoom, createCup, Box } from './catRoom';
import { createProbe } from './catProbe';

const q = new URLSearchParams(location.search);
const M = 0.30; // 모델 1 단위 = 0.30 m (청년 고양이 실제 크기)
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf3eee4);
const camera = new THREE.PerspectiveCamera(32, 1, 0.02, 50);
scene.add(new THREE.HemisphereLight(0xfff6e8, 0xa08a6c, 1.3));
const sun = new THREE.DirectionalLight(0xffffff, 2.4);
sun.position.set(2.0, 3.2, -1.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 8 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.01;
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0xffe2c0, 0.9); rim.position.set(-2, 1.5, 2.5); scene.add(rim);

// ---- 배치(m) ----
const H = Number(q.get('h') ?? 0.75);
const table: Box = { x0: -0.4, x1: 0.6, z0: -0.1, z1: 0.6, h: H };
const CUP_LOCAL = new THREE.Vector3(0.42 * M, 0, 0.60 * M); // clips_house.py paw_swipe 의 CUP(모델 (0.42, -0.60))
const rootX = table.x1 - 0.06 - CUP_LOCAL.x;
const landZ = table.z0 + 0.18;
buildRoom(scene, table);
const cup = createCup(scene, table);
const cupHome = new THREE.Vector3(rootX + CUP_LOCAL.x, H, landZ + CUP_LOCAL.z);

const cat = await createCat({ url: q.get('model') ?? '/models/cat-adult.glb', length: 1 });
const kUnit = cat.speedOf('walk') / (0.60 / (22 / 30)); // length=1 일 때 모델 1 단위의 길이
cat.setScale(M / kUnit);
cat.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
scene.add(cat.root);
cat.setLookTarget(null);

const L: Layout = { H, clear: Number(q.get('clear') ?? 0.07), x: rootX, startZ: landZ - 0.7 - 0.75, takeoffZ: landZ - 0.7, landZ, walkSpeed: cat.speedOf('walk') };
const TL = makeTimeline(L);
const USED: CatAction[] = ['walk', 'idle', 'jump_takeoff', 'jump_air', 'jump_land', 'paw_swipe'];
const acts = new Map<CatAction, THREE.AnimationAction>();
for (const a of USED) {
  const act = cat.actionOf?.(a);
  if (!act) { console.warn('[catmove] 동작 없음', a); continue; }
  act.stopFading(); act.play(); act.paused = true; act.setEffectiveWeight(0);
  acts.set(a, act);
}
const bones = new Map<string, THREE.Bone>();
cat.root.traverse((o) => { if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone); });
const probe = createProbe(bones, table, M);

// ---- 구간·속도 ----
let speed = Number(q.get('speed') ?? 1);
let paused = false;
const part = q.get('part') ?? 'all';
function range(): [number, number] {
  if (part === 'jump') return [TL.startOf('걷기') + Math.max(0, TL.startOf('멈춤') - 1.2), TL.startOf('살핌') + 0.6];
  if (part === 'swipe') return [TL.startOf('살핌'), TL.total];
  return [0, TL.total];
}
let seqT = 0;
/** GLB 안 동작 시간은 Blender 기본 초당 24프레임으로 저장돼 있다(프레임 f → (f+1)/24 초, export.py).
 *  동작은 초당 30프레임으로 설계했으므로 설계 시간 t(초) → 프레임 t*30 → GLB 시간으로 바꿔 넣는다. 반복 동작은 프레임 수로 돌림 */
function glbTime(a: CatAction, t: number, dur: number) {
  let f = t * 30;
  if (a === 'walk' || a === 'idle') f %= Math.round(dur * 24) - 1;
  return Math.min((f + 1) / 24, dur - 1e-4);
}
const paw = new THREE.Vector3(), pawBase = new THREE.Vector3();
function applyFrame(t: number, dt: number) {
  const f = TL.at(t);
  cat.root.position.copy(f.root);
  for (const act of acts.values()) act.setEffectiveWeight(0);
  for (const p of f.poses) {
    const act = acts.get(p.a); if (!act) continue;
    act.time = glbTime(p.a, p.t, act.getClip().duration);
    act.setEffectiveWeight(act.getEffectiveWeight() + p.w);
  }
  cat.update(dt);
  cat.root.updateMatrixWorld(true);
  // 앞발 끝 공: 왼앞발 발가락 뼈 머리에서 손등 방향으로 조금
  const toe = bones.get('ftoe_L'), pw = bones.get('paw_L');
  if (toe && pw && f.phase === '쳐내기') {
    toe.getWorldPosition(paw); pw.getWorldPosition(pawBase);
    paw.add(pawBase.sub(paw).multiplyScalar(-0.35));
    cup.push(paw, 0.014, dt);
  }
  cup.update(dt);
  probe.check(f.phase, dt, f.local);
  return f;
}
function restart(to: number) {
  seqT = 0; cup.reset(cupHome); probe.reset();
  const step = 1 / 60;
  while (seqT + step < to) { applyFrame(seqT, step); seqT += step; }
  seqT = to;
  last = applyFrame(seqT, step);
}
let last: ReturnType<typeof applyFrame>;

// ---- 카메라 ----
const resizeTarget = document.getElementById('top')!;
function resize() { const r = resizeTarget.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(resizeTarget); resize();
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.minDistance = 0.3; controls.maxDistance = 6;
let view = q.get('view') ?? 'q34';
const midZ = (L.takeoffZ + L.landZ) / 2;
function setView(v: string) {
  view = v;
  const portrait = camera.aspect < 1;
  const d = portrait ? 1.8 : 1;
  if (v === 'side') { camera.position.set(rootX + 3.0 * d, 0.75, midZ - 0.05); controls.target.set(rootX, 0.62, midZ - 0.05); }
  else if (v === 'front') { camera.position.set(rootX + 0.25, 1.0, landZ + 1.4 * d); controls.target.set(rootX + 0.05, H + 0.1, landZ + 0.1); }
  else if (v === 'swipe') { camera.position.set(rootX + 0.30, H + 0.30, landZ + 1.05); controls.target.set(rootX + 0.12, H + 0.07, landZ + 0.12); }
  else if (portrait) { camera.position.set(rootX + 1.9, 1.75, midZ + 2.6); controls.target.set(rootX - 0.1, 0.55, midZ + 0.05); }
  else { camera.position.set(rootX + 1.75, 1.5, midZ + 1.7); controls.target.set(rootX - 0.05, 0.6, midZ + 0.05); }
  controls.update();
}
setView(view);

// ---- 단추 ----
const bar = document.getElementById('bar')!;
const info = document.getElementById('info')!;
function mk(label: string, on: (b: HTMLButtonElement) => void) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => on(b); bar.appendChild(b); return b; }
const spBtn = mk(speed < 1 ? '0.25배 ✓' : '0.25배', (b) => { speed = speed < 1 ? 1 : 0.25; b.textContent = speed < 1 ? '0.25배 ✓' : '0.25배'; });
void spBtn;
mk('옆', () => setView('side')); mk('3/4', () => setView('q34')); mk('앞발', () => setView('swipe')); mk('따라가기', () => setView('follow'));
mk('멈춤/계속', () => { paused = !paused; });
mk('처음부터', () => restart(range()[0]));
if (q.get('ui') === '0') bar.style.display = 'none';

const freeze = q.get('freeze');
restart(freeze ? Number(freeze) : range()[0]);
if (freeze) paused = true;
const timer = new THREE.Timer();
const follow = new THREE.Vector3();
(window as unknown as { __lab: unknown }).__lab = {
  probe: () => probe.report(), timeline: TL.segs, fly: TL.fly,
  set: (t: number) => { restart(t); paused = true; }, play: () => { paused = false; }, view: setView,
};
renderer.setAnimationLoop(() => {
  timer.update();
  const real = Math.min(timer.getDelta(), 0.05);
  const dt = paused ? 0 : real * speed;
  if (!paused) {
    seqT += dt;
    const [a, b] = range();
    if (seqT >= b) restart(a);
  }
  const f = paused ? last : (last = applyFrame(seqT, dt));
  if (view === 'sidecat') { // 비교 사진용: 고양이 옆에 붙어 따라가는 고정 거리 카메라
    camera.position.set(f.root.x + 1.7, f.root.y + 0.3, f.root.z + 0.05);
    controls.target.set(f.root.x, f.root.y + 0.25, f.root.z + 0.05);
  } else if (view === 'follow') {
    follow.copy(f.root).add(new THREE.Vector3(0, 0.15, 0.05));
    controls.target.lerp(follow, Math.min(1, real * 3));
  }
  controls.update();
  info.textContent = `${f.phase} · ${speed < 1 ? '0.25배 느리게' : '보통 속도'} · ${H.toFixed(2)}m` + (q.has('stats') ? ' · ' + probe.line() : '');
  renderer.render(scene, camera);
});

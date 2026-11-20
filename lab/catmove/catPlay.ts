// 집고양이 놀이 모드(lab/catmove.html?play=1): 내가 고양이가 되어 WASD·조이스틱으로 돌아다니고, 가구 위로 뛰고, 앞발로 물건을 친다.
// 이 파일 = 시험 방(catPlayRoom) + 빛 + 고양이 조작 묶음(catPlayer.ts, 방과 따로라 다른 방에 그대로 붙임).
// 계산은 shared/houseMove.ts(조작)·houseJump.ts(점프 자리)·houseWorld.ts(방 모양), 숫자 shared/rules/house.ts.
// 주소 값: ?stats=1(점검 숫자) · ?at=x,z,각도 · ?cam=거리 · ?ui=0 · ?device=touch
// 시험 도구(tools/catplay-test.mjs)는 window.__play 로 고정 걸음을 돌린다.
import * as THREE from 'three';
import { HR } from '../../shared/houseScale';
import { planJump } from '../../shared/houseJump';
import type { MoveInput } from '../../shared/houseMove';
import { playWorld, buildPlayRoom, PLAY_PROPS } from './catPlayRoom';
import { createProps } from './catProps';
import { createCatPlayer, STEP } from './catPlayer';

const q = new URLSearchParams(location.search);
document.getElementById('bar')?.remove();
document.getElementById('ref')?.remove();

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf2e8d8);
const camera = new THREE.PerspectiveCamera(55, 1, 0.03, 30);
scene.add(new THREE.HemisphereLight(0xfff4e2, 0x9a8466, 1.25));
const sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -1.2, right: 1.2, top: 1.2, bottom: -1.2, near: 0.3, far: 8 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.012;
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0xffe0bd, 0.6); fill.position.set(-2, 1.6, 2.5); scene.add(fill);

const world = playWorld();
buildPlayRoom(scene, world);
let player: Awaited<ReturnType<typeof createCatPlayer>> | null = null;
const props = createProps(scene, world, (kind, v, at) => player?.noiseProp(kind, v, at));
for (const [id, kind, x, z, yaw] of PLAY_PROPS) props.add(id, kind, x, z, yaw);

const at = (q.get('at') ?? '0,0.9,180').split(',').map(Number);
const touchUi = matchMedia('(pointer: coarse)').matches || q.get('device') === 'touch';
const p = await createCatPlayer({ scene, camera, canvas, world, props, start: { x: at[0], z: at[1], yawDeg: at[2] ?? 180 }, model: q.get('model') ?? undefined, touchUi });
player = p;
if (q.has('cam')) p.cam.zoom(Number(q.get('cam')) / HR.cam.dist);
p.onNoise((pos, loud, what) => { if (q.has('stats')) lastNoise = `${what} ${loud.toFixed(2)} @${pos.x.toFixed(1)},${pos.z.toFixed(1)}`; });
let lastNoise = '';

// ---- 화면 크기·글자 ----
const top = document.getElementById('top')!;
function resize() {
  const r = top.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / r.height;
  camera.fov = camera.aspect < 1 ? HR.cam.fovTall : HR.cam.fov;
  camera.near = HR.cam.near;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(top); resize();
const info = document.getElementById('info')!;
if (q.get('ui') === '0') {
  info.style.display = 'none';
  for (const sel of ['.cp-btns', '.cp-hint']) document.querySelector<HTMLElement>(sel)?.style.setProperty('display', 'none');
}
const resetBtn = document.createElement('button');
resetBtn.textContent = '다시 놓기';
resetBtn.style.cssText = 'position:fixed;right:10px;top:10px;z-index:22;font:600 13px system-ui,"Malgun Gothic",sans-serif;padding:7px 11px;border-radius:12px;border:2px solid #4A2A14;background:#FFF6E3;color:#4A2A14';
resetBtn.onclick = () => props.reset();
if (q.get('ui') !== '0') document.body.appendChild(resetBtn);

const timer = new THREE.Timer();
let manual = false; // 시험 도구가 걸음을 돌리는 중
renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.1);
  if (!manual) p.update(dt);
  const s = p.state;
  sun.position.set(s.x + 1.6, s.ground + 3.0, s.z - 1.0); sun.target.position.set(s.x, s.ground, s.z);
  info.textContent = q.has('stats') ? `${s.mode} · ${s.speed.toFixed(2)} m/s · ${p.animNames()}${lastNoise ? ' · 소리 ' + lastNoise : ''}` : '';
  renderer.render(scene, camera);
});

// ---- 시험 도구용 ----
const view = () => { const s = p.state; return { mode: s.mode, x: s.x, y: s.y, z: s.z, yaw: s.yaw * 180 / Math.PI, speed: s.speed, ground: s.ground, jump: s.jump && { kind: s.jump.kind, x1: s.jump.x1, y1: s.jump.y1, z1: s.jump.z1 } }; };
(window as unknown as { __play: unknown }).__play = {
  reset: (x: number, z: number, yawDeg: number, ground = 0) => { manual = true; props.reset(); p.reset(x, z, yawDeg, ground); },
  /** 같은 입력으로 n 걸음(1/60초씩). 세상 방향 {mx, mz, run, jump, paw} */
  sim(n: number, inp: Partial<MoveInput> = {}) { manual = true; p.sim(n, inp); return view(); },
  report: () => p.meter.report(), raw: () => p.meter.raw(), meterReset: () => p.meter.reset(),
  prop: (id: string) => { const o = props.byId(id); return o && { x: o.pos.x, y: o.pos.y, z: o.pos.z, resting: o.resting }; },
  live: () => { manual = false; },
  script: (list: (Partial<MoveInput> & { n: number })[]) => { manual = false; p.script(list); },
  scriptLeft: () => p.scriptLeft(),
  state: () => p.state,
  plan: () => { const s = p.state; return planJump(world, s.x, s.ground, s.z, s.yaw, 0); },
  step: STEP,
};

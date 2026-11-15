// 광산 시험장: 밖에서 입구 → 갱도 내리막 → 방 1(돌·구리) → 방 2(금) → 방 3(다이아)까지 걸어 들어가 본다.
// PC: WASD 이동, 마우스 끌기·Q/E 시점, 휠 확대, F = 가장 가까운 광석 숨기기(3초 뒤 다시 나타남).
// 주소: ?auto=1(앞으로 자동 걷기) &at=x,z(시작 자리) &yaw=도(카메라 방향, 0 = 굴 안쪽) &zoom=7 &cam=over(비스듬히 위에서, cp·ct 로 바꿈) &cam=top(바로 위에서 세 방 전체)
//   &xray=1(바깥 산 숨김) &pl=0(굴 안 점 조명 끄기 = 게임과 같음) &clean=1
// 방 가운데(로컬): 방 1 z -46 · 방 2 -72 · 방 3 -98 (shared/mineShape.ts)
import * as THREE from 'three';
import { createMiner } from '../src/miner/miner';
import { createJoystick } from '../src/ui/joystick';
import { buildMine, FOOTPRINT } from '../src/world/mine/index';

const q = new URLSearchParams(location.search);
const MINER_H = 1.4, MS = MINER_H / 0.35, SPEED = 7;

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfe3f2);
scene.fog = new THREE.Fog(0xbfe3f2, 90, 240);
if (q.has('clean')) document.body.classList.add('clean');
const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 400);
const hemi = new THREE.HemisphereLight(0xfff6e8, 0x8a9a6a, 1.5);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(18, 40, 30);
scene.add(hemi, sun);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// 바깥 땅(시험용)
// 바깥 땅(시험용): 산 둘레만큼 구멍(FOOTPRINT)을 낸다
const gs = new THREE.Shape([new THREE.Vector2(-100, -120), new THREE.Vector2(100, -120), new THREE.Vector2(100, 200), new THREE.Vector2(-100, 200)]); // z 120 ~ -200(산 뒤 방 3 까지)
gs.holes.push(new THREE.Path(FOOTPRINT.map(([x, z]) => new THREE.Vector2(x, -z))));
const ground = new THREE.Mesh(new THREE.ShapeGeometry(gs).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9cc46a, roughness: 1 }));
scene.add(ground);

const t0 = performance.now();
const mine = buildMine({ pointLights: q.get('pl') !== '0' });
const buildMs = performance.now() - t0;
scene.add(mine.group);
const outside = mine.group.getObjectByName('mine-outside')!;
for (const n of ['mine-inner', 'mine-outside', 'mine-halo']) console.log(n, (mine.group.getObjectByName(n) as THREE.Mesh).geometry.attributes.position.count / 3);
if (q.has('xray')) outside.visible = false;

// 나
// 광부가 다른 작업 중에 깨져 있으면 노란 알약 모양으로 대신한다(광산 확인용)
function stand() {
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.7, 4, 10), new THREE.MeshStandardMaterial({ color: 0xf0b030 }));
  body.position.y = 0.65; root.add(body); root.scale.setScalar(1 / MS);
  return { root, swing: (f?: () => void) => f?.(), setWalk: (_v: number) => {}, update: (_d: number) => {} };
}
let me: Pick<ReturnType<typeof createMiner>, 'root' | 'swing' | 'setWalk' | 'update'>;
try { me = createMiner(0xf0b030); } catch (e) { console.warn('광부 대신 알약', e); me = stand(); }
me.root.scale.setScalar(MS);
scene.add(me.root);
const pos = new THREE.Vector3(0, 0, 12);
if (q.get('at')) { const [ax, az] = q.get('at')!.split(',').map(Number); pos.set(ax, 0, az); }
let yaw = ((Number(q.get('yaw') ?? 0)) * Math.PI) / 180;
me.root.rotation.y = yaw + Math.PI;
let zoom = Number(q.get('zoom') ?? 7);

// 입력
const keys = new Set<string>();
addEventListener('keydown', (e) => { keys.add(e.code); if (e.code === 'KeyF') hitNearest(); });
addEventListener('keyup', (e) => keys.delete(e.code));
const joy = createJoystick(document.getElementById('ui')!);
let joyV = { x: 0, y: 0 }, joyId = -1;
const drag = new Map<number, { x: number; y: number }>();
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' && e.clientX < innerWidth / 2 && joyId < 0) { joyId = e.pointerId; joy.show(e.clientX, e.clientY); return; }
  drag.set(e.pointerId, { x: e.clientX, y: e.clientY });
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId === joyId) { joyV = joy.move(e.clientX, e.clientY); return; }
  const prev = drag.get(e.pointerId);
  if (!prev || (e.pointerType === 'mouse' && e.buttons === 0)) return;
  yaw -= (e.clientX - prev.x) * 0.006;
  drag.set(e.pointerId, { x: e.clientX, y: e.clientY });
});
const up = (e: PointerEvent) => { drag.delete(e.pointerId); if (e.pointerId === joyId) { joyId = -1; joyV = { x: 0, y: 0 }; joy.hide(); } };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
addEventListener('wheel', (e) => { zoom = THREE.MathUtils.clamp(zoom * (1 + e.deltaY * 0.001), 3, 40); }, { passive: true });

// 광석 숨기기 시험
const hidden = new Map<number, number>();
function hitNearest() {
  let best = -1, bd = 3;
  mine.oreSpots.forEach((s, i) => { const d = Math.hypot(s.pos.x - pos.x, s.pos.z - pos.z); if (d < bd && !hidden.has(i)) { bd = d; best = i; } });
  if (best < 0) return;
  me.swing(() => { mine.ores.setVisible(best, false); hidden.set(best, 3); });
}

const hud = document.getElementById('hud')!;
const OVER = q.get('cam') === 'over', TOP = q.get('cam') === 'top';
const clock = new THREE.Clock();
let frames = 0, fpsT = 0, fps = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  let mx = joyV.x, mz = -joyV.y;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
  if (q.has('auto')) mz = -1; // 자동 걷기(시험·영상용): 카메라 쪽 앞으로
  const ml = Math.hypot(mx, mz);
  if (ml > 0.01) {
    const k = Math.min(ml, 1) / ml, c = Math.cos(yaw), sn = Math.sin(yaw);
    const wx = mx * c + mz * sn, wz = -mx * sn + mz * c;
    pos.x += wx * k * SPEED * dt; pos.z += wz * k * SPEED * dt;
    me.root.rotation.y = Math.atan2(wx, wz);
  }
  me.setWalk(ml > 0.01 ? 1.3 * Math.min(ml, 1) : 0);
  mine.clampInside(pos, 0.5);
  for (const b of mine.blockers) {
    const dx = pos.x - b.x, dz = pos.z - b.z, d = Math.hypot(dx, dz), r = b.r + 0.5;
    if (d < r && d > 1e-4) { pos.x = b.x + (dx / d) * r; pos.z = b.z + (dz / d) * r; }
  }
  me.root.position.copy(pos).setY(mine.groundY(pos.x, pos.z) ?? 0);
  me.update(dt);
  for (const [i, t] of hidden) { const nt = t - dt; if (nt <= 0) { hidden.delete(i); mine.ores.setVisible(i, true); } else hidden.set(i, nt); }

  if (keys.has('KeyQ')) yaw += dt * 1.8;
  if (keys.has('KeyE')) yaw -= dt * 1.8;
  if (TOP) {
    camera.position.set(0, 128, -66); camera.up.set(0, 0, -1); camera.lookAt(0, -7, -67);
  } else if (OVER) {
    const [cx, cy, cz] = (q.get('cp') ?? '34,46,22').split(',').map(Number);
    const [tx, ty, tz] = (q.get('ct') ?? '0,-6,-30').split(',').map(Number);
    camera.position.set(cx, cy, cz); camera.lookAt(tx, ty, tz);
  } else {
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const head = me.root.position.clone().setY(me.root.position.y + MINER_H * 0.9);
    camera.position.copy(head).addScaledVector(fwd, -zoom).setY(head.y + 0.9 + zoom * 0.32);
    mine.fitCamera(head, camera.position);
    camera.lookAt(head.clone().addScaledVector(fwd, 4).setY(head.y + 0.6));
  }
  // 굴 안에서는 해·하늘빛을 줄여 광부도 굴빛에 맞춘다
  const inside = mine.inside(pos.x, pos.z) && pos.z < -4;
  const dim = THREE.MathUtils.damp(hemi.intensity, inside ? 0.45 : 1.5, 3, dt);
  hemi.intensity = dim; sun.intensity = (dim / 1.5) * 2.2;

  renderer.render(scene, camera);
  frames++; fpsT += dt; if (fpsT > 0.5) { fps = Math.round(frames / fpsT); frames = 0; fpsT = 0; }
  const info = renderer.info.render;
  hud.innerHTML = `광산 삼각형 <b>${mine.stats.tris}</b> · 광산 그리기 <b>${mine.stats.drawCalls}</b> · 화면 전체 그리기 ${info.calls} · ${fps}fps · 만드는 데 ${Math.round(buildMs)}ms<br>` +
    `자리 ${pos.x.toFixed(1)}, ${pos.z.toFixed(1)} · 바닥 ${(mine.groundY(pos.x, pos.z) ?? 0).toFixed(1)}m · ${mine.inside(pos.x, pos.z) ? '굴 안' : '밖'}`;
});

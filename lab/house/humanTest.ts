// 집사 시험장(lab/human.html): 같은 거실(houseRoom·houseLight 읽기만) + 집사 + 가짜 고양이·물건으로 모든 상태 시험.
// 조작: WASD/화살표 고양이(Shift 뛰기) · H 숨기 · U 높은 곳 · P 물건 쏟기 · N 고양이 자리에서 소리 · 바닥 클릭 = 그 자리 소리(Shift+클릭 = 큰 소리)
//       G 항복 · E 저녁 마무리 · F 도망(엔딩) · [ ] 고양이 단계 · T 아빠를 내가 조작(IJKL 이동 · ; 빠르게 · M 잡기 · , 줍기)
//       C 시점(따라가기·방 전체) · V 시야 부채꼴 · 1~5 일과 바로 하기 · 0 시간 멈춤
// 주소 값: ?scene=sit|window|water|tv|walk|hear|chase|grab|cleanup|peek|mess|trip|safety|giveup|evening|seat|grow|flee (&stage=0..3 고양이 단계) (그 장면으로 빨리 감기) · &t=초 · &cam=follow|room|side|front · &ui=0 · &bot=flee
import * as THREE from 'three';
import { loadRoom, type HouseMeta } from './houseRoom';
import { captureProbe, applyEnv, makeSun } from './houseLight';
import { createViews } from './houseView';
import { createHuman } from './human';
import { createTestWorld } from './humanTestWorld';
import { HOUSE_HUMAN as H } from '../../shared/rules/house';
import { urlNum } from '../../shared/urlNum';

const q = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const hud = document.getElementById('hud')!;
if (q.get('ui') === '0') document.body.classList.add('clean');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.NeutralToneMapping;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.03, 300);

async function main() {
  const meta: HouseMeta = await (await fetch('/models/house-meta.json')).json();
  renderer.toneMappingExposure = Math.pow(2, meta.exposure);
  const room = await loadRoom(meta);
  scene.add(room.group);
  const pMid = captureProbe(renderer, scene, new THREE.Vector3(-0.2, 0.6, 0.2), 256);
  const pBody = captureProbe(renderer, scene, new THREE.Vector3(0.3, 1.0, 0.3));
  room.setEnv(pMid.cube);
  for (const m of room.dyn) applyEnv(m, pBody.env);
  makeSun(meta, scene);
  for (const o of room.outside) o.visible = true;

  const tw = createTestWorld(scene);
  applyEnv(tw.cat, pBody.env);
  for (const p of tw.props) applyEnv(p.mesh, pBody.env);
  const human = await createHuman(scene, room, tw.world, { env: pBody.env });
  applyEnv(human.root, pBody.env);

  // 시야 부채꼴(바닥)
  const fan = new THREE.Mesh(new THREE.CircleGeometry(1, 32, -1, 2), new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
  fan.rotation.x = -Math.PI / 2; fan.position.y = 0.008; fan.renderOrder = 2;
  const fanG = new THREE.Group(); fanG.add(fan); scene.add(fanG);
  fanG.visible = q.get('fan') !== '0';

  const views = createViews(meta, camera, canvas);
  let cam = q.get('cam') ?? 'follow';
  const camFixed = cam !== 'follow' && cam !== 'room';
  if (camFixed) cam = 'fixed';
  resize();
  views.go('room', true);
  const follow = new THREE.Vector3().copy(human.root.position).setY(1.0);

  // 클릭 = 소리
  const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let down = { x: 0, y: 0 };
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return; // 끌기(시점 돌리기)는 소리 아님
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const p = ray.ray.intersectPlane(floor, new THREE.Vector3());
    if (p) tw.noise(p, e.shiftKey ? 1.0 : 0.6);
  });
  let paused = q.get('freeze') === '1';
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyN') tw.noise(tw.cat.position.clone(), 0.8);
    if (e.code === 'KeyC') cam = cam === 'follow' ? 'room' : 'follow';
    if (e.code === 'KeyV') fanG.visible = !fanG.visible;
    if (e.code === 'Digit0') paused = !paused;
    if (e.code === 'KeyG') human.giveUp();
    if (e.code === 'KeyF') human.flee();
    if (e.code === 'KeyE') human.eveningCuddle(tw.cat.position.clone());
    if (e.code === 'KeyT') human.setDriver(human.driver() === 'ai' ? 'player' : 'ai');
    if (e.code === 'KeyM') human.input.grab = true;
    if (e.code === 'Comma') human.input.pick = true;
    const n = Number(e.key);
    if (n >= 1 && n <= 5) human.brain.forceRoutine([0, 1, 2, 4, 3][n - 1]);
  });
  // 아빠 조작(2인용 준비 시험): IJKL = 카메라 기준 앞·왼·뒤·오른, ; = 빠르게
  const dadKeys = new Set<string>();
  addEventListener('keydown', (e) => dadKeys.add(e.code));
  addEventListener('keyup', (e) => dadKeys.delete(e.code));
  const dadInput = () => {
    const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize();
    const r = new THREE.Vector3(-f.z, 0, f.x), v = new THREE.Vector3();
    if (dadKeys.has('KeyI')) v.add(f);
    if (dadKeys.has('KeyK')) v.sub(f);
    if (dadKeys.has('KeyL')) v.add(r);
    if (dadKeys.has('KeyJ')) v.sub(r);
    if (v.lengthSq() > 0) v.normalize();
    human.input.x = v.x; human.input.z = v.z; human.input.run = dadKeys.has('Semicolon');
  };
  // 폰 단추
  const bar = document.getElementById('bar')!;
  const btn = (label: string, fn: () => void) => { const b = document.createElement('button'); b.textContent = label; b.onclick = fn; bar.appendChild(b); };
  btn('소리', () => tw.noise(tw.cat.position.clone(), 0.8));
  btn('숨기', () => tw.setHidden(!tw.isHidden()));
  btn('물건 쏟기', () => tw.spill());
  btn('시점', () => { cam = cam === 'follow' ? 'room' : 'follow'; });

  // 장면 빨리 감기(사진용)
  let bot: ((out: THREE.Vector3) => number) | undefined;
  const scene0 = q.get('scene');
  const STEP_MAX = 600; // 한 번에 빨리 감는 최대 초(Infinity·NaN 이 와도 끝나게)
  const step = (secs: number, each?: (t: number) => void) => { const n = Number.isFinite(secs) ? Math.min(secs, STEP_MAX) : 0; for (let t = 0; t < n; t += 1 / 30) { each?.(t); tw.update(1 / 30, camera, bot); human.update(1 / 30); } };
  const put = (x: number, z: number) => tw.cat.position.set(x, 0, z);
  const fwd = urlNum(q, 't', 0, 0, 60); // 장면 빨리 감기 초(0 = 장면 기본값)
  if (scene0) {
    put(2.3, 2.1); tw.setHidden(true); // 기본: 고양이는 안 보이는 구석에
    const R: Record<string, number> = { sit: 0, window: 1, water: 2, tv: 4 };
    if (scene0 in R) { human.brain.forceRoutine(R[scene0]); step(fwd || 9); }
    if (scene0 !== 'safety') human.brain.skipCalm();
    if (scene0 === 'walk') { human.brain.forceRoutine(1); step(fwd || 1.5); }
    if (scene0 === 'hear') { human.brain.forceRoutine(1); step(4); tw.noise(new THREE.Vector3(1.6, 0, -0.9), 0.9); step(fwd || 0.4); }
    if (scene0 === 'chase' || scene0 === 'grab' || scene0 === 'peek') {
      human.brain.forceRoutine(1); step(1.5);
      { const y = human.root.rotation.y; put(human.root.position.x + Math.sin(y) * 1.9 + Math.cos(y) * 0.3, human.root.position.z + Math.cos(y) * 1.9 - Math.sin(y) * 0.3); } tw.setHidden(false);
      if (scene0 === 'chase') bot = (o) => { o.set(tw.cat.position.x - human.root.position.x, 0, tw.cat.position.z - human.root.position.z); o.x += 0.6; return 0.7; };
      if (scene0 === 'peek') { step(2.4); put(0.3, 1.25); tw.setHidden(true); }
      step(fwd || 1.0);
    }
    if (scene0 === 'mess') { human.brain.forceRoutine(1); step(3); tw.spill2(); tw.noise(new THREE.Vector3(-1.1, 0, 1.3), 1.0); step(fwd || 8); }
    if (scene0 === 'safety') { human.brain.skipCalm(); human.brain.forceRoutine(1); step(1.0); put(-0.45, -2.15); tw.setHigh(true); tw.setHidden(false); step(fwd || 6); }
    if (scene0 === 'giveup') { human.brain.forceRoutine(4); step(2); human.giveUp(); step(fwd || 8); }
    if (scene0 === 'evening') { put(-0.5, 0.3); tw.setHidden(false); human.brain.forceRoutine(4); step(1); human.eveningCuddle(tw.cat.position.clone()); step(fwd || 12); }
    if (scene0 === 'grow') { human.brain.forceRoutine(1); step(1.5); { const y = human.root.rotation.y; put(human.root.position.x + Math.sin(y) * 1.8, human.root.position.z + Math.cos(y) * 1.8); } tw.setHidden(false); step(0.3); tw.setStage(tw.stage() + 2); step(fwd || 0.4); }
    if (scene0 === 'flee') { human.brain.forceRoutine(4); step(2); human.flee(); step(fwd || 6); }
    if (scene0 === 'seat') { human.brain.forceRoutine(0); step(fwd || 9); }
    if (scene0 === 'trip') { human.brain.forceRoutine(4); step(0.5); tw.dropAt('ball', 0.55, -0.4); step(fwd || 3); }
    if (scene0 === 'cleanup') { human.brain.forceRoutine(1); step(3); tw.spill(); tw.noise(new THREE.Vector3(-1.1, 0, 1.3), 1.0); step(fwd || 6); }
  }
  if (q.get('bot') === 'flee') bot = (o) => {
    const dx = tw.cat.position.x - human.root.position.x, dz = tw.cat.position.z - human.root.position.z, d = Math.hypot(dx, dz);
    if (d > 2.6) return 0;
    o.set(dx, 0, dz).normalize(); o.x += Math.sin(performance.now() / 900) * 0.8;
    return d < 1.4 ? 1.15 : 0.6;
  };

  const timer = new THREE.Timer();
  let frames = 0, fpsT = 0, fps = 0;
  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = paused ? 0 : Math.min(timer.getDelta(), 0.05);
    tw.update(dt, camera, bot);
    dadInput();
    human.update(dt);
    // 시야 부채꼴: 머리 방향 · 각 · 거리, 보고 있으면 노랗게
    const hd = human.body.headDir(new THREE.Vector3());
    const ph = human.brain.onPhone();
    const fov = (ph ? H.sight.phoneFov : H.sight.fov) * Math.PI / 180;
    fan.geometry.dispose();
    fan.geometry = new THREE.CircleGeometry(H.sight.range * 0.5, 24, Math.PI / 2 - fov / 2, fov);
    fanG.position.set(human.root.position.x, 0, human.root.position.z);
    fanG.rotation.y = Math.atan2(hd.x, hd.z) - Math.PI / 2;
    (fan.material as THREE.MeshBasicMaterial).color.set(human.brain.seen() ? '#ffb347' : '#fff3c4');
    if (cam === 'follow') {
      follow.lerp(human.root.position.clone().setY(0.95), 1 - Math.exp(-dt * 3));
      const d = follow.clone().sub(views.controls.target);
      views.controls.target.add(d); camera.position.add(d);
      if (camera.position.distanceTo(follow) > 4.2) camera.position.lerp(follow, 0.02);
    }
    views.update(dt);
    renderer.render(scene, camera);
    frames++; fpsT += dt;
    if (fpsT > 0.5) { fps = frames / fpsT; frames = 0; fpsT = 0; }
    if (q.get('ui') !== '0') {
      const s = human.body.slipMeter.read();
      hud.textContent = `상태 ${human.mood()} · ${human.brain.stepName()} · 봄 ${human.brain.seeMeter().toFixed(2)} · 잡힘 ${tw.caught()} · 포기 ${tw.gaveUp()}\n` +
        `삼각형 ${renderer.info.render.triangles} · 그리기 ${renderer.info.render.calls} · ${fps.toFixed(0)}fps · 발 미끄러짐 평균 ${s.cmps.toFixed(1)} · 가운데값 ${s.median.toFixed(1)}cm/s(${s.time.toFixed(1)}s)`;
    }
  });
  human.body.slipMeter.start();
  if (cam === 'room') views.go('room', true);
  else placeCam(q.get('cam')!);
  function placeCam(c: string) {
    const p = human.root.position, y = human.root.rotation.y;
    if (c === 'auto') {
      // 방 가운데 쪽에서 집사를 봄(벽 뚫지 않게 방 안으로)
      const dir = new THREE.Vector3(0.3 - p.x, 0, 0.2 - p.z);
      if (dir.length() < 0.5) dir.set(Math.sin(y), 0, Math.cos(y));
      dir.normalize();
      camera.position.set(THREE.MathUtils.clamp(p.x + dir.x * 2.4, -2.5, 2.5), 1.35, THREE.MathUtils.clamp(p.z + dir.z * 2.4, -2.2, 2.2));
      views.controls.target.copy(p).setY(0.8);
      follow.copy(views.controls.target);
      camera.fov = 55; camera.updateProjectionMatrix();
      return;
    }
    const f = new THREE.Vector3(Math.sin(y), 0, Math.cos(y)), s = new THREE.Vector3(Math.cos(y), 0, -Math.sin(y));
    const at = c === 'cat' ? f.clone().multiplyScalar(2.1).addScaledVector(s, 0.5) : c === 'close' ? f.clone().multiplyScalar(1.5).addScaledVector(s, 0.5) : c === 'front' ? f.clone().multiplyScalar(2.2).addScaledVector(s, 0.6) : c === 'side' ? s.clone().multiplyScalar(2.3) : f.clone().multiplyScalar(-1.6).addScaledVector(s, 1.4);
    camera.position.copy(p).add(at).setY(c === 'side' ? 0.9 : c === 'close' ? 1.25 : c === 'cat' ? 0.45 : 1.6);
    views.controls.target.copy(p).setY(c === 'cat' ? 0.95 : 0.85);
    follow.copy(views.controls.target);
    camera.fov = 50; camera.updateProjectionMatrix();
  }
  /** 시험: secs 동안 빨리 돌리며 0.5초마다 상태 기록 */
  const trace = (secs: number) => { const out: string[] = []; let k = 0; step(secs, (t) => { if (k++ % 15 === 0) { const p = human.root.position; out.push(`${t.toFixed(1)} ${human.mood()}/${human.brain.stepName()} (${p.x.toFixed(2)},${p.z.toFixed(2)}) v${human.brain.mover.v.toFixed(2)} see${human.brain.seeMeter().toFixed(2)}`); } }); return out.join(String.fromCharCode(10)); };
  (window as unknown as { __human: unknown }).__human = { human, tw, placeCam, views, trace, step };
  addEventListener('resize', () => { resize(); views.resize(); });
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

main().catch((e) => { hud.textContent = '불러오기 실패: ' + e.message; console.error(e); });

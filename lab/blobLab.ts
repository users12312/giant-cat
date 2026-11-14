// 말랑이(새 광부 후보) 시험장: 옛 꼬마 광부와 나란히 비교. 게임에는 아직 안 들어감.
// 주소: /lab/blob.html?view=sheet(기본: 앞·뒤, 두 팀·두 옷) | acts(동작 8칸) | close(한 명 크게) | game(게임 카메라 거리) | plaza(진짜 마을 광장, &soft=1 과 함께)
//  &act=idle|walk|run|stop|swing|hop|toss(close·game) &team=0|1 &outfit=miner|butler &k=0~1(그 순간 멈춤) &freeze=1(acts 를 대표 순간에 멈춤)
//  &grain=0(결 끄기) &hour=15 &bar=0  · 키: 1~7 동작, T 팀, O 옷
import * as THREE from 'three';
import { createMiner, type Miner } from '../src/miner/miner';
import { createBlob, blobGeos, type Blob } from '../src/miner/blob';
import { applyLook, SUN_OFFSET } from './mapLook';
import { RULES } from '../shared/rules';
import { buildWorld } from './mapWorld';
import { createSky } from './mapSky';

const q = new URLSearchParams(location.search);
const TEAM = [0xf08a3c, 0x4c8fe0]; // 시험용 팀 색(주황·파랑). 게임 값은 rules.duel.teamHat
const OLD_HAT = RULES.duel.teamHat;
const MS = 1.4 / RULES.miner.height; // 게임 광부 키 1.4m (mapLab MINER_H)
type Act = 'idle' | 'walk' | 'run' | 'stop' | 'swing' | 'hop' | 'toss';
const ACTS: Act[] = ['idle', 'walk', 'run', 'stop', 'swing', 'hop', 'toss'];
const ACT_KO: Record<Act, string> = { idle: '대기', walk: '걷기', run: '달리기', stop: '멈춤 출렁', swing: '곡괭이질', hop: '깡충', toss: '던지기' };
const DUR: Record<Act, number> = { idle: 1, walk: 1, run: 1, stop: 2.4, swing: 0.27, hop: 0.62, toss: 0.55 };

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
const hemi = new THREE.HemisphereLight(0xfff6e8, 0x8a9a6a, 1.5); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.2); scene.add(sun, sun.target);
applyLook(renderer, scene, hemi, sun, false);
const view = q.get('view') ?? 'sheet';
const GREY = view === 'sheet' || view === 'acts' || view === 'close' || view === 'strip';
if (GREY) { scene.background = new THREE.Color(0xc4c4cb); scene.fog = null; }
const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 500);

// ── 배우: 옛 광부 또는 말랑이 하나 + 하는 동작
interface Actor { m: Miner; blob: boolean; act: Act; t: number; cd: number; label: string; yaw: number; at: THREE.Vector3 }
const actors: Actor[] = [];
function add(blob: boolean, team: number, outfit: 'miner' | 'butler', act: Act, at: THREE.Vector3, yaw: number, label: string, scale = 1) {
  const m: Miner = blob ? createBlob(TEAM[team]) : createMiner(OLD_HAT[team]);
  m.setOutfit(outfit); m.root.position.copy(at); m.root.rotation.y = yaw; m.root.scale.setScalar(scale);
  scene.add(m.root);
  const a: Actor = { m, blob, act, t: 0, cd: 0.4, label, yaw, at: at.clone() };
  actors.push(a); return a;
}
/** 동작 하나를 dt 만큼 진행(주기적으로 휘두르기·깡충·던지기) */
function drive(a: Actor, dt: number) {
  a.t += dt; a.cd -= dt;
  const walk = a.act === 'walk' ? 1 : a.act === 'run' ? RULES.miner.runMultiplier : a.act === 'stop' ? (a.t % 2.4 < 1.2 ? 1.6 : 0) : 0;
  a.m.setWalk(walk);
  if (a.cd <= 0) {
    if (a.act === 'swing') { a.m.swing(); a.cd = 0.62; }
    else if (a.act === 'hop') { a.m.hop(); a.cd = 1.3; }
    else if (a.act === 'toss') { if (a.blob) (a.m as Blob).toss(); else a.m.hop(); a.cd = 1.4; }
    else a.cd = 1;
  }
  a.m.update(dt);
}
/** k(0~1) 순간까지 미리 돌려 두기: 1초 쉬고 → 동작 시작 → 동작 길이 × k */
function preroll(a: Actor, k: number) {
  const act = a.act; a.act = 'idle';
  for (let i = 0; i < 90; i++) drive(a, 1 / 90);
  a.act = act; a.t = 0; a.cd = 0;
  const T = (act === 'walk' || act === 'run' ? 1 : act === 'stop' ? 1.2 : 0) + k * DUR[act] * (act === 'stop' ? 0.5 : 1);
  for (let e = 0; e < T; e += 1 / 240) drive(a, 1 / 240);
}

// ── 칸(가위로 자른 화면 조각): 배우 하나를 카메라 각도·거리로 본다
interface Cell { a: Actor; ang: number; dist: number; h: number; label: string }
const cells: Cell[] = [];
const ground = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: GREY ? 0xd2d2d8 : 0x9cc46a }));
ground.receiveShadow = true;
let frozen = false;
const lbls = document.getElementById('lbls')!;

if (view === 'sheet') {
  // 앞(3/4)·뒤 두 줄: 옛 광부 · 말랑이 주황 광부복 · 주황 정장 · 파랑 광부복 · 파랑 정장
  const list: [boolean, number, 'miner' | 'butler', string][] = [[false, 0, 'miner', '옛 광부'], [true, 0, 'miner', '주황 광부복'], [true, 0, 'butler', '주황 정장'], [true, 1, 'miner', '파랑 광부복'], [true, 1, 'butler', '파랑 정장']];
  list.forEach(([b, t, o, l], i) => {
    const a = add(b, t, o, 'idle', new THREE.Vector3(i * 30, 0, 0), 0, l, MS);
    cells.push({ a, ang: 0.55, dist: 5.0, h: 1.6, label: l });
  });
  list.forEach((_, i) => cells.push({ a: actors[i], ang: Math.PI + 0.5, dist: 5.0, h: 1.8, label: '뒤' }));
  for (const a of actors) preroll(a, 0);
  frozen = q.get('k') !== null;
} else if (view === 'acts') {
  const outfit = q.get('outfit') === 'butler' ? 'butler' : 'miner', team = Number(q.get('team') ?? 0) ? 1 : 0;
  const list: [Act, number, string][] = [['idle', 0, '대기'], ['walk', 0.3, '걷기'], ['run', 0.35, '달리기'], ['stop', 0.12, '멈춤 출렁'], ['swing', 0.45, '곡괭이 예비'], ['swing', 0.66, '곡괭이 내려침'], ['hop', 0.5, '깡충'], ['toss', 0.45, '던지기']];
  list.forEach(([act, k, l], i) => {
    const a = add(true, team, act === 'toss' ? 'butler' : outfit, act, new THREE.Vector3(i * 30, 0, 0), 0, l, MS);
    if (q.get('freeze')) preroll(a, k);
    cells.push({ a, ang: act === 'walk' || act === 'run' || act === 'stop' || act === 'toss' ? 1.15 : 0.6, dist: 5.4, h: 1.7, label: l });
  });
  frozen = !!q.get('freeze');
} else if (view === 'strip') {
  // 한 동작을 8 순간으로 나눠 나란히(필름 띠)
  const act = (q.get('act') ?? 'swing') as Act, team = Number(q.get('team') ?? 0) ? 1 : 0;
  const o = q.get('outfit') === 'butler' || (act === 'toss' && !q.get('outfit')) ? 'butler' : 'miner';
  for (let i = 0; i < 8; i++) {
    const k = (i + 0.5) / 8 * (act === 'stop' ? 1.6 : act === 'swing' ? 1.6 : act === 'walk' || act === 'run' ? 0.5 : 1.3);
    const a = add(true, team, o, act, new THREE.Vector3(i * 30, 0, 0), 0, '', MS);
    preroll(a, k);
    cells.push({ a, ang: Number(q.get('ang') ?? (act === 'swing' ? 1.0 : 1.2)), dist: 5.4, h: 1.7, label: `${ACT_KO[act]} ${k.toFixed(2)}` });
  }
  frozen = true;
} else if (view === 'close') {
  const act = (q.get('act') ?? 'idle') as Act, team = Number(q.get('team') ?? 0) ? 1 : 0;
  const a = add(true, team, q.get('outfit') === 'butler' ? 'butler' : 'miner', act, new THREE.Vector3(), 0, ACT_KO[act], MS);
  for (const g of (q.get('angs') ?? q.get('ang') ?? '0.6').split(',').map(Number)) cells.push({ a, ang: g, dist: 5.2, h: 1.6, label: ACT_KO[act] });
  if (q.get('k') !== null) { preroll(a, Number(q.get('k'))); frozen = true; }
}

// 게임 카메라 거리(따라가기 카메라: 뒤 7m, 높이 0.9+7×0.32, 앞 4m 를 봄)
function gameCam(head: THREE.Vector3, yaw: number, dist = 7) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  cam.fov = 60 * Math.min(1, (innerHeight / innerWidth) > 1 ? 1 : 0.78);
  cam.position.set(head.x - fx * dist, head.y + 0.9 + dist * 0.32, head.z - fz * dist);
  cam.lookAt(head.x + fx * 4, head.y + 0.6, head.z + fz * 4);
}
let headAt = new THREE.Vector3(0, 1.26, 0);
let skyTick: ((dt: number) => void) | null = null;
if (view === 'game') {
  scene.add(ground); ground.scale.setScalar(60);
  const act = (q.get('act') ?? 'idle') as Act, o = q.get('outfit') === 'butler' ? 'butler' : 'miner';
  // 앞줄(내 광부처럼 등을 보임): 옛 광부 · 말랑이. 뒷줄(남의 광부처럼 얼굴을 보임): 두 팀
  add(false, 0, o, act, new THREE.Vector3(-1.0, 0, 0), Math.PI, '옛 광부');
  add(true, 0, o, act, new THREE.Vector3(1.0, 0, 0), Math.PI, '말랑이');
  add(false, 1, o, act, new THREE.Vector3(-2.4, 0, -6), 0.3, '옛 광부 파랑');
  add(true, 1, o, act, new THREE.Vector3(-0.6, 0, -6.5), 0.1, '말랑이 파랑');
  add(true, 0, o === 'miner' ? 'butler' : 'miner', act, new THREE.Vector3(1.4, 0, -6.2), -0.2, '말랑이 주황');
  add(false, 0, o === 'miner' ? 'butler' : 'miner', act, new THREE.Vector3(3.2, 0, -5.8), -0.4, '옛 광부 주황');
  for (const a of actors) a.m.root.scale.setScalar(MS);
} else if (view === 'plaza') {
  buildWorld(scene);
  const sky = createSky(scene, 1, false);
  skyTick = (dt) => sky.update(dt, cam, 1, 2.6, 0, 0, 2.6);
  const [px, pz] = (q.get('at') ?? '0,22').split(',').map(Number);
  headAt = new THREE.Vector3(px, 1.26, pz);
  add(true, 0, 'miner', 'idle', new THREE.Vector3(px, 0, pz), Math.PI, '나');
  add(true, 1, 'butler', 'idle', new THREE.Vector3(px - 2.6, 0, pz - 5.5), 0.5, '파랑 정장');
  add(true, 0, 'miner', 'swing', new THREE.Vector3(px + 3.2, 0, pz - 4.5), -0.6, '주황 광부복');
  add(true, 1, 'miner', 'walk', new THREE.Vector3(px + 1.2, 0, pz - 8.5), 0.2, '파랑 광부복');
  if (q.get('old')) add(false, 0, 'miner', 'idle', new THREE.Vector3(px - 1.6, 0, pz - 1), Math.PI, '옛 광부');
  for (const a of actors) { a.m.root.scale.setScalar(MS); a.m.root.position.y = 0; }
  for (const a of actors) preroll(a, 0.3);
}
// 해·그림자: 그림자 판을 배우들 근처로
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
const sc = sun.shadow.camera as THREE.OrthographicCamera;
function aimSun(c: THREE.Vector3, r: number) {
  sun.target.position.copy(c); sun.position.copy(c).add(SUN_OFFSET);
  sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = 120; sc.updateProjectionMatrix();
}
for (const a of actors) a.m.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.castShadow = q.get('cast') === '1'; });

// ── 단추·정보
const bar = document.getElementById('bar')!, info = document.getElementById('info')!;
if (q.get('bar') === '0') bar.style.display = 'none';
const mk = (label: string, on: () => void) => { const b = document.createElement('button'); b.textContent = label; b.onclick = on; bar.appendChild(b); return b; };
function setAct(act: Act) { for (const a of actors) { a.act = act; a.cd = 0; } frozen = false; }
ACTS.forEach((act, i) => mk(`${i + 1} ${ACT_KO[act]}`, () => setAct(act)));
let teamI = Number(q.get('team') ?? 0) ? 1 : 0;
const flipTeam = () => { teamI ^= 1; for (const a of actors) a.m.setHatColor(a.blob ? TEAM[teamI] : OLD_HAT[teamI]); };
const flipOutfit = () => { for (const a of actors) a.m.setOutfit(a.m.outfit() === 'miner' ? 'butler' : 'miner'); };
mk('T 팀', flipTeam); mk('O 옷', flipOutfit);
addEventListener('keydown', (e) => {
  const n = Number(e.key);
  if (n >= 1 && n <= ACTS.length) setAct(ACTS[n - 1]);
  else if (e.key === 't' || e.key === 'T') flipTeam();
  else if (e.key === 'o' || e.key === 'O') flipOutfit();
});
const G = blobGeos();
info.textContent = `말랑이 삼각형: 광부복 ${G.tris.miner} · 정장 ${G.tris.butler}` + (q.get('soft') === '1' ? ' · soft' : '');

// ── 그리기
const vp = new THREE.Vector4();
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!frozen) for (const a of actors) drive(a, dt);
  const W = innerWidth, H = innerHeight;
  renderer.setSize(W, H, false);
  if (cells.length) {
    const n = cells.length, cols = view === 'close' ? Math.min(cells.length, W > H ? 4 : 2) : W > H ? Math.ceil(n / 2) : 2, rows = Math.ceil(n / cols);
    const bh = q.get('bar') === '0' ? 0 : 52, cw = W / cols, ch = (H - bh) / rows;
    renderer.setScissorTest(true);
    let html = '';
    cells.forEach((c, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      vp.set(col * cw, H - (row + 1) * ch, cw, ch);
      renderer.setViewport(vp); renderer.setScissor(vp);
      const p = c.a.m.root.position, ang = c.a.yaw + c.ang;
      ground.position.set(p.x, 0, p.z); ground.scale.setScalar(4);
      if (!ground.parent) scene.add(ground);
      cam.aspect = cw / ch; cam.fov = 30;
      cam.position.set(p.x + Math.sin(ang) * c.dist, c.h, p.z + Math.cos(ang) * c.dist);
      cam.lookAt(p.x, 0.8, p.z); cam.updateProjectionMatrix();
      aimSun(p, 3);
      renderer.render(scene, cam);
      html += `<div class="lbl" style="left:${col * cw + cw / 2}px;top:${row * ch + 6}px">${c.label}</div>`;
    });
    if (lbls.innerHTML !== html) lbls.innerHTML = html;
  } else {
    renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
    cam.aspect = W / H; gameCam(headAt, 0); cam.updateProjectionMatrix();
    aimSun(new THREE.Vector3(headAt.x, 0, headAt.z - 4), 14);
    skyTick?.(dt);
    renderer.render(scene, cam);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

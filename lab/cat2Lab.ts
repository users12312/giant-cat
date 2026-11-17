// 새 광부 고양이(cat2) 시험장. 게임에는 아직 안 들어감(src/miner/cat2*.ts).
// 주소: /lab/cat2.html  — 한 마리를 돌려 보며 동작 단추(서기·걷기·달리기·멈춤·점프·캐기·기뻐하기 등), 팀 색, 곡괭이 단계, 거리 단계 보기
//  ?act=idle|walk|run|stop|jump|hop|swing|toss|cheer  ?team=0|1  ?pick=1~10  ?yaw=라디안(돌려 보기 끄고 그 방향)  ?t=초(그만큼 돌린 뒤 멈춤)
//  ?bar=0(단추 숨김)  ?view=lod(가까이·중간·멀리 나란히)  ?dist=m(카메라 거리)  ?n=40(40명 무리 시험: 구석에 프레임·그리기 횟수·삼각형) ?lod=0(무리를 전부 가까이 단계로)
import * as THREE from 'three';
import { RULES } from '../shared/rules';
import { applyLook, SUN_OFFSET } from './mapLook';
import { loadCat2, cat2Assets } from '../src/miner/cat2Load';
import { createCat2Miner, type Cat2Miner } from '../src/miner/cat2';
import { cat2LodLook } from '../src/miner/cat2Lod';
import { createMinerLod } from '../src/miner/lod';
import { cat2LodMaterial } from '../src/miner/cat2Mat';
import { U } from '../src/miner/blob';

const q = new URLSearchParams(location.search);
if (!q.get('hour')) { q.set('hour', '13'); history.replaceState(null, '', '?' + q.toString()); } // 게임 낮 빛(mapLook 이 주소의 hour 를 읽음)
const TEAM = RULES.duel.teamHat;
const MS = 1.4 / RULES.miner.height; // 게임 광부 배율(키 약 1.26m)
type Act = 'idle' | 'walk' | 'run' | 'stop' | 'jump' | 'hop' | 'swing' | 'toss' | 'cheer';
const ACTS: [Act, string][] = [['idle', '서기'], ['walk', '걷기'], ['run', '달리기'], ['stop', '멈춤'], ['jump', '점프'], ['hop', '깡충'], ['swing', '캐기'], ['toss', '던지기'], ['cheer', '기뻐하기']];

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.info.autoReset = false;
const scene = new THREE.Scene();
const hemi = new THREE.HemisphereLight(0xfff6e8, 0x8a9a6a, 1.5); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.2); scene.add(sun, sun.target);
applyLook(renderer, scene, hemi, sun, false);
const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x9cc46a }));
ground.receiveShadow = true; scene.add(ground);
const cam = new THREE.PerspectiveCamera(40, 1, 0.05, 500);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
const sc = sun.shadow.camera as THREE.OrthographicCamera;
function aimSun(c: THREE.Vector3, r: number) {
  sun.target.position.copy(c); sun.position.copy(c).add(SUN_OFFSET);
  sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = 120; sc.updateProjectionMatrix();
}

const info = document.getElementById('info')!, bar = document.getElementById('bar')!;
const mk = (label: string, on: () => void) => { const b = document.createElement('button'); b.textContent = label; b.onclick = on; bar.appendChild(b); return b; };
const N = Number(q.get('n') ?? 0);
if (q.get('bar') === '0') bar.style.display = 'none';

await loadCat2();

// ── 배우 한 마리 + 동작
interface Actor { m: Cat2Miner; act: Act; t: number; cd: number; team: number; goal?: THREE.Vector3; speed: number }
function drive(a: Actor, dt: number) {
  a.t += dt; a.cd -= dt;
  const stop = a.act === 'stop' ? (a.t % 2.6 < 1.3 ? 1.6 : 0) : 0;
  a.m.setWalk(a.act === 'walk' ? 1 : a.act === 'run' ? 1.6 : stop);
  if (a.cd <= 0) {
    if (a.act === 'swing') { a.m.swing(); a.cd = 0.62; }
    else if (a.act === 'jump') { a.m.jump(); a.cd = 1.5; }
    else if (a.act === 'hop') { a.m.hop(); a.cd = 1.2; }
    else if (a.act === 'toss') { a.m.toss(); a.cd = 1.4; }
    else if (a.act === 'cheer') { a.m.cheer(); a.cd = 2.4; }
    else a.cd = 1;
  }
  a.m.update(dt);
}
function makeActor(act: Act, team: number) {
  const m = createCat2Miner(TEAM[team]);
  m.root.scale.setScalar(MS); scene.add(m.root);
  m.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.castShadow = true; });
  return { m, act, t: 0, cd: 0.3, team, speed: 0 } as Actor;
}

const actors: Actor[] = [];
let spin = q.get('yaw') === null && N === 0 && q.get('view') !== 'lod';
const tFreeze = q.get('t') !== null ? Number(q.get('t')) : null;
const camDist = Number(q.get('dist') ?? 4.6);
let camYaw = 0.35, camPitch = 0.12;
const lbls = document.getElementById('lbls')!;
const labels: [HTMLDivElement, THREE.Vector3][] = [];
const label = (txt: string, at: THREE.Vector3) => { const d = document.createElement('div'); d.className = 'lbl'; d.textContent = txt; lbls.appendChild(d); labels.push([d, at]); };

if (N > 0) {
  // ── 무리 시험: N 명이 마을 광장 넓이(약 36 × 36m)에서 뛰고·걷고·캐고·기뻐한다. 거리 단계(lod.ts)는 게임과 같은 코드
  const lod = createMinerLod(scene, cat2LodLook(), q.get('lod') !== '0');
  for (let i = 0; i < N; i++) {
    const a = makeActor('run', i % 2);
    a.m.root.position.set((Math.random() - 0.5) * 36, 0, (Math.random() - 0.5) * 36 - 10);
    a.m.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.castShadow = false; });
    a.m.setPickLevel(1 + (i % 10));
    actors.push(a); lod.track(a.m, TEAM[a.team]);
  }
  cam.position.set(0, 4.2, 9); cam.lookAt(0, 0.6, -3); // 게임 카메라처럼 내 캐릭터 뒤 위(가까운 몇 명은 뼈 있는 모델)
  aimSun(new THREE.Vector3(0, 0, -6), 30);
  const near = cat2Assets();
  let tris0 = 0; near.scene.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g?.index) tris0 = g.index.count / 3; });
  const lodTris = [near.mid.index!.count / 3, near.far.index!.count / 3];
  let fps = 60, acc = 0;
  const think = (a: Actor, dt: number) => {
    // 목표 지점으로 뛰다가 도착하면 잠깐 캐거나 기뻐하고 다시 출발
    if (!a.goal || a.m.root.position.distanceTo(a.goal) < 0.8) {
      a.goal = new THREE.Vector3((Math.random() - 0.5) * 36, 0, (Math.random() - 0.5) * 36 - 10);
      const r = Math.random(); a.act = r < 0.5 ? 'run' : r < 0.75 ? 'walk' : r < 0.9 ? 'swing' : 'cheer';
      a.speed = a.act === 'run' ? 4.2 : a.act === 'walk' ? 2 : 0; a.cd = 0; a.t = 0;
      if (a.speed === 0) a.goal = undefined;
    }
    if (a.speed === 0 && a.t > 2.2) { a.act = 'run'; a.speed = 4.2; }
    if (a.goal && a.speed > 0) {
      const d = a.goal.clone().sub(a.m.root.position); d.y = 0; d.normalize();
      a.m.root.position.addScaledVector(d, a.speed * dt);
      a.m.root.rotation.y = Math.atan2(d.x, d.z);
    }
  };
  tick((dt) => {
    for (const a of actors) { think(a, dt); drive(a, dt); }
    scene.updateMatrixWorld();
    lod.update(cam.position);
    fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
    if ((acc += dt) > 0.25) {
      acc = 0;
      const c = lod.counts(), nNear = actors.length - c.mid - c.far;
      // 캐릭터 몫 = 실제 그린 것 - 바닥(1회, 48 삼각형). 가장 나쁜 경우(가까이 6명 모두 화면 안) 어림도 같이
      const cCalls = renderer.info.render.calls - 1, cTris = renderer.info.render.triangles - 48;
      const worst = 6 * (tris0 + 130) + (actors.length - 6) * lodTris[0] + actors.length * 12;
      info.textContent = `${N}명  프레임 ${fps.toFixed(0)}\n전체 그리기 ${renderer.info.render.calls}회 · 삼각형 ${renderer.info.render.triangles}\n캐릭터 몫 그리기 ${cCalls}회 · 삼각형 ${cTris}\n(최악 어림: 가까이 6명 모두 보일 때 삼각형 ${worst})\n가까이 ${nNear} · 중간 ${c.mid} · 멀리 ${c.far}`;
    }
  });
  bar.style.display = 'none';
} else if (q.get('view') === 'lod') {
  // ── 거리 단계 나란히(같은 크기로): 가까이(뼈) · 중간 · 멀리. 팀 색은 ?team
  const team = Number(q.get('team') ?? 0);
  const a = makeActor('idle', team); a.m.root.position.set(-1.6, 0, 0); actors.push(a);
  const look = cat2LodLook(), mat = cat2LodMaterial(cat2Assets(), U);
  // 인스턴싱 재질을 하나짜리로 쓰려고 인스턴스 속성을 채운 InstancedMesh 1개씩
  const one = (geo: THREE.BufferGeometry, x: number) => {
    const g = geo.clone();
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
    g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
    const c = new THREE.Color(TEAM[team]); look.tint!(c);
    g.setAttribute('iHat', new THREE.InstancedBufferAttribute(new Float32Array([c.r, c.g, c.b]), 3));
    const im = new THREE.InstancedMesh(g, mat, 1);
    im.setMatrixAt(0, new THREE.Matrix4().makeScale(MS, MS, MS).setPosition(x, 0, 0));
    im.castShadow = true; scene.add(im);
  };
  one(look.mid, 0); one(look.far, 1.6);
  label('가까이', new THREE.Vector3(-1.6, 1.45, 0)); label('중간', new THREE.Vector3(0, 1.45, 0)); label('멀리', new THREE.Vector3(1.6, 1.45, 0));
  const fit = () => { const d = Math.max(6.2, 7 / Math.max(0.3, innerWidth / innerHeight)); cam.position.set(0, 1.2, d); cam.lookAt(0, 0.62, 0); };
  fit(); addEventListener('resize', fit);
  aimSun(new THREE.Vector3(0, 0, 0), 4);
  tick((dt) => { for (const x of actors) drive(x, dt); });
} else {
  // ── 한 마리
  const team = Number(q.get('team') ?? 0);
  const a = makeActor((q.get('act') ?? 'idle') as Act, team); actors.push(a);
  if (q.get('pick')) a.m.setPickLevel(Number(q.get('pick')));
  if (q.get('yaw') !== null) a.m.root.rotation.y = Number(q.get('yaw'));
  aimSun(new THREE.Vector3(0, 0, 0), 3);
  const btns: HTMLButtonElement[] = [];
  for (const [act, ko] of ACTS) {
    const b = mk(ko, () => { a.act = act; a.t = 0; a.cd = 0; btns.forEach((x) => x.classList.toggle('on', x === b)); });
    if (act === a.act) b.classList.add('on');
    btns.push(b);
  }
  mk('팀 색', () => { a.team = 1 - a.team; a.m.setHatColor(TEAM[a.team]); });
  let lv = Number(q.get('pick') ?? 0);
  const pb = mk(`곡괭이 ${lv || '기본'}`, () => { lv = (lv % 10) + 1; a.m.setPickLevel(lv); pb.textContent = `곡괭이 ${lv}`; });
  mk('돌리기', () => { spin = !spin; });
  mk('거리 단계', () => { location.search = '?view=lod&team=' + a.team; });
  mk('40명', () => { location.search = '?n=40'; });
  // 손가락·마우스로 끌면 카메라가 돈다
  let drag: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; spin = false; });
  addEventListener('pointerup', () => { drag = null; });
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    camYaw -= (e.clientX - drag.x) * 0.01; camPitch = Math.min(1.2, Math.max(-0.2, camPitch + (e.clientY - drag.y) * 0.006));
    drag = { x: e.clientX, y: e.clientY };
  });
  if (tFreeze !== null) { for (let s = 0; s < tFreeze; s += 1 / 60) drive(a, 1 / 60); }
  tick((dt) => {
    if (tFreeze === null) drive(a, dt);
    if (spin) a.m.root.rotation.y += dt * 0.5;
    const h = 0.62;
    cam.position.set(Math.sin(camYaw) * Math.cos(camPitch) * camDist, h + Math.sin(camPitch) * camDist, Math.cos(camYaw) * Math.cos(camPitch) * camDist);
    cam.lookAt(0, h, 0);
    let tris = 0; a.m.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible && m.geometry.index) tris += m.geometry.index.count / 3; });
    info.textContent = `광부 고양이 · ${a.team ? '파랑' : '주황'} 팀 · 삼각형 ${tris}\n그리기 ${renderer.info.render.calls}회`;
  });
}

function tick(step: (dt: number) => void) {
  const clock = new THREE.Clock();
  const v = new THREE.Vector3();
  function frame() {
    const w = innerWidth, h = innerHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    step(Math.min(clock.getDelta(), 0.1));
    renderer.info.reset();
    renderer.render(scene, cam);
    for (const [d, at] of labels) { v.copy(at).project(cam); d.style.left = `${(v.x * 0.5 + 0.5) * w}px`; d.style.top = `${(-v.y * 0.5 + 0.5) * h}px`; }
    requestAnimationFrame(frame);
  }
  frame();
}

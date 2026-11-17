// 새 광부 고양이(cat2) 시험장. 주소: /lab/cat2.html
//  한 마리: 동작 단추(서기·걷기·달리기·멈춤·급회전·점프·깡충·캐기·던지기·기뻐하기·풀죽기·덮치기 성공/빗나감·뺏김·구르기), 감정 7, 꼬리 상태·든 개수·황금,
//   보호 깜빡임, 느리게(0.25배), 팀 색, 곡괭이 단계, 나 보기(시선)
//  ?act=…  ?mood=happy|alert|scared|angry|sad|surprised  ?tail=stub  ?carry=0~3  ?gold=1  ?team=0|1  ?pick=1~10  ?yaw=라디안  ?t=초(그만큼 돌린 뒤 멈춤)
//  ?slow=0.25  ?bar=0(단추 숨김)  ?dist=m  ?view=lod(거리 단계 나란히) | chase(둘이 쫓고 쫓기기) | strip&show=lunge|miss|stolen|turn|mood|tail|look(사진용 여러 컷)
//  ?n=40(무리: 구석에 프레임·그리기 횟수·삼각형) &idle=1(모두 서 있기 — 성격 변주 보기) ?lod=0(무리를 전부 가까이 단계로)
import * as THREE from 'three';
import { RULES } from '../shared/rules';
import { applyLook, SUN_OFFSET } from './mapLook';
import { loadCat2, cat2Assets } from '../src/miner/cat2Load';
import { createCat2Miner, type Cat2Miner } from '../src/miner/cat2';
import { CAT2_MOODS, type Cat2Mood } from '../src/miner/cat2Mood';
import { cat2LodLook } from '../src/miner/cat2Lod';
import { createMinerLod } from '../src/miner/lod';
import { cat2LodMaterial } from '../src/miner/cat2Mat';
import { U } from '../src/miner/blob';
import { createCat2Tails } from '../src/miner/cat2Tails';
import { ACTS, drive, type Act, type Actor, runStrip, runChase } from './cat2LabShow';

const q = new URLSearchParams(location.search);
if (!q.get('hour')) { q.set('hour', '13'); history.replaceState(null, '', '?' + q.toString()); } // 게임 낮 빛(mapLook 이 주소의 hour 를 읽음)
const TEAM = RULES.duel.teamHat;
const MS = 1.4 / RULES.miner.height; // 게임 광부 배율(키 약 1.26m)
const MOOD_KO: Record<Cat2Mood, string> = { neutral: '보통', happy: '신남', alert: '경계', scared: '겁', angry: '화', sad: '풀죽음', surprised: '놀람' };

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
const ground = new THREE.Mesh(new THREE.CircleGeometry(120, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x9cc46a }));
ground.receiveShadow = true; scene.add(ground);
const cam = new THREE.PerspectiveCamera(40, 1, 0.05, 500);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera as THREE.OrthographicCamera;
function aimSun(c: THREE.Vector3, r: number) {
  sun.target.position.copy(c); sun.position.copy(c).add(SUN_OFFSET);
  sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = 120; sc.updateProjectionMatrix();
}

const info = document.getElementById('info')!, bar = document.getElementById('bar')!;
const mk = (label: string, on: () => void) => { const b = document.createElement('button'); b.textContent = label; b.onclick = on; bar.appendChild(b); return b; };
const N = Number(q.get('n') ?? 0);
const view = q.get('view');
if (q.get('bar') === '0') bar.style.display = 'none';
let slow = Number(q.get('slow') ?? 1);

await loadCat2();
const tails = N > 0 ? null : createCat2Tails(scene); // 무리 시험은 lod.ts 가 만듦

function makeActor(act: Act, team: number, shadow = true): Actor {
  const m = createCat2Miner(TEAM[team]);
  m.root.scale.setScalar(MS); scene.add(m.root);
  m.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.castShadow = shadow; });
  return { m, act, t: 0, cd: 0.3, team, speed: 0, carry: 0 };
}
const lbls = document.getElementById('lbls')!;
const labels: [HTMLDivElement, THREE.Vector3][] = [];
const label = (txt: string, at: THREE.Vector3) => { const d = document.createElement('div'); d.className = 'lbl'; d.textContent = txt; lbls.appendChild(d); labels.push([d, at]); };
function setup(m: Cat2Miner) {
  if (q.get('mood')) m.setMood(q.get('mood') as Cat2Mood);
  if (q.get('tail')) m.setTail(q.get('tail') as 'on' | 'stub');
  if (q.get('carry')) m.setCarried(Number(q.get('carry')), q.get('gold') === '1');
  if (q.get('pick')) m.setPickLevel(Number(q.get('pick')));
}

if (view === 'strip') {
  bar.style.display = 'none';
  const r = runStrip(q.get('show') ?? 'lunge', (team) => makeActor('idle', team), label, Number(q.get('team') ?? 0));
  cam.position.copy(r.cam); cam.lookAt(r.look); aimSun(r.look, r.span);
  tick(() => {});
} else if (view === 'chase') {
  bar.style.display = 'none';
  const ch = runChase(makeActor('run', 0), makeActor('run', 1));
  aimSun(new THREE.Vector3(), 30);
  tick((dt) => { ch.step(dt * slow); ch.camera(cam); aimSun(ch.center, 12); info.textContent = ch.text(); });
  if (q.get('slowbtn') !== '0') { bar.style.display = ''; mk('느리게 0.25배', () => { slow = slow === 1 ? 0.25 : 1; }); }
} else if (N > 0) {
  // ── 무리 시험: N 명이 마을 광장 넓이(약 36 × 36m)에서 뛰고·걷고·캐고. ?idle=1 이면 가까이 모여 서 있음(성격 변주 보기). 거리 단계(lod.ts)는 게임과 같은 코드
  const idle = q.get('idle') === '1';
  const lod = createMinerLod(scene, cat2LodLook(), q.get('lod') !== '0');
  const actors: Actor[] = [];
  for (let i = 0; i < N; i++) {
    const a = makeActor(idle ? 'idle' : 'run', i % 2, false);
    if (idle) { const col = i % 8, row = Math.floor(i / 8); a.m.root.position.set((col - 3.5) * 1.6, 0, -row * 2.2); a.m.root.rotation.y = (Math.random() - 0.5) * 0.8; }
    else a.m.root.position.set((Math.random() - 0.5) * 36, 0, (Math.random() - 0.5) * 36 - 10);
    a.m.setPickLevel(1 + (i % 10));
    if (i % 5 === 1) a.m.setCarried(1 + (i % 3), i % 10 === 1);
    if (i % 7 === 3) a.m.setTail('stub');
    actors.push(a); lod.track(a.m, TEAM[a.team]);
  }
  if (idle) { cam.position.set(0, 3.2, 7.5); cam.lookAt(0, 0.4, -3.5); } else { cam.position.set(0, 4.2, 9); cam.lookAt(0, 0.6, -3); }
  aimSun(new THREE.Vector3(0, 0, -6), 30);
  const near = cat2Assets();
  let tris0 = 0; near.scene.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g?.index) tris0 = g.index.count / 3; });
  const lodTris = [near.mid.index!.count / 3, near.far.index!.count / 3];
  let fps = 60, acc = 0;
  const think = (a: Actor, dt: number) => {
    if (idle) return;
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
      info.textContent = `${N}명  프레임 ${fps.toFixed(0)}\n캐릭터 몫 그리기 ${cCalls}회 · 삼각형 ${cTris}\n(최악 어림: 가까이 6명 + 나머지 중간 = 삼각형 ${worst}, 든 꼬리 빼고)\n가까이 ${nNear} · 중간 ${c.mid} · 멀리 ${c.far}`;
    }
  });
  bar.style.display = 'none';
} else if (view === 'lod') {
  // ── 거리 단계 나란히(같은 크기로): 가까이(뼈) · 중간 · 멀리. 팀 색은 ?team, 꼬리는 ?tail=stub
  const team = Number(q.get('team') ?? 0);
  const a = makeActor('idle', team); a.m.root.position.set(-1.6, 0, 0); setup(a.m);
  const look = cat2LodLook(), mat = cat2LodMaterial(cat2Assets(), U);
  const stub = q.get('tail') === 'stub';
  const one = (geo: THREE.BufferGeometry, x: number) => {
    const g = geo.clone();
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array([0, stub ? 0.18 : 1, 0, 0]), 4));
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
  tick((dt) => { drive(a, dt); });
} else {
  // ── 한 마리
  const team = Number(q.get('team') ?? 0);
  const a = makeActor((q.get('act') ?? 'idle') as Act, team); setup(a.m);
  let spin = q.get('yaw') === null;
  if (q.get('yaw') !== null) a.m.root.rotation.y = Number(q.get('yaw'));
  const tFreeze = q.get('t') !== null ? Number(q.get('t')) : null;
  const camDist = Number(q.get('dist') ?? 4.6);
  let camYaw = 0.35, camPitch = 0.12, watch = false, safe = false;
  aimSun(new THREE.Vector3(0, 0, 0), 3);
  const btns: HTMLButtonElement[] = [];
  const row = (title: string) => { const s = document.createElement('span'); s.textContent = title; s.className = 'row'; bar.appendChild(s); };
  row('동작');
  for (const [act, ko] of ACTS) {
    const b = mk(ko, () => { a.act = act; a.t = 0; a.cd = 0; btns.forEach((x) => x.classList.toggle('on', x === b)); if (act === 'idle') { a.m.root.position.set(0, 0, 0); } });
    if (act === a.act) b.classList.add('on');
    btns.push(b);
  }
  row('감정');
  const mb: HTMLButtonElement[] = [];
  for (const md of CAT2_MOODS) { const b = mk(MOOD_KO[md], () => { a.m.setMood(md); mb.forEach((x) => x.classList.toggle('on', x === b)); }); mb.push(b); if (md === (q.get('mood') ?? 'neutral')) b.classList.add('on'); }
  row('꼬리');
  mk('있음', () => a.m.setTail('on')); mk('뭉툭', () => a.m.setTail('stub')); mk('다시 자람', () => a.m.setTail('grow'));
  let gold = q.get('gold') === '1';
  const cb = mk(`든 꼬리 ${a.carry = Number(q.get('carry') ?? 0)}`, () => { a.carry = (a.carry + 1) % 4; a.m.setCarried(a.carry, gold); cb.textContent = `든 꼬리 ${a.carry}`; });
  mk('황금', () => { gold = !gold; a.m.setCarried(a.carry, gold); });
  row('보기');
  const sb = mk('느리게 0.25배', () => { slow = slow === 1 ? 0.25 : 1; sb.classList.toggle('on', slow < 1); });
  if (slow < 1) sb.classList.add('on');
  mk('보호', () => { safe = !safe; a.m.setSafe(safe); });
  mk('나 보기', () => { watch = !watch; a.m.lookAt(watch ? cam.position : null); });
  mk('팀 색', () => { a.team = 1 - a.team; a.m.setHatColor(TEAM[a.team]); });
  let lv = Number(q.get('pick') ?? 0);
  const pb = mk(`곡괭이 ${lv || '기본'}`, () => { lv = (lv % 10) + 1; a.m.setPickLevel(lv); pb.textContent = `곡괭이 ${lv}`; });
  mk('돌리기', () => { spin = !spin; });
  mk('거리 단계', () => { location.search = '?view=lod&team=' + a.team; });
  mk('쫓기 시연', () => { location.search = '?view=chase'; });
  mk('40명', () => { location.search = '?n=40'; });
  mk('40명 서기', () => { location.search = '?n=40&idle=1'; });
  let drag: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; spin = false; });
  addEventListener('pointerup', () => { drag = null; });
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    camYaw -= (e.clientX - drag.x) * 0.01; camPitch = Math.min(1.2, Math.max(-0.2, camPitch + (e.clientY - drag.y) * 0.006));
    drag = { x: e.clientX, y: e.clientY };
  });
  if (tFreeze !== null) { for (let s = 0; s < tFreeze; s += 1 / 60) drive(a, 1 / 60); }
  const c0 = new THREE.Vector3();
  tick((dt) => {
    if (tFreeze === null) drive(a, dt * slow);
    if (spin && a.speed === 0) a.m.root.rotation.y += dt * 0.5 * slow;
    if (watch) a.m.lookAt(cam.position);
    c0.lerp(a.m.root.position, 0.1);
    const h = 0.62;
    cam.position.set(c0.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist, h + Math.sin(camPitch) * camDist, c0.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist);
    cam.lookAt(c0.x, h, c0.z);
    aimSun(c0, 3);
    let tris = 0; a.m.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible && m.geometry.index) tris += m.geometry.index.count / 3; });
    info.textContent = `광부 고양이 · ${a.team ? '파랑' : '주황'} 팀 · ${a.m.traits.kind} · 삼각형 ${tris}\n그리기 ${renderer.info.render.calls}회${slow < 1 ? ' · 0.25배' : ''}`;
  });
}

function tick(step: (dt: number) => void) {
  const clock = new THREE.Timer();
  const v = new THREE.Vector3();
  function frame(now?: number) {
    const w = innerWidth, h = innerHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    clock.update(now);
    step(Math.min(clock.getDelta(), 0.1));
    tails?.();
    renderer.info.reset();
    renderer.render(scene, cam);
    for (const [d, at] of labels) { v.copy(at).project(cam); d.style.left = `${(v.x * 0.5 + 0.5) * w}px`; d.style.top = `${(-v.y * 0.5 + 0.5) * h}px`; }
    requestAnimationFrame(frame);
  }
  frame();
}

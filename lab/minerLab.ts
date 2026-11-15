// 광부 시험장: 대기·걷기·달리기·곡괭이질·깡충·밤 랜턴·옷 갈아입기(광부/집사)·머리색을 폰 세로 화면에서 확인.
// 주소 예: /lab/miner.html?act=walk&view=multi(앞·옆·뒤·게임 4칸) | view=front|side|back|3q|game &night=1 &crowd=1
//          &outfit=butler(집사 옷) &hair=0~4(검정·갈색·금발·은발·분홍)
// 참고그림 비교: &ref=1(회색 배경·몸 전체 크게) &tpose=1(팔을 옆으로 쭉) &bar=0(단추 숨김)
import * as THREE from 'three';
import { createMiner, type Outfit } from '../src/miner/miner';
import { triCount, B, HAIR } from '../src/miner/parts/kit';
import { segTris } from '../src/miner/parts/kitGeo';
import { RULES } from '../shared/rules';

const q = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const DAY = new THREE.Color(0xcfe8c0), NIGHT = new THREE.Color(0x1c2347);
scene.background = DAY.clone();
const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(3, 6, 4); scene.add(sun);
const ground = new THREE.Mesh(new THREE.CircleGeometry(6, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9ad27c, roughness: 1 }));
scene.add(ground);
const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), new THREE.MeshStandardMaterial({ color: 0x9d8b7e, roughness: 1, flatShading: true }));
rock.position.set(0, 0.06, 0.32); rock.scale.set(1, 0.7, 1); rock.visible = false; scene.add(rock);

const miner = createMiner(0xf0b030);
scene.add(miner.root);
const REF = !!q.get('ref'), TPOSE = !!q.get('tpose');
if (REF) { ground.visible = false; DAY.set(0xdcdcdc); }
if (q.get('bar') === '0') document.getElementById('bar')!.style.display = 'none';
const skel = (miner.root.children.find((c) => (c as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh).skeleton;
const others: ReturnType<typeof createMiner>[] = [];
if (q.get('crowd')) {
  const hats = [0x7ec8f0, 0xf29bb0, 0x9ad27c, 0xffffff, 0xff9f6b];
  hats.forEach((h, i) => { const m = createMiner(h); m.setHairColor(i); m.root.position.set((i - 2) * 0.32, 0, -0.9 - (i % 2) * 0.25); m.root.rotation.y = (i - 2) * 0.3; scene.add(m.root); others.push(m); });
}

const top = document.getElementById('top')!;
const info = document.getElementById('info')!;
let W = 1, H = 1;
function resize() { const r = top.getBoundingClientRect(); W = r.width; H = r.height; renderer.setSize(W, H, false); }
new ResizeObserver(resize).observe(top); resize();
const cam = new THREE.PerspectiveCamera(30, 1, 0.02, 50);

type View = 'front' | 'side' | 'back' | '3q' | 'game';
let view = (q.get('view') ?? 'multi') as View | 'multi';
let orbit = 0;
const ANG: Record<Exclude<View, 'game'>, number> = { front: 0, side: Math.PI / 2, back: Math.PI, '3q': Math.PI / 4 };
function place(v: View) {
  const target = miner.root.position;
  if (v === 'game') {
    // 게임 따라가기 카메라와 비슷하게: 뒤 2.8, 위 1.1
    cam.fov = 50; cam.position.set(target.x, 1.1, target.z - 2.8); cam.lookAt(target.x, 0.25, target.z);
  } else {
    const a = ANG[v] + orbit, d = REF ? 1.25 : 1.15;
    cam.fov = REF ? 19 : 30; cam.position.set(target.x + Math.sin(a) * d, REF ? 0.2 : 0.32, target.z + Math.cos(a) * d); cam.lookAt(target.x, REF ? 0.178 : 0.17, target.z);
  }
}

// 단추
const bar = document.getElementById('bar')!;
function mk(label: string, on: () => void) { const b = document.createElement('button'); b.textContent = label; b.onclick = on; bar.appendChild(b); return b; }
type Act = 'idle' | 'walk' | 'run' | 'mine';
let act: Act = (q.get('act') as Act) ?? 'idle';
const actBtns = new Map<Act, HTMLButtonElement>();
const NAMES: Record<Act, string> = { idle: '대기', walk: '걷기', run: '달리기', mine: '곡괭이질' };
for (const a of Object.keys(NAMES) as Act[]) actBtns.set(a, mk(NAMES[a], () => setAct(a)));
function setAct(a: Act) { act = a; for (const [k, b] of actBtns) b.classList.toggle('on', k === a); rock.visible = a === 'mine'; }
setAct(act);
mk('깡충', () => miner.hop());
let night = q.get('night') ? 1 : 0;
const nightBtn = mk('밤 랜턴', () => { night = night ? 0 : 1; nightBtn.classList.toggle('on', !!night); });
nightBtn.classList.toggle('on', !!night);
mk('↻ 돌려보기', () => { if (view === 'multi') view = 'front'; orbit += Math.PI / 4; });
const views: (View | 'multi')[] = ['multi', 'front', 'side', 'back', 'game'];
mk('시점', () => { view = views[(views.indexOf(view) + 1) % views.length]; orbit = 0; });

// 옷 갈아입기 · 머리색
let hits = 0;
const HAIR_NAMES = ['검정', '갈색', '금발', '은발', '분홍'];
const hq = Number.parseInt(q.get('hair') ?? '', 10);
let hairNo = Number.isFinite(hq) ? ((hq % HAIR.length) + HAIR.length) % HAIR.length : -1; // -1 = 기본 머리색
function showInfo() {
  const hairName = hairNo < 0 ? '기본' : HAIR_NAMES[hairNo];
  info.textContent = `${miner.outfit() === 'butler' ? '집사' : '광부'} 옷 · 머리 ${hairName} · 삼각형 ${triCount(miner.root)}개` + (hits ? ` · 친 횟수 ${hits}` : '');
  if (q.get('parts')) info.textContent += ' | ' + Object.entries(segTris).map(([n, c]) => `${n}:${c}`).join(' ');
}
const outfitBtns = new Map<Outfit, HTMLButtonElement>();
function setOutfit(o: Outfit) {
  miner.setOutfit(o); others.forEach((m) => m.setOutfit(o));
  for (const [k, b] of outfitBtns) b.classList.toggle('on', k === o);
  showInfo();
}
outfitBtns.set('miner', mk('광부 옷', () => setOutfit('miner')));
outfitBtns.set('butler', mk('집사 옷', () => setOutfit('butler')));
mk('머리색', () => { hairNo = (hairNo + 1) % HAIR.length; miner.setHairColor(hairNo); showInfo(); });
if (hairNo >= 0) miner.setHairColor(hairNo);
setOutfit(q.get('outfit') === 'butler' ? 'butler' : 'miner');

let last = performance.now(), mineCd = 0;
// ?swingk=0.42 : 곡괭이질을 그 순간(0~1)에 멈춰 보기 / ?hopk=0.5 : 깡충 순간
const freezeK = q.get('swingk'), hopK = q.get('hopk');
let frozen = false;
if (freezeK || hopK) {
  for (let i = 0; i < 100; i++) miner.update(0.02); // 자세가 가라앉게
  if (freezeK) { miner.swing(); for (let e = 0; e < 0.27 * Number(freezeK) - 1e-4; e += 0.005) miner.update(0.005); }
  else { miner.hop(); for (let e = 0; e < Number(hopK) / 2.8 - 1e-4; e += 0.005) miner.update(0.005); }
  frozen = true; act = 'idle';
}
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  miner.setWalk(act === 'walk' ? 1 : act === 'run' ? RULES.miner.runMultiplier : 0);
  if (act === 'mine' && !frozen) { mineCd -= dt; if (mineCd <= 0) { mineCd = 1 / RULES.mining.maxHitsPerSec + 0.15; miner.swing(() => { hits++; showInfo(); }); } }
  miner.setNight(night); scene.background = DAY.clone().lerp(NIGHT, night * 0.9);
  hemi.intensity = 1 - night * 0.75; sun.intensity = 2 - night * 1.7;
  if (!frozen) miner.update(dt);
  if (TPOSE) { const b = skel.bones; b[B.arm0].rotation.set(0, 0, Math.PI / 2); b[B.arm1].rotation.set(0, 0, -Math.PI / 2); b[B.grip].visible = false; b[B.grip].scale.setScalar(0.001); }
  others.forEach((m, i) => { m.setWalk(i % 2 ? 1 : 0); if (i === 2 && Math.random() < 0.02) m.swing(); m.update(dt); });

  renderer.setScissorTest(view === 'multi');
  if (view === 'multi') {
    const vs: View[] = ['front', 'side', 'back', 'game'], hw = W / 2, hh = H / 2;
    vs.forEach((v, i) => {
      const x = (i % 2) * hw, y = (1 - Math.floor(i / 2)) * hh;
      renderer.setViewport(x, y, hw, hh); renderer.setScissor(x, y, hw, hh);
      cam.aspect = hw / hh; place(v); cam.updateProjectionMatrix(); renderer.render(scene, cam);
    });
  } else {
    renderer.setViewport(0, 0, W, H);
    cam.aspect = W / H; place(view); cam.updateProjectionMatrix(); renderer.render(scene, cam);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

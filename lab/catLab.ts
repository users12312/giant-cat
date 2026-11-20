// 고양이 시험장: 동작 바꾸기·섞기·꼬리 기분·시선 따라보기를 폰 세로 화면에서 확인.
// 주소 예: /lab/cat.html?model=/models/cat-temp.glb&ref=/참고영상/eat.mp4&act=eat
import * as THREE from 'three';
import { createCat, CatAction } from '../src/cat/cat';

const q = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf3eee4);
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
scene.add(new THREE.HemisphereLight(0xfff6e8, 0xb9a98c, 1.4));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(6, 12, 8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
scene.add(sun);
const rim = new THREE.DirectionalLight(0xffe2c0, 1.2); rim.position.set(-6, 5, -8); scene.add(rim);
const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.ShadowMaterial({ opacity: 0.18 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

const cat = await createCat({ url: q.get('model') ?? '/models/cat-adult.glb', length: 4 });
scene.add(cat.root);

const top = document.getElementById('top')!;
function resize() { const r = top.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(top); resize();
let orbit = Number(q.get('orbit') ?? 0.6);
// elev = 카메라 내려다보는 각도(도). 게임 카메라는 약 40
const camY = 1.5 + 14 * Math.tan(THREE.MathUtils.degToRad(Number(q.get('elev') ?? 14)));
const camD = Number(q.get('dist') ?? 14);
camera.position.set(camD * Math.sin(orbit), camY, camD * Math.cos(orbit)); camera.lookAt(0, 1.5, 0);

// 참고 영상
const ref = document.getElementById('ref') as HTMLVideoElement;
if (q.get('ref')) { ref.src = q.get('ref')!; ref.style.display = 'block'; ref.play().catch(() => {}); }

// 단추
const bar = document.getElementById('bar')!;
const info = document.getElementById('info')!;
const btns = new Map<string, HTMLButtonElement>();
function mk(label: string, on: () => void) { const b = document.createElement('button'); b.textContent = label; b.onclick = on; bar.appendChild(b); return b; }
const NAMES: Record<CatAction, string> = {
  idle: '대기', idle_sit: '앉아 있기', loaf: '식빵', sleep: '자기', lie_side_belly: '배 보이기',
  stand_to_sit: '앉기', sit_to_stand: '일어서기(앉음)', stand_to_lie: '눕기', lie_to_stand: '일어서기(누움)',
  walk: '걷기', run: '달리기', eat: '먹기', groom: '그루밍', groom_lie: '누워 핥기', kneading: '꾹꾹이', stretch: '기지개', yawn: '하품',
  paw_tap: '앞발 톡', roll: '뒹굴기', pounce: '덮치기', shake_off: '몸 털기', headbutt: '박치기',
  jump_takeoff: '도약', jump_air: '공중', jump_land: '착지', paw_swipe: '앞발 쳐내기',
  walk_stop_a: '멈추기 A', walk_stop_b: '멈추기 B', turn_l: '왼쪽 돌기', turn_r: '오른쪽 돌기', climb_curtain: '커튼 오르기', climb_hang: '커튼 매달림',
};
for (const a of cat.available) btns.set(a, mk(NAMES[a], () => setAct(a)));
let look = true;
const lookBtn = mk('따라보기', () => { look = !look; lookBtn.classList.toggle('on', look); if (!look) cat.setLookTarget(null); });
lookBtn.classList.add('on');
mk('↻ 돌려보기', () => { orbit += Math.PI / 4; });
function setAct(a: CatAction) { cat.play(a); for (const [k, b] of btns) b.classList.toggle('on', k === a); }
setAct((q.get('act') as CatAction) ?? 'idle');
info.textContent = `동작 ${cat.available.length}개: ${cat.available.join(', ')}`;

// 손가락 따라보기
const pointer = new THREE.Vector3(3, 2, 6);
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, camera);
  ray.ray.at(8, pointer);
});
let auto = 0;
const timer = new THREE.Timer();
renderer.setAnimationLoop(() => {
  timer.update(); const dt = Math.min(timer.getDelta(), 0.1);
  auto += dt;
  if (q.has('autolook')) pointer.set(Math.sin(auto * 0.7) * 5, 2 + Math.sin(auto * 1.3), 6);
  if (look) cat.setLookTarget(pointer);
  const cx = camD * Math.sin(orbit), cz = camD * Math.cos(orbit);
  camera.position.lerp(new THREE.Vector3(cx, camY, cz), Math.min(1, dt * 4)); camera.lookAt(0, 1.5, 0);
  cat.update(dt);
  renderer.render(scene, camera);
});
(window as any).__lab = { cat, setAct };

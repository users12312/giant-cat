// 동작 하나 보기(lab/catmove.html?clip=이름): 고양이 동작을 그대로 틀어 봄. 커튼 오르기(climb_*)는 세로 판(커튼)에 붙여
// 뿌리를 위로 올리며(오르는 빠르기) 디딘 발이 판에서 미끄러지는지 잼. 동작 만드는 곳 tools/blender/clips_climb.py
// 주소 값: ?clip=climb_curtain|climb_hang|… · ?view=side|q34|front|back · ?speed=0.25 · ?freeze=초 · ?model=<glb> · ?ui=0
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const q = new URLSearchParams(location.search);
const M = 0.30;                 // 모델 1 단위 = 0.30 m(청년 고양이 실제 크기)
const CLIMB = { N: 20, STRIDE: 0.42, PLANE_Y: -0.06 }; // clips_climb.py 와 같게(프레임·한 바퀴 거리·커튼 면, 모델 단위)
const clipName = q.get('clip') ?? 'climb_curtain';
const climbing = clipName.startsWith('climb');
const canvas = document.getElementById('c') as HTMLCanvasElement;
const info = document.getElementById('info')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf3eee4);
scene.add(new THREE.HemisphereLight(0xfff6e8, 0xa08a6c, 1.4));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(1.5, 3, 2.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -1.5, right: 1.5, top: 2, bottom: -0.5, near: 0.5, far: 8 });
scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshStandardMaterial({ color: 0xd8c3a0, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

// 커튼: 고양이 앞(three +z) 의 세로 면. 주름은 꼭짓점을 물결로
const plane = CLIMB.PLANE_Y * -M; // 블렌더 -y → three +z
if (climbing) {
  const g = new THREE.PlaneGeometry(1.6, 2.3, 64, 1);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 18) * 0.012 - 0.012);
  g.computeVertexNormals();
  const curtain = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xece4d6, roughness: 0.95, side: THREE.DoubleSide }));
  curtain.rotation.y = Math.PI; curtain.position.set(0, 1.15, plane + 0.018);
  curtain.receiveShadow = true;
  scene.add(curtain);
}

const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(q.get('model') ?? '/models/cat-adult.glb');
const cat = gltf.scene;
cat.scale.setScalar(M);
cat.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; } });
scene.add(cat);
const mixer = new THREE.AnimationMixer(cat);
const clip = gltf.animations.find((c) => c.name === clipName);
if (!clip) info.textContent = '동작 없음: ' + clipName + ' (있는 것: ' + gltf.animations.map((c) => c.name).join(', ') + ')';
const act = clip ? mixer.clipAction(clip) : null;
act?.play();
const balls = ['toe_L', 'toe_R', 'ftoe_L', 'ftoe_R'].map((n) => cat.getObjectByName(n)!);

// 오르는 빠르기(m/s) = 한 바퀴 거리 / 한 바퀴 시간
const climbSpeed = clipName === 'climb_curtain' ? CLIMB.STRIDE * M / (CLIMB.N / 30) : 0;
const y0 = 0.25, y1 = 1.35;
const speed = Number(q.get('speed') ?? 1);
const freeze = q.get('freeze');
let t = 0;

const camera = new THREE.PerspectiveCamera(35, 1, 0.02, 50);
const controls = new OrbitControls(camera, canvas);
const view = q.get('view') ?? 'q34';
const target = new THREE.Vector3(0, climbing ? 0.85 : 0.2, 0);
const camAt: Record<string, [number, number, number]> = { side: [1.5, 0.75, 0.05], q34: [1.6, 1.25, -1.6], front: [0, 0.9, 2.4], back: [0, 1.0, -2.4] };
camera.position.copy(target).add(new THREE.Vector3(...(camAt[view] ?? camAt.q34)));
controls.target.copy(target);
controls.update();

// 디딘 발 미끄러짐: 커튼 면 가까이(2 cm) 있는 발볼이 '세계에서' 위아래로 움직인 빠르기
const prev = balls.map(() => new THREE.Vector3());
let slipSum = 0, slipT = 0;
const vs: number[] = [];
const median = () => { const a = vs.slice().sort((x, y) => x - y); return (a[a.length >> 1] ?? 0) * 100; };
const tmp = new THREE.Vector3();
function step(dt: number) {
  t += dt;
  mixer.setTime(t);
  const span = (y1 - y0);
  cat.position.y = climbing ? (climbSpeed > 0 ? y0 + ((t * climbSpeed) % span) : 0.8) : 0;
  cat.updateMatrixWorld(true);
  balls.forEach((b, i) => {
    b.getWorldPosition(tmp);
    const onPlane = Math.abs(tmp.z - plane) < 0.006 && Math.abs(prev[i].z - plane) < 0.006; // 면에 붙은 발(6 mm 안)
    if (onPlane && dt > 0 && Math.abs(tmp.y - prev[i].y) < 0.1) { const v = Math.abs(tmp.y - prev[i].y) / dt; slipSum += v * dt; slipT += dt; if (vs.length < 5000) vs.push(v); }
    prev[i].copy(tmp);
  });
}
for (let i = 0; i < 30; i++) step(1 / 30);
slipSum = 0; slipT = 0; vs.length = 0;
if (freeze !== null) { t = 0; step(Number(freeze)); }

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
const timer = new THREE.Timer();
renderer.setAnimationLoop(() => {
  timer.update();
  const dt = freeze !== null ? 0 : Math.min(timer.getDelta(), 0.05) * speed;
  if (dt > 0) step(dt);
  controls.update();
  renderer.render(scene, camera);
  if (clip && q.get('ui') !== '0') {
    info.textContent = `${clipName} · ${clip.duration.toFixed(2)}초 · 오르기 ${(climbSpeed * 100).toFixed(1)} cm/s · 디딘 발 미끄러짐 평균 ${(slipT > 0 ? slipSum / slipT * 100 : 0).toFixed(1)} · 가운데값 ${median().toFixed(1)} cm/s`;
  }
});
(window as unknown as { __clip: unknown }).__clip = { step, slip: () => (slipT > 0 ? slipSum / slipT * 100 : 0), reset() { slipSum = 0; slipT = 0; } };

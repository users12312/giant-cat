// 상점 시험장: 상점 하나를 돌림판 위에 올려 본다.
// 주소: /lab/shop.html?shop=snack|pickaxe &spin=0(멈춤) &ang=도(돌린 각도) &view=3q|front|eye|side|top &miner=0 &clean=1 &bg=회색
import * as THREE from 'three';
import { createSnackShop } from '../src/world/shops/snackShop';
import { createPickaxeShop } from '../src/world/shops/pickaxeShop';
import { createMiner } from '../src/miner/miner';

const q = new URLSearchParams(location.search);
const kind = q.get('shop') === 'pickaxe' ? 'pickaxe' : 'snack';
if (q.has('clean')) document.body.classList.add('clean');
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = !q.has('noshadow');
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(q.get('bg') ? '#' + q.get('bg') : 0xd9d6d2);
scene.add(new THREE.HemisphereLight(0xfff6e8, 0x8a9a6a, 1.5));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(14, 26, 18); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 80 });
scene.add(sun);
const ground = new THREE.Mesh(new THREE.CircleGeometry(11, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8b98a, roughness: 1 }));
ground.receiveShadow = true; scene.add(ground);

const shop = kind === 'snack' ? createSnackShop() : createPickaxeShop();
const turn = new THREE.Group(); scene.add(turn); turn.add(shop.group);
// 크기 비교용 광부(계산대 앞)
if (q.get('miner') !== '0') {
  const m = createMiner(0xf0b030); m.root.scale.setScalar(1.4 / 0.35);
  m.root.position.copy(shop.counter); m.root.position.x += 0.9; m.root.rotation.y = 0.4; turn.add(m.root);
  const m2 = createMiner(0x7fc4ff); m2.root.scale.setScalar(1.4 / 0.35);
  m2.root.position.copy(shop.counter).add(new THREE.Vector3(-1.2, 0, 0.6)); m2.root.rotation.y = Math.PI - 0.3; turn.add(m2.root);
}
document.getElementById('info')!.textContent = `${kind}: 삼각형 ${shop.tris} · 그리기 ${shop.draws}회`;

const camera = new THREE.PerspectiveCamera(40, 1, 0.3, 200);
const view = q.get('view') ?? '3q';
const V: Record<string, [number, number, number, number]> = { // 거리·높이·옆각(도)·보는 높이
  '3q': [21, 8, 30, 3.4], front: [20, 6, 0, 3.4], eye: [11, 2.6, 8, 3.2], side: [20, 6, 90, 3.4], top: [16, 20, 20, 2],
};
const [dist, h, sideDeg, lookY] = V[view] ?? V['3q'];
const a0 = THREE.MathUtils.degToRad(sideDeg);
camera.position.set(Math.sin(a0) * dist, h, Math.cos(a0) * dist);
camera.lookAt(0, lookY, 0);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const spin = q.get('spin') !== '0';
turn.rotation.y = THREE.MathUtils.degToRad(Number(q.get('ang') ?? 0));
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  if (spin) turn.rotation.y += clock.getDelta() * 0.35;
  renderer.render(scene, camera);
});

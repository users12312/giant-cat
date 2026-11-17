// 오르기 0단계 "눈 시험"(docs/오르기-설계.md 3장·8장): 거대 고양이(40배)를 세워 두고 5m 앞에서 털이 어떻게 보이는지 본다.
// 주소: lab/climb.html?spot=paw|chest|flank|face|far|muzzle(수염 보기) · &fur=0|1(털 무늬 겹치기, 기본 1) · &full=1(고화질 모델, 기본은 가벼운 약 1.5만)
//       &furc= &furb=(털 무늬 밝기·요철 세기 시험) · &stats=1(삼각형·그리기) · &clean(단추 숨김, 사진용) · &hour=
// 자리마다 카메라는 털에서 rules.climb.camMin 만큼 떨어지고, 크기 비교용 내 캐릭터(cat2)를 작은 발판 위에 세운다.
import * as THREE from 'three';
import { createQuality, type Tier } from '../../src/core/quality';
import { createCatLod, enableShadowLayer } from '../../src/cat/catLod';
import { LOD_URL, MODEL_URL } from '../../src/cat/stages';
import { applyFurDetail, setFurOn, tuneFur } from '../../src/cat/furDetail';
import { loadAvatar, createAvatar } from '../../src/miner/avatar';
import type { Cat2Miner } from '../../src/miner/cat2';
import { initDevice, isPc } from '../../src/ui/device';
import { RULES, viewFov } from '../../shared/rules';
import { applyLook, SUN_BASE, HEMI_BASE, lookGround } from '../mapLook';

const q = new URLSearchParams(location.search);
if (!q.has('hour')) { q.set('hour', '13'); history.replaceState(null, '', '?' + q.toString()); } // 빛 비교가 되게 낮 13시 고정(mapLook 이 주소를 읽음)
initDevice();
await loadAvatar();
const C = RULES.climb, SIZE = C.catSize, MS = 1.4 / 0.35;
if (q.has('clean')) document.body.classList.add('clean');

// ── 화면·빛(광장과 같은 시간대 빛)
const canvas = document.getElementById('c') as HTMLCanvasElement;
const quality = createQuality({ pc: isPc(), dpr: devicePixelRatio, force: (['high', 'mid', 'low'] as Tier[]).find((t) => t === q.get('q')) ?? null });
const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.antialias, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.enabled = true; renderer.setPixelRatio(quality.pixelRatio());
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 900);
const hemi = new THREE.HemisphereLight(0xfff6e8, 0x8a9a6a, 1.5);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true; sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 260 });
enableShadowLayer(sun);
scene.add(hemi, sun, sun.target);
applyLook(renderer, scene, hemi, sun, false);
function resize() {
  renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight;
  camera.fov = 60 * viewFov(camera.aspect) / RULES.view.fovTall; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// 땅(발밑 마을 자리 대신 풀밭 하나)
const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 64), new THREE.MeshStandardMaterial({ color: 0x9cc06a, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

// ── 거대 고양이(서 있는 자세 idle_stand)
const full = q.get('full') === '1';
const cat = await createCatLod({ lodUrl: LOD_URL.adult, url: MODEL_URL.adult, length: RULES.town.catLength, full });
cat.setScale(SIZE); cat.setDetail(full); cat.play('idle', 0); cat.update(0.01);
scene.add(cat.root);
let furOn = q.get('fur') !== '0';
const furLen = RULES.town.catLength * SIZE;
applyFurDetail(cat.root, furLen); setFurOn(cat.root, furOn);
if (q.has('furc') || q.has('furb')) tuneFur(cat.root, Number(q.get('furc') ?? C.fur.color), Number(q.get('furb') ?? C.fur.bump)); // 세기 시험

// ── 자리: 뼈 → 바깥 방향에서 몸 겉면을 찾아(광선) 카메라를 camMin 만큼 띄운다
cat.root.updateMatrixWorld(true);
const bone = (n: string) => { let b: THREE.Object3D | undefined; cat.root.traverse((o) => { if (!b && o.name === n) b = o; }); return b; };
const wp = (n: string) => bone(n)!.getWorldPosition(new THREE.Vector3());
const fwd = wp('head').sub(wp('hips')).setY(0).normalize(); // 고양이가 보는 쪽(땅 위)
const side = new THREE.Vector3(fwd.z, 0, -fwd.x); // 고양이 왼쪽/오른쪽 중 하나
const meshes: THREE.Object3D[] = []; cat.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.visible && !o.userData.whisker) meshes.push(o); });
// at = 비출 몸 자리(뼈) · dir = 카메라가 있는 쪽 · up = 카메라를 더 올림 · look = 바라볼 곳을 겉면에서 이만큼 옮김(몸을 따라 올려다보게)
interface Spot { at: THREE.Vector3; dir: THREE.Vector3; up: number; look: THREE.Vector3 }
const mixDir = (a: THREE.Vector3, b: THREE.Vector3, k: number, y = 0) => a.clone().multiplyScalar(1 - k).addScaledVector(b, k).setY(y).normalize();
const UP = new THREE.Vector3(0, 1, 0);
const SPOTS: Record<string, () => Spot> = {
  paw: () => ({ at: wp('paw_L').lerp(wp('ftoe_L'), 0.5), dir: mixDir(fwd, side, 0.45, 0.2), up: 0.6, look: UP.clone().multiplyScalar(1.8) }),
  chest: () => ({ at: wp('chest').lerp(wp('neck'), 0.25), dir: mixDir(fwd, side, 0.25, -0.15), up: -1.2, look: UP.clone().multiplyScalar(1.5) }),
  flank: () => ({ at: wp('spine1').lerp(wp('spine2'), 0.5), dir: mixDir(fwd, side, 0.92, 0.05), up: 0, look: fwd.clone().multiplyScalar(4).addScaledVector(UP, 0.8) }),
  face: () => ({ at: wp('head').lerp(wp('jaw'), 0.6).addScaledVector(fwd, furLen * 0.02), dir: mixDir(fwd, side, 0.55, 0.05), up: 0, look: side.clone().multiplyScalar(-1.5).addScaledVector(UP, 0.5) }),
};
const ray = new THREE.Raycaster();
const camAt = new THREE.Vector3(), lookAt = new THREE.Vector3();
const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.9, 0.35, 20), new THREE.MeshStandardMaterial({ color: 0xf6e2b8, roughness: 0.9 }));
pad.castShadow = true; scene.add(pad);
const me = createAvatar(RULES.duel.teamHat[0]) as Cat2Miner;
me.root.scale.setScalar(MS); scene.add(me.root);
let spotName = q.get('spot') ?? 'far';
function goSpot(key: string) {
  spotName = key;
  if (key === 'muzzle') { // 수염 확인용: 얼굴 앞 비스듬히(&d= 거리 m · &sx= 옆으로 m)
    const h = wp('head');
    camAt.copy(h).addScaledVector(fwd, Number(q.get('d') ?? 30)).addScaledVector(side, Number(q.get('sx') ?? 8)); lookAt.copy(h).addScaledVector(fwd, 4).setY(h.y - 2);
    me.root.position.set(0, -100, 0); pad.visible = false;
    return;
  }
  if (key === 'far' || !SPOTS[key]) { // 멀리서 한 장(광장처럼): 고양이 전체
    const c = wp('chest');
    camAt.copy(c).addScaledVector(fwd, furLen * 1.15).addScaledVector(side, furLen * 0.45).setY(9);
    lookAt.copy(c).setY(furLen * 0.42);
    me.root.position.copy(camAt).addScaledVector(fwd, -6).setY(0); pad.visible = false;
    me.root.lookAt(c.x, 0, c.z); me.root.rotation.y += Math.PI;
    return;
  }
  const s = SPOTS[key]();
  ray.set(s.at.clone().addScaledVector(s.dir, 120), s.dir.clone().negate());
  const hit = ray.intersectObjects(meshes, false)[0];
  const surf = hit ? hit.point : s.at;
  camAt.copy(surf).addScaledVector(s.dir, C.camMin).addScaledVector(UP, s.up);
  lookAt.copy(surf).add(s.look);
  // 내 캐릭터: 화면 오른쪽 아래(NDC 0.3,-0.4) 쪽 카메라에서 3.2m 자리에, 작은 발판 위(땅 근처면 땅에)
  camera.position.copy(camAt); camera.lookAt(lookAt); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  const ndc = new THREE.Vector3(0.3, -0.4, 0.5).unproject(camera).sub(camAt).normalize();
  const foot = camAt.clone().addScaledVector(ndc, 3.2).addScaledVector(UP, -0.9);
  const onGround = foot.y < 0.6; if (onGround) foot.y = 0;
  pad.visible = !onGround; pad.position.copy(foot).setY(foot.y - 0.18);
  me.root.position.copy(foot);
  me.root.lookAt(surf.x, foot.y, surf.z);
}
goSpot(spotName);

// ── 단추(사람이 볼 때) · 측정
const bar = document.getElementById('bar')!, info = document.getElementById('info')!;
const mk = (label: string, fn: () => void) => { const b = document.createElement('button'); b.textContent = label; b.onclick = fn; bar.appendChild(b); return b; };
for (const [k, n] of [['far', '멀리'], ['paw', '앞발'], ['chest', '가슴'], ['flank', '옆구리'], ['face', '얼굴'], ['muzzle', '수염']]) mk(n, () => goSpot(k));
const furBtn = mk('털 무늬', () => { furOn = !furOn; setFurOn(cat.root, furOn); furBtn.classList.toggle('on', furOn); });
furBtn.classList.toggle('on', furOn);
const stats = q.has('stats');
if (!stats && q.has('clean')) info.classList.add('hide');

// 카메라: 자리에 고정, 손가락으로 끌면 살짝 둘러보기(최소 거리는 그대로)
let yawOff = 0, pitchOff = 0, drag: [number, number] | null = null;
canvas.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; });
addEventListener('pointerup', () => { drag = null; });
addEventListener('pointermove', (e) => { if (!drag) return; yawOff += (e.clientX - drag[0]) * 0.004; pitchOff = THREE.MathUtils.clamp(pitchOff + (e.clientY - drag[1]) * 0.004, -0.6, 0.6); drag = [e.clientX, e.clientY]; });
const look = new THREE.Vector3();

const clock = new THREE.Clock();
let fullApplied = false;
renderer.setAnimationLoop(() => {
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05);
  quality.adapt(raw);
  cat.update(dt); me.update(dt);
  if (full && cat.fullReady && !fullApplied) { fullApplied = true; applyFurDetail(cat.root, furLen); setFurOn(cat.root, furOn); }
  camera.position.copy(camAt);
  look.copy(lookAt).sub(camAt).applyAxisAngle(new THREE.Vector3(0, 1, 0), yawOff); look.y += pitchOff * look.length();
  camera.lookAt(look.add(camAt));
  hemi.intensity = HEMI_BASE; sun.intensity = SUN_BASE; hemi.groundColor.copy(lookGround.giant);
  sun.target.position.set(0, 20, 0); sun.position.set(fwd.x * 60 + side.x * 45, 90, fwd.z * 60 + side.z * 45); // 고양이 앞·옆 위에서
  if (stats || !q.has('clean')) {
    const d = camera.position.distanceTo(lookAt);
    info.textContent = `${spotName} · 털 무늬 ${furOn ? '켬' : '끔'} · 털까지 ${d.toFixed(1)}m` + (stats ? `\n삼각형 ${renderer.info.render.triangles} · 그리기 ${renderer.info.render.calls}` : '');
  }
  renderer.render(scene, camera);
});
Object.assign(window, { __climb: { scene, renderer, camera, cat, goSpot } });

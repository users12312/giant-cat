// 시장(lab/market.html): 기본 = 놀이 판(marketBoot.ts → marketPlay.ts — 거실 고양이 조작·물리·성장·상인·끝 장면, `?stats=1` 숫자 · `?device=touch` 폰 단추 · `?ui=0` 사진용 · `?npc=0` 상인 없이) ·
// `?preview=1` = 예전 미리보기(구운 시장 + 움직이는 물건 18종 + 크기 비교용 거실 고양이 ×3, 규칙 없음 — 아래 설명은 미리보기).
// 시점: 거실 마지막(어른) 단계 카메라(rules/houseSize stages 끝 cam). ?cam=low = 거실 아기 카메라를 어른 배율만큼 키움(같은 '눈높이 느낌')
// 주소 값: ?spot=entry|fish|plaza|high|dock|grain(처음 자리) · ?cat=0 · ?ui=0(단추 숨김, 사진용) · ?stats=1 · ?catq=lite|full · ?yaw=도 · ?pitch=도 · ?dist=m
// 조작: 끌기 = 둘러보기, 휠 = 거리, WASD = 고양이 걷기(Shift 달리기), R/F = 위·아래(높이 길 보기)
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loadMarket, type MarketMeta } from './marketWorld';
import { loadMarketProps } from './marketProps';
import { captureProbe, applyEnv, contactShadow } from '../house/houseLight';
import { createCat, type Cat } from '../../src/cat/cat';
import { RULES } from '../../shared/rules';
import { urlNum } from '../../shared/urlNum';
import { bootMarket, report as reportOf } from './marketBoot';

const q = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const info = document.getElementById('info')!;
const bar = document.getElementById('bar')!;
if (q.get('ui') === '0') document.body.classList.add('clean');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
// 셰이더 오류 검사(링크 상태·로그 읽기)는 개발 때만: 켜 두면 새 셰이더마다 그 자리에서 컴파일이 끝날 때까지 기다려 시작·첫 와르르가 멈칫함(12-04 최적화, 화면은 같음). ?glcheck=1 = 늘 검사
renderer.debug.checkShaderErrors = import.meta.env.DEV || new URLSearchParams(location.search).has('glcheck');
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping; // 거실과 같은 색 변환
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 1, 0.05, 400);

const ST = RULES.houseSize.stages;
const BIG = ST[ST.length - 1]; // 어른 고양이(실제 크기, 11-26 — 예전엔 ×3 거대 고양이)
const low = q.get('cam') === 'low';
const k = BIG.scale / ST[0].scale; // 2.5: 아기 카메라를 키우는 배수
const CAM = low
  ? { dist: ST[0].cam.dist * k, height: ST[0].cam.height * k, pitch: ST[0].cam.pitch, fov: ST[0].cam.fov }
  : { dist: BIG.cam.dist, height: BIG.cam.height, pitch: BIG.cam.pitch, fov: BIG.cam.fov };

async function main() {
  if (q.get('preview') !== '1') return play();
  const t0 = performance.now();
  const meta: MarketMeta = await (await fetch('/models/market-meta.json')).json();
  renderer.toneMappingExposure = Math.pow(2, meta.exposure);
  const market = await loadMarket(meta);
  scene.add(market.group);
  const props = await loadMarketProps(meta, market, '/models/', false);
  scene.add(props.group);
  const pMid = captureProbe(renderer, scene, new THREE.Vector3(14, 1.2, -10), 256); // 바닥 반사용(광장)
  market.setEnv(pMid.cube);

  // 고양이(어른): 거실 놀이와 같은 크기 식(모델 1 단위 = RULES.house.unit × 배율)
  let cat: Cat | null = null;
  const blob = contactShadow(0.36 * BIG.scale, 0.24 * BIG.scale, 0.5);
  if (q.get('cat') !== '0') {
    const url = (q.get('catq') ?? 'full') === 'lite' ? '/models/cat-adult-lod1.glb' : '/models/cat-adult.glb';
    cat = await createCat({ url, length: 1 });
    const kUnit = cat.speedOf('walk') / (0.60 / (22 / 30));
    cat.setScale(RULES.house.unit * BIG.scale / kUnit);
    cat.play('idle', 0);
    scene.add(cat.root, blob);
  }

  // 시점·자리
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.12; controls.enablePan = false;
  controls.minDistance = 0.6; controls.maxDistance = 30; controls.rotateSpeed = 0.55;
  const pos = new THREE.Vector3();
  let yaw = 0;
  let envAt = new THREE.Vector3(1e9, 0, 0);
  const fwd = (y: number) => new THREE.Vector3(Math.sin(THREE.MathUtils.degToRad(y)), 0, -Math.cos(THREE.MathUtils.degToRad(y)));
  function relight() { // 고양이 자리에서 빛 탐침을 다시 찍음(3 m 넘게 움직이면)
    if (!cat || pos.distanceTo(envAt) < 3) return;
    envAt.copy(pos);
    cat.root.visible = false; blob.visible = false;
    const pr = captureProbe(renderer, scene, pos.clone().add(new THREE.Vector3(0, 0.6, 0)));
    cat.root.visible = true; blob.visible = true;
    applyEnv(cat.root, pr.env, 0.9);
  }
  function placeCat() {
    if (!cat) return;
    cat.root.position.copy(pos);
    const f = fwd(yaw);
    cat.root.rotation.y = Math.atan2(f.x, f.z);
    blob.position.set(pos.x, pos.y + 0.01, pos.z);
    blob.rotation.z = -cat.root.rotation.y + Math.PI / 2;
  }
  function go(name: string) {
    const s = meta.spots[name] ?? meta.spots.entry;
    pos.set(s.pos[0], s.pos[1], s.pos[2]);
    // 주소 숫자는 NaN·Infinity 면 기본값, 아니면 범위 안으로(거리는 둘러보기 min·max 와 같게)
    yaw = urlNum(q, 'yaw', s.yaw, -360, 360);
    const pitch = THREE.MathUtils.degToRad(urlNum(q, 'pitch', s.cam?.pitch ?? CAM.pitch, -89, 89));
    const dist = urlNum(q, 'dist', s.cam?.dist ?? CAM.dist, controls.minDistance, controls.maxDistance);
    const tgt = pos.clone().add(new THREE.Vector3(0, CAM.height, 0));
    controls.target.copy(tgt);
    camera.position.copy(tgt).addScaledVector(fwd(yaw), -dist * Math.cos(pitch)).add(new THREE.Vector3(0, dist * Math.sin(pitch), 0));
    controls.update();
    placeCat(); envAt.set(1e9, 0, 0); relight();
    mark(name);
  }

  // 키보드: 카메라가 보는 쪽 기준으로 걷기
  const keys = new Set<string>();
  addEventListener('keydown', (e) => keys.add(e.code));
  addEventListener('keyup', (e) => keys.delete(e.code));
  let walking = false;
  function move(dt: number) {
    const f = new THREE.Vector3().subVectors(controls.target, camera.position).setY(0).normalize();
    const r = new THREE.Vector3(-f.z, 0, f.x);
    const v = new THREE.Vector3();
    if (keys.has('KeyW')) v.add(f); if (keys.has('KeyS')) v.sub(f);
    if (keys.has('KeyD')) v.add(r); if (keys.has('KeyA')) v.sub(r);
    const up = (keys.has('KeyR') ? 1 : 0) - (keys.has('KeyF') ? 1 : 0);
    const moving = v.lengthSq() > 0;
    if (moving) {
      const sp = keys.has('ShiftLeft') ? BIG.run : BIG.walk;
      v.normalize().multiplyScalar(sp * dt);
      pos.add(v); camera.position.add(v); controls.target.add(v);
      yaw = THREE.MathUtils.radToDeg(Math.atan2(v.x, -v.z));
    }
    if (up) { const d = up * 1.5 * dt; pos.y = Math.max(0, pos.y + d); camera.position.y += d; controls.target.y += d; }
    if (moving !== walking && cat) { cat.play(moving ? (keys.has('ShiftLeft') ? 'run' : 'walk') : 'idle', 0.2); walking = moving; }
    if (moving || up) { placeCat(); relight(); }
  }

  // 단추(시점 자리)
  const names: [string, string][] = [['entry', '입구'], ['fish', '생선'], ['plaza', '광장 위'], ['high', '높이 길'], ['grain', '곡물'], ['dock', '하역장']];
  const btns = names.filter(([n]) => n in meta.spots).map(([n, label]) => {
    const b = document.createElement('button'); b.textContent = label; b.dataset.n = n;
    b.onclick = () => go(n); bar.appendChild(b); return b;
  });
  function mark(n: string) { for (const b of btns) b.classList.toggle('on', b.dataset.n === n); }

  resize();
  go(q.get('spot') ?? 'entry');
  const clock = new THREE.Timer();
  let frames = 0;
  renderer.setAnimationLoop(() => {
    clock.update();
    const dt = Math.min(clock.getDelta(), 0.05);
    move(dt);
    controls.update();
    cat?.update(dt);
    renderer.render(scene, camera);
    if (++frames === 30) report(t0, { 시장: market.group, 물건: props.group, 고양이: cat?.root });
    if (q.get('stats') === '1' && frames % 15 === 0) {
      const r = renderer.info.render;
      info.textContent = `삼각형 ${r.triangles} · 그리기 ${r.calls} · 물건 ${props.count}개(${props.tris}삼각형) · 진열 ${props.decoTris}삼각형`;
    }
  });
  addEventListener('resize', resize);
}

/** 놀이 판(marketBoot): 거실과 같게 첫 터치·클릭에 전체 화면(시험 자동화는 ?fs=0) */
async function play() {
  bar.style.display = 'none';
  if (q.get('fs') !== '0' && document.documentElement.requestFullscreen) {
    addEventListener('pointerdown', () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); }, { once: true, capture: true });
  }
  const mk = await bootMarket({ renderer, camera, canvas, q, info });
  if (q.get('story') === '1') void mk.api.story(); // 시장 첫 화면 자막(거실에서 이어 올 때와 같게 — 이 시험장은 주소로만)
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 1 ? CAM.fov + 12 : CAM.fov;
  camera.updateProjectionMatrix();
}

function report(t0: number, parts: Record<string, THREE.Object3D | undefined>) { reportOf(renderer, info, q, t0, parts); }

main().catch((e) => { info.textContent = '불러오기 실패: ' + e.message; console.error(e); });

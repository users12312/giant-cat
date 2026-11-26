// 시장(lab/market.html): 기본 = 놀이 판(marketPlay.ts — 거실 고양이 조작·물리·성장·끝 장면, `?stats=1` 숫자 · `?device=touch` 폰 단추 · `?ui=0` 사진용) ·
// `?preview=1` = 예전 미리보기(구운 시장 + 움직이는 물건 18종 + 크기 비교용 거실 고양이 ×3, 규칙 없음 — 아래 설명은 미리보기).
// 시점: 거실 ×3 단계 카메라(rules/houseSize stages[3].cam: 거리 2.9 · 높이 1.15 · 19° 내려다봄). ?cam=low = 거실 아기 카메라를 7.5배(같은 '눈높이 느낌')
// 주소 값: ?spot=entry|fish|plaza|high|dock|grain(처음 자리) · ?cat=0 · ?ui=0(단추 숨김, 사진용) · ?stats=1 · ?catq=lite|full · ?yaw=도 · ?pitch=도 · ?dist=m
// 조작: 끌기 = 둘러보기, 휠 = 거리, WASD = 고양이 걷기(Shift 달리기), R/F = 위·아래(높이 길 보기)
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loadMarket, type MarketMeta } from './marketWorld';
import { loadMarketProps } from './marketProps';
import { captureProbe, applyEnv, contactShadow } from '../house/houseLight';
import { createCat, type Cat } from '../../src/cat/cat';
import { RULES } from '../../shared/rules';
import { createMarketPlay } from './marketPlay';

const q = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const info = document.getElementById('info')!;
const bar = document.getElementById('bar')!;
if (q.get('ui') === '0') document.body.classList.add('clean');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping; // 거실과 같은 색 변환
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 1, 0.05, 400);

const ST = RULES.houseSize.stages;
const BIG = ST[ST.length - 1]; // ×3 거대 고양이
const low = q.get('cam') === 'low';
const k = BIG.scale / ST[0].scale; // 7.5: 아기 카메라를 키우는 배수
const CAM = low
  ? { dist: ST[0].cam.dist * k, height: ST[0].cam.height * k, pitch: ST[0].cam.pitch, fov: ST[0].cam.fov }
  : { dist: BIG.cam.dist, height: BIG.cam.height, pitch: BIG.cam.pitch, fov: BIG.cam.fov };

async function main() {
  const t0 = performance.now();
  const meta: MarketMeta = await (await fetch('/models/market-meta.json')).json();
  renderer.toneMappingExposure = Math.pow(2, meta.exposure);
  const market = await loadMarket(meta);
  scene.add(market.group);
  const playMode = q.get('preview') !== '1';
  const props = await loadMarketProps(meta, market, '/models/', playMode);
  scene.add(props.group);
  if (playMode) return play(meta, market, props, t0);
  const pMid = captureProbe(renderer, scene, new THREE.Vector3(14, 1.2, -10), 256); // 바닥 반사용(광장)
  market.setEnv(pMid.cube);

  // 고양이(×3): 거실 놀이와 같은 크기 식(모델 1 단위 = RULES.house.unit × 3)
  let cat: Cat | null = null;
  const blob = contactShadow(1.3, 0.7, 0.5);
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
    yaw = Number(q.get('yaw') ?? s.yaw);
    const pitch = THREE.MathUtils.degToRad(Number(q.get('pitch') ?? s.cam?.pitch ?? CAM.pitch));
    const dist = Number(q.get('dist') ?? s.cam?.dist ?? CAM.dist);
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

/** 놀이 판: 거실 고양이 조작·물리·게이지·끝 장면(marketPlay) */
async function play(meta: MarketMeta, market: Awaited<ReturnType<typeof loadMarket>>, props: Awaited<ReturnType<typeof loadMarketProps>>, t0: number) {
  bar.style.display = 'none';
  const pMid = captureProbe(renderer, scene, new THREE.Vector3(14, 1.2, -10), 256); // 바닥 반사용(광장)
  market.setEnv(pMid.cube);
  const touch = matchMedia('(pointer: coarse)').matches || q.get('device') === 'touch';
  if (q.get('fs') !== '0' && document.documentElement.requestFullscreen) { // 거실과 같게: 첫 터치·클릭에 전체 화면(시험 자동화는 ?fs=0)
    addEventListener('pointerdown', () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); }, { once: true, capture: true });
  }
  const catUrl = (q.get('catq') ?? 'full') === 'lite' ? '/models/cat-adult-lod1.glb' : '/models/cat-adult.glb';
  const api = await createMarketPlay({ renderer, scene, camera, canvas, meta, market, props, catUrl, touchUi: touch });
  Object.assign(window as unknown as Record<string, unknown>, { __market: api, __marketR: renderer }); // 시험 도구(tools/market-play-test.mjs)
  resize();
  const clock = new THREE.Timer();
  let frames = 0;
  renderer.setAnimationLoop(() => {
    clock.update();
    const dt = Math.min(clock.getDelta(), 0.05);
    api.update(dt);
    renderer.render(scene, camera);
    if (++frames === 30) report(t0, { 시장: market.group, 진열: props.group, 고양이: api.player.cat.root });
    if (q.get('stats') === '1' && frames % 15 === 0) {
      const r = renderer.info.render;
      info.textContent = `삼각형 ${r.triangles} · 그리기 ${r.calls} · 깨어 있는 물체 ${api.physics.awakeCount()}`;
    }
  });
  addEventListener('resize', resize);
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 1 ? CAM.fov + 12 : CAM.fov;
  camera.updateProjectionMatrix();
}

/** 숫자 재기: 화면 한 장의 삼각형·그리기, 부분별 삼각형, 받은 양 */
function report(t0: number, parts: Record<string, THREE.Object3D | undefined>) {
  const r = renderer.info.render;
  const each = Object.entries(parts).filter(([, o]) => o).map(([name, o]) => {
    let tri = 0, n = 0;
    o!.traverse((m) => {
      const g = (m as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
      if (!(m as THREE.Mesh).isMesh || !g || !m.visible) return;
      const c = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
      tri += (g.index ? g.index.count : g.getAttribute('position').count) / 3 * c; n++;
    });
    return `${name} ${Math.round(tri)}삼각형/${n}개`;
  }).join(' · ');
  let bytes = 0;
  const files: string[] = [];
  for (const e of performance.getEntriesByType('resource') as PerformanceResourceTiming[]) {
    if (/\/models\/market/.test(e.name)) { const b = e.transferSize || e.encodedBodySize; bytes += b; files.push(`${e.name.split('/').pop()} ${(b / 1024).toFixed(0)}KB`); }
  }
  const msg = `삼각형 ${r.triangles} · 그리기 ${r.calls} · 시장 받은 양 ${(bytes / 1048576).toFixed(2)}MB · 준비 ${((performance.now() - t0) / 1000).toFixed(1)}s`;
  console.log('[market]', msg, '|', each, '|', files.join(', '));
  if (q.get('stats') === '1') info.textContent = msg;
}

main().catch((e) => { info.textContent = '불러오기 실패: ' + e.message; console.error(e); });

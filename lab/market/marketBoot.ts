// 시장 놀이 판 띄우기(11-26): 구운 시장·물건을 받아 새 장면에 놓고 놀이(marketPlay)를 붙여 매 화면 돌림.
// 두 곳에서 부름: lab/market.html 놀이 판(marketMain) · 거실 끝 장면 뒤 같은 화면에서 이어 들어올 때(lab/house/houseToMarket.ts — 거실 renderer·canvas·카메라를 그대로 씀).
// 시장 자산 받기 목록(marketFiles)은 거실 하는 동안 미리 받기(prefetch)에도 씀.
import * as THREE from 'three';
import { loadMarket, type MarketMeta } from './marketWorld';
import { loadMarketProps } from './marketProps';
import { captureProbe } from '../house/houseLight';
import { createMarketPlay } from './marketPlay';
import { afterRender } from './marketSnap';
import type { HouseCarry } from './marketHud';
import { HR } from '../../shared/houseScale';
import { createBigcat } from './bigcat';
import { RULES } from '../../shared/rules';
import { quickView } from '../quick/quickView';

/** 라이트맵 파일 이름(폴더·'..' 없이 이름.그림확장자) */
const LM_NAME = /^(?!.*\.\.)[A-Za-z0-9_-][A-Za-z0-9._-]*\.(webp|png|jpe?g|ktx2)$/;

export interface BootOpts {
  renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement;
  q: URLSearchParams; info: HTMLElement;
  /** 거실에서 이어 들어옴(거실 결과) */
  from?: HouseCarry | null;
  catUrl?: string;
  /** 빠른 판(lab/quick/quickMarket): 말썽 가득 → 빅캣을 붙이지 않음(빠른 판이 빅캣 단계에서 직접 부름) */
  quick?: boolean;
}

/** 시장이 받는 파일(meta 를 읽은 뒤): 미리 받기용. 라이트맵은 같은 출처 base 바로 아래 그림 파일만, 최대 pre.lm 개(메타가 깨져도 엉뚱한 곳·많은 파일을 받지 않게) */
export function marketFiles(meta: MarketMeta, base = '/models/') {
  const lmIn = meta && typeof meta.lm === 'object' && meta.lm ? Object.values(meta.lm as Record<string, { file?: unknown } | null>) : [];
  const lm = lmIn.map((v) => v?.file)
    .filter((f): f is string => typeof f === 'string' && f.startsWith(base) && LM_NAME.test(f.slice(base.length)))
    .slice(0, RULES.houseMarket.fromHouse.pre.lm);
  return [base + 'market.glb', base + 'market-props.glb', base + 'market-solids.json', base + 'market-person-lod.bin', ...lm];
}

export async function bootMarket(o: BootOpts) {
  const t0 = performance.now();
  const { renderer, camera, canvas, q } = o;
  const scene = new THREE.Scene();
  const meta: MarketMeta = await (await fetch('/models/market-meta.json')).json();
  renderer.toneMappingExposure = Math.pow(2, meta.exposure);
  renderer.toneMapping = THREE.NeutralToneMapping;
  camera.far = 400;
  const market = await loadMarket(meta);
  scene.add(market.group);
  const props = await loadMarketProps(meta, market, '/models/', true);
  scene.add(props.group);
  const pMid = captureProbe(renderer, scene, new THREE.Vector3(14, 1.2, -10), 256); // 바닥 반사용(광장)
  market.setEnv(pMid.cube);
  const touch = matchMedia('(pointer: coarse)').matches || q.get('device') === 'touch';
  const catUrl = o.catUrl ?? ((q.get('catq') ?? 'full') === 'lite' ? '/models/cat-adult-lod1.glb' : '/models/cat-adult.glb');
  const api = await createMarketPlay({ renderer, scene, camera, canvas, meta, market, props, catUrl, touchUi: touch, from: o.from, npc: q.get('npc') !== '0' });
  // 말썽 가득 → 빅캣 20초(lab/market/bigcat.ts) → 천창 끝 장면 · `?bigcat=0` = 예전처럼 바로 천창 끝(시험 tools/market-play-test.mjs)
  const big = createBigcat({ api, scene, market, props });
  // 엔딩(11-26 lab/market/endWin·endFail): 시험 손잡이 window.__ending(marketPlay) — 상태·건너뛰기·이동장/낮잠 바로 보기
  if (o.quick) api.setFull(() => {}); else if (q.get('bigcat') !== '0') api.setFull(() => big.start());
  api.bigLen = () => big.len(); api.bigCount = () => big.count(); api.bigOn = () => big.running; // 엔딩은 하나만(빅캣 ↔ 실패 엔딩)
  api.onRestart = () => big.reset();
  Object.assign(window as unknown as Record<string, unknown>, { __market: api, __marketR: renderer, __bigcat: big }); // 시험 도구(tools/market-play-test.mjs · bigcat-test.mjs)
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 1 ? HR.cam.fovTall : HR.cam.fov; camera.near = HR.cam.near; // 시장 = 어른 고양이 카메라(rules houseMarket stages[0].cam)
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener('resize', resize);
  const clock = new THREE.Timer();
  let frames = 0;
  renderer.setAnimationLoop(() => {
    clock.update();
    const dt = Math.min(clock.getDelta(), 0.05);
    quickView.tick?.(dt);
    if (quickView.scene && quickView.camera) { renderer.render(quickView.scene, quickView.camera); return; } // 빠른 판 강화소(받침대 장면)
    if (quickView.pause) { renderer.render(api.view ?? scene, camera); return; } // 빠른 판 정산: 멈춘 장면
    api.update(dt);
    big.update(dt); // 빅캣: 부서짐·먼지·흔들림(카메라를 조작 뒤에 흔듦)
    renderer.render(api.view ?? scene, camera); // 이김 엔딩 꿈(거실) 동안은 그 장면(lab/market/endWin.ts)
    afterRender(canvas); // 결과 카드 [사진 저장]이 기다리면 이 화면을 복사(marketSnap)
    big.measure(renderer.info); // 시험 손잡이 __bigcat.perf(): 빅캣·엔딩 단계별 삼각형·그리기
    if (++frames === 30) report(renderer, o.info, q, t0, { 시장: market.group, 진열: props.group, 고양이: api.player.cat.root });
    if (q.get('stats') === '1' && frames % 15 === 0) {
      const r = renderer.info.render;
      o.info.textContent = `삼각형 ${r.triangles} · 그리기 ${r.calls} · 깨어 있는 물체 ${api.physics.awakeCount()}`;
    }
  });
  return { api, scene, big };
}

/** 숫자 재기: 화면 한 장의 삼각형·그리기, 부분별 삼각형, 받은 양 */
export function report(renderer: THREE.WebGLRenderer, info: HTMLElement, q: URLSearchParams, t0: number, parts: Record<string, THREE.Object3D | undefined>) {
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

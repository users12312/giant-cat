// 고양이 단계별 모델(LOD): 가벼운 모델(약 1.5만)로 먼저 뜨고, 고화질(약 5.2만)은 뒤에서 받아 가까울 때만 보인다.
// 고화질이 보일 때 그림자는 가벼운 모델이 대신 드리운다.
//  - enableShadowLayer(sun) 를 불렀으면: 가벼운 모델을 레이어 1로 옮겨 그림자 판에만 그린다(본 화면엔 안 그림)
//  - 안 불렀으면(예전 방식): 가벼운 모델은 색·깊이를 안 쓰고 본 화면에도 그려진다
// 겉모습은 createCat 의 Cat 과 같다(진화 연출·동작·시선·모양 키 그대로).
// 가벼운 모델은 늘 갱신(고화질이 보일 때도 그림자를 드리우므로). 숨은 고화질은 HIDDEN_STEP 마다 몰아서 갱신하고,
// 보이기 직전·동작을 바꾸기 직전에 남은 시간을 채워 두 모델의 동작 시간을 맞춘다(바꿀 때 튀지 않게).
import * as THREE from 'three';
import { createCat, Cat, CatAction } from './cat';
import { paintCoat } from './coatShader';
import type { CoatDesign } from '../../shared/coat';

/** 숨은 고화질 모델을 몰아서 갱신하는 간격(초) */
const HIDDEN_STEP = 0.2;
/** 그림자 카메라만 보는 레이어 */
const SHADOW_LAYER = 1;

export interface CatLod extends Cat {
  /** 고화질 모델이 도착했는지 */
  readonly fullReady: boolean;
  /** 고화질을 보일지 (도착 전이면 무시되고 도착하면 적용) */
  setDetail(full: boolean): void;
  /** 오늘의 털 디자인(색조·채도·명도)을 입힌다. 가벼운 모델·고화질 모델 둘 다(고화질이 나중에 와도 도착하면 입힘) */
  setCoat(design: CoatDesign): void;
}

// 레이어 방식이 켜졌는지(enableShadowLayer 를 불렀을 때만). 켜지면 이미 만든 고양이도 다시 적용
let layerMode = false;
const reapply: (() => void)[] = [];

/** 해 빛을 만든 뒤 한 번 부른다: 그림자 카메라가 레이어 1(그림자 전용 가벼운 고양이)도 보게 한다 */
export function enableShadowLayer(light: THREE.DirectionalLight): void {
  light.shadow.camera.layers.enable(SHADOW_LAYER);
  if (layerMode) return;
  layerMode = true;
  for (const f of reapply) f();
}

/** 냥님은 안개를 안 받는다(거대할 때 색이 바래 녹색빛 도는 것 방지). 재질마다 fog 끄기 */
function noFog(root: THREE.Object3D) {
  root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; for (const mt of (Array.isArray(m.material) ? m.material : [m.material]) as (THREE.Material & { fog?: boolean })[]) { mt.fog = false; mt.needsUpdate = true; } });
}

/** full = false 면 고화질을 받지 않는다(약한 폰, quality.fullCat). farNoShadow = 고화질이 안 보일 때(멀 때)는 진짜 그림자도 안 드리움(그림자 판 삼각형 아낌, 대신 바닥 동그라미는 부르는 쪽이) */
export async function createCatLod(opts: { lodUrl: string; url: string; length?: number; full?: boolean; farNoShadow?: boolean }): Promise<CatLod> {
  const lite = await createCat({ url: opts.lodUrl, length: opts.length });
  let full: Cat | null = null;
  let wantFull = false;
  let lag = 0; // 숨은 고화질이 아직 못 받은 시간(초)
  noFog(lite.root);
  const root = new THREE.Group(); root.name = 'cat'; root.add(lite.root);
  const shapes = new Map<string, number>();
  let look: [THREE.Vector3 | null, boolean] = [null, false];
  let coat: CoatDesign | null = null; // 입히라고 받은 털 디자인(고화질이 늦게 와도 그때 입힘)
  const liteMats: THREE.Material[] = [];
  const liteMeshes: THREE.Object3D[] = [];
  lite.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh || (o as THREE.LineSegments).isLineSegments) { liteMeshes.push(m); liteMats.push(...(Array.isArray(m.material) ? m.material : [m.material])); } });
  const setCast = (c: Cat, on: boolean) => c.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.noShadow) o.castShadow = on; }); // 수염(noShadow)은 그림자 없음

  /** 숨은 고화질에 밀린 시간을 채운다 */
  function flush() { if (full && lag > 0) { full.update(lag); lag = 0; } }

  function apply() {
    const f = !!full && wantFull;
    if (f) flush(); // 보이기 직전에 동작 시간 맞추기
    if (full) full.root.visible = f;
    if (layerMode) {
      // 고화질이 보이면: 가벼운 모델은 레이어 1(그림자 판에만 그려짐)
      for (const m of liteMats) { m.colorWrite = true; m.depthWrite = true; }
      for (const o of liteMeshes) o.layers.set(f ? SHADOW_LAYER : 0);
    } else {
      // 예전 방식: 가벼운 모델은 색·깊이를 안 쓴다
      for (const m of liteMats) { m.colorWrite = !f; m.depthWrite = !f; }
    }
    if (full) setCast(full, false);
    setCast(lite, f || !opts.farNoShadow);
  }
  reapply.push(() => { if (full) apply(); }); // 고화질이 오기 전엔 apply 를 한 번도 안 부르던 예전 동작 그대로
  if (opts.farNoShadow) setCast(lite, false); // 고화질이 올 때까지(멀리 보일 때와 같게) 그림자 없음
  if (opts.full !== false) createCat({ url: opts.url, length: opts.length }).then((c) => {
    c.play(lite.current(), 0);
    for (const [k, v] of shapes) c.setShape(k, v);
    c.setLookTarget(look[0], look[1]);
    noFog(c.root); c.root.visible = false; root.add(c.root); full = c; lag = 0; apply();
    if (coat) paintCoat(c.root, coat);
  }).catch((e) => console.warn('고화질 고양이 불러오기 실패', e));

  const both = (fn: (c: Cat) => void) => { fn(lite); if (full) fn(full); };
  return {
    root,
    get available() { return lite.available; },
    get fullReady() { return !!full; },
    play: (a: CatAction, fade?: number) => { flush(); both((c) => c.play(a, fade)); },
    current: () => lite.current(),
    setLookTarget: (p, engaged = false) => { look = [p, engaged]; both((c) => c.setLookTarget(p, engaged)); },
    setScale: (s) => root.scale.setScalar(s),
    setShape: (n, v) => { shapes.set(n, v); both((c) => c.setShape(n, v)); },
    speedOf: (a) => lite.speedOf(a) * root.scale.x,
    update(dt) {
      lite.update(dt);
      if (!full) return;
      if (full.root.visible) { flush(); full.update(dt); return; }
      lag += dt;
      if (lag >= HIDDEN_STEP) flush();
    },
    setDetail(f) { if (f !== wantFull) { wantFull = f; apply(); } },
    setCoat(d) { coat = d; paintCoat(lite.root, d); if (full) paintCoat(full.root, d); },
  };
}

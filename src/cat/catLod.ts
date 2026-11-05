// 고양이 단계별 모델(LOD): 가벼운 모델(약 1.5만)로 먼저 뜨고, 고화질(약 5.2만)은 뒤에서 받아 가까울 때만 보인다.
// 고화질이 보일 때 그림자는 가벼운 모델이 대신 드리운다(가벼운 모델은 색·깊이를 안 쓰고 그림자 판에만 그려짐).
// 겉모습은 createCat 의 Cat 과 같다(진화 연출·동작·시선·모양 키 그대로). 두 모델의 동작을 같이 돌려 바꿀 때 튀지 않게 한다.
import * as THREE from 'three';
import { createCat, Cat, CatAction } from './cat';
import { paintCoat } from './coatShader';
import type { CoatDesign } from '../../shared/coat';

export interface CatLod extends Cat {
  /** 고화질 모델이 도착했는지 */
  readonly fullReady: boolean;
  /** 고화질을 보일지 (도착 전이면 무시되고 도착하면 적용) */
  setDetail(full: boolean): void;
  /** 오늘의 털 디자인(색조·채도·명도)을 입힌다. 가벼운 모델·고화질 모델 둘 다(고화질이 나중에 와도 도착하면 입힘) */
  setCoat(design: CoatDesign): void;
}

/** 냥님은 안개를 안 받는다(거대할 때 색이 바래 녹색빛 도는 것 방지). 재질마다 fog 끄기 */
function noFog(root: THREE.Object3D) {
  root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; for (const mt of (Array.isArray(m.material) ? m.material : [m.material]) as (THREE.Material & { fog?: boolean })[]) { mt.fog = false; mt.needsUpdate = true; } });
}

export async function createCatLod(opts: { lodUrl: string; url: string; length?: number }): Promise<CatLod> {
  const lite = await createCat({ url: opts.lodUrl, length: opts.length });
  let full: Cat | null = null;
  let wantFull = false;
  noFog(lite.root);
  const root = new THREE.Group(); root.name = 'cat'; root.add(lite.root);
  const shapes = new Map<string, number>();
  let look: [THREE.Vector3 | null, boolean] = [null, false];
  let coat: CoatDesign | null = null; // 입히라고 받은 털 디자인(고화질이 늦게 와도 그때 입힘)
  const liteMats: THREE.Material[] = [];
  lite.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) liteMats.push(...(Array.isArray(m.material) ? m.material : [m.material])); });
  const setCast = (c: Cat, on: boolean) => c.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = on; });

  function apply() {
    const f = !!full && wantFull;
    if (full) full.root.visible = f;
    // 고화질이 보이면: 가벼운 모델은 그림자 판에만 그린다
    for (const m of liteMats) { m.colorWrite = !f; m.depthWrite = !f; }
    if (full) setCast(full, false);
    setCast(lite, true);
  }
  createCat({ url: opts.url, length: opts.length }).then((c) => {
    c.play(lite.current(), 0);
    for (const [k, v] of shapes) c.setShape(k, v);
    c.setLookTarget(look[0], look[1]);
    noFog(c.root); c.root.visible = false; root.add(c.root); full = c; apply();
    if (coat) paintCoat(c.root, coat);
  }).catch((e) => console.warn('고화질 고양이 불러오기 실패', e));

  const both = (fn: (c: Cat) => void) => { fn(lite); if (full) fn(full); };
  return {
    root,
    get available() { return lite.available; },
    get fullReady() { return !!full; },
    play: (a: CatAction, fade?: number) => both((c) => c.play(a, fade)),
    current: () => lite.current(),
    setLookTarget: (p, engaged = false) => { look = [p, engaged]; both((c) => c.setLookTarget(p, engaged)); },
    setScale: (s) => root.scale.setScalar(s),
    setShape: (n, v) => { shapes.set(n, v); both((c) => c.setShape(n, v)); },
    speedOf: (a) => lite.speedOf(a) * root.scale.x,
    update: (dt) => both((c) => c.update(dt)),
    setDetail(f) { if (f !== wantFull) { wantFull = f; apply(); } },
    setCoat(d) { coat = d; paintCoat(lite.root, d); if (full) paintCoat(full.root, d); },
  };
}

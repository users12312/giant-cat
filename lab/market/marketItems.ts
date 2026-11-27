// 시장 움직이는 물건 110자리(market-meta.json props, 모델 18종 market-props.glb) → 거실 물리(lab/house/catPhysics.ts)가 받는 ItemSpec 목록 + 그리기.
// 그리기: 18종을 BatchedMesh 하나로 한 번(11-27, 전엔 종류마다 InstancedMesh 18번). 물리는 대리 물체(view)를 옮기고 flush 가 행렬을 옮겨 적음(거실 catMore 와 같은 흐름).
// 모양: 모델 둘레 상자(원점 = 바닥 가운데)에서 — 공(귤·사과·양배추) · 원기둥(양동이·대야·그릇 탑·시루·의자·소쿠리) · 상자(그 밖). 모양 가운데로 옮긴 모델을 그림.
// 밝기: 놓인 자리 둘레의 구운 빛(marketProps.lightAt)을 인스턴스 색으로(미리보기와 같음). 깨지는 것(그릇 탑·시루)은 거실 catShatter 가 원래 모양을 잘라 조각을 만듦.
// 점수·필요 크기·먹기 = shared/rules/houseMarket.ts items(종류 이름 · 광장 앞 상자 벽은 'wallcrate').
import * as THREE from 'three';
import type { ItemSpec, ItemMat, ItemModel } from '../house/catItems';
import { RULES } from '../../shared/rules';
import { propMat, type MarketProps } from './marketProps';
import type { MarketMeta } from './marketWorld';

type Kind = { label: string; mat: ItemMat; mass: number; shape: 'ball' | 'cyl' | 'box'; breakable?: boolean };
/** 종류별 물리(무게 kg · 재질 = 소리·마찰) — 점수는 rules */
const KINDS: Record<string, Kind> = {
  crate: { label: '플라스틱 상자', mat: 'plastic', mass: 1.4, shape: 'box' },
  tangerine: { label: '귤', mat: 'fruit', mass: 0.12, shape: 'ball' },
  apple: { label: '사과', mat: 'fruit', mass: 0.25, shape: 'ball' },
  basket: { label: '소쿠리', mat: 'plastic', mass: 0.35, shape: 'cyl' },
  scallion: { label: '대파', mat: 'soft', mass: 0.3, shape: 'box' },
  radish: { label: '무', mat: 'fruit', mass: 1.0, shape: 'box' },
  cabbage: { label: '양배추', mat: 'fruit', mass: 1.4, shape: 'ball' },
  bucket: { label: '양동이', mat: 'plastic', mass: 1.6, shape: 'cyl' },
  fishbox: { label: '생선 상자', mat: 'paper', mass: 0.6, shape: 'box' },
  mackerel: { label: '고등어', mat: 'fruit', mass: 0.4, shape: 'box' },
  fishchunk: { label: '생선 토막', mat: 'fruit', mass: 0.3, shape: 'box' },
  tteok: { label: '떡 쟁반', mat: 'soft', mass: 0.5, shape: 'box' },
  siru: { label: '시루', mat: 'ceramic', mass: 1.8, shape: 'cyl', breakable: true },
  ricesack: { label: '쌀자루', mat: 'soft', mass: 20, shape: 'box' },
  bowls: { label: '그릇 탑', mat: 'ceramic', mass: 1.5, shape: 'cyl', breakable: true },
  basin: { label: '대야', mat: 'plastic', mass: 1.0, shape: 'cyl' },
  cart: { label: '손수레', mat: 'wood', mass: 24, shape: 'box' },
  stool: { label: '둥근 의자', mat: 'plastic', mass: 1.0, shape: 'cyl' },
};
const MR = RULES.houseMarket;
/** 광장 앞 상자 벽(설계 장치 E): 이 자리 상자는 'wallcrate'(×5 부터 밀림) */
const isWall = (p: { m: string; p: number[] }) => p.m === 'crate' && Math.abs(p.p[0] - MR.gate.x) < 0.3 && Math.abs(p.p[2] - MR.gate.z) < 1;

/** 물건 id('crate3', 'wallcrate1' …) → 규칙 표 */
export function marketRule(id: string) {
  const T = MR.items;
  return T[id.replace(/\d+$/, '')] ?? { need: 0, pts: 1 };
}

export function buildMarketItems(scene: THREE.Scene, meta: MarketMeta, props: MarketProps, env: (x: number, z: number) => THREE.Texture | null) {
  const items: ItemSpec[] = [];
  const models: Record<string, ItemModel> = {};
  const plan = new Map<string, MarketMeta['props']>();
  for (const p of meta.props) { if (!plan.has(p.m)) plan.set(p.m, []); plan.get(p.m)!.push(p); }
  // 모양(종류마다 가운데로 옮김) → 한 BatchedMesh 크기
  const geos = new Map<string, { geo: THREE.BufferGeometry; c: THREE.Vector3; sz: THREE.Vector3; bb: THREE.Box3 }>();
  let nV = 0, nI = 0, nInst = 0;
  for (const [kind, list] of plan) {
    const g0 = props.geos.get(kind);
    if (!KINDS[kind] || !g0) { console.warn('[market] 물건 모양 없음', kind); continue; }
    g0.computeBoundingBox();
    const bb = g0.boundingBox!, c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
    const geo = sameAttrs(g0.clone().translate(-c.x, -c.y, -c.z)); // 모양 가운데 = 물리 몸 가운데
    geos.set(kind, { geo, c, sz, bb });
    nV += geo.getAttribute('position').count; nI += geo.index!.count; nInst += list.length;
  }
  const bm = new THREE.BatchedMesh(nInst, nV, nI, propMat());
  bm.name = 'mi_items'; bm.frustumCulled = false; bm.sortObjects = false; // 물건마다 화면 밖이면 안 그림(perObjectFrustumCulled) · 모두 한 번에 그림
  const rows: { proxy: THREE.Object3D; id: number; shown: boolean }[] = [];
  const count: Record<string, number> = {};
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  let tris = 0;
  for (const [kind, list] of plan) {
    const K = KINDS[kind], G = geos.get(kind);
    if (!K || !G) continue;
    const { geo, c, sz, bb } = G, gid = bm.addGeometry(geo);
    const R = Math.max(sz.x, sz.z) / 2;
    const shape: ItemSpec['shape'] = K.shape === 'ball' ? { kind: 'ball', r: Math.max(sz.x, sz.y, sz.z) / 2 }
      : K.shape === 'cyl' ? { kind: 'cyl', r: R, h: sz.y } : { kind: 'box', x: sz.x, y: sz.y, z: sz.z };
    list.forEach((p) => {
      const base = isWall(p) ? 'wallcrate' : kind;
      const id = base + (count[base] = (count[base] ?? -1) + 1);
      const r = p.r, cx = c.x * Math.cos(r) + c.z * Math.sin(r), cz = -c.x * Math.sin(r) + c.z * Math.cos(r);
      const proxy = new THREE.Object3D();
      items.push({ id, label: K.label, shape, mass: K.mass, mat: K.mat, breakable: K.breakable, at: [p.p[0] + cx, p.p[2] + cz, r * 180 / Math.PI], y: p.p[1] + (bb.min.y + 0.0) , view: proxy });
      // 처음 자리 행렬(물리가 첫 걸음 전에도 보이게)
      const iid = bm.addInstance(gid);
      q.setFromAxisAngle(up, r);
      M.compose(new THREE.Vector3(p.p[0] + cx, p.p[1] + c.y, p.p[2] + cz), q, new THREE.Vector3(1, 1, 1));
      bm.setMatrixAt(iid, M);
      const col = props.lightAt(p.p[0], p.p[1], p.p[2], R + 0.1);
      if (p.c) col.multiply(new THREE.Color(p.c));
      bm.setColorAt(iid, col);
      rows.push({ proxy, id: iid, shown: true });
      tris += geo.index!.count / 3;
      if (K.breakable) { // 깨질 때 자를 원래 모양(꼭짓점 색 × 재질 색 = 흰색)
        const mm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 });
        const e = env(p.p[0], p.p[2]); if (e) mm.envMap = e;
        const obj = new THREE.Mesh(geo, mm);
        models[id] = { obj, shards: [obj] };
      }
    });
  }
  scene.add(bm);
  let view: THREE.Vector3 | null = null, far2 = Infinity;
  /** 물리 걸음마다: 대리 물체 자리 → 인스턴스 행렬(먹는 중 작아짐). 먹거나 깨진 것 · 카메라에서 far m 넘는 것(setView)은 안 그림(세상 삼각형 5만) ·
   *  화면 밖은 BatchedMesh 가 물건마다 뺌 — 18종이 그리기 한 번(11-27 빅캣 그리기 90) */
  function flush() {
    for (const r of rows) {
      const pr = r.proxy, show = pr.visible && !(view && pr.position.distanceToSquared(view) > far2);
      if (show !== r.shown) { bm.setVisibleAt(r.id, show); r.shown = show; }
      if (!show) continue;
      M.compose(pr.position, pr.quaternion, pr.scale);
      bm.setMatrixAt(r.id, M);
    }
  }
  /** 그릴 거리: 카메라 자리(매 화면 같은 벡터를 읽음) · far m(Infinity = 다 그림). 다 그림으로 바뀌면 바로 다시 씀 */
  function setView(cam: THREE.Vector3 | null, far = Infinity) {
    const all = !cam && !!view;
    view = cam; far2 = far * far;
    if (all) flush();
  }
  return { items, models, flush, setView, count: items.length, tris: Math.round(tris), meshes: [bm] };
}

/** BatchedMesh 는 모양들의 속성이 같아야 함: 색이 없으면 흰색 · 색인이 없으면 0..n */
function sameAttrs(g: THREE.BufferGeometry) {
  const n = g.getAttribute('position').count;
  if (!g.getAttribute('color')) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  if (!g.index) g.setIndex([...Array(n).keys()]);
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}

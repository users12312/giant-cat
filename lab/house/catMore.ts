// 더 많은 작은 물건(11-26 ④ '부숴 먹고 떨어뜨리는 것 늘리기'): 주방 조리대·식탁·거실·선반에 접시·컵·과일 그릇·생선·과자 봉지·시리얼·잡지·화분·냄비.
// 모델은 house-props.glb 의 p_<src>(tools/blender/house_props_more.py), 깨지는 것은 p_<src>_s<n> 조각. 필요 크기·점수·먹기는 shared/rules/houseMission.ts items.
// 그림은 BatchedMesh(방 쪽 × 유광/무광, 많아야 4번 그리기): 물리는 대리 물체(view)를 옮기고 flush 가 자리를 옮겨 적음(catShelf 와 같은 흐름).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ItemModel, ItemSpec, bakedGeometry } from './catItems';

export type More = Omit<ItemSpec, 'view'> & { src: string; gloss?: boolean; tint?: number; color?: number; zone?: { key: string; env: number }; geo?: THREE.BufferGeometry }; // zone = 따로 그릴 묶음(그 자리 빛 탐침 · 반사 세기 env) · geo = 코드로 만든 모양(src 모델 대신, 12-04 식탁 그릇 lab/house/tableware.ts)
const KITCHEN = 0.9, TABLE = 0.72;
/** 자리는 three 좌표(바닥 가운데 x·z, 방향 도). 조리대 윗면 0.90(앞 끝 z -1.78) · 끝 조리대(앞 끝 x 6.68) · 식탁 0.72 · 소파 0.42 · 거실장 0.40 · 선반 1.20·1.55 */
export const MORE: More[] = [
  // ---- 주방 조리대 ----
  { id: 'plate1', label: '접시', src: 'plate', gloss: true, shape: { kind: 'cyl', r: 0.11, h: 0.022 }, mass: 0.35, mat: 'ceramic', breakable: true, at: [4.62, -1.93, 0], y: KITCHEN },
  { id: 'cup1', label: '컵', src: 'cup', gloss: true, shape: { kind: 'cyl', r: 0.036, h: 0.09 }, mass: 0.2, mat: 'ceramic', breakable: true, at: [4.36, -1.88, 0], y: KITCHEN },
  { id: 'pot', label: '냄비', src: 'pot', gloss: true, shape: { kind: 'cyl', r: 0.11, h: 0.103 }, mass: 1.2, mat: 'plastic', at: [5.08, -2.12, 20] }, // 인덕션 위
  // 생선 둘은 인덕션 옆 접시(plate1) 위 — 굽기 전 해동(12-04: 맨 조리대 위 날생선은 어색)
  { id: 'fish1', label: '생선', src: 'fish', shape: { kind: 'box', x: 0.05, y: 0.04, z: 0.15 }, mass: 0.15, mat: 'fruit', at: [4.595, -1.935, 78], y: KITCHEN + 0.022 },
  { id: 'fish2', label: '생선', src: 'fish', shape: { kind: 'box', x: 0.05, y: 0.04, z: 0.15 }, mass: 0.15, mat: 'fruit', at: [4.65, -1.925, 102], y: KITCHEN + 0.022 },
  { id: 'snack1', label: '과자 봉지', src: 'snack', shape: { kind: 'box', x: 0.14, y: 0.17, z: 0.08 }, mass: 0.12, mat: 'paper', at: [6.33, -1.9, 0], y: KITCHEN },
  { id: 'cup2', label: '컵', src: 'cup', gloss: true, shape: { kind: 'cyl', r: 0.036, h: 0.09 }, mass: 0.2, mat: 'ceramic', breakable: true, at: [6.6, -1.88, 0], y: KITCHEN },
  // 끝 조리대(싱크와 냉장고 사이): 시리얼 상자 · 과자 봉지
  { id: 'cereal', label: '시리얼 상자', src: 'cereal', shape: { kind: 'box', x: 0.19, y: 0.28, z: 0.07 }, mass: 0.35, mat: 'paper', at: [6.8, 0.3, 90], y: KITCHEN },
  { id: 'snack2', label: '과자 봉지', src: 'snack', shape: { kind: 'box', x: 0.14, y: 0.17, z: 0.08 }, mass: 0.12, mat: 'paper', at: [6.8, -0.08, 80], y: KITCHEN },
  // ---- 식탁 ----
  // 식탁(12-04): 뒤 두 자리(의자 2·4) 앞 접시 · 컵, 가운데 과일 그릇(사과·귤은 그릇 위). 앞 끝은 아빠가 밀어 둔 아침 그릇(catChainProps 쓸기 장치)
  { id: 'plate2', label: '접시', src: 'plate', gloss: true, shape: { kind: 'cyl', r: 0.11, h: 0.022 }, mass: 0.35, mat: 'ceramic', breakable: true, at: [3.93, -1.22, 0], y: TABLE },
  { id: 'plate3', label: '접시', src: 'plate', gloss: true, shape: { kind: 'cyl', r: 0.11, h: 0.022 }, mass: 0.35, mat: 'ceramic', breakable: true, at: [4.3, -1.24, 0], y: TABLE },
  { id: 'cup3', label: '컵', src: 'cup', gloss: true, shape: { kind: 'cyl', r: 0.036, h: 0.09 }, mass: 0.2, mat: 'ceramic', breakable: true, at: [3.84, -0.93, 0], y: TABLE },
  { id: 'bowl', label: '과일 그릇', src: 'bowl', gloss: true, shape: { kind: 'cyl', r: 0.1, h: 0.065 }, mass: 0.45, mat: 'ceramic', breakable: true, at: [4.08, -0.86, 0], y: TABLE },
  { id: 'apple2', label: '사과', src: 'apple', shape: { kind: 'ball', r: 0.036 }, mass: 0.2, mat: 'fruit', at: [4.05, -0.875, 0], y: TABLE + 0.066 }, // 과일 그릇 위(물리는 그릇 원기둥 윗면 = 그릇에 담긴 것처럼 보임)
  { id: 'tangerine2', label: '귤', src: 'tangerine', shape: { kind: 'ball', r: 0.028 }, mass: 0.1, mat: 'fruit', at: [4.12, -0.83, 0], y: TABLE + 0.066 },
  // ---- 거실 ----
  { id: 'remote2', label: '리모컨', src: 'remote', shape: { kind: 'box', x: 0.045, y: 0.019, z: 0.17 }, mass: 0.15, mat: 'plastic', at: [0.15, 1.62, 70], y: 0.42 }, // 소파 위
  { id: 'cushion2', label: '쿠션', src: 'cushion', color: 0x9fb69c, shape: { kind: 'box', x: 0.3, y: 0.1, z: 0.3 }, mass: 0.4, mat: 'soft', at: [-0.12, 1.84, 12], y: 0.42 },
  { id: 'magazine1', label: '잡지', src: 'magazine', tint: 0x8fb3c9, shape: { kind: 'box', x: 0.21, y: 0.008, z: 0.28 }, mass: 0.2, mat: 'paper', at: [1.245, -2.18, 0], y: 0.40 }, // 거실장 오른쪽 끝
  { id: 'magazine2', label: '잡지', src: 'magazine', tint: 0xe8a98f, shape: { kind: 'box', x: 0.21, y: 0.008, z: 0.28 }, mass: 0.2, mat: 'paper', at: [1.45, 1.9, 0], y: 0.63 }, // 소파 오른쪽 팔걸이
  // ---- 긴 벽 선반(높아서 떨어지면 깨짐) ----
  { id: 'plant', label: '화분', src: 'plant', gloss: true, shape: { kind: 'cyl', r: 0.09, h: 0.14 }, mass: 0.9, mat: 'ceramic', breakable: true, at: [2.05, 2.3, 0], y: 1.2 },
  { id: 'cup4', label: '컵', src: 'cup', gloss: true, shape: { kind: 'cyl', r: 0.036, h: 0.09 }, mass: 0.2, mat: 'ceramic', breakable: true, at: [0.75, 2.3, 0], y: 1.55 },
];

/** p_<src> 를 한 덩어리로: 재질 색을 꼭짓점 색에 굽고(위치·법선·색만, 색인 있게) 원점 기준으로 */
export function flatGeo(root: THREE.Object3D, color?: number) {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert(), geos: THREE.BufferGeometry[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = bakedGeometry(m).applyMatrix4(inv), n = g.getAttribute('position').count;
    const c = color !== undefined ? new THREE.Color(color) : (m.material as THREE.MeshStandardMaterial).color, old = g.getAttribute('color');
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = c.r * (old && color === undefined ? old.getX(i) : 1); col[i * 3 + 1] = c.g * (old && color === undefined ? old.getY(i) : 1); col[i * 3 + 2] = c.b * (old && color === undefined ? old.getZ(i) : 1);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', g.getAttribute('position')); out.setAttribute('normal', g.getAttribute('normal')); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setIndex(g.index ? g.index.clone() : Array.from({ length: n }, (_, i) => i));
    geos.push(out);
  });
  return geos.length > 1 ? mergeGeometries(geos, false)! : geos[0];
}

/** extra = 같은 모델을 쓰는 물건 더(와르르 장치 catChainProps — 같은 BatchedMesh 에 넣어 그리기 호출이 늘지 않음) */
export function buildMore(scene: THREE.Scene, props: THREE.Object3D, models: Record<string, ItemModel>, envAt: (x: number, z: number) => THREE.Texture | null, extra: More[] = []) {
  const items: ItemSpec[] = [];
  const geoCache = new Map<string, THREE.BufferGeometry>();
  const plan: { spec: More; geo: THREE.BufferGeometry; proxy: THREE.Object3D; key: string }[] = [];
  for (const m of [...MORE, ...extra]) {
    const root = m.geo ? null : props.getObjectByName('p_' + m.src);
    if (!m.geo && !root) { console.warn('[house] 물건 모델 없음', m.src); continue; }
    const gk = m.src + (m.color ?? '');
    if (!geoCache.has(gk)) geoCache.set(gk, m.geo ?? flatGeo(root!, m.color));
    const proxy = new THREE.Object3D();
    plan.push({ spec: m, geo: geoCache.get(gk)!, proxy, key: (m.zone?.key ?? (m.at[0] > 2.9 ? 'k' : 'l')) + (m.gloss ? 'g' : 'm') });
    const { src: _s, gloss: _g, tint: _t, color: _c, zone: _z, geo: _q, ...spec } = m;
    items.push({ ...spec, view: proxy });
    if (m.breakable && !root) models[m.id] = { obj: new THREE.Mesh(geoCache.get(gk)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: m.gloss ? 0.22 : 0.75 })), shards: [] }; // 코드 모양: 원래 모양을 잘라 조각(catShatter)
    else if (m.breakable && root) { // 깨질 조각: p_<src>_s<n>
      const shards: THREE.Mesh[] = [];
      for (let i = 0; ; i++) { const s = props.getObjectByName(`p_${m.src}_s${i}`); if (!s) break; s.traverse((o) => { if ((o as THREE.Mesh).isMesh) shards.push(o as THREE.Mesh); }); }
      models[m.id] = { obj: root, shards };
    }
  }
  // 방 쪽(주방·식탁 k / 거실 l) × 유광 g / 무광 m 마다 BatchedMesh 하나
  const batches = new Map<string, { bm: THREE.BatchedMesh; geoId: Map<THREE.BufferGeometry, number>; list: { proxy: THREE.Object3D; id: number }[] }>();
  for (const key of new Set(plan.map((p) => p.key))) {
    const mine = plan.filter((p) => p.key === key), geos = [...new Set(mine.map((p) => p.geo))];
    const nv = geos.reduce((a, g) => a + g.getAttribute('position').count, 0), ni = geos.reduce((a, g) => a + g.index!.count, 0);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: key[1] === 'g' ? 0.22 : 0.75 });
    const z = mine[0].spec.zone, env = z ? envAt(mine[0].spec.at[0], mine[0].spec.at[1]) : key[0] === 'k' ? envAt(4.5, -1) : envAt(0.3, 1.6);
    if (env) { mat.envMap = env; mat.envMapIntensity = z?.env ?? 1; }
    const bm = new THREE.BatchedMesh(mine.length, nv, ni, mat);
    bm.castShadow = false; bm.receiveShadow = true;
    const geoId = new Map<THREE.BufferGeometry, number>();
    for (const g of geos) geoId.set(g, bm.addGeometry(g));
    const list = mine.map((p) => {
      const id = bm.addInstance(geoId.get(p.geo)!);
      bm.setColorAt(id, new THREE.Color(p.spec.tint ?? 0xffffff));
      return { proxy: p.proxy, id };
    });
    scene.add(bm);
    batches.set(key, { bm, geoId, list });
  }
  const m4 = new THREE.Matrix4();
  function flush() {
    for (const b of batches.values()) for (const x of b.list) {
      b.bm.setMatrixAt(x.id, m4.compose(x.proxy.position, x.proxy.quaternion, x.proxy.scale)); // scale = 먹는 동안 작아짐(catEat)
      b.bm.setVisibleAt(x.id, x.proxy.visible);
    }
  }
  return { items, flush, count: items.length };
}

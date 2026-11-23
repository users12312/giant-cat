// 거실 놀이: 고양이가 떨어뜨릴 물건 16개 목록(큰 물건은 catBigItems.ts)(11-23 식탁 머그·볼펜 보탬)(물리 모양·무게·재질(소리)·깨짐·자리)과 모델 불러오기.
// 모델은 Blender 로 실제 생김새·치수를 따라 만든 public/models/house-props.glb(tools/blender/house_props.py):
//   'p_<id>' = 물건(원점 = 물리 모양 가운데), 'p_<id>_s<n>' = 미리 쪼갠 조각(물건 좌표 그대로).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type ItemMat = 'ceramic' | 'plastic' | 'paper' | 'soft' | 'fruit' | 'wood' | 'yarn';
export interface ItemSpec {
  id: string; label: string;
  shape: { kind: 'cyl'; r: number; h: number } | { kind: 'box'; x: number; y: number; z: number } | { kind: 'ball'; r: number };
  mass: number; mat: ItemMat; breakable?: boolean;
  at: [number, number, number?]; // x, z, 방향(도)
  // 크기 게이지 점수·필요 크기는 shared/rules/houseMission.ts items(id, 선반 소품은 'shelf:종류')
  y?: number; // 받침 높이(없으면 그 자리 가구 윗면) — 벽 선반처럼 높은 곳
  view?: THREE.Object3D; // 그리는 것을 따로 줄 때(벽 선반 소품: 인스턴싱 대리 물체, 장면에 안 넣음)
}

/** 물건 목록(자리는 three 좌표, 바닥 가운데 x·z). 방의 가구 자리는 catHouseWorld.ts */
export const ITEMS: ItemSpec[] = [
  { id: 'mug', label: '머그컵', shape: { kind: 'cyl', r: 0.04, h: 0.095 }, mass: 0.32, mat: 'ceramic', breakable: true, at: [-1.13, 1.91, 30] },
  { id: 'remote', label: '리모컨', shape: { kind: 'box', x: 0.045, y: 0.019, z: 0.17 }, mass: 0.15, mat: 'plastic', at: [-1.28, 2.01, -25] },
  { id: 'coaster', label: '컵받침', shape: { kind: 'cyl', r: 0.0475, h: 0.005 }, mass: 0.03, mat: 'wood', at: [-1.24, 1.80, 0] },
  { id: 'tissue', label: '휴지 상자', shape: { kind: 'box', x: 0.24, y: 0.09, z: 0.12 }, mass: 0.25, mat: 'paper', at: [-0.38, -2.19, 0] },
  { id: 'succulent', label: '작은 화분', shape: { kind: 'cyl', r: 0.042, h: 0.07 }, mass: 0.35, mat: 'ceramic', breakable: true, at: [0.76, -2.15, 0] },
  // 방석 앞 낮은 상(catHouseWorld TRAY x -1.03~-0.73, z 0.62~1.30): 처음 5초 안에 넘어뜨릴 것 셋(사장님 11-23) — 머그·귤 + 책(아래)
  { id: 'mug2', label: '머그컵', shape: { kind: 'cyl', r: 0.04, h: 0.095 }, mass: 0.32, mat: 'ceramic', breakable: true, at: [-0.95, 0.80, 140] },
  { id: 'tangerine', label: '귤', shape: { kind: 'ball', r: 0.028 }, mass: 0.1, mat: 'fruit', at: [-0.96, 0.97, 0] },
  { id: 'budvase', label: '꽃병', shape: { kind: 'cyl', r: 0.035, h: 0.15 }, mass: 0.28, mat: 'ceramic', breakable: true, at: [-0.82, -2.18, 0] },
  { id: 'apple', label: '사과', shape: { kind: 'ball', r: 0.036 }, mass: 0.2, mat: 'fruit', at: [0.32, 1.6, 0] },
  { id: 'book', label: '책', shape: { kind: 'box', x: 0.153, y: 0.024, z: 0.215 }, mass: 0.35, mat: 'paper', at: [-0.87, 1.14, 12] }, // 방석 앞 낮은 상
  { id: 'cushion', label: '방석 쿠션', shape: { kind: 'box', x: 0.3, y: 0.1, z: 0.3 }, mass: 0.4, mat: 'soft', at: [-0.45, 1.585, -8] },
  { id: 'phone', label: '휴대폰', shape: { kind: 'box', x: 0.072, y: 0.009, z: 0.15 }, mass: 0.18, mat: 'plastic', at: [-0.75, 1.72, 6] },
  { id: 'yarn', label: '털실 공', shape: { kind: 'ball', r: 0.04 }, mass: 0.05, mat: 'yarn', at: [0.62, 0.95, 0] },
  // 식탁(11-23 LDK): 아빠 머그(노트북 오른쪽) · 볼펜(노트북 왼쪽). 다음 단계 '관심 끌기' 에서 씀
  { id: 'mug3', label: '아빠 머그', shape: { kind: 'cyl', r: 0.04, h: 0.095 }, mass: 0.32, mat: 'ceramic', breakable: true, at: [4.33, -0.86, -60] },
  { id: 'pen', label: '볼펜', shape: { kind: 'box', x: 0.012, y: 0.012, z: 0.14 }, mass: 0.02, mat: 'plastic', at: [4.42, -0.15, 25] },
  { id: 'mouse', label: '마우스', shape: { kind: 'box', x: 0.1, y: 0.034, z: 0.06 }, mass: 0.09, mat: 'plastic', at: [4.40, -0.67, 0] }, // 노트북 옆(11-23 방 모델 마디 → 물리 물건, house_props_big.py)
];


export interface ItemModel { obj: THREE.Object3D; shards: THREE.Mesh[] }

/** house-props.glb 를 받아 물건 이름별로 나눔 */
export async function loadItemModels(url = '/models/house-props.glb'): Promise<{ models: Record<string, ItemModel>; scene: THREE.Object3D }> {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  const out: Record<string, ItemModel> = {};
  const nodeOf = (name: string) => gltf.scene.getObjectByName(name);
  for (const spec of ITEMS) {
    const base = spec.id;
    const n = nodeOf('p_' + base);
    if (!n) continue;
    const shards: THREE.Mesh[] = [];
    for (let i = 0; ; i++) {
      const s = nodeOf(`p_${base}_s${i}`);
      if (!s) break;
      s.traverse((m) => { if ((m as THREE.Mesh).isMesh) shards.push(m as THREE.Mesh); });
    }
    out[base] = { obj: n, shards };
  }
  return { models: out, scene: gltf.scene };
}

/** gltfpack 이 줄인(양자화) 꼭짓점을 실수로 풀고 마디 변환(크기·자리)을 굽는다 — 마디 없이 모양만 쓸 때(조각·인스턴싱) */
export function bakedGeometry(src: THREE.Mesh) {
  src.updateWorldMatrix(true, false);
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'color'] as const) {
    const a = src.geometry.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (!a) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  if (src.geometry.index) g.setIndex(src.geometry.index.clone());
  g.applyMatrix4(src.matrixWorld);
  return g;
}

/** 물건 하나 그리기(모델 복제, 위치·회전은 물리가 정함) */
export function itemMesh(model: ItemModel): THREE.Object3D {
  const g = model.obj.clone(true);
  g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.scale.set(1, 1, 1);
  const flat = flatten(g);
  if (flat) return flat;
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = false; o.receiveShadow = true; } }); // 해 그림자는 고양이만(CLAUDE.md 그림자 예산 — 11-23 LDK 로 그림자 상자가 집 전체가 되며 그리기가 늘어남)
  return g;
}

/** 재질이 여럿인 물건(리모컨 단추·화분 흙·꽃병 꽃…)을 한 몸으로: 재질 색을 꼭짓점 색에 굽고 재질 하나로 → 그리기 호출 줄임(폰 100번 아래).
 *  거칠기는 가장 큰 부분의 값을 씀. 질감 그림을 쓰는 물건은 그대로 둠 */
function flatten(root: THREE.Object3D): THREE.Mesh | null {
  const parts: THREE.Mesh[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push(o as THREE.Mesh); });
  if (parts.length < 2 || parts.some((m) => Array.isArray(m.material) || (m.material as THREE.MeshStandardMaterial).map)) return null;
  const inv = root.matrixWorld.clone().invert();
  let main = parts[0], mainN = 0;
  const geos = parts.map((m) => {
    const geo = bakedGeometry(m).applyMatrix4(inv);
    geo.deleteAttribute('uv');
    const n = geo.getAttribute('position').count;
    if (n > mainN) { mainN = n; main = m; }
    const c = (m.material as THREE.MeshStandardMaterial).color;
    const old = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = c.r * (old ? old.getX(i) : 1); col[i * 3 + 1] = c.g * (old ? old.getY(i) : 1); col[i * 3 + 2] = c.b * (old ? old.getZ(i) : 1);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo.index ? geo : geo;
  });
  const merged = mergeGeometries(geos.map((x) => (x.index ? x : x)), false);
  if (!merged) return null;
  const src = main.material as THREE.MeshStandardMaterial;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: src.roughness, metalness: src.metalness });
  const mesh = new THREE.Mesh(merged, mat);
  mesh.castShadow = false; mesh.receiveShadow = true;
  return mesh;
}

/** 미리 쪼갠 조각들: 조각마다 모양 가운데로 옮기고 그 자리(물건 좌표)를 position 에 */
export function shardMeshes(model: ItemModel): THREE.Mesh[] {
  return model.shards.map((src) => {
    const geo = bakedGeometry(src); // 조각은 물건 원점 기준 자리 그대로
    geo.computeBoundingBox();
    const c = geo.boundingBox!.getCenter(new THREE.Vector3());
    geo.translate(-c.x, -c.y, -c.z);
    const mat = (src.material as THREE.Material).clone();
    mat.side = THREE.DoubleSide;
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(c);
    return m;
  });
}

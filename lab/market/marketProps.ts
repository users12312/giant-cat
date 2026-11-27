// 시장 미리보기: 움직이는 물건 18종(public/models/market-props.glb, tools/blender/market_props.py) 을 meta.props 자리에 놓음 — 종류마다 인스턴싱 한 번(그리기 18).
// 밝기: 물건마다 '놓인 자리 둘레의 구운 빛'(라이트맵을 읽어 평균)을 인스턴스 색으로 → 구운 시장과 같은 빛. 면 방향으로 위는 밝게·아래는 어둡게(모양이 보이게).
// 상자는 meta 의 색(c)을 곱함. 놀이 판(play)에서는 움직이는 물건을 여기서 그리지 않고 모양·빛만 넘김 → marketItems.ts(물리 물체 + 인스턴싱).
// (v2) meta.deco = 움직이지 않는 진열(얼음 위 생선·소쿠리 과일·쌓은 양배추·무, 모델 mp_d_*) — 같은 방식으로 종류마다 인스턴싱, 빛은 0.4 m 칸마다 한 번 재서 나눠 씀.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { sampleLm, type Half, type Market, type MarketMeta } from './marketWorld';

/** 줄인 값(정수) 속성을 실수로 펴고 마디 변환을 구움(인스턴싱은 원점 기준 모양이 필요) */
function bakeGeo(m: THREE.Mesh) {
  const src = m.geometry;
  const g = new THREE.BufferGeometry();
  const mat = m.matrixWorld, nm = new THREE.Matrix3().getNormalMatrix(mat);
  const p = src.getAttribute('position'), n = src.getAttribute('normal'), c = src.getAttribute('color');
  const P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(mat); P.set([v.x, v.y, v.z], i * 3);
    v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.set([v.x, v.y, v.z], i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  if (c) {
    const C = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) C.set([c.getX(i), c.getY(i), c.getZ(i)], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  }
  if (src.index) g.setIndex(Array.from(src.index.array as ArrayLike<number>));
  g.computeBoundingBox();
  return g;
}

export function propMat() {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vShade;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      #if defined( USE_BATCHING )
        vec3 nW = normalize(mat3(modelMatrix) * mat3(batchingMatrix) * normal);
      #elif defined( USE_INSTANCING )
        vec3 nW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
      #else
        vec3 nW = normalize(mat3(modelMatrix) * normal);
      #endif
      vShade = mix(0.5, 1.0, nW.y * 0.5 + 0.5);`);
    sh.fragmentShader = 'varying float vShade;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vShade;');
  };
  mat.customProgramCacheKey = () => 'mkprop';
  return mat;
}

export interface MarketProps {
  group: THREE.Group; count: number; tris: number; decoTris: number;
  /** 종류 → 모양(원점 = 바닥 가운데, 실제 치수) */
  geos: Map<string, THREE.BufferGeometry>;
  /** 놓인 자리 둘레의 구운 빛(r = 둘레 거리) */
  lightAt(x: number, y: number, z: number, r: number): THREE.Color;
  /** 진열 장식을 카메라에서 far m 안의 것만 그림(놀이 판, 매 화면 불러도 됨) */
  cullDeco(cam: THREE.Vector3, far: number): void;
  /** 진열 장식 종류마다(빅캣 lab/market/bigcat*.ts 가 날림): 인스턴싱 · 자리 · 처음 행렬·색(원래 차례) */
  decos: { im: THREE.InstancedMesh; pos: THREE.Vector3[]; mats: Float32Array; cols: Float32Array | null }[];
}

/** play = 놀이 판: 움직이는 물건(meta.props)은 그리지 않음(marketItems 가 물리와 같이 그림), 진열 장식(deco)만 */
export async function loadMarketProps(meta: MarketMeta, market: Market, base = '/models/', play = false): Promise<MarketProps> {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base + 'market-props.glb');
  gltf.scene.updateMatrixWorld(true);
  const geos = new Map<string, THREE.BufferGeometry>();
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    let name = '';
    for (let p: THREE.Object3D | null = m; p && !name; p = p.parent) if (/^mp_/.test(p.name)) name = p.name.slice(3);
    if (name) geos.set(name, bakeGeo(m));
  });
  market.group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  const light = (x: number, y: number, z: number, r: number) => { // 둘레 네 점의 구운 빛 평균(물건 바로 밑은 제 그늘이라 피함)
    const sum = new THREE.Color(0, 0, 0);
    let n = 0;
    for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
      ray.set(new THREE.Vector3(x + dx, y + 0.3, z + dz), down); ray.far = 0.6;
      const hit = ray.intersectObjects(market.baked, false)[0];
      if (!hit?.uv1) continue;
      const lm = market.lms[hit.object.userData.lm as Half];
      if (!lm) continue;
      sum.add(sampleLm(lm, hit.uv1)); n++;
    }
    return n ? sum.multiplyScalar(1 / n) : new THREE.Color(0.5, 0.5, 0.5);
  };
  const group = new THREE.Group();
  group.name = 'market_props';
  const mat = propMat();
  type Item = MarketMeta['props'][number] & { q?: number[] };
  const byKind = new Map<string, Item[]>();
  for (const p of [...(play ? [] : meta.props), ...(meta.deco ?? [])]) { if (!byKind.has(p.m)) byKind.set(p.m, []); byKind.get(p.m)!.push(p); }
  const cache = new Map<string, THREE.Color>();
  const lightAt = (x: number, y: number, z: number, r: number, share: boolean) => { // 진열 장식은 0.4 m 칸마다 한 번만 잼(수백 개라)
    if (!share) return light(x, y, z, r);
    const key = `${Math.round(x / 0.4)},${Math.round(y / 0.4)},${Math.round(z / 0.4)}`;
    if (!cache.has(key)) cache.set(key, light(x, y, z, 0.35));
    return cache.get(key)!.clone();
  };
  const q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4();
  let tris = 0, decoTris = 0;
  // 진열 장식(d_*)은 카메라에서 먼 것을 빼고 그림(cullDeco): 인스턴스 원래 행렬·색을 기억해 두고 가까운 것만 앞쪽에 모아 count 를 줄임
  const decos: { im: THREE.InstancedMesh; pos: THREE.Vector3[]; mats: Float32Array; cols: Float32Array | null }[] = [];
  for (const [kind, list] of byKind) {
    const g = geos.get(kind);
    if (!g) { console.warn('[market] 모델 없음', kind); continue; }
    const im = new THREE.InstancedMesh(g, mat, list.length);
    im.name = 'mp_' + kind;
    const bb = g.boundingBox!, r = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2 + 0.1;
    list.forEach((p, i) => {
      if (p.q) q.set(p.q[0], p.q[1], p.q[2], p.q[3]); else q.setFromAxisAngle(up, p.r);
      M.compose(new THREE.Vector3(p.p[0], p.p[1], p.p[2]), q, s);
      im.setMatrixAt(i, M);
      const c = lightAt(p.p[0], p.p[1], p.p[2], r, kind.startsWith('d_'));
      if (p.c) c.multiply(new THREE.Color(p.c));
      im.setColorAt(i, c);
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    group.add(im);
    if (kind.startsWith('d_')) decos.push({ im, pos: list.map((p) => new THREE.Vector3(p.p[0], p.p[1], p.p[2])), mats: (im.instanceMatrix.array as Float32Array).slice(), cols: im.instanceColor ? (im.instanceColor.array as Float32Array).slice() : null });
    const t = (g.index ? g.index.count : g.getAttribute('position').count) / 3 * list.length;
    if (kind.startsWith('d_')) decoTris += t; else tris += t;
  }
  const last = new THREE.Vector3(1e9, 0, 0);
  /** 진열 장식 중 카메라에서 far m 안의 것만 그림(세상 삼각형 5만 한도 — 실제 크기 고양이 카메라는 낮아 시장 끝까지 다 보임). 카메라가 0.5 m 넘게 움직였을 때만 다시 고름. 그린 삼각형 */
  function cullDeco(cam: THREE.Vector3, far: number) {
    if (cam.distanceToSquared(last) < 0.25) return;
    last.copy(cam);
    const f2 = far * far;
    for (const d of decos) {
      let n = 0;
      const M = d.im.instanceMatrix.array as Float32Array, C = d.im.instanceColor?.array as Float32Array | undefined;
      d.pos.forEach((p, i) => {
        if (p.distanceToSquared(cam) > f2) return;
        if (n !== i) { M.set(d.mats.subarray(i * 16, i * 16 + 16), n * 16); if (C && d.cols) C.set(d.cols.subarray(i * 3, i * 3 + 3), n * 3); }
        n++;
      });
      d.im.count = n; d.im.instanceMatrix.needsUpdate = true; if (d.im.instanceColor) d.im.instanceColor.needsUpdate = true;
    }
  }
  return { group, count: meta.props.length, tris: Math.round(tris), decoTris: Math.round(decoTris), geos, lightAt: (x, y, z, r) => light(x, y, z, r), cullDeco, decos };
}

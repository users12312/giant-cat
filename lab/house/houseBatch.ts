// 그리기 호출 줄이기(11-27, 예산 그리기 100): 질감 그림이 없는 표준 재질 물건(물리 물건·큰 물건·방석·상)을 빛 탐침·앞뒤면·금속값이 같은 것끼리
//  BatchedMesh 하나로 그림(재질 색 → 꼭짓점 색, 거칠기 → 꼭짓점 색 a — catChainProps 와 같은 방식).
//  원래 메시는 그대로 두고(물리·아빠·먹기가 자리·보임을 바꾸는 대상) 카메라 층 HIDE 로 옮겨 안 그림 → 화면마다 그 자리·보임을 인스턴스로 옮겨 적음.
//  + 움직이지 않는 바닥 그늘(contactShadow)은 한 덩어리로. `?batch=0` = 끔(견주기)
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const HIDE = 31;
type E = { mesh: THREE.Mesh; bm: THREE.BatchedMesh; id: number; inv: THREE.Matrix4 };
const _m = new THREE.Matrix4(), _n = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion();

function eligible(m: THREE.Mesh) {
  if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.BatchedMesh).isBatchedMesh) return false;
  const t = m.material as THREE.MeshStandardMaterial;
  if (Array.isArray(m.material) || t.type !== 'MeshStandardMaterial' || t.map || t.normalMap || t.roughnessMap || t.metalnessMap || t.alphaMap || t.emissiveMap || t.aoMap || t.lightMap) return false;
  if (t.transparent || t.opacity < 1 || t.emissive.getHex() !== 0 || t.flatShading || t.clippingPlanes?.length || t.onBeforeCompile.toString().length > 40) return false;
  if (m.geometry.groups.length > 1 || !m.geometry.getAttribute('normal') || m.morphTargetInfluences) return false;
  return true;
}
/** 모양 → 미터 단위(처음 크기 s 를 구움 — 고르지 않은 크기도 법선까지 바르게)·위치·법선·색(rgb = 재질 색 × 꼭짓점 색, a = 거칠기)·색인 */
function flat(m: THREE.Mesh, s: THREE.Vector3) {
  const g = m.geometry, n = g.getAttribute('position').count, t = m.material as THREE.MeshStandardMaterial;
  const pa = g.getAttribute('position'), na = g.getAttribute('normal'), ca = t.vertexColors ? g.getAttribute('color') : undefined;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    P[i * 3] = pa.getX(i) * s.x; P[i * 3 + 1] = pa.getY(i) * s.y; P[i * 3 + 2] = pa.getZ(i) * s.z;
    _n.set(na.getX(i) / s.x, na.getY(i) / s.y, na.getZ(i) / s.z).normalize();
    N[i * 3] = _n.x; N[i * 3 + 1] = _n.y; N[i * 3 + 2] = _n.z;
    C[i * 4] = t.color.r * (ca ? ca.getX(i) : 1); C[i * 4 + 1] = t.color.g * (ca ? ca.getY(i) : 1); C[i * 4 + 2] = t.color.b * (ca ? ca.getZ(i) : 1); C[i * 4 + 3] = t.roughness;
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.BufferAttribute(N, 3)); o.setAttribute('color', new THREE.BufferAttribute(C, 4));
  o.setIndex(g.index ? Array.from(g.index.array as ArrayLike<number>) : Array.from({ length: n }, (_, i) => i));
  return o;
}

export function createAutoBatch(o: { scene: THREE.Scene; skip: THREE.Object3D[] }) {
  const on = new URLSearchParams(location.search).get('batch') !== '0';
  const list: E[] = [];
  /** root 아래 알맞은 물건을 묶어 그림(한 번) */
  function build(root: THREE.Object3D) {
    if (!on) return;
    const groups = new Map<string, THREE.Mesh[]>();
    root.traverse((x) => {
      const m = x as THREE.Mesh;
      if (!eligible(m)) return;
      for (let p: THREE.Object3D | null = m; p; p = p.parent) if (o.skip.includes(p)) return;
      const t = m.material as THREE.MeshStandardMaterial;
      const k = `${t.envMap?.uuid ?? '-'}|${t.envMapIntensity}|${t.side}|${t.metalness}|${m.receiveShadow}`;
      let a = groups.get(k); if (!a) groups.set(k, a = []); a.push(m);
    });
    for (const ms of groups.values()) {
      if (ms.length < 2) continue;
      const t0 = ms[0].material as THREE.MeshStandardMaterial;
      const cache = new Map<string, THREE.BufferGeometry>();
      const geos = ms.map((m) => {
        m.updateWorldMatrix(true, false);
        const s = new THREE.Vector3(); m.matrixWorld.decompose(_p, _q, s);
        const t = m.material as THREE.MeshStandardMaterial;
        const k = `${m.geometry.uuid}|${t.color.getHex()}|${t.roughness}|${t.vertexColors}|${s.x.toFixed(6)},${s.y.toFixed(6)},${s.z.toFixed(6)}`;
        let g = cache.get(k); if (!g) cache.set(k, g = flat(m, s));
        return { g, s };
      });
      const uniq = [...new Set(geos.map((x) => x.g))];
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: t0.metalness, envMap: t0.envMap, envMapIntensity: t0.envMapIntensity, side: t0.side });
      mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor *= vColor.a;'); };
      mat.customProgramCacheKey = () => 'batch-rough-a';
      const bm = new THREE.BatchedMesh(ms.length, uniq.reduce((a, g) => a + g.getAttribute('position').count, 0), uniq.reduce((a, g) => a + g.index!.count, 0), mat);
      bm.name = 'autoBatch'; bm.castShadow = false; bm.receiveShadow = ms[0].receiveShadow;
      const gid = new Map(uniq.map((g) => [g, bm.addGeometry(g)]));
      ms.forEach((m, i) => {
        const id = bm.addInstance(gid.get(geos[i].g)!);
        list.push({ mesh: m, bm, id, inv: new THREE.Matrix4().makeScale(1 / geos[i].s.x, 1 / geos[i].s.y, 1 / geos[i].s.z) });
        m.layers.set(HIDE); // 원래 메시는 자리·보임만 맡음
      });
      o.scene.add(bm);
    }
    update();
  }
  /** 화면마다: 원래 메시의 세상 자리·보임(조상까지, 장면에 붙어 있어야 보임)을 옮겨 적음 */
  function update() {
    for (const e of list) {
      let vis = true, p: THREE.Object3D | null = e.mesh;
      for (; p; p = p.parent) { if (!p.visible) { vis = false; break; } if (p === o.scene) break; }
      if (!p) vis = false;
      if (vis) { e.mesh.updateWorldMatrix(true, false); e.bm.setMatrixAt(e.id, _m.multiplyMatrices(e.mesh.matrixWorld, e.inv)); }
      e.bm.setVisibleAt(e.id, vis);
    }
  }
  return { on, build, update, info: () => ({ on, meshes: list.length, batches: new Set(list.map((e) => e.bm)).size }) };
}

/** 움직이지 않는 바닥 그늘(houseLight.contactShadow)을 한 덩어리로: 판마다 진하기는 꼭짓점 색 a. keep = 따로 둘 것(고양이 발밑 그늘처럼 움직이는 것) */
export function mergeBlobs(scene: THREE.Scene, keep: THREE.Object3D[]) {
  if (new URLSearchParams(location.search).get('batch') === '0') return 0;
  const found: THREE.Mesh[] = [];
  scene.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh && m.userData.blob !== undefined && !keep.includes(m) && m.visible) found.push(m); });
  if (found.length < 2) return 0;
  const src = found[0].material as THREE.MeshBasicMaterial;
  const geos = found.map((m) => {
    m.updateWorldMatrix(true, false);
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld), n = g.getAttribute('position').count;
    const c = new Float32Array(n * 4); for (let i = 0; i < n; i++) c.set([1, 1, 1, m.userData.blob as number], i * 4);
    g.setAttribute('color', new THREE.BufferAttribute(c, 4)); g.deleteAttribute('normal');
    return g;
  });
  const mat = src.clone(); mat.opacity = 1; mat.vertexColors = true;
  const one = new THREE.Mesh(mergeGeometries(geos, false)!, mat);
  one.renderOrder = 1; one.name = 'blobs';
  for (const m of found) m.removeFromParent();
  scene.add(one);
  return found.length;
}

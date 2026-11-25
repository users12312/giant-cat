// 깨지는 물건 원래 모양을 코드로 자름(⑥, catShatter 가 부름): 물건 둘레에 씨앗 n 개 → 씨앗마다 가장 가까운 공간(보로노이 칸)으로 삼각형을 평면으로 잘라 나눔.
// 곧은 금으로 잘려 진짜 도자기 조각처럼 보임(Blender 조각은 면 묶음이라 계단 모양 가장자리). 재질 색은 꼭짓점 색에 굽고, 잘린 가장자리에 두께 띠(rims)를 붙임.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bakedGeometry } from './catItems';

const BISQUE = new THREE.Color(0xefe3cf); // 유약 밑 도자기 속살(깨진 면)
type Part = { g: THREE.BufferGeometry; glaze: boolean };

/** 물건 모델(root)을 n 조각으로: 조각마다 물건 좌표 그대로의 모양(위치·법선·꼭짓점 색) + 대략 거칠기 */
export function cutModel(root: THREE.Object3D, n: number, rim: number) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const parts: Part[] = [];
  let rough = 0.5, most = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    const g = colored(bakedGeometry(m).applyMatrix4(inv).toNonIndexed(), mat.color ?? new THREE.Color(1, 1, 1));
    const cnt = g.getAttribute('position').count;
    if (cnt > most) { most = cnt; rough = mat.roughness ?? 0.5; }
    parts.push({ g, glaze: (mat.roughness ?? 1) < 0.45 });
  });
  if (!parts.length) return { pieces: [] as THREE.BufferGeometry[], rough };
  // 씨앗: 몸통 둘레에 고르게(도는 각 + 흔들림) + 높이를 조금 섞음 → 비슷한 크기의 세로 쐐기·조각(높이로만 나뉘면 고리처럼 잘려 온전해 보임)
  const box = new THREE.Box3();
  for (const p of parts) { p.g.computeBoundingBox(); box.union(p.g.boundingBox!); }
  const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const R = Math.max(sz.x, sz.z) / 2, a0 = Math.random() * Math.PI * 2, seeds: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.8, r = R * (0.55 + Math.random() * 0.4);
    seeds.push(new THREE.Vector3(c.x + Math.cos(a) * r, c.y + (Math.random() - 0.5) * Math.min(sz.y, R * 2) * 0.7, c.z + Math.sin(a) * r));
  }
  const pieces: THREE.BufferGeometry[] = [];
  for (let k = 0; k < n; k++) {
    const planes: number[][] = []; // [nx, ny, nz, d]: n·x <= d 쪽을 남김
    for (let j = 0; j < n; j++) {
      if (j === k) continue;
      const nx = seeds[j].x - seeds[k].x, ny = seeds[j].y - seeds[k].y, nz = seeds[j].z - seeds[k].z;
      const mx = (seeds[j].x + seeds[k].x) / 2, my = (seeds[j].y + seeds[k].y) / 2, mz = (seeds[j].z + seeds[k].z) / 2;
      planes.push([nx, ny, nz, nx * mx + ny * my + nz * mz]);
    }
    const cell = parts.map((p) => ({ g: clipPart(p.g, planes), glaze: p.glaze })).filter((p) => p.g.getAttribute('position').count > 0);
    if (!cell.length) continue;
    const geo = mergeGeometries([...cell.map((p) => p.g), rims(cell, rim)], false);
    for (const p of cell) p.g.dispose();
    if (geo) pieces.push(geo);
  }
  for (const p of parts) p.g.dispose();
  return { pieces, rough };
}

/** 삼각형마다 볼록 칸(평면 여럿)으로 잘라(서덜랜드-호지먼) 부채꼴로 다시 삼각형 */
function clipPart(g: THREE.BufferGeometry, planes: number[][]) {
  const P = g.getAttribute('position'), N = g.getAttribute('normal'), C = g.getAttribute('color');
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  const vert = (i: number) => [P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), C.getX(i), C.getY(i), C.getZ(i)];
  for (let t = 0; t < P.count; t += 3) {
    let poly = [vert(t), vert(t + 1), vert(t + 2)];
    for (const [nx, ny, nz, d] of planes) {
      const out: number[][] = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const da = a[0] * nx + a[1] * ny + a[2] * nz - d, db = b[0] * nx + b[1] * ny + b[2] * nz - d;
        if (da <= 0) out.push(a);
        if ((da <= 0) !== (db <= 0)) { const u = da / (da - db); out.push(a.map((x, q) => x + (b[q] - x) * u)); }
      }
      poly = out;
      if (poly.length < 3) break;
    }
    if (poly.length < 3) continue;
    for (let i = 1; i < poly.length - 1; i++) for (const v of [poly[0], poly[i], poly[i + 1]]) {
      const l = Math.hypot(v[3], v[4], v[5]) || 1;
      pos.push(v[0], v[1], v[2]); nor.push(v[3] / l, v[4] / l, v[5] / l); col.push(v[6], v[7], v[8]);
    }
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return o;
}

/** 재질 색 × (있으면) 꼭짓점 색 → 꼭짓점 색 하나(조각 재질을 하나로) · uv 등 버림 */
function colored(g: THREE.BufferGeometry, c: THREE.Color) {
  const n = g.getAttribute('position').count, old = g.getAttribute('color') as THREE.BufferAttribute | undefined;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    col[i * 3] = c.r * (old ? old.getX(i) : 1); col[i * 3 + 1] = c.g * (old ? old.getY(i) : 1); col[i * 3 + 2] = c.b * (old ? old.getZ(i) : 1);
  }
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** 깨진 면 띠: 조각 겉면의 열린 가장자리(삼각형 하나만 쓰는 모서리)마다 안쪽(-법선)으로 rim 만큼 내린 네모.
 *  유약 바른 것은 크림 속살, 아닌 것(흙·잎·테라코타)은 제 색을 조금 어둡게 */
function rims(parts: Part[], rim: number) {
  const key = (x: number, y: number, z: number) => `${Math.round(x * 2e4)},${Math.round(y * 2e4)},${Math.round(z * 2e4)}`;
  const edges = new Map<string, { n: number; part: number; a: number; b: number; c: number }>();
  parts.forEach(({ g }, pi) => {
    const P = g.getAttribute('position'), keys: string[] = [];
    for (let i = 0; i < P.count; i++) keys.push(key(P.getX(i), P.getY(i), P.getZ(i)));
    for (let t = 0; t < P.count; t += 3) for (let e = 0; e < 3; e++) {
      const a = t + e, b = t + (e + 1) % 3, c = t + (e + 2) % 3;
      if (keys[a] === keys[b]) continue;
      const k = keys[a] < keys[b] ? keys[a] + '|' + keys[b] : keys[b] + '|' + keys[a];
      const x = edges.get(k);
      if (x) x.n++; else edges.set(k, { n: 1, part: pi, a, b, c });
    }
  });
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), NA = new THREE.Vector3(), NB = new THREE.Vector3(), NS = new THREE.Vector3();
  const A2 = new THREE.Vector3(), B2 = new THREE.Vector3(), side = new THREE.Vector3(), e = new THREE.Vector3(), f = new THREE.Vector3(), cc = new THREE.Color();
  for (const x of edges.values()) {
    if (x.n !== 1) continue;
    const { g, glaze } = parts[x.part];
    const P = g.getAttribute('position'), N = g.getAttribute('normal'), K = g.getAttribute('color');
    A.fromBufferAttribute(P, x.a); B.fromBufferAttribute(P, x.b); C.fromBufferAttribute(P, x.c);
    NA.fromBufferAttribute(N, x.a); NB.fromBufferAttribute(N, x.b);
    A2.copy(A).addScaledVector(NA, -rim); B2.copy(B).addScaledVector(NB, -rim);
    e.subVectors(B, A); side.crossVectors(e, NS.addVectors(NA, NB)).normalize();
    if (side.dot(f.subVectors(C, A)) > 0) side.negate(); // 삼각형 밖(깨진 쪽)을 봄
    if (glaze) cc.copy(BISQUE); else cc.setRGB(K.getX(x.a) * 0.8, K.getY(x.a) * 0.8, K.getZ(x.a) * 0.8);
    f.subVectors(B, A).cross(e.subVectors(B2, A)); // 감는 방향을 바깥 법선에 맞춤
    const quad = f.dot(side) > 0 ? [A, B, B2, A, B2, A2] : [A, B2, B, A, A2, B2];
    for (const v of quad) { pos.push(v.x, v.y, v.z); nor.push(side.x, side.y, side.z); col.push(cc.r, cc.g, cc.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

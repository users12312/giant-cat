// 가장자리 숲: 못 나가는 곳(걷는 땅·냥님 뒷마당 언덕 바깥)을 질 좋은 나무 3종(폭신한 활엽수·층층 침엽수·하얀 자작나무)으로 빽빽하게 막는다.
// 자리는 "가장자리에서 얼마나 떨어졌나(dist)"로만 정한다: 가까운 줄은 빽빽, 먼 줄은 성기게. 광산 산·호수 등은 dist 가 음수(못 둠)로 막는다.
// 기준점에서 본 각도 16조각마다 나무·덤불을 한 메시로 합쳐 그림 → 화면 밖 조각은 통째로 안 그림. + 숲 바닥 1번. 그림자 없음.
import * as THREE from 'three';
import { Kit, M, rng, solidMat, cyl, dropGroundFaces } from '../shops/kit';
import { bakeLook } from './look';
import { SOFT, soften } from '../soft';
import { softBlob, leafGrad } from './trees';

export interface ForestOpt {
  area: { x0: number; x1: number; z0: number; z1: number }; // 나무를 뿌릴 큰 네모
  dist: (x: number, z: number) => number; // 막힌 가장자리에서 바깥으로 떨어진 거리(m). 음수면 나무를 못 둠
  start: (x: number, z: number) => number; // 이 거리부터 나무(카메라를 가리지 않게 쪽마다 다르게)
  y: (x: number, z: number) => number; // 땅 높이(뒷마당 언덕)
  floorSkip: (x: number, z: number) => boolean; // 숲 바닥을 깔지 않을 칸(걷는 땅 덮개 아래·광산 산·언덕 위)
  center: { x: number; z: number }; // 방향 나누기 기준
}

const ico = (r = 1) => new THREE.IcosahedronGeometry(r, 0);

/** 폭신한 활엽수(키 약 5.5m): 굵은 밑동 + 둥근 잎 덩어리 4개, 아래 어둡고 위 밝은 3단 색 */
function broadleaf(): THREE.BufferGeometry {
  const k = new Kit(rng(7), 0.05), A = 0x4f8a3a, B = 0x6fae44, C = 0x93c95a;
  if (SOFT) { // ?soft=1: 매끈한 큰 공 + 옆 공(삼각형 수는 예전과 같음)
    k.add(cyl(0.2, 0.34, 2.0, 6, true), 0x7d5230, M([0, 1, 0]), 0);
    const c = new THREE.Vector3(0, 3.1, 0), paint = leafGrad({ a: A, b: B, c: C }, 1.7, 5.0);
    k.add(softBlob([0, 3.3, 0], [1.85, 1.65, 1.85], 7, 5, c), paint, undefined, 0.04);
    k.add(softBlob([1.15, 2.55, 0.4], [1.2, 1.05, 1.2], 6, 4, c), paint, undefined, 0.04);
    return finish(k);
  }
  k.add(cyl(0.2, 0.34, 2.0, 6), 0x7d5230, M([0, 1, 0]), 0);
  const blobs: [number, number, number, number][] = [[0, 3.2, 0, 1.7], [1.2, 2.5, 0.4, 1.15], [-1.1, 2.6, -0.4, 1.2], [0.2, 4.3, 0.1, 1.15]];
  for (const [x, y, z, r] of blobs) k.add(ico(), (p) => (p.y > 0.3 ? C : p.y > -0.35 ? B : A), M([x, y, z], [r, r * 0.88, r], [0.3, x * 3 + y, 0]), 0.04);
  return finish(k);
}

/** 층층 침엽수(키 약 7m): 속 빈 원뿔 3단, 위로 갈수록 밝음 */
function conifer(): THREE.BufferGeometry {
  const k = new Kit(rng(11), 0.04), tones = [0x2f6b47, 0x3d7e4f, 0x4f9459];
  k.add(cyl(0.16, 0.24, 1.2, 4), 0x6e4a2c, M([0, 0.6, 0]), 0);
  for (let i = 0; i < 3; i++) {
    const r = 1.9 - i * 0.55, h = 2.5 - i * 0.2;
    k.add(new THREE.CylinderGeometry(0.03, r, h, 6, 1, true), tones[i], M([0, 1.5 + i * 1.5 + h / 2 - 0.5, 0], 1, [0, i * 0.7, 0]), 0.03);
  }
  return finish(k);
}

/** 하얀 줄기 자작나무(키 약 6m): 흰 줄기에 어두운 줄무늬 + 옅은 노란 연두 잎 덩어리 3개 */
function birch(): THREE.BufferGeometry {
  const k = new Kit(rng(13), 0.04);
  k.add(cyl(0.12, 0.2, 3.6, 5), (p) => (Math.abs(((p.y * 2.4) % 1)) < 0.12 ? 0x4a4a42 : 0xf1ede2), M([0, 1.8, 0]), 0);
  if (SOFT) {
    const c = new THREE.Vector3(0, 4.0, 0), paint = leafGrad({ a: 0x86ae4c, b: 0xa6c85a, c: 0xc7dd6a }, 3.0, 5.6);
    k.add(softBlob([0, 4.4, 0], [1.15, 1.4, 1.15], 6, 4, c), paint, undefined, 0.04);
    k.add(softBlob([0.65, 3.55, 0.3], [0.85, 0.95, 0.85], 5, 3, c), paint, undefined, 0.04);
    return finish(k);
  }
  const blobs: [number, number, number, number][] = [[0, 4.4, 0, 1.25], [0.7, 3.5, 0.3, 0.9], [-0.6, 3.7, -0.3, 0.95]];
  for (const [x, y, z, r] of blobs) k.add(ico(), (p) => (p.y > 0.2 ? 0xc7dd6a : p.y > -0.3 ? 0xa6c85a : 0x86ae4c), M([x, y, z], [r * 0.9, r * 1.15, r * 0.9], [0.2, x * 5, 0]), 0.04);
  return finish(k);
}

/** 앞줄 덤불: 잎 덩어리 2개(땅과 숲을 이어 줌) */
function undergrowth(): THREE.BufferGeometry {
  const k = new Kit(rng(17), 0.05);
  if (SOFT) {
    const c = new THREE.Vector3(0.05, 0.1, 0.1), paint = leafGrad({ a: 0x4f8a3a, b: 0x66a344, c: 0x7db84a }, 0, 1.0);
    for (const [x, z, r] of [[-0.5, 0, 0.8], [0.6, 0.2, 0.62]] as const) k.add(softBlob([x, r * 0.55, z], [r, r * 0.78, r], 5, 3, c), paint, undefined, 0.04);
    return finish(k);
  }
  for (const [x, z, r] of [[-0.5, 0, 0.8], [0.6, 0.2, 0.62]] as const) k.add(ico(), (p) => (p.y > 0.15 ? 0x7db84a : 0x4f8a3a), M([x, r * 0.55, z], [r, r * 0.75, r], [0, x * 4, 0]), 0.04);
  return finish(k);
}

function finish(k: Kit) { const g = dropGroundFaces(k.build()); bakeLook(g, 1.1); return g; } // 땅속 밑면(줄기 밑 등)은 빼고

const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z), fx = sm(0, 1, x - i), fz = sm(0, 1, z - j);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

/** 숲 바닥: 가장자리에서 멀어질수록 풀색 → 짙은 숲 바닥색(끝없는 평야처럼 안 보이게). 그리기 1번 */
function forestFloor(o: ForestOpt): THREE.Mesh {
  const cell = 11, pos: number[] = [], col: number[] = [], nor: number[] = [];
  const near = new THREE.Color(0x9cc46a), far = new THREE.Color(0x3f6e34), c = new THREE.Color();
  const { x0, x1, z0, z1 } = o.area;
  const tint = (x: number, z: number) => {
    const n = noise(x * 0.05, z * 0.05) * 0.6 + noise(x * 0.17, z * 0.17) * 0.4;
    return c.copy(near).lerp(far, sm(2, 60, Math.max(0, o.dist(x, z)))).offsetHSL(0, 0, (n - 0.5) * 0.08);
  };
  for (let x = x0; x < x1; x += cell) for (let z = z0; z < z1; z += cell) {
    if (o.floorSkip(x + cell / 2, z + cell / 2)) continue;
    const q: [number, number][] = [[x, z], [x, z + cell], [x + cell, z], [x + cell, z], [x, z + cell], [x + cell, z + cell]];
    for (const [px, pz] of q) { const t = tint(px, pz); pos.push(px, 0.012, pz); col.push(t.r, t.g, t.b); nor.push(0, 1, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -0.5 });
  const m = new THREE.Mesh(g, SOFT ? soften(fm, { rim: 0, pastel: 0.15 }) : fm);
  m.receiveShadow = true; m.name = 'forest-floor';
  return m;
}

/** 놓을 자리(행렬)·밝기를 받아 도형들을 한 덩어리로(꼭짓점 색 × 밝기) */
function mergePuts(list: { g: THREE.BufferGeometry; m: THREE.Matrix4; c: number }[]): THREE.BufferGeometry {
  const n = list.reduce((a, p) => a + p.g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let o = 0;
  for (const { g, m, c } of list) {
    const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color;
    nm.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++, o += 3) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); pos[o] = v.x; pos[o + 1] = v.y; pos[o + 2] = v.z;
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[o] = v.x; nor[o + 1] = v.y; nor[o + 2] = v.z;
      col[o] = C.getX(i) * c; col[o + 1] = C.getY(i) * c; col[o + 2] = C.getZ(i) * c;
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}

export function buildForest(scene: THREE.Scene, o: ForestOpt) {
  const rand = rng(404);
  type P = { x: number; z: number; s: number; yaw: number; row: number; side: number };
  const spots: P[] = [];
  const keep = [0.95, 0.62, 0.32]; // 뒷줄일수록 성기게(삼각형 예산): 앞줄은 빽빽, 뒷줄은 앞줄 사이로 어둡게 보임
  const span = [8, 9, 12]; // 줄마다 두께(m)
  const step = 6.2;
  const { x0, x1, z0, z1 } = o.area;
  // side: 0 북 · 1 서 · 2 동 · 3 남 — 기준점에서 본 방향
  const sideOf = (x: number, z: number) => {
    const dx = x - o.center.x, dz = z - o.center.z;
    return Math.abs(dx) * 0.8 > Math.abs(dz) ? (dx < 0 ? 1 : 2) : dz < 0 ? 0 : 3;
  };
  for (let x = x0; x < x1; x += step) for (let z = z0; z < z1; z += step) {
    const px = x + rand() * step * 0.85, pz = z + rand() * step * 0.85;
    const d = o.dist(px, pz) - o.start(px, pz);
    if (d < 0) continue;
    const row = d < span[0] ? 0 : d < span[0] + span[1] ? 1 : d < span[0] + span[1] + span[2] ? 2 : -1;
    if (row < 0 || rand() > keep[row]) continue;
    spots.push({ x: px, z: pz, s: 1.2 + rand() * 0.5 + row * 0.2, yaw: rand() * 6.28, row, side: sideOf(px, pz) });
  }
  // 종류 나누기: 앞줄은 활엽수·자작나무, 뒷줄은 침엽수가 늘어난다
  const buckets: P[][][] = [0, 1, 2, 3].map(() => [[], [], []]);
  for (const p of spots) {
    const r = rand();
    const t = p.row === 0 ? (r < 0.5 ? 0 : r < 0.8 ? 2 : 1) : p.row === 1 ? (r < 0.3 ? 0 : r < 0.5 ? 2 : 1) : (r < 0.15 ? 0 : r < 0.25 ? 2 : 1);
    buckets[p.side][t].push(p);
  }
  const mat = solidMat();
  const geos = [broadleaf(), conifer(), birch()], ug = undergrowth();
  // 그리기 덩어리: 기준점에서 본 각도로 16조각(폰 세로 화면은 옆 시야가 약 30° 라 조각이 작을수록 화면 밖 조각을 많이 안 그림).
  // 조각마다 나무·덤불을 한 메시로 미리 합친다(예전 인스턴싱과 자리·크기·색이 같다: 인스턴스 색 = 꼭짓점 색에 곱해 둠)
  const SECT = 16, chunk = (x: number, z: number) => Math.floor(((Math.atan2(z - o.center.z, x - o.center.x) / (Math.PI * 2)) + 1) * SECT) % SECT;
  type Put = { g: THREE.BufferGeometry; m: THREE.Matrix4; c: number };
  const chunks: Put[][] = Array.from({ length: SECT }, () => []);
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  let tris = 0, draws = 1; // 숲 바닥
  for (const sideB of buckets) geos.forEach((g, i) => {
    for (const p of sideB[i]) { // 난수를 예전과 같은 차례로 뽑는다(자리·색이 그대로)
      const sy = p.s * (0.9 + rand() * 0.25);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, o.y(p.x, p.z) - 0.1, p.z), q.setFromEuler(e.set(0, p.yaw, 0)), new THREE.Vector3(p.s, sy, p.s));
      chunks[chunk(p.x, p.z)].push({ g, m, c: 1 - p.row * 0.16 - rand() * 0.1 }); // 뒷줄일수록 어둡게
    }
  });
  // 앞줄 덤불: 가장자리 바로 바깥에 띄엄띄엄(나무 줄 앞)
  const bushes: P[] = [];
  for (let x = x0; x < x1; x += 3.2) for (let z = z0; z < z1; z += 3.2) {
    const px = x + rand() * 2.4, pz = z + rand() * 2.4, d = o.dist(px, pz);
    if (d < 0.8 || d > o.start(px, pz) + 1.5 || rand() > 0.35) continue;
    bushes.push({ x: px, z: pz, s: 0.9 + rand() * 0.6, yaw: rand() * 6.28, row: 0, side: 0 });
  }
  for (const p of bushes) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, o.y(p.x, p.z), p.z), q.setFromEuler(e.set(0, p.yaw, 0)), new THREE.Vector3(p.s, p.s, p.s));
    chunks[chunk(p.x, p.z)].push({ g: ug, m, c: 0.85 + rand() * 0.2 });
  }
  const group = new THREE.Group(); group.name = 'forest';
  chunks.forEach((list, ci) => {
    if (!list.length) return;
    const mesh = new THREE.Mesh(mergePuts(list), mat); mesh.name = `forest-${ci}`;
    group.add(mesh); draws++;
    tris += mesh.geometry.attributes.position.count / 3;
  });
  const floor = forestFloor(o);
  scene.add(group, floor);
  tris += floor.geometry.attributes.position.count / 3;
  return { tris: Math.round(tris), draws, trees: spots.length, bushes: bushes.length };
}

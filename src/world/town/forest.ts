// 가장자리 숲 띠: 못 나가는 동·북·남쪽을 질 좋은 나무 3종(폭신한 활엽수·층층 침엽수·하얀 자작나무)으로 빽빽하게 막는다.
// 서쪽은 광산 산·능선(mapMine)이 막으므로 여기 없음. 남쪽 대문 길(|x|<gate)은 비워 둔다(기찻길 자리).
// 종류별 InstancedMesh 1번씩 + 앞줄 덤불 1번 + 숲 바닥 1번 = 그리기 5번, 삼각형 약 1.3만. 그림자 없음.
import * as THREE from 'three';
import { Kit, M, rng, solidMat, cyl } from '../shops/kit';
import { bakeLook } from './look';

export interface ForestOpt { halfW: number; north: number; south: number; gate: number; x0: number; x1: number; z0: number; z1: number }

const ico = (r = 1) => new THREE.IcosahedronGeometry(r, 0);

/** 폭신한 활엽수(키 약 5.5m): 굵은 밑동 + 둥근 잎 덩어리 4개, 아래 어둡고 위 밝은 3단 색 */
function broadleaf(): THREE.BufferGeometry {
  const k = new Kit(rng(7), 0.05), A = 0x4f8a3a, B = 0x6fae44, C = 0x93c95a;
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
  const blobs: [number, number, number, number][] = [[0, 4.4, 0, 1.25], [0.7, 3.5, 0.3, 0.9], [-0.6, 3.7, -0.3, 0.95]];
  for (const [x, y, z, r] of blobs) k.add(ico(), (p) => (p.y > 0.2 ? 0xc7dd6a : p.y > -0.3 ? 0xa6c85a : 0x86ae4c), M([x, y, z], [r * 0.9, r * 1.15, r * 0.9], [0.2, x * 5, 0]), 0.04);
  return finish(k);
}

/** 앞줄 덤불: 잎 덩어리 2개 + 가끔 돌처럼 낮게(땅과 숲을 이어 줌) */
function undergrowth(): THREE.BufferGeometry {
  const k = new Kit(rng(17), 0.05);
  for (const [x, z, r] of [[-0.5, 0, 0.8], [0.6, 0.2, 0.62]] as const) k.add(ico(), (p) => (p.y > 0.15 ? 0x7db84a : 0x4f8a3a), M([x, r * 0.55, z], [r, r * 0.75, r], [0, x * 4, 0]), 0.04);
  return finish(k);
}

function finish(k: Kit) { const g = k.build(); bakeLook(g, 1.1); return g; }

const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z), fx = sm(0, 1, x - i), fz = sm(0, 1, z - j);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

/** 숲 바닥: 걷는 땅 둘레를 풀색에서 짙은 숲 바닥색으로 서서히 어둡게(끝없는 평야처럼 안 보이게). 그리기 1번 */
function forestFloor(o: ForestOpt): THREE.Mesh {
  const cell = 8, pos: number[] = [], col: number[] = [], nor: number[] = [];
  const near = new THREE.Color(0x9cc46a), far = new THREE.Color(0x3f6e34), c = new THREE.Color();
  const X0 = o.x0 - 4, X1 = o.x1 + 90, Z0 = o.z0 - 90, Z1 = o.z1 + 90;
  const tint = (x: number, z: number) => {
    const d = Math.max(0, o.x0 - x, x - o.x1, o.z0 - z, z - o.z1);
    const n = noise(x * 0.05, z * 0.05) * 0.6 + noise(x * 0.17, z * 0.17) * 0.4;
    c.copy(near).lerp(far, sm(2, 70, d)).offsetHSL(0, 0, (n - 0.5) * 0.08);
    return c;
  };
  for (let x = X0; x < X1; x += cell) for (let z = Z0; z < Z1; z += cell) {
    const cx = x + cell / 2, cz = z + cell / 2;
    if (cx > o.x0 && cx < o.x1 && cz > o.z0 && cz < o.z1) continue; // 걷는 땅 덮개 아래는 생략
    if (cx < o.x0 && cz > o.z0 - 40 && cz < o.z1 + 30) continue; // 서쪽은 광산 능선·땅 구멍(광산 입구)이 있어 건드리지 않는다
    const q: [number, number][] = [[x, z], [x + cell, z], [x, z + cell], [x + cell, z], [x + cell, z + cell], [x, z + cell]];
    for (const [px, pz] of q) { const t = tint(px, pz); pos.push(px, 0.012, pz); col.push(t.r, t.g, t.b); nor.push(0, 1, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -0.5 }));
  m.receiveShadow = true; m.name = 'forest-floor';
  return m;
}

export function buildForest(scene: THREE.Scene, o: ForestOpt) {
  const rand = rng(404);
  const fx = o.halfW + 1.1, fz = o.south + 1.1; // 동쪽·남쪽 울타리 자리
  type P = { x: number; z: number; s: number; yaw: number; row: number; side?: number };
  const spots: P[] = [];
  const rows = [5, 13, 22]; // 울타리·가장자리에서 바깥으로 줄 간격(m)
  const step = 8.6;
  // side: 0 동쪽 위쪽 · 1 동쪽 아래쪽 · 2 북쪽 · 3 남쪽 — 면마다 따로 그려 화면 밖 면은 안 그림(절두체 컬링)
  const keep = [0.8, 0.5, 0.3]; // 뒷줄일수록 성기게(삼각형 예산): 앞줄은 빽빽, 뒷줄은 앞줄 사이로 어둡게 보임
  const put = (x: number, z: number, row: number, side: number) => rand() < keep[row] && spots.push({ x, z, s: 1 + rand() * 0.45 + row * 0.18, yaw: rand() * 6.28, row, side });
  // 동쪽: 남쪽 끝에서 북쪽 끝까지
  for (let r = 0; r < 3; r++) for (let z = o.south + 34; z > o.north - 36; z -= step) put(fx + rows[r] + rand() * 3, z + rand() * step * 0.7, r, z < 10 ? 0 : 1);
  // 북쪽
  for (let r = 0; r < 3; r++) for (let x = -o.halfW - 8; x < fx + 50; x += step) put(x + rand() * step * 0.7, o.north - 6 - rows[r] + rand() * 3 - 3, r, 2);
  // 남쪽: 카메라를 가리지 않게 멀리서 시작, 대문 길은 비움
  for (let r = 1; r < 3; r++) for (let x = -o.halfW - 8; x < fx + 50; x += step) {
    if (Math.abs(x) < o.gate + 3) continue;
    put(x + rand() * step * 0.7, fz + 12 + rows[r] + rand() * 3, r, 3);
  }
  // 종류 나누기: 앞줄은 활엽수·자작나무, 뒷줄은 침엽수가 늘어난다
  const buckets: P[][][] = [0, 1, 2, 3].map(() => [[], [], []]);
  for (const p of spots) {
    const r = rand();
    const t = p.row === 0 ? (r < 0.5 ? 0 : r < 0.8 ? 2 : 1) : p.row === 1 ? (r < 0.3 ? 0 : r < 0.5 ? 2 : 1) : (r < 0.15 ? 0 : r < 0.25 ? 2 : 1);
    buckets[p.side!][t].push(p);
  }
  const mat = solidMat();
  const geos = [broadleaf(), conifer(), birch()];
  const group = new THREE.Group(); group.name = 'forest';
  let tris = 0;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), cc = new THREE.Color();
  let draws = 1; // 숲 바닥
  for (const sideB of buckets) geos.forEach((g, i) => {
    const list = sideB[i];
    if (!list.length) return;
    const im = new THREE.InstancedMesh(g, mat, Math.max(1, list.length));
    list.forEach((p, n) => {
      const sy = p.s * (0.9 + rand() * 0.25);
      m.compose(new THREE.Vector3(p.x, 0, p.z), q.setFromEuler(e.set(0, p.yaw, 0)), new THREE.Vector3(p.s, sy, p.s));
      im.setMatrixAt(n, m);
      im.setColorAt(n, cc.setScalar(1 - p.row * 0.16 - rand() * 0.1)); // 뒷줄일수록 어둡게
    });
    im.count = list.length; im.computeBoundingSphere(); im.name = `forest-${i}`; draws++;
    group.add(im);
    tris += list.length * g.attributes.position.count / 3;
  });
  // 앞줄 덤불: 가장자리 바로 안쪽·바깥쪽에 띄엄띄엄
  const ug = undergrowth(), bushes: P[] = [];
  for (let z = o.south + 6; z > o.north - 8; z -= 5.5) bushes.push({ x: fx + 1.8 + rand() * 2.2, z, s: 0.9 + rand() * 0.6, yaw: rand() * 6.28, row: 0 });
  for (let x = -o.halfW; x < fx + 4; x += 5.5) bushes.push({ x, z: o.north - 5 - rand() * 2.5, s: 0.9 + rand() * 0.6, yaw: rand() * 6.28, row: 0 });
  for (let x = -o.halfW; x < fx + 4; x += 5.5) if (Math.abs(x) > o.gate + 2) bushes.push({ x, z: fz + 3 + rand() * 3, s: 0.9 + rand() * 0.6, yaw: rand() * 6.28, row: 0 });
  const bm = new THREE.InstancedMesh(ug, mat, bushes.length);
  bushes.forEach((p, n) => { m.compose(new THREE.Vector3(p.x, 0, p.z), q.setFromEuler(e.set(0, p.yaw, 0)), new THREE.Vector3(p.s, p.s, p.s)); bm.setMatrixAt(n, m); bm.setColorAt(n, cc.setScalar(0.85 + rand() * 0.2)); });
  bm.computeBoundingSphere(); group.add(bm); draws++;
  tris += bushes.length * ug.attributes.position.count / 3;
  const floor = forestFloor(o);
  scene.add(group, floor);
  return { tris: Math.round(tris), draws, trees: spots.length };
}

// 땅 무늬: 잔잔한 풀 색(꼭짓점 색) + 길·광장은 셰이더로 또렷하게(paving.ts) + 제단 앞 발바닥 줄, 풀포기·꽃(인스턴싱)
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, M, rng } from '../shops/kit';
import { pawAt } from './props';
import { applyPathShader, type PlazaDisc } from './paving';
import { SOFT, soften } from '../soft';
import { roundNormals } from '../shops/kit';

export interface Seg { x1: number; z1: number; x2: number; z2: number; w: number }
export interface Plaza { x: number; z: number; rx: number; rz: number }

/** 길 중심에서 바깥으로 얼마나 떨어졌나(음수 = 길 안쪽) */
export function makePathField(segs: Seg[], plazas: Plaza[]) {
  return (x: number, z: number) => {
    let d = 1e9;
    for (const s of segs) {
      const dx = s.x2 - s.x1, dz = s.z2 - s.z1, t = Math.max(0, Math.min(1, ((x - s.x1) * dx + (z - s.z1) * dz) / (dx * dx + dz * dz)));
      d = Math.min(d, Math.hypot(x - s.x1 - dx * t, z - s.z1 - dz * t) - s.w / 2);
    }
    for (const p of plazas) d = Math.min(d, (Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz) - 1) * Math.min(p.rx, p.rz));
    return d;
  };
}

const hash = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 부드러운 값 잡음 0~1 */
function noise(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z), fx = sm(0, 1, x - i), fz = sm(0, 1, z - j);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

export interface GroundOpt { x0: number; x1: number; z0: number; z1: number; field: (x: number, z: number) => number; paws: [number, number, number][]; base: number; segs: Seg[]; disc: PlazaDisc }

/** 걷는 땅 덮개 한 장(그리기 1번). base = 아래 땅 색(가장자리가 여기로 이어짐) */
export function buildGround(o: GroundOpt) {
  const cell = 5.6, nx = Math.ceil((o.x1 - o.x0) / cell), nz = Math.ceil((o.z1 - o.z0) / cell);
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const GD = new THREE.Color(0x76ab52), GM = new THREE.Color(0x9cc46a), GL = new THREE.Color(0xb6d874), PATCH = new THREE.Color(0x5f9a48), SUN = new THREE.Color(0xc8dc7e);
  const BASE = new THREE.Color(o.base);
  const c = new THREE.Color(), t2 = new THREE.Color();
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = o.x0 + i * cell, z = o.z0 + j * cell;
    const n = noise(x * 0.06, z * 0.06) * 0.65 + noise(x * 0.2, z * 0.2) * 0.35;
    c.copy(n < 0.5 ? t2.copy(GD).lerp(GM, n * 2) : t2.copy(GM).lerp(GL, (n - 0.5) * 2));
    // 아주 큰 얼룩: 짙은 풀밭 / 볕 드는 연두 풀밭이 군데군데(평평한 한 색으로 안 보이게)
    const big = noise(x * 0.025 + 40, z * 0.025 + 7);
    if (big > 0.62) c.lerp(PATCH, sm(0.62, 0.8, big) * 0.7); else if (big < 0.32) c.lerp(SUN, sm(0.32, 0.12, big) * 0.6);
    c.offsetHSL(0, 0, (hash(i, j) - 0.5) * 0.025);
    const edge = Math.min(i, j, nx - i, nz - j) * cell;
    c.lerp(BASE, 1 - sm(0, 6, edge)); // 테두리는 아래 땅 색으로 이어 붙임
    pos.push(x, 0.03, z); col.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1;
    if ((i + j) % 2) idx.push(a, d, b, b, d, e); else idx.push(a, d, e, a, e, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  // 발바닥 자국(바닥에 납작)
  const k = new Kit(rng(5), 0);
  for (const [x, z, yaw] of o.paws) pawAt(k, 0x9a7f58, M([x, 0.06, z], 1, [0, yaw, 0]).multiply(M([0, 0, 0], 1, [-Math.PI / 2, 0, 0])), 0.5);
  const merged = o.paws.length ? mergeGeometries([g.toNonIndexed(), k.build()], false)! : g.toNonIndexed(); // 자국이 없으면(광장) 땅만
  const gm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  applyPathShader(gm, o.segs, o.disc);
  const mesh = new THREE.Mesh(merged, SOFT ? soften(gm, { rim: 0, pastel: 0.1 }) : gm);
  mesh.receiveShadow = true; mesh.name = 'town-ground';
  return { mesh, tris: merged.attributes.position.count / 3 };
}

/** 풀포기 + 꽃 무리(인스턴싱 2번 그리기). ok(x,z) = 놓아도 되는 자리인지 */
export function buildGrass(a: { x0: number; x1: number; z0: number; z1: number; ok: (x: number, z: number) => boolean; bedOk: (x: number, z: number) => boolean; tufts: number; flowerPatches: number }) {
  const rand = rng(21), group = new THREE.Group(); group.name = 'town-grass';
  const tk = new Kit(rand, 0);
  for (let i = 0; i < 3; i++) {
    const g = new THREE.ConeGeometry(0.1, 0.62, 3, 1, true).translate(0, 0.31, 0);
    tk.add(g, (p) => (p.y > 0.4 ? 0xb9d96f : p.y > 0.2 ? 0x8cc060 : 0x5f9a46), M([0, 0, 0.04], 1, [(i - 1) * 0.5, i * 2.1, (i - 1) * 0.25]), 0);
  }
  const tuftGeo = tk.build();
  const tm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const tufts = new THREE.InstancedMesh(tuftGeo, SOFT ? soften(tm, { rim: 0, pastel: 0.15 }) : tm, a.tufts);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), cc = new THREE.Color();
  let n = 0;
  for (let tries = 0; n < a.tufts && tries < a.tufts * 12; tries++) {
    const x = a.x0 + rand() * (a.x1 - a.x0), z = a.z0 + rand() * (a.z1 - a.z0);
    if (!a.ok(x, z)) continue;
    const s = 0.8 + rand() * 0.9;
    m.compose(new THREE.Vector3(x, 0.03, z), q.setFromEuler(e.set(0, rand() * 6, 0)), new THREE.Vector3(s, s * (0.8 + rand() * 0.5), s));
    tufts.setMatrixAt(n, m); tufts.setColorAt(n, cc.setHSL(0.27 + rand() * 0.05, 0.5, 0.78 + rand() * 0.3)); n++;
  }
  tufts.count = n; tufts.instanceMatrix.needsUpdate = true; group.add(tufts);
  // 꽃: 무리지어 핀다
  const cols = [0xf4a3b5, 0xfff1a8, 0xffffff, 0xffc27a, 0xd7b6f0];
  const per = 7, total = a.flowerPatches * per;
  const flo = new THREE.OctahedronGeometry(0.15, 0);
  if (SOFT) roundNormals(flo); // ?soft=1: 꽃도 둥글게 보이게(삼각형 그대로)
  const fm = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const fl = new THREE.InstancedMesh(flo.translate(0, 0.17, 0), SOFT ? soften(fm, { rim: 0.1, pastel: 0.15 }) : fm, total);
  let f = 0;
  for (let p = 0; p < a.flowerPatches; p++) {
    let cx = 0, cz = 0, ok = false;
    for (let t = 0; t < 30 && !ok; t++) { cx = a.x0 + rand() * (a.x1 - a.x0); cz = a.z0 + rand() * (a.z1 - a.z0); ok = a.bedOk(cx, cz); }
    if (!ok) continue;
    const col = cols[p % cols.length];
    for (let i = 0; i < per; i++) {
      const x = cx + (rand() - 0.5) * 2.6, z = cz + (rand() - 0.5) * 1.2;
      if (!a.bedOk(x, z)) continue;
      const s = 0.8 + rand() * 0.6;
      fl.setMatrixAt(f, m.compose(new THREE.Vector3(x, 0.03, z), q.identity(), new THREE.Vector3(s, s, s)));
      fl.setColorAt(f, cc.set(rand() < 0.2 ? 0xffffff : col)); f++;
    }
  }
  fl.count = f; fl.instanceMatrix.needsUpdate = true; group.add(fl);
  return { group, tris: n * tuftGeo.attributes.position.count / 3 + f * 8 };
}

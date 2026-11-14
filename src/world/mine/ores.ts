// 광석 덩이 4종(돌·구리·금·다이아): 각진 바위 + 색 수정. 모양·재질은 함께 쓰고, 게임이 자리마다 놓고 숨기고 다시 띄운다.
// 원점 = 바닥에 닿는 가운데, 반지름 약 0.8m(광부 키 1.4m 기준).
import * as THREE from 'three';
import { Bag, bake, bakedMat, mat, rough, hash, along } from './kit';

export type OreType = 'stone' | 'copper' | 'gold' | 'diamond';
export const ORE_TYPES: OreType[] = ['stone', 'copper', 'gold', 'diamond'];
export const ORE_RADIUS = 0.85;

const ROCK: Record<OreType, number[]> = {
  stone: [0x9b969c, 0x8a858c, 0xa8a3a8],
  copper: [0x9a8a86, 0x8e7d79, 0xa49390],
  gold: [0x9c8a80, 0x8f7c73, 0xaa978c],
  diamond: [0x8d8796, 0x7f7a8a, 0x9a94a3],
};
const GEM: Record<OreType, number[]> = {
  stone: [0xc9c4c8, 0xb7b1b8],
  copper: [0xe0843f, 0xf0a060],
  gold: [0xffcf3a, 0xffe27a],
  diamond: [0x63eeff, 0xb4fbff],
};

/** 파편 색(lab/mapOreFx.ts): 바위 몸통 색 · 박힌 덩이·수정 색 */
export const oreColors = (t: OreType) => ({ rock: ROCK[t][0], gem: GEM[t][0] });

function build(type: OreType) {
  const b = new Bag();
  const ico0 = new THREE.IcosahedronGeometry(1, 0), ico1 = new THREE.IcosahedronGeometry(1, 1);
  const rc = ROCK[type];
  // 큰 몸통 + 곁 덩이 2개
  b.add(rough(ico1, 0.2, 11, [1, 0.72, 0.95]), rc[0], mat([0, 0.42, 0], 0.72));
  b.add(rough(ico0, 0.15, 12, [1, 0.8, 1]), rc[1], mat([0.5, 0.22, 0.25], 0.36, [0.4, 1, 0]));
  const gc = GEM[type];
  if (type === 'stone') {
    // 돌: 밝은 회색 덩이가 튀어나옴
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + 0.3, p = new THREE.Vector3(Math.cos(a) * 0.45, 0.55 + hash(i, 1) * 0.25, Math.sin(a) * 0.4);
      b.add(rough(ico0, 0.12, 20 + i), gc[i % 2], mat([p.x, p.y, p.z], 0.2 + hash(i, 2) * 0.08, [i, i * 2, 0]));
    }
  } else {
    // 금속·보석: 몸통에 박힌 덩이 + 위로 솟은 수정
    const prism = new THREE.CylinderGeometry(1, 1.1, 1, 6, 1, true).translate(0, 0.5, 0);
    const tip = new THREE.ConeGeometry(1, 1, 6, 1, true).translate(0, 0.5, 0);
    const n = 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.4, out = i === 0 ? 0 : 0.32;
      const base = new THREE.Vector3(Math.cos(a) * out, 0.62, Math.sin(a) * out);
      const dir = new THREE.Vector3(Math.cos(a) * (i ? 0.55 : 0.1), 1, Math.sin(a) * (i ? 0.55 : 0.1));
      const len = i === 0 ? 0.75 : 0.42 + hash(i, 3) * 0.2, r = i === 0 ? 0.15 : 0.1;
      if (type === 'copper') {
        b.add(rough(ico0, 0.1, 30 + i), gc[i % 2], mat([base.x * 1.3, 0.5 + hash(i) * 0.2, base.z * 1.3], 0.17 + hash(i, 4) * 0.05, [i, i, 0]), { glow: 1 });
        continue;
      }
      const tipC = new THREE.Color(gc[0]).lerp(new THREE.Color(0xffffff), 0.45).getHex();
      b.add(prism, gc[0], along(base, dir, [r, len * 0.7, r], i), { glow: 1 });
      b.add(tip, tipC, along(base.clone().addScaledVector(dir.clone().normalize(), len * 0.7), dir, [r * 1.1, len * 0.32, r * 1.1], i), { glow: 1 });
    }
    if (type === 'gold') for (let i = 0; i < 3; i++) b.add(ico0, gc[1], mat([Math.cos(i * 2.1) * 0.62, 0.32, Math.sin(i * 2.1) * 0.55], 0.12, [i, i, 0]), { glow: 1 });
  }
  const g = b.merge();
  const key = new THREE.Vector3(0.4, 0.85, 0.35).normalize();
  return bake(g, [], (_p, n) => 0.62 + 0.42 * Math.max(0, n.dot(key)) + 0.1 * n.y);
}

let shared: { geo: Record<OreType, THREE.BufferGeometry>; mat: THREE.Material } | null = null;
/** 4종 광석 모양(함께 쓰기) + 재질 하나 */
export function oreAssets() {
  if (!shared) {
    const geo = {} as Record<OreType, THREE.BufferGeometry>;
    for (const t of ORE_TYPES) geo[t] = build(t);
    shared = { geo, mat: bakedMat() };
  }
  return shared;
}

/** 광석 자리 목록을 종류별 인스턴스 4묶음으로(그리기 4번). setVisible / setScale 로 숨기기·되살리기·맞을 때 찌그러짐 */
export function createOreField(spots: { pos: THREE.Vector3; type: OreType }[]) {
  const { geo, mat: m } = oreAssets();
  const group = new THREE.Group();
  group.name = 'mine-ores';
  const meshes = {} as Record<OreType, THREE.InstancedMesh>;
  const slot: { type: OreType; i: number; base: THREE.Matrix4 }[] = [];
  for (const t of ORE_TYPES) {
    const list = spots.filter((s) => s.type === t);
    const im = new THREE.InstancedMesh(geo[t], m, Math.max(1, list.length));
    im.count = list.length;
    meshes[t] = im; group.add(im);
  }
  const cnt: Record<OreType, number> = { stone: 0, copper: 0, gold: 0, diamond: 0 };
  spots.forEach((s, k) => {
    const i = cnt[s.type]++;
    const base = new THREE.Matrix4().compose(s.pos, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash(k, 5) * 6.28), new THREE.Vector3().setScalar(0.92 + hash(k, 6) * 0.2));
    meshes[s.type].setMatrixAt(i, base);
    slot.push({ type: s.type, i, base });
  });
  for (const t of ORE_TYPES) { meshes[t].instanceMatrix.needsUpdate = true; meshes[t].computeBoundingSphere(); }
  const tmp = new THREE.Matrix4(), sc = new THREE.Matrix4(), rot = new THREE.Matrix4(), eu = new THREE.Euler();
  function setScale(k: number, s: number) {
    const o = slot[k];
    tmp.copy(o.base).multiply(sc.makeScale(s, s, s));
    meshes[o.type].setMatrixAt(o.i, tmp);
    meshes[o.type].instanceMatrix.needsUpdate = true;
  }
  /** 맞을 때·금 갈 때 모양: 옆으로 sxz·위로 sy 배, 바닥을 축으로 tx·tz(라디안) 기울기(lab/mapOreFx.ts) */
  function setPose(k: number, sxz: number, sy: number, tx: number, tz: number) {
    const o = slot[k];
    tmp.copy(o.base).multiply(rot.makeRotationFromEuler(eu.set(tx, 0, tz))).multiply(sc.makeScale(sxz, sy, sxz));
    meshes[o.type].setMatrixAt(o.i, tmp);
    meshes[o.type].instanceMatrix.needsUpdate = true;
  }
  return { group, meshes, setScale, setPose, setVisible: (k: number, v: boolean) => setScale(k, v ? 1 : 0) };
}

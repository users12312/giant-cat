// 광산 소품 모양: 랜턴·수정 무더기·광차·나무 상자·나무통·바위·레일.
// s = 단단한 것을 담는 주머니, g = 스스로 빛나는 것(랜턴 유리·수정), h = 빛무리, lights = 굴 안 빛 목록
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Bag, Glow, mat, rough, hash, beam, along } from './kit';
import { floorAt } from './layout';

export interface Bags { s: Bag; g: Bag; h: Bag; lights: Glow[] }
export const WOOD = 0xb5733f, WOOD_D = 0x8f5631, WOOD_L = 0xc9864c, IRON = 0x56505a, IRON_L = 0x77707a;
export const ORE_GRAY = 0x8f8c92, GOLD = 0xffcf3a, CYAN = 0x63eeff, RED = 0xff6b5e;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const BOX = new THREE.BoxGeometry(1, 1, 1);
const RBOX = new RoundedBoxGeometry(1, 1, 1, 1, 0.12);
const CONE4 = new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4);
const SPH = new THREE.SphereGeometry(1, 6, 4);
const PRISM = new THREE.CylinderGeometry(1, 1.1, 1, 6, 1, true).translate(0, 0.5, 0);
const TIP = new THREE.ConeGeometry(1, 1, 6, 1, true).translate(0, 0.5, 0);
const ICO0 = new THREE.IcosahedronGeometry(1, 0);
const ICO1 = new THREE.IcosahedronGeometry(1, 1);
export const geo = { BOX, RBOX, ICO0, ICO1 };

/** 둥근 모서리 판자(작은 크기 상자로 쓰기엔 비싸서 큰 부재에만) */
export const rbox = (b: Bag, c: number, p: [number, number, number], s: [number, number, number], r: [number, number, number] = [0, 0, 0]) =>
  b.add(RBOX, c, mat(p, s, r), { jit: 0.04 });
export const box = (b: Bag, c: number, p: [number, number, number], s: [number, number, number], r: [number, number, number] = [0, 0, 0]) =>
  b.add(BOX, c, mat(p, s, r), { jit: 0.05 });

/** 빛무리 하나 */
export function halo(B: Bags, p: THREE.Vector3, r: number, c: number, k = 1) {
  const col = new THREE.Color(c).multiplyScalar(k);
  B.h.add(SPH, col.getHex(), mat([p.x, p.y, p.z], r), { smooth: true });
}

/** 매달린 랜턴(p = 유리 가운데). light=true 면 굴 안 빛으로도 등록 */
export function lantern(B: Bags, p: THREE.Vector3, s = 1, light = true) {
  const { x, y, z } = p;
  B.s.add(CONE4, IRON, mat([x, y + 0.3 * s, z], [0.3 * s, 0.2 * s, 0.3 * s]));
  box(B.s, IRON, [x, y + 0.2 * s, z], [0.4 * s, 0.06 * s, 0.4 * s]);
  box(B.s, IRON, [x, y - 0.22 * s, z], [0.38 * s, 0.08 * s, 0.38 * s]);
  B.g.add(BOX, 0xffd98a, mat([x, y, z], [0.3 * s, 0.38 * s, 0.3 * s]), { glow: 1 });
  halo(B, p, 0.9 * s, 0xff9a40, 0.4);
  if (light) B.lights.push({ p: p.clone(), c: 0xffb36b, i: 0.95, r: 3.4 });
}

/** 벽 등에 박힌 쇠 팔 + 매달린 랜턴. from = 벽 쪽 붙는 점, out = 벽에서 나오는 방향 */
export function wallLantern(B: Bags, from: THREE.Vector3, out: THREE.Vector3, light = true) {
  const tip = from.clone().addScaledVector(out, 0.55);
  B.s.add(BOX, IRON, beam(from, tip, 0.07, 0.07));
  B.s.add(BOX, IRON, beam(tip, tip.clone().setY(tip.y - 0.25), 0.05, 0.05));
  lantern(B, tip.clone().setY(tip.y - 0.55), 1, light);
}

/** 수정 무더기: base 에서 dir 쪽으로 n개 */
export function crystals(B: Bags, base: THREE.Vector3, dir: THREE.Vector3, color: number, size = 1, n = 4, seed = 0, light = true) {
  const d0 = dir.clone().normalize();
  const tipC = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45).getHex();
  for (let i = 0; i < n; i++) {
    const a = hash(seed, i, 1) * Math.PI * 2, spread = i === 0 ? 0.1 : 0.45 + hash(seed, i, 2) * 0.35;
    const t = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const d = d0.clone().add(t.sub(d0.clone().multiplyScalar(t.dot(d0))).multiplyScalar(spread)).normalize();
    const len = size * (i === 0 ? 1 : 0.5 + hash(seed, i, 3) * 0.4), r = size * (i === 0 ? 0.17 : 0.11);
    const p = base.clone().addScaledVector(t, size * 0.12 * (i ? 1 : 0));
    const spin = hash(seed, i, 4) * 3;
    B.g.add(PRISM, color, along(p, d, [r, len * 0.72, r], spin), { glow: 1 });
    B.g.add(TIP, tipC, along(p.clone().addScaledVector(d, len * 0.72), d, [r * 1.1, len * 0.32, r * 1.1], spin), { glow: 1 });
  }
  const c = base.clone().addScaledVector(d0, size * 0.45);
  halo(B, c, size * 0.95, color, 0.3);
  if (light) B.lights.push({ p: c, c: color, i: 0.85 * size, r: 2.2 * size + 0.6 });
}

/** 각진 바위 하나 */
export function boulder(b: Bag, c: number, p: THREE.Vector3, r: number, seed: number, sq: [number, number, number] = [1, 0.8, 1], detail = 1, rotY = 0) {
  const g = rough(detail ? ICO1 : ICO0, 0.16, seed, sq);
  b.add(g, c, mat([p.x, p.y, p.z], r, [hash(seed, 1) * 0.6, rotY + hash(seed, 2) * 6, 0]), { jit: 0.05 });
}

/** 광석 덩이 몇 개(상자·광차 위) */
export function oreHeap(b: Bags, p: THREE.Vector3, w: number, d: number, kind: 'gray' | 'gold' | 'mix', seed: number) {
  for (let i = 0; i < 6; i++) {
    const x = (hash(seed, i, 7) - 0.5) * w * 0.75, z = (hash(seed, i, 8) - 0.5) * d * 0.75;
    const r = 0.16 + hash(seed, i, 9) * 0.1;
    const gold = kind === 'gold' || (kind === 'mix' && i % 3 === 0);
    if (gold) b.g.add(ICO0, GOLD, mat([p.x + x, p.y + r * 0.5, p.z + z], r * 0.85, [i, i * 2, 0]), { glow: 1 });
    else boulder(b.s, i % 2 ? ORE_GRAY : 0x7d7a82, V(p.x + x, p.y + r * 0.5, p.z + z), r, seed * 10 + i, [1, 0.8, 1], 0);
  }
}

/** 광차(바닥 가운데 p, 방향 yaw) */
export function cart(B: Bags, p: THREE.Vector3, yaw: number, kind: 'gray' | 'gold' | 'mix', seed: number, pitch = 0) {
  const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
  const at = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(m);
  const add = (b: Bag, g: THREE.BufferGeometry, c: number, l: THREE.Matrix4) => b.add(g, c, m.clone().multiply(l));
  const frust = new THREE.CylinderGeometry(0.72, 0.58, 0.75, 4, 1).rotateY(Math.PI / 4);
  add(B.s, frust, WOOD, mat([0, 0.68, 0], [1, 1, 1.4]));
  add(B.s, BOX, IRON, mat([0, 1.0, 0], [1.08, 0.08, 1.48]));
  add(B.s, BOX, IRON, mat([0, 0.5, 0], [0.86, 0.07, 1.22]));
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    add(B.s, new THREE.CylinderGeometry(0.2, 0.2, 0.1, 8).rotateZ(Math.PI / 2), 0x3d383f, mat([sx * 0.45, 0.2, sz * 0.48]));
  oreHeap(B, at(0, 1.0, 0), 0.9, 1.3, kind, seed);
}

/** 나무 상자(X 받침) */
export function crate(B: Bags, p: THREE.Vector3, s: number, yaw: number, ore: false | 'gray' | 'gold' | 'mix', seed: number) {
  const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), V(s, s, s));
  const add = (g: THREE.BufferGeometry, c: number, l: THREE.Matrix4) => B.s.add(g, c, m.clone().multiply(l), { jit: 0.05 });
  add(BOX, WOOD, mat([0, 0.5, 0], [1, 1, 1]));
  for (const f of [-1, 1]) {
    add(BOX, WOOD_D, mat([0, 0.5, f * 0.51], [1.36, 0.12, 0.05], [0, 0, Math.PI / 4]));
    add(BOX, WOOD_D, mat([0, 0.5, f * 0.51], [1.36, 0.12, 0.05], [0, 0, -Math.PI / 4]));
    add(BOX, WOOD_L, mat([0, f * 0.47 + 0.5, 0.52 * 0], [1.04, 0.1, 1.04]));
  }
  if (ore) oreHeap(B, V(0, 1, 0).applyMatrix4(m), s, s, ore, seed);
}

/** 나무통 */
const BARREL = new THREE.LatheGeometry([0, 0.2, 0.5, 0.8, 1].map((t) => new THREE.Vector2(0.36 + Math.sin(t * Math.PI) * 0.07, (t - 0.5) * 0.95)), 10);
const HOOP = new THREE.CylinderGeometry(0.43, 0.43, 0.07, 10, 1, true);
export function barrel(B: Bags, p: THREE.Vector3, s: number, ore: false | 'gray' | 'gold' | 'mix', seed: number) {
  const m = mat([p.x, p.y + 0.48 * s, p.z], s, [0, seed, 0]);
  B.s.add(BARREL, WOOD, m, { jit: 0.05 });
  B.s.add(new THREE.CircleGeometry(0.36, 10).rotateX(-Math.PI / 2), WOOD_D, m.clone().multiply(mat([0, 0.47, 0])));
  for (const y of [-0.3, 0.3]) B.s.add(HOOP, IRON, m.clone().multiply(mat([0, y, 0])));
  if (ore) oreHeap(B, V(p.x, p.y + 0.95 * s, p.z), 0.6 * s, 0.6 * s, ore, seed);
}

/** 레일 한 줄(z 위치 목록을 따라, x 고정). bagFor(z) 로 안·밖 주머니를 고른다 */
export function rails(bagFor: (z: number) => Bag, x: number, z0: number, z1: number, step = 0.9) {
  const n = Math.max(2, Math.round(Math.abs(z1 - z0) / step));
  const pts = Array.from({ length: n + 1 }, (_, i) => { const z = z0 + ((z1 - z0) * i) / n; return V(x, floorAt(z), z); });
  for (let i = 0; i <= n; i++) {
    const p = pts[i], q = pts[Math.min(i + 1, n)], o = pts[Math.max(i - 1, 0)];
    const pitch = Math.atan2(q.y - o.y, Math.abs(q.z - o.z) || 1);
    box(bagFor(p.z), i % 3 ? WOOD : WOOD_D, [p.x, p.y + 0.06, p.z], [1.25, 0.11, 0.26], [pitch, 0, 0]);
  }
  for (const sx of [-0.36, 0.36]) {
    for (let i = 0; i < n; i += 2) {
      const a = pts[i].clone().setX(x + sx).setY(pts[i].y + 0.17), b = pts[Math.min(i + 2, n)].clone().setX(x + sx).setY(pts[Math.min(i + 2, n)].y + 0.17);
      bagFor((a.z + b.z) / 2).add(BOX, IRON_L, beam(a, b.clone().addScaledVector(b.clone().sub(a).normalize(), 0.02), 0.09, 0.12));
    }
  }
}

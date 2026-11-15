// 상점 공용 도구: 색 입힌 도형을 한 덩어리로 합치기 + 자주 쓰는 소품(발바닥·등불·통·공·물고기)
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SOFT, softSolid } from '../soft';

/** 상점이 돌려주는 것: 앞(+z)을 보는 묶음, 계산대 앞 서는 자리, 막힘 원들(모두 상점 기준 좌표, m) */
export interface ShopBuild {
  group: THREE.Group;
  counter: THREE.Vector3;
  blockers: { x: number; z: number; r: number }[];
  tris: number;
  draws: number;
}

/** 0~1 고정 난수(같은 모양이 매번 나오게) */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type V3 = [number, number, number];
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
/** 위치·크기·회전(라디안, XYZ 순) → 행렬 */
export function M(p: V3, s: number | V3 = 1, r: V3 = [0, 0, 0]) {
  const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
  return new THREE.Matrix4().compose(new THREE.Vector3(...p), _q.setFromEuler(_e.set(r[0], r[1], r[2])).clone(), sc);
}

/** 색: 숫자 하나 또는 (도형 자체 좌표) → 색 */
export type Paint = number | ((p: THREE.Vector3) => number);
const _c = new THREE.Color(), _p = new THREE.Vector3();

/** 도형을 모아 두었다가 한 번에 합친다. stack 으로 묶음 변환(부모 행렬)을 쌓을 수 있다 */
export class Kit {
  private parts: THREE.BufferGeometry[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  constructor(private rand: () => number = Math.random, private jit = 0.04) {}
  /** 삼각형 수를 이름별로 모아 보기(시험장용) */
  stats: Record<string, number> = {};
  tag = '기타';
  get top() { return this.stack[this.stack.length - 1]; }
  push(m: THREE.Matrix4) { this.stack.push(this.top.clone().multiply(m)); return this; }
  pop() { this.stack.pop(); return this; }
  /** jit: 밝기 흔들림(나무판 하나하나 색이 살짝 다르게) */
  add(geo: THREE.BufferGeometry, paint: Paint, local?: THREE.Matrix4, jit = this.jit) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (SOFT && /hedronGeometry$/.test(geo.type)) roundNormals(g); // ?soft=1: 각진 돌·꽃·간식도 둥글게 보이게
    else if (SOFT && geo.type === 'BoxGeometry') softBox(g); // ?soft=1: 상자 모서리 빛을 부드럽게(삼각형 그대로)
    const pos = g.attributes.position, n = pos.count, arr = new Float32Array(n * 3);
    const shift = jit ? (this.rand() - 0.5) * jit : 0;
    for (let i = 0; i < n; i++) {
      if (typeof paint === 'number') { if (i === 0) _c.set(paint).offsetHSL(0, 0, shift); }
      else _c.set(paint(_p.fromBufferAttribute(pos, i))).offsetHSL(0, 0, shift);
      arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    const m = this.top.clone(); if (local) m.multiply(local);
    g.applyMatrix4(m);
    this.parts.push(g);
    this.stats[this.tag] = (this.stats[this.tag] ?? 0) + n / 3;
    return this;
  }
  get count() { return this.parts.length; }
  build() {
    const g = mergeGeometries(this.parts, false)!;
    this.parts.forEach((p) => p.dispose()); this.parts = [];
    return g;
  }
}

/** 마을·상점·단의 모든 불빛(등불·창)이 함께 쓰는 재질 한 개. 밝기는 color(곱하는 값)로 조절한다: lab/mapLook.ts 가 시간대에 맞춰 바꿈 */
export const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
/** 따뜻한 색 그대로 빛나는 재질(등불·창). 늘 같은 재질 하나를 돌려준다 */
export const glowMat = () => glowMaterial;
export const solidMat = (): THREE.Material => (SOFT ? softSolid() : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }));

/** 상자 법선을 상자 가운데에서 꼭짓점 쪽으로 조금 기울인다 → 면마다 은은한 빛 기울기, 모서리 대비가 줄어 둥글게 깎은 듯 */
function softBox(g: THREE.BufferGeometry, k = 0.28) {
  g.computeBoundingBox();
  const b = g.boundingBox!, c = b.getCenter(new THREE.Vector3()), h = b.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(c).divide(h).normalize();
    w.fromBufferAttribute(n, i).lerp(v, k).normalize();
    n.setXYZ(i, w.x, w.y, w.z);
  }
}

/** 다면체(가운데가 원점)의 법선을 가운데에서 바깥을 보게(면마다 평평 → 매끈한 조약돌) */
export function roundNormals(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  n.needsUpdate = true;
  return g;
}

/** 땅에 닿은 아래쪽 면(상자·통·기둥 밑면 등: 아래를 보고 꼭짓점이 모두 땅 높이 이하)은 위에서는 절대 안 보인다 → 뺀다. 나머지는 그대로 */
export function dropGroundFaces(g: THREE.BufferGeometry, maxY = 0.03): THREE.BufferGeometry {
  const p = g.attributes.position, n = p.count / 3, keep: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < n; t++) {
    a.fromBufferAttribute(p, t * 3); b.fromBufferAttribute(p, t * 3 + 1); c.fromBufferAttribute(p, t * 3 + 2);
    if (Math.max(a.y, b.y, c.y) < maxY && c.sub(a).cross(b.sub(a)).normalize().y > 0.95) continue; // (c-a)×(b-a) = 바깥 법선의 반대 → y>0 이면 아래를 봄
    keep.push(t);
  }
  if (keep.length === n) return g;
  const out = new THREE.BufferGeometry();
  for (const [name, at] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) {
    const s = at.itemSize * 3, src = at.array as Float32Array, dst = new Float32Array(keep.length * s);
    keep.forEach((t, i) => dst.set(src.subarray(t * s, t * s + s), i * s));
    out.setAttribute(name, new THREE.BufferAttribute(dst, at.itemSize, at.normalized));
  }
  g.dispose();
  return out;
}

/** 두 kit 을 메시로 묶어 그룹 만들기 */
export function finish(solid: Kit, glow: Kit, counter: THREE.Vector3, blockers: ShopBuild['blockers']): ShopBuild {
  const group = new THREE.Group();
  const body = new THREE.Mesh(dropGroundFaces(solid.build()), solidMat());
  body.receiveShadow = true; body.name = 'shopBody';
  group.add(body);
  let tris = body.geometry.attributes.position.count / 3, draws = 1;
  if (glow.count) {
    const lit = new THREE.Mesh(glow.build(), glowMat()); lit.name = 'shopGlow';
    group.add(lit); tris += lit.geometry.attributes.position.count / 3; draws++;
  }
  if (typeof location !== 'undefined' && location.pathname.includes('shop.html')) console.log('tris by part', JSON.stringify(solid.stats), JSON.stringify(glow.stats));
  return { group, counter, blockers, tris: Math.round(tris), draws };
}

// ── 자주 쓰는 도형
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt: number, rb: number, h: number, seg = 10, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
export const ball = (r: number, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);

/** 발바닥 무늬(평평, +z 를 봄): 큰 패드 + 발가락 4개. 두께 d */
export function paw(k: Kit, color: number, x: number, y: number, z: number, s: number, d = 0.06, rotY = 0, seg = 8) {
  k.push(M([x, y, z], 1, [0, rotY, 0]));
  const face = (r: number, px: number, py: number, sx = 1, sy = 1) =>
    k.add(cyl(r, r, d, seg).rotateX(Math.PI / 2), color, M([px * s, py * s, 0], [sx, sy, 1]), 0);
  face(s * 0.42, 0, -0.12, 1.15, 0.92);
  face(s * 0.17, -0.5, 0.32, 1, 1.15); face(s * 0.17, 0.5, 0.32, 1, 1.15);
  face(s * 0.18, -0.19, 0.55, 1, 1.15); face(s * 0.18, 0.19, 0.55, 1, 1.15);
  k.pop();
}

/** 매달린 등불(바닥 = y). 틀은 solid, 불빛은 glow */
export function lantern(solid: Kit, glow: Kit, x: number, y: number, z: number, s = 1, hang = 0) {
  const dark = 0x4a3a30;
  solid.push(M([x, y, z], s));
  solid.add(box(0.36, 0.06, 0.36), dark, M([0, 0.03, 0]), 0);
  solid.add(cyl(0.05, 0.27, 0.16, 4, true).rotateY(Math.PI / 4), dark, M([0, 0.6, 0]), 0);
  for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) solid.add(box(0.05, 0.48, 0.05), dark, M([px * 0.15, 0.29, pz * 0.15]), 0);
  if (hang > 0) solid.add(box(0.03, hang + 0.1, 0.03), 0x3a3a3a, M([0, 0.77 + hang / 2, 0]), 0);
  solid.pop();
  glow.push(M([x, y, z], s));
  // 불빛 상자: 아래(불꽃 쪽)는 밝은 노랑, 위(뚜껑 밑)는 진한 주황으로 꼭짓점 색을 나눠 납작한 네모로 안 보이게(삼각형 그대로)
  glow.add(box(0.27, 0.42, 0.27), (p) => (p.y < 0 ? 0xffdf8f : 0xf29a46), M([0, 0.28, 0]), 0);
  glow.pop();
}

/** 나무통(쇠 띠 2줄). 바닥 = y */
export function barrel(k: Kit, x: number, y: number, z: number, r: number, h: number, wood = 0x9a6438) {
  k.push(M([x, y, z]));
  k.add(new THREE.CylinderGeometry(r * 0.88, r * 0.88, h, 10).translate(0, h / 2, 0), wood);
  k.add(new THREE.CylinderGeometry(r, r, h * 0.55, 10, 1, true).translate(0, h / 2, 0), wood); // 배불뚝
  for (const t of [0.14, 0.86]) k.add(cyl(r * 0.95, r * 0.95, h * 0.07, 10, true), 0x5b5550, M([0, h * t, 0]), 0);
  k.pop();
}

/** 줄무늬 공(가로 띠 3색) */
export function stripeBall(k: Kit, x: number, y: number, z: number, r: number, cols: number[], rot: V3 = [0, 0, 0], seg = 9) {
  k.add(ball(1, seg, seg - 2), (p) => cols[Math.min(cols.length - 1, Math.floor(((p.y + 1) / 2) * cols.length * 1.0001))], M([x, y, z], r, rot), 0);
}

/** 뼈다귀 비스킷 (길이 방향 x) */
export function bone(k: Kit, m: THREE.Matrix4, color = 0xf3d9a8, L = 1) {
  k.push(m);
  k.add(cyl(0.17 * L, 0.17 * L, L * 0.8, 6, true).rotateZ(Math.PI / 2), color);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(new THREE.IcosahedronGeometry(0.23 * L, 0), color, M([sx * L * 0.42, 0, sz * L * 0.15]), 0);
  k.pop();
}

/** 물고기 옆모습 판(+z 를 봄, 길이 방향 x, 머리 = +x) */
export function fishShape(len: number, h: number) {
  const s = new THREE.Shape();
  const L = len, H = h;
  s.moveTo(L * 0.5, 0);
  s.bezierCurveTo(L * 0.42, H * 0.62, -L * 0.12, H * 0.7, -L * 0.26, H * 0.12);
  s.lineTo(-L * 0.5, H * 0.5);
  s.quadraticCurveTo(-L * 0.42, 0, -L * 0.5, -H * 0.5);
  s.lineTo(-L * 0.26, -H * 0.12);
  s.bezierCurveTo(-L * 0.12, -H * 0.7, L * 0.42, -H * 0.62, L * 0.5, 0);
  return s;
}
export function fishGeo(len: number, h: number, depth: number, bevel = true) {
  return new THREE.ExtrudeGeometry(fishShape(len, h), { depth, bevelEnabled: bevel, bevelThickness: depth * 0.35, bevelSize: h * 0.08, bevelSegments: 1, curveSegments: bevel ? 5 : 4 })
    .translate(0, 0, -depth / 2);
}

/** 둥근 모서리 판(간판·액자): 너비 w, 높이 h, 두께 d, 모서리 반지름 r. +z 를 봄 */
export function roundPlate(w: number, h: number, d: number, r: number, seg = 3) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: seg }).translate(0, 0, -d / 2);
}

/** 털 가닥 하나: 아래는 둥글고 위로 뾰족한 물방울(부드러운 면) */
let wispGeo: THREE.BufferGeometry | null = null;
function wisp() {
  if (wispGeo) return wispGeo;
  const g = new THREE.SphereGeometry(1, 5, 4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y > 0) { const f = Math.pow(1 - y, 1.3); x *= f; z *= f; y *= 1.9; }
    p.setXYZ(i, x, y + 0.6, z);
  }
  g.computeVertexNormals();
  return (wispGeo = g);
}

/** 털 뭉치: 둥근 덩어리 + 바깥으로 기울어 뻗는 털 가닥. 뿌리는 진한 주황, 끝은 밝게 */
export function tuft(k: Kit, rand: () => number, x: number, y: number, z: number, r: number, color = 0xf08a30) {
  const tip = 0xffb766, root = 0xd0621c;
  k.add(ball(1, 6, 3), root, M([x, y, z], [r * 0.8, r * 0.45, r * 0.8]), 0.05);
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand() * 0.6, d = i === 0 ? 0 : r * (0.35 + rand() * 0.3);
    const s = r * (0.42 + rand() * 0.12), lean = i === 0 ? 0.1 : 0.45 + (d / r) * 0.6;
    k.add(wisp(), (p) => (p.y > 1.5 ? tip : p.y > 0.4 ? color : root),
      M([x + Math.cos(a) * d, y - r * 0.2, z + Math.sin(a) * d], [s, s * (0.9 + rand() * 0.4), s * 0.85], [Math.sin(a) * lean, 0, -Math.cos(a) * lean]), 0.06);
  }
}

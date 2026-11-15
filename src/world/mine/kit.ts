// 광산 공용 도구: 도형을 색 입힌 채 한 덩어리로 모으는 주머니(Bag) + 빛 굽기(bake) + 은은한 빛무리 재질.
// 굴 안은 장면 조명을 쓰지 않고, 랜턴·수정 빛을 꼭짓점 색에 미리 구워 둔다(폰에서 싸고, 밤낮과 상관없이 아늑함).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SOFT } from '../soft';

/** 씨앗이 같으면 같은 순서로 나오는 0~1 난수 */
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

/** 0~1 고정 난수(같은 입력 = 같은 값) */
export function hash(a: number, b = 0, c = 0) {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

const _me = new THREE.Euler(), _mq = new THREE.Quaternion(), _ms = new THREE.Vector3();
/** 위치 [x,y,z], 크기(숫자 또는 [x,y,z]), 회전 [x,y,z] → 행렬 */
export function mat(p: [number, number, number], s: number | [number, number, number] = 1, r: [number, number, number] = [0, 0, 0]) {
  _mq.setFromEuler(_me.set(r[0], r[1], r[2]));
  if (typeof s === 'number') _ms.set(s, s, s); else _ms.set(s[0], s[1], s[2]);
  return new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), _mq.clone(), _ms.clone());
}

/** 각진 바위: 꼭짓점을 흔들고 면마다 평평하게.
 *  ?soft=1 이면 덜 흔들고 법선을 매끈하게(둥근 조약돌). 표시 userData.smooth → Bag.add 가 법선을 그대로 쓴다 */
export function rough(g0: THREE.BufferGeometry, jit: number, seed = 0, squash: [number, number, number] = [1, 1, 1]) {
  const g = g0.index ? g0.toNonIndexed() : g0.clone();
  const p = g.attributes.position;
  if (SOFT) { jit *= 0.45; g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.count * 3), 3)); }
  const nr = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (hash(Math.round(x * 50) + seed, Math.round(y * 50), Math.round(z * 50)) - 0.5) * 2 * jit;
    p.setXYZ(i, x * k * squash[0], y * k * squash[1], z * k * squash[2]);
    if (SOFT) { _a.set(x / squash[0], y / squash[1], z / squash[2]).normalize(); nr.setXYZ(i, _a.x, _a.y, _a.z); }
  }
  if (SOFT) g.userData.smooth = true; else g.computeVertexNormals();
  return g;
}

export type ColorFn = (centroid: THREE.Vector3, normal: THREE.Vector3) => number;
export interface AddOpt { glow?: number; smooth?: boolean; jit?: number; vcol?: boolean } // vcol: 색 함수를 꼭짓점마다(매끈한 색 변화)
/** ?soft=1 에서 자기 법선을 그대로 쓰는(매끈한) 도형 종류 */
const SOFT_SMOOTH = /Sphere|Cylinder|Cone|Lathe|Capsule|Torus|RoundedBox/;

const _c = new THREE.Color(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Vector3();

/** 도형 모으기. 색은 숫자 하나 또는 삼각형마다 고르는 함수. glow=1 이면 빛 굽기에서 제외(스스로 빛남) */
export class Bag {
  parts: THREE.BufferGeometry[] = [];
  add(geo: THREE.BufferGeometry, color: number | ColorFn, m?: THREE.Matrix4, o: AddOpt = {}) {
    if (SOFT && !o.smooth && (geo.userData.smooth || SOFT_SMOOTH.test(geo.type))) o = { ...o, smooth: true };
    let g = geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && !(o.smooth && k === 'normal')) g.deleteAttribute(k);
    if (m) g.applyMatrix4(m);
    if (o.smooth) { if (!g.attributes.normal) g.computeVertexNormals(); if (g.index) g = g.toNonIndexed(); }
    else { if (g.index) g = g.toNonIndexed(); g.computeVertexNormals(); }
    const p = g.attributes.position, nrm = g.attributes.normal, n = p.count;
    const col = new Float32Array(n * 3), gl = new Float32Array(n).fill(o.glow ?? 0);
    const j = o.jit ? (hash(n, p.getX(0), p.getZ(0)) - 0.5) * o.jit : 0;
    if (typeof color === 'number') _c.set(color).offsetHSL(0, 0, j);
    if (o.vcol && typeof color !== 'number') {
      for (let v = 0; v < n; v++) { _c.set(color(_a.fromBufferAttribute(p, v), _n.fromBufferAttribute(nrm, v))); col.set([_c.r, _c.g, _c.b], v * 3); }
    } else for (let t = 0; t < n; t += 3) {
      if (typeof color !== 'number') {
        _m.set(0, 0, 0);
        for (let v = 0; v < 3; v++) _m.add(_a.fromBufferAttribute(p, t + v));
        _m.multiplyScalar(1 / 3);
        _n.fromBufferAttribute(nrm, t);
        _c.set(color(_m, _n));
      }
      for (let v = 0; v < 3; v++) col.set([_c.r, _c.g, _c.b], (t + v) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('glow', new THREE.BufferAttribute(gl, 1));
    this.parts.push(g);
    return this;
  }
  /** 삼각형 목록 직접 넣기(좌표 9개씩). 면 방향은 호출한 쪽이 맞춘다 */
  tris(pos: number[], color: number | ColorFn) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return this.add(g, color);
  }
  merge() {
    const g = mergeGeometries(this.parts, false)!;
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    return g;
  }
}

/** 굴 안 빛 하나(랜턴·수정). r = 빛이 닿는 대략의 거리 */
export interface Glow { p: THREE.Vector3; c: number; i: number; r: number }

/** 꼭짓점 색에 빛을 굽는다. amb(위치, 법선) = 기본 밝기, tint(위치, out) = 기본 밝기의 색(없으면 살짝 푸른 흰색) */
export function bake(g: THREE.BufferGeometry, lights: Glow[], amb: (p: THREE.Vector3, n: THREE.Vector3) => number, tint?: (p: THREE.Vector3, out: THREE.Color) => void) {
  const tc = new THREE.Color(0.94, 0.92, 1.0);
  const p = g.attributes.position, n = g.attributes.normal, col = g.attributes.color, gl = g.attributes.glow;
  const L = lights.map((l) => ({ ...l, col: new THREE.Color(l.c) }));
  const acc = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    _a.fromBufferAttribute(p, i); _n.fromBufferAttribute(n, i);
    if (gl.getX(i) > 0.5) {
      const s = 0.8 + 0.2 * Math.abs(_n.y) + 0.12 * _n.x;
      col.setXYZ(i, Math.min(1, col.getX(i) * s), Math.min(1, col.getY(i) * s), Math.min(1, col.getZ(i) * s));
      continue;
    }
    const a = amb(_a, _n);
    if (tint) tint(_a, tc);
    acc.setRGB(a * tc.r, a * tc.g, a * tc.b);
    for (const l of L) {
      _b.subVectors(l.p, _a);
      const d = _b.length();
      if (d > l.r * 3.5) continue;
      const ndl = 0.35 + 0.65 * Math.max(0, _n.dot(_b) / (d || 1));
      const k = (l.i * ndl) / (1 + (d / l.r) ** 2);
      acc.r += l.col.r * k; acc.g += l.col.g * k; acc.b += l.col.b * k;
    }
    col.setXYZ(i, Math.min(1, col.getX(i) * Math.min(acc.r, 1.7)), Math.min(1, col.getY(i) * Math.min(acc.g, 1.7)), Math.min(1, col.getZ(i) * Math.min(acc.b, 1.7)));
  }
  g.deleteAttribute('glow');
  g.deleteAttribute('normal');
  return g;
}

/** 구운 색을 그대로 보여 주는 재질(조명·톤매핑 영향 없음) */
export const bakedMat = () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

/** 빛무리: 가장자리로 갈수록 투명해지는 더하기 빛(그리기 1번) */
export function haloMat() {
  return new THREE.ShaderMaterial({
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `varying vec3 vC; varying vec3 vN; varying vec3 vV;
      void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; varying vec3 vN; varying vec3 vV;
      void main(){ float f = max(dot(normalize(vN), normalize(vV)), 0.0); f = f*f*f; gl_FragColor = vec4(vC*f, 1.0); }`,
  });
}

/** a 에서 b 로 뻗은 막대 행렬(상자 길이 방향 = z) */
const _o = new THREE.Object3D();
export function beam(a: THREE.Vector3, b: THREE.Vector3, w: number, h: number, roll = 0) {
  _o.position.copy(a).add(b).multiplyScalar(0.5);
  _o.up.set(0, 1, 0);
  _o.lookAt(b);
  _o.rotateZ(roll);
  _o.scale.set(w, h, a.distanceTo(b));
  _o.updateMatrix();
  return _o.matrix.clone();
}
/** 위치·방향(위쪽이 dir)·크기 행렬 */
const _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0), _s = new THREE.Vector3();
export function along(p: THREE.Vector3, dir: THREE.Vector3, s: number | [number, number, number], spin = 0) {
  _q.setFromUnitVectors(_y, _b.copy(dir).normalize());
  if (spin) _q.multiply(new THREE.Quaternion().setFromAxisAngle(_y, spin));
  if (typeof s === 'number') _s.setScalar(s); else _s.set(...s);
  return new THREE.Matrix4().compose(p, _q.clone(), _s.clone());
}

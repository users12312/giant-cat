// 도형을 색 입힌 채로 하나로 합치는 도우미 + 공통 함수
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { R, placeOnSurface } from '../core/sphere';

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

const _c = new THREE.Color();
export class Builder {
  parts: THREE.BufferGeometry[] = [];
  base = new THREE.Matrix4();
  private m = new THREE.Matrix4();
  add(geo: THREE.BufferGeometry, color: number, local?: THREE.Matrix4, jit = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv');
    this.m.copy(this.base);
    if (local) this.m.multiply(local);
    g.applyMatrix4(this.m);
    _c.set(color);
    if (jit) _c.offsetHSL(0, 0, (Math.random() - 0.5) * jit);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.parts.push(g);
    return this;
  }
  geometry() {
    const g = mergeGeometries(this.parts, false)!;
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    return g;
  }
  mesh(mat: THREE.Material) {
    return new THREE.Mesh(this.geometry(), mat);
  }
}

export const stdMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });

const _o = new THREE.Object3D();
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
/** 위치 [x,y,z], 크기(숫자 또는 [x,y,z]), 회전 [x,y,z] → 행렬 */
export function mat(p: [number, number, number], s: number | [number, number, number] = 1, r: [number, number, number] = [0, 0, 0]) {
  _q.setFromEuler(_e.set(r[0], r[1], r[2]));
  if (typeof s === 'number') _s.set(s, s, s); else _s.set(s[0], s[1], s[2]);
  return new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), _q.clone(), _s.clone());
}

/** 행성 표면에 세우는 행렬(방향 dir, 앞쪽 forward, 높이 h) */
export function placeM(dir: THREE.Vector3, h: number, forward?: THREE.Vector3, scale = 1) {
  placeOnSurface(_o, dir, h, forward);
  _o.scale.setScalar(scale);
  _o.updateMatrix();
  return _o.matrix.clone();
}

function hash3(x: number, y: number, z: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
/** 각진 바위: 꼭짓점을 흔들고 면마다 평평하게 */
export function rough(g0: THREE.BufferGeometry, jit: number, seed = 0, squash: [number, number, number] = [1, 1, 1]) {
  const g = g0.index ? g0.toNonIndexed() : g0.clone();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (hash3(Math.round(x * 50) + seed, Math.round(y * 50), Math.round(z * 50)) - 0.5) * 2 * jit;
    p.setXYZ(i, x * k * squash[0], y * k * squash[1], z * k * squash[2]);
  }
  g.computeVertexNormals();
  return g;
}

/** 면 안쪽 로컬 평면 위에서 구면 곡률 보정(행성 표면이 살짝 아래로 휘는 양) */
export const drop = (x: number, z: number) => Math.sqrt(R * R - x * x - z * z) - R;

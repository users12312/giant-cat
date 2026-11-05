// 행성 공, 장소 좌표계(frame), 길
import * as THREE from 'three';
import { R, PLACES, placeOnSurface, dirFromLatLon, slerpDir } from '../core/sphere';
import { C } from './palette';
import { Builder } from './build';

const D2R = Math.PI / 180;
export const angleDeg = (d: THREE.Vector3) => Math.acos(THREE.MathUtils.clamp(d.y / d.length(), -1, 1)) / D2R;
/** 방향 dir 에서 땅 높이(반지름). 북극 공원은 살짝 솟은 언덕, 둘레는 0.55 낮음 */
export function groundR(dir: THREE.Vector3) {
  return R - 0.55 * THREE.MathUtils.smoothstep(angleDeg(dir), 8, 38);
}

/** 장소 좌표계: 로컬 +y = 위, +z = toward 쪽(앞) */
export function makeFrame(dir: THREE.Vector3, toward: THREE.Vector3) {
  const g = new THREE.Group();
  placeOnSurface(g, dir, groundR(dir) - R, toward.clone().sub(dir));
  g.updateMatrixWorld(true);
  return g;
}

export const PLAZA = dirFromLatLon(42, 0);
export const MOUNTAIN = dirFromLatLon(48, 180);

export interface Frames { mine: THREE.Group; shop: THREE.Group }
export function makeFrames(): Frames {
  const toward = dirFromLatLon(30, 0);
  return { mine: makeFrame(PLACES.mine, toward), shop: makeFrame(PLACES.shop, toward) };
}

/** 길 = 방향 점들의 줄. 다른 모듈이 놓을 자리를 피하거나 따라갈 때 씀 */
export const paths: THREE.Vector3[][] = [];
export const pathSamples: THREE.Vector3[] = [];
const frontOf = (f: THREE.Group, z: number) => f.localToWorld(new THREE.Vector3(0, 0, z)).normalize();

function arc(a: THREE.Vector3, b: THREE.Vector3, step = 0.7) {
  const n = Math.max(2, Math.ceil(a.angleTo(b) * R / step));
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) pts.push(slerpDir(a, b, i / n));
  return pts;
}
function chain(keys: THREE.Vector3[]) {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < keys.length - 1; i++) { const s = arc(keys[i], keys[i + 1]); if (i) s.shift(); out.push(...s); }
  return out;
}

export function buildPaths(frames: Frames) {
  const ring: THREE.Vector3[] = [];
  for (let i = 0; i <= 96; i++) { const lon = (i / 96) * 360; ring.push(dirFromLatLon(90 - 24, lon)); }
  const fm = frontOf(frames.mine, 5.2), fs = frontOf(frames.shop, 4.2);
  paths.push(ring);
  paths.push(chain([dirFromLatLon(66, 0), PLAZA]));
  paths.push(chain([fm, dirFromLatLon(46, -22), PLAZA, dirFromLatLon(46, 20), fs]));
  paths.push(chain([PLAZA, dirFromLatLon(24, 6), dirFromLatLon(2, -6), dirFromLatLon(-24, 10), dirFromLatLon(-50, 0)]));
  paths.push(chain([dirFromLatLon(66, -90), dirFromLatLon(50, -80), dirFromLatLon(30, -62), dirFromLatLon(26, -40), dirFromLatLon(24, 6)]));
  paths.push(chain([dirFromLatLon(66, 100), dirFromLatLon(48, 95), dirFromLatLon(30, 70), dirFromLatLon(24, 6)]));
  for (const p of paths) pathSamples.push(...p);
}

export function distToPath(dir: THREE.Vector3) {
  let best = 1e9;
  for (const s of pathSamples) best = Math.min(best, dir.angleTo(s) * R);
  return best;
}

function ribbon(b: Builder, pts: THREE.Vector3[], w: number, lift: number, color: number) {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const n = pts.length;
  const P = (d: THREE.Vector3) => d.clone().multiplyScalar(groundR(d) + lift);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], c = pts[Math.min(n - 1, i + 1)];
    const t = c.clone().sub(a).normalize();
    const side = pts[i].clone().cross(t).normalize().multiplyScalar(w / 2);
    const l = P(pts[i].clone().add(side.clone().divideScalar(R)).normalize());
    const r = P(pts[i].clone().sub(side.clone().divideScalar(R)).normalize());
    pos.push(l.x, l.y, l.z, r.x, r.y, r.z);
    nor.push(pts[i].x, pts[i].y, pts[i].z, pts[i].x, pts[i].y, pts[i].z);
    if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  b.add(g, color);
}

export function createPathMesh() {
  const b = new Builder();
  for (const p of paths) ribbon(b, p, 1.55, 0.05, C.pathEdge);
  for (const p of paths) ribbon(b, p, 1.15, 0.07, C.path);
  const m = new THREE.Mesh(b.geometry(), new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  m.receiveShadow = true;
  return m;
}

export function createPlanet() {
  const g = new THREE.SphereGeometry(R, 112, 72);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const gl = new THREE.Color(C.grassLight), gd = new THREE.Color(C.grass), gp = new THREE.Color(C.grassDeep);
  const teal = new THREE.Color(0x88cba2);
  const c = new THREE.Color(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
    const a = angleDeg(v);
    v.multiplyScalar(groundR(v));
    p.setXYZ(i, v.x, v.y, v.z);
    const lat = Math.asin(v.y / v.length()), lon = Math.atan2(v.x, v.z);
    const patch = 0.5 + 0.5 * Math.sin(lat * 3.1 + lon * 2.3) * Math.sin(lon * 4.0 - lat * 1.7);
    c.copy(gd).lerp(gp, patch * 0.55);
    c.lerp(gl, 1 - THREE.MathUtils.smoothstep(a, 6, 34));
    c.lerp(teal, THREE.MathUtils.smoothstep(a, 110, 170) * 0.7);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
  m.receiveShadow = true;
  return m;
}

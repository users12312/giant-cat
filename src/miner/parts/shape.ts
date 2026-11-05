// 광부 도형 도우미: 기본 도형을 옮기고·돌리고·늘인 뒤 한 색으로 칠하고, 뼈(관절) 번호를 붙여 한 덩어리로 합친다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type V3 = [number, number, number];
/** 칠하는 종류: 보통(꼭짓점 색 그대로) / 모자(사람마다 다른 모자 색을 곱함) / 랜턴 유리(스스로 빛남)
 *  / 머리카락(사람마다 다른 머리색을 곱함) / 나비넥타이(머리색에 맞춘 색을 곱함) */
export const K_BODY = 0, K_HAT = 1, K_LAMP = 2, K_HAIR = 3, K_TIE = 4, K_PICK = 5; // K_PICK = 곡괭이 머리(등급 색을 곱함)

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color();

/** 도형 하나를 옮기고·돌리고·늘인 뒤 한 색으로 칠한다 */
export function part(g: THREE.BufferGeometry, color: number, p: V3 = [0, 0, 0], r: V3 | THREE.Quaternion = [0, 0, 0], s: V3 = [1, 1, 1], kind = K_BODY) {
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (g.index === null) g.setIndex([...Array(g.attributes.position.count).keys()]);
  if (r instanceof THREE.Quaternion) _q.copy(r); else _q.setFromEuler(_e.set(r[0], r[1], r[2]));
  g.applyMatrix4(_m.compose(new THREE.Vector3(...p), _q, new THREE.Vector3(...s)));
  _c.setHex(color);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(n).fill(kind), 1));
  return g;
}

/** 각진(면마다 평평한) 도형으로 바꾼다: 모자 같은 저폴리 느낌 */
export function facet(g: THREE.BufferGeometry) {
  const n = g.toNonIndexed(); g.dispose();
  n.deleteAttribute('uv');
  n.computeVertexNormals();
  return n;
}

export function merge(gs: THREE.BufferGeometry[]) {
  const g = mergeGeometries(gs, false);
  if (!g) throw new Error('도형 합치기 실패');
  gs.forEach((x) => x.dispose());
  return g;
}

/** 부위 하나: 관절 기준으로 만든 도형들을 합치고, 관절 위치(묶을 때 자세)만큼 옮기고, 뼈 번호를 붙인다 */
export function seg(bone: number, at: THREE.Vector3, gs: THREE.BufferGeometry[]) {
  const g = merge(gs);
  g.translate(at.x, at.y, at.z);
  const n = g.attributes.position.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { si[i * 4] = bone; sw[i * 4] = 1; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return g;
}

/** 두 점 사이에 납작한 띠(멜빵 등)를 놓는다. up 은 띠의 넓은 면이 바라보는 쪽 */
export function strip(a: V3, b: V3, w: number, t: number, color: number, face: V3 = [0, 0, 1]) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B), dir = B.clone().sub(A).normalize();
  const f = new THREE.Vector3(...face).projectOnPlane(dir).normalize();
  const x = new THREE.Vector3().crossVectors(dir, f);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, dir, f));
  const mid = A.add(B).multiplyScalar(0.5);
  return part(new THREE.BoxGeometry(w, len, t), color, [mid.x, mid.y, mid.z], q);
}

/** 타원체 표면 위의 점과 그 점에서 바깥을 보는 회전(얼굴에 눈·볼 붙이기). c=중심, r=반지름 */
export function onEllipsoid(c: V3, r: V3, x: number, y: number, out = 0) {
  const zz = 1 - (x / r[0]) ** 2 - (y / r[1]) ** 2;
  const z = r[2] * Math.sqrt(Math.max(0, zz));
  const nrm = new THREE.Vector3(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2).normalize();
  const p = new THREE.Vector3(c[0] + x, c[1] + y, c[2] + z).addScaledVector(nrm, out);
  return { p: [p.x, p.y, p.z] as V3, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm) };
}

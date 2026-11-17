// 꼬리 뺏기: 떼어 낸 꼬리 모양 하나(약 180 삼각형). 뿌리 = 원점, 뒤(-z)로 뻗다가 위(+y)로 살짝 말림, 길이 약 0.75m.
// 꼭짓점 색 = 흰 바탕 + 조금 어두운 줄 3개 → 인스턴스 색(팀 색)을 곱해 줄무늬 꼬리가 된다. 든 꼬리·떨어진 꼬리·날아가는 꼬리가 같이 쓴다.
import * as THREE from 'three';

const CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.05, -0.22), new THREE.Vector3(0, 0.17, -0.43),
  new THREE.Vector3(0, 0.37, -0.56), new THREE.Vector3(0, 0.56, -0.55),
]);
const SEG = 12, RAD = 9;
/** u(0 뿌리 → 1 끝) 에서 굵기: 뿌리 통통 → 가운데 조금 가늘게 → 끝 둥글게 */
const radius = (u: number) => 0.085 - 0.022 * u + 0.012 * Math.sin(u * Math.PI);
const band = (u: number) => (u > 0.28 && u < 0.36) || (u > 0.52 && u < 0.6) || (u > 0.76 && u < 0.84);

let geo: THREE.BufferGeometry | null = null;
/** 꼬리 도형(한 번만 만듦) */
export function tailGeometry(): THREE.BufferGeometry {
  if (geo) return geo;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const t = new THREE.Vector3(), n = new THREE.Vector3(), b = new THREE.Vector3(1, 0, 0), c = new THREE.Vector3();
  const rings: { c: THREE.Vector3; n: THREE.Vector3; b: THREE.Vector3; r: number; u: number }[] = [];
  for (let i = 0; i <= SEG; i++) {
    const u = i / SEG;
    CURVE.getPointAt(u, c); CURVE.getTangentAt(u, t);
    n.crossVectors(t, b).normalize();
    rings.push({ c: c.clone(), n: n.clone(), b: b.clone(), r: radius(u), u });
  }
  // 끝을 둥글게: 마지막 고리 너머로 줄어드는 고리 3개
  const last = rings[SEG]; CURVE.getTangentAt(1, t);
  for (let k = 1; k <= 3; k++) {
    const a = (k / 3) * (Math.PI / 2);
    rings.push({ c: last.c.clone().addScaledVector(t, Math.sin(a) * last.r), n: last.n, b: last.b, r: Math.max(0.004, Math.cos(a) * last.r), u: 1 });
  }
  for (const r of rings) {
    const shade = band(r.u) ? 0.64 : r.u >= 0.93 ? 1.08 : 1;
    for (let j = 0; j < RAD; j++) {
      const a = (j / RAD) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      pos.push(r.c.x + (r.n.x * ca + r.b.x * sa) * r.r, r.c.y + (r.n.y * ca + r.b.y * sa) * r.r, r.c.z + (r.n.z * ca + r.b.z * sa) * r.r);
      col.push(Math.min(1, shade), Math.min(1, shade), Math.min(1, shade * (shade > 1 ? 1 : 0.98)));
    }
  }
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < RAD; j++) {
    const a = i * RAD + j, bb = i * RAD + ((j + 1) % RAD), cc = a + RAD, d = bb + RAD;
    idx.push(a, cc, bb, bb, cc, d);
  }
  // 뿌리 막음
  const ci = pos.length / 3; pos.push(0, 0, 0); col.push(0.9, 0.9, 0.9);
  for (let j = 0; j < RAD; j++) idx.push(ci, j, (j + 1) % RAD);
  geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** 꼬리 끝 자리(도형 좌표, 끝 고리 가운데) */
export const TAIL_TIP = CURVE.getPointAt(1);

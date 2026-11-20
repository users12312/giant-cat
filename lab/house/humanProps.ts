// 집사가 손에 드는 작은 것: 폰·물뿌리개. 코드로 만든 둥근 모양 + 꼭짓점 색(재질 하나 → 그리기 1번씩).
// 기준: 폰 = 화면이 +z 를 봄(lookAt 으로 얼굴 쪽) · 물뿌리개 = 손잡이가 원점, 몸통은 아래(-y), 주둥이는 +z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function paint(g: THREE.BufferGeometry, fn: (p: THREE.Vector3, n: THREE.Vector3) => THREE.Color) {
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  const col = new Float32Array(pos.count * 3), p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i);
    const c = fn(p, n);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export function makePhone() {
  const g = new RoundedBoxGeometry(0.072, 0.15, 0.009, 3, 0.006);
  const body = new THREE.Color('#2b2d33'), screen = new THREE.Color('#9fc4dc');
  paint(g, (p, n) => (n.z > 0.8 && Math.abs(p.x) < 0.031 && Math.abs(p.y) < 0.067 ? screen : body));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.1, emissive: '#30485a', emissiveIntensity: 0.35 }));
  m.name = 'phone';
  return m;
}

export function makeCan() {
  const parts: THREE.BufferGeometry[] = [];
  // 몸통(아래가 조금 넓은 통) — 손잡이 아래로 매달림
  const body = new THREE.LatheGeometry([
    new THREE.Vector2(0, -0.20), new THREE.Vector2(0.075, -0.20), new THREE.Vector2(0.08, -0.19), new THREE.Vector2(0.072, -0.07),
    new THREE.Vector2(0.06, -0.055), new THREE.Vector2(0, -0.055)], 20);
  parts.push(body);
  // 주둥이(앞으로 비스듬히) + 끝 꽃잎
  const sp = new THREE.CylinderGeometry(0.009, 0.014, 0.2, 8);
  sp.rotateX(Math.PI / 2 - 0.75); sp.translate(0, -0.11, 0.13);
  parts.push(sp);
  const rose = new THREE.CylinderGeometry(0.022, 0.012, 0.025, 10);
  rose.rotateX(Math.PI / 2 - 0.75); rose.translate(0, -0.04, 0.205);
  parts.push(rose);
  // 손잡이(위로 둥근 고리)
  const h = new THREE.TorusGeometry(0.05, 0.009, 6, 14, Math.PI);
  h.rotateY(Math.PI / 2); h.translate(0, -0.06, 0);
  parts.push(h);
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
  g.computeVertexNormals();
  const a = new THREE.Color('#7fa39b'), b = new THREE.Color('#5f8279');
  paint(g, (p) => (p.y < -0.185 ? b : a));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15 }));
  m.name = 'can';
  return m;
}

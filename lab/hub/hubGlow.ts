// 오르기 문 안내 빛(광장 주 놀이 = 오르기): 처음 서는 곳 → 오르기 문 → 고양이 앞발로 이어지는 빛 발자국(인스턴싱 1번, 빛이 문 쪽으로 물결)
// + 문 아래 바닥 빛 웅덩이(그리기 1번). 연출 숫자라 이 파일 안에 둔다. 자리는 hubPlace(CLIMB_DOOR·CLIMB_PAWS).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLIMB_DOOR, CLIMB_PAWS } from './hubPlace';

/** 납작 발바닥 하나(바닥에 누움, 발가락이 -z = 북쪽을 봄) */
function pawGeo(s: number) {
  const parts: THREE.BufferGeometry[] = [];
  const c = (r: number, px: number, pz: number, sx = 1, sz = 1) => {
    const g = new THREE.CircleGeometry(r * s, 10).rotateX(-Math.PI / 2); g.scale(sx, 1, sz); g.translate(px * s, 0, pz * s); parts.push(g);
  };
  c(0.42, 0, 0.12, 1.15, 0.92); c(0.17, -0.5, -0.32, 1, 1.15); c(0.17, 0.5, -0.32, 1, 1.15); c(0.18, -0.19, -0.55, 1, 1.15); c(0.18, 0.19, -0.55, 1, 1.15);
  return mergeGeometries(parts, false)!;
}

export function createClimbGlow(scene: THREE.Scene) {
  // 발자국: 금빛, 문 쪽으로 밝기 물결이 지나감(색만 바꿈)
  const n = CLIMB_PAWS.length;
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const paws = new THREE.InstancedMesh(pawGeo(0.7), mat, n); paws.name = 'hub-climb-paws'; paws.renderOrder = 2;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
  CLIMB_PAWS.forEach(([x, z, yaw], i) => paws.setMatrixAt(i, m.compose(v.set(x, 0.035, z), q.setFromEuler(e.set(0, yaw + Math.PI, 0)), one)));
  for (let i = 0; i < n; i++) paws.setColorAt(i, col.set(0xffd36a));
  scene.add(paws);
  // 문 아래 빛 웅덩이(가운데 밝은 크림 → 가장자리 투명, 숨 쉬듯)
  const uT = { value: 0 }, uNear = { value: 0 };
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uT, uNear },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vP; uniform float uT, uNear;
void main(){ float r = length(vP); float a = smoothstep(1.0, 0.15, r) * (0.42 + 0.12 * sin(uT * 2.2) + uNear * 0.25);
  vec3 c = mix(vec3(1.0, 0.72, 0.8), vec3(1.0, 0.95, 0.8), smoothstep(0.8, 0.0, r)); gl_FragColor = vec4(c, a); }`,
  }));
  const k = CLIMB_DOOR.s;
  pool.name = 'hub-climb-pool'; pool.renderOrder = 1;
  pool.position.set(CLIMB_DOOR.x, 0.04, CLIMB_DOOR.z); pool.scale.set(3.1 * k + 0.6, 1, 2.2);
  scene.add(pool);
  let t = 0;
  return {
    /** near = 오르기 문에 가까운 정도 0~1 */
    update(dt: number, near: number) {
      t += dt; uT.value = t; uNear.value += (near - uNear.value) * Math.min(1, dt * 4);
      for (let i = 0; i < n; i++) { // 물결: 1.6초에 한 번 처음 서는 곳에서 문으로
        const w = Math.max(0, Math.cos((t * 0.62 - i / n) * Math.PI * 2)) ** 6;
        col.setRGB(1, 0.6 + w * 0.36, 0.42 + w * 0.46); paws.setColorAt(i, col); // 분홍빛 금 → 크림 빛
      }
      paws.instanceColor!.needsUpdate = true;
      mat.opacity = 0.85 + near * 0.15;
    },
  };
}

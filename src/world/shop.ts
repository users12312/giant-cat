// 교환소: 지붕·차양·카운터가 있는 작은 오두막 + 물고기/밥그릇 그림 간판
import * as THREE from 'three';
import { C } from './palette';
import { Builder, mat, stdMat } from './build';
import { NightLights } from './nightLights';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Pickable } from './index';

export function createShop(scene: THREE.Scene, frame: THREE.Group, lights: NightLights) {
  const group = frame;
  scene.add(group);
  const b = new Builder();
  const RB = (w: number, h: number, d: number, r = 0.08) => new RoundedBoxGeometry(w, h, d, 2, r);
  // 몸통
  b.add(RB(3.2, 1.9, 2.3, 0.16), C.cream, mat([0, 0.9, 0]));
  b.add(RB(3.5, 0.14, 2.6, 0.06), C.rockWarm, mat([0, 0.04, 0]));
  // 지붕
  b.add(new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4), C.wood, mat([0, 2.35, 0], [2.6, 1.0, 1.95]));
  b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), C.rockDark, mat([0, 3.1, 0]));
  b.add(new THREE.ConeGeometry(0.2, 0.34, 3).rotateZ(-Math.PI / 2), C.pink, mat([0.17, 3.2, 0]));
  // 창(카운터) + 문
  b.add(RB(1.5, 0.8, 0.06, 0.03), C.navy, mat([-0.55, 1.15, 1.16]));
  b.add(RB(1.7, 0.1, 0.55, 0.04), C.wood, mat([-0.55, 0.72, 1.35]));
  b.add(RB(0.7, 1.25, 0.06, 0.05), C.wood, mat([1.05, 0.65, 1.16]));
  b.add(new THREE.SphereGeometry(0.05, 6, 6), C.cream, mat([0.85, 0.65, 1.2]));
  // 카운터 위 밥 접시
  b.add(new THREE.CylinderGeometry(0.2, 0.15, 0.06, 10), C.cream, mat([-0.9, 0.81, 1.4]));
  for (const [x, z] of [[-0.95, 1.38], [-0.85, 1.43], [-0.9, 1.33]]) b.add(new THREE.SphereGeometry(0.07, 6, 5), C.pink, mat([x, 0.9, z]));
  // 줄무늬 차양
  const n = 8, w = 3.4 / n;
  for (let i = 0; i < n; i++)
    b.add(RB(w * 0.98, 0.08, 1.15, 0.03), i % 2 ? C.cream : C.pink, mat([-1.7 + w * (i + 0.5), 1.78, 1.55], 1, [0.38, 0, 0]));
  for (let i = 0; i < n; i++)
    b.add(new THREE.SphereGeometry(w * 0.5, 8, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.6, 0.2), i % 2 ? C.cream : C.pink, mat([-1.7 + w * (i + 0.5), 1.5, 2.06]));
  b.add(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 6), C.wood, mat([-1.65, 0.65, 2.05]));
  b.add(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 6), C.wood, mat([1.65, 0.65, 2.05]));
  // 간판 기둥 + 판 + 그림(물고기, 밥그릇)
  const sx = -2.55, sz = 1.7;
  b.add(new THREE.CylinderGeometry(0.05, 0.07, 2.0, 6), C.wood, mat([sx, 1.0, sz]));
  b.add(RB(1.35, 0.95, 0.1, 0.06), C.pink, mat([sx, 2.15, sz]));
  b.add(RB(1.2, 0.8, 0.04, 0.05), C.cream, mat([sx, 2.15, sz + 0.05]));
  const fz = sz + 0.09;
  b.add(new THREE.SphereGeometry(0.22, 12, 8).scale(1, 0.6, 0.15), C.pink, mat([sx - 0.27, 2.17, fz]));
  b.add(new THREE.ConeGeometry(0.14, 0.2, 3).rotateZ(Math.PI / 2).scale(1, 1, 0.2), C.pink, mat([sx - 0.5, 2.17, fz]));
  b.add(new THREE.SphereGeometry(0.03, 6, 5), C.navy, mat([sx - 0.17, 2.21, fz + 0.03]));
  b.add(new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.9, 0.5), C.navy, mat([sx + 0.3, 2.14, fz + 0.02]));
  for (const [x, y] of [[-0.07, 0.04], [0.06, 0.05], [0, 0.1]]) b.add(new THREE.SphereGeometry(0.06, 6, 5).scale(1, 1, 0.5), C.pink, mat([sx + 0.3 + x, 2.14 + y, fz + 0.03]));
  // 쌓인 상자
  b.add(RB(0.6, 0.5, 0.6, 0.06), C.wood, mat([2.35, 0.25, 0.6]));
  b.add(RB(0.45, 0.4, 0.45, 0.06), C.rockWarm, mat([2.4, 0.7, 0.55], 1, [0, 0.3, 0]));
  group.add(b.mesh(stdMat()));
  group.updateMatrixWorld(true);
  const wp = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(group.matrixWorld);
  lights.window(new THREE.Matrix4().multiplyMatrices(group.matrixWorld, mat([-0.55, 1.15, 1.2])), 1.35, 0.65, 3.2, wp(-0.55, 1.15, 1.5));
  lights.bulb(wp(0, 3.3, 0), 0.08, 1.2);
  lights.bulb(wp(1.45, 1.95, 2.0), 0.1, 1.6);
  lights.bulb(wp(-1.45, 1.95, 2.0), 0.1, 1.6);
  const pickable: Pickable = { object: group, kind: 'shop', id: 'shop' };
  // 부딪힘 원(월드 좌표) + 카운터 앞 '교환 자리'
  const colliders = ([[-1.0, 0.2, 1.4], [0, 0.2, 1.4], [1.0, 0.2, 1.4], [-2.55, 1.7, 0.3], [2.35, 0.6, 0.5]] as const)
    .map(([x, z, r]) => ({ center: wp(x, 0, z), radius: r }));
  const counter = wp(-0.5, 0, 2.4);
  return { pickable, colliders, counter };
}

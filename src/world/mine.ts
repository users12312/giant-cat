// 광산 절벽: 바위 절벽 + 눌러서 캐는 바위 5개 + 레일 한 바퀴 + 광차
import * as THREE from 'three';
import { C } from './palette';
import { Builder, drop, mat, rough, stdMat } from './build';
import { GlowPoints, NightLights } from './nightLights';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Pickable } from './index';

const ROCK_S = 0.65; // 광부(0.35)에 비해 너무 커서 65%로
const RX = 3.9, RZ = 1.5, CZ = 3.0;
const ell = (u: number, dx = 0, dz = 0) => new THREE.Vector3((RX + dx) * Math.cos(u), 0, CZ + (RZ + dz) * Math.sin(u));

export function createMine(scene: THREE.Scene, frame: THREE.Group, lights: NightLights) {
  scene.add(frame);
  const b = new Builder();
  b.base.copy(frame.matrixWorld);
  // ---- 절벽 ----
  const cliff: [number, number, number, number, number][] = [
    [-5.6, 1.0, -2.6, 2.3, C.rock], [-3.0, 1.3, -3.0, 2.6, C.rockDark], [0, 1.4, -3.2, 2.9, C.rock],
    [3.1, 1.2, -3.0, 2.6, C.rockDark], [5.7, 0.9, -2.5, 2.2, C.rock],
    [-3.6, 3.3, -3.8, 2.3, C.rockWarm], [-0.6, 3.9, -4.0, 2.6, C.rock], [2.9, 3.4, -3.8, 2.3, C.rockWarm],
    [-1.8, 5.5, -4.3, 2.0, C.rockDark], [1.4, 5.7, -4.4, 1.8, C.rock],
  ];
  cliff.forEach(([x, y, z, r, c], i) => b.add(rough(new THREE.IcosahedronGeometry(r, 1), 0.13, i * 7, [1, 0.95, 0.9]), c, mat([x, y + drop(x, z), z]), 0.04));
  // 꼭대기 풀 + 작은 나무
  b.add(rough(new THREE.IcosahedronGeometry(1, 1), 0.06, 3), C.grassDeep, mat([-1.8, 7.2, -4.3], [2.0, 0.55, 1.6]));
  b.add(rough(new THREE.IcosahedronGeometry(1, 1), 0.06, 4), C.grass, mat([1.4, 7.2, -4.4], [1.8, 0.5, 1.5]));
  b.add(new THREE.CylinderGeometry(0.07, 0.11, 0.7, 6), C.wood, mat([-1.4, 7.8, -4.3]));
  b.add(new THREE.IcosahedronGeometry(0.62, 2), C.leaf2, mat([-1.4, 8.4, -4.3], [1, 0.9, 1]));
  // 절벽 발치 돌
  for (const [x, z, r] of [[-7.4, -1.2, 1.3], [7.4, -1.0, 1.2], [-6.2, 0.2, 0.8], [6.3, 0.3, 0.8]])
    b.add(rough(new THREE.IcosahedronGeometry(r, 1), 0.1, 5), C.rockWarm, mat([x, 0.2 + drop(x, z), z], [1, 0.7, 1]));
  // 지지대 + 랜턴
  for (const x of [-5.1, 5.1]) {
    const d = drop(x, 0.9), s = x < 0 ? 1 : -1;
    b.add(new THREE.CylinderGeometry(0.06, 0.08, 1.9, 6), C.wood, mat([x, 0.95 + d, 0.9]));
    b.add(new RoundedBoxGeometry(0.5, 0.07, 0.07, 1, 0.02), C.wood, mat([x + s * 0.22, 1.85 + d, 0.9]));
    lights.bulb(new THREE.Vector3(x + s * 0.42, 1.62 + d, 0.9).applyMatrix4(frame.matrixWorld), 0.13, 2.6);
  }
  // ---- 레일 ----
  const N = 96;
  for (const d of [-0.17, 0.17]) {
    const pts = Array.from({ length: N }, (_, i) => { const v = ell((i / N) * Math.PI * 2, d, d); v.y = drop(v.x, v.z) + 0.1; return v; });
    b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 120, 0.032, 5, true), C.rockDark);
  }
  const sl = new RoundedBoxGeometry(0.55, 0.05, 0.1, 1, 0.015);
  for (let i = 0; i < 34; i++) {
    const u = (i / 34) * Math.PI * 2, p = ell(u);
    const tx = -RX * Math.sin(u), tz = RZ * Math.cos(u);
    b.add(sl, C.wood, mat([p.x, drop(p.x, p.z) + 0.05, p.z], 1, [0, Math.atan2(tx, tz) + Math.PI / 2, 0]), 0.05);
  }
  scene.add(b.mesh(stdMat()));

  // ---- 눌러서 캐는 바위 ----
  const rockPos: [number, number][] = [[-3.7, 0.2], [-1.85, 0.5], [0, 0.15], [1.85, 0.45], [3.7, 0.25]];
  const gemRocks = new Set([0, 2, 3]);
  const gemMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, emissive: C.pink, emissiveIntensity: 0.55, flatShading: true });
  const rocks: THREE.Mesh[] = [];
  const pickables: Pickable[] = [];
  const sparkle = new GlowPoints();
  const rockCol = [0xc9ad97, 0xc2a690, 0xcdb29b, 0xc4a892, 0xc9ad97];
  rockPos.forEach(([x, z], i) => {
    const mesh = new THREE.Mesh(
      rough(new THREE.IcosahedronGeometry(0.95 * ROCK_S, 1), 0.16, 40 + i * 3, [1.05, 0.8, 1]),
      new THREE.MeshStandardMaterial({ color: rockCol[i], roughness: 0.85, metalness: 0 }),
    );
    mesh.position.set(x, 0.58 * ROCK_S + drop(x, z), z);
    mesh.rotation.y = i * 1.3;
    mesh.userData.base = mesh.position.clone();
    mesh.userData.hit = 0;
    frame.add(mesh);
    mesh.updateMatrixWorld(true);
    if (gemRocks.has(i)) {
      const gb = new Builder();
      const crystals: [number, number, number, number, number][] = [[0.2, 0.55, 0.05, 0.35, 0.3], [-0.3, 0.45, 0.2, 0.28, -0.4], [0.05, 0.5, -0.3, 0.3, 0.1]];
      for (const [gx0, gy0, gz0, h0, tilt] of crystals) {
        const [gx, gy, gz, h] = [gx0 * ROCK_S, gy0 * ROCK_S, gz0 * ROCK_S, h0 * ROCK_S];
        gb.add(new THREE.ConeGeometry(0.1 * ROCK_S, h * 1.6, 5), i % 2 ? C.pinkSoft : C.pink, mat([gx, gy + h * 0.5, gz], 1, [tilt, 0, tilt * 0.7]));
        gb.add(new THREE.ConeGeometry(0.1 * ROCK_S, 0.12 * ROCK_S, 5).rotateX(Math.PI), C.pink, mat([gx, gy - 0.02, gz], 1, [tilt, 0, tilt * 0.7]));
        sparkle.add(new THREE.Vector3(gx, gy + h * 1.1, gz).applyMatrix4(mesh.matrixWorld), 0.9, 0xff9fc4, Math.random() * 6);
      }
      mesh.add(gb.mesh(gemMat));
    }
    rocks.push(mesh);
    pickables.push({ object: mesh, kind: 'rock', id: `rock-${i}` });
  });
  scene.add(sparkle.build(0.9));

  // ---- 광차 ----
  const cb = new Builder();
  cb.add(new RoundedBoxGeometry(0.8, 0.34, 0.5, 2, 0.08), C.pink, mat([0, 0.34, 0]));
  cb.add(new RoundedBoxGeometry(0.88, 0.07, 0.58, 1, 0.03), C.cream, mat([0, 0.54, 0]));
  for (const [x, z] of [[-0.26, -0.24], [0.26, -0.24], [-0.26, 0.24], [0.26, 0.24]])
    cb.add(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 10).rotateX(Math.PI / 2), C.rockDark, mat([x, 0.12, z]));
  for (const [x, z, r] of [[-0.2, 0.05, 0.14], [0.12, -0.08, 0.16], [0.22, 0.1, 0.11]])
    cb.add(new THREE.IcosahedronGeometry(r, 0), C.rock, mat([x, 0.6, z]));
  cb.add(new THREE.OctahedronGeometry(0.1, 0), C.pinkSoft, mat([-0.05, 0.68, 0.08]));
  const cart = cb.mesh(stdMat());
  frame.add(cart);
  let u = 0;

  // 부딪힘 원: 바위 5개 + 절벽 아래쪽 덩어리·발치 돌 (월드 좌표)
  frame.updateMatrixWorld(true);
  const wp = (x: number, z: number) => new THREE.Vector3(x, 0.3, z).applyMatrix4(frame.matrixWorld);
  const colliders = [
    ...rockPos.map(([x, z]) => ({ center: wp(x, z), radius: 0.6 * ROCK_S / 0.65 * 0.95 })),
    ...cliff.slice(0, 5).map(([x, , z, r]) => ({ center: wp(x, z), radius: r * 0.82 })),
    ...[[-7.4, -1.2, 1.3], [7.4, -1.0, 1.2], [-6.2, 0.2, 0.8], [6.3, 0.3, 0.8]].map(([x, z, r]) => ({ center: wp(x, z), radius: r * 0.85 })),
  ];
  return {
    pickables, rocks, colliders,
    hit(i: number) { if (rocks[i]) rocks[i].userData.hit = 1; },
    update(dt: number, time: number, night: number) {
      u += (0.85 * dt) / Math.hypot(RX * Math.sin(u), RZ * Math.cos(u));
      const p = ell(u);
      cart.position.set(p.x, drop(p.x, p.z) + 0.08, p.z);
      cart.rotation.y = Math.atan2(-RZ * Math.cos(u), -RX * Math.sin(u)) * -1 + Math.PI;
      sparkle.uniforms.uTime.value = time;
      sparkle.uniforms.uOpacity.value = 0.55 + 0.35 * night;
      for (const r of rocks) {
        let h = r.userData.hit as number;
        if (h > 0) h = Math.max(0, h - dt * 3.2);
        r.userData.hit = h;
        const w = Math.sin((1 - h) * Math.PI * 3) * h;
        r.scale.set(1 + 0.16 * w, 1 - 0.2 * w, 1 + 0.16 * w);
        r.position.y = (r.userData.base as THREE.Vector3).y - 0.1 * w;
      }
    },
  };
}

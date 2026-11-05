// 집·벤치·가로등·산 (정적, 한 덩이로 합침)
import * as THREE from 'three';
import { R, dirFromLatLon } from '../core/sphere';
import { C } from './palette';
import { Builder, mat, placeM, rough, rng } from './build';
import { NightLights } from './nightLights';
import { groundR, MOUNTAIN, paths } from './terrain';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** solid = 광부가 못 지나가는 몸통 반지름(없으면 지나감) */
export interface BlobSpot { dir: THREE.Vector3; r: number; solid?: number }
export const HOUSES: [number, number][] = [[30, -52], [27, 28], [16, -24], [12, 52], [-2, -78], [-18, 14], [14, 112], [-38, -48], [34, 128], [-30, 70]];

export function buildHouses(b: Builder, lights: NightLights, blobs: BlobSpot[]) {
  const rd = rng(11);
  const roofs = [C.pink, C.rockWarm, C.pinkSoft, C.wood];
  const g = new THREE.BoxGeometry();
  void g;
  HOUSES.forEach(([lat, lon], i) => {
    const dir = dirFromLatLon(lat, lon);
    const fwd = new THREE.Vector3(rd() - 0.5, rd() - 0.5, rd() - 0.5);
    const s = 0.9 + rd() * 0.35;
    const place = placeM(dir, groundR(dir) - R, fwd, s);
    b.base.copy(place);
    b.add(new RoundedBoxGeometry(1.7, 1.15, 1.4, 2, 0.14), C.cream, mat([0, 0.575, 0]));
    const rc = roofs[i % roofs.length];
    b.add(new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4), rc, mat([0, 1.7, 0], [1.75, 1.15, 1.45]));
    b.add(new RoundedBoxGeometry(0.28, 0.6, 0.28, 1, 0.06), C.rockWarm, mat([0.55, 1.75, -0.25]));
    b.add(new RoundedBoxGeometry(0.34, 0.62, 0.05, 1, 0.02), C.wood, mat([-0.4, 0.31, 0.7]));
    // 창문(불 켜짐)
    const wm = new THREE.Matrix4().multiplyMatrices(place, mat([0.45, 0.65, 0.705]));
    const gp = new THREE.Vector3(0.45, 0.65, 0.9).applyMatrix4(place);
    lights.window(wm, 0.34, 0.3, 1.6 * s, gp);
    b.add(new RoundedBoxGeometry(0.42, 0.38, 0.04, 1, 0.01), C.wood, mat([0.45, 0.65, 0.69]));
    blobs.push({ dir, r: 1.5 * s, solid: 0.95 * s });
  });
  b.base.identity();
}

export function buildMountain(b: Builder, blobs: BlobSpot[]) {
  const place = placeM(MOUNTAIN, groundR(MOUNTAIN) - R - 0.3, dirFromLatLon(30, 180).sub(MOUNTAIN));
  b.base.copy(place);
  const peaks: [number, number, number, number, number][] = [[0, 0, 6.2, 8.6, 1], [-4.6, 1.2, 4.2, 5.2, 2], [4.2, -1.4, 4.6, 6.0, 3], [-1, 4.4, 3.2, 3.6, 4]];
  for (const [x, z, r, h, sd] of peaks) {
    b.add(rough(new THREE.ConeGeometry(r, h, 7, 3), 0.12, sd), C.rock, mat([x, h / 2 - 0.6, z]), 0.05);
    if (h > 5) {
      const k = 0.36;
      b.add(rough(new THREE.ConeGeometry(r * k * 1.04, h * k, 7, 1), 0.04, sd), C.cream, mat([x, h / 2 - 0.6 + h * (1 - k) / 2 + 0.03, z]));
    }
  }
  // 아래쪽 풀밭 언덕(산 발치를 부드럽게)
  b.add(rough(new THREE.IcosahedronGeometry(1, 1), 0.08, 9), C.grassDeep, mat([0, -0.3, 0], [8.5, 1.3, 7.5]));
  b.base.identity();
  blobs.push({ dir: MOUNTAIN, r: 0 });
}

/** 길을 따라 distance 간격 점 + 옆 방향 */
function alongPath(pts: THREE.Vector3[], every: number, startAt = 0) {
  const out: { dir: THREE.Vector3; side: THREE.Vector3; tan: THREE.Vector3 }[] = [];
  let acc = startAt;
  for (let i = 1; i < pts.length - 1; i++) {
    acc += pts[i].angleTo(pts[i - 1]) * R;
    if (acc >= every) {
      acc = 0;
      const tan = pts[i + 1].clone().sub(pts[i - 1]).normalize();
      out.push({ dir: pts[i].clone(), tan, side: pts[i].clone().cross(tan).normalize() });
    }
  }
  return out;
}

export function buildLamps(b: Builder, lights: NightLights, blobs: BlobSpot[]) {
  let n = 0;
  paths.forEach((p, pi) => {
    const spots = alongPath(p, pi === 0 ? 8.5 : 9, 2.5);
    spots.forEach((s, k) => {
      if (n > 40) return;
      const sgn = k % 2 ? 1 : -1;
      const dir = s.dir.clone().addScaledVector(s.side, (sgn * 1.2) / R).normalize();
      const place = placeM(dir, groundR(dir) - R, s.tan);
      b.base.copy(place);
      b.add(new THREE.CylinderGeometry(0.05, 0.08, 1.6, 6), C.rockDark, mat([0, 0.8, 0]));
      b.add(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 8), C.rockDark, mat([0, 0.03, 0]));
      b.add(new THREE.SphereGeometry(0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), C.rockDark, mat([0, 1.74, 0]));
      const bp = new THREE.Vector3(0, 1.62, 0).applyMatrix4(place);
      lights.bulb(bp, 0.13, 2.4);
      blobs.push({ dir, r: 0.35 });
      n++;
    });
  });
  b.base.identity();
}

export function buildBenches(b: Builder, blobs: BlobSpot[]) {
  const spots = alongPath(paths[0], 12, 6);
  spots.forEach((s, k) => {
    const out = k % 2 ? 1 : -1; // 길 바깥/안쪽 번갈아
    const dir = s.dir.clone().addScaledVector(s.side, (out * 1.55) / R).normalize();
    const place = placeM(dir, groundR(dir) - R, s.tan);
    // 앉는 방향이 길을 향하도록 뒤집기
    b.base.copy(place).multiply(mat([0, 0, 0], 1, [0, out > 0 ? Math.PI / 2 + Math.PI : Math.PI / 2, 0]));
    b.add(new RoundedBoxGeometry(1.0, 0.09, 0.34, 1, 0.03), C.wood, mat([0, 0.38, 0]));
    b.add(new RoundedBoxGeometry(1.0, 0.3, 0.07, 1, 0.03), C.wood, mat([0, 0.62, -0.15], 1, [-0.12, 0, 0]));
    for (const x of [-0.4, 0.4]) b.add(new RoundedBoxGeometry(0.07, 0.38, 0.28, 1, 0.02), C.rockDark, mat([x, 0.19, 0]));
    blobs.push({ dir, r: 0.7, solid: 0.38 });
  });
  b.base.identity();
}

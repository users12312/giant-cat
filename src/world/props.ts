// 나무·꽃(인스턴싱) + 바닥 동그라미 그림자
import * as THREE from 'three';
import { R, PLACES, dirFromLatLon } from '../core/sphere';
import { C } from './palette';
import { placeM, rng } from './build';
import { angleDeg, distToPath, groundR, MOUNTAIN } from './terrain';
import { BlobSpot, HOUSES } from './buildings';

function inst(geo: THREE.BufferGeometry, color: number, ms: THREE.Matrix4[], cols?: number[], rough = 0.9) {
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: cols ? 0xffffff : color, roughness: rough, metalness: 0 }), ms.length);
  const c = new THREE.Color();
  ms.forEach((m, i) => { mesh.setMatrixAt(i, m); if (cols) mesh.setColorAt(i, c.set(cols[i])); });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}
const T = (x: number, y: number, z: number, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));

export function buildTrees(scene: THREE.Scene, blobs: BlobSpot[], keepOut: THREE.Vector3[]) {
  const rd = rng(5);
  const trunks: THREE.Matrix4[] = [], crowns: THREE.Matrix4[] = [], cones: THREE.Matrix4[] = [], ccol: number[] = [];
  const placed: THREE.Vector3[] = [];
  const houses = HOUSES.map(([a, b]) => dirFromLatLon(a, b));
  const avoid = [PLACES.mine, PLACES.shop, ...keepOut];
  let tries = 0;
  while (placed.length < 85 && tries++ < 4000) {
    const u = rd() * 2 - 1, a = rd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    const dir = new THREE.Vector3(Math.cos(a) * r, u, Math.sin(a) * r);
    if (angleDeg(dir) < 29) continue;
    if (avoid.some((p) => dir.angleTo(p) * R < 9)) continue;
    if (dir.angleTo(MOUNTAIN) * R < 11.5) continue;
    if (houses.some((p) => dir.angleTo(p) * R < 3.2)) continue;
    if (distToPath(dir) < 2.1) continue;
    if (placed.some((p) => dir.angleTo(p) * R < 2.6)) continue;
    placed.push(dir);
    const s = 0.8 + rd() * 0.55;
    const place = placeM(dir, groundR(dir) - R, new THREE.Vector3(rd(), rd(), rd()), s);
    const pine = rd() < 0.3;
    trunks.push(place.clone().multiply(T(0, 0.4, 0, 1, pine ? 1.2 : 1, 1)));
    if (pine) {
      cones.push(place.clone().multiply(T(0, 1.25, 0, 0.95, 1.1, 0.95)));
      cones.push(place.clone().multiply(T(0, 1.95, 0, 0.7, 0.9, 0.7)));
    } else {
      crowns.push(place.clone().multiply(T(0, 1.45, 0, 0.9, 0.82, 0.9)));
      ccol.push([C.leaf1, C.leaf2, C.leaf3][Math.floor(rd() * 3)]);
    }
    blobs.push({ dir, r: (pine ? 0.9 : 1.1) * s, solid: 0.22 * s });
  }
  scene.add(
    inst(new THREE.CylinderGeometry(0.09, 0.15, 0.8, 6), C.wood, trunks),
    inst(new THREE.IcosahedronGeometry(1, 2), C.leaf1, crowns, ccol),
    inst(new THREE.ConeGeometry(0.8, 1.2, 8), C.pine, cones),
  );
}

/** 공원 가장자리 꽃무리 (고양이 자리 = 북극 반지름 6 안은 비움) */
export function buildFlowers(scene: THREE.Scene) {
  const rd = rng(21);
  const stems: THREE.Matrix4[] = [], heads: THREE.Matrix4[] = [], hc: number[] = [];
  const pal = [C.pink, C.cream, C.pinkSoft, 0xffffff];
  for (let k = 0; k < 16; k++) {
    const ca = (k / 16) * 360 + rd() * 12;
    const cd = dirFromLatLon(90 - (13 + rd() * 8), ca);
    const col = pal[Math.floor(rd() * pal.length)];
    const n = 6 + Math.floor(rd() * 4);
    for (let i = 0; i < n; i++) {
      const d = cd.clone().add(new THREE.Vector3(rd() - 0.5, rd() - 0.5, rd() - 0.5).multiplyScalar(0.07)).normalize();
      if (distToPath(d) < 1.3) continue;
      const place = placeM(d, groundR(d) - R, new THREE.Vector3(1, 0, 0), 0.8 + rd() * 0.5);
      stems.push(place.clone().multiply(T(0, 0.1, 0, 1, 1, 1)));
      heads.push(place.clone().multiply(T(0, 0.23, 0, 1, 0.8, 1)));
      hc.push(rd() < 0.75 ? col : pal[Math.floor(rd() * pal.length)]);
    }
  }
  scene.add(
    inst(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 3), C.leaf3, stems),
    inst(new THREE.IcosahedronGeometry(0.085, 1), C.pink, heads, hc),
  );
}

/** 나무·집·벤치·가로등 밑 동그라미 그림자(한 번에 그림) */
export function buildBlobShadows(scene: THREE.Scene, blobs: BlobSpot[]) {
  const g = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
  const list = blobs.filter((b) => b.r > 0);
  const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({
    color: 0x2c4a34, transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  }), list.length);
  list.forEach((b, i) => {
    const p = placeM(b.dir, groundR(b.dir) - R + 0.085);
    m.setMatrixAt(i, p.multiply(T(0, 0, 0, b.r)));
  });
  m.frustumCulled = false;
  scene.add(m);
}

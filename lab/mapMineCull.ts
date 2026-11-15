// 광산 그리기 나누기(모양은 그대로): 굴 안쪽·빛무리·바깥 산 메시를 로컬 z 띠로 잘라 여러 메시로 만든다 → 화면 밖 띠는 three 가 안 그림(절두체 컬링).
// 입구 둘레(로컬 z > MOUTH)는 늘 그린다. 굴 안쪽 띠·빛무리·광석은 'mine-inner' 묶음(마을에서 멀면 mapLab 이 끔),
// 바깥 산 몸통(입구 둘레 뺀 것)은 'mine-hill' 묶음(굴 깊이 들어가면 mapLab 이 끔: 산 속이라 바깥 면이 안 보임).
import * as THREE from 'three';
import type { Mine } from '../src/world/mine/index';
import { CAN } from '../src/world/shops/snackShop';
import { SHOPS } from '../shared/mapPoints';

const MOUTH = -6; // 이보다 바깥(입구 쪽)은 늘 그림
const CUTS = [MOUTH, -22, -36, -60, -86]; // 입구 둘레 | 갱도 위 | 갱도 아래 | 방 1 | 방 2 | 방 3

/** 삼각형 무게중심 z 로 띠를 나눠 메시 여러 개로(속성·재질·그리기 순서 그대로). 0번 = 입구 둘레 */
function splitZ(mesh: THREE.Mesh, cuts: number[]): THREE.Mesh[] {
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const pos = g.attributes.position, nTri = pos.count / 3;
  const band = new Uint8Array(nTri), count = new Array(cuts.length + 1).fill(0);
  for (let t = 0; t < nTri; t++) {
    const cz = (pos.getZ(t * 3) + pos.getZ(t * 3 + 1) + pos.getZ(t * 3 + 2)) / 3;
    let b = 0; while (b < cuts.length && cz < cuts[b]) b++;
    band[t] = b; count[b]++;
  }
  const out: THREE.Mesh[] = [];
  count.forEach((c, b) => {
    if (!c) return;
    const ng = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) {
      const s = a.itemSize, src = a.array as Float32Array, dst = new (src.constructor as Float32ArrayConstructor)(c * 3 * s);
      let o = 0;
      for (let t = 0; t < nTri; t++) if (band[t] === b) { dst.set(src.subarray(t * 3 * s, t * 3 * s + 3 * s), o); o += 3 * s; }
      ng.setAttribute(name, new THREE.BufferAttribute(dst, s, a.normalized));
    }
    ng.computeBoundingSphere(); ng.computeBoundingBox();
    const m = new THREE.Mesh(ng, mesh.material);
    m.name = `${mesh.name}-${b}`; m.renderOrder = mesh.renderOrder;
    m.receiveShadow = mesh.receiveShadow; m.castShadow = mesh.castShadow;
    out.push(m);
  });
  mesh.geometry.dispose(); if (g !== mesh.geometry) g.dispose();
  return out;
}

/** createMineArea 가 buildMine 바로 뒤에 부른다 */
export function chunkMine(mine: Mine) {
  const grp = mine.group;
  const inner = new THREE.Group(); inner.name = 'mine-inner';
  const hill = new THREE.Group(); hill.name = 'mine-hill';
  for (const name of ['mine-inner', 'mine-halo', 'mine-outside']) {
    const mesh = grp.getObjectByName(name) as THREE.Mesh;
    grp.remove(mesh);
    // 굴 안쪽만 방마다 잘게(굴 안에서 화면 밖 띠를 뺌). 빛무리·바깥 산은 입구 둘레 | 나머지 둘로만(그리기 횟수 아끼기)
    for (const m of splitZ(mesh, name === 'mine-inner' ? CUTS : [MOUTH])) (m.name.endsWith('-0') ? grp : name === 'mine-outside' ? hill : inner).add(m);
  }
  grp.remove(mine.ores.group); inner.add(mine.ores.group); // 광석은 모두 방 안
  grp.add(inner, hill);
}

// ── 마을에서 굴 안쪽이 보이나: 굴 안쪽은 입구 구멍으로만 보인다. 카메라에서 입구 네 모서리로 가는 선이 모두
// 진상품 가게 깡통(볼록한 원기둥)에 막히면 구멍 전체가 막힌 것(볼록한 가림막의 그림자는 볼록) → 굴 안쪽을 안 그려도 화면이 같다.
// 깡통은 실제보다 작게(반지름 -0.6m, 높이 -0.5m) 잡아 한 프레임 늦은 카메라 자리에도 튀지 않게 한다. 다른 가림막은 셈하지 않음(더 자주 그릴 뿐)
const CAN_R = CAN.R1 - 0.6, CAN_TOP = CAN.BASE + CAN.H - 0.5, DOOR_HW = 5, DOOR_TOP = 6.2;
/** 선분이 원기둥(반지름 r) 옆면에 처음 닿는 t(0~1), 안 닿으면 -1 */
function enter(ox: number, oz: number, dx: number, dz: number, r: number): number {
  const a = dx * dx + dz * dz, b = 2 * (ox * dx + oz * dz), k = ox * ox + oz * oz - r * r, disc = b * b - 4 * a * k;
  if (a < 1e-6 || k <= 0 || disc <= 0) return -1;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t > 0 && t < 1 ? t : -1;
}
/** 카메라 c → 점 p 선이 깡통 옆벽(바깥 면)에 막히나. 열린 윗면으로 들어가는 선·깡통 안의 카메라는 안 막힘(안에서는 벽 뒷면이 안 그려짐) */
function canBlocks(c: THREE.Vector3, px: number, py: number, pz: number): boolean {
  const ox = c.x - SHOPS.snack.at.x, oz = c.z - SHOPS.snack.at.z, dx = px - c.x, dz = pz - c.z;
  if (Math.hypot(ox, oz) < CAN.R0 + 0.5) return false;
  const tIn = enter(ox, oz, dx, dz, CAN_R), tOut = enter(ox, oz, dx, dz, CAN.R0);
  if (tIn < 0 || tOut < 0) return false;
  const yIn = c.y + (py - c.y) * tIn, yOut = c.y + (py - c.y) * tOut;
  return yIn > 0 && yIn < CAN_TOP && yOut > 0 && yOut < CAN_TOP;
}
const _fr = new THREE.Frustum(), _m = new THREE.Matrix4(), _box = new THREE.Box3(), _v = new THREE.Vector3();
const MARGIN = 6; // 입구 상자를 사방 6m 넓혀 시야 검사(지난 프레임 카메라라 빨리 돌려도 튀지 않게)
/** 굴 안쪽이 입구로 안 보이나: 입구가 화면 밖이거나, 네 모서리 선이 모두 깡통 가게에 막힘. toWorld = 광산 로컬 → 세계 */
export function doorHidden(cam: THREE.PerspectiveCamera, toWorld: (lx: number, lz: number) => { x: number; z: number }): boolean {
  _box.makeEmpty();
  for (const sx of [-1, 1]) { const w = toWorld(sx * DOOR_HW, 0); _box.expandByPoint(_v.set(w.x, 0, w.z)).expandByPoint(_v.set(w.x, DOOR_TOP, w.z)); }
  _fr.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  if (!_fr.intersectsBox(_box.expandByScalar(MARGIN))) return true;
  const c = cam.position;
  for (const sx of [-1, 1]) {
    const w = toWorld(sx * DOOR_HW, 0);
    for (const y of [0, DOOR_TOP]) if (!canBlocks(c, w.x, y, w.z)) return false;
  }
  return true;
}

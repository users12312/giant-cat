// (임시 — 집 담당이 구운 방에서 큰 물건을 빼고 다시 구우면 이 파일과 catHouse.ts 의 부르는 줄을 지움)
// 큰 물건이 움직이는 몸(catBig)이 되어, 구운 방(house-room.glb)에 같이 구워진 같은 가구를 숨기고 그 뒤 벽의 까만 구운 자국을 덮는다.
import * as THREE from 'three';

/** (임시 — 집 담당이 구운 방에서 큰 물건을 빼고 다시 구우면 지움) 구운 방에서 큰 물건 자리 삼각형을 없애고 움직이는 마디(노트북·마우스·로봇)를 숨김 */
export function hideBaked(room: THREE.Object3D, boxes: [number, number, number, number, number, number][]) {
  for (const n of ['laptop', 'laptop_screen', 'mouse', 'robot']) { const m = room.getObjectByName(n); if (m) m.visible = false; }
  room.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let gone = 0;
  room.traverse((m) => {
    const mesh = m as THREE.Mesh; if (!mesh.isMesh || !mesh.geometry.index) return;
    const pos = mesh.geometry.getAttribute('position'), idx = mesh.geometry.index;
    const wp = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); wp[i * 3] = v.x; wp[i * 3 + 1] = v.y; wp[i * 3 + 2] = v.z; }
    const inBox = (i: number, b: number[]) => wp[i * 3] > b[0] && wp[i * 3] < b[1] && wp[i * 3 + 1] > b[2] && wp[i * 3 + 1] < b[3] && wp[i * 3 + 2] > b[4] && wp[i * 3 + 2] < b[5];
    let changed = false;
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t), b2 = idx.getX(t + 1), c = idx.getX(t + 2);
      if (Math.abs(wp[a * 3 + 1]) < 0.002 && Math.abs(wp[b2 * 3 + 1]) < 0.002 && Math.abs(wp[c * 3 + 1]) < 0.002) continue; // 바닥 면은 둠
      if (boxes.some((bx) => inBox(a, bx) && inBox(b2, bx) && inBox(c, bx))) { idx.setX(t + 1, a); idx.setX(t + 2, a); changed = true; gone++; }
    }
    if (changed) idx.needsUpdate = true;
  });
  return gone;
}

/** (임시 — 다시 구우면 지움) 벽걸이 TV 를 숨기면 드러나는 아트월의 까만 구운 자국을 덮음: 아트월과 같은 재질로 판 하나를 2 mm 앞에 붙이고,
 *  바탕 그림(UV 0)은 그 자리 그대로, 빛(라이트맵 UV 1)은 자국 위 밝은 벽(from 부터)을 뒤집어 줄여 가져옴(위 가장자리가 이어짐 = TV 떼어 낸 자리처럼 옅은 네모) */
export function patchWall(room: THREE.Object3D, r: { x0: number; x1: number; y0: number; y1: number; z: number; n: 1 | -1; from(x: number, y: number): [number, number] }) {
  room.updateMatrixWorld(true);
  type Tri = { p: number[][]; uv: number[][]; uv1: number[][]; mat: THREE.Material };
  const tris: Tri[] = [];
  const v = new THREE.Vector3();
  room.traverse((m) => {
    const mesh = m as THREE.Mesh; if (!mesh.isMesh || !mesh.geometry.index || !mesh.visible) return;
    const g = mesh.geometry, pos = g.getAttribute('position'), uv = g.getAttribute('uv'), uv1 = g.getAttribute('uv1'), idx = g.index!;
    if (!uv || !uv1) return;
    for (let t = 0; t < idx.count; t += 3) {
      const ids = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
      if (ids[0] === ids[1]) continue;
      const p = ids.map((i) => v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).toArray());
      if (p.some((q) => Math.abs(q[2] - r.z) > 0.004)) continue;
      const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material;
      tris.push({ p, uv: ids.map((i) => [uv.getX(i), uv.getY(i)]), uv1: ids.map((i) => [uv1.getX(i), uv1.getY(i)]), mat });
    }
  });
  /** 벽 위 (x, y) 의 UV 0·UV 1(그 점을 품은 삼각형에서 무게중심 좌표로) */
  function sample(x: number, y: number) {
    for (const t of tris) {
      const [a, b, c] = t.p;
      const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      if (Math.abs(d) < 1e-9) continue;
      const l1 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, l2 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d, l3 = 1 - l1 - l2;
      if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
      const mix = (u: number[][]) => [u[0][0] * l1 + u[1][0] * l2 + u[2][0] * l3, u[0][1] * l1 + u[1][1] * l2 + u[2][1] * l3];
      return { uv: mix(t.uv), uv1: mix(t.uv1), mat: t.mat };
    }
    return null;
  }
  const NX = 8, NY = 8, P: number[] = [], U: number[] = [], U1: number[] = [], I: number[] = [];
  let mat: THREE.Material | null = null;
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const x = r.x0 + (r.x1 - r.x0) * i / NX, y = r.y0 + (r.y1 - r.y0) * j / NY;
    const s0 = sample(x, y), s1 = sample(...r.from(x, y));
    if (!s0 || !s1) return null;
    mat ??= s0.mat;
    P.push(x, y, r.z + 0.002 * r.n); U.push(...s0.uv); U1.push(...s1.uv1);
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i; if (r.n > 0) I.push(a, a + 1, a + NX + 2, a, a + NX + 2, a + NX + 1); else I.push(a, a + NX + 2, a + 1, a, a + NX + 1, a + NX + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('uv1', new THREE.Float32BufferAttribute(U1, 2));
  g.setIndex(I);
  const m = new THREE.Mesh(g, mat!);
  m.name = 'wallPatch';
  room.add(m);
  return m;
}

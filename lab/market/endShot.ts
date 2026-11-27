// 엔딩 카메라 도우미(endFail 이동장·낮잠이 같이 씀):
//  occluders = 가릴 수 있는 물체 목록(보이는 면만 · 사람·고양이 뼈대 몸과 반투명 판은 뺌)
//  clear = 두 점 사이가 비었나(광선을 양쪽에서 쏨 — 한쪽 면만 그린 판 · 카메라가 상자 속인 경우도 잡음)
//  fitDist = 점들이 화면 안에 다 들어오는 카메라 거리 · pickShot = 후보 자리 중 막힘 없는 첫 자리(없으면 가장 덜 막힌 곳)
import * as THREE from 'three';

export function occluders(scene: THREE.Object3D, skip: THREE.Object3D[]): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  scene.traverseVisible((ob) => {
    const m = ob as THREE.Mesh;
    if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return;
    const mt = m.material as THREE.Material | THREE.Material[];
    if (Array.isArray(mt) ? mt.every((x) => x.transparent) : mt.transparent) return;
    for (let p: THREE.Object3D | null = ob; p; p = p.parent) if (skip.includes(p)) return;
    out.push(m);
  });
  return out;
}

const rc = new THREE.Raycaster(), dir = new THREE.Vector3();
export function clear(list: THREE.Object3D[], a: THREE.Vector3, b: THREE.Vector3, pad = 0.08) {
  const d = a.distanceTo(b);
  if (d < pad * 2) return true;
  for (const [p, q] of [[a, b], [b, a]] as const) {
    dir.subVectors(q, p).divideScalar(d);
    rc.set(p, dir); rc.near = pad; rc.far = d - pad;
    if (rc.intersectObjects(list, false).length) return false;
  }
  return true;
}

/** 보는 점 look 에서 수평 방향 dir(단위, 카메라 쪽)으로 물러난 카메라가 pts 를 화면의 margin 몫 안에 다 담는 거리(m) */
export function fitDist(cam: THREE.PerspectiveCamera, look: THREE.Vector3, d: THREE.Vector3, pts: THREE.Vector3[], margin: number) {
  const tv = Math.tan(cam.fov * Math.PI / 360) * margin, th = tv * cam.aspect;
  const sx = d.z, sz = -d.x; // 화면 옆 방향
  let D = 0;
  for (const p of pts) {
    const ox = p.x - look.x, oz = p.z - look.z;
    const a = Math.abs(ox * sx + oz * sz), b = Math.abs(p.y - look.y), c = ox * d.x + oz * d.z; // 옆 · 위아래 · 카메라 쪽으로 나온 깊이
    D = Math.max(D, c + a / th, c + b / tv);
  }
  return D;
}

export interface Shot { pos: THREE.Vector3; index: number; clear: boolean }
/** 후보 방향(도, base 방향에서 돈 각)마다 카메라 자리(distOf(방향) m · 높이 y) → targets 가 모두 보이는 첫 자리 */
export function pickShot(list: THREE.Object3D[], look: THREE.Vector3, baseYaw: number, yaws: readonly number[],
  distOf: (d: THREE.Vector3) => number, y: number, targets: THREE.Vector3[]): Shot {
  let best: Shot | null = null, bestBad = 1e9;
  const d = new THREE.Vector3();
  for (let i = 0; i < yaws.length; i++) {
    const a = baseYaw + yaws[i] * Math.PI / 180;
    d.set(Math.sin(a), 0, Math.cos(a));
    const D = distOf(d), pos = new THREE.Vector3(look.x + d.x * D, y, look.z + d.z * D);
    let bad = 0;
    for (const t of targets) { if (!clear(list, pos, t)) bad++; if (bad >= bestBad) break; } // 이미 더 나은 자리가 있으면 그만 잼(광선 아끼기)
    if (bad === 0) return { pos, index: i, clear: true };
    if (bad < bestBad) { bestBad = bad; best = { pos, index: i, clear: false }; }
  }
  return best ?? { pos: new THREE.Vector3(look.x, y, look.z + 2), index: -1, clear: false };
}

// 앞마당 깃발 밀어내기: 깃발은 mapWorld 가 놓은 자리에 서 있다가, 냥님 몸이 커져 닿으면 몸 가운데에서 바깥쪽으로만 물러난다.
// 냥님은 앞발을 고정하고 뒤로 자라므로(mapCats) 몸 가운데도 크기 따라 옮겨진다. 깃발 처음 자리는 처음 부를 때 기억한다.
import * as THREE from 'three';
import type { Flag } from './mapWorld';

const GAP = 3; // 냥님 바깥 반지름에서 깃발까지 띄울 거리(m)
/** 냥님 몸이 뻗는 바깥 반지름(m): 몸길이 L 의 0.6배(꼬리·기지개 포함) + 여유 */
export const catOuterRadius = (catLen: number) => catLen * 0.6 + 1.5;

const home = new WeakMap<Flag, THREE.Vector3>(); // 깃발 처음 자리(세계)
const _v = new THREE.Vector3();

/** 냥님 몸 가운데(center) 둘레 catOuterRadius + GAP 안에 든 깃발만 그 원 밖으로 민다. 아니면 처음 자리 */
export function updateFlags(flags: Flag[], catLen: number, center: { x: number; z: number }) {
  const R = catOuterRadius(catLen) + GAP;
  for (const f of flags) {
    const par = f.obj.parent;
    if (!par) continue;
    par.updateWorldMatrix(true, false);
    let h = home.get(f);
    if (!h) { h = f.obj.getWorldPosition(new THREE.Vector3()); home.set(f, h); }
    const dx = h.x - center.x, dz = h.z - center.z, d = Math.hypot(dx, dz);
    const k = d < R && d > 1e-3 ? R / d : 1;
    _v.set(center.x + dx * k, h.y, center.z + dz * k);
    par.worldToLocal(_v);
    if (f.obj.position.distanceToSquared(_v) > 1e-6) f.obj.position.copy(_v);
  }
}

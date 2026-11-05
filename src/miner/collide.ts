// 행성 표면 위 원형 장애물 밀어내기. 부딪히면 장애물 가장자리로 밀려 나오고(미끄러짐), 정면이면 살짝 옆으로 비킨다.
import * as THREE from 'three';
import { R } from '../core/sphere';

export interface Collider { center: THREE.Vector3; radius: number }
export interface Solid { dir: THREE.Vector3; radius: number }

export function toSolids(list: Collider[]): Solid[] {
  return list.map((c) => ({ dir: c.center.clone().normalize(), radius: c.radius }));
}

const t = new THREE.Vector3(), p = new THREE.Vector3();

/** dir 을 제자리에서 밀어낸다. hint = 가려는 방향(접선). 밀렸으면 true */
export function resolve(dir: THREE.Vector3, solids: Solid[], bodyR: number, hint: THREE.Vector3 | null): boolean {
  let pushed = false;
  for (let pass = 0; pass < 2; pass++) {
    let any = false;
    for (const s of solids) {
      const dot = dir.dot(s.dir);
      const minAng = (s.radius + bodyR) / R;
      if (dot > Math.cos(minAng)) {
        const ang = Math.acos(Math.min(1, dot));
        if (ang >= minAng) continue;
        t.copy(dir).addScaledVector(s.dir, -dot);
        if (t.lengthSq() < 1e-12) t.set(1, 0, 0).addScaledVector(s.dir, -s.dir.x);
        t.normalize();
        // 정면으로 부딪히면 막히지 않게 살짝 옆으로
        if (hint) {
          p.crossVectors(s.dir, t);
          const side = p.dot(hint);
          if (Math.abs(side) < 0.2) t.addScaledVector(p, (side < 0 ? -1 : 1) * 0.12).normalize();
        }
        dir.copy(s.dir).multiplyScalar(Math.cos(minAng)).addScaledVector(t, Math.sin(minAng)).normalize();
        any = pushed = true;
      }
    }
    if (!any) break;
  }
  return pushed;
}

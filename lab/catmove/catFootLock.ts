// 디딘 발 고정: 동작이 만든 자세에서 바닥에 닿은 발볼을 닿은 자리에 붙잡아 둔다(두 뼈 IK 로 조금만 당김).
// 걸으며 돌 때·동작을 섞는 동안 몸이 돌거나 밀려도 발이 바닥에서 미끄러지지 않게. 6.5cm 넘게 멀어지면 끌려감.
// 들어 올리는 순간부터 고친 만큼을 짧게(fade 초) 풀어 준다 → 발이 툭 튀지 않음.
import * as THREE from 'three';
import { HouseWorld, surfaceAt, inside } from '../../shared/houseWorld';
import { createLegIk, PawIk, rotateWorld } from './catIk';
import { HR, catScale } from '../../shared/houseScale';

const LEGS = ['FL', 'FR', 'HL', 'HR'] as const;
const FADE = 0.08;
const maxOff = () => 0.065 * catScale(); // 배율이 판 도중 바뀌므로 그때그때

export function createFootLock(bones: Map<string, THREE.Bone>, world: HouseWorld) {
  const legs = LEGS.map((k) => ({
    k, ik: createLegIk(bones, k) as PawIk | null, on: false, at: new THREE.Vector3(), off: new THREE.Vector3(),
    rest: k[0] === 'F' ? 0.019 : 0.039, // 발가락 뼈의 서 있을 때 높이(모델 단위) → × HR.unit + 6 mm
  }));
  const p = new THREE.Vector3(), d = new THREE.Vector3(), a = new THREE.Vector3(), v = new THREE.Vector3(), v2 = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const tail = [1, 2, 3, 4, 5].map((i) => bones.get('tail' + i)).filter((b): b is THREE.Bone => !!b);
  const tailEnd = tail.length ? tail[tail.length - 1].children.find((c) => (c as THREE.Bone).isBone) as THREE.Bone | undefined : undefined;
  const tailUp = () => 0.012 * catScale();
  return {
    /** 꼬리가 바닥·가구 윗면 밑이나 옆면 속으로 들어가면 그 마디를 밖으로 살짝 돌림(뿌리 쪽부터 차례로) */
    tailClamp() {
      const chain = tailEnd ? [...tail, tailEnd] : tail;
      for (let i = 0; i < chain.length - 1; i++) {
        chain[i].getWorldPosition(a); chain[i + 1].getWorldPosition(p);
        // 옆에서 가구 속으로(TV 등): 가장 가까운 옆면 밖으로 그 마디를 돌림
        for (const sb of world.solids) {
          if (!inside(sb, p.x, p.z) || p.y >= sb.y1 - 0.004 || p.y <= sb.y0 || a.y >= sb.y1) continue;
          const o = [p.x - sb.x0, sb.x1 - p.x, p.z - sb.z0, sb.z1 - p.z], k = o.indexOf(Math.min(...o)), push = o[k] + tailUp();
          v2.copy(p).add(d.set(k === 0 ? -push : k === 1 ? push : 0, 0, k === 2 ? -push : k === 3 ? push : 0)).sub(a);
          v.subVectors(p, a);
          if (v.lengthSq() < 1e-10) continue;
          q.setFromUnitVectors(v.normalize(), v2.normalize());
          rotateWorld(chain[i], q);
          chain[i + 1].getWorldPosition(p);
        }
        const g = surfaceAt(world, p.x, p.z, Math.max(a.y, p.y) + 0.02);
        if (g < 0 || p.y >= g + tailUp()) continue;
        v.subVectors(p, a);
        const len = v.length(), ny = g + tailUp() - a.y;
        if (len < 1e-5 || Math.abs(ny) >= len) continue;
        const h = Math.sqrt(len * len - ny * ny), hv = Math.hypot(v.x, v.z) || 1e-6;
        v2.set(v.x / hv * h, ny, v.z / hv * h);
        q.setFromUnitVectors(v.normalize(), v2.normalize());
        rotateWorld(chain[i], q);
      }
    },
    reset() { for (const l of legs) { l.on = false; l.off.set(0, 0, 0); } },
    /** 자세가 정해진 뒤 매 걸음. skip = 이번에 고정하지 않을 다리(앞발 치는 중 FL), air = 공중(모두 풂)
     *  lift = 걸음 살리기(catGait)가 몸을 올린 높이(m) — 0 이 아니면(걷기·뛰기) 디딘 발을 높이까지 바닥에 붙잡음(몸이 뜨고 낮아져도 발은 바닥) */
    apply(dt: number, air: boolean, skip?: string, loose = 1, lift?: number) {
      const pin = lift !== undefined;
      for (const l of legs) {
        if (!l.ik) continue;
        l.ik.ball(p);
        const g = surfaceAt(world, p.x, p.z, p.y + 0.02 - (pin ? Math.max(0, lift) : 0));
        const restY = l.rest * HR.unit;
        const planted = !air && l.k !== skip && p.y - g - (pin ? Math.max(0, lift) : 0) < restY + (pin ? 0.006 * Math.max(1, catScale() / 0.8) : 0.006);
        if (planted) {
          if (!l.on) { l.on = true; l.at.set(p.x, 0, p.z).addScaledVector(d.copy(l.off).setY(0), 1); }
          d.set(l.at.x - p.x, 0, l.at.z - p.z);
          if (d.length() > maxOff() * loose) { d.setLength(maxOff() * loose); l.at.set(p.x + d.x, 0, p.z + d.z); }
          if (pin) d.y = THREE.MathUtils.clamp(g + restY - p.y, -maxOff(), maxOff()); // 높이: 바닥에 붙임(위아래 모두)
          l.off.copy(d);
        } else {
          l.on = false;
          l.off.multiplyScalar(Math.exp(-dt / FADE));
        }
        if (l.off.lengthSq() > 1e-8) l.ik.solve(l.off);
      }
    },
  };
}

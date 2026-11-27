// 쿵 범위(빠른 판 능력, 거실·시장 같이 씀): 앞발이 맞는 순간(앞발 앞) · 높은 곳에서 내려앉는 순간(발밑) 둘레 물건을 바깥으로 밀어냄 +
// 바닥에 퍼지는 따뜻한 빛 고리(그리기 1번, 셋 돌려 씀). 붙박이(아직 너무 큰 물건)는 흔들리기만(물리 push 가 알아서). 숫자 RULES.quick.shock
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { HR, catScale } from '../../shared/houseScale';
import type { CatPlayer } from '../catmove/catPlayer';
import type { HousePhysics } from '../house/catPhysics';

const SR = RULES.quick.shock;

export function createShock(o: { scene: THREE.Scene; player: CatPlayer; physics: HousePhysics; radius: () => number; onShock?: (n: number) => void }) {
  const rings = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48), new THREE.MeshBasicMaterial({ color: SR.color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 5;
    o.scene.add(m);
    return { m, t: 1, r: 1 };
  });
  let ri = 0, lastSwipe: object | null = null, airTop = -1, count = 0;
  const tmp = new THREE.Vector3();

  function ring(x: number, y: number, z: number, r: number) {
    const g = rings[ri++ % rings.length];
    g.t = 0; g.r = r; g.m.visible = true; g.m.position.set(x, y + 0.01, z);
  }
  /** (x,y,z) 둘레 반지름 r 안 물건을 밀어냄 → 민 개수 */
  function blast(x: number, y: number, z: number, r: number) {
    const ks = Math.sqrt(catScale() / 0.4), hy = HR.move.height * 2.5;
    let n = 0;
    const list = o.physics.items().filter((i) => !i.broken && !i.eaten && Math.abs(i.y - y) < hy)
      .map((i) => ({ i, d: Math.hypot(i.x - x, i.z - z) })).filter((e) => e.d < r).sort((a, b) => a.d - b.d).slice(0, SR.max);
    for (const { i, d } of list) {
      const t = o.physics.byId(i.id);
      if (!t) continue;
      const l = d || 1, f = SR.push * ks * (1 - (d / r) * 0.6);
      const dx = d > 1e-3 ? (i.x - x) / l : Math.random() - 0.5, dz = d > 1e-3 ? (i.z - z) / l : Math.random() - 0.5;
      t.push(tmp.set(dx * f, SR.up * f, dz * f));
      n++;
    }
    ring(x, y, z, r);
    count++;
    o.onShock?.(n);
    return n;
  }

  return {
    get count() { return count; },
    blast,
    /** 매 화면(놀이 걸음 뒤): 앞발이 맞은 순간 · 내려앉은 순간을 봄 · 고리 그림 */
    update(dt: number) {
      const s = o.player.state, bl = catScale() * 0.5, R = o.radius() * bl;
      if (R > 0 && !o.player.held) {
        const sw = s.mode === 'swipe' ? s.swipe : null;
        const f0 = HR.paw.from + s.t * HR.clip.fps * HR.paw.rate; // 앞발 동작 프레임(catTopple 과 같은 식)
        if (sw && sw !== lastSwipe && (sw.hit || f0 >= RULES.houseMission.topple.at)) { // 앞발이 내려친 순간(맞았거나 맞을 프레임)
          lastSwipe = sw;
          const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), f = HR.move.half + HR.move.radius;
          blast(s.x + fx * f, s.ground, s.z + fz * f, R);
        }
        if (s.mode === 'air' || s.mode === 'climb') airTop = Math.max(airTop, s.y);
        else if (airTop >= 0) {
          const fall = airTop - s.ground; airTop = -1;
          if (fall > HR.move.height * SR.land) blast(s.x, s.ground, s.z, R * 1.15);
        }
      } else airTop = -1;
      for (const g of rings) {
        if (!g.m.visible) continue;
        g.t += dt / SR.ring;
        const u = Math.min(1, g.t), e = 1 - (1 - u) ** 3;
        g.m.scale.setScalar(Math.max(0.01, g.r * (0.25 + 0.75 * e)));
        (g.m.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - u);
        if (u >= 1) g.m.visible = false;
      }
    },
    dispose() { for (const g of rings) { o.scene.remove(g.m); g.m.geometry.dispose(); (g.m.material as THREE.Material).dispose(); } },
  };
}

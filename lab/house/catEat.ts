// 먹기(11-26 ④): 떨어뜨린 먹을 것(생선·과자 봉지·사과·귤 — shared/rules/houseMission.ts items 의 eat) 옆에서 F·클릭·[앞발] →
// 앞발 대신 멈춰 서서 고개 숙여 오물오물(catPlayer.eat) → bite 초에 물건이 작아지다 사라짐 → 크기 게이지 += eat × (1 + 단계 × perStage) + '냠!'.
// 먹은 것은 아빠가 치울 목록에서 빠짐(그냥 없어짐). 한 판 새로 시작하면 제자리로 돌아옴(physics.restoreAll).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { HR, catScale } from '../../shared/houseScale';
import { itemRule } from './catGrow';
import type { CatPlayer } from '../catmove/catPlayer';

interface EatPhysics {
  propsDown(): { id: string; pos: THREE.Vector3; home: THREE.Vector3 }[];
  eat(id: string, k: number): boolean;
}

/** rule = 물건 id → 먹기 점수(거실 기본 itemRule · 시장은 RULES.houseMarket.items) */
export function createEat(o: { player: CatPlayer; physics: EatPhysics; stage: () => number; ate: (pts: number, id: string) => void; rule?: (id: string) => { eat?: number } }) {
  const E = RULES.houseMission.eat, ruleOf = o.rule ?? itemRule;
  let job: { id: string; t: number; done: boolean } | null = null;
  /** 지금 먹을 수 있는 것: 떨어졌고(제자리보다 drop 아래) · 머리 앞 reach 안 · 발 높이 ±dy · 앞쪽 ±cone */
  function pick() {
    const s = o.player.state, k = catScale() / 0.4, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    const hx = s.x + fx * HR.move.half, hz = s.z + fz * HR.move.half;
    let best: { id: string; pos: THREE.Vector3 } | null = null, bd = 1e9;
    for (const p of o.physics.propsDown()) {
      if (!(ruleOf(p.id).eat! > 0) || p.home.y - p.pos.y < E.drop) continue;
      if (Math.abs(p.pos.y - s.ground) > E.dy * k + 0.05) continue;
      const dx = p.pos.x - hx, dz = p.pos.z - hz, d = Math.hypot(dx, dz);
      if (d > E.reach * k + 0.04) continue;
      const bx = p.pos.x - s.x, bz = p.pos.z - s.z;
      if (Math.abs(Math.atan2(bx * fz - bz * fx, bx * fx + bz * fz)) > E.cone * Math.PI / 180) continue;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  o.player.setPawHook(() => {
    if (job) return true;
    const f = pick();
    if (!f) return false;
    job = { id: f.id, t: 0, done: false };
    o.player.eat(f.pos, E.secs);
    return true;
  });
  return {
    /** 물리 한 걸음마다(시험 도구가 걸음을 직접 돌려도 같이) */
    step(dt: number) {
      if (!job) return;
      job.t += dt;
      if (!job.done && job.t >= E.bite * 0.5) o.physics.eat(job.id, Math.max(0.05, 1 - (job.t - E.bite * 0.5) / (E.bite * 0.5))); // 오물오물 작아짐
      if (!job.done && job.t >= E.bite) {
        job.done = true;
        if (o.physics.eat(job.id, 0)) {
          o.player.sfx.tap();
          o.ate(ruleOf(job.id).eat! * (1 + o.stage() * E.perStage), job.id);
        }
      }
      if (job.t >= E.secs) job = null;
    },
    /** 시험용: 지금 F 를 누르면 먹을 것 */
    canEat: () => pick()?.id ?? null,
    get busy() { return !!job; },
  };
}

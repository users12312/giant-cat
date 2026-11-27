// 넘어뜨리기 손맛(RULES.houseMission.topple, 11-23 사장님 '물건이 안 떨어져') — 거실(catHouse)·시장(lab/market/marketPlay) 같이 씀.
// 물리 한 걸음마다(시험 도구가 걸음을 직접 돌려도 같이) step():
//  · 몸으로 밀기: 걷거나 뛰는 고양이 몸 앞이 닿은 작은 물건을 가는 쪽으로 밂 · 못 넘기는 것(큰 가구 포함)은 닿으면 흔들림(말풍선은 catGrow)
//  · 앞발 돕기: 앞발 동작이 시작될 때 겨눈 것이 없으면 ±turn 도 안의 가장 가까운 물건 쪽으로 몸을 돌려 겨눔(동작의 도는 0.22초 안에) →
//    at 프레임까지 진짜로 못 맞혔으면 그 물건(없으면 앞쪽 ±cone)을 대신 침: 고양이에서 먼 쪽 + 위로 = 가장자리 넘어감
// focus() = 지금 앞발로 칠 물건(빛 표시 houseMark 가 크게 보여 줌)
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { HR, catScale } from '../../shared/houseScale';
import type { CatPlayer } from '../catmove/catPlayer';
import type { HousePhysics } from './catPhysics';
import { BOOST } from '../quick/quickBoost';

const TP = RULES.houseMission.topple;

export function createTopple(physics: HousePhysics, player: () => CatPlayer | null) {
  let aimed: object | null = null, aimId: string | null = null;
  function step() {
    const p = player();
    if (!p) return;
    const s = p.state, sw = s.swipe;
    if (s.mode === 'move' && s.speed > 0.05) {
      physics.bump(s.x, s.ground, s.z, s.yaw, s.speed * BOOST.bump, HR.move.half, HR.move.radius, HR.move.height);
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), lk = physics.lockedNear(s.x + fx * HR.move.half, s.ground, s.z + fz * HR.move.half, HR.move.radius + 0.02);
      if (lk) physics.wobble(lk.id, fx, fz);
    }
    if (s.mode !== 'swipe' || !sw || sw.hit) return;
    const k = catScale() / 0.4, ks = Math.sqrt(k) * BOOST.paw, D = Math.PI / 180; // BOOST = 빠른 판 앞발 힘(이야기 판 1)
    const pick = (yaw: number, cone: number) => physics.pawPick(s.x, s.ground, s.z, yaw, HR.move.half, TP.reach * k, TP.down * k, TP.up * k, cone * D);
    if (aimed !== sw) {
      aimed = sw; aimId = sw.target?.id ?? null;
      if (!aimId) {
        const t = pick(sw.yaw0, TP.turn);
        if (t) { aimId = t.id; sw.yaw1 = Math.atan2(t.pos.x - s.x, t.pos.z - s.z); }
      }
    }
    const f = HR.paw.from + s.t * HR.clip.fps * HR.paw.rate;
    if (f < TP.at || f > HR.paw.hit[1] + 6) return;
    const t = (aimId ? physics.byId(aimId) : undefined) ?? pick(s.yaw, TP.cone);
    if (!t) return;
    sw.hit = true;
    const dx = t.pos.x - s.x, dz = t.pos.z - s.z, l = Math.hypot(dx, dz) || 1;
    t.push(new THREE.Vector3(dx / l * TP.push * ks, TP.lift * ks, dz / l * TP.push * ks));
    p.sfx.tap(); p.emitNoise(t.pos, 0.15, 'paw');
  }
  /** 지금 앞발로 칠 물건(서 있고 앞발 칠 수 있을 때, 앞쪽 ±cone 안 가장 가까운 것 · 붙박이 제외) */
  function focus() {
    const p = player();
    if (!p) return null;
    const s = p.state;
    if (!['move', 'stop', 'turn', 'sit', 'loaf'].includes(s.mode)) return null;
    const k = catScale() / 0.4, D = Math.PI / 180;
    const t = physics.pawPick(s.x, s.ground, s.z, s.yaw, HR.move.half, TP.reach * k, TP.down * k, TP.up * k, TP.cone * D);
    return t && !physics.items().find((i) => i.id === t.id)?.locked ? t.id : null;
  }
  return { step, focus };
}

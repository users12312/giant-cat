// 물리 손질 둘(catPhysics.ts 가 걸음마다 부름, 11-26):
//  calmCat  — 키네마틱 고양이 몸이 작은 물건을 받침과 사이에 끼우면 엔진이 물건을 튕겨 날림(1 cm 차이로 날거나 안 날거나) →
//             이번 걸음에 고양이에 닿은 물건은 고양이 빠르기 근처까지만 · 위로는 살짝만(미는 힘은 bump 가 닿아 있는 동안 계속 줌)
//  slideFlat — 납작한 것(접시·컵받침): cannon 마찰이 닿는 점 넷에서 바로 붙잡아 밀어도 꿈쩍 않음 → 받침과 마찰 0 으로 두고(catPhysics flatMat)
//             바닥에 닿아 있는 동안만 여기서 미끄럼 마찰(decel m/s²)을 줌 = 툭 치면 미끄러져 가장자리에서 떨어짐
import * as CANNON from 'cannon-es';
import { catScale } from '../../shared/houseScale';

interface Body { body: CANNON.Body; big?: unknown; broken: boolean; catAt: number; flat?: boolean }

export function calmCat(items: Body[], cat: CANNON.Body, clock: number) {
  const k = Math.sqrt(catScale() / 0.4), cv = Math.hypot(cat.velocity.x, cat.velocity.z), lim = Math.max(0.6 * k, cv * 1.6 + 0.3), up = 0.5 * k;
  for (const it of items) {
    if (it.catAt !== clock || it.big || it.broken) continue;
    const v = it.body.velocity, h = Math.hypot(v.x, v.z), w = it.body.angularVelocity;
    if (h > lim) { v.x *= lim / h; v.z *= lim / h; }
    if (v.y > up) v.y = up;
    if (w.length() > 14) w.scale(14 / w.length(), w);
  }
}

export function slideFlat(items: Body[], dt: number, decel = 2.2) {
  for (const it of items) {
    if (!it.flat || it.broken || it.body.sleepState !== CANNON.Body.AWAKE) continue;
    const v = it.body.velocity;
    if (Math.abs(v.y) > 0.08) continue; // 떨어지는 중
    const h = Math.hypot(v.x, v.z);
    if (h < 1e-4) continue;
    const s = Math.max(0, h - decel * dt) / h;
    v.x *= s; v.z *= s;
    it.body.angularVelocity.y *= 1 - Math.min(1, 3 * dt);
  }
}

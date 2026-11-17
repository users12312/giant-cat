// 꼬리 뺏기 맵 막힘(순수 계산, THREE 없음): 걷는 땅 네모 · 광산 입구 닫음 · 둥근 막힘(건물·나무·분수) · 호수 · 두 고양이 몸.
// 화면(lab/tail/tailGame.ts)과 가상 시합(tools/tail-sim.ts)이 같은 식을 쓴다. 막힘 목록은 화면이 맵을 지을 때 나온 것(mapWorld buildWorld blockers),
// 가상 시합은 그 목록을 적어 둔 lab/tail/blockers.json.
import { WALK, catSpot, pondPush } from '../../shared/mapPoints';
import type { TeamId } from '../../shared/round';
import type { Collide } from '../../shared/tailTag';

export interface Circle { x: number; z: number; r: number }

/** 광산 입구(z -34, x ±4.5) 앞을 막는 선: 이 판에서 광산은 닫힘 */
const MINE_GATE = { halfX: 6, z: -33.2 };

export function makeCollide(blockers: readonly Circle[], catSize: (t: TeamId) => number, extra?: (p: { x: number; z: number }, r: number) => void): Collide {
  return (p, r) => {
    p.x = Math.min(WALK.maxX - r, Math.max(WALK.minX + r, p.x));
    p.z = Math.min(WALK.maxZ - r, Math.max(WALK.minZ + r, p.z));
    if (Math.abs(p.x) < MINE_GATE.halfX && p.z < MINE_GATE.z) p.z = MINE_GATE.z;
    for (const b of blockers) {
      const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), m = b.r + r;
      if (d < m && d > 1e-4) { p.x = b.x + (dx / d) * m; p.z = b.z + (dz / d) * m; }
    }
    for (const t of [0, 1] as TeamId[]) {
      const b = catSpot(t, catSize(t)).body, dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), m = b.r + r;
      if (d < m && d > 1e-4) { p.x = b.x + (dx / d) * m; p.z = b.z + (dz / d) * m; }
    }
    pondPush(p, r * 0.5);
    extra?.(p, r);
  };
}

/** hand = 정면 막힘에서 비켜 갈 쪽(팀 1 은 -1 → 거울 맵에서 두 팀이 똑같이 움직임). 점 p 에서 (dx,dz) 쪽으로 look m 안에 막힘이 있으면 비켜 갈 옆 방향(왼쪽 +1 / 오른쪽 -1 가중)을 더한 새 방향. 막힘이 없으면 그대로 */
export function steerAround(blockers: readonly Circle[], x: number, z: number, dx: number, dz: number, look = 3.5, hand: 1 | -1 = 1): { x: number; z: number } {
  const l = Math.hypot(dx, dz);
  if (l < 1e-4) return { x: 0, z: 0 };
  const ux = dx / l, uz = dz / l;
  let ax = 0, az = 0;
  for (const b of blockers) {
    const bx = b.x - x, bz = b.z - z, along = bx * ux + bz * uz;
    if (along < -0.5 || along > look + b.r) continue;
    const side = bx * uz - bz * ux, clear = b.r + 0.7; // 옆 거리: 옆 방향 n = (uz, -ux) 쪽이 +
    if (Math.abs(side) > clear) continue;
    const push = (1 - Math.abs(side) / clear) * (1 - Math.max(0, along) / (look + b.r)) * 2.2;
    const s = Math.abs(side) < 0.2 ? -hand : side >= 0 ? -1 : 1; // 막힘 반대쪽 옆으로(정면이면 hand 쪽: 두 팀이 거울처럼 같게)
    ax += uz * s * push; az += -ux * s * push;
  }
  return { x: ux + ax, z: uz + az };
}

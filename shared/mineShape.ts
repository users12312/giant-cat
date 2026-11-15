// 광산 모양 표(광산 로컬 좌표, m). 입구 = 원점, +z = 바깥(마을 쪽), 굴은 -z 로 뻗는다(세계 북쪽).
// 이 표 하나를 화면(src/world/mine: 돔·바닥·막힘·광석 자리)과 서버(shared/mapPoints.ts zoneOf·orePos)·AI·가상 시합이 같이 쓴다.
// 한 맵 계획 2단계(docs/한맵-계획.md 5장): 방 3개를 갱도 축 위에 한 줄로. 깊은 방일수록 좋은 광석, 대신 멀다.
// 걷는 범위 = 방은 원, 갱도·통로는 캡슐(선분 + 반지름). 보이는 벽보다 조금 안쪽(WALK_IN)이 걷는 끝이다.

export type OreType = 'stone' | 'copper' | 'gold' | 'diamond';

/** 방 하나: 가운데 (0, z), 보이는 벽 반지름 r */
export interface MineRoom { z: number; r: number }
/** 방 1(돌·구리) · 방 2(금) · 방 3(다이아). 순서 = 입구에서 가까운 순 */
export const MINE_ROOMS: readonly MineRoom[] = [{ z: -46, r: 11 }, { z: -72, r: 11 }, { z: -98, r: 11 }];
/** 입구 갱도: 반폭 hw, 입구 선 door(이 z 보다 +z 면 바깥) */
export const MINE_TUNNEL = { hw: 4.5, door: 0.6 } as const;
/** 방 사이 통로 반폭(폭 6) */
export const MINE_GAP_HW = 3;
/** 보이는 벽 → 걷는 끝까지 들어온 거리(갱도·통로는 매끈한 벽, 방은 울퉁불퉁 + 벽 밑 바위) */
export const WALK_IN = { tube: 0.25, room: 0.8 } as const;
/** 서버가 보는 여유(m): 폰은 몸 반지름(0.5)만큼 더 안쪽에서 멈추므로 이만큼 벗어나도 거절하지 않는다 */
export const MINE_SLACK = 0.3;

/** 캡슐(a → b 선분에서 r 안). a = b 이면 원 */
export interface Cap { ax: number; az: number; bx: number; bz: number; r: number }

/** 걷는 범위 표: 입구 갱도 캡슐 + 방 사이 통로 캡슐 + 방 원 */
export const MINE_WALK: readonly Cap[] = (() => {
  const R = MINE_ROOMS, out: Cap[] = [];
  out.push({ ax: 0, az: MINE_TUNNEL.door, bx: 0, bz: R[0].z, r: MINE_TUNNEL.hw - WALK_IN.tube });
  for (let i = 0; i + 1 < R.length; i++) out.push({ ax: 0, az: R[i].z, bx: 0, bz: R[i + 1].z, r: MINE_GAP_HW - WALK_IN.tube });
  for (const m of R) out.push({ ax: 0, az: m.z, bx: 0, bz: m.z, r: m.r - WALK_IN.room });
  return out;
})();

/** 점 (x,z) 에서 캡슐 c 의 가운데 선까지 가장 가까운 점을 out 에 넣고 그 거리를 돌려준다 */
function capNear(c: Cap, x: number, z: number, out: { x: number; z: number }): number {
  const ex = c.bx - c.ax, ez = c.bz - c.az, l2 = ex * ex + ez * ez;
  const t = l2 > 0 ? Math.min(1, Math.max(0, ((x - c.ax) * ex + (z - c.az) * ez) / l2)) : 0;
  out.x = c.ax + ex * t; out.z = c.az + ez * t;
  return Math.hypot(x - out.x, z - out.z);
}

const _q = { x: 0, z: 0 };
/** 깊이 = 걷는 끝까지 남은 거리(안쪽 +, 바깥 -). 여러 모양 중 가장 깊은 값 */
export function shapeDepth(list: readonly Cap[], x: number, z: number): number {
  let best = -1e9;
  for (const c of list) { const d = c.r - capNear(c, x, z, _q); if (d > best) best = d; }
  return best;
}
/** 광산 로컬 (x,z) 의 걷는 깊이(MINE_WALK 기준) */
export const mineDepth = (x: number, z: number) => shapeDepth(MINE_WALK, x, z);

/**
 * 몸(반지름 body)이 걷는 범위 밖으로 나가지 않게 p 를 민다(광산 로컬, p 를 고침). 움직였으면 true.
 * 가장 깊이 들어와 있는 모양의 가운데 선 쪽으로 당긴다(여러 모양의 합이라 이음매에서도 안쪽으로).
 */
export function mineClamp(p: { x: number; z: number }, body = 0.5): boolean {
  let best = -1e9, bc: Cap | null = null;
  const nx = { x: 0, z: 0 };
  for (const c of MINE_WALK) {
    const d = c.r - capNear(c, p.x, p.z, _q);
    if (d > best) { best = d; bc = c; nx.x = _q.x; nx.z = _q.z; }
  }
  if (!bc || best >= body) return false;
  const lim = bc.r - body, dx = p.x - nx.x, dz = p.z - nx.z, d = Math.hypot(dx, dz);
  if (d < 1e-6) return false;
  p.x = nx.x + (dx / d) * lim; p.z = nx.z + (dz / d) * lim;
  return true;
}

// ───────── 광석 표(36개 = 돌 10 · 구리 10 · 금 10 · 다이아 6)
// 방 1: 돌 8 · 구리 6 / 방 2: 돌 2 · 구리 4 · 금 6 / 방 3: 금 4 · 다이아 6.
// +x 쪽 반만 적고 바로 뒤에 -x 거울을 붙인다(두 팀 입구가 같으니 좋은 광석이 한쪽에 몰리지 않게).
// w = 벽 쪽(방 가운데에서 각도 deg, 0 = 입구 쪽 +z · 180 = 안쪽 -z, 반지름 = r × WALL_F) / f = 바닥(방 가운데 기준 x, dz)
// 통로 구멍(입구 쪽 0°±25°, 안쪽 180°±16°)과 가운데 길(|x| < 3)을 막지 않고, 광석끼리 2.5m 넘게 떨어지게 골랐다.
const WALL_F = 0.78;
type HalfOre = [room: number, kind: 'w' | 'f', a: number, b: number, type: OreType];
const HALF_ORES: HalfOre[] = [
  // 방 1(돌·구리): 입구 쪽 돌, 안쪽 구리
  [0, 'w', 45, 0, 'stone'], [0, 'w', 67, 0, 'stone'], [0, 'w', 89, 0, 'stone'], [0, 'w', 111, 0, 'copper'], [0, 'w', 133, 0, 'copper'],
  [0, 'f', 3.6, 2, 'stone'], [0, 'f', 3.6, -5, 'copper'],
  // 방 2(금): 입구 쪽 돌·구리, 안쪽 금
  [1, 'w', 45, 0, 'stone'], [1, 'w', 68, 0, 'copper'], [1, 'w', 91, 0, 'copper'], [1, 'w', 114, 0, 'gold'], [1, 'w', 137, 0, 'gold'],
  [1, 'f', 3.6, 0, 'gold'],
  // 방 3(다이아): 입구 쪽 금, 안쪽 다이아(막다른 방이라 뒷벽까지 둘러 있음)
  [2, 'w', 50, 0, 'gold'], [2, 'w', 78, 0, 'gold'], [2, 'w', 106, 0, 'diamond'], [2, 'w', 134, 0, 'diamond'], [2, 'w', 162, 0, 'diamond'],
];

/** 광석 하나(광산 로컬). room = MINE_ROOMS 번호 */
export interface MineOre { type: OreType; room: number; x: number; z: number }
/** 광석 표. 번호 = 폰이 보내는 hit 의 i(서버·화면·AI 가 같은 순서) */
export const MINE_ORES: readonly MineOre[] = (() => {
  const out: MineOre[] = [];
  const r2 = (v: number) => Math.round(v * 100) / 100;
  for (const [room, kind, a, b, type] of HALF_ORES) {
    const m = MINE_ROOMS[room];
    let x: number, z: number;
    if (kind === 'w') { const th = (a * Math.PI) / 180, rr = m.r * WALL_F; x = rr * Math.sin(th); z = m.z + rr * Math.cos(th); } else { x = a; z = m.z + b; }
    out.push({ type, room, x: r2(x), z: r2(z) }, { type, room, x: r2(-x), z: r2(z) });
  }
  return out;
})();

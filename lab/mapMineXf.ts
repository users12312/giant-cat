// 광산 로컬 ↔ 세계 좌표 변환(순수 계산, 화면 없이도 돈다). lab/mapMine.ts 와 tools/dump-ores.ts 가 같은 식을 쓴다.
// 광산 로컬: 입구 = 원점, +z = 바깥. 맵에서는 y축으로 90도 돌려 놓는다.
export const MINE_ROT = Math.PI / 2;
const C = Math.cos(MINE_ROT), S = Math.sin(MINE_ROT);

export interface XZ { x: number; z: number }

/** 세계 (x, z) → 광산 로컬. (ox, oz) = 입구의 세계 자리 */
export function mineToLocal(ox: number, oz: number, x: number, z: number, out: XZ = { x: 0, z: 0 }): XZ {
  const dx = x - ox, dz = z - oz;
  out.x = dx * C - dz * S; out.z = dx * S + dz * C;
  return out;
}

/** 광산 로컬 (lx, lz) → 세계 */
export function mineToWorld(ox: number, oz: number, lx: number, lz: number, out: XZ = { x: 0, z: 0 }): XZ {
  out.x = ox + lx * C + lz * S; out.z = oz - lx * S + lz * C;
  return out;
}

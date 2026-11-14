// 광산 로컬 ↔ 세계 좌표 변환(순수 계산, 화면 없이도 돈다). lab/mapMine.ts 와 tools/dump-ores.ts 가 같은 식을 쓴다.
// 광산 로컬: 입구 = 원점, +z = 바깥. 한 맵 대결(11-14): 입구는 걷는 땅 북쪽 (0,-34), 남쪽을 봄 → 회전 0(로컬 = 세계 - 입구).
// 예전 배치(서쪽 입구 (-30.8,17.6), π/2)에서 바뀜. 자리·회전 값은 shared/mapPoints.ts MINE 한 곳(서버도 같은 값).
import { MINE } from '../shared/mapPoints';

export const MINE_ROT = MINE.rot;
/** 광산 입구의 세계 자리(lab/mapWorld.ts 의 MAP.mine 도 이 값을 쓰면 서버 광석 좌표와 어긋나지 않는다) */
export const MINE_DOOR: Readonly<{ x: number; z: number }> = MINE.door;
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

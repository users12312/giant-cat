// 게임 숫자는 전부 여기 한 곳에만 둔다. (계획.md 6장)
export const RULES = {
  planet: {
    radius: 30, // 행성 반지름(게임 단위)
  },
  miner: {
    height: 0.35, // 개미만 한 광부 키
    walkSpeed: 2.2, // 초당 이동 거리
  },
  cat: {
    baseLength: 9, // 처음 고양이 몸길이
  },
  mining: {
    stonesPerHit: 1,
    guaranteedFirstHits: 3,
    maxHitsPerSec: 4,
    gemChance: 0.05,
    gemValue: 10,
  },
  exchange: { food: 3, churu: 30, rareChuru: 150 },
  weight: { food: 1, churu: 12, rareChuru: 60 },
  digestPerHour: 0.01,
  room: { capacity: 50 },
} as const;

/** 몸집 배율: 2^log10(1 + 몸무게/1000) → 1만 2배, 10만 4배, 100만 8배, 1000만 16배 */
export function catScale(weight: number): number {
  return Math.pow(2, Math.log10(1 + Math.max(0, weight) / 1000));
}

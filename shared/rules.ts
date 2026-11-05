// 게임 숫자는 전부 여기 한 곳에만 둔다. (계획.md 6장)
export const RULES = {
  planet: {
    radius: 30, // 행성 반지름(게임 단위)
  },
  miner: {
    height: 0.35, // 개미만 한 광부 키
    walkSpeed: 2.2, // 초당 이동 거리
    runMultiplier: 1.6, // Shift 달리기 배율
    bodyRadius: 0.15, // 부딪힘 계산용 몸 반지름
    reach: 2.2, // 바위·교환소에서 이 거리 안이면 캐기·교환 버튼이 뜬다
  },
  cat: {
    baseLength: 0.6, // 처음 고양이 몸길이(사람만 한 크기, 광부 키의 1.7배). 자라면 catScale 배율
    feedReach: 0.9, // 고양이 몸(발자국) 가장자리에서 이 거리(+몸길이 0.5배) 안이어야 밥을 줄 수 있다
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

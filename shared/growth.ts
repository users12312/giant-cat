/**
 * 거대 고양이의 성장 규칙
 * - 모든 플레이어가 하나의 고양이를 먹인다
 * - 질량(M)은 소비한 음식의 총합으로 증가
 * - 크기(S) = (M/M0)^(1/3)로 계산
 * - 더 큰 고양이는 더 많은 열량을 소모
 *
 * 2026-11-06 개정(docs/거대화-설계.md): 마지막은 '하늘 뚫기'(150배).
 * 크기는 기준점(ANCHORS) 사이를 로그로 잇는다(구간마다 거듭제곱). 3배까지는 예전 세제곱근과 같다.
 * 1인당 하루 먹이 약 100 가정: 50명 ≈ 3배 · 300명 ≈ 12배(왕냥) · 1,000명 ≈ 40배 · 3,000명 ≈ 150배(하늘)
 * 시간당 소모(대사량): 크기 1배 ≈ 6 · 5배 ≈ 236 · 12배 ≈ 1,695
 *
 * 단계(stageSizes)는 계산용 하한값이며, 실제 모델 교체 시점(아기·청년·통통·왕냥)은
 * docs/기록/계획-v2.md 12장 기준으로 나중에 맞춘다.
 */

export const GROWTH = {
  M0: 100,
  foodValue: {
    food: 1,
    churu: 12,
    rareChuru: 60,
  },
  burn: {
    b: 0.2,
    exponent: 0.75,
  },
  // 아기 · 청년 · 통통 · 통통(최대) · 왕냥 · 거대냥(산보다 큼) · 하늘냥(구름 뚫음, 마지막)
  stageSizes: [1, 1.5, 3, 6, 12, 40, 150] as const,
  /** [먹은 양 M, 크기 S] 기준점. 마지막 점이 최대 크기 */
  anchors: [[100, 1], [2700, 3], [30000, 12], [100000, 40], [300000, 150]] as const,
  // 청년냥 모델의 모양 키 값 (src/cat/stages.ts 가 크기에 따라 섞는다)
  shape: {
    babyThin: 0.6, // 1배(아기)일 때 thin 키 값. 청년 크기(stageSizes[1])에서 0
  },
} as const;

export interface CatGrowthState {
  /** 현재 질량 */
  mass: number;
  /** 도달한 최고 단계 인덱스 */
  stageIndex: number;
}

/**
 * 질량에서 크기 계산
 * S = (M / M0)^(1/3)
 */
export function sizeFromMass(mass: number): number {
  const A = GROWTH.anchors;
  if (mass <= A[0][0]) return Math.pow(mass / GROWTH.M0, 1 / 3);
  for (let i = 1; i < A.length; i++) {
    const [m0, s0] = A[i - 1], [m1, s1] = A[i];
    if (mass <= m1) return s0 * Math.pow(s1 / s0, Math.log(mass / m0) / Math.log(m1 / m0));
  }
  return A[A.length - 1][1]; // 하늘 뚫기에서 멈춤
}

/** 크기에서 질량 계산 (sizeFromMass 의 역함수) */
export function massFromSize(size: number): number {
  const A = GROWTH.anchors;
  if (size <= A[0][1]) return GROWTH.M0 * Math.pow(size, 3);
  for (let i = 1; i < A.length; i++) {
    const [m0, s0] = A[i - 1], [m1, s1] = A[i];
    if (size <= s1 + 1e-9) return m0 * Math.pow(m1 / m0, Math.log(size / s0) / Math.log(s1 / s0));
  }
  return A[A.length - 1][0];
}

/**
 * 새 한 바퀴 시제품(?loop=2, shared/rules.ts loop2)의 성장식. 위 옛 식(온라인)은 그대로 둔다.
 * 판 안에서 1배 → top 배까지 지수로: size = top ^ ((fed / full) ^ gamma). full 을 넘으면 top 에서 멈춤.
 * (보관 stash "12배 이상을 판 안에서" 의 식 S = 150^(먹은 양/fullFood) 에 gamma 를 더함: gamma < 1 이면 앞쪽 먹이가 더 크게 보임)
 */
export function expGrowSize(fed: number, top: number, full: number, gamma: number): number {
  const x = Math.min(1, Math.max(0, fed / Math.max(1e-6, full)));
  return Math.pow(top, Math.pow(x, gamma));
}

/** expGrowSize 의 거꾸로: 크기 size 가 되려면 먹여야 하는 양(시험 주소 ?size= 용) */
export function expGrowFed(size: number, top: number, full: number, gamma: number): number {
  if (size <= 1) return 0;
  return full * Math.pow(Math.min(1, Math.log(size) / Math.log(top)), 1 / gamma);
}

/** 주어진 크기에 도달하기 위해 필요한 누적 음식량 */
export function foodNeededForSize(size: number): number {
  return massFromSize(size) - GROWTH.M0;
}

/**
 * 주어진 질량에서 시간당 소모 열량
 * burn = b * M^exponent
 */
export function burnPerHour(mass: number): number {
  return GROWTH.burn.b * Math.pow(mass, GROWTH.burn.exponent);
}

/**
 * 주어진 크기에 해당하는 가장 높은 단계 인덱스
 * stageSizes[i] <= size < stageSizes[i+1]인 i를 반환
 */
export function stageOfSize(size: number): number {
  for (let i = GROWTH.stageSizes.length - 1; i >= 0; i--) {
    // 세제곱근 계산 오차(12 → 11.999999999999998)로 단계를 놓치지 않게 아주 작은 여유를 둔다
    if (size + 1e-9 >= GROWTH.stageSizes[i]) {
      return i;
    }
  }
  return 0;
}

/**
 * 현재 상태에서 실제 크기
 * 질량에 기반한 크기와 단계의 최소 크기 중 큰 값
 */
export function currentSize(state: CatGrowthState): number {
  const sizeFromCurrentMass = sizeFromMass(state.mass);
  const stageMinSize = GROWTH.stageSizes[state.stageIndex];
  return Math.max(sizeFromCurrentMass, stageMinSize);
}

/**
 * 새로운 성장 상태 생성
 * 초기값: 질량 M0, 단계 0
 */
export function newGrowthState(): CatGrowthState {
  return {
    mass: GROWTH.M0,
    stageIndex: 0,
  };
}

/**
 * 음식 적용
 * 새로운 상태를 반환 (불변성)
 * 더 높은 단계에 도달하면 stageIndex 업데이트
 */
export function applyFood(
  state: CatGrowthState,
  foodUnits: number
): CatGrowthState {
  const newMass = state.mass + foodUnits;
  const newSize = sizeFromMass(newMass);
  const newStage = stageOfSize(newSize);
  const finalStageIndex = Math.max(state.stageIndex, newStage);

  return {
    mass: newMass,
    stageIndex: finalStageIndex,
  };
}

/**
 * 시간 경과 적용
 * 새로운 상태를 반환 (불변성)
 * 질량은 stageIndex의 최소값 이하로 떨어지지 않으며, M0 이상 유지
 */
export function applyTime(
  state: CatGrowthState,
  seconds: number
): CatGrowthState {
  const burnedMass = burnPerHour(state.mass) * (seconds / 3600);
  const newMass = state.mass - burnedMass;

  const stageFloor = massFromSize(GROWTH.stageSizes[state.stageIndex]);
  const finalMass = Math.max(newMass, stageFloor, GROWTH.M0);

  return {
    mass: finalMass,
    stageIndex: state.stageIndex,
  };
}

/**
 * 음식 1단위 추가 시 상대적 길이 증가율 (%)
 * 100 * (sizeFromMass(mass+1) / sizeFromMass(mass) - 1)
 */
export function gainPerFoodPercent(state: CatGrowthState): number {
  const currentSize = sizeFromMass(state.mass);
  const nextSize = sizeFromMass(state.mass + 1);
  return 100 * (nextSize / currentSize - 1);
}

/**
 * 다음 단계에 도달하기 위해 필요한 음식량
 * 현재 단계가 마지막이면 null 반환
 */
export function feedsToNextStage(
  state: CatGrowthState
): number | null {
  if (state.stageIndex >= GROWTH.stageSizes.length - 1) {
    return null;
  }

  const nextStageSize = GROWTH.stageSizes[state.stageIndex + 1];
  const foodForNextStage = foodNeededForSize(nextStageSize);
  const foodToNextStage = Math.max(0, foodForNextStage - (state.mass - GROWTH.M0));

  return foodToNextStage;
}

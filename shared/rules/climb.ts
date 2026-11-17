// RULES.climb 묶음: 거대 고양이 오르기(docs/오르기-설계.md). 쓰는 곳은 RULES.climb.* 로 읽는다. 길이 m · 시간 초
// 지금은 0단계(눈 시험 lab/climb.html)에 쓰는 값만. 발판·점프·층 숫자는 1단계에서 여기에 더한다.
export const CLIMB_RULES = {
  catSize: 40, // 오르는 고양이 크기(배). 몸길이 = rules.town.catLength × 이 값(설계 2장: 40~55배)
  camMin: 5, // 카메라가 고양이 털에서 떨어지는 최소 거리(설계 3장 "카메라 최소 5m")
  // 털 무늬 겹치기(src/cat/furDetail.ts): 작은 털결 그림을 몸에 곱함. tile = 그림 한 장이 덮는 길이(m, 큰 결·잔 결 두 겹) ·
  // near~far = 카메라에서 이 거리 사이에 서서히 사라짐(멀리는 원래 그대로) · color = 밝기 흔들림 세기 · bump = 요철 세기
  fur: { tile: [2.4, 0.8] as readonly [number, number], near: 9, far: 26, color: 0.45, bump: 1.0 },
} as const;

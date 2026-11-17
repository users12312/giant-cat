// RULES.climb 묶음: 거대 고양이 오르기(docs/오르기-설계.md). 쓰는 곳은 RULES.climb.* 로 읽는다. 길이 m · 시간 초 · 속도 m/초
// 조종 계산 shared/climbMove.ts · 코스 shared/climbCourse.ts · 화면 lab/climb/ · 가상 시험 tools/climb-sim.ts
export const CLIMB_RULES = {
  catSize: 46, // 오르는 고양이 크기(배). 몸길이 = rules.town.catLength × 이 값(설계 2장: 40~55배). 46배 = 발끝~귀끝 약 58m
  camMin: 5, // 카메라가 고양이 털에서 떨어지는 최소 거리(설계 3장 "카메라 최소 5m")
  // 털 무늬 겹치기(src/cat/furDetail.ts): 작은 털결 그림을 몸에 곱함. tile = 그림 한 장이 덮는 길이(m, 큰 결·잔 결 두 겹) ·
  // near~far = 카메라에서 이 거리 사이에 서서히 사라짐(멀리는 원래 그대로) · color = 밝기 흔들림 세기 · bump = 요철 세기
  fur: { tile: [2.4, 0.8] as readonly [number, number], near: 9, far: 26, color: 0.45, bump: 1.0 },

  // ── 조종(shared/climbMove.ts). 몸 = 세운 캡슐(반지름 r, 키 h). 물리는 1/60초 고정 + 한 번에 sub 번 쪼개 검사(얇은 발판 뚫림 막기)
  move: {
    r: 0.42, h: 1.4, hz: 60, sub: 2,
    speed: 6.2, // 걷는 최고 속도
    accel: 42, decel: 46, // 땅에서 빨라짐·멈춤
    airAccel: 20, airDecel: 9, // 공중 조종(손을 떼면 천천히 줄어듦)
    gravity: 32, fallMul: 1.3, maxFall: 30, // 내려올 때는 중력 ×fallMul(통통하고 빠른 착지)
    jumpV: 12.4, // 꾹 누르면 최고 높이 = jumpV² / (2 × gravity) ≈ 2.4m
    jumpCut: 0.42, // 올라가는 중에 단추를 떼면 위 속도 × 이 값(짧게 누르면 낮게 ≈ 0.9m)
    coyote: 0.12, // 발판 끝에서 떨어진 뒤에도 이만큼은 점프됨
    buffer: 0.12, // 땅에 닿기 전에 누른 점프를 이만큼 기억
    ledge: 0.25, // 모서리 봐주기: 내려앉을 때 발판 반지름 + 이만큼까지 닿은 것으로
    stepUp: 0.35, // 걷다가 이 높이 이하 턱은 저절로 올라섬
    walkSlope: 0.72, // 몸(캡슐) 겉면 기울기 cos 가 이 값 넘으면 서 있을 수 있음(등·머리 꼭대기만 walk 표시된 곳)
    slide: 9, // 서 있을 수 없는 털 비탈에서 미끄러지는 가속
  },

  // ── 코스(shared/climbCourse.ts)
  course: {
    fallBelow: 2.6, // 마지막 깃발 발판보다 이만큼 아래로 떨어지면 깃발로 돌려보냄(잃는 것 상한)
    rescueT: 0.55, // 돌려보내는 동안(휘익 → 뿅)
    firstBounce: 9.5, // 처음 떨어질 때 한 번: 푹신한 털 방석이 이 속도로 튕겨 줌
    swingT: 3.4, // 그네 발판(수염·귀털) 한 번 왕복 시간
  },

  // ── 몸 털기(층 경계의 쉬는 발판 근처만, 화면 흔들림 0)
  shake: {
    warn: 2.5, // 예고(귀 눕힘·"!"·소리) 뒤 털기 시작
    len: 1.6, // 털기 길이. 이 동안 [꼭 잡기](PC Shift)를 누르고 있지 않으면 튕겨 나감
    every: [11, 15] as readonly [number, number], // 구역 안에 있는 동안 다음 털기까지(초, 이 사이에서)
    firstDelay: 3.5, // 구역에 처음 들어온 뒤 첫 예고까지
    knock: 6.5, // 튕겨 나가는 옆 속도
    knockUp: 5.5, // 튕겨 나가는 위 속도
    wobble: 0.22, // 털 때 발판이 떨리는 크기(m)
  },

  // ── 카메라(사용자만 돌림, 스스로 안 돎, 흔들림 0)
  cam: {
    dist: 9, distFar: 12.5, // 기본 거리 · 4~5층(얼굴 근처)은 더 멀리
    zoomMin: 5, zoomMax: 18,
    pitch: 0.32, pitchMin: -0.55, pitchMax: 1.2,
    follow: 6, // 높이 따라가기 부드러움(클수록 빨리)
    pad: 1.2, // 고양이 몸(캡슐)에서 카메라가 떨어지는 여유
    padFace: 3.2, // 머리(얼굴)에서는 더 멀리
  },

  // ── 보상(src/ui/rewardStore.ts recordClimb). 층에 처음 닿을 때(2~5층) · 귀끝 처음 · 그 뒤 귀끝마다(하루 한 번)
  reward: { layer: [0, 8, 12, 16, 20] as readonly number[], top: 40, topAgain: 10 },
  // 층 이름은 광장과 같은 RULES.hub.layerNames(마을·지붕·구름·하늘·우주)
} as const;

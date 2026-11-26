// RULES.marketEnding: 시장 끝(엔딩) 숫자 — 이김 엔딩(지붕 위 → 꿈) · 실패 엔딩 2개(이동장·낮잠) · 등급 S~C · 도장. 길이 m · 시간 초 · 각도 도.
// 쓰는 곳: lab/market/endWin.ts(지붕 위 연출) · endDream.ts(거실 꿈 장면) · endFail.ts(이동장·낮잠) · marketCard.ts(등급) · src/ui/stamps.ts(도장).
// 좌표는 three(시장: x 동 · z 남, 거실: 소파 앉는 면 x -0.65~1.35 · z 1.43~2.03 · 높이 0.42).

export const MARKET_ENDING_RULES = {
  /** 시장에서 상인에게 이만큼 잡히면 이동장 엔딩 */
  catchMax: 3,
  // 등급: 점수 = 말썽 게이지(0~1) × mischief + 빅캣 와장창(bigFull 개면 가득) × big + 남은 시간 몫 × time(이김만) − 잡힌 횟수 × caught
  //  S·A·B 이상이면 그 등급, 아니면 C. 실패 엔딩은 failMax 까지만(추정 값 — 첫 판들 뒤 맞춤)
  grade: { mischief: 40, big: 30, bigFull: 120, time: 30, caught: 10, S: 80, A: 62, B: 45, failMax: 'B' as 'B' | 'C' },
  /** 도장 '빅캣 와장창' 기준(부순 조각 수) */
  bigStamp: 60,
  // 이김 엔딩(marketEnd 의 솟기 뒤, endWin.ts): 시간은 끝 장면 시작부터 잰 초
  win: {
    hopAt: 2.6, hop: 0.9, hopUp: 1.4, // 솟은 뒤 천창 옆 지붕으로 폴짝(초 · 걸리는 초 · 위로 m)
    spot: [18.4, -9.6, 180] as readonly [number, number, number], roofY: 6.02, // 지붕 위 자리(광장 천창 상자 동쪽 판, x 16.6~20) · 바라보는 쪽(도, 180 = 북)
    orbit: 6, orbitR: 9.5, orbitUp: 2.6, look: 1.3, // 카메라 한 바퀴(초 · 고양이에서 m · 보는 점보다 위 m · 보는 점 = 발 위 m)
    crowd: 2.6, // 천창 구멍으로 내려다본 시장 사람들(초)
    crowdAt: [[11.9, -10.6, 60], [13.6, -8.2, 150], [15.0, -10.9, -70]] as readonly (readonly [number, number, number])[], // 사람 자리 x, z, 바라보는 쪽(도)
    // 내려다보기 카메라(2차): 가까운 상인 하나(crowdAt 번호 hero) 얼굴 앞 front m · 높이 up m(구멍 속, 유리 밑) → 컷 동안 drop m 내려옴 · 보는 점 = 상인 발 위 head m
    //  시야(도, 가로 · 세로 화면) · 상인이 렌즈를 올려다보며 뒤로 젖히는 각(도)
    crowdShot: { hero: 1, front: 2.0, up: 5.7, drop: 0.2, head: 1.45, fov: [24, 30] as readonly number[], lean: 18 },
    side: { dist: [8.2, 6.4] as readonly number[], up: 2.0, yaw: 70 }, // 하품·눕기 동안 옆 카메라(멀리 → 가까이 · 위 m · 고양이 앞에서 돈 각)
    yawn: 2.0, lie: 1.5, curl: 1.2, rest: 1.4, // 하품 · 엎드리기 · 몸 말기(식빵 → 잠) · 잠든 채 머묾(초)
    dusk: 0.5, fade: 2.2, // 어두워짐: 밝기를 이 몫까지 천천히 · 화면 어두워지는 초
  },
  // 거실 꿈(endDream.ts): 어둠 뒤 wait 초 안에 못 띄우면 결과 카드로 · 밝기 몫 · 컷 길이(초) · '꿈이었을까?' 는 마지막 컷 caption 초 뒤
  //  결과 카드는 컷 3 이 끝난 뒤에만(그때 글은 카드와 안 겹치는 자리로 옮김)
  dream: {
    wait: 7, exposure: 0.62, fadeIn: 0.9, shots: [3.8, 3.8, 4.6] as readonly number[], caption: 0.6,
    cat: [0.12, 0.425, 1.72, 200] as readonly number[], // 소파 위 아기 고양이 자리 x, y, z, 바라보는 쪽(도)
    seat: 0.42, // 소파 앉는 면 높이(담요 가장자리가 닿는 곳)
    pot: [-0.35, 0.012, 0.85] as readonly number[], // 깨진 화분(러그 위, 소파 앞 왼쪽 — 컷 3 에서 앞쪽 작게, 아빠 길과 반대쪽)
    // 아빠: from(컷 1 화면 오른쪽 밖) → to(소파 앞, 고양이 오른쪽)에서 쭈그려 덮음 → exit(컷 3 화면 오른쪽 밖)로 나감 (x, z) · 빠르기 m/s · 허리 숙임(도)
    //  face = 덮을 때 바라보는 쪽(도, 0 = 소파 +z) · 아래 시간은 걸어 도착한 뒤 초: 쭈그림 · 덮기 시작 · 다 덮음 · 일어섬 · 한숨 · 나가기
    dad: { from: [1.45, 0.75] as readonly number[], to: [0.5, 1.15] as readonly number[], exit: [2.4, 0.9] as readonly number[], speed: 0.62, lean: 38, face: -30,
      crouch: 0.35, cover: 0.95, covered: 3.4, stand: 3.9, sigh: 4.3, leave: 5.2 },
    // 담요: 잠든 고양이 몸(머리 빼고)을 재어 덮음 — 몸 둘레 밖으로 skirt m 더 나와 소파 면으로 처짐 · 천 두께 thick · 매끈함(굴리는 공 반지름 ball) · 주름 folds
    //  w·d = 손에 들려 있을 때 펼친 크기(m)
    blanket: { w: 0.34, d: 0.28, color: '#efc9b4', skirt: 0.05, thick: 0.008, ball: 0.032, folds: 0.006 },
    // 컷 카메라(고양이 자리에서 m): pos·look · span = 보는 점 거리에서 화면 가로에 담을 폭(m) · 세로 화면은 back 배 뒤로, spanTall 폭 · push = 컷 동안 다가가는 몫
    //  컷 1 = 소파 정면 약간 위(눈높이 약 1.08 m, 고양이에서 약 1.65 m) · 컷 3 = 넓게(소파·고양이·앞쪽 화분)
    cut1: { pos: [0.05, 0.655, -1.55] as readonly number[], look: [0.06, 0.075, 0] as readonly number[], span: 1.2, back: 1.2, spanTall: 0.8, push: 0.05 },
    // 컷 2 = 얼굴·담요 가까이: 머리 쪽(소파 앞으로 섞음)에서 dist m · 위 up m · 옆으로 side 도
    cut2: { dist: 0.62, up: 0.3, side: -22, span: 0.62, back: 1.4, spanTall: 0.56, push: 0.06 },
    cut3: { pos: [-0.67, 0.925, -2.67] as readonly number[], look: [-0.12, -0.005, -0.37] as readonly number[], span: 2.9, back: 1.25, spanTall: 1.5, push: 0.04 },
  },
  // 실패 엔딩(endFail.ts)
  carrier: { size: [0.5, 0.46, 0.72] as readonly number[], color: '#9cc6bb', push: [0.3, 1.9] as readonly number[], close: [1.9, 2.4] as readonly number[], card: 3.8 },
  nap: { yawn: 2.0, lie: 1.5, curl: 1.2, card: 6.0, dusk: 0.6, push: 0.3 }, // 낮잠: 카메라를 고양이 쪽으로 이 몫만큼 다가감
} as const;

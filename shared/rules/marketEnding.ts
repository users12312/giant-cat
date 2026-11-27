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
  /** 도장 저장(localStorage) 상한: 글자 수 · 배열 길이 — 넘거나 깨지면 지우고 빈 도장판으로(보안 점검 r3) */
  stampStore: { maxChars: 8192, maxItems: 100 },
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
    wait: 7, exposure: 0.62, fadeIn: 0.9, shots: [4.6, 4.0, 4.6] as readonly number[], caption: 0.6, // 컷 1 안에 다 덮고 손을 뗌(컷 2 엔 팔이 안 들어옴 · 11-27)
    cat: [0.12, 0.425, 1.72, 200] as readonly number[], // 소파 위 아기 고양이 자리 x, y, z, 바라보는 쪽(도)
    seat: 0.42, // 소파 앉는 면 높이(담요 가장자리가 닿는 곳)
    pot: [-0.1, 0.012, 1.15] as readonly number[], // 깨진 화분(러그 위, 소파 바로 앞 고양이 왼쪽 — 컷 3 앞쪽 가장자리, 아빠 길과 반대쪽 · 11-27 소파 쪽으로 당김)
    // 아빠: from(컷 1 화면 오른쪽 밖) → to(소파 앞, 고양이 오른쪽)에서 쭈그려 덮음 → exit(컷 3 화면 오른쪽 밖)로 나감 (x, z) · 빠르기 m/s · 허리 숙임(도)
    //  face = 덮을 때 바라보는 쪽(도, 0 = 소파 +z) · 아래 시간은 걸어 도착한 뒤 초: 쭈그림 · 덮기 시작 · 다 덮음 · 일어섬 · 한숨 · 나가기
    dad: { from: [1.45, 0.75] as readonly number[], to: [0.5, 1.15] as readonly number[], exit: [2.4, 0.9] as readonly number[], speed: 0.62, lean: 38, face: -30,
      crouch: 0.3, cover: 0.7, covered: 2.7, stand: 3.1, sigh: 3.4, leave: 3.8 }, // 다 덮음 = 컷 1 끝(4.6초) 전 · 나가기 끝 = 컷 3 시작 전
    // 담요(3차, endBlanket.ts): 고양이보다 큰 둥근 천 지름 size m · 가운데를 몸 가운데에서 머리 반대쪽(엉덩이 쪽)으로 shift m
    //  머리 쪽 살은 '머리까지 거리 − 머리 반지름 × neck' 에서 멈춤(머리·귀는 밖) · 몸 위 볼록 높이 = 몸 꼭대기 × dome 몫(가장자리로 갈수록 소파 면으로)
    //  색 = color 하나 + 가장자리 안쪽 진한 줄 edge(반지름 몫 stripe[0]~[1], 0.82~0.96 안에서) · 천 두께 thick · 매끈함(굴리는 공 반지름 ball) · 주름 folds
    //  w·d = 손에 들려 있을 때 펼친 크기(m)
    blanket: { size: 0.38, shift: 0.035, neck: 0.55, dome: 0.85, w: 0.4, d: 0.34, color: '#a9d4ef', edge: '#6fa7d3', stripe: [0.86, 0.93] as readonly number[],
      thick: 0.008, ball: 0.032, folds: 0.006 },
    // 잠든 숨: period 초마다 몸(과 담요)이 amp 몫만큼 부풀었다 줆(옆은 그 0.6배) · 모양 키 breath 는 0 ~ morph 로 같이
    breath: { period: 2.5, amp: 0.008, morph: 0.7 },
    // 컷 카메라(3차, endDreamCam.ts) — pc = 가로 화면, tall = 세로 화면(폰). push = 컷 동안 다가가는 몫
    //  컷 1·3: 고양이 자리(cat x,y,z)에서 pos·look(m) · span = 보는 점 거리에서 화면 가로에 담을 폭(m)
    //  컷 2(가까이): 고양이 가운데에서 dist m · 고양이 얼굴 높이보다 up m 위 · 머리 쪽에서 yaw 도 돈 자리(아빠에서 먼 쪽 = 3/4 각도)
    //   frac = 고양이 몸이 화면 가로에서 차지하는 몫(시야를 이에 맞춤) · lift = 보는 점을 위로 m
    cams: {
      // 컷 1 = 고양이 왼쪽 옆에서 조금 위(아빠가 들어와 덮는 동안 — 아빠는 고양이 너머에 쭈그려 고양이를 못 가림, 11-27):
      //  가로 화면 = 왼쪽 위에 아빠 · 오른쪽 아래에 고양이 · 세로 화면 = 고양이 가운데(아빠 몸은 화면 밖, 손·담요만 가장자리에서)
      cut1: { pc: { pos: [-1.35, 0.55, -0.45] as readonly number[], look: [0.12, 0.15, -0.25] as readonly number[], span: 1.08 },
        tall: { pos: [-1.35, 0.6, -0.45] as readonly number[], look: [0.08, 0.1, -0.15] as readonly number[], span: 0.58 }, push: 0.05 },
      cut2: { pc: { dist: 0.6, up: 0.25, yaw: 40, frac: 0.45, lift: 0 }, tall: { dist: 0.6, up: 0.25, yaw: 40, frac: 0.7, lift: 0 }, push: 0.05 },
      // 컷 3 = 서서 내려다본 넓은 컷(고양이 = 화면 가로 15% 넘게, 앞쪽 가장자리에 깨진 화분 — 11-27 소파 쪽으로 당김):
      //  가로 화면 = 앞 오른쪽 위(고양이 왼쪽 1/3 · 화분 오른쪽 아래) · 세로 화면 = 앞 왼쪽 위(고양이 위쪽 · 화분 아래)
      cut3: { pc: { pos: [0.695, 1.03, -0.744] as readonly number[], look: [-0.077, -0.131, -0.2] as readonly number[], span: 1.06 },
        tall: { pos: [-0.242, 0.819, -0.52] as readonly number[], look: [-0.11, -0.087, -0.285] as readonly number[], span: 0.57 }, push: 0.04 },
    },
  },
  // 실패 엔딩 1 = 이동장(endCarrier.ts): 이동장 크기 w·h·d · 문 창살 수·굵기(m) · 자리 = 입구(houseMarket start)에서 북쪽 back m
  //  상인이 서는 곳 = 문 앞 boss m · 고양이를 내려놓는 곳 = 문 앞 mouth m · 안에서 문을 보는 고양이 = 문에서 face m 안쪽
  //  t = 장면 시작부터 초: 안고 있음 → lower 부터 쭈그려 내려놓음 → put 에 놓음 → push 동안 걸어 들어감 → close 동안 문 닫힘 → cut 에 창살 가까운 컷 → card
  carrier: {
    size: [0.5, 0.46, 0.72] as readonly number[], color: '#9cc6bb', bars: 6, bar: 0.012,
    back: 1.05, boss: 0.8, mouth: 0.24, face: 0.27, pushLean: 26, // pushLean = 쭈그려 밀 때 상체 숙임(도)
    aside: [0.9, 0.55] as readonly number[], // 가까운 컷 동안 상인이 비켜 서는 곳(이동장에서 옆 m · 문 앞 m, 카메라 반대쪽)
    t: { lower: 1.6, put: 2.6, push: [2.8, 4.1] as readonly number[], close: [4.1, 4.6] as readonly number[], cut: 5.2, card: 7.4 },
    // 넓은 컷: 카메라 높이 y(가로 · 세로 화면) · 보는 점 높이 look · 문 쪽(+z)에서 돈 후보 각(도, 앞 것부터 — 막히면 다음) ·
    //  거리 = 상인 머리·이동장이 화면 margin 몫 안에 다 들어오는 거리(min~max m로 자름) · 컷 동안 다가가는 몫 push
    wide: { y: [1.3, 1.45] as readonly number[], look: 0.85, yaws: [62, -62, 48, -48, 76, -76, 35, -35] as readonly number[], min: 2.2, max: 4.8, margin: 0.8, push: 0.06 },
    // 가까운 컷: 문 앞 dist m(가로 · 세로) · 높이 y · 후보 각(도) · 세로로 담는 폭 span m(가로 · 세로 화면) · 고양이 얼굴 높이 look · 다가가는 몫 push · 눈 깜빡임(컷 뒤 초)
    close: { dist: [0.62, 0.75] as readonly number[], y: 0.27, yaws: [14, -14, 26, -26, 0] as readonly number[], span: [0.44, 0.72] as readonly number[], look: 0.2, push: 0.08, blink: 1.0 },
  },
  // 실패 엔딩 2 = 낮잠(endFail.ts): 하품·엎드리기·몸 말기(초, 이김 엔딩 napPose 그대로) · card 초에 결과 카드 · 밝기 몫 dusk
  //  카메라: 고양이 둘레를 orbit 초 동안 sweep 도(반 바퀴) · 고양이 몸 span m 가 화면 가로의 frac 몫(가로 · 세로 화면) · 내려다보는 각 elev(도) · 보는 점 높이 look
  //  처음 blend 초 동안 놀이 카메라에서 이어짐 · 돌 방향 = 막힘을 samples 곳 재어 덜 막힌 쪽
  nap: { yawn: 2.0, lie: 1.5, curl: 1.2, card: 6.0, dusk: 0.6,
    orbit: 10, sweep: 180, span: 0.55, frac: [0.33, 0.5] as readonly number[], elev: 24, look: 0.14, blend: 1.2, samples: 7,
    // 빛(11-27): 주광 = 카메라 쪽에서 side 도 돈 곳 · 위 up 도 · 세기 k / 테두리 = 카메라 반대쪽(뒤)에서 — 구운 시장 빛만으론 바닥 색에 묻혀 반투명처럼 보였음
    key: { k: 1.5, color: '#ffe6c8', side: 40, up: 50 }, rim: { k: 1.1, color: '#ffd3a0', side: 30, up: 35 } },
  // 결과 카드 뒤 장면 어둡게(0~1, 카드 쪽이 더 어두움) · 이김(꿈 컷)은 조금만
  cardDim: { fail: 0.42, win: 0.22 },
} as const;

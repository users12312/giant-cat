// RULES.quick: 빠른 판(1분 부수기 + 강화, docs/빠른판-설계.md 11-27). 시간 초 · 길이 m · 확률 %.
// 쓰는 곳: lab/quick/*(판·정산·강화소·시작 화면·저장) · lab/house/catTopple.ts(앞발 힘 배수 quickBoost).
// 동전은 게임 안 생선 동전만(돈 내는 것 없음). 물건 값은 거실·시장 물건 표(houseMission.items · houseMarket.items 의 pts) × 일 종류(grow.add) × coin.mul.
export const QUICK_RULES = {
  secs: 60, // 한 판 길이
  caught: 5, // 아빠·상인에게 잡히면 판 시간이 이만큼 줄어듦(동전은 안 잃음)
  settle: 5, // 정산 화면 길이(누르면 바로 강화소)
  // 동전: 물건 점수(add[일] × pts) × mul, 반올림 · 가장 작아도 min · 먹기 = 먹기 점수 × eat ·
  //  연쇄(window 초 안에 이어짐) 개수가 chain[i] 이상이면 ×(i+2) — ×2·×3 글씨 · 빅캣 조각 하나 = big
  coin: { mul: 1.5, min: 1, eat: 0.6, window: 1.6, chain: [3, 6] as readonly number[], big: 1 },
  // 무대 열쇠(몸 크기 단계): kids 단계부터 아이방에서 시작(거실 무대 안, 11-27 방 늘리기) · study 단계부터 서재(11-28) · 이 단계부터 시장에서 시작 · 빅캣으로 시장 60초
  stage: { kids: 2, study: 3, bed: 4, market: 5, bigcat: 8 }, // 11-28 bed 단계부터 안방에서 시작
  maxLv: 20,
  // 강화 값: 도전 = round(base × grow^지금 단계) · 안전 = 도전 × safeMul(성공 100%)
  cost: { base: 12, grow: 1.3, safeMul: 2 },
  // 도전 성공 확률(%) — 칸 번호 = 지금 단계(그 단계 → 다음 단계). +1~+5 는 100, 그 뒤 35 까지 내려감
  chance: [100, 100, 100, 100, 100, 90, 80, 72, 65, 58, 52, 48, 45, 42, 40, 38, 37, 36, 35, 35] as readonly number[],
  pity: 5, // 집중 게이지: 실패마다 다음 도전 확률 +5%p(성공하면 0)
  dropOnFail: true, dropFrom: 11, // A/B 설정: +11 부터 도전 실패면 한 단계 떨어짐(끄면 동전만 씀)
  // 앞발 힘: 앞발로 칠 때 밀어내는 빠르기 × (1 + push × 단계) · 몸으로 밀기 × (1 + bump × 단계) ·
  //  heavier 단계부터 한 단계 더 큰 물건(필요 크기 +1)도 밀림, 두 번째 칸이면 +2
  paw: { push: 0.07, bump: 0.05, heavier: [8, 16] as readonly number[] },
  // 쿵 범위(0단계 = 없음): 앞발이 맞는 순간·높은 곳에서 내려앉는 순간 둘레 물건을 밀어냄.
  //  반지름 = (base + per × 단계) × 몸길이(배율 × 0.5 m) · 밀어내는 빠르기 = push m/s × √(배율/0.4) × (1 - 거리/반지름 × 0.6) · 위로 up 몫 ·
  //  착지는 몸높이의 land 배 넘게 떨어졌을 때만 · 고리 그림 ring 초 · 한 번에 미는 물건 상한 max
  shock: { base: 0.6, per: 0.2, push: 1.5, up: 0.45, land: 1.5, ring: 0.5, max: 14, color: 0xffd27a },
  // 몸 크기 → 판 시작 배율(0~4 = 거실: 아기 0.4 → 청소년 0.7 → 어른 1.0, 크기 단계 이름·속도는 houseSize.stages 를 그대로 사이 값) · 5~7 = 시장 어른 · 8~ = 빅캣
  size: [0.4, 0.5, 0.6, 0.7, 1.0] as readonly number[],
  // 거실 시작 자리: 방석 앞 낮은 상(catHouseWorld TRAY) 왼쪽 바닥에서 상 위 머그를 바라봄 — 몸 앞끝이 상에서 gap × (배율/0.4) m 떨어지게(첫 앞발이 바로 닿음) · z · 방향 도(90 = +x)
  start: { z: 0.8, yaw: 90, gap: 0.03 },
  // 아이방 시작 자리(three x·z · 방향 도): 문 안쪽에서 블록 탑·S자 도미노를 봄(lab/house/kidsWorld.ts)
  kidsStart: { x: -0.75, z: -3.0, yaw: -112 },
  // 서재 시작 자리: 러그 위에서 책장(남쪽 벽, 0 = +z)을 봄 — 왼쪽엔 책상·서류 상자(lab/house/studyWorld.ts)
  studyStart: { x: 0.75, z: -4.75, yaw: 0 },
  // 안방 시작 자리: 문 안쪽에서 동쪽 창 아래 화분 계단을 봄 — 오른쪽엔 침대 머리맡 쿠션(lab/house/bedWorld.ts)
  bedStart: { x: 6.1, z: 3.25, yaw: 90 },
  // 시장 시작 자리(three x·z · 방향 도, 0 = 남쪽 · 발 높이 y): 입구 안 왼쪽 과일 좌판 위, 귤 줄을 바로 앞에 두고
  marketStart: { x: 9.6, z: -5.05, yaw: 0, y: 0.85 },
  bigSecs: 58.5, // 빅캣 판: 날뛰는 시간(커지는 1.5초 포함 판 60초에 맞춤 — rules/bigCat.ts secs 를 빠른 판 동안만 이 값으로)
  // 강화소 받침대 고양이: 보이는 크기 = base + per × 몸 크기 단계(빅캣 단계부터 + big) · 두근 beat 초
  pedestal: { base: 0.72, per: 0.04, big: 0.15, beat: 1.0 },
  save: { key: 'bigcat-quick-v1', maxBytes: 4096, maxCoins: 99999999 },
  // 시작 화면: 거실 장면 위 카메라가 소파의 졸린 고양이 둘레를 천천히 돎(보는 점 · 반지름 · 높이 · 빠르기 rad/s · 화면 각)
  title: { cat: [0.15, 0.42, 1.72] as readonly number[], catYaw: -160, look: [0.25, 0.5, 1.6] as readonly number[], r: 1.45, h: 0.9, speed: 0.05, yaw0: 3.35, fov: 52, fovTall: 70 },
} as const;

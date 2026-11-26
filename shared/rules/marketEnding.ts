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
    crowd: 3, // 천창 구멍으로 내려다본 시장 사람들(초)
    crowdCam: [14.6, 9.6, -8.4] as readonly number[], crowdLook: [13.0, 0.4, -9.9] as readonly number[],
    crowdAt: [[11.9, -10.6, 60], [13.6, -8.2, 150], [15.0, -10.9, -70]] as readonly (readonly [number, number, number])[], // 사람 자리 x, z, 바라보는 쪽(도)
    side: { dist: [8.2, 6.4] as readonly number[], up: 2.0, yaw: 70 }, // 하품·눕기 동안 옆 카메라(멀리 → 가까이 · 위 m · 고양이 앞에서 돈 각)
    yawn: 2.0, lie: 1.5, curl: 1.2, rest: 1.4, // 하품 · 엎드리기 · 몸 말기(식빵 → 잠) · 잠든 채 머묾(초)
    dusk: 0.5, fade: 2.2, // 어두워짐: 밝기를 이 몫까지 천천히 · 화면 어두워지는 초
  },
  // 거실 꿈(endDream.ts): 어둠 뒤 wait 초 안에 못 띄우면 결과 카드로 · 밝기 몫 · 컷 길이(초) · '꿈이었을까?' 는 마지막 컷 caption 초 뒤
  dream: {
    wait: 7, exposure: 0.62, fadeIn: 0.9, shots: [3.6, 3.8, 3.6] as readonly number[], caption: 0.5,
    cat: [0.12, 0.425, 1.72, 200] as readonly number[], // 소파 위 아기 고양이 자리 x, y, z, 바라보는 쪽(도)
    pot: [-0.3, 0.012, 1.0] as readonly number[], // 깨진 화분(러그 위, 아빠 걸어오는 길 왼쪽)
    dad: { from: [2.1, 0.55] as readonly number[], to: [0.2, 1.08] as readonly number[], speed: 0.62, lean: 38 }, // 아빠 걸어 들어옴(x, z) · 빠르기 m/s · 허리 숙임(도)
    blanket: { w: 0.34, d: 0.28, color: '#efc9b4' },
  },
  // 실패 엔딩(endFail.ts)
  carrier: { size: [0.5, 0.46, 0.72] as readonly number[], color: '#9cc6bb', push: [0.3, 1.9] as readonly number[], close: [1.9, 2.4] as readonly number[], card: 3.8 },
  nap: { yawn: 2.0, lie: 1.5, curl: 1.2, card: 6.0, dusk: 0.6, push: 0.3 }, // 낮잠: 카메라를 고양이 쪽으로 이 몫만큼 다가감
} as const;

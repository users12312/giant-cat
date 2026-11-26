// RULES.houseMarket: 시장 1차 판(docs/시장-설계.md v2) 숫자. 길이 m · 시간 초 · 각도 도.
// 쓰는 곳: lab/market/marketPlay.ts(조립) · marketItems.ts(물건) · marketHud.ts(게이지·카드) · marketEnd.ts(끝 장면) · marketSfx.ts(소리).
// 크기 계산: 시장은 실제 크기(34 × 30 m)로 짓고 고양이는 거실 4단계 그대로(배율 3.0 = 몸길이 1.5 m)에서 5.0(2.5 m)까지 — 단계 표만 시장 것으로 바꿈
//   (shared/houseScale.ts useStages). 0.133배로 줄이지 않은 까닭은 marketPlay.ts 맨 위.
import type { SizeStage } from './houseSize';

export const HOUSE_MARKET_RULES = {
  // 크기 단계(×3 = 거실 거대 고양이 값 · ×5 새 값). 칸은 RULES.houseSize.stages 와 같음.
  //  점프만 거실(×3 1.3)보다 높임: 지은 시장의 높이 길 한 칸이 좌판·얼음(0.6~0.99) → 천막(2.2~2.4) = 1.3~1.7 m 라(설계 5장 '한 칸 ≤ 1.0' 보다 큼)
  //  ×3 1.6 · ×5 1.8 — 그보다 높은 칸은 앞발 걸기(rules houseSize.air.grab, 몸높이의 0.6)로 오름. 시험 tools/market-play-test.mjs paths
  stages: [
    { name: '거대 고양이', scale: 3.0, walk: 1.4, run: 3.4, acc: 1.2, turn: 1.0, jump: 1.6, fwd: 0.9, climb: 1.5, maxUp: 1.2, reach: 1.7,
      cam: { dist: 2.9, min: 0.8, max: 3.8, height: 1.15, pitch: 19, pad: 0.09, fov: 58, fovTall: 70, near: 0.05, tallDist: 1.25, tallHeight: 1.12, wide: 20 } },
    { name: '엄청 큰 고양이', scale: 5.0, walk: 1.7, run: 4.0, acc: 1.25, turn: 0.9, jump: 1.8, fwd: 1.1, climb: 1.5, maxUp: 1.3, reach: 2.0,
      cam: { dist: 4.2, min: 1.2, max: 5.6, height: 1.7, pitch: 12, pad: 0.12, fov: 60, fovTall: 72, near: 0.08, tallDist: 1.2, tallHeight: 1.05, wide: 18 } }, // 카메라 높이 약 2.6 m: 큰길 깃발 줄(3.2 m) 밑
  ] as readonly SizeStage[],
  maxScale: 5.2, // setCatScale 상한(시장)
  // 크기 게이지(설계 9장): full = 단계마다 길이(×3 → ×5 = 110 · ×5 가득 = 90 → 천창 아래로) · add·low = 거실 식(떨어짐·쓰러짐·깨짐 × 물건 점수, 낮은 단계 물건은 덜)
  grow: { full: [110, 90] as readonly number[], add: { fall: 2, topple: 1, break: 8, mission: 8 } as const, low: [1, 0.7] as readonly number[], bubble: 6, door: 0.35 },
  // 물건 종류별(market-meta.json props 의 m · 상자 벽은 'wallcrate'): need = 0 ×3 부터 · 1 ×5 부터(그 전엔 꿈쩍 않음, 막힘) · pts = 점수 · eat = 떨어진 걸 먹으면 게이지에 더하는 양
  items: {
    crate: { need: 0, pts: 1 }, wallcrate: { need: 1, pts: 2 }, fishbox: { need: 0, pts: 0.8 }, basket: { need: 0, pts: 0.8 },
    tangerine: { need: 0, pts: 0.4, eat: 4 }, apple: { need: 0, pts: 0.4, eat: 4 }, mackerel: { need: 0, pts: 0.4, eat: 6 }, fishchunk: { need: 0, pts: 0.4, eat: 7 }, tteok: { need: 0, pts: 0.5, eat: 5 },
    scallion: { need: 0, pts: 0.5 }, radish: { need: 0, pts: 0.5 }, cabbage: { need: 0, pts: 0.6 }, bucket: { need: 0, pts: 1 }, basin: { need: 0, pts: 1 }, stool: { need: 0, pts: 1 },
    bowls: { need: 0, pts: 1.5 }, siru: { need: 0, pts: 1.5 }, // 깨짐(그릇 탑 · 시루)
    ricesack: { need: 1, pts: 3 }, cart: { need: 1, pts: 6 }, // ×5 부터(설계 6장)
  } as Readonly<Record<string, { need: number; pts: number; eat?: number }>>,
  // 한 판: secs = 시간(설계 1장 목표 5분) · endWait = ×5 게이지가 차고 이만큼 안에 천창 아래로 못 가도 끝 장면 · 연쇄는 거실과 같음
  round: { secs: 300, endWait: 60, chainWindow: 1.6, chainBonus: 0.1, chainMax: 1.5 },
  // 시작 자리(입구 안, three 좌표 · yaw 도: 0 = +z 남쪽, 180 = 북쪽을 봄)
  start: { x: 11.0, z: -3.4, yaw: 180 },
  // 천창 아래 끝 자리(광장, three 좌표 사각형) · 빛 고리 반지름
  sky: { x0: 10.4, x1: 16.0, z0: -11.6, z1: -7.6, ring: 1.3 },
  // 끝 장면(marketEnd.ts): ×5 → ×scale 로 grow 초 동안 쑥 → rise m 위로 솟아 천창을 뚫음(riseSecs, 머리·어깨가 지붕 6 m 위로) ·
  //  카메라는 지붕 위 높이 camUp m · 천창에서 camBack m 떨어진 곳으로(camSecs) 낮게 올려다보듯(하늘이 뒤) · look = 몸 바닥에서 이만큼 위를 봄 · card 초 뒤 결과 카드
  end: { scale: 9, grow: 1.1, rise: 4.8, riseSecs: 1.4, camUp: 7.4, camBack: 6.2, look: 2.4, camSecs: 3.2, card: 4.8, light: 0.75 },
  // 장치 E: 광장 앞 상자 벽(×5 부터 밀림) — ×5 가 되는 순간 카메라가 그 자리를 secs 초 비춤
  gate: { x: 19.6, z: -9.22, secs: 2 },
  // 카드: 할 일 카드 A(처음 big 초 크게 → 구석 작게) · 이름 카드 D('시장', secs 초) · 이름 카드가 먼저, 할 일 카드는 gap 초 뒤
  cards: { name: 0.9, gap: 1.0, big: 1.5 },
  // 성능(폰): 깨어 있는 물리 물체 상한 · 고양이 둘레 이 거리(m) 안 상자만 조작·카메라 계산에 씀(전체 약 600개)
  maxAwake: 26, near: 9,
  // 천막 띠: 기울어진 천막을 몇 줄로 나눠 디딜 면으로(줄 사이 높이 차는 턱보다 작게)
  awnStrips: 5,
  // 철골 보 충돌 폭(m): 실제 0.2 m 보 위에서 1.5 m 고양이가 버틸 수 있게 넓혀 잡음(그림은 가는 보 위 균형 잡기)
  beamWide: 0.5,
} as const;

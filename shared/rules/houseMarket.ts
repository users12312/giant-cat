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
  // 거실 → 시장 넘어가기(설계 13장 · 장치 B, lab/house/houseToMarket.ts): 골목 끝 장면 뒤 secs 초 동안 골목 세트장을 scale 배(4 → 실제의 0.55배: 아파트가 고양이 키 몇 배뿐)로 줄이며
  //  카메라가 고양이 앞 back m · 높이 up m · 옆 side m 로 물러나 고양이와 그 뒤 아파트 벽(작은 현관문)을 봄(look = 바라보는 높이) → hold 초 → 어두워짐(fade 초) → 시장 입구.
  //  prefetch = 거실 시작 뒤 이 초에 시장 자산을 미리 받기 시작(처음 받는 양에 안 들어감)
  fromHouse: { secs: 3.2, scale: 0.55, back: 3.8, up: 2.6, side: 0.9, look: 1.3, hold: 0.7, fade: 0.35, prefetch: 30 },
  // 상인 3명(설계 7·8장, lab/market/merchants.ts — 거실 아빠 코드 lab/house/human*.ts 를 cfg 로 그대로 씀, 모델·동작도 아빠 것, 옷 색만 다름).
  //  list: 자리(three x, z) · 바라보는 쪽(도: 0 = +z 남 · 90 = +x 동 · -90 서 · 180 북) · see 보는 거리 배수 · hear 소리 반 거리 배수 · 옷 색(웃옷·바지·앞치마, 없으면 앞치마 없음) ·
  //   route = 순찰 길(점 차례로, 처음 phone 초 동안은 폰을 봄 = 몰두)
  //  stageMap: 시장 단계(0 ×3 · 1 ×5) → 아빠 단계 반응(1 = 무거워도 안아 듦 · 2 = 들어 보다 포기, 막으며 뒷걸음 — 못 잡음)
  //  cell·radius 길 칸·몸 반지름(설계 14장 0.3 m) · sight 보는 거리 배수(거실 6 m 기준, 시장은 넓음) · hearHalf 소리 반 거리(m) ·
  //  grab 아빠 단계별 잡기 시작 거리(1.5 m 고양이 가운데까지) · lift·backoff·backStep ×5 들어 보기·다가오면 뒷걸음 시작·뒷걸음 거리 · under 높은 고양이 밑에서 올려다보는 거리 ·
  //  pickReach 쭈그려 잡을 때 발 → 고양이 가운데 · pair 다른 상인이 고양이 이 거리 안에 있어야 안아 듦(×3: 혼자서는 쫓아내는 손짓만) ·
  //  shoo 손짓 시간·이 안에 있으면 고양이가 놀라 튐(hop 위로 m/s · out 옆으로 m) · carry 안고 입구 쪽으로 걸어가는 거리 상한(m) · lose 잡히면 크기 게이지 깎임(비율) ·
  //  wriggle 뿌리치기 연타 칸(HOUSE_HUMAN.wriggle.need 의 칸: 1 = 14번) · home 이 거리(m) 안에 떨어진 물건만 치움 · lod 카메라에서 이보다 멀면 가벼운 몸(lodTris 삼각형) ·
  //  intro 장치 C(첫 위협 소개): 시작 at 초 뒤부터 생선 상인과 near m 안에서 서로 보이면(늦어도 latest 초) 고양이 쪽으로 돌아 손짓 secs 초(잡지 않음) ·
  //  hides 숨을 곳(점포 틈 0.9 m 셋 = narrow: 상인은 못 들어가 손만 넣어 봄 · 하역장 = behind) · block 상인 길에서 막는 곳(틈 안쪽)
  merchant: {
    list: [
      { id: 'fish', at: [10.1, -13.3], yaw: -90, see: 1.2, hear: 1, top: '#e8e3d8', pants: '#2e3846', apron: '#2f69a8' },
      { id: 'tteok', at: [12.7, -25.8], yaw: 90, see: 1, hear: 1.5, top: '#efe6d6', pants: '#4a3a32', apron: '#d9667a' },
      { id: 'patrol', at: [11.6, -26.6], yaw: 0, see: 1, hear: 1, top: '#4d6a4c', pants: '#34363c', phone: 8,
        route: [[11.6, -6.0], [14.6, -9.6], [11.6, -27.2], [16.8, -16.4], [22.0, -12.0], [17.6, -9.2]] },
    ] as readonly { id: string; at: readonly [number, number]; yaw: number; see: number; hear: number; top: string; pants: string; apron?: string; phone?: number; route?: readonly (readonly [number, number])[] }[],
    stageMap: [1, 2] as readonly number[],
    cell: 0.3, radius: 0.26, sight: 1.5, hearHalf: 4.2,
    grab: [0.8, 1.6, 0, 0] as readonly number[], lift: 2.1, backoff: 2.7, backStep: 1.0, under: 2.4, pickReach: 0.62,
    pair: 2.8, shoo: { secs: 1.3, reach: 2.0, hop: 2.0, out: 1.3 }, carry: 3.0, lose: 0.1, wriggle: 1, home: 10, lod: 7, lodTris: 2200,
    intro: { at: 3.5, near: 10, latest: 12, secs: 1.6 },
    hides: [
      { name: 'gapW', kind: 'narrow', x0: 3.9, x1: 8.0, z0: -3.85, z1: -3.05 }, { name: 'gapC', kind: 'narrow', x0: 15.0, x1: 19.0, z0: -21.85, z1: -21.05 },
      { name: 'gapE', kind: 'narrow', x0: 25.0, x1: 29.7, z0: -3.85, z1: -3.05 }, { name: 'dock', kind: 'behind', x0: 0.3, x1: 2.7, z0: -4.2, z1: -0.3 },
    ] as readonly { name: string; kind: 'narrow' | 'behind'; x0: number; x1: number; z0: number; z1: number }[],
    block: [[3.3, 8.4, -3.9, -3.0], [14.4, 19.6, -21.9, -21.0], [24.4, 30.3, -3.9, -3.0]] as readonly (readonly [number, number, number, number])[],
  },
} as const;

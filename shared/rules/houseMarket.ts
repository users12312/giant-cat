// RULES.houseMarket: 시장 1차 판(docs/시장-설계.md v2) 숫자. 길이 m · 시간 초 · 각도 도.
// 쓰는 곳: lab/market/marketPlay.ts(조립) · marketItems.ts(물건) · marketHud.ts(게이지·카드) · marketEnd.ts(끝 장면) · marketSfx.ts(소리).
// 크기 계산(11-26 사장님: 놀이는 실제 크기만): 시장은 실제 크기(34 × 30 m), 고양이도 실제 크기 어른(거실 끝 단계 그대로, 배율 1.0 = 몸길이 약 0.5 m)로 시작·끝.
//   단계 표는 거실 어른 한 칸(shared/houseScale.ts useStages). 말썽 게이지가 가득 = '가득' 신호(빅캣 20초는 다음 담당 — 지금은 천창 끝 장면).
import { HOUSE_SIZE_RULES, type SizeStage } from './houseSize';

export const HOUSE_MARKET_RULES = {
  // 크기 단계: 거실 어른 고양이 한 칸 그대로(점프 1.5 m = 서 있는 키 0.3 m 의 5배, 근거 rules/houseSize.ts real). 칸은 RULES.houseSize.stages 와 같음.
  //  높이 길(설계 5장) 한 칸이 좌판·얼음(0.85~0.91) → 천막(2.22) = 1.31~1.37 m 는 점프로 · 쌀자루(0.43) → 천막 1.79 m · 천막 → 광장 철골 보(4.0) 1.78 m 는
  //  점프(1.5) + 앞발 걸기(몸높이 0.6 = 0.18 m)로도 안 닿음 → 중간 발판 제안(보고서) · 시험 tools/market-play-test.mjs num
  stages: [HOUSE_SIZE_RULES.stages[HOUSE_SIZE_RULES.stages.length - 1]] as readonly SizeStage[],
  maxScale: 1.05, // setCatScale 상한(시장)
  wallClimb: false, // 시장에선 벽·점포 옆면 타기 없음(설계 5장 '높이 길은 점프로만' — 거실 어른은 벽을 타지만 시장은 점포·지붕까지 올라가 버림)
  // 말썽 게이지(한 구간 = 어른): full = 길이 · add·low = 거실 식(떨어짐·쓰러짐·깨짐 × 물건 점수). 손수레·쌀자루·상자 벽(need 1)은 실제 크기 고양이가 못 밀어 점수에서 빠짐 → 옛 ×3·×5 합(200)보다 짧게(추정, 첫 판 뒤 조정)
  grow: { full: [150] as readonly number[], add: { fall: 2, topple: 1, break: 8, mission: 8 } as const, low: [1, 0.7] as readonly number[], bubble: 6, door: 0.35 },
  // 물건 종류별(market-meta.json props 의 m · 상자 벽은 'wallcrate'): need = 0 어른 고양이가 밀 수 있음 · 1 더 커야 함(놀이에선 꿈쩍 않음 = 막힘, 빅캣용) · pts = 점수 · eat = 떨어진 걸 먹으면 게이지에 더하는 양
  items: {
    crate: { need: 0, pts: 1 }, wallcrate: { need: 1, pts: 2 }, fishbox: { need: 0, pts: 0.8 }, basket: { need: 0, pts: 0.8 },
    tangerine: { need: 0, pts: 0.4, eat: 4 }, apple: { need: 0, pts: 0.4, eat: 4 }, mackerel: { need: 0, pts: 0.4, eat: 6 }, fishchunk: { need: 0, pts: 0.4, eat: 7 }, tteok: { need: 0, pts: 0.5, eat: 5 },
    scallion: { need: 0, pts: 0.5 }, radish: { need: 0, pts: 0.5 }, cabbage: { need: 0, pts: 0.6 }, bucket: { need: 0, pts: 1 }, basin: { need: 0, pts: 1 }, stool: { need: 0, pts: 1 },
    bowls: { need: 0, pts: 1.5 }, siru: { need: 0, pts: 1.5 }, // 깨짐(그릇 탑 · 시루)
    ricesack: { need: 1, pts: 3 }, cart: { need: 1, pts: 6 }, // 20 kg 쌀자루·24 kg 손수레는 실제 크기 고양이가 못 밂(빅캣용)
  } as Readonly<Record<string, { need: number; pts: number; eat?: number }>>,
  // 한 판: secs = 시간(설계 1장 목표 5분) · endWait = 말썽 가득 뒤(지금 끝 = 천창 장면) 이만큼 안에 천창 아래로 못 가도 끝 장면 · 연쇄는 거실과 같음
  round: { secs: 300, endWait: 60, chainWindow: 1.6, chainBonus: 0.1, chainMax: 1.5 },
  // 시작 자리(입구 안, three 좌표 · yaw 도: 0 = +z 남쪽, 180 = 북쪽을 봄)
  start: { x: 11.0, z: -3.4, yaw: 180 },
  // 천창 아래 끝 자리(광장, three 좌표 사각형) · 빛 고리 반지름
  sky: { x0: 10.4, x1: 16.0, z0: -11.6, z1: -7.6, ring: 1.3 },
  // 끝 장면(marketEnd.ts): ×5 → ×scale 로 grow 초 동안 쑥 → rise m 위로 솟아 천창을 뚫음(riseSecs, 머리·어깨가 지붕 6 m 위로) ·
  //  카메라는 지붕 위 높이 camUp m · 천창에서 camBack m 떨어진 곳으로(camSecs) 낮게 올려다보듯(하늘이 뒤) · look = 몸 바닥에서 이만큼 위를 봄 · card 초 뒤 결과 카드
  end: { scale: 9, grow: 1.1, rise: 4.8, riseSecs: 1.4, camUp: 7.4, camBack: 6.2, look: 2.4, camSecs: 3.2, card: 4.8, light: 0.75 },
  // 장치 E: 광장 앞 상자 벽(옛 ×5 부터 밀림 — 실제 크기 놀이에선 안 열림, 빅캣용으로 남김) — 단계가 오르는 순간 카메라가 그 자리를 secs 초 비춤
  gate: { x: 19.6, z: -9.22, secs: 2 },
  // 카드: 할 일 카드 A(처음 big 초 크게 → 구석 작게) · 이름 카드 D('시장', secs 초) · 이름 카드가 먼저, 할 일 카드는 gap 초 뒤
  cards: { name: 0.9, gap: 1.0, big: 1.5 },
  // 성능(폰): 깨어 있는 물리 물체 상한 · 고양이 둘레 이 거리(m) 안 상자만 조작·카메라 계산에 씀(전체 약 600개)
  maxAwake: 26, near: 9,
  // 진열 장식(얼음 위 생선·소쿠리 과일·양배추·무 — marketProps deco)은 카메라에서 이 거리(m) 안의 것만 그림: 실제 크기 고양이 카메라(낮고 가까움)는 시장 끝까지 한눈에 보여 세상 삼각형이 5만을 넘음(입구에서 약 5.8만)
  decoFar: 10,
  itemFar: 13, // 움직이는 물건(상자·과일·그릇…)도 카메라에서 이 거리(m) 안의 것만 그림(물리·점수는 그대로)
  // 빅캣 동안 화면 밖 진열은 안 그림(lab/market/viewCone — 움직이는 물건은 BatchedMesh 가 스스로 뺌): 절두체 여유 = base m + 카메라 거리 × k(약 7°) — 카메라가 조금 돌거나 흔들려도 가장자리에서 안 튀어나옴
  viewPad: { base: 0.35, k: 0.12 },
  // 천막 띠: 기울어진 천막을 몇 줄로 나눠 디딜 면으로(줄 사이 높이 차는 턱보다 작게)
  awnStrips: 5,
  // 철골 보 충돌 폭(m): 실제 0.2 m 보 위에서 1.5 m 고양이가 버틸 수 있게 넓혀 잡음(그림은 가는 보 위 균형 잡기)
  beamWide: 0.5,
  // 거실 → 시장 넘어가기(lab/house/houseToMarket.ts, 현관 탈출 장면 뒤): secs 초 동안 고양이는 골목 앞쪽으로 계속 뜀(run = 입력 세기) · 카메라는 제자리에서 up m 높이까지 천천히 오르며
  //  멀어지는 고양이(발 위 look m)를 봄(카메라는 고양이 간 거리의 follow 몫만 따라감) → hold 초 → 어두워짐(fade 초) → 시장 입구. 실제 크기 그대로(골목 1배 · 줄이기 없음).
  //  prefetch = 거실 시작 뒤 이 초에 시장 자산을 미리 받기 시작(처음 받는 양에 안 들어감)
  //  pre = 미리 받기 상한(보안 점검 r3): 라이트맵 파일 수 lm · 파일 하나 mb · 모두 합쳐 totalMb · 전체 secs 초(넘으면 멈춤 — 시장에서 다시 받음)
  fromHouse: { secs: 2.2, up: 0.75, look: 0.25, run: 1, follow: 0.8, hold: 0.25, fade: 0.35, prefetch: 30, pre: { lm: 6, mb: 32, totalMb: 96, secs: 180 } }, // 11-26: follow 0.55 → 0.8(고양이가 3 m 넘게 멀어져 작은 덩어리로 보였음)
  // 상인 3명(설계 7·8장, lab/market/merchants.ts — 거실 아빠 코드 lab/house/human*.ts 를 cfg 로 그대로 씀, 모델·동작도 아빠 것, 옷 색만 다름).
  //  list: 자리(three x, z) · 바라보는 쪽(도: 0 = +z 남 · 90 = +x 동 · -90 서 · 180 북) · see 보는 거리 배수 · hear 소리 반 거리 배수 · 옷 색(웃옷·바지·앞치마, 없으면 앞치마 없음) ·
  //   route = 순찰 길(점 차례로, 처음 phone 초 동안은 폰을 봄 = 몰두)
  //  stageMap: 시장 단계(0 어른) → 아빠 단계 칸(HOUSE_HUMAN.stage: 2 = 어른 — 무거워 허리 젖히며 안아 듦, 끝까지 잡을 수 있음)
  //  cell·radius 길 칸·몸 반지름(설계 14장 0.3 m) · sight 보는 거리 배수(거실 6 m 기준, 시장은 넓음) · hearHalf 소리 반 거리(m) ·
  //  grab 아빠 단계 칸별 잡기 시작 거리(0 = 못 잡음, 빅캣) · lift·backoff·backStep 못 잡는 고양이 들어 보기·다가오면 뒷걸음 시작·뒷걸음 거리 · under 높은 고양이 밑에서 올려다보는 거리 ·
  //  pickReach 쭈그려 잡을 때 발 → 고양이 가운데 · pair 다른 상인이 고양이 이 거리 안에 있어야 안아 듦(0 = 혼자서도 안음 — 실제 크기 어른 고양이는 한 사람이 듦. 옛 ×3 은 2.8) ·
  //  shoo 손짓 시간·이 안에 있으면 고양이가 놀라 튐(hop 위로 m/s · out 옆으로 m) · carry 안고 입구 쪽으로 걸어가는 거리 상한(m) · lose 잡히면 크기 게이지 깎임(비율) ·
  //  wriggle 뿌리치기 연타 칸(HOUSE_HUMAN.wriggle.need 의 칸: 2 = 어른 14번) · home 이 거리(m) 안에 떨어진 물건만 치움 · lod 카메라에서 이보다 멀면 가벼운 몸(lodTris 삼각형 — 세상 5만 한도 안에 들게 가깝게) · hide 이보다 멀면 안 그림(시장 끝 쪽, 손가락 한 마디만 하게 보임) ·
  //  intro 장치 C(첫 위협 소개): 시작 at 초 뒤부터 생선 상인과 near m 안에서 서로 보이면(늦어도 latest 초) 고양이 쪽으로 돌아 손짓 secs 초(잡지 않음) ·
  //  hides 숨을 곳(점포 틈 0.9 m 셋 = narrow: 상인은 못 들어가 손만 넣어 봄 · 하역장 = behind) · block 상인 길에서 막는 곳(틈 안쪽)
  merchant: {
    list: [
      { id: 'fish', at: [10.1, -13.3], yaw: -90, see: 1.2, hear: 1, top: '#e8e3d8', pants: '#2e3846', apron: '#2f69a8' },
      { id: 'tteok', at: [12.7, -25.8], yaw: 90, see: 1, hear: 1.5, top: '#efe6d6', pants: '#4a3a32', apron: '#d9667a' },
      { id: 'patrol', at: [11.6, -26.6], yaw: 0, see: 1, hear: 1, top: '#4d6a4c', pants: '#34363c', phone: 8,
        route: [[11.6, -6.0], [14.6, -9.6], [11.6, -27.2], [16.8, -16.4], [22.0, -12.0], [17.6, -9.2]] },
    ] as readonly { id: string; at: readonly [number, number]; yaw: number; see: number; hear: number; top: string; pants: string; apron?: string; phone?: number; route?: readonly (readonly [number, number])[] }[],
    stageMap: [2] as readonly number[],
    cell: 0.3, radius: 0.26, sight: 1.5, hearHalf: 4.2,
    grab: [0.8, 0.95, 1.1, 0] as readonly number[], lift: 1.15, backoff: 1.4, backStep: 0.75, under: 1.0, pickReach: 0.3,
    pair: 0, shoo: { secs: 1.3, reach: 2.0, hop: 2.0, out: 1.3 }, carry: 3.0, lose: 0.1, wriggle: 2, home: 10, lod: 3.5, lodTris: 2200, hide: 17,
    intro: { at: 3.5, near: 10, latest: 12, secs: 1.6 },
    // 손 도구로 쫓아내기(11-26 사장님 '상인에게 맞는 걸 쥐어주고 내쫓기' — 때리지 않음, lab/market/merchantTools.ts · 모델 tools/blender/market_tools.py):
    //  tool: 상인마다 도구 · secs 동작 길이 · hit 이 비율에서 고양이가 놀람 · reach 이 안(m, 상인 발 → 고양이)이면 놀라 물러남 · out 물러나는 거리(m) · hop 위로 튀는 빠르기(m/s)
    //   (생선 물바가지 = 물을 떠서 휙 뿌림 · 떡 부채 = 세게 부쳐 바람 · 순찰 빗자루 = 바닥을 쓸어 밂). 잡기(grab)는 그대로 — 이건 잡기 전·못 잡을 때만
    //  calm: 쫓지 않을 때(말썽 없음) 가게 둘레에서 서성이는 고양이를 쫓아냄 — 상인과 near m 안 · 가게 앞(좌판)에서 stall m 안 · 고양이 발 높이 up m 아래(좌판 위 포함) ·
    //   notice 초 동안 보이면 · 같은 상인은 cool 초에 한 번(같은 자리에 가둬 두지 않게)
    //  wet: 물 자국(secs 초 동안 옅어져 사라짐, 반지름 r m, 한꺼번에 max 개)
    tool: {
      fish: { kind: 'dipper', secs: 1.5, hit: 0.47, reach: 2.6, out: 1.3, hop: 2.1 },
      tteok: { kind: 'fan', secs: 1.7, hit: 0.36, reach: 2.3, out: 1.1, hop: 1.2 },
      patrol: { kind: 'broom', secs: 1.8, hit: 0.42, reach: 2.0, out: 1.1, hop: 1.5 },
    } as Readonly<Record<string, { kind: 'dipper' | 'fan' | 'broom'; secs: number; hit: number; reach: number; out: number; hop: number }>>,
    calm: { near: 1.9, stall: 2.6, up: 1.1, notice: 0.6, cool: 6 },
    wet: { secs: 9, r: 0.34, max: 4 },
    toolFar: 8, // 카메라에서 이보다 먼 상인의 도구는 안 그림(세상 삼각형 5만 — 도구 셋 약 3.4천)
    hides: [
      { name: 'gapW', kind: 'narrow', x0: 3.9, x1: 8.0, z0: -3.85, z1: -3.05 }, { name: 'gapC', kind: 'narrow', x0: 15.0, x1: 19.0, z0: -21.85, z1: -21.05 },
      { name: 'gapE', kind: 'narrow', x0: 25.0, x1: 29.7, z0: -3.85, z1: -3.05 }, { name: 'dock', kind: 'behind', x0: 0.3, x1: 2.7, z0: -4.2, z1: -0.3 },
    ] as readonly { name: string; kind: 'narrow' | 'behind'; x0: number; x1: number; z0: number; z1: number }[],
    block: [[3.3, 8.4, -3.9, -3.0], [14.4, 19.6, -21.9, -21.0], [24.4, 30.3, -3.9, -3.0]] as readonly (readonly [number, number, number, number])[],
    // 빅캣 때 도망 달리기(lab/market/bigcatFlee.ts · merchantRun.ts — 걷기 동작을 빠르게 + 엉덩이·무릎 각을 키워 만듦):
    //  shock 깜짝 초 · speed 빠르기 m/s(상인마다 이 사이) · accel 가속 m/s² · turn 도는 빠르기(1/초) · lean 상체 앞 기울임(도) · blend 달리기 자세로 바뀌는 초
    //  hipF·hipB 허벅지 앞·뒤 흔들림 배수(보폭) · knee 무릎 굽힘 배수(뒤꿈치 듦) · kneeMax 무릎 최대(도)
    //  perRate 걷기 동작 1배속에 발이 안 미끄러지는 빠르기(m/s, 첫 어림 — 실제는 디딘 발을 재서 맞춤) · rate 재생 배속 범위
    //  bob 몸이 뜨는 높이(m, 두 발이 다 떴을 때) · bobFeet 두 발 높이 차가 이보다 크면 안 뜸(m)
    //  arm 팔 흔들림 배수 · elbow 팔꿈치 굽힘(도) · cover 머리 감싸는 초 · pump 팔 흔들며 뛰는 초(번갈아)
    run: {
      shock: 0.55, speed: [3.5, 4.2] as readonly [number, number], accel: 6, turn: 8, lean: 20, blend: 0.35,
      hipF: 2.0, hipB: 1.7, knee: 1.7, kneeMax: 125, perRate: 1.85, rate: [0.6, 3.2] as readonly [number, number],
      bob: 0.06, bobFeet: 0.16, arm: 2.2, elbow: 80, cover: 1.5, pump: 1.1,
    },
  },
} as const;

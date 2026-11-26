// RULES.bigCat: 빅캣 20초(시장 말썽 게이지 가득 → 거대해져 광장·큰길을 부숨 → 천창을 뚫고 지붕 위 끝 장면). 길이 m · 시간 초 · 빠르기 m/s.
// 쓰는 곳: lab/market/bigcat.ts(흐름·카메라·상인 도망) · bigcatBreak.ts(부서지는 좌판·천막·진열) · bigcatFx.ts(먼지·소리·화면 글).
// 크기: 실제 크기 어른(1.0, 어깨 0.25 m) → scale 배. 어깨 = 0.25 × scale ≈ 천막 높이(2.2 m) · 머리 끝 = 0.30 × scale(열린 가게 안 천장 2.5 m 보다 높아 가게 안으로는 못 들어감 = 큰길이 꽉 참).
import type { SizeStage } from './houseSize';

const SCALE = 8.5;

export const BIG_CAT_RULES = {
  secs: 20, // 날뛰는 시간(커지는 grow.secs 는 빼고)
  scale: SCALE,
  // 빅캣 한 칸(shared/houseScale useStages): 걷기·뛰기 m/s · 점프 높이(무거운 쿵 — 머리 끝 2.55 + 0.8 = 3.35, 처마·철골 보 4.0 아래 · 내려앉으면 둘레 와르르) · 카메라(뒤 dist m · 보는 점 height m · 내려다보는 각 pitch 도 · 화면 각)
  stage: {
    name: '빅캣', scale: SCALE, walk: 3.4, run: 7.2, acc: 1.7, turn: 0.95, jump: 0.8, fwd: 1.6, climb: 1, maxUp: 1.2, reach: 2,
    cam: { dist: 6.2, min: 2.6, max: 9, height: 1.9, pitch: 10, pad: 0.25, fov: 72, fovTall: 84, near: 0.12, tallDist: 1.25, tallHeight: 1.05, wide: 8 },
  } as SizeStage,
  // 커지기: secs 초 동안 1.0 → scale(로그로) · 빛 번쩍(flash 초) · 우르르(rumble 초) · 카메라가 뒤로 물러남
  grow: { secs: 1.5, flash: 0.55, rumble: 1.6, over: 0.06, squash: 0.1, wobble: 3 },
  // 커지는 자리: 번쩍 빛이 가장 밝을 때(at 초) 가까운 자리로 옮김(뒤 카메라가 큰길을 따라 물러날 수 있는 곳 · yaw 도 = 북쪽을 봄) ·
  //  카메라는 커지는 동안 pull 배 멀리(조금씩 원래대로, back 초) · 따라오는 빠르기 catch 배
  spots: [[12.6, -11.2, 180], [11.5, -21.8, 180]] as readonly (readonly [number, number, number])[],
  cam: { at: 0.14, pull: 1.35, back: 1.2, catch: 4 },
  // 날뛰는 곳 = 큰길 + 광장 + 광장 앞 가로길(그 밖은 보이지 않는 벽): [x0, x1, z0, z1] (three 좌표, 높이는 바닥부터 20 m)
  walls: [
    [9, 14, -0.3, 0.6], // 입구(남) — 밖으로 안 나감
    [9, 14, -28.4, -27.45], // 큰길 북쪽 끝(북 뒷골목 앞)
    [8.3, 9.0, -18.4, -14.4], // 가로길 서쪽
    [20.0, 20.7, -18.4, -6.6], // 광장·가로길 동쪽(옆길 앞)
  ] as readonly (readonly [number, number, number, number])[],
  // 부서지는 것(bigcatBreak): 구운 시장 면 가운데 zone 안 · 꼭짓점이 모두 yMax 아래 · 재질 mats(벽·바닥·셔터 빼고) 인 삼각형 → 이어진 덩어리 → 작은 것은 piece m 칸으로 묶어 조각 하나 ·
  //  조각을 cell m 칸(구역)으로 나눔: 고양이 몸(캡슐 + reach)이 구역에 닿으면 와르르 · 이웃 구역은 domino(늦음 초 · 세기 몫 · 몇 번까지)
  break: {
    zone: [[8.0, 15.0, -27.3, -0.3], [15.0, 20.0, -18.4, -6.6]] as readonly (readonly [number, number, number, number])[],
    yMax: 3.25, flat: 0.05, // 바닥 붙은 얇은 것(배수 덮개·자국, 높이가 flat 아래)은 그대로
    mats: ['pal', 'mk_wood', 'mk_crate', 'mk_heap', 'mk_fishice', 'mk_awning', 'mk_ply', 'mk_deck', 'lamp'] as readonly string[],
    piece: 0.45, big: 0.6, cell: 1.3, reach: 0.75, // reach = 몸 겉에서 이만큼(m) 안 구역까지(꼬리·발·어깨가 스침 — 큰길 가운데로 걸어도 양쪽 천막·진열 앞이 무너짐)
    domino: { delay: [0.12, 0.35] as readonly [number, number], power: 0.5, hops: 2, near: 1.45 },
    // 날림 세기(m/s): 몸으로 밀기 = body + 빠르기 × speedK · 앞발 = paw · 착지 쿵 = land(반지름 landR) · 위로 = up 몫 · 도는 빠르기(rad/s) spin · 크기 1 m 넘는 조각은 1/√크기로 덜 날림
    body: 2.6, speedK: 0.9, paw: 8.5, pawR: 3.2, land: 6, landR: 3.6, up: 0.75, spin: 7,
    // 조각 몸: 튀김(바닥에 부딪혀 남는 위 빠르기 몫) · 미끄럼 줄어듦(1/초) · 도는 것 줄어듦(1/초) · 이보다 느리면 눕혀 재움(settle 초)
    bounce: 0.22, slide: 5, roll: 4, rest: 0.35, settle: 0.28,
    kick: 1.4, // 누운 조각을 고양이가 밟고 지나가면 고양이 빠르기의 이 몫으로 차임
    light: 0.42, near: 1.1, // 조각 재질: 구운 빛이 이보다 어둡지 않게(뒤집힌 판 밑면이 새까맣지 않게) · 카메라에서 이 거리(m) 안 조각은 안 그림(화면을 가리지 않게)
    produce: 0.9, // 진열(귤·사과·생선·배추·무)은 조각보다 이만큼 더 세게 튐
  },
  // 화면 흔들림(trauma 0~1, 흔들림 = 세기² × amp m · 줄어듦 1/초): 발걸음 step · 와르르 crash · 착지 land · 커지기 grow
  shake: { amp: 0.32, decay: 1.5, step: 0.16, crash: 0.22, land: 0.7, grow: 0.55, stride: 1.9 },
  dust: { max: 80, life: 1.8, size: [1.1, 3.6] as readonly [number, number], alpha: 0.75, color: '#d9ccb8' }, // 납작한 뭉게 판(장 수 상한 · 초 · 처음→끝 크기 m · 진하기 · 색)
  // 끝: 시간이 다 되면 천창 가운데로 자동으로 뜀(최대 autoRun 초) → 천창 끝 장면(lab/market/marketEnd.ts)
  end: { autoRun: 4, sky: [13.2, -9.6] as readonly [number, number] },
  // 상인 도망 자리(날뛰는 곳 밖: 옆길·가로길 끝·북 뒷골목) — 고양이에서 가장 먼 곳으로 뜀
  flee: [[22, -3], [22, -11], [22, -24], [4.2, -16.4], [29, -16.4], [5, -28.6], [28.5, -28.6]] as readonly (readonly [number, number])[],
} as const;

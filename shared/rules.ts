// 게임 숫자는 전부 여기 한 곳에만 둔다. (계획.md 6장)
const EMOTE_COOLDOWN_SEC = 1.5; // 감정 표현 사이 최소 간격. 폰 단추 막기(emote)와 서버 검사(net.emoteSec)가 같은 값을 쓴다

export const RULES = {
  planet: {
    radius: 30, // 행성 반지름(게임 단위)
  },
  miner: {
    height: 0.35, // 개미만 한 광부 키
    walkSpeed: 2.2, // 초당 이동 거리
    runMultiplier: 1.6, // Shift 달리기 배율
    bodyRadius: 0.15, // 부딪힘 계산용 몸 반지름
    reach: 2.2, // 바위·교환소에서 이 거리 안이면 캐기·교환 버튼이 뜬다
  },
  cat: {
    baseLength: 0.6, // 처음 고양이 몸길이(사람만 한 크기, 광부 키의 1.7배). 자라면 catScale 배율
    feedReach: 0.9, // 고양이 몸(발자국) 가장자리에서 이 거리(+몸길이 0.5배) 안이어야 밥을 줄 수 있다
  },
  mining: {
    stonesPerHit: 1,
    guaranteedFirstHits: 3,
    maxHitsPerSec: 4,
    gemChance: 0.05,
    gemValue: 10,
  },
  // 곡괭이 (계획-v2 7장). 배열 번호 = 단계 - 1. 최대 10단계
  pickaxe: {
    maxLevel: 10,
    // 다음 단계로 올리는 값: upgradeFur[i]·upgradeOre[i] = (i+1)단계 → (i+2)단계 (9칸)
    upgradeFur: [3, 6, 9, 12, 15, 18, 21, 24, 27],
    upgradeOre: [20, 40, 60, 80, 100, 120, 140, 160, 180],
    // 캐기 힘: 한 번 칠 때 깎는 양이자 광석 값에 곱하는 배수
    power: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    // 치는 간격(초). 0.17 미만이면 광부 내려치기 순간(0.162초) 전에 다시 휘둘러 안 캐진다
    swingSec: [0.32, 0.3, 0.28, 0.26, 0.25, 0.24, 0.23, 0.22, 0.21, 0.2],
    // 곡괭이 머리 색 등급: 0 돌 · 1 구리 · 2 금 · 3 다이아 (src/miner/parts/colors.ts PICK_HEAD 번호)
    headTier: [0, 0, 1, 1, 1, 2, 2, 2, 3, 3],
  },
  // ── 거대 냥님(12배 넘어서) 보이는 방식. lab/mapGiant*.ts·mapSky.ts 가 읽는다. 북쪽 고양이 타워 등이 자리를 맞출 때도 여기 숫자를 본다
  giant: {
    // 입(머리 앞끝) z 한도: 12배 때 headZ12 → 40배 이상 headZFull 로 점점 눌려, 몸 중심이 그만큼 북쪽으로 밀려남(m, 맵 좌표)
    anchor: { mouthFrac: 0.42, startSize: 12, fullSize: 40, headZ12: -24, headZFull: -33 },
    bowl: { startSize: 25, fullSize: 60, minR: 3, maxR: 9, ahead: 3.5 }, // 큰 밥그릇: 입 앞(남쪽) ahead m, 반지름 minR→maxR
    eatEverySec: [9, 14] as [number, number], eatSec: 3.2, // 거대할 때 고개 숙여 그릇 먹는 간격·길이
    cam: { startSize: 30, fullSize: 55, backFrac: 1.05, backMax: 280, heightFrac: 0.1, faceFrac: 0.36, nearM: 24,
      heroStart: 70, heroFull: 130, heroH: 7, heroOver: 70, heroBackFrac: 0.4, heroLookFrac: 0.27, heroLookZ: 0.12, heroFov: 8 }, // 영웅 샷: 땅높이(m)·입에서 뒤로 물러날 몸길이 비율·바라볼 높이/앞뒤 비율·시야각 더함, // 올려다보기 카메라
    cloudY: 42, skyShowSize: 30, // 구름 층 높이(m), 구름·하늘이 나타나기 시작하는 크기
    shake: { startSize: 40, amp: 0.04, ampPerSize: 0.0012 }, // 땅 흔들림(m)
  },
  // 맵 시험장 카메라 후퇴 (lab/mapCamera.ts). 냥님이 커지면 거리·높이를 늘려 얼굴이 화면 위쪽 1/3에 들어오게
  camera: {
    refZoom: 7, // 기본 따라가기 거리(m). 사용자가 바꾼 확대 값은 이 위에 곱한다
    faceTopNdc: 0.9, // 냥님 머리 꼭대기가 화면 위에서 이 높이(-1~1)보다 아래로 오게
    maxPull: 14, // 후퇴 배율 상한
    fadeM: 24, // 앞마당 가장자리에서 이만큼 멀어지면 원래 거리
    smooth: 2.2, // 따라가는 빠르기(1/초)
  },
  // 화면 가로세로비에 따른 세로 시야각(도) (lab/mapLab.ts, viewFov). 가로로 넓을수록 줄여 PC 에서 냥님이 작아 보이지 않게
  view: {
    fovTall: 60, // 세로 화면(가로/세로 ≤ aspectTall)
    fovWide: 50, // 가로 화면(≥ aspectWide). 16:9 에서 이 값
    aspectTall: 1,
    aspectWide: 16 / 9,
  },
  // 털 (맵 시험장)
  fur: {
    maxCount: 40, // 바닥에 동시에 있는 털 덩어리 상한(넘으면 오래된 것부터 사라짐)
    baseRadius: 0.24, // 냥님 1배일 때 털 뭉치 반지름(m). 작은 솜털 느낌
    sizeGrow: 0.06, // 크기 배율이 1 커질 때마다 늘어나는 정도(아주 조금만 커짐)
    maxRadius: 0.5, // 털 뭉치 반지름 상한(m). 이 이상 커지면 바위처럼 보임
    color: 0xffeccf, // 털 색(밝은 크림)
    opacity: 0.9, // 살짝 비치는 정도(1 = 불투명)
  },
  exchange: { food: 3, churu: 30, rareChuru: 150 },
  weight: { food: 1, churu: 12, rareChuru: 60 },
  digestPerHour: 0.01,
  room: { capacity: 16 }, // 방 정원 = round.teamMax × 2

  // ── 여기부터 v2(평평한 마을 + 광산 내부) 숫자. 2026-11-06 추가. 위의 행성용 항목은 v0 예시용으로 그대로 둔다.
  // 지금 값은 lab/mapLab.ts·lab/mapWorld.ts 의 혼자 하는 흐름에서 옮겨 왔다(서버가 같은 숫자로 검사하도록).
  town: {
    catLength: 1.9, // 1배 고양이 몸길이(m). 크기 S 배면 1.9×S
    moveSpeed: 11, // 광부 걷기 최고 속도(m/초)
    runMul: 1.7, // 달리기 속도 = moveSpeed × runMul (PC Shift · 폰 달리기 단추). 서버 이동 검사도 이 속도까지 허용
    minerAnim: { walk: 1.5, run: 2.2 }, // 광부 setWalk 값(src/miner/miner.ts): 걷기 · 달리기(1.6 넘으면 발을 더 빨리 놀림)
    ore: {
      value: { stone: 1, copper: 3, gold: 10, diamond: 40 }, // 광석 하나 깨면 받는 값(× 곡괭이 단계)
      hp: { stone: 2, copper: 3, gold: 3, diamond: 3 }, // 몇 번 쳐야 깨지나(한 번에 곡괭이 단계만큼 깎임)
      respawnSec: 2.5, // 깨진 뒤 다시 생기는 시간(방마다 따로)
      reach: 1.6, // 광석에서 이 거리 안이어야 캐짐(m)
    },
    churuPrice: 5, // 츄르 1개 = 광석 값 5
    tributeMax: 12, // 한 번에 바치는 최대 츄르
    tributeSec: 0.8, // 조공 사이 최소 간격(초)
    // 조공 자리(얼굴 앞): 고양이 자리에서 남쪽으로 (몸길이×크기×0.5 + ahead), 반지름 base + 크기×perSize
    tributeZone: { ahead: 1.2, base: 2, perSize: 0.35 },
    feedMul: 1, // 츄르 1개가 고양이 몸무게에 주는 배율(성장 속도 조정용. 몸무게 값은 shared/growth.ts)
    // 냥님 몸 막힘 원 반지름 = 몸길이 × 크기 × lenFactor + pad (m). 시험장 밀어내기와 서버 털 자리가 같이 씀(catBodyRadius)
    catBody: { lenFactor: 0.38, pad: 0.6 },
    // 곡괭이 단계별 능력·값은 위 RULES.pickaxe 한 곳(pickaxeSpec·pickaxeUpgradeCost)
    // 냥님 방석: 크기가 커져도 단 윗면의 일부만 덮어 돌 테두리가 보이게(altar.ts 방석 반지름 기준)
    cushion: {
      baseR: 1.74, // 방석 모델의 기본 반지름(맵 배율 K 전 값). altar.ts 방석과 같아야 함
      maxFrac: 0.8, // 방석 반지름이 단 윗면 반지름의 이 비율을 넘지 않음
      depthRatio: 0.75, // 앞뒤(z) 길이 / 좌우(x) 길이
      heightGrow: 0.2, // 너비가 1 커질 때 높이가 따라 커지는 정도(폭신함 유지)
      maxHeight: 1.9, // 높이 배율 상한
    },
    fur: {
      ringGap: 1, // 털은 냥님 몸 막힘 원에서 이만큼 바깥부터(m)
      ringMin: 2, // 털이 떨어지는 고리의 최소 두께(m). 단 안쪽이 몸에 거의 닿아도 이만큼은 확보
      edgeGap: 1.5, // 앞마당 단 가장자리에서 이만큼 안쪽까지만(m)
      mapMargin: 1.5, // 맵 경계에서 이만큼 안쪽까지만(m)
      chancePerChuru: 0.04, // 츄르 1개 먹을 때 털이 떨어질 확률
      shedPerMin: 1, // 조공과 상관없이 1분에 평균 몇 번 털을 털어 내나(한 번에 3~5개)
      pickReach: 1.3, // 털에서 이 거리 안이면 주움(m)
      maxOnGround: 15, // 방 하나 바닥에 동시에 있을 수 있는 털
      lifeSec: 180, // 안 주우면 사라지는 시간
      maxPicksPerMin: 30, // 한 사람이 1분에 주울 수 있는 털
    },
    walletMax: { ore: 1_000_000, churu: 999, fur: 9_999 }, // 넘치지 않게 막는 상한
  },
  // 떠 있는 글자판(lab/mapWorld.ts sign): 카메라가 이 거리 안이면 투명, 거기서 fadeM 만큼 멀어질 때까지 서서히 나타남
  sign: { hideM: 6, fadeM: 4 },
  // 낮·노을·밤 시간대 빛 (src/world/timeOfDay.ts 가 키프레임 사이를 보간, lab/mapLook.ts 가 장면에 입힘). 시각은 한국 시각(KST), 주소 ?hour=20 으로 고정
  // 색은 눈에 보이는 sRGB 값. sunI=햇빛(밤엔 달빛) 세기, elev=해 높이(도), hemi*=하늘·땅 반사빛, fog*=안개색과 거리 배율(1=기본), skyTop·skyHor=하늘 위·지평선,
  // cloud=구름 색조, far=먼 풍경 그림 밝기(0~1), exp=톤매핑 노출, glow=가로등·창문 불빛 켜짐(0~1)
  tod: {
    hemiMin: 0.95, // 반구빛 세기 하한: 밤에도 고양이가 어둡게 묻히지 않게
    glowDay: 0.55, glowNight: 1, // 불빛 재질 밝기: 꺼졌을 때(낮) · 켜졌을 때(밤)
    bgMix: 0.25, // 장면 배경색 = 지평선색에서 위 하늘색 쪽으로 이만큼 섞음
    keys: [
      { t: 1, sun: 0x8fa4ff, sunI: 0.8, elev: 40, hemiSky: 0x6272b8, hemiGround: 0x343a5e, hemiI: 1.05, fog: 0x181e44, fogNear: 0.55, fogFar: 0.65, skyTop: 0x080d26, skyHor: 0x1a2250, cloud: 0x2c3560, far: 0.12, exp: 1.1, glow: 1 }, // 한밤
      { t: 5, sun: 0xb8a4d8, sunI: 0.9, elev: 14, hemiSky: 0x7d86c4, hemiGround: 0x4a4a66, hemiI: 1.0, fog: 0x7a7498, fogNear: 0.65, fogFar: 0.75, skyTop: 0x2c3772, skyHor: 0xd9908c, cloud: 0xb89aac, far: 0.35, exp: 1.05, glow: 0.7 }, // 새벽
      { t: 8, sun: 0xffe0b0, sunI: 2.2, elev: 26, hemiSky: 0xd0e0ff, hemiGround: 0x8f9a70, hemiI: 1.2, fog: 0xe6e4d6, fogNear: 0.9, fogFar: 0.9, skyTop: 0x6aa6e6, skyHor: 0xdde6ee, cloud: 0xfff2e6, far: 0.9, exp: 0.92, glow: 0 }, // 아침
      { t: 12, sun: 0xfff0d6, sunI: 2.7, elev: 62, hemiSky: 0xd6e8ff, hemiGround: 0x8a9a6a, hemiI: 1.3, fog: 0xdce9ee, fogNear: 1, fogFar: 1, skyTop: 0x4a98e0, skyHor: 0xbfe3f2, cloud: 0xffffff, far: 1, exp: 0.92, glow: 0 }, // 낮
      { t: 16, sun: 0xffd49a, sunI: 2.6, elev: 42, hemiSky: 0xcfe2ff, hemiGround: 0x8a9a6a, hemiI: 1.25, fog: 0xdfe6d0, fogNear: 1, fogFar: 1, skyTop: 0x4f9fe0, skyHor: 0xbfe3f2, cloud: 0xffffff, far: 1, exp: 0.92, glow: 0 }, // 오후(예전 황금빛 오후 값 그대로)
      { t: 17.7, sun: 0xffa874, sunI: 2.4, elev: 14, hemiSky: 0xe8c4b8, hemiGround: 0xa89070, hemiI: 1.55, fog: 0xc98a9a, fogNear: 0.75, fogFar: 0.8, skyTop: 0x4a3a8c, skyHor: 0xff9a62, cloud: 0xffa890, far: 0.6, exp: 1.0, glow: 0.9 }, // 노을(해넘이 17:20 직후)
      { t: 18.8, sun: 0x9a90e0, sunI: 1.1, elev: 22, hemiSky: 0x8a80c8, hemiGround: 0x5a4a6a, hemiI: 1.1, fog: 0x57487a, fogNear: 0.65, fogFar: 0.72, skyTop: 0x231f5c, skyHor: 0x9a5a8c, cloud: 0x8a6a9a, far: 0.3, exp: 1.0, glow: 1 }, // 해 진 직후(보랏빛)
      { t: 20.2, sun: 0x8fa4ff, sunI: 0.9, elev: 36, hemiSky: 0x6878c0, hemiGround: 0x3a4068, hemiI: 1.05, fog: 0x1f2750, fogNear: 0.6, fogFar: 0.7, skyTop: 0x0c1230, skyHor: 0x232c5c, cloud: 0x3a4470, far: 0.16, exp: 1.1, glow: 1 }, // 밤
    ],
  },
  // 명예의 전당 화면 (src/ui/hall.ts, lab/mapHall.ts). 서버 /hall 은 최근 7일(server/src/index.ts)을 준다
  hall: { topShow: 10, pastDays: 7, loadTimeoutMs: 4000 }, // 순위 몇 명까지 보일지 · 지난 기록 며칠 · 서버 기다리는 시간
  // 화면 UI (src/ui/statusBar·actionPanel·toast·oreTag, lab/mapPanel.ts). 값은 보이는 방식만 정한다(사고팔기 숫자는 위 town)
  ui: {
    buySteps: [1, 5], // 진상품 가게 단추: [1개] [5개] (+ [전부])
    tributeSteps: [1, 10], // 조공 단추: [1개] [10개] (+ [전부]. 전부도 한 번에 town.tributeMax 개까지)
    toastMax: 3, // 알림이 겹치면 최대 이만큼 쌓임
    toastSec: 1.8, // 알림 하나가 떠 있는 시간
    oreTagLift: 2, // 광석 머리 위 고리를 바닥에서 이만큼 위에(m)
    floatQuietSec: 1.5, // 처음 이 초 동안은 값이 바뀌어도 '+3' 을 띄우지 않음(처음 값 받아 올 때)
  },
  // 옷 갈아입기 (lab/mapOutfit.ts, src/miner/puff.ts, 서버 room.ts). 조공은 집사 정장을 입어야만 된다. 옷장 자리는 shared/mapPoints.ts wardrobe
  // AI 플레이어: 방 서버 안에서 도는 '사람 같은 광부'(shared/aiBrain.ts + server/src/roomBots.ts). 강화학습 대신 성격 + 습관 규칙.
  // 폰에는 진짜 사람과 똑같이 보인다(label 'none'). 명예의 전당·오늘의 집사·'전국 N명'에서는 서버가 뺀다.
  ai: {
    enabled: true,
    perRoom: 5, // 방마다 AI 수(동시에 접속해 있는 수는 session 규칙으로 3~5명 사이를 오감)
    label: 'none' as 'none' | 'mark', // 'mark' 면 이름 옆 작은 표시(폰 쪽 구현은 나중에)
    feedsShare: 0.5, // AI 가 바친 츄르 중 냥님 성장에 반영하는 몫(사람의 50%)
    activeSec: 150, // 진짜 사람의 움직임이 이 초 넘게 없으면 AI 는 모두 나가고 멈춘다(안전망. 보통은 그 전에 round.afkSec 로 방이 대기실이 됨)
    tickHz: 5, // AI 를 움직이는 횟수(초당)
    walk: [6.5, 8.5], // 걷기 속도 범위(m/초, 사람 최고 11 보다 느긋하게)
    runShare: 0.85, // 달릴 때는 사람 달리기 최고 속도의 이 비율
    reactSec: [0.3, 1.5], // 새 일을 시작하기 전 멈칫하는 시간(반응 지연)
    pauseChance: 0.05, // 걷다가 초당 이 확률로 멈칫(두리번)
    pauseSec: [0.4, 1.4],
    sessionMin: [15, 60], // 한 번 접속해 있는 시간(분)
    awaySec: [90, 480], // 나가 있는 시간(초)
    mineMistake: 0.12, // 광석 하나를 덜 캐고 떠날 확률
    keepOres: 10, // 살아 있는 광석이 이 개수 이하면 AI 는 캐지 않음(진짜 사람 몫)
    buyAt: [8, 40], // 광석이 이만큼 모이면 츄르 사러 감(범위 안 무작위)
    tributeAt: [2, 8], // 츄르가 이만큼 모이면 바치러 감
    followChance: 0.25, // 구경꾼이 가까운 진짜 사람 곁으로 가 보는 확률
    // 성격 5종. w = 다음에 할 일 가중치. 닉네임은 정해진 단어 번호(앞말, 뒷말)
    types: [
      { id: 'worker', nick: [4, 3], color: 1, runShare: 0.3, rest: [2, 6], emote: [60, 160], klutz: 0.03, w: { mine: 8, wander: 1, rest: 1, watch: 1 } }, // 부지런한 광부
      { id: 'watcher', nick: [11, 15], color: 4, runShare: 0.15, rest: [6, 20], emote: [40, 100], klutz: 0.05, w: { mine: 2, wander: 4, rest: 3, watch: 3 } }, // 구경꾼
      { id: 'talker', nick: [19, 8], color: 7, runShare: 0.4, rest: [3, 10], emote: [10, 30], klutz: 0.05, w: { mine: 3, wander: 3, rest: 2, watch: 2 } }, // 수다쟁이(감정 많이)
      { id: 'klutz', nick: [16, 1], color: 9, runShare: 0.5, rest: [2, 8], emote: [50, 120], klutz: 0.28, w: { mine: 4, wander: 4, rest: 1, watch: 1 } }, // 덜렁이(가끔 길 헤맴)
      { id: 'fan', nick: [8, 5], color: 10, runShare: 0.25, rest: [4, 12], emote: [20, 60], klutz: 0.04, w: { mine: 3, wander: 1, rest: 1, watch: 6 } }, // 냥님 덕후(앞마당에 오래)
    ] as const,
  },
  // 팀 대결(shared/round.ts, server/src/roomRound.ts): 방마다 두 팀이 각자 냥님을 키우는 판을 반복. 설계 docs/팀대결-설계.md
  round: {
    enabled: true,
    waitSec: 10, countSec: 3, playSec: 480, resultSec: 12, nextSec: 8, // 대기 · 3·2·1 · 진행(최대) · 결과 · 다음 판 기다림
    teamMin: 4, teamMax: 8, // 한 팀 인원(사람+AI). 모자라면 AI 로 채움
    targetSize: 5, // 이 크기에 먼저 닿으면 그 자리에서 승리(6=통통 끝. 12 로 올리면 왕냥 진화가 결승선)
    feedMul: 3, // 츄르 가치 배율(판이 8분 안팎에 끝나게. 시뮬 tools/round-sim.ts 로 맞춤)
    baseTeam: 5, // 이 인원일 때 feedMul 그대로, 인원이 다르면 baseTeam ÷ 인원을 곱함
    aiShare: 1, // AI 조공의 성장 반영 몫(사람과 같게)
    underdogRatio: 0.75, underdogMul: 1.25, // 우리 냥님 몸무게가 상대의 이 비율보다 작으면 츄르 가치 ×이 값
    finalSec: 60, finalMul: 2, // 남은 시간이 이 초 이하면 조공 가치 ×이 값
    tieSize: 0.01, // 크기 차가 이보다 작으면 몸무게로 비교
    goldAtSec: 240, // (보류) 황금 광맥이 나오는 시각
    msgSec: 1, // 두 팀 크기를 폰에 알리는 최소 간격(초)
    afkSec: 120, // 준비한 사람이 이 초 동안 아무것도 안 하면 쉬기로 돌린다(자리 비운 탭 때문에 판이 끝없이 도는 것 방지)
    idleKickSec: 600, // 준비도 안 하고 이 초 동안 아무것도 안 하면 연결을 끊는다(화면을 누르면 다시 접속). 빈 방은 서버가 잠든다
  },
  // 마을 남쪽 철길을 지나는 꼬마 기차(lasttrain.kr). 위치는 시계로만 계산(shared/train.ts) → 서버·폰 메시지 0개
  train: {
    periodSec: 180, // 몇 초마다 한 번 지나가나(시각 0 기준, 모두 같은 시간표)
    passSec: 16, // 지나가는 데 걸리는 시간(머리가 서쪽 끝에서 들어와 꼬리가 동쪽 끝으로 나갈 때까지)
    warnSec: 5, // 오기 이 초 전부터 차단기 내려오고 경보
    clearSec: 1.5, // 지나간 뒤 차단기가 올라가기까지
    z: 62.5, // 철길 가운데 z(m). 남쪽 대문(z 67)과 마을 사이
    len: 26, // 기차 길이(m)
    halfD: 1.6, // 기차·레일이 막는 폭의 절반(m)
    xMin: -31.5, xMax: 34.5, // 철길이 보이는 구간(양끝은 터널 입구 — 기차를 잘라서 숨김)
    roadHalfW: 2.6, // 건널목(큰길) 폭의 절반: 차단기가 막는 폭
    barrierDz: 2.4, // 차단기가 철길에서 앞뒤로 떨어진 거리
    marginServer: 1.5, // 서버는 이만큼 안쪽으로 줄여서 검사(시계 오차 여유)
    marginClient: 0.5, // 폰은 이만큼 넓게 밀어냄
    bellFar: 40, // 땡땡 소리가 들리는 거리(m)
  },
  outfit: {
    puffSec: 0.5, // 뿅 연기 길이(초)
    swapAt: 0.15, // 연기가 퍼진 뒤 이 초에 옷이 바뀜(연기에 가려서)
    reach: 3, // 옷장 앞(계산대 자리)에서 이 거리 안이면 옷장 카드가 뜸(m). 서버는 mapPoints.wardrobe.r 로 넉넉히 봄
    hintSec: 15, // 정장 없이 조공 자리에 가면 옷장 쪽 화살표를 이만큼 보여 줌(정장을 입으면 바로 꺼짐)
  },
  // 처음 30초 안내 (lab/mapGuide.ts)
  guide: { doneSec: 5 }, // 첫 조공 뒤 마무리 말풍선이 떠 있는 시간
  // 감정 표현 (src/ui/emote*.ts, lab/mapEmote.ts). 목록 8개는 src/ui/emotes.ts
  emote: {
    cooldownSec: EMOTE_COOLDOWN_SEC, // 감정을 또 띄우려면 기다리는 시간(어떤 감정이든 같이 적용)
    showSec: 2.5, // 말풍선이 머리 위에 떠 있는 시간
    npcAvgSec: 20, // 시험 NPC 한 명이 평균 이 초마다 한 번 무작위 감정을 띄움
  },
  net: {
    moveHz: 5, // 폰이 위치를 보내는 최대 횟수(초당, 움직일 때만)
    posHz: 5, // 방이 위치를 묶어서 뿌리는 횟수(초당)
    catSyncSec: 15, // 방 → 고양이 서버 합계 보내는 간격 · 방 알람 최대 간격(판 단계가 끝날 때는 그 시각에 깨어남)
    lobbySyncSec: 60, // 대기실(아무도 준비 안 함)일 때의 간격. 방이 그 사이 잠들 수 있게 길게
    saveSec: 300, // 지갑을 D1 에 저장하는 간격(나갈 때도 저장)
    msgPerSec: 20, // 한 사람이 보낼 수 있는 메시지(초당, 평균)
    msgBurst: 40, // 잠깐 몰아서 보낼 수 있는 양
    strikeMax: 60, // 한도 넘은 메시지가 이만큼 쌓이면 연결을 끊음
    speedSlack: 1.3, // 이동 속도 검사 여유(배)
    lagSec: 0.4, // 이동 검사에 더해 주는 지연 여유(초)
    reachSlack: 1.5, // 거리 검사 여유(m). 폰 화면과 서버 위치가 조금 다를 수 있어서
    cooldownSlack: 0.8, // 휘두르기 간격 검사 여유(0.8 = 20% 빨라도 봐줌)
    emoteSec: EMOTE_COOLDOWN_SEC, // 감정 표현 사이 최소 간격(위 상수. 폰 쪽 값은 emote.cooldownSec)
    maxRooms: 40, // 방 개수 상한(= 비용 상한). 40방 × 50명 = 2,000명
    friendSlots: 5, // 방마다 친구 링크용으로 비워 두는 자리
    holdSec: 10, // 방 배정 뒤 실제 접속까지 자리를 잡아 두는 시간
    topN: 20, // 오늘의 집사 순위에 보여 주는 사람 수
    nickWords: 100, // 닉네임 단어 목록 길이 상한(앞말·뒷말 각각)
    colors: 12, // 안전모 색 개수
  },
} as const;

const clampLv = (level: number) => Math.min(RULES.pickaxe.maxLevel, Math.max(1, Math.floor(level) || 1));

/** 곡괭이 단계별 능력 (범위 밖 단계는 1~최대로 맞춤) */
export function pickaxeSpec(level: number) {
  const i = clampLv(level) - 1;
  const p = RULES.pickaxe;
  return { level: i + 1, power: p.power[i], swingSec: p.swingSec[i], headTier: p.headTier[i] };
}

/** 다음 단계로 올리는 데 필요한 털·광석. 최대 단계면 null */
export function pickaxeUpgradeCost(level: number): { fur: number; ore: number } | null {
  const lv = clampLv(level);
  if (lv >= RULES.pickaxe.maxLevel) return null;
  return { fur: RULES.pickaxe.upgradeFur[lv - 1], ore: RULES.pickaxe.upgradeOre[lv - 1] };
}

/** 화면 가로세로비(가로/세로)에 맞는 세로 시야각(도). aspectTall 이하면 fovTall, aspectWide 이상이면 fovWide, 사이는 직선으로 */
export function viewFov(aspect: number): number {
  const v = RULES.view;
  if (!Number.isFinite(aspect)) return v.fovTall;
  const t = Math.min(1, Math.max(0, (aspect - v.aspectTall) / (v.aspectWide - v.aspectTall)));
  return v.fovTall + (v.fovWide - v.fovTall) * t;
}

/** 냥님 몸 막힘 원 반지름(m). 크기 size 배일 때 */
export function catBodyRadius(size: number): number {
  const b = RULES.town.catBody;
  return RULES.town.catLength * size * b.lenFactor + b.pad;
}

/** 몸집 배율: 2^log10(1 + 몸무게/1000) → 1만 2배, 10만 4배, 100만 8배, 1000만 16배 */
export function catScale(weight: number): number {
  return Math.pow(2, Math.log10(1 + Math.max(0, weight) / 1000));
}

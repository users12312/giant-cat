// 게임 숫자는 전부 여기 한 곳에만 둔다. (옛 계획은 docs/기록/)
const EMOTE_COOLDOWN_SEC = 1.5; // 감정 표현 사이 최소 간격. 폰 단추 막기(emote)와 서버 검사(net.emoteSec)가 같은 값을 쓴다

export const RULES = {
  // 광부 모델 기준 키(src/miner/miner.ts 가 이 값으로 크기를 잡는다)와 광부 시험장(lab/minerLab.ts) 값
  miner: {
    height: 0.35, // 모델 기준 키
    runMultiplier: 1.6, // 광부 시험장 달리기 동작 배율
  },
  mining: {
    maxHitsPerSec: 4, // 광부 시험장 캐기 간격
  },
  // 곡괭이 (docs/기록/계획-v2.md 7장). 배열 번호 = 단계 - 1. 최대 10단계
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
    cam: { ease: 0.9, startSize: 30, fullSize: 55, // ease: 앞마당↔올려다보기 시점이 바뀌는 빠르기(1/초). 예전 2.2 는 어지러워서 느리게(11-17)
 backFrac: 1.05, backMax: 280, heightFrac: 0.1, faceFrac: 0.36, nearM: 24,
      heroStart: 70, heroFull: 130, heroH: 7, heroOver: 70, heroBackFrac: 0.4, heroLookFrac: 0.27, heroLookZ: 0.12, heroFov: 8 }, // 영웅 샷: 땅높이(m)·입에서 뒤로 물러날 몸길이 비율·바라볼 높이/앞뒤 비율·시야각 더함, // 올려다보기 카메라
    cloudY: 42, skyShowSize: 30, // 구름 층 높이(m), 구름·하늘이 나타나기 시작하는 크기
    clouds: false, // 구름 층 켜기. 11-17 끔: 냥님이 서쪽·동쪽 둘이 되면서 구름이 두 냥님과 마을을 가려 답답해 보임(사장님 의견). 켜면 lab/mapClouds.ts 그대로
    shake: { startSize: 40, amp: 0.04, ampPerSize: 0.0012 }, // 땅 흔들림(m)
  },
  // 맵 시험장 카메라 후퇴 (lab/mapCamera.ts). 냥님이 커지면 거리·높이를 늘려 얼굴이 화면 위쪽 1/3에 들어오게
  camera: {
    refZoom: 7, // 기본 따라가기 거리(m). 사용자가 바꾼 확대 값은 이 위에 곱한다
    faceTopNdc: 0.9, // 냥님 머리 꼭대기가 화면 위에서 이 높이(-1~1)보다 아래로 오게
    maxPull: 14, // 후퇴 배율 상한
    fadeM: 24, // 앞마당 가장자리에서 이만큼 멀어지면 원래 거리
    smooth: 2.2, // 따라가는 빠르기(1/초)
    auto: false, // 카메라가 스스로 움직이기(냥님 곁 후퇴·냥님 쪽으로 돌리기·거대 전체 시점). 11-17 끔: 어지러움 → 사용자가 직접 끌어서 올려다보고(위아래 끌기) 휠·두 손가락으로 멀어진다
    zoomMax: 120, // 사용자가 멀어질 수 있는 최대 거리(m). 거대 냥님을 한눈에 보려고 40 → 120
    shakeMul: 0.25, // 화면 흔들림(땅 흔들림·타격·완벽 타격)을 카메라에 전하는 비율. 1 = 예전. 멀미 줄이려 낮춤(11-17)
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
  room: { capacity: 16 }, // 방 정원 = round.teamMax × 2

  // ── 여기부터 v2(평평한 마을 + 광산 내부) 숫자. 2026-11-06 추가. (둥근 행성 v0 숫자는 2026-11-12 삭제, git 이름표 v0-example 에 보존)
  // 지금 값은 lab/mapLab.ts·lab/mapWorld.ts 의 혼자 하는 흐름에서 옮겨 왔다(서버가 같은 숫자로 검사하도록).
  town: {
    catLength: 1.9, // 1배 고양이 몸길이(m). 크기 S 배면 1.9×S
    moveSpeed: 11, // 광부 걷기 최고 속도(m/초)
    runMul: 1.7, // 달리기 속도 = moveSpeed × runMul (PC Shift · 폰 달리기 단추). 서버 이동 검사도 이 속도까지 허용
    minerAnim: { walk: 1.5, run: 2.2 }, // 광부 setWalk 값(src/miner/miner.ts): 걷기 · 달리기(1.6 넘으면 발을 더 빨리 놀림)
    // 이동 느낌(lab/mapInput.ts): 속도가 목표를 따라가는 시간 상수(누를 때 accelSec · 뗄 때 stopSec, 초), 몸 돌리기 빠르기(1/초). 최고 속도는 그대로라 서버 검사와 상관없음
    accelSec: 0.06, stopSec: 0.05, turnK: 16,
    zoneKeep: 0.6, // 지금 대상인 행동 구역은 반지름 + 이만큼(m)까지 유지(경계에서 카드·단추 깜빡임 방지)
    ore: {
      value: { stone: 1, copper: 3, gold: 10, diamond: 40 }, // 광석 하나 깨면 받는 값(× 곡괭이 단계)
      hp: { stone: 2, copper: 3, gold: 3, diamond: 3 }, // 몇 번 쳐야 깨지나(한 번에 곡괭이 단계만큼 깎임)
      respawnSec: 2.5, // 깨진 뒤 다시 생기는 시간(방마다 따로)
      reach: 2.2, // 광석에서 이 거리 안이어야 캐짐(m). 서버 roomCheck.nearOre 도 이 값(+ net.reachSlack)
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
  // 냥님 목소리(lab/mapCatVoice.ts, 녹음 public/sounds). 확률은 한 번 일어날 때마다의 값
  catVoice: {
    volume: 0.8, // 전체 크기
    hearM: 22, // 1배 냥님 목소리가 들리는 거리(m). 크기 S 배면 × √S 까지 들림
    rateK: 0.15, rateMin: 0.55, // 클수록 낮게: 재생 빠르기 = 크기^-rateK (아래 한도 rateMin). 5배 ≈ 0.79, 40배 ≈ 0.57
    gapSec: 2.5, // 한 번 울고 나서 다음까지 최소 간격
    fedMine: 0.45, fedOther: 0.12, fedTrill: 0.6, // 먹이를 받았을 때 울 확률(내 것 · 남의 것), 그중 그르릉 비율
    idleMeow: 0.5, purrSec: 4, // 하품·기지개·앉기 뒤 야옹 확률 · 꾹꾹이 골골 길이(초)
  },
  tod: {
    hemiMin: 0.95, // 반구빛 세기 하한: 밤에도 고양이가 어둡게 묻히지 않게
    glowDay: 0.55, glowNight: 1, // 불빛 재질 밝기: 꺼졌을 때(낮) · 켜졌을 때(밤)
    bgMix: 0.25, // 장면 배경색 = 지평선색에서 위 하늘색 쪽으로 이만큼 섞음
    keys: [
      // 2026-11-12 밤·노을·아침 다듬기: 밤빛을 덜 파랗게(냥님이 파란 장난감처럼 보이던 것), 땅 반사빛은 가로등에 데워진 따뜻한 색, 노을 뒤는 분홍 대신 남보라 + 지평선 주황
      { t: 1, sun: 0xa4b2dc, sunI: 0.8, elev: 40, hemiSky: 0x7480aa, hemiGround: 0x5a4a40, hemiI: 1.05, fog: 0x181e44, fogNear: 0.55, fogFar: 0.65, skyTop: 0x080d26, skyHor: 0x1a2250, cloud: 0x2c3560, far: 0.12, exp: 1.1, glow: 1 }, // 한밤
      { t: 5, sun: 0xb4aad0, sunI: 0.9, elev: 14, hemiSky: 0x8088b8, hemiGround: 0x54505a, hemiI: 1.0, fog: 0x5e6488, fogNear: 0.65, fogFar: 0.75, skyTop: 0x2c3772, skyHor: 0xc88a7c, cloud: 0xa898a8, far: 0.3, exp: 1.05, glow: 0.7 }, // 새벽
      { t: 7.2, sun: 0xffc890, sunI: 2.0, elev: 12, hemiSky: 0xc8d6f2, hemiGround: 0x8c8a68, hemiI: 1.15, fog: 0xecdcc8, fogNear: 0.85, fogFar: 0.85, skyTop: 0x5e94da, skyHor: 0xf6cca6, cloud: 0xffe6d2, far: 0.85, exp: 0.95, glow: 0.1 }, // 해 뜰 때(황금빛 아침)
      { t: 8, sun: 0xffe0b0, sunI: 2.2, elev: 26, hemiSky: 0xd0e0ff, hemiGround: 0x8f9a70, hemiI: 1.2, fog: 0xe6e4d6, fogNear: 0.9, fogFar: 0.9, skyTop: 0x6aa6e6, skyHor: 0xdde6ee, cloud: 0xfff2e6, far: 0.9, exp: 0.92, glow: 0 }, // 아침
      { t: 12, sun: 0xfff0d6, sunI: 2.7, elev: 62, hemiSky: 0xd6e8ff, hemiGround: 0x8a9a6a, hemiI: 1.3, fog: 0xdce9ee, fogNear: 1, fogFar: 1, skyTop: 0x4a98e0, skyHor: 0xbfe3f2, cloud: 0xffffff, far: 1, exp: 0.92, glow: 0 }, // 낮
      { t: 16, sun: 0xffd49a, sunI: 2.6, elev: 42, hemiSky: 0xcfe2ff, hemiGround: 0x8a9a6a, hemiI: 1.25, fog: 0xdfe6d0, fogNear: 1, fogFar: 1, skyTop: 0x4f9fe0, skyHor: 0xbfe3f2, cloud: 0xffffff, far: 1, exp: 0.92, glow: 0 }, // 오후(예전 황금빛 오후 값 그대로)
      { t: 17.7, sun: 0xffa874, sunI: 2.4, elev: 14, hemiSky: 0xe8c4b8, hemiGround: 0xa89070, hemiI: 1.55, fog: 0xd49a80, fogNear: 0.75, fogFar: 0.8, skyTop: 0x3c4a9a, skyHor: 0xff9a62, cloud: 0xffa890, far: 0.6, exp: 1.0, glow: 0.9 }, // 노을(해넘이 17:20 직후)
      { t: 18.8, sun: 0xa8a6d4, sunI: 1.1, elev: 22, hemiSky: 0x8490c0, hemiGround: 0x6a5446, hemiI: 1.1, fog: 0x3e4a78, fogNear: 0.65, fogFar: 0.72, skyTop: 0x1c2a66, skyHor: 0xd88a5c, cloud: 0x9a7e8a, far: 0.3, exp: 1.0, glow: 1 }, // 해 진 직후(푸른 시간, 지평선만 주황)
      { t: 20.2, sun: 0xa4b4e0, sunI: 0.9, elev: 36, hemiSky: 0x7884b0, hemiGround: 0x5c4c42, hemiI: 1.05, fog: 0x1f2750, fogNear: 0.6, fogFar: 0.7, skyTop: 0x0c1230, skyHor: 0x232c5c, cloud: 0x3a4470, far: 0.16, exp: 1.1, glow: 1 }, // 밤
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
    sendGapSec: 0.3, // 온라인 사기·곡괭이 올리기를 서버에 보내는 최소 간격(초). 꾹 눌러도 도배 한도에 안 걸리게
  },
  // 입력(lab/mapInput.ts): 휠 확대는 zoom *= exp(휠 양 × wheelK). 줄 단위 휠(deltaMode 1)은 한 줄 = wheelLinePx 로 친다
  input: { wheelK: 0.0012, wheelLinePx: 33 },
  // 타격 반응(lab/mapFeel.ts): 폰 진동(ms) · 화면 떨림(m, 초) · 떠오르는 '+N'(초, 위로 오르는 px, 광석 위 높이 m)
  feel: { vibrateMs: 12, shakeM: 0.03, shakeSec: 0.08, floatSec: 0.7, floatPx: 46, floatLift: 1.6 },
  // 옷 갈아입기 (lab/mapOutfit.ts, src/miner/puff.ts, 서버 room.ts). 조공은 집사 정장을 입어야만 된다. 옷장 자리는 shared/mapPoints.ts wardrobe
  // AI 플레이어: 방 서버 안에서 도는 '사람 같은 광부'(shared/aiBrain.ts + server/src/roomBots.ts). 강화학습 대신 성격 + 습관 규칙.
  // 폰에는 진짜 사람과 똑같이 보인다(label 'none'). 명예의 전당·오늘의 집사·'전국 N명'에서는 서버가 뺀다.
  ai: {
    enabled: true,
    label: 'none' as 'none' | 'mark', // 'mark' 면 이름 옆 작은 표시(폰 쪽 구현은 나중에)
    activeSec: 150, // 진짜 사람의 움직임이 이 초 넘게 없으면 AI 는 모두 나가고 멈춘다(안전망. 보통은 그 전에 round.afkSec 로 방이 대기실이 됨)
    tickHz: 5, // AI 를 움직이는 횟수(초당)
    nickPool: 20, // AI 닉네임을 뽑는 단어 수(앞말·뒷말 각각. src/ui/nickWords.ts 목록 길이 이하)
    // ── 몸놀림
    speedK: [0.72, 0.95], // 걸음 빠르기 개인차(사람 최고 속도 대비)
    runShare: 0.85, // 달릴 때는 사람 달리기 최고 속도의 이 비율
    pauseChance: 0.05, // 걷다가 초당 이 확률로 멈칫(두리번). 솜씨가 좋을수록 덜
    pauseSec: [0.4, 1.4],
    swingSec: 0.34, swingJitter: [0.02, 0.3], // 곡괭이 간격 = swingSec + 흔들림(솜씨가 낮을수록 큼)
    // ── 광석 고르기
    greed: [0.3, 1.4], // 광석 값에 거는 지수: 솜씨 0 → 앞값(아무거나), 솜씨 1 → 뒷값(비싼 것만 노림)
    nearM: 12, // 이 거리(m)마다 고를 마음이 절반쯤으로 줄어듦(가까운 것부터)
    yieldM: 3, // 진짜 사람이 이 거리 안에 있는 광석은 비켜 준다
    quitChance: 0.2, // (1 - 솜씨) × 이 확률로 광석을 한 번만 치고 떠남
    lostChance: 0.25, // (1 - 솜씨) × 이 확률로 광산 가는 길에 엉뚱한 데를 들름
    suitKnow: 0.3, // 이 값 + 솜씨 의 확률로 '조공은 정장'을 처음부터 안다(모르면 한 번 헛걸음)
    // ── 판 흐름 읽기
    leadEase: 1.25, easeMul: 1.6, // 우리 냥님이 상대의 이 배보다 크면 느긋(딴짓 확률 × easeMul)
    leadPush: 0.85, pushMul: 0.4, // 이 배보다 작으면 바짝(딴짓 확률 × pushMul)
    lastTripSec: 35, // 판이 이 초보다 덜 남으면 캐러 가지 않고 냥님 곁에서 응원
    // ── 사람과 어울리기
    chatSec: [50, 140], // 혼자 감정을 띄우는 간격(초, 수다 성향이 클수록 짧아짐)
    hearM: 14, replySec: [0.8, 2.5], // 이 거리 안 사람의 감정에 이 초 뒤 답함
    greetM: 5, greetGapSec: [40, 120], // 이 거리 안에 사람이 오면 인사, 다음 인사까지 간격
    // 성격 표. w = 뽑힐 비중 · skill = 솜씨 범위(0~1) · run = 구간마다 달릴 확률 · react = 새 일 전 멈칫(초)
    //   idle = 한 바퀴마다 딴짓 확률 · social = 감정에 답·인사할 확률 · carry = 츄르 이만큼어치가 모이면 사러/바치러 감
    personas: [
      { id: 'pro', w: 2, skill: [0.75, 1], run: 0.8, react: [0.2, 0.6], idle: 0.04, social: 0.25, carry: [5, 9] }, // 고수: 빠르고 말수 적음
      { id: 'steady', w: 4, skill: [0.45, 0.75], run: 0.5, react: [0.4, 1.2], idle: 0.1, social: 0.4, carry: [3, 6] }, // 꾸준한 사람
      { id: 'chatty', w: 2, skill: [0.3, 0.6], run: 0.4, react: [0.5, 1.5], idle: 0.22, social: 0.9, carry: [2, 5] }, // 수다쟁이
      { id: 'newbie', w: 3, skill: [0.05, 0.35], run: 0.2, react: [0.8, 2.4], idle: 0.25, social: 0.5, carry: [1, 3] }, // 초보: 느리고 자주 헤맴
      { id: 'fan', w: 1, skill: [0.3, 0.6], run: 0.3, react: [0.6, 1.6], idle: 0.4, social: 0.7, carry: [2, 4] }, // 냥님 구경을 좋아함
    ],
  },
  // 팀 대결(shared/round.ts, server/src/roomRound.ts): 방마다 두 팀이 각자 냥님을 키우는 판을 반복. 설계 docs/팀대결-설계.md
  round: {
    enabled: true,
    waitSec: 10, countSec: 3, playSec: 480, resultSec: 12, nextSec: 8, // 대기 · 3·2·1 · 진행(최대) · 결과 · 다음 판 기다림
    teamMin: 4, teamMax: 8, // 한 팀 인원(사람+AI). 모자라면 AI 로 채움
    targetSize: 12, // 이 크기에 먼저 닿으면 그 자리에서 승리(12 = 왕냥 진화가 결승선. 한 맵 대결 docs/한맵-계획.md 8장)
    feedMul: 9.6, // 츄르 가치 배율. 12배 목표에서 AI 만으로 약 6분 25초에 끝나게 맞춘 값(tools/round-sim.ts 가 끝에 후보를 찍어 줌). 11-15 광석 다툼·연속·대박을 넣고 8.5 → 8.0. 11-15 광산 방 3개·광석 36개(더 멀어짐) 8.0 → 9.0(300판 평균 384초, 승률 반반). 11-16 낚시를 넣고(AI 일부가 낚시, 광석 값의 약 19%) 9.0 → 9.6(300판 평균 382~386초, 팀0 승 46~48%)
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
  // 반짝 광맥(계산 shared/vein.ts · 서버 server/src/roomVein.ts · 화면 lab/mapVein.ts). 판 시작 firstSec 뒤 처음, 그 뒤 everySec 마다
  // 광석 하나가 lastSec 동안 반짝: 값이 종류와 상관없이 value 로 바뀌고(다이아 40 보다 조금 비쌈 — 입구 쪽 돌이 뽑혀도 똑같이 뛰어갈 만하게), 깨져도 respawnSec 만에 다시 생김. 두 팀은 같은 번호. 혼자 모드는 화면을 연 때부터 셈
  vein: {
    firstSec: 25, everySec: 35, lastSec: 15,
    value: { stone: 30, copper: 45, gold: 45, diamond: 45 }, respawnSec: 0.4, // 돌은 2번에 깨져서 조금 낮게(한 번 칠 때 버는 값이 같게)
    botEvery: 3, // AI 는 무리 안 번호(0부터)가 이 수로 나눠떨어지는 사람만 광맥으로 달려감(약 1/3)
  },
  // 신바람(계산 shared/fever.ts · 막대 src/ui/fever.ts · 연결 lab/mapFever.ts). 한 번 칠 때마다 지난 타격 뒤 지난 시간(최대 gapCapSec)÷fillSec 만큼 참
  // → fillSec 동안 끊기지 않고 캐면 가득. graceSec 넘게 안 치면 초당 decayPerSec 씩 줄어듦. 가득 차면 feverSec 동안 치는 간격 × swingMul,
  // 받는 값 × valueMul(반짝 광맥과 곱함). 끝나면 0부터. 신바람 중엔 휘두르는 동작도 1/swingMul 배 빠르게(내려치는 순간이 다음 휘두르기 전에 오게)
  fever: { fillSec: 18, gapCapSec: 3, graceSec: 4, decayPerSec: 0.15, feverSec: 8, swingMul: 0.5, valueMul: 1.25 },
  // 광석 다툼·연속 채굴·대박(계산 shared/oreClaim.ts 한 곳 → 서버 server/src/roomClaim.ts · 혼자 모드 lab/mapLab.ts · 가상 시합 tools/*-sim.ts).
  // 광석이 깨지면 더 많이 깎은 팀(같으면 마지막에 친 팀)에서 가장 많이 깎은 사람이 가져간다. 가져갈 때마다 연속 +1,
  // 마지막으로 가져간 뒤 streakSec 안에 다음을 못 가져가면 처음부터. streak 표 = [이 연속부터, 값 ×]. 깨질 때 jackpotChance 확률로 값 ×jackpotMul.
  // 값 = 광석 값 × 곡괭이 힘 × 신바람 × 반짝 광맥(값 바꿈) × 연속 × 대박 → 마지막에 한 번 반올림
  oreClaim: {
    streakSec: 6,
    streak: [[3, 1.1], [6, 1.2], [10, 1.3]] as readonly (readonly [number, number])[],
    jackpotChance: 0.07, jackpotMul: 2,
  },
  // 낚시(계산 shared/fish.ts 한 곳 → 서버 server/src/roomFish.ts · AI server/src/roomBots.ts · 화면·혼자 모드 lab/mapFish.ts · 가상 시합 tools/*-sim.ts).
  // 남쪽 호수 나루 끝(shared/mapPoints.ts fishSpot)에서 던지면 waitSec 사이 아무 때나 문다(서버만 앎, 무는 순간 'bite').
  // 무는 시각 기준 -earlySec ~ +windowSec(+ 통신 여유 slackSec) 안에 당기면 kinds 중 하나(p 확률)를 낚아 value 만큼 광석. 곡괭이·신바람·광맥·연속·대박 배수 없음
  fish: {
    kinds: [
      { id: 'small', p: 0.7, value: 6 }, // 작은 물고기
      { id: 'big', p: 0.25, value: 15 }, // 큰 물고기
      { id: 'gold', p: 0.05, value: 40 }, // 황금 물고기
    ],
    waitSec: [2.5, 6] as readonly [number, number], // 던진 뒤 무는 때(이 사이 고르게)
    earlySec: 0.15, windowSec: 1.0, slackSec: 0.4, // 당기기 판정 창(서버는 slackSec 까지, 혼자 모드는 windowSec 까지)
    cancelM: 1.5, // 던진 자리에서 이만큼 넘게 움직이면 낚시를 그만둠(조용히)
    castGapSec: 0.6, // 한 번 끝나고 다시 던지기까지 쉬는 시간
    spotR: 1.6, // 나루 끝 낚시 자리 반지름(m). 서버는 + net.reachSlack
    // AI: 캐러 가는 대신 낚시하러 갈 확률(성격 id 별: 초보 newbie·구경꾼 fan 0.35, 고수 pro 0.05, 나머지는 그 사이)
    ai: { newbie: 0.35, fan: 0.35, chatty: 0.2, steady: 0.12, pro: 0.05 } as Readonly<Record<string, number>>,
    aiCasts: [3, 6] as readonly [number, number], // 한 번 가면 던지는 횟수
    aiReact: [0.25, 0.75] as readonly [number, number], // AI 가 무는 걸 보고 당기기까지(초)
    aiMiss: 0.3, // (1 - 솜씨) × 이 확률로 놓침(반은 너무 일찍, 반은 늦게)
  },
  // 마을 둘레를 한 바퀴 도는 꼬마 기차(lasttrain.kr). 위치는 시계로만 계산(shared/train.ts) → 서버·폰 메시지 0개.
  // 선로는 늘 벽이고 건널목 2곳(남쪽 큰길·광산 입구 앞)만 뚫려 있다. 건널목은 기차가 오기 warnSec 전 ~ 꼬리가 지나고 clearSec 뒤까지 닫힌다
  train: {
    on: false as boolean, // 한 맵 대결에서는 기차를 끈다(코드는 남김). false 면 shared/train.ts 의 막힘·기다림 판정이 모두 '없음'
    periodSec: 120, // 몇 초마다 한 바퀴 도나(시각 0 기준, 모두 같은 시간표). 한 바퀴(약 47초) 뒤 나머지는 서쪽 산 속에서 쉰다
    speed: 8, // 달리는 속도(m/초). 광부 걷기 11 · 달리기 18.7 보다 느리다
    warnSec: 3, // 머리가 건널목에 닿기 이 초 전부터 경보등·차단기
    clearSec: 1.5, // 꼬리가 건널목을 빠져나간 뒤 차단기가 다 올라가기까지
    armSec: 1.2, // 차단기가 내려오는(올라가는) 데 걸리는 초
    shutAt: 0.7, // 차단기가 이만큼(0~1) 내려오면 건널목이 벽이 된다
    len: 26, // 기차 길이(m)
    halfD: 1.6, // 기차·레일이 차지하는 폭의 절반(m). 여기에 marginClient 를 더한 띠가 늘 벽
    // 고리 모양(세계 m): 서·동 변 x, 북·남 변 z, 모서리 반지름. 남쪽 변 서쪽 끝(x = ridgeX)에서 산 속 터널을 나오고, 서쪽 변 남쪽 끝(intoZ 부터 휨)에서 산으로 들어간다
    west: -26, east: 27.5, north: -65, south: 62.5, cornerR: 10,
    ridgeX: -30.8, // 서쪽 산 밑단(터널 입구 면). 이보다 서쪽(산 속)의 기차는 잘라서 숨긴다
    intoZ: 44, // 서쪽 변이 산 쪽으로 휘기 시작하는 z
    hiddenM: [16, 14], // 산 속 숨은 길: 들어간 뒤 곧게 / 나오기 전 곧게(m). 합이 기차 길이보다 넉넉해야 쉬는 동안 다 숨는다
    mineZ: 17.6, // 광산 건널목 가운데 z(광산 입구와 같은 줄)
    mineCrossW: 8, // 광산 건널목 폭(m, 입구 폭과 같게)
    roadHalfW: 2.6, // 남쪽 큰길 건널목 폭의 절반(m)
    barrierDz: 2.4, // 차단기가 선로 가운데에서 앞뒤로 떨어진 거리 = 닫힌 건널목이 막는 폭의 절반
    marginClient: 0.5, // 폰은 이만큼 넓게 밀어냄
    serverSlackSec: 0.6, // 서버는 건널목 닫힌 시간을 앞뒤로 이만큼 줄여서 본다(시계 오차·전송 지연 여유)
    botLookSec: 2, // AI 는 건널목이 이 초 안에 닫히면 들어가지 않고 앞에서 기다린다
  },
  // 한 맵 대결(docs/한맵-계획.md): 서쪽 주황 팀 · 동쪽 파랑 팀이 같은 마을·광산에서 각자 냥님을 키운다. 자리(좌표)는 shared/mapPoints.ts TEAM_POINTS
  duel: {
    teamHat: [0xffa85c, 0x7fc4ff], // 팀 안전모 색(팀 번호 순: 0 주황 · 1 파랑). 화면은 MinerInfo.team 으로 이 색을 쓴다
    hatIndex: [4, 1], // 서버가 MinerInfo.color 에 넣는 안전모 색 번호(lab/mapOnline.ts HATS 에서 teamHat 과 같은 색). 폰이 보낸 색은 무시
    dayCoat: false, // 하루 무늬의 털 색(색조·채도·명도)을 대결에서도 쓸지. false = 주황 팀은 기본 주황, 파랑 팀은 회색으로 고정(회색 무늬인 날 두 냥님이 똑같아 보이던 것을 막음). 눈·코 색은 그날 것 그대로
    rivalCoatSat: 0.35, // 상대(파랑) 냥님 털 채도(coatShader uSat, 1 = 그대로). 회색 줄무늬 느낌 — 사진 보고 맞춤
    rivalCoatVal: 0.8, // 파랑 팀 냥님 털 밝기(coatShader uVal, 1 = 그대로). 노을빛에서 회색이 갈색으로 보여 주황 냥님과 헷갈리지 않게 조금 어둡게
    daisR: 13.2, // 냥님 돌 단 반지름(m). 앞쪽 반원만 보이고 뒤는 풀밭(뒷마당)으로 이어짐. 털은 이 단의 걷는 땅 쪽에만 떨어진다
  },
  outfit: {
    puffSec: 0.5, // 뿅 연기 길이(초)
    swapAt: 0.15, // 연기가 퍼진 뒤 이 초에 옷이 바뀜(연기에 가려서)
    reach: 3, // 옷장 앞(계산대 자리)에서 이 거리 안이면 옷장 카드가 뜸(m). 서버는 mapPoints SHOPS.wardrobes 의 r 로 넉넉히 봄
    hintSec: 15, // 정장 없이 조공 자리에 가면 옷장 쪽 화살표를 이만큼 보여 줌(정장을 입으면 바로 꺼짐)
  },
  // 새 광부 고양이 움직임(src/miner/cat2*.ts, 시험장 lab/cat2.html, 설계 docs/꼬리잡기-설계.md 3장). 각도 라디안, 길이 모델 키 1.06 기준, 시간 초.
  // 용수철은 진동수 Hz · 감쇠비 ζ(1 = 안 튐, 낮을수록 출렁). 숫자 근거는 docs/기록/조사-움직임-1117.md
  cat2Anim: {
    walkEase: 10, // 걷기 빠르기 따라가는 빠르기(클수록 바로)
    stepRate: 10.5, stepRateRun: 5, stepRateSprint: 8, // 걸음 박자(라디안/초 → 걷기 초당 3.3걸음, 달리기 5~6걸음)
    bob: 0.03, bobRun: 0.03, // 걸음마다 통통 뜨는 높이(키의 3~6%)
    stepSquash: 1.35, stepSquashRun: 1.7, // 발 디딜 때 찌그러짐 세기(용수철에 주는 속도)
    squashHz: 2.6, squashZ: 0.28, // 찌그러짐 용수철(젤리처럼 흔들리다 멈춤)
    breathe: 0.022, breatheSec: 3.1, // 숨쉬기: 키 ±2.2%, 한 번에 3.1초(성격 따라 ±)
    weightMin: 8, weightMax: 12, weightRoll: 0.05, // 무게 옮기기: 이 간격마다 한쪽 발로(몸 3도)
    // 기울기: 가속도에 반응. atan2(가속, 9.8) × accLean, 상한 leanMax(22도). 게임 속도(m/초)는 너무 빨라 walkMps(걷기 값 1당 m/초)로 바꿔 잼
    walkMps: 2.4, motionMps: 0.3, accLean: 0.5, leanMax: 0.384, leanHz: 3, leanZ: 0.6,
    leanWalk: 0.08, leanRun: 0.16, // 달리는 동안 늘 조금 앞으로
    lurchHz: 3.5, lurchZ: 0.4, lurchGain: 0.012, lurchMax: 0.33, // 급정지·급출발: 윗몸이 관성으로 쏠렸다 출렁(12~20도)
    startCrouch: 1.6, // 출발할 때 웅크림(찌그러짐 용수철에 주는 속도)
    waddle: 0.085, rollHz: 1.8, rollZ: 0.65, // 좌우 뒤뚱(±5도)
    wobHz: 1.2, wobZ: 0.3, wobGain: 0.9, // 윗몸이 한 박자 늦게 따라와 출렁
    armOut: 0.12, armSwing: 0.55, armSwingRun: 0.45, // 팔 벌림(기본)·걸을 때 앞뒤 흔들기
    flailOut: 0.85, flailWave: 0.4, // 달리면 팔을 옆으로 들고 휘적휘적
    stride: 0.07, strideRun: 0.06, footLift: 0.05, footLiftRun: 0.05, // 발 종종걸음
    // 꼬리 5마디 용수철 사슬(뿌리 tailHz, 끝으로 갈수록 ×tailFall → 늦게 휨). 방향 틀기·옆 가속에 늦게 따라옴
    tailHz: 3.6, tailZ: 0.45, tailFall: 0.8, tailAcc: 0.035, tailLiftV: 0.12, tailMaxJ: 0.75,
    tailWag: 0.22, tailWagRun: 0.12, tailIdle: 0.13, tailIdleSec: 2.4, // 살랑(걸음 반 박자 · 가만히 느리게)
    tailFloor: 0.05, // 꼬리 끝이 땅(발바닥)보다 이만큼 위
    // 귀 2마디: 위아래 가속에 끝이 접혔다 펴짐, 착지 때 파닥
    earHz: 8, earZ: 0.42, earTipHz: 6.5, earTipZ: 0.35, earAcc: 0.022, earTwitchMin: 2.5, earTwitchMax: 7, earTwitch: 0.45,
    // 작은 짓(가만히 있을 때): 두리번·귀 털기·꼬리 끝 까딱·발 구르기, 기지개는 따로 드물게
    fidgetMin: 5, fidgetMax: 15, stretchMin: 30, stretchMax: 60, stretchSec: 1.7,
    // 눈: 깜빡임 간격 · 감기 · 뜨기 · 쌍깜빡임 확률 · 시선 옮길 때 깜빡임 확률 · 작은 떨림(초당 번, 눈 반지름 비율)
    blinkMin: 2, blinkMax: 6, blinkClose: 0.08, blinkOpen: 0.14, doubleBlink: 0.12, gazeBlink: 0.2, jitterHz: 1.5, jitter: 0.05,
    eyeShift: 0.55, // 눈동자 옮김(눈 반지름 비율, 점 눈이라 눈 전체가 옮겨 감)
    // 시선: 눈 먼저 → 20도 넘으면 고개(최대 50도) → 그 넘으면 몸 비틀기
    headStart: 0.35, headMax: 0.87, headHz: 2.2, bodyMax: 0.4, bodyHz: 1.1, lookSec: [2, 4] as readonly [number, number],
    moodSec: 0.25, // 감정 바뀌는 시간
    vary: 0.15, sizeVary: 0.06, // 캐릭터마다 빠르기 ±15% · 크기 ±6%
    // 놀이 동작 길이(꼬리 뺏기 rules.tailTag 과 맞춤): 덮치기 예비·돌진 · 성공 · 빗나감 · 뺏김(반응 늦음 포함) · 구르기 셋 · 다시 자람
    lungeWind: 0.12, lungeDash: 0.25, hitSec: 0.6, holdScale: 1.45, holdY: 1.0, missSec: 0.35, missGetUp: 0.3, stolenDelay: 0.05, stolenSec: 0.25,
    tumbleRoll: 0.3, tumbleLie: 0.5, tumbleUp: 0.5, growSec: 0.4, safeHz: 8, sadSec: 2.2,
    lungeStretch: 0.28, lungeLean: 0.95, // 돌진 때 몸 늘어남(키 배율 +) · 앞으로 눕기
    // hitSec = 뺏은 꼬리를 왼손에 번쩍 든 시간(11-18: 0.4 → 0.6, 뺏는 순간이 잘 보이게) · holdScale = 그때 꼬리 크기 배율(처음에 더 크게 튐) · holdY = 든 꼬리 뿌리 최소 높이(모델 키 1.06 기준, 머리 위로)
    carrySway: 0.6, // 든 꼬리 출렁(몸 가속에 반응하는 세기)
    hopSec: 0.62, hopHeight: 0.3, // 깡충(작은 기쁨, Miner.hop)
    jumpSec: 0.85, jumpHeight: 0.6, // 점프
    crouch: 0.16, landSquash: 5, // 뛰기 전 웅크림 · 착지 납작
    swingSec: 0.27, swingHit: 0.62, tossSec: 0.55, tossRel: 0.56, // 곡괭이질·던지기 길이(초)와 타격·손 떠나는 순간(0~1)
    cheerSec: 1.6, cheerHops: 3, cheerHeight: 0.13, // 기뻐하기: 만세하며 통통 세 번, 눈은 ^^
    pickScale: 0.72, // 곡괭이 크기(말랑이 손 기준 모양을 이 몸에 맞게)
    graySat: 0.12, grayVal: 0.85, // 파랑 팀: 주황 털을 이 채도·밝기의 회색으로(냥님 rivalCoat* 0.35 는 작은 몸에선 갈색으로 보여 더 차갑게)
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
    // 메시지 한도: 정상 플레이의 가장 바쁜 순간 = 신바람 + 곡괭이 10단계(0.2초 × 0.5 = 초당 10번 치기) + 이동(moveHz 5) + 털 묻기(같은 털 0.6초마다) ≈ 초당 16~17개, 신바람은 8초.
    // 15/30 이면 8초 동안 모자라는 몇 개를 물통(30)이 메운다. 8/15 로 낮추면 신바람 치기가 버려진다(웹소켓 메시지 20개 = 요금 요청 1번)
    msgPerSec: 15, // 한 사람이 보낼 수 있는 메시지(초당, 평균)
    msgBurst: 30, // 잠깐 몰아서 보낼 수 있는 양
    strikeMax: 60, // 한도 넘은 메시지가 이만큼 쌓이면 연결을 끊음
    strikeForgivePerSec: 1, // 도배 벌점이 초당 이만큼 줄어든다(오래 접속해도 가끔 넘친 것이 쌓여 끊기지 않게)
    speedSlack: 1.3, // 이동 속도 검사 여유(배)
    lagSec: 0.4, // 이동 '저축' 상한에 한 번만 더해 주는 지연 여유(초). 메시지마다 더하지 않는다(더하면 잘게 쪼개 보내 빨라짐)
    moveBankSec: 1.5, // 이동 '저축' 상한(초): 지난 시간만큼 채우고 움직인 만큼(거리 ÷ 최고 속도) 뺀다. 오래 서 있다 움직여도 한 번에 이 초 + lagSec 치까지만.
    // 폰은 초당 5번 보내므로(달리기 0.2초 = 3.7m = 0.15초 치) 저축은 늘 가득에 가깝고, 통신이 밀려 메시지 서너 개가 한꺼번에 와도(1.5초 치까지) 받아들인다
    pathStepM: 0.5, // 이동 선분 중간을 이 간격으로 걷는 땅인지 본다(물 건너기·광산 벽 통과 막기)
    pathGapM: 1.2, // 선분 중간의 못 가는 곳이 이 길이 이하면 봐준다(모퉁이를 살짝 가로지르는 정상 이동). 나루 사이 물은 16m
    readyGapSec: 3, // 준비·쉬기를 바꾼 뒤 다시 바꾸려면 기다리는 시간(켰다 껐다로 저장·방송을 남발 못 하게). 화면은 '잠깐만요'
    ipConnMax: 48, // 주소(IP) 하나가 동시에 가질 수 있는 접속(전체 방 합). 같은 학교 와이파이 반 친구들을 생각해 넉넉히
    snapSec: 3, // 자유 시간에 조공·광석 깨짐이 있으면 이 초 안에 방 상태를 저장(방이 잠들었다 깨도 냥님·광석이 되돌아가지 않게)
    saveGapSec: 30, // 나간 사람 저장을 모아 D1 에 쓰는 최소 간격(같은 사람은 한 줄로 합침 → 나갔다 들어오기를 반복해도 한 사람 쓰기는 이 간격에 한 번. 방이 비면 바로)
    reachSlack: 1.5, // 거리 검사 여유(m). 폰 화면과 서버 위치가 조금 다를 수 있어서
    cooldownSlack: 0.8, // 휘두르기 간격 검사 여유(0.8 = 20% 빨라도 봐줌)
    emoteSec: EMOTE_COOLDOWN_SEC, // 감정 표현 사이 최소 간격(위 상수. 폰 쪽 값은 emote.cooldownSec)
    maxRooms: 40, // 방 개수 상한(= 비용 상한). 40방 × 16명(room.capacity) = 640명
    friendSlots: 5, // 방마다 친구 링크용으로 비워 두는 자리
    holdSec: 10, // 방 배정 뒤 실제 접속까지 자리를 잡아 두는 시간
    topN: 20, // 오늘의 집사 순위에 보여 주는 사람 수
    nickWords: 100, // 닉네임 단어 목록 길이 상한(앞말·뒷말 각각)
    colors: 12, // 안전모 색 개수
  },
  // ── 새 한 바퀴 시제품(혼자 모드 ?loop=2 만. 온라인·서버는 안 씀). 화면 lab/loop2*.ts, AI lab/mapNpc.ts(l2), 성장식 shared/growth.ts expGrowSize.
  // 흐름: 박자 맞춰 캐기 → 값이 바로 '츄르 짐'으로 등에 쌓임 → 냥님 얼굴 앞에서 [먹이기] 한 번에 쏟기. 가게·곡괭이 상점·털·정장 없음. 곡괭이는 캔 양으로 저절로 진화.
  // 경제 숫자는 가상 계산으로 잡고 실제 혼자 모드(?loop=2&npc=14, 사람은 가만히)를 9분 돌려 고쳤다(아래 pickAt·fullFood 주석).
  loop2: {
    // ── 타이밍 캐기: 고리가 beatSec 마다 줄어들어 과녁에 닿는다(박자 고정 → 리듬). 박자 하나에 한 번만 친다(같은 박자에 또 누르면 무시)
    beatSec: 0.7,
    perfectSec: 0.09, goodSec: 0.2, // 박자에서 이 초 안이면 완벽 / 좋음, 그 밖은 빗나감
    hitMul: { perfect: 3, good: 1.6, miss: 0.7, hold: 1 }, // 한 번 칠 때 깎는 양 배수(곡괭이 힘에 곱함). hold = 꾹 누르기만 할 때 박자마다 저절로
    comboStep: 0.25, comboMax: 2, // 완벽이 이어질 때마다 배수 +comboStep(최대 comboMax 배). 빗나감·꾹 누르기면 처음부터, 좋음은 그대로
    holdAfterSec: 0.45, // 누른 채로 이 초가 지나면 '꾹 누르기'로 보고 박자마다 저절로 친다
    swingRate: 2, // 휘두르기 동작 빠르기(누르는 순간 바로 맞게)
    oreHpMul: 3, // 광석 체력 = rules.town.ore.hp × 이 값(돌 6 · 나머지 9)
    oreValue: { stone: 2, copper: 3, gold: 5, diamond: 8 }, // 광석 하나 깨면 짐에 들어가는 츄르(× 곡괭이 힘)
    // ── 곡괭이 1~10단계(배열 번호 = 단계 - 1). 이번 판에 캔 양(누적)이 pickAt 을 넘으면 저절로 진화
    pickAt: [0, 12, 35, 70, 120, 190, 280, 400, 560, 760], // 11-17 실측(AI 7명씩): 첫 진화는 돌 3~4개, 그 뒤 30~60초마다. 10, 28 … 560 이면 AI 가 7분에 10단계라 너무 빨랐음. 지금 값은 AI 가 9분에 7~10단계
    pickPower: [1, 1.3, 1.7, 2.2, 2.8, 3.5, 4.4, 5.5, 6.8, 8.5], // 깎는 힘이자 광석 값 배수
    bagMax: [16, 22, 30, 40, 52, 68, 88, 112, 140, 175], // 등 짐 용량(츄르). 가득 차면 더 못 캠(희귀 광석은 넘쳐도 들어감)
    bagBoxes: 10, // 짐이 가득일 때 등에 쌓이는 상자 수
    // ── 희귀(무지개) 광석: 깨질 때 rareChance 확률로 값 × rareMul. 반짝 광맥·신바람·대박은 loop2 에서 끔
    rareChance: 0.05, rareMul: 5,
    // ── 성장: 크기 = topSize ^ ((팀이 먹인 양 / fullFood) ^ gamma). gamma < 1 이면 앞쪽 먹이가 더 크게 보인다(뒤로 갈수록 짐이 커지는 것을 맞춤)
    topSize: 150, fullFood: 4200, gamma: 0.7, // 11-17 실측 3번(npc=14, 사람 가만히): 4800 이면 AI 7명 팀 8분 25초 → 4200 으로 약 7분 50초(사람이 캐면 우리 팀은 7분 안팎). 3배 ≈ 2분 반 · 12배 ≈ 5분 · 40배 ≈ 6분 반
    baseTeam: 8, // 팀 인원이 이 수와 다르면 먹이 값 × baseTeam ÷ 인원(사람 수가 달라도 판 길이가 비슷하게)
    feedSnacksMax: 16, // 먹일 때 날아가는 츄르 수 상한(짐 6개마다 1개, 최소 3개)
    // ── AI(혼자 모드 NPC)
    aiSwingSec: [0.7, 1.0] as readonly [number, number], aiHitMul: 1.3, // 치는 간격(사이 고르게) · 깎는 배수(꾹 누르기와 좋음 사이)
    aiCarry: [0.7, 1] as readonly [number, number], // 짐이 용량의 이 비율(사이 고르게)만큼 차면 냥님께 감
    aiMineMaxSec: 45, // 광산에서 이 초가 넘으면 짐이 덜 찼어도 돌아감
    npcDefault: 14, npcMin: 8, npcMax: 60, // ?npc= 기본·최소·최대(반씩 두 팀, 나는 주황)
    guideBag: 4, // 처음 안내: 짐이 이만큼 모이면 '냥님께 먹여요'(입구 쪽 돌 2개 ≈ 30초 안 첫 먹이기)
  },
  // 미니게임 꼬리 뺏기(혼자 모드 ?game=tail, docs/꼬리잡기-설계.md 1장). 판정·점수 식은 shared/tailTag.ts, 판 돌리기는 lab/tail/. 길이 m · 시간 초
  tailTag: {
    roundSec: 90, teamSize: 12, npcMin: 8, npcMax: 40, // 판 길이 · 기본 팀 인원(?npc= 는 전체 인원, 짝수로)
    moveSpeed: 7.5, accelSec: 0.08, turnK: 14, // 이동(마을 걷기 11 은 쫓기엔 빨라 줄임) · 속도 따라가기 · 몸 돌리기
    lungeWind: 0.12, lungeDash: 0.25, lungeDist: 3.0, lungeCd: 1.2, missStun: 0.35, // 덮치기: 예비 → 돌진(거리) · 다시 쓰기 · 빗나간 헛디딤
    handFwd: 0.45, grabR: 0.9, tailBack: 0.55, tailLag: 7, bodyR: 0.45, // 손 = 몸 앞 · 판정 반지름 · 꼬리 끝 = 몸 뒤 · 꼬리 방향 따라오기(1/초) · 몸 반지름(서로 못 뚫음)
    aimCone: 0.6, // 덮치기 방향 도움: 앞 ±이 각(라디안) 안 상대 꼬리 쪽으로 돌진
    thiefSafe: 0.8, victimSafe: 1.5, knock: 4, // 뺏은 사람 무적 · 뺏긴 사람 보호(깜빡임) · 뺏긴 사람 앞으로 튕김(m/초)
    carryMax: 3, carrySlow: 0.04, regrow: 6, bareFast: 0.08, // 든 꼬리 최대(황금 포함) · 1개마다 느려짐 · 다시 자람 · 꼬리 없을 때 빨라짐
    jumpSafe: 0.3, jumpCd: 1.5, jumpSec: 0.45, jumpH: 0.9, // 점프: 뜨는 동안 못 뺏김 · 다시 쓰기 · 체공 · 높이
    startX: 26, startGap: 2.8, // 시작 줄: 마을 가운데에서 서·동으로 이 거리(m)부터, 사람 사이 간격(줄·옆 모두)
    catSize: 4, // 가운데 고양이 한 마리(광장 분수 자리, 남쪽을 봄)의 크기 배율. 판 안에서는 안 자람(11-17 결정: 판 끝 결과에서만 전국 고양이가 자람)
    deliverR: 4, // 고양이 얼굴 앞 이 반지름 안이면 저절로 넘김(두 팀 같은 자리)
    pawR: 5.5, pawDwell: 2.0, pawWarn: 1.2, pawCd: 4, tumble: 1.5, // 고양이 앞 진치기: 꼬리를 안 든 사람이 이 구역에 머문 시간이 넘으면 신호 → 신호 뒤 앞발 톡(구름) · 다시 쓰기
    campSpeed: 2.5, campNear: 14, // 진치기로 치는 것: 이 속도(m/초)보다 느리게 서 있고, 상대 운반자가 고양이 얼굴에서 이 거리 안에 있을 때만(지나가기·쫓기는 안 셈)
    dropLife: 12, pickR: 1.1, // 떨어진 꼬리가 남는 시간 · 줍는 거리
    goldAt: 30, goldScore: 5, goldSpot: { x: 0, z: 27 }, goldPickR: 1.8, // 황금 꼬리: 남은 시간 · 점수 · 광장 남쪽 잔디(고양이 앞에서 11m, 가로등 사이) · 줍는 거리
    winMul: 1.5, // 전국 고양이 성장 = 두 팀 점수 합(이긴 팀 몫은 이 배)
    hitStop: 0.065, // 뺏는 순간 화면 멈춤
    // 선수 모습 단계(src/miner/lod.ts, 카메라에서 m): 24명이 몰려도 폰 삼각형 5만 안에. 카메라에서 가까운 순으로 nearMax 명까지 가까이(뼈 있는 몸 약 2천, near m 안),
    // 그다음 midMax 명은 중간(약 460), 나머지는 멀리(약 150). hold = 순위가 엇갈려도 안 깜빡이게 지금 단계에 주는 덤(m). 평소 마을은 12·14 / 45·41 / 6명 / 제한 없음
    lod: { near: 16, nearOut: 18, far: 24, farOut: 22, nearMax: 5, midMax: 5, hold: 1.5 },
    // 가까이 인원을 지난 프레임 삼각형(폰만)으로 조절: hi 넘으면 한 명 줄이고 lo 밑이면 한 명 늘림(nearMax 까지, 최소 min), step 초마다 한 번
    lodBudget: { hi: 47000, lo: 42000, min: 1, step: 0.3 },
    chaseR: 4, // 등 뒤 이 거리 안 상대 = 추격자 경고
    // AI: 반응 지연(사이 고르게) · 노리는 자리 오차 · 속도 배율(사람보다 조금 못하게) · 성격 비율(사냥꾼·운반꾼·겁쟁이, 팀마다 같은 수)
    ai: { react: [0.25, 0.6] as readonly [number, number], aimErr: 0.45, speedMul: 0.95, mix: [0.45, 0.3, 0.25] as readonly [number, number, number], jumpDodge: 0.35, sight: 26 },
  },
  // 보상(꾸미기만, 힘 없음 — docs/꼬리잡기-설계.md 5장). 식·물건 목록은 shared/reward.ts. 지금은 폰에만 저장(서버 붙이면 서버가 셈)
  reward: {
    // 판마다 털실: 참여 + 뺏은 꼬리 × + 갖다 준 꼬리 × + 황금 꼬리 갖다 줌 × + 이김(비김) + 그날 첫 판(한국 시각 4시 기준) → 한 판 최대
    yarn: { base: 10, steal: 2, deliver: 3, gold: 5, win: 10, draw: 5, firstOfDay: 20, max: 80 },
    // 털실로 사는 값(한 판 평균 약 30~40 → 줄무늬는 1~2판, 전부 사면 약 15판)
    price: { tail_stripe: 40, ear_flower: 60, neck_bowtie: 80, tail_fluff: 100, neck_bell: 120, ear_bow: 150, tail_ribbon: 200, back_pack: 250 },
    // 누적이 넘으면 저절로 열림: 무엇을 셀지 · 문턱
    mile: {
      badge_hunter: { stat: 'steals', at: 30 }, badge_boss: { stat: 'matches', at: 30 }, ear_crown: { stat: 'wins', at: 20 },
      tail_star: { stat: 'delivers', at: 60 }, badge_legend: { stat: 'yarnEarned', at: 2500 },
    },
    // 광장 낚시(lab/hub/hubFish.ts → src/ui/rewardStore.ts recordFish): 물고기 종류(rules.fish.kinds 순서: 작은·큰·황금)마다 털실, 하루(한국 시각 4시 기준) 상한.
    // 한 마리 약 7초 → 1분에 약 7개(평균 1.15) ≈ 판 1분 털실(약 17)의 1/3 남짓. 상한 60 = 판 두 번쯤
    fish: { yarn: [1, 1, 4] as readonly [number, number, number], dayCap: 60 },
  },
  // 광장(game.html?hub=1, docs/광장-설계.md): 들어오면 먼저 서는 작은 둥근 광장. 가운데 전국 고양이 · 북 놀이 문 · 남 호수 · 동 옷장 가게 · 서 기록판. 길이 m · 시간 초
  hub: {
    walkR: 25, // 걷는 둥근 땅 반지름(가운데에서). 남쪽은 호수 물가에서 막힘(나루 위는 걸음)
    moveSpeed: 6.5, runMul: 1.6, // 광장은 작아서 마을(11)보다 천천히
    catSize: [7.5, 10] as readonly [number, number], // 전국 고양이 보이는 크기(배): 1층 처음 → 5층 끝. 층 안에서는 쌓인 몫만큼 사이 값
    // 전국 고양이(TODO server: 지금은 이 브라우저 값). 층 문턱 = 쌓인 성장 몫(꼬리 뺏기 결과 nationalGain 합). 처음엔 낮게(사람이 적어도 열리게)
    nation: { startPts: 3400, layers: [0, 6000, 20000, 60000, 150000] as readonly number[] },
    layerNames: ['마을', '지붕', '구름', '하늘', '우주'] as readonly string[],
    npc: 6, // 돌아다니는 AI 수(꾸미기 아무거나)
    matchEvery: [45, 80] as readonly [number, number], // '판이 열렸어요' 알림 간격(TODO server: 지금은 흉내, 혼자 판은 언제든 들어감)
    petCd: 1.4, // 쓰다듬기 다시 하기까지
    reach: { gate: 4, dock: 1.6, closet: 3.6, board: 3.4, pet: 4.5 }, // 행동 단추가 뜨는 거리
    // 폰: 가까이 단계(뼈 있는 몸 + 꾸미기) 인원을 지난 프레임 삼각형으로 조절(넘으면 줄이고 남으면 늘림, nearMax 까지). PC 는 nearMax 고정
    lod: { nearMax: 4, pcNearMax: 8, hi: 46000, lo: 40000, step: 0.3 },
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

// RULES.house 묶음: 집고양이 말썽(docs/집고양이-설계.md) 고양이 조작 숫자. 길이 m · 시간 초 · 각도 도.
// 쓰는 곳은 RULES.house.* (계산 shared/houseMove.ts · houseWorld.ts, 화면 lab/catmove/catPlay*.ts)
export const HOUSE_RULES = {
  unit: 0.33, // 고양이 모델 1 단위 = 0.33 m(어깨 높이 약 0.25 m, 몸길이 약 0.5 m)
  // 동작 박자(프레임, 초당 30). tools/blender/clips_b.py · clips_house.py · clips_house_gen.py 와 같아야 한다
  clip: {
    fps: 30,
    walkStride: 0.60, walkFrames: 22, runStride: 1.10, runFrames: 14, // 한 바퀴에 가는 거리(모델 단위)·프레임
    stopFrames: 12, stopLen: 24, // 걷다 멈추기: 뿌리가 멈추는 프레임 · 동작 길이
    turnLen: 26, turnT0: 2, turnT1: 22, turnDeg: 90, // 제자리 돌기
    takeoffLen: 32, airLen: 24, landLen: 31, // 점프 3단계 마지막 프레임 번호
    swipeLen: 129, cup: [0.42, 0.60] as readonly [number, number], // 앞발 동작이 겨눈 물건 자리(모델 단위, 왼쪽·앞)
    sitDown: 35, sitUp: 29, lieDown: 44, lieUp: 39, // 앉기·일어나기·눕기 동작 길이
  },
  move: {
    walk: 0.32, run: 1.15, // 걷기·뛰기 최고 속도(m/s). 동작 재생 빠르기는 속도에 맞춰 바뀜(발 안 미끄러짐)
    accel: 2.0, runAccel: 3.2, decel: 3.2, // 속도 붙는 빠르기·줄어드는 빠르기(m/s²)
    turnWalk: 150, turnRun: 110, // 걸으며·뛰며 도는 빠르기(도/초). 빠를수록 디딘 발이 끌림(발 고정이 6.5cm 까지 붙잡음)
    turnInPlace: 50, // 서 있을 때 가려는 쪽이 이만큼 넘게 다르면 제자리 돌기 동작
    reverse: 125, // 걷는 중 이만큼 넘게 뒤돌면 먼저 멈춘 뒤 제자리 돌기
    turnRate: 2.0, turnScale: [0.75, 1.15] as readonly [number, number], // 돌기 동작 재생 빠르기 · 90도 동작을 늘이고 줄이는 범위
    radius: 0.085, half: 0.16, // 몸 막힘 캡슐(반지름, 가운데에서 앞뒤 끝까지)
    height: 0.30, stepUp: 0.075, // 머리 위 공간(이보다 낮은 판 밑은 못 들어감) · 그냥 넘는 턱 높이(방석·사운드바)
    edge: 0.03, // 높은 곳에서 가장자리에 몸이 이만큼 안쪽까지만
  },
  jump: {
    from: 21, // 도약 동작을 이 프레임(웅크림 끝)부터: 누르고 약 0.37초 뒤 뜀
    reach: 1.1, minUp: 0.12, maxUp: 1.0, // 올라가는 점프: 가장자리까지 거리·높이 범위
    downEdge: 0.38, downOut: 0.24, // 내려가는 점프: 가장자리가 이 거리 안이면 · 가장자리 밖 이만큼에 착지
    inset: 0.20, // 올라갈 때 가장자리 안쪽 이만큼부터 뿌리 착지 자리를 찾음(뒷몸이 판 위에 남게)
    cone: [0, 12, -12, 24, -24, 36, -36] as readonly number[], // 앞쪽 몇 도까지 찾아보나(가까운 각도 먼저)
    clear: 0.06, downClear: 0.16, edgeLead: 0.12, // 꼭대기 여유 · 앞발이 뿌리보다 앞서 지나가는 거리(모서리 넘기 계산)
    hop: 0.09, hopFwd: 0.25, // 갈 곳이 없을 때 제자리 콩: 높이 · 걷던 속도 비례 앞으로
    landGo: 14, // 착지 동작 이 프레임부터 다시 움직일 수 있음
    buffer: 0.35, // 다른 동작 중에 누른 점프를 이만큼(초) 기억했다가 끝나면 바로
  },
  paw: {
    from: 56, hit: [63, 84] as readonly [number, number], to: 96, rate: 1.25, // 앞발 동작 구간(겨눔→닿음→밀기→봄)·빠르기
    reach: [0.10, 0.38] as readonly [number, number], height: 0.10, // 칠 수 있는 거리(+물건 반지름)·높이 차
    maxIk: 0.16, // 팔 끝 맞추기로 옮길 수 있는 거리
    push: 1.9, up: 0.3, // 맞는 순간 물건에 주는 속도(m/s, 가벼운 물건 기준)·위로 살짝
    turn: 55, // 이보다 크게 돌아야 하면 먼저 제자리 돌기
    buffer: 0.6, // 다른 동작 중에 누른 앞발을 이만큼(초) 기억
  },
  rest: { sitAfter: 4, loafAfter: 9 }, // 가만히 있으면 앉기 → 식빵
  cam: {
    dist: 1.5, min: 0.55, max: 3.2, // 고양이에서 거리
    // 사장님(11-19): 고양이 눈높이에서 집이 크게 보이게. 기본 카메라 = 고양이 뒤 1.5 m, 높이 약 0.5 m 에서 살짝 올려다봄
    pitch: -3, pitchMin: -20, pitchMax: 62, // 내려다보는 각(+ 위에서 아래로, - 는 아래에서 올려다봄)
    height: 0.58, // 고양이 발 높이에서 바라보는 점 높이(카메라 높이 ≈ height + dist·sin(pitch) ≈ 0.5 m)
    follow: 0.10, followY: 0.22, // 따라가는 늦음(초): 옆·위아래
    pad: 0.07, // 벽·가구에서 띄우는 거리
  },
  props: {
    g: 9.81, maxActive: 20,
    sleepV: 0.03, // 이보다 느리면 멈춤
  },
} as const;

// 집사(막는 사람) 묶음: lab/house/human*.ts 가 씀. 길이 m · 시간 초 · 각도 도. 동작 길이·발 빠르기는 tools/blender/house_person.py 가 잰 값
// 고양이는 쥐만 함(배율 0.4, 뛰기 약 3 m/s), 집사는 실제 크기 = 거인. 공정하게: 쫓는 빠르기는 고양이 뛰기의 절반 아래 ·
// 보고 쫓기 전 반응 시간 · 발밑은 잘 못 봄(사이로 빠져나갈 수 있음) · 잡기 판정은 넉넉하게 · 잡은 뒤 잠깐 못 봄
export const HOUSE_HUMAN = {
  clip: {
    walkSpeed: 1.0, carrySpeed: 0.66, // 걷기·나르기 동작 1배속에서 발이 안 미끄러지는 빠르기(m/s, 아빠 키 1.75 m). 블렌더 잰 값 0.911·0.620 을 시험장(11-23 아빠 몸) 발 미끄러짐 최소(가운데값)로 맞춤
    seatDrop: -0.067, // 앉은 자세 허벅지 아래(0.487) → 소파 면(0.42) 으로 몸을 이만큼 내림
    sitSlide: 0.22, // 앉으며 뿌리를 뒤로 이만큼(앉은 자세 발이 뿌리 앞 0.22 → 디딘 발이 안 움직이게)
    harvestT: 1.1, harvestReach: 0.3, // 허리 숙여 줍기: 손이 가장 낮은 때(초) · 그때 손이 몸 앞으로 나간 거리
    tableT: 0.233, tableReach: 0.4, // 탁자 높이 잡기·놓기: 손이 가장 앞으로 간 때 · 거리
  },
  speed: { walk: 0.8, hurry: 1.0, chase: 1.2, carry: 0.55, weary: 0.5, heavy: 0.38, back: 0.42, flee: 1.35 }, // 쫓기 1.2 (큰 걸음, 걷기 동작 1.3배속) ≪ 고양이 뛰기 약 3 · weary = 항복할 때 비틀비틀 · heavy = 무거운 고양이 안고 · back = 뒷걸음 · flee = 거대 고양이에게서 도망
  move: { accel: 1.8, decel: 2.4, turn: 260, turnSlow: 70, minRate: 0.45 }, // 가속·감속(m/s²) · 도는 빠르기(도/초) · 이보다 크게 돌 땐 느려짐 · 걷기 동작 최저 배속
  nav: { cell: 0.1, radius: 0.24, repath: 0.3 }, // 바닥 칸 · 몸 반지름(가구에서 띄움) · 쫓을 때 길 다시 찾기(초)
  hear: { half: 2.6, min: 0.18, phoneMul: 0.75, hurry: 0.6, react: 0.55 }, // 들린 크기 = 크기/(1+(거리/half)²) · 이 이상이면 살피러 · 폰 볼 땐 덜 들림 · 이 이상이면 서둘러 · 고개 돌리고 움직이기까지
  sight: {
    range: 6.0, fov: 120, phoneFov: 60, // 보는 거리 · 부채꼴 전체 각 · 폰 볼 땐 좁아짐
    fillOpen: 0.3, fillNear: 0.9, nearDist: 1.2, // 계속 보면 '봤다' 까지 걸리는 시간: 트인 곳(멀리) 빨리 · 발 가까이(nearDist 안) 느리게
    blind: 62, // 눈에서 이 각(도)보다 더 아래 = 자기 발밑이라 안 보임(쫓는 중에도)
    phoneMul: 2.0, drain: 0.8, // 폰 볼 땐 더 느림 · 안 보이면 줄어드는 빠르기
    react: 0.4, lose: 1.6, // 보고 → 쫓기 사이 반응 시간 · 쫓다가 이만큼 안 보이면 마지막 자리로 찾으러
    naughty: 10, // 물건이 떨어진 뒤 이 초 안에 고양이를 봐야 쫓음(아무것도 안 하는 고양이는 안 잡음 — 사장님 11-23)
  },
  grab: { start: 0.95, cone: 70, radius: 0.42, high: 0.3, cooldown: 0.7, grace: 5 }, // 이 거리·앞쪽 각 안이면 허리 숙여 잡기 · 손과 고양이 사이 이 안이면 잡힘(넉넉) · 이보다 높으면 탁자 높이 동작 · 놓친 뒤 쉼 · 잡은 뒤 이만큼 못 봄
  step: { vol: 0.55, far: 7 }, // 쿵쿵 발소리 크기 · 이 거리(m)에서 안 들림
  // 웃긴 반응(몸짓): 떨어진 물건 이 거리 안을 걸으면 휘청 · 잡았을 때 쓰다듬을 확률(혼내지 않음)
  react: { trip: 0.24, petChance: 0.35 },
  // 바닥에 물건이 이만큼 넘으면 치우기 전에 지친 한숨(팔짱·고개 젓기) · 다시 하기까지(초). 드러눕는 항복은 밖에서 giveUp() 으로만
  tired: { props: 4, every: 25 },
  // 항복(엉망 게이지 가득 → 고양이 담당이 giveUp() 부름): 누운 몸 높이 · 누운 자리 · 방향 · (일어날 때) 내려서는 자리
  giveUp: { lift: 0.40, at: { x: 0.68, z: 1.8 }, yaw: Math.PI / 2, up: { x: 0.9, z: 1.25 } },
  // 소파: 앉을 칸(x, 비어 있는 칸부터) · 칸 반폭 · 다가가는 z · 앉기 전 z · 앞 끝 z · 자리 물건을 치워 둘 팔걸이 위
  sofa: { seats: [0.8, 0.25, -0.3] as readonly number[], half: 0.3, approach: 1.12, final: 1.32, edge: 1.43, arm: [1.45, 0.64, 1.95] as readonly [number, number, number] },
  // 안전장치(하루 max 번): 깨지는 물건 near(m) 안에 고양이가 linger(초) 넘게 있는 걸 보거나, 이미 하나가 떨어졌으면 → 남은 것 하나를
  // 집어 spot(벽 쪽 바닥, 떨어질 곳이 없는 자리)에 허리 숙여 내려놓음. world.safeSpot() 이 있으면 그 자리
  safety: { near: 0.6, linger: 3, max: 1, spot: [2.45, 0, -0.9] as readonly [number, number, number] },
  evening: { lap: [0, 0.57, -0.02] as readonly [number, number, number] }, // 저녁: 무릎 위 고양이 자리(뿌리 기준)
  start: { calm: 8 }, // 시작하고 이만큼(초)은 일과에 몰두(보고 들어도 반응 안 함)
  peek: { secs: 3.2, near: 1.6 }, // 숨은 곳 들여다보기 시간 · 마지막 본 자리에서 이 안에 숨었으면 들여다보러
  look: { around: 2.6 }, // 살피러 가서 두리번거리는 시간
  // 고양이 단계(world.catStage — 거실 = 고양이 크기 단계 그대로, 시장 상인 = rules/houseMarket.ts merchant.stageMap 으로 옮김). 칸 = 단계:
  //  0 아기 0.4배 · 1 청소년 0.7 · 2 어른 1.0(놀이는 여기까지 — 11-26 사장님: 실제 크기만, 아빠는 끝까지 잡을 수 있음) · 3 빅캣 3.0(빅캣 20초용: 기겁·도망)
  //  size 몸 배율(보이는 높이) · sight 보이는 거리 배수 · fill 알아채는 데 걸리는 시간 배수(클수록 늦게 알아챔 — 시간 = sight.fillOpen·fillNear × 이 값) · hear 소리 크기 배수 ·
  //  grab 잡기 시작 거리(0 = 못 잡음 → '들어 보다 포기·뒷걸음' 반응, 지금은 빅캣만) · chase 쫓기 걸음(빠르기 이름) · heavy 이 단계부터 '무거운 고양이' 안기(허리 뒤로 젖힘·휘청, 느리게 나름)
  //  heavyLean 무거운 고양이 안아 들 때 뒤로 젖힘(도) · lift '들어 보기' 시작 거리 · liftAgain 다시 들어 보기까지(초, 그 사이엔 막으며 뒷걸음만) · backoff 못 잡는 고양이가 다가오면 뒷걸음 시작 거리
  //  backStep 뒷걸음 거리 · hide 빅캣에게서 숨는 자리(주방 조리대 뒤 구석 · 냉장고 옆) · hideSecs 웅크려 있는 시간 · again 같은 반응 다시까지(초)
  stage: {
    // 아기(0)는 쉽게(11-26 사장님 '1단계인 만큼 더 쉽게', 75d18da): 덜 멀리 보고(0.85) · 늦게 알아채고 · 쫓기는 서두름(1.0 m/s) · 더 가까이 와야 잡기 시작(0.8)
    //  (75d18da 의 fill 0.65 는 식에서 나누는 값이라 실제로는 1.5배 '빨리' 알아챘음 → 뜻대로 늦게 = 1/0.65 ≈ 1.55)
    // 어른(2)은 조금 더 어렵게: 더 멀리 보이고(1.3) · 빨리 알아채고(0.7) · 소리 크고 · 큰 걸음으로 쫓고(chase 1.2 m/s) · 조금 더 멀리서 잡기 시작(1.1)
    size: [0.4, 0.7, 1.0, 3.0] as readonly number[], sight: [0.85, 1.1, 1.3, 2.2] as readonly number[], fill: [1.55, 0.85, 0.7, 0.3] as readonly number[],
    hear: [1, 1.2, 1.4, 2.5] as readonly number[], grab: [0.8, 0.95, 1.1, 0] as readonly number[],
    chase: ['hurry', 'hurry', 'chase', 'walk'] as readonly ('chase' | 'hurry' | 'walk')[], heavy: 2,
    heavyLean: -14, lift: 1.15, liftAgain: 25, backoff: 1.4, backStep: 0.75,
    hide: [[6.42, 1.5], [6.1, -0.2]] as readonly (readonly [number, number])[], hideSecs: 9, again: 5,
  },
  routine: { sit: [14, 22] as readonly [number, number], window: [5, 8] as readonly [number, number] }, // 소파에서 폰 · 창가에 서 있기(초, 범위)
  // 숨은 고양이 찾기(11-26 ⑤, lab/house/humanHunt.ts). 높은 곳은 발 높이로 가름:
  //  reach 서서 손이 닿는 고양이 발 높이(이보다 높으면 '높은 곳': 멈춰 올려다봄) · chairTop 의자를 딛고 닿는 높이(넘으면 포기 — 냉장고·책장 위) ·
  //  under 높은 고양이와 바닥 거리가 이 안이면 멈춰 올려다봄 · lookUp 올려다보며 기다리는 시간(초, 그새 내려오면 다시 쫓음) · again 높은 곳에서 포기한 뒤 높은 고양이를 다시 쫓기까지(초) ·
  //  chairReach 의자 놓을 자리에서 고양이까지 이보다 멀면 의자 없이 포기 · seat 의자 앉는 면 높이(딛고 섬) · hold 의자를 들 때 자리(뿌리 기준 x 옆·y 위·z 앞, 바닥 가운데) ·
  //  climb 의자에 오르내리는 시간(초) · moved 의자 가지러 간 사이 고양이가 이만큼(m) 넘게 옮기면 그만둠 ·
  //  radius·spots·check 막힌 곳(상자·바구니): 마지막 본 자리에서 이 거리 안의 숨을 곳을 가까운 순으로 최대 몇 곳 · 한 곳 들여다보는 시간(초) · reachIn 좁은 틈에 손 넣어 보는 시간(초)
  hunt: { reach: 1.15, chairTop: 1.6, under: 1.0, lookUp: 2.4, again: 12, chairReach: 0.8, seat: 0.45, hold: [0, 0.3, 0.42] as readonly [number, number, number],
    climb: 0.6, moved: 0.6, radius: 3.2, spots: 3, check: 1.7, reachIn: 1.3 },
  // 고양이 집어 들기(11-26 ⑤-4, lab/house/humanPickup.ts, 수의사 안내: 한 손 앞다리 뒤 가슴 밑 · 한 손 엉덩이 밑 · 몸에 붙여 안기):
  //  front·frontK 안는 자리 = 가슴 뼈(spine_03) 앞 front + frontK × 고양이 배율(m) · below 그 아래(m) · palm 손바닥을 배 밑보다 이만큼 아래 · arm 어깨에서 손바닥까지 팔이 닿는 길이(m, 고양이가 이보다 낮으면 그 높이까지 떠받침) ·
  //  bend 쭈그린 채 상체를 앞으로 숙이는 각(도, 아기 고양이 배 밑까지 손이 닿게) · squat 쭈그려 앉기(동작 섞는 시간, 초) · reachSecs·hitT 잡기 시도 길이·손이 닿는 때(초) · reach 쭈그릴 때 발에서 고양이까지(m) · step 앉으며 다가가는 빠르기(m/s) ·
  //  settle 잡고 쭈그린 채 받치는 시간 · lift·liftHeavy 일어나며 가슴께로 올리는 시간(1단계 고양이는 무거워 느리게) · follow 안은 자리 따라가는 빠르기(1/초) · downSecs 쭈그려 내려놓는 시간
  pickup: { front: 0.12, frontK: 0.1, below: 0.08, palm: 0.012, arm: 0.55, bend: 58, squat: 0.32, reachSecs: 0.75, hitT: 0.45, reach: 0.3, step: 1.1, settle: 0.3, lift: 0.95, liftHeavy: 1.4, follow: 6, downSecs: 1.0 },
  // 뿌리치기(11-26 사장님 '잡혀도 뿌리칠 수 있게', lab/catmove/catWriggle.ts · lab/house/catEscape.ts): 안겨 있는 동안(들어 올리는 중 포함, 저녁 무릎 위는 빼고)
  //  스페이스(폰 [점프]) 연타 · 방향키 좌우(조이스틱 좌우) 번갈아 → 버둥 게이지. 가득 = 아빠 팔에서 빠져나와 옆으로 뛰어내림.
  //  need 가득 차기까지 누름 수(단계 0 아기 · 1 청소년 · 2 어른 — 클수록 힘이 세서 덜 눌러도 될 것 같지만, 아빠도 꽉 안으므로 더 많이) · axis 좌우로 친 것으로 셀 기울기 · idle 이만큼(초) 안 누르면 줄기 시작 · decay 그 뒤 초당 줄어듦 ·
  //  kick 한 번 누를 때 버둥 세기 오름 · calm 버둥 세기 초당 가라앉는 빠르기 · hz 버둥 박자(초당) · shake 아빠 팔 흔들림(m, 버둥 세기 1 일 때) ·
  //  alert 뿌리치면 경계도 더 오름 · grace 빠져나온 뒤 이만큼(초) 아빠가 못 보고 못 들음(다시 못 잡음) · 빠져나오면 '근처 물건 수납장에 치우기'는 안 함(방석까지 못 데려갔으니) ·
  //  hop 뛰어내릴 때 위로 빠르기(m/s) · out 옆으로 착지 거리 후보(m, 가까운 것 먼저) — 둘 다 아기 값, 크면 √배율 · turn 고양이 머리 쪽에서 돌려 볼 각(도, 앞쪽 먼저) · see 카메라에서 착지 자리가 아빠 몸(이 반지름, m)에 가리면 뒤로 미룸 · lock 뛰어내리는 동안 + 이만큼(초) 조작 잠금
  wriggle: { need: [8, 11, 14] as readonly number[], axis: 0.5, idle: 0.4, decay: 0.2, kick: 0.45, calm: 2.2, hz: 3.4, shake: 0.03, alert: 0.1, grace: 4,
    hop: 1.1, out: [0.6, 0.75, 0.45, 0.9, 0.3] as readonly number[], turn: [0, 25, -25, 50, -50, 80, -80, 115, -115, 150, -150, 180] as readonly number[], see: 0.3, lock: 0.25 },
  // 아빠 경계도(0~1, 화면 위 아빠 얼굴 초록·노랑·빨강 = levels 경계): catch 한 번 잡을 때 오름 · loud 큰 소리(크기 loudFrom 이상) 하나에 × 소리 크기만큼 오름 ·
  //  quiet 마지막 큰 소리 뒤 이만큼(초) 조용하면 내려가기 시작 · decay 초당 내려감 · decayHidden 숨어 있으면 초당 ·
  //  효과(경계도 1 일 때): hear 듣는 거리 × (1 + 이만큼) · react 소리·눈 반응 시간 × (1 - 이만큼) · see 알아채는 빠르기 × (1 + 이만큼)
  //  secure 잡은 뒤 근처 물건을 닫힌 수납장에 치워 넣는 개수(초록·노랑·빨강) · near 잡은 자리에서 이 거리(m) 안 물건만 · stow 넣는 수납장 앞 자리(x, z, 바라보는 쪽 도: 거실장 문 둘·주방 하부장 둘·키큰장)
  alert: { catch: 0.34, loud: 0.12, loudFrom: 0.45, quiet: 5, decay: 0.012, decayHidden: 0.03, levels: [0.34, 0.67] as readonly number[],
    hear: 0.7, react: 0.5, see: 0.8, secure: [1, 2, 3] as readonly number[], near: 2.6,
    stow: [[-0.4, -1.72, 180], [0.85, -1.72, 180], [5.2, -1.5, 180], [6.4, -0.1, 90], [6.42, 2.0, 90]] as readonly (readonly [number, number, number])[] },
} as const;

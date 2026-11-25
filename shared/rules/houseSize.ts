// RULES.houseSize: 집고양이 크기(사장님 11-20: 집이 엄청 거대하게, 고양이가 거의 쥐처럼, 빠르게 · 11-23 계획 v4: 부술수록 커진다).
// 크기 4단계(stages): 단계마다 속도·카메라·점프 값을 적고, 판 도중 커질 때(0.6초)는 배율의 로그로 사이 값을 이어 붙임.
// 몸 크기 값(캡슐·턱·가장자리·앞발 거리…)은 배율 k 비례. 실제 적용은 shared/houseScale.ts(HR). 주소 ?scale=0.3~3 · ?stage=0~3 로 바꿔 봄.
type Cam = { dist: number; min: number; max: number; height: number; pitch: number; pad: number; fov: number; fovTall: number; near: number; tallDist: number; tallHeight: number; wide: number };
export interface SizeStage { name: string; scale: number; walk: number; run: number; acc: number; turn: number; jump: number; fwd: number; climb: number; maxUp: number; reach: number; cam: Cam }

export const HOUSE_SIZE_RULES = {
  scale: 0.4, // 처음 배율(1단계 아기): 어깨 약 10 cm(실제 고양이 0.25 m 의 0.4배). 소파·협탁이 고양이 키의 4~5배
  at: 0.4, // 아래 air·climb 값을 맞춘 배율(1단계)
  // 크기 4단계(계획 v4 2장). walk·run = m/s(아기는 몸길이 0.2 m 에 뛰기 1.9 = 초당 몸길이 9배, 클수록 몸에 비해 느긋 = 무거워 보임) ·
  // acc = 가속·감속 배수(아래 accel 들에 곱함) · turn = 걸으며 도는 빠르기 배수 ·
  // jump = 점프 단추를 끝까지 꾹 눌렀을 때 뜨는 가장 높은 높이(m, 발 기준 · 천장에 머리가 닿으면 그만큼 낮게 · 톡 = 약 jump × air.cut²) ·
  // climb = 벽·가구 옆면·커튼을 오르내리는 빠르기(m/s, 스파이더맨처럼 빠르게. 옆으로는 × climb.side) ·
  // fwd = 서서 뛸 때도 바라보는(누르는) 쪽으로 나가는 가장 작은 수평 빠르기(m/s, 걷던 중이면 걷던 빠르기) ·
  // maxUp·reach = 옛 '도와주는 점프' 계획(planJump, 지금은 점검 화면만 씀)의 오를 높이·가장자리까지 거리(m) ·
  // cam = 카메라(거리·가장 가까이·가장 멀리·보는 점 높이 m · 내려다보는 각 도(- 는 올려다봄) · 벽에서 띄움 · 화면 각 가로/세로 · 가까운 면 · 세로 폰 거리·높이 배수 · wide = 벽에 막혀 당겨질 때 넓히는 화면 각(도, 큰 몸이 화면을 다 가리지 않게)).
  //   아기는 바닥 가까이(카메라 높이 약 0.15 m) 바로 뒤에서 올려다봄(집이 거대하게). 클수록 멀리·높이·살짝 내려다봄(큰 몸이 화면을 가리지 않게).
  //   세로 폰 배수는 클수록 줄임(방 폭이 4.8 m 라 너무 멀면 늘 벽에 막혀 당겨짐)
  stages: [
    { name: '아기', scale: 0.4, walk: 0.8, run: 1.9, acc: 1, turn: 1.5, jump: 1.05, fwd: 0.5, climb: 0.9, maxUp: 1.0, reach: 1.1,
      cam: { dist: 0.62, min: 0.22, max: 2.4, height: 0.2, pitch: -6, pad: 0.035, fov: 72, fovTall: 80, near: 0.008, tallDist: 1.7, tallHeight: 1.6, wide: 0 } },
    { name: '고양이', scale: 0.8, walk: 1.0, run: 2.4, acc: 1.1, turn: 1.35, jump: 1.1, fwd: 0.6, climb: 1.1, maxUp: 1.05, reach: 1.2,
      cam: { dist: 1.0, min: 0.35, max: 3.0, height: 0.34, pitch: -3, pad: 0.05, fov: 68, fovTall: 78, near: 0.015, tallDist: 1.55, tallHeight: 1.45, wide: 4 } },
    { name: '큰 고양이', scale: 1.6, walk: 1.2, run: 2.9, acc: 1.15, turn: 1.15, jump: 1.2, fwd: 0.75, climb: 1.3, maxUp: 1.1, reach: 1.4,
      cam: { dist: 1.9, min: 0.55, max: 3.4, height: 0.66, pitch: 9, pad: 0.07, fov: 62, fovTall: 74, near: 0.03, tallDist: 1.35, tallHeight: 1.25, wide: 12 } },
    { name: '거대 고양이', scale: 3.0, walk: 1.4, run: 3.4, acc: 1.2, turn: 1.0, jump: 1.3, fwd: 0.9, climb: 1.5, maxUp: 1.2, reach: 1.7,
      cam: { dist: 2.9, min: 0.8, max: 3.8, height: 1.15, pitch: 19, pad: 0.09, fov: 58, fovTall: 70, near: 0.05, tallDist: 1.25, tallHeight: 1.12, wide: 20 } },
  ] as readonly SizeStage[],
  // 안겨 가는 동안 카메라(11-26 검토 1순위 — 전엔 아빠 몸에 막혀 0.12 m 까지 당겨져 화면이 털·아빠 몸으로 꽉 참). lab/catmove/catCam.ts
  //   아빠·고양이를 앞옆·조금 위에서 함께 담음: dist = 거리(m) · pitch = 내려다보는 각(도) · up = 보는 점을 안긴 고양이보다 이만큼 위(m) · toDad = 보는 점을 아빠 쪽으로 옮기는 몫 ·
  //   ease = 그 구도로 옮겨 가는 빠르기(1/초) · back = 내려놓은 뒤 원래 카메라로 돌아오는 빠르기(1/초) · hands = 끌어서 돌린 뒤 이 초 동안은 스스로 자리를 고르지 않음 ·
  //   every = 자리(벽·커튼에 안 막히는 방향) 다시 고르는 간격(초) · fov = 화면 각(도, 가로 화면)
  carryCam: { dist: 1.45, pitch: 14, up: 0.12, toDad: 0.3, ease: 1.4, back: 1.6, hands: 3, every: 0.4, fov: 62 },
  // 큰 몸이 벽·상부장에 붙어 카메라가 당겨질 때(검토 3순위 — 전엔 카메라가 몸속으로 들어가 털·머리 안쪽이 화면 가득).
  //   from = 이 배율 이상(3·4단계)에서만 위로 올림 · lift = 당겨진 거리가 원하는 거리의 이 몫보다 짧으면 각을 올려 내려다봄(최대 liftMax 도, liftEase 빠르기) ·
  //   카메라가 몸(캡슐)에서 몸높이의 fadeNear 몫 안으로 오면 몸을 반투명하게(가장 옅게 fadeMin)
  nearCam: { from: 1.2, lift: 0.6, liftMax: 50, liftEase: 2.2, fadeNear: 0.5, fadeMin: 0.22 },
  // 1단계 가속·뛰기 가속·감속(m/s²). 단계마다 × acc. 11-26 사장님 '뛰기가 가볍다': 7·9·11(0.2초 만에 붙고 멈춤) → 뛰기까지 약 0.45초·멈추기 약 0.3초
  accel: 5, runAccel: 4.2, decel: 6.5,
  quick: [0.85, 2] as readonly [number, number], // 점프·앞발·돌기 동작 빠르기 = 1/√배율 을 이 범위로(작은 몸은 재빠름, 거대해도 너무 굼뜨지 않게)
  climbMax: 1.2, // 이 배율보다 크면 벽·커튼에 매달리지 않음(큰 몸이 천장을 뚫음 · 3·4단계는 안 오름)
  // 커지는 순간(lab/house/catGrow.ts): 걸리는 시간(초) · 몸 늘어남 넘침(배율 몫) · 통통 찌그러짐 크기 · 찌그러짐 반 바퀴 수 ·
  // 지금 자리에 큰 몸이 안 들어가면 이 거리(m) 안의 같은 높이 빈자리로 미끄러지며 커짐(더 멀면 넓은 곳으로 갈 때까지 기다림, 말풍선)
  grow: { secs: 0.6, over: 0.08, squash: 0.12, wobble: 3, slide: 0.35 },
  // 벽 타기(11-23 사장님: 스파이더맨처럼 — 방 벽·가구 옆면·커튼, 작은 물건 빼고). 오르는 빠르기는 단계마다 stages[].climb.
  // side = 옆으로 빠르기(오르는 빠르기의 몫) · grab = 붙는 거리(몸 앞끝에서 면까지, m) · push = 땅에서 면 쪽으로 이만큼(초) 밀면 붙음 ·
  // aim = 면을 이 각(도) 안으로 보고 밀거나 날아가야 붙음 · again = 벽 점프·떨어진 뒤 다시 붙기까지(초) · out = 천장·면 밑에서 놓을 때 벽에서 떨어지는 빠르기(m/s) ·
  // cycle = 오르기 동작 1초에 최대 바퀴(빠르게 올라도 다리가 깜빡이지 않게, 대신 발이 조금 미끄러짐) · topGap = 위 끝 여유. 붙잡는 시간 제한은 없음
  climb: { side: 0.8, grab: 0.22, push: 0.1, aim: 40, again: 0.3, out: 0.4, cycle: 4, topGap: 0.05,
    // 동작 climb_curtain 숫자(모델 단위): 커튼 면 = 뿌리 앞 0.06 · 뒷발 = 뿌리 위 0.37 · 앞발 끝 = 뿌리 위 2.0 · 한 바퀴(20프레임)에 0.42 오름. gap = 가슴이 파고들지 않게 더 띄움(m)
    face: 0.06, foot: 0.37, reach: 2.0, stride: 0.42, gap: 0.015 },
  // 점프·떨어지기 손맛(사장님 11-22: 누르면 바로 뜨고, 자연스럽게, 막히는 느낌 없이 · 11-23: 내 맘대로 — 게임이 갈 곳을 고르지 않음).
  // 누르면 바로 뜨고(start), 누르고 있는 boost 초 동안 위로 더 밀어 올려 끝까지 꾹 = stages[].jump 높이. 오르는 중에 떼면 위로 빠르기를 cut 만큼만 남김 → 누른 시간 = 높이
  // (처음부터 끝까지 꾹 빠르기로 뜨면 사람 손 '톡'(0.08초)에도 0.4 m 넘게 떠서 소파에 올라감 → 낮게 뜨고 누르는 동안 밀어 올림. 뜨는 순간은 그대로 바로)
  air: {
    crouch: 0.03, // 서 있을 때만 이만큼 웅크렸다 뜀(초, 입력 → 뜸 50ms 안). 달리는 중(runFrom 넘는 속도)이면 웅크림 없이 바로
    runFrom: 0.25, // 이 속도(m/s, 1단계 값 · 단계마다 뛰기 속도 비례) 넘게 움직이면 웅크림 없음
    cut: 0.42, // 오르는 중에 단추를 떼면 위로 속도를 이만큼만 남김(톡 = 낮게)
    start: 0.35, // 뜨는 순간 위로 빠르기 = 끝까지 꾹 빠르기 × 이 몫(톡 0.08초 ≈ 0.2 m, 1단계)
    boost: 0.18, // 누르고 있으면 이 시간(초) 동안 위로 밀어 올림(끝까지 꾹 높이에 딱 닿게 힘을 계산). 꼭대기까지 누르면 가장 높이(약 0.5초)
    accel: 7, // 공중에서 방향 바꾸는 힘(m/s², 1단계 값 · 단계마다 뛰기 속도 비례. 땅보다 약하게)
    grab: 0.6, // 내려오며 발이 판 끝보다 몸높이의 이만큼(1단계 약 7 cm) 아래여도 앞발을 걸쳐 올라섬(이미 그쪽으로 날던 판만 · 높이·방향은 안 바꿈)
    grabFwd: 0.6, // 뿌리가 판 끝 앞이어도 나는 쪽으로 몸 반 길이의 이만큼(1단계 약 6 cm) 안이 판이면 그 끝까지 당겨 올라섬
    leap: 1.6, // 커튼에서 뛰어내릴 때 방 쪽으로 나가는 수평 빠르기(m/s, 1단계 값 · 단계마다 뛰기 속도 비례)
    coyote: 0.1, buffer: 0.12, // 가장자리에서 떨어진 뒤에도 점프 받는 시간 · 미리 누른 점프 기억
    hard: 0.32, // 이보다 높이서 떨어지면 착지 때 살짝 웅크림(그래도 lock 초 뒤엔 움직임, 1단계 값 · 배율 비례)
    lock: 0.15,
  },
  // 살아 있는 몸(lab/catmove/catLean.ts): 도는 쪽으로 기울기(옆 힘 1 m/s² 당 라디안, 최대 도) · 몸 휨(도는 빠르기 1 rad/s 당, 최대 도) ·
  // 가속 때 앞으로 쏠림(1 m/s² 당, 최대 도) · 따라가는 늦음(초) · 빠른 걸음 몸통·머리 잔떨림 거르기(재생 빠르기 1 당 초, 최대)
  lean: { roll: 0.026, rollMax: 12, bend: 0.07, bendMax: 16, pitch: 0.012, pitchMax: 6, tau: 0.08, calm: 0.008, calmMax: 0.06, calmFrom: 3 },
  stopRate: 3.5, // 멈추기 동작 재생 빠르기 상한(빠르면 발 놀림이 한 프레임에 몰려 미끄러져 보임): 그 아래로 줄인 뒤 멈춤
  // 걸음 살리기(lab/catmove/catGait.ts · 11-26 사장님 '걸음이 거의 안 보이고 뛰기가 가볍다').
  // 원인: 아기는 몸길이 0.2 m 에 걷기 0.8·뛰기 1.9 m/s 인데 동작 보폭은 0.08·0.15 m → 다리가 1초에 10~13바퀴(화면 60장에 4~6장)라 깜빡이기만 하고 안 보였음.
  // walkHz·runHz = 다리 한 바퀴 빠르기 상한(1초에 몇 바퀴, 1단계) × (배율/at)^hzExp(클수록 느긋). 모자란 보폭은 다리를 더 뻗고(reach·lift) 발 고정이 받음(조금 미끄러짐)
  // reach = 발이 앞뒤로 가는 폭 배수 · lift = 드는 발 높이 배수 · flex = 뛸 때 등 굽혔다 펴기(도, 다리 모였을 때 둥글게) ·
  // bound = 뛸 때 다리 모인 순간 몸이 뜨는 높이(모델 단위) · crouch = 뛸 때 몸 낮춤(모델 단위) · roll = 걸을 때 어깨·골반 좌우 흔들림(도) · sway = 골반 좌우 비틀기(도) ·
  // steady = 머리를 수평으로 지키는 몫(0~1, 진짜 고양이는 몸이 흔들려도 머리는 거의 그대로) · tail = 꼬리 흔들림(도, 걷기 · 뛰면 반) · tailUp = 뛸 때 꼬리 아래위 물결(도) ·
  // holdWalk·holdRun = 디딘 발을 더 오래 붙잡는 몫(발 고정 6.5 cm×배율 에 1+이만큼 · 다리가 뒤로 쭉 뻗으며 밀어냄) · runLean = 뛸 때 앞으로 숙임(도) · squash = 착지 찌그러짐(몫, 높이 hard 에서 이만큼) · brake = 세게 멈출 때 찌그러짐(몫) · spring·damp = 찌그러짐 되돌아오는 용수철(Hz·감쇠)
  gait: { walkHz: 4.5, runHz: 5.5, hzExp: -0.3, reach: 1.5, lift: 1.6, flex: 11, bound: 0.05, crouch: 0.05, roll: 6, sway: 4, steady: 0.8, tail: 12, tailUp: 8,
    holdWalk: 1, holdRun: 1.5, runLean: 3, squash: 0.2, brake: 0.14, spring: 5, damp: 0.45 },
} as const;

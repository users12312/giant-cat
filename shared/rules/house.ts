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


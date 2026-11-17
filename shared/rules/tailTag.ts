// RULES.tailTag 묶음(shared/rules.ts 가 500줄을 넘어 나눔). 쓰는 곳은 그대로 RULES.tailTag.* 로 읽는다
// 미니게임 꼬리 뺏기(혼자 모드 ?game=tail, docs/꼬리잡기-설계.md 1장). 판정·점수 식은 shared/tailTag.ts, 판 돌리기는 lab/tail/. 길이 m · 시간 초
export const TAIL_TAG_RULES = {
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
} as const;

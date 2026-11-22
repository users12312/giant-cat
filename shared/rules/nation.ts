// RULES.nation 묶음: 전국 고양이(시즌)·내 진행(털실·꾸미기·기록)을 서버에 둘 때의 숫자. 쓰는 곳은 RULES.nation.* 로 읽는다.
// 서버 server/src/me.ts·nation.ts·progress.ts, 검사 식 shared/nationCheck.ts, 폰 src/ui/rewardStore.ts·lab/hub/hubNation.ts.
// 폰이 보낸 값은 믿지 않는다: 아래 상한으로 자르고, 시간은 서버 시계로 잰다. 시간 초 · 길이 m
export const NATION_RULES = {
  // ── 시즌: 층 문턱 기본값은 RULES.hub.nation.layers(서버 설정 NATION_TH="2층,3층,4층,5층" 으로 바꿀 수 있음).
  //    5층(우주) 문턱에 닿으면 시즌을 넘기고 0 부터 새 고양이. 지난 시즌은 D1 nation_seasons 에 남긴다
  seasonStart: 0,
  historyKeep: 8, // GET /nation 에 같이 주는 지난 시즌 수
  pioneerN: 10, // 시즌마다 각 층 꼭대기에 처음 닿은 사람 이만큼(오르기)에게 개척자 기념품 + 기록판 이름
  cacheSec: 10, // GET /nation 보관(같은 내용을 여러 사람에게)
  poll: [30, 60] as readonly [number, number], // 광장이 다시 읽는 간격(이 사이 무작위)

  // ── 꼬리 뺏기 판 하나(폰이 결과를 보냄 — 지금 판은 폰 안에서 돎). 판 길이·덮치기 간격은 RULES.tailTag 에서 계산(shared/nationCheck.ts)
  match: {
    gapMul: 0.9, // 판과 판 사이 최소 = 판 길이(roundSec) × 이 값
    burst: 3, // 끊겼다 이어질 때 몰아서 보내도 되는 판 수(통 방식: 다 쓰면 판 길이마다 1개씩 다시 참)
    teamScoreMax: 150, // 한 팀 점수 상한(가상 시합 tools/tail-sim.ts 평균 약 57 → 넉넉히)
  },

  // ── 하루(한국 시각 4시 기준, shared/reward.ts dayKey) 한 사람 상한
  day: {
    matchYarn: 800, // 판 털실(한 판 최대 rules.reward.yarn.max 80 → 약 10판 이상은 털실 없음, 기록은 셈)
    nationPts: 3000, // 전국 고양이에 보태는 몫(판 + 오르기 합)
    // 한 주소(IP. IPv6 는 /64 묶음) 하루 전국 몫 상한(= 사람 3명 몫). 신분증은 공짜라 가짜 신분증 여럿으로 시즌을 억지로 넘기는 것을 막는다.
    // 교실·같은 와이파이는 함께 묶인다(신분증 발급에 Turnstile 을 붙이면 늘려도 됨). 고양이 서버(server/src/cat.ts nationAdd)가 셈
    ipNationPts: 9000,
  },
  ipTrack: 20000, // 하루에 따로 세는 주소 수 상한(넘는 새 주소의 전국 몫은 그날 안 받음 — 메모리·저장 크기 보호)

  // ── 낚시(털실 하루 상한은 rules.reward.fish.dayCap). 한 마리 최소 간격 = rules.fish.waitSec[0] + castGapSec(계산), 몰아 보내기 통
  fishBurst: 4,

  // ── 오르기 그럴듯함(shared/nationCheck.ts climbLimits 가 코스·조종 숫자로 층마다 최소 시간을 계산)
  climb: {
    speedSlack: 1.6, // 조종 최고 속도(오르기 = 점프 높이/오르는 시간, 옆 = move.speed)를 이 배까지 봐줌(움직이는 발판·태워 가기)
    lagSec: 2, // 네트워크 늦음 봐주기(층 사이 최소 시간에서 뺌)
    heightSlack: 3, // 높이 기록: 지금 층 가장 높은 발판 + 점프 높이 + 이만큼까지
    perM: 1.5, // 전국 고양이 몫: 한 판에서 새로 닿은 층의 높이(m) × 이 값(귀끝까지 약 90)
  },

  // ── 한 사람(신분증)·한 주소(IP) 횟수 제한(1분)
  rate: { idPerMin: 40, ipPerMin: 90 },

  // ── 처음 온라인으로 들어올 때 이 브라우저 기록 옮기기(한 번만). 넘는 값은 여기까지 자름
  migrate: {
    yarn: 600, matches: 300, wins: 200, steals: 3000, delivers: 3000, golds: 300, yarnEarned: 8000, bestSteals: 80,
    climbBest: 62, tops: 60,
  },
  nickMax: 20, // 별명 번호 범위(src/ui/nickWords.ts 목록 길이)
} as const;

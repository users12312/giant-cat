// RULES.hub 묶음(shared/rules.ts 가 500줄을 넘어 나눔). 쓰는 곳은 그대로 RULES.hub.* 로 읽는다
// 광장(game.html?hub=1, docs/광장-설계.md): 들어오면 먼저 서는 작은 둥근 광장. 가운데 전국 고양이 · 북 놀이 문 · 남 호수 · 동 옷장 가게 · 서 기록판. 길이 m · 시간 초
export const HUB_RULES = {
  walkR: 25, // 걷는 둥근 땅 반지름(가운데에서). 남쪽은 호수 물가에서 막힘(나루 위는 걸음)
  moveSpeed: 6.5, runMul: 1.6, // 광장은 작아서 마을(11)보다 천천히
  catSize: [7.5, 10] as readonly [number, number], // 전국 고양이 보이는 크기(배): 1층 처음 → 5층 끝. 층 안에서는 쌓인 몫만큼 사이 값
  // 전국 고양이(TODO server: 지금은 이 브라우저 값). 층 문턱 = 쌓인 성장 몫(꼬리 뺏기 결과 nationalGain 합). 처음엔 낮게(사람이 적어도 열리게)
  nation: { startPts: 3400, layers: [0, 6000, 20000, 60000, 150000] as readonly number[] },
  layerNames: ['마을', '지붕', '구름', '하늘', '우주'] as readonly string[],
  npc: 6, // 돌아다니는 AI 수(꾸미기 아무거나)
  matchEvery: [45, 80] as readonly [number, number], // '판이 열렸어요' 알림 간격(TODO server: 지금은 흉내, 혼자 판은 언제든 들어감)
  petCd: 1.4, // 쓰다듬기 다시 하기까지
  reach: { gate: 4, climb: 5.6, dock: 1.6, closet: 3.6, board: 3.4, pet: 4.5 }, // 행동 단추가 뜨는 거리(climb = 지나가며 들어가는 사람이 놓치지 않게 넓게)
  // 폰: 가까이 단계(뼈 있는 몸 + 꾸미기) 인원을 지난 프레임 삼각형으로 조절(넘으면 줄이고 남으면 늘림, nearMax 까지). PC 는 nearMax 고정
  lod: { nearMax: 4, pcNearMax: 8, hi: 46000, lo: 40000, step: 0.3 },
} as const;

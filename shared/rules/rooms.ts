// RULES.rooms: 방 늘리기 1단계 — 복도 + 아이방(docs/아파트-설계.md 3장·4-2·6장, 11-27). 길이 m · 시간 초 · 빠르기 m/s.
// 쓰는 곳: lab/house/houseRooms.ts(받기·문·방마다 그리기) · kidsWorld.ts(자리) · catChainKids.ts(장치 E·F·G) · catGrow.itemRule(물건 점수).
export const ROOMS_RULES = {
  // 이야기 판: 거실 판이 시작되고 load 초 뒤 복도·아이방 자산을 뒤에서 받음(처음 받는 양에 안 들어감) → 다 받으면 미닫이 문이 open 초 동안 열림
  load: 4, open: 1.4,
  // 문 너머 방 그리기: 카메라가 있는 방 + 열린 문(문 구멍 상자 margin m 부풀림)이 화면 안에 들면 그 너머 방.
  //  문 둘 너머까지 다 그리면 budget(세상 삼각형)을 넘을 때는 한쪽을 '문틈 그림 판'(문 구멍에서 dist m 떨어져 미리 찍은 그림)으로
  portal: { margin: 0.05, dist: 2.2 },
  budget: 50000,
  // 아이방·복도 물건 점수(id 끝 숫자를 뗀 이름 → 필요 크기·점수, houseMission.items 와 같은 뜻)
  items: {
    kblock: { need: 0, pts: 0.3 }, domino: { need: 0, pts: 0.15 }, xylo: { need: 0, pts: 1 }, // 블록 탑 · S자 도미노 · 장난감 실로폰
    bball: { need: 0, pts: 0.5 }, pin: { need: 0, pts: 0.3 }, // 볼링 공 · 핀
  } as Readonly<Record<string, { need: number; pts: number }>>,
  // 장치 E 블록 탑 둘(각 n 개) · F 도미노(n 개, seg 개씩 곧은 조각으로 나눔 — 꺾이는 곳은 앞 조각 끝이 기울면 다음 조각 첫 개를 push m/s 로 밂, gap 초 뒤)
  blocks: { n: 10 },
  //  블록 탑이 무너져 블록이 책상 아래로 떨어지면 late 초 뒤 첫 도미노를 침(E → F)
  domino: { n: 24, seg: 4, push: 0.5, gap: 0.04, upY: 0.93, late: 0.5 },
  // G 복도 볼링: 공이 바닥에서 구르는 동안 복도 가운데 줄로 steer(1/초)만큼 당기고 빠르기를 min 이상으로 · 핀 10개
  bowl: { min: 1.25, steer: 2.5, pins: 10 },
  // 빛 탐침(three 좌표): 아이방 가운데 · 복도 가운데
  probes: { kids: [-1.4, 0.45, -3.9] as readonly number[], hall: [2.2, 0.45, -3.0] as readonly number[] },
} as const;

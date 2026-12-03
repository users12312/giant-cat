// RULES.bed: 방 늘리기 3단계 — 안방(docs/아파트-설계.md 4-4, 11-28. 자리는 식탁 쪽 앞 벽 문 — tools/blender/house_bed.py). 길이 m · 시간 초 · 빠르기 m/s.
// 쓰는 곳: lab/house/houseRooms.ts(받기·문) · catChainBed.ts(장치 N·L·O) · catHouse(이야기 판 문 여는 때) · catGrow.itemRule(물건 점수).
export const BED_RULES = {
  // 이야기 판: 서재를 받은 뒤 load 초 지나 안방 자산을 뒤에서 받아 둠 → 문은 아래 open 조건에서 swing 초 동안 안으로 열림
  load: 6, swing: 1.1,
  // 문 여는 때(이야기 판, 서재 문이 열린 뒤): 서재 장치가 처음 와르르 끝났을 때 · 또는 말썽 게이지가 gauge 넘음 · 또는 판 시작 뒤 secs 초
  //  (거실 목표 먼저 — 위험·보상이 큰 '쉬는 방'은 마지막에 열림)
  open: { gauge: 0.6, secs: 480 },
  // 물건 점수(id 끝 숫자를 뗀 이름 → 필요 크기·점수, houseMission.items 와 같은 뜻)
  items: {
    bpot: { need: 0, pts: 1 }, bsucc: { need: 0, pts: 0.8 }, // 화분 계단(큰 화분 · 다육 화분) — 깨지면 흙
    bbottle: { need: 0, pts: 0.5 }, bjar: { need: 0, pts: 0.5 }, bperfume: { need: 0, pts: 0.8 }, // 화장대 병 줄
    bcushion: { need: 0, pts: 0.4 }, // 침대 쿠션 산
  } as Readonly<Record<string, { need: number; pts: number }>>,
  // N 화분 계단: 한 칸이 흔들리면(맨 위부터) stagger 초씩 차례로 방 쪽(-x)으로 kick m/s 밀고 up m/s 띄움 · 다음 칸은 next 초 뒤(떨어진 화분이 치기 전에도 이어지게)
  //  again 초 뒤에도 제자리 근처(8 cm 안)면 againK 배로 한 번 더 · 떨어진 화분은 settle 초 지나 settleV m/s 아래면 재움
  pots: { stagger: 0.12, kick: 1.5, up: 0.5, spin: 2.5, next: 0.55, again: 0.6, againK: 1.5, settle: 1.2, settleV: 0.4 },
  // O 침대 쿠션 산(아래 → 위 크기 가로·높이·깊이 m · 무게 kg)
  cushions: [[0.46, 0.13, 0.46, 0.45], [0.42, 0.12, 0.42, 0.4], [0.38, 0.12, 0.38, 0.35], [0.34, 0.11, 0.34, 0.3], [0.3, 0.1, 0.3, 0.25]] as readonly (readonly number[])[],
  // 빛 탐침(three 좌표): 안방 가운데
  probe: [6.0, 0.6, 4.2] as readonly number[],
} as const;

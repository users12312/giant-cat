// RULES.study: 방 늘리기 2단계 — 서재(docs/아파트-설계.md 3장·4-3, 11-28). 길이 m · 시간 초 · 빠르기 m/s.
// 쓰는 곳: lab/house/houseRooms.ts(받기·문) · catChainStudy.ts(장치 I·J·K) · catHouse(이야기 판 문 여는 때) · catGrow.itemRule(물건 점수).
export const STUDY_RULES = {
  // 이야기 판: 복도·아이방을 받은 뒤 load 초 지나 서재 자산을 뒤에서 받아 둠 → 문은 아래 open 조건에서 swing 초 동안 안으로 열림
  load: 6, swing: 1.1,
  // 문 여는 때(이야기 판): 아이방 장치(블록·도미노 또는 복도 볼링)가 처음 와르르 끝났을 때 · 또는 말썽 게이지가 gauge(0~1, 전체 몫) 넘음 · 또는 판 시작 뒤 secs 초
  //  (거실 목표 먼저 — 처음 몇 분은 거실·아이방만, 그다음 '아빠 방'이 열려 새 놀이가 생김)
  open: { gauge: 0.4, secs: 300 },
  // 물건 점수(id 끝 숫자를 뗀 이름 → 필요 크기·점수, houseMission.items 와 같은 뜻)
  items: {
    sbook: { need: 0, pts: 0.2 }, // 책장 책(50)
    dmug: { need: 0, pts: 0.8 }, dpencup: { need: 0, pts: 0.6 }, dpen: { need: 0, pts: 0.2 }, dnote: { need: 0, pts: 0.3 }, // 책상 앞 끝 줄
    sfile: { need: 0, pts: 0.5 }, // 서류 상자 탑
  } as Readonly<Record<string, { need: number; pts: number }>>,
  // I 책장 와르르: 칸마다 책 n 권(두께 t0~t1 · 높이 h0~h1 · 깊이 d0~d1 · 사이 gap m)
  books: { n: 10, t0: 0.028, t1: 0.046, h0: 0.2, h1: 0.3, d0: 0.15, d1: 0.21, gap: 0.008 },
  //  칸마다 물결: 움직인 책에서 양옆으로 stagger 초씩 차례로 — 줄 방향 slide m/s · 기울이는 spin rad/s(+무작위 2) · tipY = 이보다 기울면 '기운 책'
  //  기운 책은 spill 몫만 방 쪽(-z)으로 out(+무작위 outJit) m/s · 위로 up 밀어 칸 밖으로 쏟음(나머지는 칸에 기대 남음) · 물결이 지나간 뒤 next 초에 아래 칸
  cascade: { stagger: 0.07, slide: 0.15, spin: 3, tipY: 0.9, spill: 0.85, out: 1.2, outJit: 0.4, up: 0.05, next: 0.35, lowOut: 0.15, lowUp: 0, settle: 0.7, settleV: 0.5 }, // lowOut·lowUp = 맨 위에서 한 칸 내려갈 때마다 더함 (위로 띄우면 윗칸 판에 부딪혀 도로 섬 — up 은 작게) · 칸 아래로 떨어진 책은 settle 초 뒤 settleV m/s 아래면 바로 재움
  // K 서류 상자 탑(아래 → 위 n 개, 가로·높이·깊이 m · 무게 kg)
  files: { n: 5, x: 0.34, y: 0.12, z: 0.26, mass: 0.5 },
  // 빛 탐침(three 좌표): 서재 가운데
  probe: [1.5, 0.5, -4.9] as readonly number[],
} as const;

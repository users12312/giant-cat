// RULES.chain: 와르르 장치(연쇄 장치 5종, docs/아파트-설계.md 2장·7장 1단계). 길이 m · 빠르기 m/s · 시간 초.
// 쓰는 곳: lab/house/catChain.ts(장치 돌리기·와르르 기록) · catChainProps.ts(거실 장치 3개 자리·물건) · catGrow.itemRule(장치 물건 점수).
export const CHAIN_RULES = {
  // 장치 물건 점수(id 끝 숫자를 뗀 이름 → 필요 크기·점수, houseMission.items 와 같은 뜻 · 표에 없으면 need 0 · pts 1)
  items: {
    rack: { need: 0, pts: 1.5 }, rplate: { need: 0, pts: 0.6 }, rcup: { need: 0, pts: 0.6 }, // 식기 건조대 · 그 안 접시·컵
    tcup: { need: 0, pts: 0.6 }, // 식탁 컵 줄
    cbox: { need: 0, pts: 0.8 }, cball: { need: 0, pts: 0.5 }, bottle: { need: 0, pts: 0.35 }, // 택배 상자 탑 · 고양이 공 · 생수병 줄
  } as Readonly<Record<string, { need: number; pts: number; eat?: number }>>,
  // 방아쇠: 장치 물건이 이 빠르기(m/s)나 도는 빠르기(rad/s)를 넘게 움직이면 시작(고양이가 살짝 스친 것은 빼려고)
  trigger: { v: 0.18, w: 1.2 },
  // 끝: 장치 물건이 다 거의 멈춘 채 still 초 지나면 끝(아무리 길어도 max 초) · 끝난 뒤 moved 개 넘게 움직였으면 '와르르' 마무리 소리
  done: { still: 0.8, max: 9, stillV: 0.12, payoff: 4 },
  // ① 줄 도미노: 앞 것이 upY 아래로 기울면 gap 초 뒤 다음 것 윗부분을 줄 방향으로 push m/s 만큼 밂(무게 × push 충격)
  domino: { upY: 0.93, gap: 0.05, push: 0.55, at: 0.8 },
  // ② 탑: 방아쇠 뒤 맞은 칸부터 위를 stagger 초 간격으로 넘어질 쪽으로 push m/s(윗부분을 침) (한 칸 위마다 25% 더) · 맨 아래는 slide m/s 만 밀림
  tower: { stagger: 0.06, push: 1.3, slide: 0.35, up: 0.15 },
  // ③ 굴러가기: 바닥(y < floor) 에 닿아 구르는 동안 secs 초 동안 목표 쪽으로 방향을 turn(1/초) 만큼 틀고 빠르기를 min~max 로
  roll: { floor: 0.12, secs: 4, turn: 3.5, min: 0.9, max: 1.8, near: 0.1 },
  // ④ 쏟아짐: 받침을 밀면 넘어질 쪽으로 kick m/s · 위로 up m/s · 도는 spin rad/s → tilt 도 넘게 기울거나 drop m 넘게 떨어지면 속 내용물이 흩어짐(spread m/s 무작위) · again 초 지나도 받침이 멈춰 있으면 한 번 더 툭 · late 초 지나면 그냥 흩어짐
  spill: { kick: 1.7, up: 1.2, spin: 4, tilt: 25, drop: 0.12, spread: 0.6, late: 1.2, again: 0.35 },
  // ⑤ 쓸어내기: 하나가 움직이면 줄을 따라 gap 초 간격으로 차례로 along(줄 방향) + out(가장자리 밖) m/s · 위로 up
  sweep: { gap: 0.07, along: 0.55, out: 0.75, up: 0.25 },
  // 와르르 기록(시험·간격 재기): 물건 사건(떨어짐·쓰러짐·깨짐)이 gap 초 안에 이어진 덩어리가 사건 events 개 이상 · 물건 items 개 이상이면 와르르 한 번
  burst: { gap: 1.2, events: 4, items: 3 },
} as const;

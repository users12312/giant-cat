// RULES.chain: 와르르 장치(연쇄 장치 5종, docs/아파트-설계.md 2장·7장 1단계). 길이 m · 빠르기 m/s · 시간 초.
// 쓰는 곳: lab/house/catChain.ts(장치 돌리기·와르르 기록) · catChainProps.ts(거실 장치 3개 자리·물건, 식탁 그릇 모양 tableware.ts) · catGrow.itemRule(장치 물건 점수).
export const CHAIN_RULES = {
  // 장치 물건 점수(id 끝 숫자를 뗀 이름 → 필요 크기·점수, houseMission.items 와 같은 뜻 · 표에 없으면 need 0 · pts 1)
  items: {
    rack: { need: 0, pts: 1.5 }, rplate: { need: 0, pts: 0.6 }, rcup: { need: 0, pts: 0.6 }, // 식기 건조대 · 그 안 접시·컵
    // 식탁 앞 끝 아침 그릇 11개(12-04, 합 5.0 = 예전 컵 10개 × 0.5 와 같게): 유리컵 · 국그릇 · 밥그릇 · 반찬 접시 · 숟가락 · 젓가락 · 물주전자
    tglass: { need: 0, pts: 0.5 }, tsoup: { need: 0, pts: 0.5 }, trice: { need: 0, pts: 0.5 }, tside: { need: 0, pts: 0.4 }, tspoon: { need: 0, pts: 0.2 }, tchop: { need: 0, pts: 0.2 }, tjug: { need: 0, pts: 0.8 },
    // 택배 상자 탑 · 고양이 공 · 2 L 생수 17병(12-04, 0.3 × 17 = 5.1 ≈ 예전 500 mL 20개 × 0.25)
    cbox: { need: 0, pts: 0.8 }, cball: { need: 0, pts: 0.5 }, bottle: { need: 0, pts: 0.3 },
  } as Readonly<Record<string, { need: number; pts: number; eat?: number }>>,
  // 방아쇠: 장치 물건이 이 빠르기(m/s)나 도는 빠르기(rad/s)를 넘게 움직이면 시작(고양이가 살짝 스친 것은 빼려고)
  trigger: { v: 0.18, w: 1.2 },
  // 끝: 장치 물건이 다 거의 멈춘 채 still 초 지나면 끝(아무리 길어도 max 초) · 끝난 뒤 moved 개 넘게 움직였으면 '와르르' 마무리 소리
  done: { still: 0.8, max: 9, stillV: 0.12, payoff: 4, grace: 1 }, // grace = 다시 세운 뒤 이 초 동안은 저절로 시작 안 함
  // ① 줄 도미노: 앞 것이 upY 아래로 기울면 gap 초 뒤 다음 것 윗부분을 줄 방향으로 push m/s 만큼 밂(무게 × push 충격)
  //  (12-04) 촘촘한 묶음(생수 wave): 맞은 것부터 wave 초 간격으로 차례로 dir 쪽으로 push × waveK 만큼 밂(붙어 서 있어 혼자서는 못 기욺)
  domino: { upY: 0.93, gap: 0.05, push: 0.55, at: 0.8, wave: 0.07, waveK: 1.6, againT: 1.6 }, // againT = 시작 뒤 이 초에 아직 선 병은 tower.againK 배로 한 번 더
  // ② 탑: 방아쇠 뒤 맞은 칸부터 위를 stagger 초 간격으로 넘어질 쪽으로 push m/s(윗부분을 침) (한 칸 위마다 25% 더) · 맨 아래는 slide m/s 만 밀림
  // (11-27 손질) 칸마다 넘어질 쪽으로 spin rad/s 기울임(층마다 30% 더) — 통째로 미끄러지기만 하던 아래 칸도 쓰러짐
  tower: { stagger: 0.06, push: 0.9, slide: 0.35, up: 0.4, spin: 5.5,
    // 맞기 전엔 굳힘(움직이지 않는 몸): 고양이가 탑 가운데에서 wake m(+ 몸 크기 비례) 안에 오면 풀림 · 멀어지면 다시 굳힘(cannon-es 쌓기 떨림 막기)
    wake: 0.75,
    // 무너진 뒤 again 초에 아직 서 있는 칸은 againK 배 세게 한 번 더 기울임(큰 몸이 밀어 아래 칸이 서 있던 흠)
    again: 0.45, againK: 1.8 },
  // ③ 굴러가기: 바닥(y < floor) 에 닿아 구르는 동안 secs 초 동안 목표 쪽으로 방향을 turn(1/초) 만큼 틀고 빠르기를 min~max 로
  roll: { floor: 0.12, secs: 4, turn: 3.5, min: 0.9, max: 1.8, near: 0.1 },
  // ④ 쏟아짐: 받침을 밀면 넘어질 쪽으로 kick m/s · 위로 up m/s · 도는 spin rad/s → tilt 도 넘게 기울거나 drop m 넘게 떨어지면 속 내용물이 흩어짐(spread m/s 무작위) · late 초 지나면 그냥 흩어짐
  //  (11-27) 처음 drive 초 동안(제자리에서 reach m 갈 때까지)은 받침을 lift m 띄운 채 kick 으로 밀어 가장자리 밖까지(조리대 판 이음매에 걸려 제자리 통 튀던 흠)
  spill: { kick: 1.6, up: 0.3, spin: 1.2, tilt: 25, drop: 0.12, spread: 0.6, late: 1.2, drive: 0.45, reach: 0.3, lift: 0.008 },
  // ⑤ 쓸어내기: 하나가 움직이면 줄을 따라 gap 초 간격으로 차례로 along(줄 방향) + out(가장자리 밖) m/s · 위로 up
  sweep: { gap: 0.6, along: 0.55, out: 0.75, up: 0.25 }, // gap = 줄 1 m 당 초(두 줄이면 가까운 것부터)
  // 와르르 기록(시험·간격 재기): 물건 사건(떨어짐·쓰러짐·깨짐)이 gap 초 안에 이어진 덩어리가 사건 events 개 이상 · 물건 items 개 이상이면 와르르 한 번
  burst: { gap: 1.2, events: 4, items: 3 },
  // 빠른 판만: 무너진 장치는 끝난 뒤 after 초 지나고 고양이가 장치 가운데에서 far m(몸 크기 비례) 넘게 떨어져 있으면 저절로 다시 세움(pop 초 동안 통 튀어나옴) — 이야기 판은 아빠가 치움
  autoReset: { after: 12, far: 2.5, pop: 0.35 },
  // 손맛(catChainFx, 와르르 순간 — 책 도미노도 같이): 물건 사건이 gap 초 안에 이어진 덩어리의 물건 수 N 으로
  //  흔들기 = 카메라를 trauma(0~1) 만큼 — 사건마다 hit + N 에 비례(perItem, max 까지) · 초당 decay 씩 줄어듦 · 흔들 폭 amp m · 기울기 roll 라디안 · 빠르기 hz
  //  글씨 '×N 와르르!' = N 이 text 개 이상 · 크게 big 개 이상 · 소리 = 사건마다 음 1 + N × pitch(최대 pitchMax) · 크기 1 + N × vol(최대 volMax)
  //  멈칫(느리게) = 덩어리가 slowN 개가 되는 순간 slow 초 동안 시간 slowK 배(한 덩어리에 한 번) · 먼지 = 장치 물건이 dustV m/s 넘게 바닥(dustY m 아래)에 닿을 때(초당 dustMax 번)
  juice: { gap: 0.7, hit: 0.06, perItem: 0.04, max: 0.7, decay: 1.8, amp: 0.05, roll: 0.02, hz: 22,
    text: 4, big: 10, pitch: 0.035, pitchMax: 0.5, vol: 0.04, volMax: 0.6, slowN: 8, slow: 0.25, slowK: 0.4, dustV: 1.1, dustY: 0.2, dustMax: 6 },
} as const;

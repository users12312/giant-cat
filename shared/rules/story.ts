// 이야기 "아빠, 나 좀 봐 줘"(docs/이야기-설계.md, 12-03 사장님 OK): 장면마다 자막 몇 줄 + 작은 연출. 글·숫자는 여기 한 곳.
// 쓰는 곳: src/ui/storyLine.ts(자막 띠) · lab/house/houseIntro.ts(시작 장면) · houseTip(놀이 시작 안내) · houseEscape(현관 탈출) · catRound(거실 시간 끝 카드)
//  · lab/market/marketPlay(시장 첫 화면) · bigcat(빅캣 직전 멈칫) · endWin(지붕 위) · endDream(거실 꿈) · endFail(이동장·낮잠).
// 자막 글: 한 줄 18자 안팎, 최대 두 줄('\n' = 줄 바꿈 자리). 시간 초 · 길이 m · 각도 도. 좌표는 three(거실: 소파 앉는 면 x -0.65~1.35 · z 1.43~2.03 · 높이 0.42).

export const STORY_RULES = {
  /** localStorage 키: 시작 장면을 한 번 끝까지 봤음(두 번째 판부터 자동 건너뛰기) */
  seenKey: 'bigcat-story-v1',
  /** 자막 한 줄 보이는 시간 = base + 글자 수 × perChar(min~max 로 자름) · 줄 바꿀 때 흐려지는 틈 swap ·
   *  줄이 뜬 뒤 tapAfter 초 지나야 누름으로 넘어감 · 마지막 줄이 사라진 뒤 eatAfter 초 동안 누름은 놀이로 안 샘(겹쳐 누름) */
  read: { base: 1.1, perChar: 0.085, min: 2.0, max: 3.9, swap: 0.16, tapAfter: 0.3, eatAfter: 0.35 },
  lines: {
    intro: ['오늘도 아빠는\n노트북만 봐요.', '장난감은 소파 밑에\n굴러간 지 오래.', '…좋아.\n아빠가 나를 보게 만들 거야.'],
    /** 놀이 시작 안내(houseTip, 굵은 글 <b>) */
    tip: '물건을 떨어뜨려 <b>말썽 게이지</b>를 채워요<small>들키면 아빠가 나를 안아다 놓고 다시 노트북으로 가요</small>',
    /** 시장 첫 화면 자막 뒤 안내(marketHud tip, 굵은 글 <b> · 작은 둘째 줄 <small>) — 12-04 점검: 시장에선 무엇을 할지 글이 없었음 */
    marketTip: '물건을 떨어뜨려 <b>말썽 게이지</b>를 가득 채워요<small>상인에게 3번 잡히면 끝나요</small>',
    escape: ['아빠가 한숨을 쉬며\n쓰레기를 들고 나가요.', '현관문이 조금 열려 있어요…', '바깥은 어떤 곳일까?'],
    market: ['시장은 너무 넓고,\n나는 너무 작아요.', '아무도 나를 안 봐요.'],
    bigcat: ['나도 크면…\n다들 나를 봐 줄까?'],
    roof: ['이제 모두가 나를 봐요.', '그런데…\n아빠는 어디 있지?'],
    dream: ['꿈이었을까?', '아빠가 노트북을 덮었어요.', '작아도 괜찮아.\n이제 아빠가 보고 있으니까.'],
    /** 거실 시간 끝 카드(catRound lose) 끝에 붙는 한 줄 */
    houseLose: '내일은 더 크게 말썽 부려야지.',
    carrier: ['상인 아저씨가\n이동장에 넣었어요…', '아빠가 데리러 왔으면.'],
    nap: ['놀다 지쳐 잠들었어요.', '꿈에서는\n더 클 수 있을까?'],
  },
  // 시작 장면(houseIntro, 약 12초): 식탁 노트북 앞 의자에 앉은 아빠(타자 치듯 두 손) · 발치의 아기 고양이가 올려다봄 · 소파 밑 털실 공.
  //  컷마다 자막 한 줄(누르면 다음 줄 = 다음 컷). dad = 앉는 자리(x, z, 바라보는 쪽 도 — -90 = -x 노트북 쪽) · seat = 소파(0.42) 기준 앉은 몸 높이 더함(m, 식탁 의자 0.45)
  //  type = 타자 손: 노트북 자판 앞(x, y, z) · 두 손 사이 m · 톡톡 높이 m · 손마다 초당 번 · cat = 고양이 자리(x, z, 바라보는 쪽 도) · yarn = 털실 공 제자리(소파 앞 밑, x, z)
  //  cams = 컷 카메라 자리 pos·보는 점 look(m) — 가로(pc)·세로(tall) 따로 · drift = 컷 동안 다가가는 몫 · fade = 끝 어둠(초) · after = 놀이가 시작된 뒤에도 아빠가 노트북을 더 하는 초
  intro: {
    dad: [4.77, -0.40, -90] as readonly number[], seat: 0.03,
    type: { at: [4.4, 0.76, -0.40] as readonly number[], gap: 0.17, amp: 0.012, hz: [5.3, 6.1] as readonly number[] },
    cat: [4.5, 0.36, 160] as readonly number[], // 아빠 머리를 올려다볼 수 있게 0.8 m 앞(고양이 고개는 위로 30° 까지)
    yarn: [0.42, 1.385] as readonly number[],
    cams: {
      pc: [
        { pos: [5.45, 1.35, 0.85], look: [4.45, 0.62, -0.28] },
        { pos: [0.62, 0.17, 0.78], look: [0.42, 0.07, 1.38] },
        { pos: [5.25, 0.3, 0.45], look: [4.62, 0.42, 0.05] },
      ] as readonly { pos: readonly number[]; look: readonly number[] }[],
      tall: [
        { pos: [5.6, 1.45, 1.05], look: [4.5, 0.6, -0.28] },
        { pos: [0.66, 0.2, 0.62], look: [0.42, 0.07, 1.38] },
        { pos: [4.34, 0.2, 1.05], look: [4.62, 0.55, -0.2] },
      ] as readonly { pos: readonly number[]; look: readonly number[] }[],
    },
    drift: 0.06, fade: 0.35, after: 6,
  },
  /** 현관 탈출: 아빠가 문 밖으로 나간 뒤 '현관문이 조금 열려 있어요…' 를 이만큼(초) 본 뒤 고양이가 뛰어나감 */
  escapeHold: 1.4,
  /** 시장 첫 화면: 자막 동안 고양이·상인·시계가 멈춤(첫 줄은 어둠이 걷힌 뒤 delay 초) */
  market: { delay: 0.5 },
  /** 시장 안내(marketTip)가 떠 있는 초(첫 말썽·먹기에 먼저 사라짐) */
  tipSecs: 14,
  /** 빅캣 직전 멈칫: 자막 한 줄이 떠 있는 동안 고양이가 멈춤(최소 hold 초 — 누르면 더 빨리) */
  bigcat: { hold: 1.0 },
  /** 지붕 위(endWin): 사람들이 올려다볼 때 첫 줄 crowdAt 초 뒤 · 둘째 줄 동안 두리번(wonder 초, 하품 전)
   *  두리번 카메라 = 고양이 등 뒤 조금 옆(side 도)에서 어깨 너머로 동네를 봄: 뒤 back m · 옆 side 도 · 보는 점 = 앞 ahead m(셋 다 가로 · 세로 화면) · 높이 up m · 보는 점 높이 lookUp m
   *  고개 = 좌우 turn 도 · 눈높이 eye m(지붕 위) */
  roof: { crowdAt: 0.3, wonder: 2.2, cam: { back: [7.5, 10.5] as readonly number[], up: 4.2, side: [24, 6] as readonly number[], ahead: [10, 5] as readonly number[], lookUp: 2.6 }, turn: 55, eye: 3.4 },
  /** 이동장·낮잠(endFail): 자막이 뜨는 때(장면 시작부터 초, 줄마다) — 카드는 marketEnding carrier.t.card · nap.card */
  carrier: { at: [3.4, 5.6] as readonly number[] },
  nap: { at: [2.4, 4.4] as readonly number[] }, // 엎드릴 때 ① · 몸 말고 잠든 뒤 ②
} as const;

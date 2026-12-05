// RULES.goal: 위쪽 '다음 목표' 한 줄(lab/house/goalHud.ts, 12-04 멘토 '다음 스테이지까지 몇 점 더?' — 목표가 안 보임).
// 이야기 판 거실에서 게이지 바로 밑에 한 줄: 다음에 열릴 방(서재 → 안방) 또는 현관 탈출까지 남은 말썽 점수(진짜 게이지 점수 = catGrow 구간 길이 합 기준).
// 방이 열리면 가운데 위에 짧은 알림 + 그 방에 들어갈 때까지 '…로 가 보세요' 줄과 화면 가장자리 작은 화살표.
// 문 여는 조건(게이지 몫)은 shared/rules/study.ts · bed.ts open.gauge 를 그대로 읽는다(여기 따로 두지 않음). 시간 초 · 길이 px.
export const GOAL_RULES = {
  toast: 2.6, // 방이 열렸어요 알림이 떠 있는 시간(초)
  hint: 45, // 방이 열린 뒤 '…로 가 보세요' 를 이만큼(초) 보이고도 안 들어가면 다음 목표 줄로(안 가도 괜찮음)
  pulse: 0.55, // 남은 점수가 줄 때 한 줄이 통 튀는 시간(초)
  doorY: 0.55, // 화살표가 가리키는 문 높이(m, 바닥 위)
  // 화살표: 화면 가장자리에서 edge px 안쪽 · 위쪽 top px 아래(게이지·목표 줄 밑) · 폰은 아래 bottomTouch px 위(조이스틱·단추 위), PC 는 bottom px
  arrow: { edge: 30, top: 120, bottom: 70, bottomTouch: 230 },
  text: {
    study: '다음: 아빠 서재 열기',
    bed: '다음: 안방 열기',
    escape: '다음: 현관으로 탈출',
    more: (n: number) => `말썽 <b>${n}점</b> 더!`,
    soon: '곧 열려요!',
    studyAlt: '아이방 장난감을 와르르 무너뜨려도 열려요',
    bedAlt: '서재에서 와르르 쏟아도 열려요',
    escapeAlt: '가득 차면 아빠가 현관문을 열어요',
    studyOpen: '아빠 서재가 열렸어요!',
    bedOpen: '안방이 열렸어요!',
    goStudy: '복도 안쪽 <b>서재</b>로 가 보세요',
    goBed: '식탁 옆 <b>안방</b>으로 가 보세요',
    escapeLeft: (n: number) => `현관 탈출까지 말썽 ${n}점`, // '가 보세요' 줄 밑 작은 글
  },
} as const;

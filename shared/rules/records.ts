// RULES 와 따로 두는 '판이 끝나도 남는 것' 숫자 — 최고 등급 저장(localStorage) · 사진 저장(결과 카드 PNG).
// 쓰는 곳: src/ui/records.ts(최고 등급) · lab/quick/quickTitle.ts(시작 화면 칩) · lab/market/marketShare.ts(사진 저장).

export const RECORDS_RULES = {
  /** 최고 등급 저장: 키 · 글자 수 상한(넘거나 깨지면 버림) · 등급 순서(앞이 높음) */
  best: { key: 'bigcat-best-v1', maxChars: 16, order: ['S', 'A', 'B', 'C'] as readonly string[] },
  /** 사진 저장 PNG: 가로 · 세로 px · 위쪽 게임 화면이 차지하는 세로 몫 · 파일 이름 · 공유 글 · 주소 글자
   *  fontMs = 글꼴 기다림 상한 · makeMs = 화면 잡기~PNG 만들기 상한(넘으면 '다시 눌러 주세요') · shareMs = 공유 창이 답을 안 줘도 단추를 다시 살리는 시간(12-04: 단추가 '만드는 중…'에 영영 멈추지 않게) */
  photo: { w: 1080, h: 1350, frameFrac: 0.52, file: 'narang-nolla.png', url: 'lasttrain.kr/play', shareText: '나랑 놀아 — 아기 고양이가 아파트와 시장을 어지럽히는 3D 게임',
    fontMs: 2500, makeMs: 8000, shareMs: 20000 },
  /** 사진 등급 동그라미 색(S 금 · A 주황 · B 초록 · C 갈색) · 테두리·그림자 갈색 */
  gradeColor: { S: '#f2b430', A: '#f08a3c', B: '#6fae5a', C: '#a7805a' } as Record<string, string>,
  edge: '#4a2a14',
  /** 사진 아래 엔딩 이름(카드의 kind) */
  endName: { win: '지붕 위의 빅캣', carrier: '이동장 엔딩', lose: '낮잠 엔딩' } as Record<string, string>,
} as const;

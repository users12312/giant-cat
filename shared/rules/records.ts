// RULES 와 따로 두는 '판이 끝나도 남는 것' 숫자 — 최고 등급 저장(localStorage) · 사진 저장(결과 카드 PNG).
// 쓰는 곳: src/ui/records.ts(최고 등급) · lab/quick/quickTitle.ts(시작 화면 칩) · lab/market/marketShare.ts(사진 저장).

export const RECORDS_RULES = {
  /** 최고 등급 저장: 키 · 글자 수 상한(넘거나 깨지면 버림) · 등급 순서(앞이 높음) */
  best: { key: 'bigcat-best-v1', maxChars: 16, order: ['S', 'A', 'B', 'C'] as readonly string[] },
  /** 사진 저장 PNG: 가로 · 세로 px · 위쪽 게임 화면이 차지하는 세로 몫 · 파일 이름 · 공유 글 · 주소 글자 */
  photo: { w: 1080, h: 1350, frameFrac: 0.56, file: 'bigcat.png', url: 'lasttrain.kr/play', shareText: '빅캣 — 아기 고양이가 거대 고양이가 되는 3D 게임' },
} as const;

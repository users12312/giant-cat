// 손으로 그린 작은 SVG 아이콘(이모지 대신: 어느 폰에서나 같은 모양)
const wrap = (b: string, v = 32) => `<svg viewBox="0 0 ${v} ${v}" width="100%" height="100%" aria-hidden="true">${b}</svg>`;
export const ICONS = {
  stone: wrap('<path d="M7 22 4 15l6-8 9-2 8 7-2 10-8 4z" fill="#b9c3dc" stroke="#26305a" stroke-width="2" stroke-linejoin="round"/><path d="M10 9l4 5 8-3" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/>'),
  food: wrap('<path d="M5 17c0-6 5-10 11-10s11 4 11 10-5 9-11 9S5 23 5 17z" fill="#ffa94a" stroke="#26305a" stroke-width="2"/><circle cx="12" cy="15" r="2" fill="#26305a"/><circle cx="19" cy="13" r="1.6" fill="#26305a"/><circle cx="17" cy="20" r="1.6" fill="#26305a"/>'),
  churu: wrap('<rect x="5" y="11" width="18" height="10" rx="5" fill="#ff8fb1" stroke="#26305a" stroke-width="2"/><rect x="22" y="13" width="6" height="6" rx="2" fill="#fff" stroke="#26305a" stroke-width="2"/><path d="M10 14h8" stroke="#fff" stroke-width="2" stroke-linecap="round"/>'),
  heart: wrap('<path d="M16 27C3 18 5 6 16 11c11-5 13 7 0 16z" fill="#ff7fa3" stroke="#26305a" stroke-width="2" stroke-linejoin="round"/>'),
  cat: wrap('<path d="M5 12 6 4l6 4h8l6-4 1 8c2 8-3 15-11 15S3 20 5 12z" fill="#ffd54a" stroke="#26305a" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="16" r="1.8" fill="#26305a"/><circle cx="20" cy="16" r="1.8" fill="#26305a"/><path d="M14 20q2 2 4 0" fill="none" stroke="#26305a" stroke-width="2" stroke-linecap="round"/>'),
  bowl: wrap('<path d="M3 15h26c0 8-5 13-13 13S3 23 3 15z" fill="#ffd54a" stroke="#26305a" stroke-width="2" stroke-linejoin="round"/><circle cx="11" cy="11" r="3" fill="#ffa94a" stroke="#26305a" stroke-width="2"/><circle cx="19" cy="9" r="3" fill="#ffa94a" stroke="#26305a" stroke-width="2"/>'),
  close: wrap('<path d="M8 8l16 16M24 8L8 24" stroke="#26305a" stroke-width="4" stroke-linecap="round"/>'),
  arrow: wrap('<path d="M16 4v18M7 14l9 11 9-11" fill="none" stroke="#26305a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'),
};

// 새 화면 UI 아이콘(docs/UI-디자인-방향.md): 굵은 갈색 외곽선 2px + 단색 채움 1~2색. 색은 theme.css 의 5색만
const W = '#8A5A33', CR = '#FFF4DE', GO = '#F2B544', OR = '#F08A3C', GR = '#B9A894';
const line = `stroke="${W}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
export const GC_ICONS = {
  /** 광석: 보석 덩어리 */
  ore: wrap(`<path d="M6 19 10 9l8-4 8 6-1 10-9 6-9-3z" fill="${GO}" ${line}/><path d="M10 9l6 7 10-5M16 16l-1 11" fill="none" stroke="${W}" stroke-width="1.5" stroke-linejoin="round" opacity=".5"/><path d="M12 11.5l2.5 3" stroke="${CR}" stroke-width="2" stroke-linecap="round"/>`),
  /** 츄르: 스틱 봉지(글자·로고 없음) */
  churu: wrap(`<g transform="rotate(-35 16 16)"><rect x="3" y="12" width="26" height="8" rx="3" fill="${OR}" ${line}/><path d="M8 12v8" fill="none" ${line}/><path d="M12 16h12" stroke="${CR}" stroke-width="2" stroke-linecap="round"/></g>`),
  /** 털뭉치 */
  fur: wrap(`<path d="M9 25c-4 0-6-4-4-7-2-3 0-7 4-7 1-4 6-5 9-3 3-2 8 0 8 4 3 1 4 5 2 7 1 3-1 6-5 6-2 2-6 2-8 0-2 1-5 1-6 0z" fill="${CR}" ${line}/><path d="M11 16q2-2 4 0M17 20q2-2 4 0" fill="none" stroke="${W}" stroke-width="1.5" stroke-linecap="round"/>`),
  /** 곡괭이 */
  pickaxe: wrap(`<path d="M9 26 22 10" stroke="${W}" stroke-width="6" stroke-linecap="round"/><path d="M9 26 22 10" stroke="${GO}" stroke-width="2.5" stroke-linecap="round"/><path d="M7 10c5-5 14-5 19 1-5-2-11-2-15 2z" fill="${GR}" ${line}/>`),
  /** 냥님: 고양이 얼굴 */
  cat: wrap(`<path d="M6 13 7 5l6 4h6l6-4 1 8c1 8-4 14-10 14S5 21 6 13z" fill="${OR}" ${line}/><circle cx="12.5" cy="16" r="1.7" fill="${W}"/><circle cx="19.5" cy="16" r="1.7" fill="${W}"/><path d="M14 20q2 1.6 4 0" fill="none" stroke="${W}" stroke-width="1.6" stroke-linecap="round"/>`),
  /** 바친 양: 발바닥 그릇 */
  bowl: wrap(`<path d="M4 15h24c0 7-5 12-12 12S4 22 4 15z" fill="${OR}" ${line}/><ellipse cx="16" cy="22" rx="3" ry="2.4" fill="${CR}"/><circle cx="11.5" cy="18.5" r="1.3" fill="${CR}"/><circle cx="14.5" cy="17.4" r="1.3" fill="${CR}"/><circle cx="17.5" cy="17.4" r="1.3" fill="${CR}"/><circle cx="20.5" cy="18.5" r="1.3" fill="${CR}"/>`),
  /** 명예의 전당: 우승컵 */
  trophy: wrap(`<path d="M10 5h12v6a6 6 0 0 1-12 0z" fill="${GO}" ${line}/><path d="M10 7H6c0 4 2 6 4.5 6M22 7h4c0 4-2 6-4.5 6" fill="none" ${line}/><path d="M16 17v5M11 27h10l-1-5h-8z" fill="${GO}" ${line}/>`),
  /** 집사 옷장: 나비넥타이 */
  bowtie: wrap(`<path d="M4 9l10 5v4L4 23z" fill="${OR}" ${line}/><path d="M28 9l-10 5v4l10 5z" fill="${OR}" ${line}/><rect x="13" y="12.5" width="6" height="7" rx="2" fill="${GO}" ${line}/>`),
  /** 감정 단추: 웃는 얼굴 */
  smile: wrap(`<circle cx="16" cy="16" r="11" fill="${GO}" ${line}/><circle cx="12" cy="14" r="1.7" fill="${W}"/><circle cx="20" cy="14" r="1.7" fill="${W}"/><path d="M11 19q5 5 10 0" fill="none" ${line}/>`),
};

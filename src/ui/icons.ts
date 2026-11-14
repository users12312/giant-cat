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

// 게임 HUD 아이콘(audit-ui C-1): 진갈색 굵은 윤곽 + 평면 2~3톤 + 흰 광택 한 점. 색은 theme.css 토큰 값과 같게
const INK = '#4A2A14', PA = '#FFF6E3', GO = '#FFC94A', GL = '#E2A52A', OR = '#F08A3C', OL = '#FFB36B', BL = '#4C8FE0', BLL = '#8EC0F5', GR = '#B9AA96';
const line = `stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`;
const shine = (x: number, y: number, r = 1.4) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity=".8"/>`;
export const GC_ICONS = {
  /** 광석: 보석 덩어리 */
  ore: wrap(`<path d="M6 19 10 9l8-4 8 6-1 10-9 6-9-3z" fill="${GO}" ${line}/><path d="M10 9l6 7 10-5M16 16l-1 11" fill="none" stroke="${GL}" stroke-width="2" stroke-linejoin="round"/>${shine(12.5, 11.5)}`),
  /** 츄르: 스틱 봉지(글자·로고 없음) */
  churu: wrap(`<g transform="rotate(-35 16 16)"><rect x="3" y="12" width="26" height="8" rx="3" fill="${OR}" ${line}/><path d="M8 12v8" fill="none" ${line}/><path d="M12 15.5h11" stroke="${PA}" stroke-width="2" stroke-linecap="round"/></g>`),
  /** 털뭉치 */
  fur: wrap(`<path d="M9 25c-4 0-6-4-4-7-2-3 0-7 4-7 1-4 6-5 9-3 3-2 8 0 8 4 3 1 4 5 2 7 1 3-1 6-5 6-2 2-6 2-8 0-2 1-5 1-6 0z" fill="${PA}" ${line}/><path d="M11 17q2-2 4 0M17 21q2-2 4 0" fill="none" stroke="${GR}" stroke-width="1.8" stroke-linecap="round"/>`),
  /** 곡괭이 */
  pickaxe: wrap(`<path d="M9 26 22 10" stroke="${INK}" stroke-width="6.5" stroke-linecap="round"/><path d="M9 26 22 10" stroke="${GO}" stroke-width="2.5" stroke-linecap="round"/><path d="M7 10c5-5 14-5 19 1-5-2-11-2-15 2z" fill="${GR}" ${line}/>`),
  /** 냥님: 고양이 얼굴 */
  cat: wrap(`<path d="M6 13 7 5l6 4h6l6-4 1 8c1 8-4 14-10 14S5 21 6 13z" fill="${OR}" ${line}/><circle cx="12.5" cy="16" r="1.8" fill="${INK}"/><circle cx="19.5" cy="16" r="1.8" fill="${INK}"/><path d="M14 20q2 1.6 4 0" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`),
  /** 바친 양: 발바닥 그릇 */
  bowl: wrap(`<path d="M4 15h24c0 7-5 12-12 12S4 22 4 15z" fill="${GO}" ${line}/><ellipse cx="16" cy="21.5" rx="3" ry="2.4" fill="${INK}"/><circle cx="11.5" cy="18" r="1.3" fill="${INK}"/><circle cx="14.5" cy="17" r="1.3" fill="${INK}"/><circle cx="17.5" cy="17" r="1.3" fill="${INK}"/><circle cx="20.5" cy="18" r="1.3" fill="${INK}"/>`),
  /** 명예의 전당: 우승컵 */
  trophy: wrap(`<path d="M10 5h12v6a6 6 0 0 1-12 0z" fill="${GO}" ${line}/><path d="M10 7H6c0 4 2 6 4.5 6M22 7h4c0 4-2 6-4.5 6" fill="none" ${line}/><path d="M16 17v5M11 27h10l-1-5h-8z" fill="${GO}" ${line}/>${shine(13, 8.5, 1.2)}`),
  /** 집사 옷장: 나비넥타이 */
  bowtie: wrap(`<path d="M4 9l10 5v4L4 23z" fill="${INK}" ${line}/><path d="M28 9l-10 5v4l10 5z" fill="${INK}" ${line}/><rect x="13" y="12.5" width="6" height="7" rx="2" fill="${GO}" ${line}/>`),
  /** 감정 단추: 웃는 얼굴 */
  smile: wrap(`<circle cx="16" cy="16" r="11" fill="${GO}" ${line}/><circle cx="12" cy="14" r="1.8" fill="${INK}"/><circle cx="20" cy="14" r="1.8" fill="${INK}"/><path d="M11 19q5 5 10 0" fill="none" ${line}/>${shine(10.5, 10, 1.3)}`),
  /** 메뉴(세 줄) */
  menu: wrap(`<path d="M8 10h16M8 16h16M8 22h16" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>`),
  /** 조작법(물음표) */
  help: wrap(`<circle cx="16" cy="16" r="11" fill="${PA}" ${line}/><path d="M12.4 13a3.7 3.7 0 1 1 5.2 3.3c-1 .5-1.6 1.2-1.6 2.3v.6" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/><circle cx="16" cy="23" r="1.7" fill="${INK}"/>`),
  /** 닫기(×) */
  x: wrap(`<path d="M9 9l14 14M23 9 9 23" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>`),
  /** 목표 깃발 */
  flag: wrap(`<path d="M9 28V5" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/><path d="M9.5 6h15l-4 5 4 5h-15z" fill="${GO}" ${line}/>`),
};

/** 팀 문장(방패 + 고양이 얼굴). 0 주황(주황 줄무늬) · 1 파랑(회색 줄무늬). 참고그림/문장-두팀.png 를 작게 단순하게 */
export function teamEmblem(team: 0 | 1): string {
  const [sh, shL, cat, st] = team === 0 ? [OR, OL, '#F7A54E', '#D2691F'] : [BL, BLL, '#A79C99', '#706866'];
  return `<svg viewBox="0 0 40 44" width="100%" height="100%" aria-hidden="true">` +
    `<path d="M20 2.5c5 3 10 3.6 15.5 3.6v14.2c0 10.2-7 17.3-15.5 21.2C11.5 37.6 4.5 30.5 4.5 20.3V6.1C10 6.1 15 5.5 20 2.5z" fill="${sh}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>` +
    `<path d="M20 6.4c4.2 2.3 8.4 2.9 12.4 3v10.9c0 8.1-5.5 13.9-12.4 17.1-6.9-3.2-12.4-9-12.4-17.1V9.4c4-.1 8.2-.7 12.4-3z" fill="${shL}"/>` +
    `<path d="M9.5 27c-.8-4.2-.3-8.3 1.3-11.5l.8-6.3 5.2 3.8c2.1-.5 4.3-.5 6.4 0l5.2-3.8.8 6.3c1.6 3.2 2.1 7.3 1.3 11.5-1.1 3.9-5.3 6-10.5 6s-9.4-2.1-10.5-6z" fill="${cat}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>` +
    `<path d="M18.3 14.4v2.8M21.7 14.4v2.8" stroke="${st}" stroke-width="1.7" stroke-linecap="round"/>` +
    `<path d="M13.3 27.6c1.4-2.6 4.1-3.7 6.7-3.7s5.3 1.1 6.7 3.7c-1.3 2.3-3.9 3.4-6.7 3.4s-5.4-1.1-6.7-3.4z" fill="#FCEBD2"/>` +
    `<circle cx="15.4" cy="21.6" r="1.75" fill="${INK}"/><circle cx="24.6" cy="21.6" r="1.75" fill="${INK}"/>` +
    `<path d="M19 25.2h2l-1 1.1z" fill="#E98A8A" stroke="#E98A8A" stroke-width=".8" stroke-linejoin="round"/>` +
    `<circle cx="10.2" cy="9.6" r="1.4" fill="#fff" opacity=".85"/></svg>`;
}

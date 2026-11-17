// 꼬리 뺏기 화면 그림(SVG 글자열, 외부 그림 없음): 고양이 얼굴(팀 표시) · 꼬리 · 발바닥(덮치기 단추) · 점프 화살 · 캐릭터 · 규칙 3컷.
// 색은 theme.css 와 같은 값(진갈색 선 · 크림 · 팀 2색 · 금). 다른 게임의 그림·모양을 따라 하지 않는다(둥근 조약돌 몸 + 귀 + 점 눈은 이 게임 캐릭터).
export const INK = '#4A2A14', PAPER = '#FFF6E3', CREAM = '#FCF3EA', GOLD = '#FFC94A';
// 팀 1 은 게임 속 회색 고양이·캐릭터와 어울리게 차분한 파랑(theme --gc-bl 보다 회색 쪽)
export const TEAM_FILL = ['#F08A3C', '#6A8DBA'] as const;
export const TEAM_DEEP = ['#A84C16', '#35557F'] as const;
const TEAM_STRIPE = ['#C9661F', '#4D6E99'] as const;

/** 고양이 얼굴(팀 색). size px */
export function catFace(team: 0 | 1, size = 40, extra = ''): string {
  const f = TEAM_FILL[team], s = TEAM_STRIPE[team];
  return `<svg viewBox="0 0 64 60" width="${size}" height="${size * 60 / 64}" aria-hidden="true" ${extra}>
<g stroke="${INK}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round">
<path d="M10 30 L8 6 L26 16 Z M54 30 L56 6 L38 16 Z" fill="${f}"/>
<path d="M13 12 L14 22 M51 12 L50 22" stroke="${s}" stroke-width="3"/>
<ellipse cx="32" cy="35" rx="25" ry="21" fill="${f}"/>
<path d="M32 15 v7 M24 17 l2 6 M40 17 l-2 6" stroke="${s}" stroke-width="3"/>
<ellipse cx="32" cy="43" rx="10" ry="7" fill="${CREAM}" stroke="none"/>
<circle cx="22" cy="34" r="3.2" fill="${INK}" stroke="none"/><circle cx="42" cy="34" r="3.2" fill="${INK}" stroke="none"/>
<path d="M29.5 39 h5 l-2.5 3 z" fill="${INK}" stroke-width="1.6"/>
<path d="M32 42 q-3 4 -6 2 M32 42 q3 4 6 2" fill="none" stroke-width="2.2"/>
<path d="M6 38 h9 M7 44 l8 -2 M58 38 h-9 M57 44 l-8 -2" stroke-width="2"/>
</g></svg>`;
}

/** 꼬리 하나(옆에서, 줄무늬). color = 채움 */
export function tailIcon(color: string, size = 28, stripe = 'rgba(74,42,20,.28)'): string {
  return `<svg viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true">
<path d="M6 34 C 14 34, 22 30, 26 22 S 30 8, 22 6" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round"/>
<path d="M6 34 C 14 34, 22 30, 26 22 S 30 8, 22 6" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round"/>
<path d="M6 34 C 14 34, 22 30, 26 22 S 30 8, 22 6" fill="none" stroke="${stripe}" stroke-width="6" stroke-dasharray="3 6" stroke-dashoffset="-6"/>
</svg>`;
}

/** 발바닥(덮치기) */
export const PAW = `<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="${INK}">
<ellipse cx="32" cy="42" rx="14" ry="11.5"/><ellipse cx="15" cy="27" rx="6" ry="7.5" transform="rotate(-20 15 27)"/><ellipse cx="26" cy="17" rx="6" ry="8"/>
<ellipse cx="38" cy="17" rx="6" ry="8"/><ellipse cx="49" cy="27" rx="6" ry="7.5" transform="rotate(20 49 27)"/></g></svg>`;
/** 점프(위로 튀는 화살) */
export const JUMP = `<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
<path d="M32 50 V16 M18 29 L32 15 L46 29"/><path d="M20 56 h24" stroke-width="5" opacity=".45"/></g></svg>`;

/** 캐릭터(옆모습, 오른쪽을 봄). x,y = 발 가운데. dir -1 이면 왼쪽을 봄. lunge = 앞으로 길게 뻗음 */
function blob(x: number, y: number, team: 0 | 1, o: { s?: number; dir?: 1 | -1; tail?: boolean; lunge?: boolean; carry?: 0 | 1 | -1 } = {}): string {
  const s = o.s ?? 1, d = o.dir ?? 1, f = TEAM_FILL[team], st = TEAM_STRIPE[team];
  const sx = o.lunge ? 1.25 : 1, sy = o.lunge ? 0.85 : 1;
  const tail = o.tail === false ? '<circle cx="-21" cy="-10" r="4.5" fill="' + f + '"/>'
    : `<path d="M-19 -10 C -30 -10, -36 -18, -36 -30 S -30 -44, -24 -42" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>
<path d="M-19 -10 C -30 -10, -36 -18, -36 -30 S -30 -44, -24 -42" fill="none" stroke="${f}" stroke-width="5" stroke-linecap="round"/>
<path d="M-19 -10 C -30 -10, -36 -18, -36 -30 S -30 -44, -24 -42" fill="none" stroke="${st}" stroke-width="5" stroke-dasharray="3 5"/>`;
  const carried = o.carry !== undefined && o.carry >= 0 ? `<g transform="translate(-14 -40) rotate(-25)"><path d="M0 0 C -6 -10, -2 -20, 8 -22" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M0 0 C -6 -10, -2 -20, 8 -22" fill="none" stroke="${TEAM_FILL[o.carry as 0 | 1]}" stroke-width="4.5" stroke-linecap="round"/></g>` : '';
  const arms = o.lunge ? `<path d="M14 -25 L25 -29 M14 -17 L25 -19" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M14 -25 L25 -29 M14 -17 L25 -19" stroke="${CREAM}" stroke-width="4" stroke-linecap="round"/>`
    : `<path d="M10 -18 q8 4 12 0" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  return `<g transform="translate(${x} ${y}) scale(${d * s * sx} ${s * sy})" stroke-linejoin="round">
${tail}${carried}
<g stroke="${INK}" stroke-width="3"><ellipse cx="-8" cy="-2" rx="6" ry="3.5" fill="${CREAM}"/><ellipse cx="8" cy="-2" rx="6" ry="3.5" fill="${CREAM}"/>
<path d="M-12 -46 L-14 -60 L-3 -51 Z M6 -51 L13 -61 L14 -46 Z" fill="${CREAM}"/>
<path d="M-20 -24 C -20 -42, -12 -50, 0 -50 C 12 -50, 20 -42, 20 -24 C 20 -10, 12 -3, 0 -3 C -12 -3, -20 -10, -20 -24 Z" fill="${CREAM}"/></g>
<path d="M-18 -30 C -16 -42, -8 -47, -2 -47 C -6 -40, -8 -30, -10 -18 C -14 -18, -18 -22, -18 -30 Z" fill="${f}"/>
${arms}<circle cx="10" cy="-33" r="2.6" fill="${INK}"/><ellipse cx="14" cy="-27" rx="3" ry="1.8" fill="#F4A3A0" opacity=".8"/>
</g>`;
}

const svgWrap = (body: string) => `<svg viewBox="0 0 240 150" width="100%" height="100%" aria-hidden="true">${body}</svg>`;
const ground = `<ellipse cx="120" cy="128" rx="112" ry="10" fill="rgba(74,42,20,.10)"/>`;
const pill = (x: number, y: number, fill: string, t: string, ink = INK) => `<g transform="translate(${x} ${y})"><rect x="-26" y="-15" width="52" height="30" rx="15" fill="${fill}" stroke="${INK}" stroke-width="3"/><text y="7" text-anchor="middle" font-family="Jua, sans-serif" font-size="19" fill="${ink}">${t}</text></g>`;
const spark = (x: number, y: number, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${GOLD}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"><path d="M0 -14 L4 -4 L14 0 L4 4 L0 14 L-4 4 L-14 0 L-4 -4 Z"/></g>`;

/** 규칙 3컷: [그림, 한 줄] */
export const RULE_CUTS: [string, string][] = [
  [svgWrap(`${ground}
<g stroke="${INK}" stroke-width="3" stroke-linecap="round" opacity=".35"><path d="M18 74 h18 M12 90 h22 M20 106 h14"/></g>
${blob(176, 126, 1, { s: 1.15 })}${blob(78, 126, 0, { s: 1.15, lunge: true })}${spark(134, 84, 1.1)}
<g transform="translate(224 78)"><circle r="14" fill="#fff" stroke="${INK}" stroke-width="3"/><path d="M-6 -6 L6 6 M6 -6 L-6 6" stroke="#C8402F" stroke-width="4" stroke-linecap="round"/></g>`),
    '상대 <b>등 뒤</b>에서 덮치기! 앞에선 안 돼요'],
  [svgWrap(`${ground}
${blob(70, 126, 0, { s: 1.05, carry: 1 })}
<path d="M102 92 h40" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 10"/><path d="M140 82 l12 10 l-12 10" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
<g transform="translate(160 44)">${catFace(0, 72).replace('<svg', '<svg x="0" y="0"')}</g>
<g transform="translate(200 30)"><circle r="17" fill="${GOLD}" stroke="${INK}" stroke-width="3"/><text y="7" text-anchor="middle" font-family="Jua, sans-serif" font-size="19" fill="${INK}">+1</text></g>`),
    '가운데 고양이 앞에 가면 <b>저절로</b> 넘겨줘요'],
  [svgWrap(`${ground}
<g transform="translate(70 14)">${catFace(0, 100).replace('<svg', '<svg x="0" y="0"')}</g>
${pill(38, 108, TEAM_FILL[0], '12', '#fff')}${pill(202, 108, TEAM_FILL[1], '9', '#fff')}${spark(30, 70, 0.8)}
<g transform="translate(196 34)"><rect x="-26" y="-15" width="52" height="30" rx="15" fill="${PAPER}" stroke="${INK}" stroke-width="3"/><text y="7" text-anchor="middle" font-family="Jua, sans-serif" font-size="18" fill="${INK}">90초</text></g>`),
    '90초 뒤 <b>점수가 많은</b> 팀이 이겨요'],
];

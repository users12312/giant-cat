// 보상 그림(SVG 글자열, 외부 그림 없음): 꾸미기 물건 아이콘(옷장 카드는 3D 썸네일 cosThumbs.ts 가 받아지면 그것으로 바뀜) · 털실 공 · 이름 옆 배지 칩. 색은 theme.css 와 같은 가족(진갈색 선 · 크림 · 금).
import type { ItemId } from '../../shared/reward';
import { itemOf } from '../../shared/reward';
import { INK, GOLD } from './tailArt';

const S = (body: string, size: number) => `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
const TAIL = 'M10 52 C 24 52, 36 46, 41 34 S 44 14, 34 10';
const tail = (fill = '#F08A3C') => `<path d="${TAIL}" fill="none" stroke-width="15"/><path d="${TAIL}" fill="none" stroke="${fill}" stroke-width="9"/>`;
const bow = (x: number, y: number, c: string, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 0 L-11 -7 Q-14 0 -11 7 Z M0 0 L11 -7 Q14 0 11 7 Z" fill="${c}"/><path d="M-2 2 L-6 12 M2 2 L6 12" fill="none" stroke-width="3"/><circle r="3.6" fill="${c}"/></g>`;
const starP = (cx: number, cy: number, r: number) => { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(1) + ' ' + (cy + Math.sin(a) * rr).toFixed(1); } return d + 'Z'; };
const ear = '<path d="M14 54 L20 12 L48 40 Z" fill="#F08A3C"/><path d="M21 44 L23 24 L37 38 Z" fill="#F7C9A0" stroke="none"/>';
const flower = (x: number, y: number, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})">${[0, 1, 2, 3, 4].map((i) => { const a = i * 72 * Math.PI / 180; return `<circle cx="${(Math.sin(a) * 7).toFixed(1)}" cy="${(-Math.cos(a) * 7).toFixed(1)}" r="5.6" fill="#FF9CBC"/>`; }).join('')}<circle r="4.4" fill="${GOLD}"/></g>`;

const ART: Record<ItemId, (n: number) => string> = {
  tail_stripe: (n) => S(`${tail()}<path d="${TAIL}" fill="none" stroke="#9A4A1C" stroke-width="9" stroke-dasharray="4 8" stroke-dashoffset="-10"/>`, n),
  tail_fluff: (n) => S(`${tail()}<circle cx="35" cy="11" r="10" fill="#FFF1D8"/><circle cx="26" cy="9" r="5" fill="#FFF1D8"/><circle cx="43" cy="16" r="5" fill="#FFF1D8"/>`, n),
  tail_ribbon: (n) => S(`${tail()}${bow(25, 49, '#FF9CBC')}`, n),
  tail_star: (n) => S(`${tail()}<circle cx="35" cy="11" r="13" fill="${GOLD}" stroke="none" opacity=".35"/><path d="${starP(35, 11, 11)}" fill="${GOLD}"/>`, n),
  ear_flower: (n) => S(`${ear}${flower(42, 44, 1.05)}`, n),
  ear_bow: (n) => S(`${ear}${bow(40, 46, '#EC6474', 1.1)}`, n),
  ear_crown: (n) => S(`<path d="M10 48 L12 22 L22 34 L32 14 L42 34 L52 22 L54 48 Z" fill="${GOLD}"/><path d="M10 48 H54 V54 H10 Z" fill="#E0A21C"/><circle cx="32" cy="12" r="4" fill="#EC6474"/><circle cx="12" cy="20" r="3" fill="#FFF6E3"/><circle cx="52" cy="20" r="3" fill="#FFF6E3"/>`, n),
  ear_pioneer: (n) => S(`<path d="M20 58 V8" fill="none" stroke-width="5"/><path d="M20 58 V8" fill="none" stroke="#8A5A34" stroke-width="2"/><path d="M21 10 L52 20 L21 31 Z" fill="#6CBF63"/><circle cx="20" cy="7" r="4.5" fill="${GOLD}"/>`, n),
  neck_bowtie: (n) => S(`${bow(32, 30, '#2F55C8', 2.1).replace(/<path d="M-2 2[^>]*>/, '')}`, n),
  neck_bell: (n) => S(`<path d="M8 22 Q32 34 56 22" fill="none" stroke-width="11"/><path d="M8 22 Q32 34 56 22" fill="none" stroke="#E3404C" stroke-width="6"/><circle cx="32" cy="42" r="12" fill="${GOLD}"/><path d="M22 42 H42" fill="none" stroke-width="2.4"/><circle cx="32" cy="48" r="2.4" fill="${INK}"/>`, n),
  back_pack: (n) => S(`<rect x="14" y="14" width="36" height="42" rx="11" fill="#4FA8D6"/><path d="M14 26 Q14 14 26 14 H38 Q50 14 50 26 V32 H14 Z" fill="#2F78A8"/><rect x="28" y="28" width="8" height="7" rx="2" fill="${GOLD}"/><rect x="22" y="40" width="20" height="11" rx="4" fill="#FFF3DC"/><path d="M26 14 Q32 4 38 14" fill="none"/>`, n),
  badge_sprout: (n) => S(`<path d="M32 56 V32" fill="none" stroke-width="4"/><path d="M32 34 C 20 34, 12 26, 12 16 C 24 16, 32 22, 32 34 Z" fill="#7CC86E"/><path d="M32 30 C 40 30, 50 24, 52 12 C 40 12, 32 18, 32 30 Z" fill="#9BD889"/>`, n),
  badge_hunter: (n) => S(`${tail('#F08A3C')}<g transform="translate(44 44)"><ellipse cy="4" rx="9" ry="7" fill="#FFF6E3"/><circle cx="-8" cy="-6" r="3.6" fill="#FFF6E3"/><circle cx="0" cy="-9" r="3.6" fill="#FFF6E3"/><circle cx="8" cy="-6" r="3.6" fill="#FFF6E3"/></g>`, n),
  badge_boss: (n) => S(`<path d="M8 40 Q32 8 56 40 Z" fill="#A84C16"/><path d="M4 40 H60 Q60 48 32 48 Q4 48 4 40 Z" fill="#7A3A12"/><path d="${starP(32, 30, 7)}" fill="${GOLD}" stroke-width="2"/>`, n),
  badge_legend: (n) => S(`${tail(GOLD)}<path d="${starP(50, 46, 8)}" fill="#FFF6E3" stroke-width="2.4"/><path d="${starP(14, 18, 6)}" fill="${GOLD}" stroke-width="2.4"/>`, n),
};
export const itemArt = (id: ItemId, size = 64) => ART[id](size);

/** 털실 공(재화 아이콘) */
export function yarnIcon(size = 28): string {
  return `<svg viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true"><g stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round">
<circle cx="20" cy="20" r="15" fill="#FF8FA8"/><path d="M8 14 Q20 20 30 8 M6 22 Q20 28 34 13 M9 30 Q22 34 35 22" stroke="#C85476" stroke-width="2.2"/>
<path d="M33 30 Q38 36 32 38" /></g></svg>`;
}

const BADGE_BG: Partial<Record<ItemId, [string, string]>> = {
  badge_sprout: ['#E3F3D6', INK], badge_hunter: ['#F08A3C', '#fff'], badge_boss: ['#A84C16', '#fff'], badge_legend: [GOLD, INK],
};
/** 이름 옆 배지 칩(HTML). 이름표·결과 카드에서 쓸 수 있음 */
export function badgeChip(id: ItemId | null, size = 16): string {
  const it = id ? itemOf(id) : null;
  if (!it || it.slot !== 'badge') return '';
  const [bg, fg] = BADGE_BG[it.id] ?? ['#FFF6E3', INK];
  return `<span class="rw-chip" style="display:inline-flex;align-items:center;gap:3px;padding:2px 9px 2px 3px;border-radius:999px;background:${bg};color:${fg};font:400 ${size}px var(--gc-font);box-shadow:0 2px 0 rgba(74,42,20,.25);white-space:nowrap">${itemArt(it.id, size + 6)}${it.name}</span>`;
}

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

// 공통 테마 불러오기: 글꼴 Jua(한글 부분 + 숫자용 라틴 부분) + 색·둥글기·간격 변수(theme.css).
// 화면 UI 파일은 맨 위에서 import './theme' 한 줄만 하면 된다(여러 번 불러도 한 번만 들어감).
// 글꼴 파일 이름은 @fontsource 5판 규칙(<부분>-<굵기>.css). 없다고 나오면 '@fontsource/jua/400.css' 한 줄로 바꾼다.
// PC 화면 크기: body.pc 면 CSS 변수 --gc-zoom = clamp(1.15, 창높이/700, 1.6), 폰은 1. 좁은 PC 창(폭 900 미만)은 1(폰 크기 배치). HUD 상자들이 이 값으로 zoom 된다(theme.css).
import '@fontsource/jua/korean-400.css';
import '@fontsource/jua/latin-400.css'; // 숫자·+ 기호가 한글 부분에 없을 수 있어서 같이(아주 작음)
import './theme.css';
import { isPc, onDeviceChange } from './device';

const ZOOM_MIN = 1.15, ZOOM_MAX = 1.6, ZOOM_BASE_H = 700; // 화면 표시 값(게임 숫자 아님). 900p ≈ 1.29

/** 지금 HUD 확대 배율(PC 만 1 보다 큼). zoom 된 상자에 px 로 자리를 쓸 때는 화면 px 를 이 값으로 나눠서 쓴다 */
export function uiZoom(): number {
  return isPc() && innerWidth >= 900 ? Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, innerHeight / ZOOM_BASE_H)) : 1;
}

let shownZoom = '';
function applyZoom() {
  const z = String(Math.round(uiZoom() * 1000) / 1000);
  if (z === shownZoom) return;
  shownZoom = z;
  document.documentElement.style.setProperty('--gc-zoom', z);
}
applyZoom();
addEventListener('resize', applyZoom);
onDeviceChange(applyZoom);

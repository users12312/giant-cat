// 알림 한 체계: 위 HUD(대결 띠·지갑 줄) 바로 아래 가운데 짧은 말풍선. 겹치면 위에서 아래로 최대 RULES.ui.toastMax 개, 넘으면 오래된 것부터 사라진다.
// 중요도 2단: 보통(크림) · 'hot'(금색, 판 알림: 마지막 1분·역전·목표 가까움). 자리 = --gc-hud-b(statusBar 가 알려 줌) + 8px. 층은 알림(50).
import './theme';
import { RULES } from '../../shared/rules';

const STYLE_ID = 'gc-toast-style';
const CSS = `
.gc-toasts{position:fixed;left:0;right:0;top:calc(var(--gc-hud-b,112px) + var(--gc-s2));z-index:var(--gc-z-toast);display:flex;flex-direction:column;align-items:center;
  gap:var(--gc-s1);margin:0 auto;width:max-content;max-width:calc(100% - 24px);pointer-events:none}
body.pc .gc-toasts{max-width:min(520px,calc(100% - 24px))}
.gc-toast{padding:6px var(--gc-s4);border-radius:var(--gc-r-chip);font-size:var(--gc-fs-b);line-height:1.3;text-align:center;animation:gc-drop .16s ease-out;transition:opacity .2s}
.gc-toast.hot{background:var(--gc-gold);font-size:19px;padding:8px 20px}
.gc-toast.bye{opacity:0}
body.pc .gc-toast{zoom:var(--gc-zoom,1)}
.clean .gc-toasts{display:none}
`;
export type Toast = (text: string, tone?: 'hot') => void;

/** parent 에 알림 자리를 만들고, 알림 띄우는 함수를 돌려준다 */
export function createToasts(parent: HTMLElement): Toast {
  if (!document.getElementById(STYLE_ID)) {
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  const box = document.createElement('div');
  box.className = 'gc-toasts';
  box.setAttribute('role', 'status');
  parent.appendChild(box);

  const drop = (el: HTMLElement) => {
    if (el.classList.contains('bye')) return;
    el.classList.add('bye');
    setTimeout(() => el.remove(), 220);
  };

  return (text, tone) => {
    const sec = RULES.ui.toastSec * (tone === 'hot' ? 1.4 : 1);
    // 같은 말이 맨 아래에 이미 떠 있으면 새로 쌓지 않고 시간만 늘린다(연타 때 같은 줄이 여러 개 생기지 않게)
    const last = box.lastElementChild as HTMLElement | null;
    if (last && !last.classList.contains('bye') && last.textContent === text) {
      clearTimeout(Number(last.dataset.t));
      last.dataset.t = String(setTimeout(() => drop(last), sec * 1000));
      return;
    }
    const el = document.createElement('div');
    el.className = `gc-toast gc-panel${tone === 'hot' ? ' hot' : ''}`;
    el.textContent = text;
    box.appendChild(el);
    el.dataset.t = String(setTimeout(() => drop(el), sec * 1000));
    const live = [...box.children].filter((c) => !c.classList.contains('bye')) as HTMLElement[];
    for (let i = 0; i < live.length - RULES.ui.toastMax; i++) { clearTimeout(Number(live[i].dataset.t)); live[i].remove(); }
  };
}

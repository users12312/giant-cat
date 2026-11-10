// 알림: 화면 위 가운데 짧은 크림색 말풍선. 겹치면 위에서 아래로 최대 RULES.ui.toastMax 개 쌓이고, 넘으면 오래된 것부터 사라진다.
// 폰은 정보 상자(statusBar) 바로 아래(--gc-sb-h), PC 는 맨 위.
// 팀 대결(body.rb-on, roundBar.ts): 판 띠 아래 끝(--gc-band-b) + 알림 띠(6 + 34) 아래에서 시작. 폰은 냥님 알약보다도 아래.
// 결과 카드가 떠 있으면(body.rb-card-on) 카드 아래 끝(--gc-card-b) 아래로(카드가 알림을 덮지 않게).
import './theme';
import { RULES } from '../../shared/rules';

const STYLE_ID = 'gc-toast-style';
const CSS = `
.gc-toasts{position:fixed;left:50%;top:calc(var(--gc-sb-h,56px) + var(--gc-s2));transform:translateX(-50%);z-index:8;display:flex;flex-direction:column;align-items:center;
  gap:var(--gc-s1);width:max-content;max-width:calc(100% - 128px);pointer-events:none}
body.touch.rb-on .gc-toasts{top:max(calc(var(--gc-sb-h,146px) + 8px),calc(var(--gc-band-b,86px) + 48px))}
body.touch.rb-card-on .gc-toasts{top:calc(var(--gc-card-b,380px) + 8px)}
body.pc .gc-toasts{top:var(--gc-s3);max-width:min(480px,calc(100% - 24px))}
body.pc.rb-on .gc-toasts{top:calc(var(--gc-band-b,51px) + 52px * var(--gc-zoom,1))}
body.pc.rb-card-on .gc-toasts{top:calc(var(--gc-card-b,376px) + 8px)}
.gc-toast{padding:var(--gc-s1) var(--gc-s3);border-radius:var(--gc-r-chip);font-size:15px;line-height:1.35;text-align:center;
  animation:gc-up var(--gc-t-up) ease-out;transition:opacity .25s}
.gc-toast.bye{opacity:0}
.clean .gc-toasts{display:none}
`;

/** parent 에 알림 자리를 만들고, 알림 띄우는 함수를 돌려준다 */
export function createToasts(parent: HTMLElement): (text: string) => void {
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
    setTimeout(() => el.remove(), 260);
  };

  return (text: string) => {
    // 같은 말이 맨 아래에 이미 떠 있으면 새로 쌓지 않고 시간만 늘린다(연타 때 같은 줄이 여러 개 생기지 않게)
    const last = box.lastElementChild as HTMLElement | null;
    if (last && !last.classList.contains('bye') && last.textContent === text) {
      clearTimeout(Number(last.dataset.t));
      last.dataset.t = String(setTimeout(() => drop(last), RULES.ui.toastSec * 1000));
      return;
    }
    const el = document.createElement('div');
    el.className = 'gc-toast gc-panel';
    el.textContent = text;
    box.appendChild(el);
    el.dataset.t = String(setTimeout(() => drop(el), RULES.ui.toastSec * 1000));
    const live = [...box.children].filter((c) => !c.classList.contains('bye')) as HTMLElement[];
    for (let i = 0; i < live.length - RULES.ui.toastMax; i++) { clearTimeout(Number(live[i].dataset.t)); live[i].remove(); }
  };
}

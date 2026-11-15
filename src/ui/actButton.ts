// 큰 행동 단추(폰, game.html #act) + PC 'F 캐기' 칩(#keychip) 모양. 누르기는 lab/mapInput.ts 가 듣는다(누르면 행동, 누르고 있으면 계속 캐기).
// 주 단추 하나 규칙: 가게·조공·옷장 시트가 떠 있으면 이 단추가 시트의 주 단추다(글자·작은 글자·못 누름 상태가 같다. actionPanel.ts).
// 못 누름(off)이어도 누를 수는 있다: 누르면 이유가 알림으로 나온다. 할 일이 없으면 안 보이고 안 눌림(자리는 그대로: 감정 단추가 이 자리를 읽음).
import './theme';

export interface ActView {
  label: string;
  /** 작은 글자(개수·이유) */
  sub?: string;
  off?: boolean;
  /** 지금 눌러야 함(낚시 입질 '당기기!'): 금색이 통통 뛰며 빛남 */
  hot?: boolean;
}
export interface ActButton { set(v: ActView | null): void }

const STYLE_ID = 'gc-act-style';
const CSS = `
#act{position:fixed;right:calc(22px + env(safe-area-inset-right));bottom:calc(34px + env(safe-area-inset-bottom));z-index:var(--gc-z-hud);width:92px;height:92px;margin:0;padding:0;box-sizing:border-box;
  border-radius:50%;border:3px solid var(--gc-ink);background:var(--gc-gold);color:var(--gc-ink);box-shadow:var(--gc-shine),0 5px 0 var(--gc-gold-lip);
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-family:var(--gc-font);font-weight:400;
  opacity:0;pointer-events:none;transform:scale(.85);transform-origin:50% 0;transition:opacity .12s ease-out,transform .12s ease-out,box-shadow .12s;
  touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
#act.on{opacity:1;pointer-events:auto;transform:none}
#act.on:active{transform:translateY(3px);box-shadow:var(--gc-shine),0 2px 0 var(--gc-gold-lip);transition-duration:.06s}
#act.off{background:var(--gc-off);box-shadow:0 5px 0 var(--gc-off-lip);color:var(--gc-off-ink)}
#act.on.off:active{box-shadow:0 2px 0 var(--gc-off-lip)}
#act.on.hot{animation:act-hot .42s ease-in-out infinite alternate;box-shadow:var(--gc-shine),0 5px 0 var(--gc-gold-lip),0 0 0 6px rgba(255,214,90,.55),0 0 26px 8px rgba(255,200,60,.65)}
#act.hot .act-lb{font-size:19px}
@keyframes act-hot{from{transform:scale(1)}to{transform:scale(1.14)}}
.act-lb{font-size:21px;line-height:1;white-space:nowrap}
.act-sub{max-width:78px;font-size:var(--gc-fs-s);line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.act-sub:empty{display:none}
#keychip{position:fixed;left:0;right:0;width:max-content;margin:0 auto;bottom:calc(96px * var(--gc-zoom,1));z-index:var(--gc-z-hud);display:none;align-items:center;gap:var(--gc-s2);
  padding:6px var(--gc-s4) 6px var(--gc-s2);border-radius:var(--gc-r-chip);border:3px solid var(--gc-ink);background:var(--gc-gold);color:var(--gc-ink);
  font:400 var(--gc-fs-n2) var(--gc-font);white-space:nowrap;box-shadow:var(--gc-shine),0 4px 0 var(--gc-gold-lip);pointer-events:auto;cursor:pointer}
#keychip kbd{min-width:26px;height:26px;padding:0 4px;box-sizing:border-box;border-radius:var(--gc-r-key);border:2px solid var(--gc-ink);background:var(--gc-paper);font:400 var(--gc-fs-s)/22px var(--gc-font);text-align:center}
body.pc #act,body.pc .joy{display:none!important}
body.pc #keychip.on{display:flex}
#keychip.hot{animation:act-hot .42s ease-in-out infinite alternate;box-shadow:var(--gc-shine),0 4px 0 var(--gc-gold-lip),0 0 18px 6px rgba(255,200,60,.65)}
@media (prefers-reduced-motion:reduce){#act,#act.on.hot,#keychip.hot{transition:none;animation:none}}
.clean #act,.clean #keychip{display:none!important}
`;

export function createActButton(btn: HTMLElement): ActButton {
  if (!document.getElementById(STYLE_ID)) { const s = document.createElement('style'); s.id = STYLE_ID; s.textContent = CSS; document.head.appendChild(s); }
  const lb = document.createElement('span'); lb.className = 'act-lb';
  const sub = document.createElement('span'); sub.className = 'act-sub';
  btn.replaceChildren(lb, sub);
  let key = '';
  return {
    set(v) {
      const k = v ? `${v.label}|${v.sub ?? ''}|${v.off ? 1 : 0}|${v.hot ? 1 : 0}` : '';
      if (k === key) return;
      key = k;
      btn.classList.toggle('on', !!v);
      btn.classList.toggle('off', !!v?.off);
      btn.classList.toggle('hot', !!v?.hot);
      if (!v) return; // 내려가는 동안은 마지막 글자 그대로
      lb.textContent = v.label;
      sub.textContent = v.sub ?? '';
      btn.setAttribute('aria-label', v.label + (v.sub ? ` (${v.sub})` : ''));
    },
  };
}

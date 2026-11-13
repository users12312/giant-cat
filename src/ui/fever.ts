// 신바람 막대: 캐기 단추 위 얇은 막대. 차는 동안은 금색, 신바람 중엔 주황으로 줄어들며 왼쪽(PC 는 위)에 "신바람!".
// 이 파일은 그리기만 한다. 값은 lab/mapFever.ts 가 매 프레임 넣는다(바뀐 것만 고침).
// 폰: 큰 행동 단추(#act, 오른쪽 22px·아래 34px·92px)와 😊 단추(아래 140px) 사이. PC: 'F 캐기' 칩(#keychip) 바로 위 가운데.
// 행동 카드가 떠 있으면(body.ap-open) 숨긴다.
import './theme';

const STYLE_ID = 'gc-fever-style';
const CSS = `
.fv{position:fixed;z-index:4;right:calc(22px + env(safe-area-inset-right));bottom:calc(129px + env(safe-area-inset-bottom));width:92px;height:9px;
  pointer-events:none;opacity:0;transition:opacity .18s ease-out}
.fv.show{opacity:1}
.fv-bar{position:absolute;inset:0;box-sizing:border-box;border:2px solid var(--gc-wood);border-radius:var(--gc-r-chip);background:var(--gc-track);overflow:hidden}
.fv-fill{display:block;height:100%;width:0;background:var(--gc-gold)}
.fv.on .fv-fill{background:var(--gc-orange)}
.fv-t{position:absolute;right:calc(100% + 8px);top:50%;transform:translateY(-50%);white-space:nowrap;
  font:400 18px/1 var(--gc-font);color:var(--gc-orange);-webkit-text-stroke:3px var(--gc-wood);paint-order:stroke fill;
  opacity:0;transition:opacity .15s}
.fv.on .fv-t{opacity:1;animation:gc-fv-pop .32s ease-out}
@keyframes gc-fv-pop{0%{transform:translateY(-50%) scale(.6)}60%{transform:translateY(-50%) scale(1.15)}100%{transform:translateY(-50%) scale(1)}}
body.pc .fv{right:auto;left:50%;width:150px;margin-left:-75px;bottom:calc(76px * var(--gc-zoom, 1) + 48px)}
body.pc .fv-t{right:auto;left:50%;top:auto;bottom:calc(100% + 6px);transform:translateX(-50%)}
@keyframes gc-fv-pop-pc{0%{transform:translateX(-50%) scale(.6)}60%{transform:translateX(-50%) scale(1.15)}100%{transform:translateX(-50%) scale(1)}}
body.pc .fv.on .fv-t{animation-name:gc-fv-pop-pc}
body.ap-open .fv{opacity:0}
@media (prefers-reduced-motion: reduce){.fv.on .fv-t{animation:none}}
.clean .fv{display:none}
`;

export interface FeverBarView {
  /** 보일까(광석 앞이거나 신바람 중) */
  show: boolean;
  /** 0~1: 차는 정도, 신바람 중이면 남은 시간 비율 */
  frac: number;
  /** 신바람 중 */
  on: boolean;
}

export interface FeverBar { set(v: FeverBarView): void }

export function createFeverBar(ui: HTMLElement): FeverBar {
  if (!document.getElementById(STYLE_ID)) {
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  const root = document.createElement('div');
  root.className = 'fv';
  root.setAttribute('aria-hidden', 'true');
  const bar = document.createElement('span');
  bar.className = 'fv-bar';
  const fill = document.createElement('span');
  fill.className = 'fv-fill';
  bar.appendChild(fill);
  const text = document.createElement('b');
  text.className = 'fv-t';
  text.textContent = '신바람!';
  root.append(bar, text);
  ui.appendChild(root);

  let show = false, on = false, frac = -1;
  return {
    set(v) {
      if (v.show !== show) { show = v.show; root.classList.toggle('show', show); }
      if (v.on !== on) { on = v.on; root.classList.toggle('on', on); }
      const f = Math.round(Math.min(1, Math.max(0, v.frac)) * 200) / 200; // 0.5% 단위로만 고침
      if (f !== frac) { frac = f; fill.style.width = `${(f * 100).toFixed(1)}%`; }
    },
  };
}

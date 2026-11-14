// 신바람 표시: 폰은 큰 행동 단추(#act) 둘레 금 고리(차는 만큼 돌아감), PC 는 'F 캐기' 칩 위 막대 + '신바람' 이름.
// 신바람 중엔 고리가 꽉 찼다가 남은 시간만큼 줄고, 옆에 "신바람 ×2"(치는 빠르기 배율)가 뜬다.
// 이 파일은 그리기만 한다. 값은 lab/mapFever.ts 가 매 프레임 넣는다(바뀐 것만 고침). 행동 시트가 떠 있으면(body.ap-open) 숨긴다.
import './theme';
import { RULES } from '../../shared/rules';

const STYLE_ID = 'gc-fever-style';
// 폰 고리: #act(오른쪽 22·아래 34·92px) 둘레 8px 바깥 = 오른쪽 14·아래 26·108px
const CSS = `
.fv{position:fixed;z-index:var(--gc-z-hud);right:calc(14px + env(safe-area-inset-right));bottom:calc(26px + env(safe-area-inset-bottom));width:108px;height:108px;
  pointer-events:none;opacity:0;transition:opacity .18s ease-out;--p:0}
.fv.show{opacity:1}
.fv-ring{position:absolute;inset:0;border-radius:50%;background:conic-gradient(var(--gc-gold) calc(var(--p) * 1turn),rgba(74,42,20,.35) 0);
  -webkit-mask:radial-gradient(circle,transparent 47px,#000 47.5px);mask:radial-gradient(circle,transparent 47px,#000 47.5px)}
.fv-t{position:absolute;right:calc(100% + 4px);bottom:30px;white-space:nowrap;font:400 20px/1 var(--gc-font);color:var(--gc-gold);-webkit-text-stroke:5px var(--gc-ink);paint-order:stroke fill;
  opacity:0;transition:opacity .15s}
.fv-name{display:none}
.fv.on .fv-t{opacity:1;animation:gc-fv-pop .32s var(--gc-ease-pop)}
@keyframes gc-fv-pop{0%{transform:scale(.6)}100%{transform:scale(1)}}
body.pc .fv{left:0;right:0;margin:0 auto;width:180px;height:12px;bottom:calc(96px * var(--gc-zoom, 1) + 54px)}
body.pc .fv-ring{box-sizing:border-box;border-radius:var(--gc-r-chip);border:2px solid var(--gc-ink);-webkit-mask:none;mask:none;
  background:linear-gradient(90deg,var(--gc-gold) calc(var(--p) * 100%),var(--gc-paper-2) 0)}
body.pc .fv-name{display:block;position:absolute;right:calc(100% + 8px);top:50%;transform:translateY(-50%);font:400 var(--gc-fs-s)/1 var(--gc-font);color:var(--gc-paper);-webkit-text-stroke:4px var(--gc-ink);paint-order:stroke fill}
body.pc .fv-t{right:auto;left:calc(100% + 8px);bottom:auto;top:50%;margin-top:-10px}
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
  const ring = document.createElement('span');
  ring.className = 'fv-ring';
  const name = document.createElement('b');
  name.className = 'fv-name';
  name.textContent = '신바람';
  const text = document.createElement('b');
  text.className = 'fv-t';
  text.textContent = `신바람 ×${Math.round(1 / RULES.fever.swingMul)}`;
  root.append(ring, name, text);
  ui.appendChild(root);

  let show = false, on = false, frac = -1;
  return {
    set(v) {
      if (v.show !== show) { show = v.show; root.classList.toggle('show', show); }
      if (v.on !== on) { on = v.on; root.classList.toggle('on', on); }
      const f = Math.round(Math.min(1, Math.max(0, v.frac)) * 200) / 200; // 0.5% 단위로만 고침
      if (f !== frac) { frac = f; root.style.setProperty('--p', String(f)); }
    },
  };
}

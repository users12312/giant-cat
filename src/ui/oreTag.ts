// 광석 머리 위 표시: 남은 타격 고리(가운데 숫자 = 몇 번 더 치면 깨지나) + 종류·값 한 줄.
// 두 팀이 같이 깎은 광석이면 깎인 쪽(회색 길)을 팀 색(주황/파랑, rules.duel.teamHat)으로 나눠 칠한다(한 팀만 깎았으면 그대로).
// 가까이 간 광석 하나에만 보인다. 화면 자리(x, y)는 부르는 쪽(lab/mapPanel.ts)이 3D 자리를 화면으로 옮겨 준다.
import './theme';
import { GC_ICONS } from './icons';
import { RULES } from '../../shared/rules';

export interface OreTagView {
  /** 화면 좌표(px). 표시의 아래 가운데가 이 점에 온다 */
  x: number;
  y: number;
  /** 남은 타격 수 / 처음 타격 수 */
  hits: number;
  maxHits: number;
  /** 종류 이름(돌·구리·금·다이아) */
  name: string;
  /** 깨면 받는 광석 값(곡괭이 힘 곱한 값) */
  value: number;
  /** 두 팀이 깎은 양(팀 번호 순). 없거나 한 팀만 깎았으면 지금 모양 그대로 */
  share?: [number, number] | null;
}
export interface OreTag { set(v: OreTagView | null): void }

const STYLE_ID = 'gc-ot-style';
const R = 17, C = 2 * Math.PI * R; // 고리 반지름(viewBox 단위)·둘레
const TEAM_HEX = RULES.duel.teamHat.map((c) => '#' + c.toString(16).padStart(6, '0'));
const CSS = `
.ot{position:fixed;left:0;top:0;z-index:var(--gc-z-tag);display:flex;flex-direction:column;align-items:center;gap:2px;pointer-events:none;font-family:var(--gc-font);color:var(--gc-wood);will-change:transform}
.ot[hidden]{display:none}
.ot-ring{position:relative;width:44px;height:44px}
.ot-ring svg{display:block;width:100%;height:100%;transform:rotate(-90deg)}
.ot-ring .bg{fill:var(--gc-cream);stroke:var(--gc-wood);stroke-width:3}
.ot-ring .tr{fill:none;stroke:var(--gc-track);stroke-width:5}
.ot-ring .hp{fill:none;stroke:var(--gc-gold);stroke-width:5;stroke-linecap:round}
.ot-ring .tm{fill:none;stroke-width:5}
.ot-n{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:18px}
.ot-l{display:flex;align-items:center;gap:var(--gc-s1);padding:2px var(--gc-s2) 2px var(--gc-s1);border-radius:var(--gc-r-chip);font-size:14px;white-space:nowrap}
.ot-l i{display:block;width:18px;height:18px}
.clean .ot{display:none}
`;

export function createOreTag(ui: HTMLElement): OreTag {
  if (!document.getElementById(STYLE_ID)) {
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  const root = document.createElement('div');
  root.className = 'ot';
  root.hidden = true;
  root.innerHTML =
    `<div class="ot-ring"><svg viewBox="0 0 44 44" aria-hidden="true"><circle class="bg" cx="22" cy="22" r="20"/><circle class="tr" cx="22" cy="22" r="${R}"/>` +
    TEAM_HEX.map((c) => `<circle class="tm" cx="22" cy="22" r="${R}" stroke="${c}" stroke-dasharray="0 ${C.toFixed(2)}"/>`).join('') +
    `<circle class="hp" cx="22" cy="22" r="${R}" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="0"/></svg><b class="ot-n"></b></div>` +
    `<div class="ot-l gc-panel"><i>${GC_ICONS.ore}</i><span></span></div>`;
  ui.appendChild(root);
  const hp = root.querySelector('.hp') as SVGCircleElement;
  const num = root.querySelector('.ot-n') as HTMLElement;
  const tm = [...root.querySelectorAll('.tm')] as SVGCircleElement[];
  const label = root.querySelector('.ot-l span') as HTMLElement;
  let last = '';

  return {
    set(v) {
      if (!v) { root.hidden = true; return; }
      root.hidden = false;
      root.style.transform = `translate(${Math.round(v.x)}px, ${Math.round(v.y)}px) translate(-50%, -100%)`;
      const sh = v.share && v.share[0] > 0 && v.share[1] > 0 ? v.share : null;
      const key = `${v.hits}/${v.maxHits}/${v.name}/${v.value}/${sh ?? ''}`;
      if (key === last) return;
      last = key;
      const f = v.maxHits > 0 ? Math.min(1, Math.max(0, v.hits / v.maxHits)) : 0;
      hp.setAttribute('stroke-dashoffset', (C * (1 - f)).toFixed(2));
      // 깎인 쪽(남은 고리 뒤)을 두 팀 몫대로: 주황 [fC, fC+a] · 파랑 [fC+a, C]
      const gone = C * (1 - f), a = sh ? gone * (sh[0] / (sh[0] + sh[1])) : 0, len = sh ? [a, gone - a] : [0, 0];
      tm.forEach((el, t) => {
        el.setAttribute('stroke-dasharray', `${len[t].toFixed(2)} ${C.toFixed(2)}`);
        el.setAttribute('stroke-dashoffset', (-(C * f + (t === 1 ? a : 0))).toFixed(2));
      });
      num.textContent = String(Math.max(0, v.hits));
      label.textContent = `${v.name} +${v.value}`;
    },
  };
}

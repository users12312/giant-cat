// 대결 띠: 화면 맨 위 한 줄. 주황(팀 0, 서쪽)은 늘 왼쪽 끝에서, 파랑(팀 1, 동쪽)은 오른쪽 끝에서 가운데(목표 깃발 + 시계)로 채워진다.
// 먼저 가운데에 닿는 팀이 이긴다. 채움 = 목표 크기까지 필요한 먹이 중 지금까지 먹은 비율(성장이 지수라 크기 비율로 채우면 처음엔 안 움직임).
// 내 팀은 금색 '우리' 꼬리표 + 문장 둘레 금 고리(색만으로 가르지 않음). 상대는 '상대' 크림 꼬리표. 빨강은 쓰지 않는다.
// 띠를 누르면 'gc:details' 를 알린다(statusBar 의 냥님 서랍이 열림). 이 파일은 그리기만, 값은 roundBar 가 넣는다.
import './theme';
import { teamEmblem, GC_ICONS } from './icons';
import { foodNeededForSize } from '../../shared/growth';
import { RULES } from '../../shared/rules';
import { isPc, onDeviceChange } from './device';
import { uiZoom } from './theme';

export type Team = 0 | 1;
export interface DuelBar {
  /** 두 팀 냥님 크기(배, 팀 번호 순) */
  setSizes(s0: number, s1: number): void;
  /** 내 팀 */
  setMine(t: Team): void;
  /** 목표 크기(배) */
  setTarget(v: number): void;
  /** 가운데 알약: 큰 글자(시계 '4:05' · '대기' 등)와 깃발 옆 작은 글자 */
  setCenter(top: string, sub: string): void;
  /** 바깥 상자(자리·숨김은 부르는 쪽 CSS) */
  readonly el: HTMLElement;
}

const STYLE_ID = 'gc-db-style';
const EM = 20; // 띠 끝에서 문장이 덮는 폭(px)
// 폰: 위 8px(+안전 영역), 폭 화면 - 24(최대 480), 높이 48 + 꼬리표 10. PC: 위 12px 가운데 폭 600(zoom 됨)
const CSS = `
.db{position:fixed;left:0;right:0;top:calc(8px + env(safe-area-inset-top));z-index:var(--gc-z-hud);width:min(calc(100% - 24px),480px);height:48px;margin:0 auto;
  font-family:var(--gc-font);color:var(--gc-ink);pointer-events:auto;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none}
.db[hidden]{display:none}
.db-track{position:absolute;left:22px;right:22px;top:8px;height:32px;box-sizing:border-box;display:grid;grid-template-columns:1fr 76px 1fr;
  border:3px solid var(--gc-ink);border-radius:var(--gc-r-chip);background:var(--gc-paper-2);box-shadow:var(--gc-sh-panel);overflow:hidden}
.db-half{position:relative;min-width:0}
.db-fill{position:absolute;top:0;bottom:0;width:0;transition:width .45s ease-out;box-shadow:var(--gc-shine)}
.db-half.l .db-fill{left:0;background:var(--gc-or);border-right:3px solid var(--gc-ink)}
.db-half.r .db-fill{right:0;background:var(--gc-bl);border-left:3px solid var(--gc-ink)}
.db-n{position:absolute;top:50%;transform:translateY(-50%);font-size:var(--gc-fs-n2);line-height:1;white-space:nowrap;font-variant-numeric:tabular-nums;
  color:var(--gc-paper);-webkit-text-stroke:4px var(--gc-ink);paint-order:stroke fill}
.db-half.l .db-n{left:22px}.db-half.r .db-n{right:22px}
.db-em{position:absolute;top:2px;width:40px;height:44px;filter:drop-shadow(0 3px 0 rgba(74,42,20,.3))}
.db-em.l{left:0}.db-em.r{right:0}
.db-em.me{filter:drop-shadow(2px 0 0 var(--gc-gold)) drop-shadow(-2px 0 0 var(--gc-gold)) drop-shadow(0 -2px 0 var(--gc-gold)) drop-shadow(0 2px 0 var(--gc-gold)) drop-shadow(0 3px 0 rgba(74,42,20,.3))}
.db-tag{position:absolute;top:36px;width:44px;margin-left:-2px;box-sizing:border-box;padding:1px 0;border:2px solid var(--gc-ink);border-radius:var(--gc-r-chip);background:var(--gc-paper);
  font-size:var(--gc-fs-s);line-height:16px;text-align:center;white-space:nowrap}
.db-tag.l{left:0}.db-tag.r{right:-4px}
.db-tag.me{background:var(--gc-gold)}
.db-mid{position:absolute;left:50%;top:0;width:76px;height:48px;margin-left:-38px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;
  border:3px solid var(--gc-ink);border-radius:16px;background:var(--gc-paper);box-shadow:var(--gc-sh-panel)}
.db-t{font-size:var(--gc-fs-n1);line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap}
.db-g{display:flex;align-items:center;gap:2px;font-size:var(--gc-fs-s);line-height:1;color:var(--gc-ink-sub);white-space:nowrap}
.db-g i{display:block;width:14px;height:14px}
.db:active .db-mid{transform:translateY(2px)}
.db:focus-visible{outline:3px solid var(--gc-gold);outline-offset:4px;border-radius:16px}
body.pc .db{top:12px;width:600px}
@media (prefers-reduced-motion:reduce){.db-fill{transition:none}}
.clean .db{display:none}
`;

/** 목표까지 먹은 비율 0~1 */
export function goalFrac(size: number, target: number): number {
  const need = foodNeededForSize(target);
  return need > 0 ? Math.min(1, Math.max(0, foodNeededForSize(Math.max(1, size)) / need)) : 0;
}
/** 크기 글자 '5.2배'(10 이상도 소수 한 자리) */
export const sizeText = (v: number) => `${(Math.floor(v * 10) / 10).toFixed(1)}배`;

export function createDuelBar(host: HTMLElement = document.body): DuelBar {
  if (!document.getElementById(STYLE_ID)) { const s = document.createElement('style'); s.id = STYLE_ID; s.textContent = CSS; document.head.appendChild(s); }
  const root = document.createElement('div');
  root.className = 'db';
  root.setAttribute('role', 'button');
  root.tabIndex = 0;
  const track = document.createElement('div');
  track.className = 'db-track';
  const half = (side: 'l' | 'r') => {
    const h = document.createElement('div'); h.className = `db-half ${side}`;
    const f = document.createElement('i'); f.className = 'db-fill';
    const n = document.createElement('b'); n.className = 'db-n';
    h.append(f, n);
    return { h, f, n };
  };
  const L = half('l'), R = half('r');
  track.append(L.h, document.createElement('span'), R.h);
  const em = (t: Team) => { const e = document.createElement('i'); e.className = `db-em ${t === 0 ? 'l' : 'r'}`; e.innerHTML = teamEmblem(t); return e; };
  const e0 = em(0), e1 = em(1);
  const tag = (side: 'l' | 'r') => { const g = document.createElement('span'); g.className = `db-tag ${side}`; return g; };
  const g0 = tag('l'), g1 = tag('r');
  const mid = document.createElement('div');
  mid.className = 'db-mid';
  const top = document.createElement('b'); top.className = 'db-t';
  const sub = document.createElement('span'); sub.className = 'db-g';
  const subT = document.createElement('span');
  sub.innerHTML = `<i>${GC_ICONS.flag}</i>`;
  sub.appendChild(subT);
  mid.append(top, sub);
  root.append(track, e0, e1, g0, g1, mid);
  host.appendChild(root);

  const open = () => dispatchEvent(new CustomEvent('gc:details'));
  root.addEventListener('click', () => { root.blur(); open(); });
  root.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
  root.addEventListener('pointerdown', (e) => e.stopPropagation()); // 띠를 누른 것이 화면 끌기(시점)로 새지 않게

  let target: number = RULES.round.targetSize, mine: Team | -1 = -1, s = [1, 1];
  const shown = { w0: '', w1: '', n0: '', n1: '', top: '', sub: '' };
  const put = (k: keyof typeof shown, v: string, fn: (v: string) => void) => { if (shown[k] !== v) { shown[k] = v; fn(v); } };

  function paint() {
    const p0 = goalFrac(s[0], target), p1 = goalFrac(s[1], target);
    // 채움은 문장 아래(EM px)부터 시작해서 남은 폭을 비율만큼(0 이어도 문장 밑은 팀 색)
    const w = (p: number) => `calc(${EM}px + ${(p * 100).toFixed(1)}% - ${(p * EM).toFixed(1)}px)`;
    put('w0', w(p0), (v) => { L.f.style.width = v; });
    put('w1', w(p1), (v) => { R.f.style.width = v; });
    put('n0', sizeText(s[0]), (v) => { L.n.textContent = v; });
    put('n1', sizeText(s[1]), (v) => { R.n.textContent = v; });
    root.setAttribute('aria-label', `주황 ${sizeText(s[0])}, 파랑 ${sizeText(s[1])}, 목표 ${target}배. 누르면 냥님 자세히`);
  }
  function paintMine() {
    e0.classList.toggle('me', mine === 0); e1.classList.toggle('me', mine === 1);
    g0.classList.toggle('me', mine === 0); g1.classList.toggle('me', mine === 1);
    g0.textContent = mine === 0 ? '우리' : '상대';
    g1.textContent = mine === 1 ? '우리' : '상대';
  }
  paint(); paintMine();

  /** PC: 왼쪽 지갑 줄·오른쪽 메뉴와 겹치지 않게 폭을 줄이고, 그래도 좁으면(360 미만) 지갑 줄 아래 둘째 줄로 내린다 */
  let fitKey = '';
  function fit() {
    let w = '', top = '';
    if (isPc()) {
      const z = uiZoom();
      const sb = document.querySelector('.sb')?.getBoundingClientRect(), mn = document.querySelector('.mn')?.getBoundingClientRect();
      const side = Math.max(sb && sb.width > 0 ? sb.right : 0, mn && mn.width > 0 ? innerWidth - mn.left : 0) + 16;
      const free = (innerWidth - 2 * side) / z;
      if (free >= 360) w = `${Math.round(Math.min(600, free))}px`;
      else { w = `${Math.round(Math.min(600, (innerWidth - 24) / z))}px`; top = `${Math.round(((sb?.bottom ?? 60) + 10) / z)}px`; }
    }
    const k = `${w}|${top}`;
    if (k === fitKey) return;
    fitKey = k;
    root.style.width = w; root.style.top = top;
  }
  addEventListener('resize', fit);
  onDeviceChange(fit);
  setTimeout(fit, 0); setTimeout(fit, 1500); // 지갑 줄·메뉴가 뒤에 생기므로 한 번 더

  return {
    setSizes(a, b) { if (a === s[0] && b === s[1]) return; s = [a, b]; paint(); },
    setMine(t) { if (t === mine) return; mine = t; paintMine(); paint(); },
    setTarget(v) { if (v === target || !(v > 1)) return; target = v; paint(); },
    setCenter(t, g) { put('top', t, (v) => { top.textContent = v; }); put('sub', g, (v) => { subT.textContent = v; }); },
    el: root,
  };
}

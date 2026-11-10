// 정보 상자: 위쪽 칩 한 줄(광석·츄르·털·곡괭이 단계) + 그 아래 냥님 카드(고양이 귀 장식).
// 냥님 카드: 단계 이름 · 크기(배) · '다음 단계까지' 금색 막대(foodNeededForSize 기준) · 오늘 내가 바친 츄르.
// 값은 부르는 쪽(lab/mapPanel.ts)이 매 프레임 준다. 온라인이면 서버 값이다(여기서는 보여 주기만, 바뀐 것만 고친다).
// 값이 오르면 칩이 0.2초 통통 + '+3' 이 떠오른다. 폰은 위쪽 얇게, PC 는 왼쪽 위 작은 카드.
// 접기: 누를 때마다 접기·펴기(기억함). 기억한 값이 없으면 폰 = 접힘(귀 달린 작은 알약 한 줄) · PC = 펴짐.
// 폰에서 판 띠가 보이면(body.rb-on, roundBar.ts) 카드가 판 띠 아래(--gc-band-b + 8, 귀 끝 기준)로 내려가고,
// 3·2·1·결과 카드가 떠 있는 동안(body.rb-busy)은 펴 둔 카드도 알약 모양으로 보인다.
import './theme';
import { isPc, onDeviceChange } from './device';
import { GC_ICONS } from './icons';
import { GROWTH, foodNeededForSize, stageOfSize } from '../../shared/growth';
import { RULES } from '../../shared/rules';
import { STAGE_NAMES } from '../cat/stages';

export interface StatusView {
  ore: number;
  churu: number;
  fur: number;
  pick: number;
  /** 화면에 보이는 냥님 크기 배율 */
  size: number;
  /** 도달한 최고 단계 번호(growth.stageIndex) */
  stage: number;
  /** 지금까지 먹은 양(mass - M0) */
  eaten: number;
  /** 오늘 내가 바친 츄르 */
  todayFed: number;
  /** 팀 대결: 이번 판에 내가 바친 츄르. 있으면 '오늘' 줄 대신 '이번 판' 줄 */
  roundFed?: number;
  /** 온라인 한 줄(혼자 모드면 null). bad = 접속 문제(빨강) */
  net: { text: string; bad: boolean } | null;
  /** 팀 대결: 이 판의 목표 크기(배). 있으면 막대는 '목표까지'로 채운다 */
  goal?: number;
  /** 시험용 글자(?stats=1 일 때만, 아니면 null) */
  debug: string | null;
}

export interface StatusBar { update(v: StatusView): void }

const STYLE_ID = 'gc-sb-style';
const FOLD_KEY = 'bigcat.sbFold';
const CSS = `
.sb{position:fixed;left:var(--gc-s2);right:var(--gc-s2);top:calc(var(--gc-s2) + env(safe-area-inset-top));z-index:4;display:flex;flex-direction:column;align-items:flex-start;
  gap:var(--gc-s2);pointer-events:none;font-family:var(--gc-font);font-weight:400;color:var(--gc-wood);line-height:1.2}
.sb b{font-weight:400}
.sb-strip{display:flex;align-items:center;gap:var(--gc-s3);max-width:100%;box-sizing:border-box;height:40px;padding:0 var(--gc-s3) 0 var(--gc-s2);border-radius:var(--gc-r-chip)}
.sb-chip{position:relative;display:flex;align-items:center;gap:var(--gc-s1);white-space:nowrap;font-variant-numeric:tabular-nums}
.sb-i{display:block;flex:none;width:24px;height:24px}
.sb-n{font-size:18px}
.sb-u{font-size:13px;color:var(--gc-wood-soft)}
.sb-float{position:absolute;left:50%;top:-8px;font-size:17px;color:var(--gc-orange);text-shadow:0 2px 0 var(--gc-wood);white-space:nowrap;pointer-events:none;
  animation:gc-rise var(--gc-t-rise) ease-out forwards}
.sb-card{position:relative;margin-top:var(--gc-s3);width:224px;max-width:calc(100% - 56px);box-sizing:border-box;padding:var(--gc-s1) var(--gc-s3) var(--gc-s3)}
.sb-ear{position:absolute;top:-16px;width:24px;height:19px;overflow:visible}
.sb-ear.l{left:16px}.sb-ear.r{right:16px;transform:scaleX(-1)}
.sb-ear .o{fill:var(--gc-cream);stroke:var(--gc-wood);stroke-width:3;stroke-linejoin:round}
.sb-ear .in{fill:var(--gc-orange);opacity:.55}
.sb-head{display:flex;align-items:center;gap:var(--gc-s2);width:100%;min-height:36px;margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;
  pointer-events:auto;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.sb-head .sb-i{width:26px;height:26px}
.sb-name{font-size:19px}
.sb-size{margin-left:auto;font-size:17px;font-variant-numeric:tabular-nums}
.sb-fold{flex:none;width:0;height:0;border:6px solid transparent;border-top:7px solid var(--gc-wood-soft);border-bottom:0;transition:transform var(--gc-t-up)}
.sb-card.fold .sb-fold{transform:rotate(180deg)}
.sb-card.fold .sb-body{display:none}
.sb-body{display:flex;flex-direction:column;gap:var(--gc-s1)}
.sb-bar{height:10px;border:2px solid var(--gc-wood);border-radius:var(--gc-r-chip);background:var(--gc-track);overflow:hidden}
.sb-bar>span{display:block;height:100%;width:0;background:var(--gc-gold)}
.sb-small{font-family:var(--gc-font-small);font-size:13px;color:var(--gc-wood-soft)}
.sb-row{display:flex;align-items:center;gap:var(--gc-s1);font-size:14px}
.sb-row .sb-i{width:20px;height:20px}
.sb-row.bad{color:var(--gc-red)}
.sb-dbg{font-family:var(--gc-font-small);font-size:12px;color:var(--gc-wood-soft);white-space:pre-line}
.sb-bad{display:none;margin-top:-4px;max-width:100%;box-sizing:border-box;padding:2px var(--gc-s2);border-radius:var(--gc-r-chip);background:var(--gc-cream);color:var(--gc-red);
  font-family:var(--gc-font-small);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sb.sb-folded .sb-bad,body.touch.rb-busy .sb-bad{display:block}
.sb-bad[hidden]{display:none!important}
body.touch .sb-fold{transform:rotate(180deg)}
body.touch .sb-card.fold,body.touch.rb-busy .sb-card{width:auto;max-width:200px;padding:0 10px;border-radius:var(--gc-r-chip)}
body.touch .sb-card.fold .sb-head,body.touch.rb-busy .sb-head{min-height:30px;gap:6px}
body.touch .sb-card.fold .sb-head .sb-i,body.touch.rb-busy .sb-head .sb-i{width:22px;height:22px}
body.touch .sb-card.fold .sb-name,body.touch.rb-busy .sb-name{min-width:0;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
body.touch .sb-card.fold .sb-size,body.touch.rb-busy .sb-size{flex:none;margin-left:0;font-size:15px;white-space:nowrap}
body.touch .sb-card.fold .sb-size::before,body.touch.rb-busy .sb-size::before{content:"· "}
body.touch .sb-card.fold .sb-fold,body.touch.rb-busy .sb-fold{transform:none}
body.touch.rb-busy .sb-body{display:none}
body.touch.rb-on .sb-card{margin-top:calc(var(--gc-band-b, 86px) - 32px - env(safe-area-inset-top))}
body.pc .sb{right:auto}
body.pc .sb-card{width:240px;max-width:none}
.clean .sb{display:none}
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}
const fmt = (v: number) => Math.floor(v).toLocaleString('ko-KR');
const EAR = '<svg class="sb-ear {s}" viewBox="0 0 24 19" aria-hidden="true"><path class="o" d="M2 19 9 3q2-3 4.5 0L22 19"/><path class="in" d="M7.5 17 10.5 8l4.5 9z"/></svg>';

interface Chip { el: HTMLElement; n: HTMLElement; v: number }

/** host = 정보 상자 자리(#hud). 안을 비우고 새로 그린다(명예의 전당 단추는 이 상자 아래·옆을 따라감) */
export function createStatusBar(host: HTMLElement): StatusBar {
  if (!document.getElementById(STYLE_ID)) {
    const s = el('style');
    s.id = STYLE_ID;
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  host.className = 'sb';
  host.removeAttribute('style');
  host.replaceChildren();

  // ── 칩 한 줄
  const strip = el('div', 'sb-strip gc-panel');
  const chip = (icon: string, label: string, unit = ''): Chip => {
    const c = el('div', 'sb-chip');
    c.setAttribute('aria-label', label);
    c.innerHTML = `<i class="sb-i">${icon}</i>`;
    const n = el('b', 'sb-n');
    c.appendChild(n);
    if (unit) c.appendChild(el('small', 'sb-u', unit));
    strip.appendChild(c);
    return { el: c, n, v: NaN };
  };
  const cOre = chip(GC_ICONS.ore, '광석'), cChuru = chip(GC_ICONS.churu, '츄르'), cFur = chip(GC_ICONS.fur, '털'), cPick = chip(GC_ICONS.pickaxe, '곡괭이', '단계');

  // ── 냥님 카드
  const card = el('div', 'sb-card gc-panel');
  card.innerHTML = EAR.replace('{s}', 'l') + EAR.replace('{s}', 'r');
  const head = el('button', 'sb-head');
  head.type = 'button';
  head.setAttribute('aria-label', '냥님 카드 접기·펴기');
  head.innerHTML = `<i class="sb-i">${GC_ICONS.cat}</i>`;
  const name = el('b', 'sb-name'), size = el('span', 'sb-size'), fold = el('span', 'sb-fold');
  head.append(name, size, fold);
  const body = el('div', 'sb-body');
  const bar = el('div', 'sb-bar'), fill = el('span');
  bar.appendChild(fill);
  const next = el('div', 'sb-small');
  const fedRow = el('div', 'sb-row');
  fedRow.innerHTML = `<i class="sb-i">${GC_ICONS.bowl}</i>`;
  const fedText = el('span');
  fedRow.appendChild(fedText);
  const netRow = el('div', 'sb-row sb-small');
  const dbg = el('div', 'sb-dbg');
  body.append(bar, next, fedRow, netRow, dbg);
  card.append(head, body);
  const badEl = el('div', 'sb-bad'); // 접혔을 때 알약 아래 접속 문제 한 줄
  badEl.hidden = true;
  host.append(strip, card, badEl);

  // 기억한 값이 없으면 기기 따라(폰 접힘 · PC 펴짐). 한 번 누르면 그 뒤로는 기억한 값
  let saved: string | null = null;
  try { saved = localStorage.getItem(FOLD_KEY); } catch { /* 기억 못 해도 됨 */ }
  let folded = saved === null ? !isPc() : saved === '1';
  const applyFold = () => { card.classList.toggle('fold', folded); host.classList.toggle('sb-folded', folded); };
  applyFold();
  onDeviceChange(() => { if (saved === null) { folded = !isPc(); applyFold(); } });
  head.addEventListener('click', () => {
    head.blur(); // 스페이스가 다시 이 단추를 누르지 않게
    folded = !folded;
    saved = folded ? '1' : '0';
    applyFold();
    try { localStorage.setItem(FOLD_KEY, saved); } catch { /* 무시 */ }
  });

  // 알림(toast)이 정보 상자 바로 아래에 오도록 높이를 CSS 변수로 알려 준다
  const tellHeight = () => document.documentElement.style.setProperty('--gc-sb-h', `${Math.round(host.getBoundingClientRect().bottom)}px`);
  new ResizeObserver(tellHeight).observe(host);
  addEventListener('resize', tellHeight);

  const quietUntil = performance.now() + RULES.ui.floatQuietSec * 1000;
  function setChip(c: Chip, v: number) {
    if (v === c.v) return;
    const old = c.v;
    c.v = v;
    c.n.textContent = fmt(v);
    if (!(v > old) || performance.now() < quietUntil) return; // 처음 값·줄어든 값은 조용히
    c.el.classList.remove('gc-bump');
    void c.el.offsetWidth; // 애니메이션 다시 시작
    c.el.classList.add('gc-bump');
    const f = el('span', 'sb-float', `+${fmt(v - old)}`);
    c.el.appendChild(f);
    setTimeout(() => f.remove(), 900); // 떠오름(theme.css --gc-t-rise 0.8초)이 끝난 뒤
  }
  const shown = { name: '', size: '', fill: '', next: '', fed: '', net: '', badTxt: '', bad: false, dbg: '' };
  const put = (k: 'name' | 'size' | 'fill' | 'next' | 'fed' | 'net' | 'badTxt' | 'dbg', v: string, node: HTMLElement) => {
    if (shown[k] === v) return;
    shown[k] = v;
    if (k === 'fill') node.style.width = v; else node.textContent = v;
  };

  return {
    update(v) {
      setChip(cOre, v.ore); setChip(cChuru, v.churu); setChip(cFur, v.fur); setChip(cPick, v.pick);

      // 단계: 같은 이름이 이어지는 구간(3배·6배 = 통통냥)을 한 단계로 보고, 다음 이름까지 먹을 양으로 막대를 채운다
      const S = GROWTH.stageSizes, N = STAGE_NAMES;
      const cur = Math.min(N.length - 1, Math.max(Math.floor(v.stage) || 0, stageOfSize(v.size)));
      let lo = cur, hi = cur + 1;
      while (lo > 0 && N[lo - 1] === N[cur]) lo--;
      while (hi < N.length && N[hi] === N[cur]) hi++;
      put('name', N[cur], name);
      put('size', `${v.size.toFixed(v.size < 10 ? 2 : 1)}배`, size);
      if (v.goal) {
        const p = Math.min(1, Math.max(0, (v.size - 1) / Math.max(0.01, v.goal - 1)));
        put('fill', `${(p * 100).toFixed(1)}%`, fill);
        put('next', `목표 ${v.goal}배까지 · ${Math.floor(p * 100)}%`, next);
      } else if (hi >= N.length) {
        put('fill', '100%', fill);
        put('next', '다 자랐어요!', next);
      } else {
        const a = foodNeededForSize(S[lo]), b = foodNeededForSize(S[hi]);
        const p = Math.min(1, Math.max(0, (v.eaten - a) / Math.max(1, b - a)));
        const left = Math.ceil(Math.max(0, b - v.eaten) / (GROWTH.foodValue.churu * RULES.town.feedMul));
        put('fill', `${(p * 100).toFixed(1)}%`, fill);
        put('next', `${N[hi]}까지 츄르 ${fmt(left)}개 · ${Math.floor(p * 100)}%`, next);
      }
      put('fed', v.roundFed !== undefined ? `이번 판 내가 바친 츄르 ${fmt(v.roundFed)}개` : `오늘 내가 바친 츄르 ${fmt(v.todayFed)}개`, fedText);
      // 온라인 한 줄: '같은 방 N명' 만(뒤의 ' · 전국 …' 은 옛 기획 흔적이라 자름). 접속 문제 글은 그대로
      const bad = !!v.net?.bad, nt = !v.net ? '' : bad ? v.net.text : v.net.text.split(' · ')[0];
      put('net', nt, netRow);
      if (netRow.hidden !== !v.net) netRow.hidden = !v.net;
      if (shown.bad !== bad) { shown.bad = bad; netRow.classList.toggle('bad', bad); badEl.hidden = !bad; }
      if (bad) put('badTxt', nt, badEl);
      put('dbg', v.debug ?? '', dbg);
      dbg.hidden = !v.debug;
    },
  };
}

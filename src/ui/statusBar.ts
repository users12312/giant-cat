// 위 HUD 2층 중 지갑 줄(광석·츄르·털·곡괭이 단계) + 냥님 서랍(대결 띠를 누르면 열림: 단계 이름·크기·다음 단계 막대·내가 바친 츄르·접속).
// 값은 부르는 쪽(lab/mapPanel.ts)이 매 프레임 준다. 온라인이면 서버 값이다(여기서는 보여 주기만, 바뀐 것만 고친다).
// 값이 오르면 칩이 0.22초 통통 + '+3' 이 떠오른다. 폰: 대결 띠 아래 왼쪽(오른쪽은 메뉴 ☰), PC: 왼쪽 위.
// 접속 문제는 숨기지 않는다: 지갑 줄 바로 아래 빨간 한 줄. 위 HUD 아래 끝을 --gc-hud-b 로 알려 준다(알림·서랍이 그 아래로).
import './theme';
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
  /** 팀 대결: 이 판의 목표 크기(배). 서랍 막대는 늘 '다음 단계까지'(목표는 대결 띠가 보임) */
  goal?: number;
  /** 시험용 글자(?stats=1 일 때만, 아니면 null) */
  debug: string | null;
}

export interface StatusBar { update(v: StatusView): void }

const STYLE_ID = 'gc-sb-style';
const CSS = `
.sb{position:fixed;left:calc(var(--gc-edge) + env(safe-area-inset-left));top:calc(64px + env(safe-area-inset-top));z-index:var(--gc-z-hud);display:flex;flex-direction:column;align-items:flex-start;
  gap:var(--gc-s1);max-width:calc(100% - 88px);pointer-events:none;font-family:var(--gc-font);font-weight:400;color:var(--gc-ink);line-height:1.2}
.sb b{font-weight:400}
.sb-strip{display:flex;align-items:center;gap:var(--gc-s3);max-width:100%;box-sizing:border-box;height:44px;padding:0 var(--gc-s4) 0 var(--gc-s2);border-radius:var(--gc-r-chip)}
.sb-chip{position:relative;display:flex;align-items:center;gap:var(--gc-s1);white-space:nowrap;font-variant-numeric:tabular-nums}
.sb-i{display:block;flex:none;width:26px;height:26px}
.sb-n{font-size:var(--gc-fs-n2)}
.sb-u{font-size:var(--gc-fs-s);color:var(--gc-ink-sub)}
.sb-float{position:absolute;left:50%;top:-10px;font-size:var(--gc-fs-n2);color:var(--gc-gold);-webkit-text-stroke:4px var(--gc-ink);paint-order:stroke fill;white-space:nowrap;pointer-events:none;
  animation:gc-rise var(--gc-t-rise) ease-out forwards}
.sb-bad{max-width:100%;box-sizing:border-box;padding:2px var(--gc-s3);border-radius:var(--gc-r-chip);background:var(--gc-paper);border:2px solid var(--gc-danger);color:var(--gc-danger);
  font-size:var(--gc-fs-s);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sb-bad[hidden]{display:none}
body.pc .sb{top:12px;left:12px;max-width:none}
.cd{position:fixed;left:var(--gc-edge);right:var(--gc-edge);top:calc(var(--gc-hud-b,112px) + var(--gc-s2));z-index:var(--gc-z-sheet);display:none;flex-direction:column;gap:var(--gc-s2);
  max-width:340px;margin:0 auto;box-sizing:border-box;padding:var(--gc-s2) var(--gc-s2) var(--gc-s3) var(--gc-s4);pointer-events:auto;animation:gc-drop .16s ease-out}
.cd.open{display:flex}
.cd-head{display:flex;align-items:center;gap:var(--gc-s2)}
.cd-head i{display:block;flex:none;width:30px;height:30px}
.cd-name{flex:1;min-width:0;font-size:var(--gc-fs-h);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cd-size{font-size:var(--gc-fs-n1);font-variant-numeric:tabular-nums}
.cd-bar{height:14px;margin-right:var(--gc-s2);box-sizing:border-box;border:3px solid var(--gc-ink);border-radius:var(--gc-r-chip);background:var(--gc-paper-2);overflow:hidden}
.cd-bar>span{display:block;height:100%;width:0;background:var(--gc-gold)}
.cd-next{font-size:var(--gc-fs-s);color:var(--gc-ink-sub)}
.cd-row{display:flex;align-items:center;gap:var(--gc-s2);font-size:var(--gc-fs-b)}
.cd-row i{display:block;flex:none;width:24px;height:24px}
.cd-row.net{font-size:var(--gc-fs-s);color:var(--gc-ink-sub)}
.cd-row.net.bad{color:var(--gc-danger)}
.cd-dbg{font-size:var(--gc-fs-s);color:var(--gc-ink-sub);white-space:pre-line}
.cd [hidden]{display:none!important}
body.pc .cd{right:auto;left:12px;top:calc(12px + 52px * var(--gc-zoom,1));margin:0;max-width:none;width:360px}
.clean .sb,.clean .cd{display:none!important}
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}
const fmt = (v: number) => Math.floor(v).toLocaleString('ko-KR');

interface Chip { el: HTMLElement; n: HTMLElement; v: number; hold: number }
/** 지갑 칸 이름(data-k). lab/mapFeel.ts 가 칸 자리를 찾아 조각을 날린다 */
export type WalletKey = 'ore' | 'churu' | 'fur' | 'pick';
/** 지갑 칸 연출 요청(window 이벤트 'gc:wallet'): hold = 이 ms 동안 오른 값을 아직 안 보임(날아오는 조각이 닿을 때 오름), pop = 칸만 통 */
export interface WalletFx { k: WalletKey; hold?: number; pop?: boolean }

/** host = 지갑 줄 자리(#hud). 안을 비우고 새로 그린다 */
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

  // ── 지갑 줄
  const strip = el('div', 'sb-strip gc-panel');
  const chip = (k: WalletKey, icon: string, label: string, unit = ''): Chip => {
    const c = el('div', 'sb-chip');
    c.dataset.k = k;
    c.setAttribute('aria-label', label);
    c.title = label;
    c.innerHTML = `<i class="sb-i">${icon}</i>`;
    const n = el('b', 'sb-n');
    c.appendChild(n);
    if (unit) c.appendChild(el('small', 'sb-u', unit));
    strip.appendChild(c);
    return { el: c, n, v: NaN, hold: 0 };
  };
  const cOre = chip('ore', GC_ICONS.ore, '광석'), cChuru = chip('churu', GC_ICONS.churu, '츄르'), cFur = chip('fur', GC_ICONS.fur, '털'), cPick = chip('pick', GC_ICONS.pickaxe, '곡괭이', '단계');
  const chips: Record<WalletKey, Chip> = { ore: cOre, churu: cChuru, fur: cFur, pick: cPick };
  const bump = (c: Chip) => { c.el.classList.remove('gc-bump'); void c.el.offsetWidth; c.el.classList.add('gc-bump'); }; // 다시 시작
  addEventListener('gc:wallet', (e) => {
    const d = (e as CustomEvent<WalletFx>).detail, c = d && chips[d.k];
    if (!c) return;
    if (d.hold) c.hold = performance.now() + d.hold;
    if (d.pop) bump(c);
  });
  const badEl = el('div', 'sb-bad'); // 접속 문제 한 줄
  badEl.hidden = true;
  badEl.setAttribute('role', 'alert');
  host.append(strip, badEl);

  // ── 냥님 서랍(대결 띠를 누르면 열림. 바깥·✕·띠를 다시 누르면 닫힘)
  const drawer = el('div', 'cd gc-panel');
  drawer.setAttribute('role', 'dialog');
  drawer.setAttribute('aria-label', '우리 냥님');
  const head = el('div', 'cd-head');
  const name = el('b', 'cd-name'), size = el('b', 'cd-size');
  const x = el('button', 'gc-x'); x.type = 'button'; x.innerHTML = GC_ICONS.x; x.setAttribute('aria-label', '닫기');
  head.innerHTML = `<i>${GC_ICONS.cat}</i>`;
  head.append(name, size, x);
  const bar = el('div', 'cd-bar'), fill = el('span');
  bar.appendChild(fill);
  const next = el('div', 'cd-next');
  const fedRow = el('div', 'cd-row');
  fedRow.innerHTML = `<i>${GC_ICONS.bowl}</i>`;
  const fedText = el('span');
  fedRow.appendChild(fedText);
  const netRow = el('div', 'cd-row net');
  const dbg = el('div', 'cd-dbg');
  drawer.append(head, bar, next, fedRow, netRow, dbg);
  document.body.appendChild(drawer);
  let open = false;
  const setOpen = (v: boolean) => { open = v; drawer.classList.toggle('open', v); };
  addEventListener('gc:details', () => setOpen(!open));
  x.addEventListener('click', () => setOpen(false));
  drawer.addEventListener('pointerdown', (e) => e.stopPropagation());
  addEventListener('pointerdown', (e) => { const t = e.target as Element | null; if (open && !drawer.contains(t) && !t?.closest?.('.db')) setOpen(false); });
  addEventListener('keydown', (e) => { if (open && e.code === 'Escape') setOpen(false); });

  // 위 HUD(대결 띠·지갑 줄) 아래 끝을 알려 준다: 알림·서랍이 그 아래로
  let hudB = '';
  const tellHeight = () => {
    let b = host.getBoundingClientRect().bottom;
    const db = document.querySelector('.db') as HTMLElement | null;
    if (db && !db.hidden) b = Math.max(b, db.getBoundingClientRect().bottom + 10);
    const v = `${Math.round(b)}px`;
    if (v !== hudB) { hudB = v; document.documentElement.style.setProperty('--gc-hud-b', v); }
  };
  new ResizeObserver(tellHeight).observe(host);
  addEventListener('resize', tellHeight);
  setTimeout(tellHeight, 0);

  const quietUntil = performance.now() + RULES.ui.floatQuietSec * 1000;
  function setChip(c: Chip, v: number) {
    if (v === c.v) return;
    if (v > c.v && performance.now() < c.hold) return; // 날아오는 조각이 아직 안 닿음: 닿을 때 오른다
    const old = c.v;
    c.v = v;
    c.n.textContent = fmt(v);
    if (!(v > old) || performance.now() < quietUntil) return; // 처음 값·줄어든 값은 조용히
    bump(c);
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
      // 접속 문제: 늘 보이는 빨간 한 줄
      const bad = !!v.net?.bad, nt = !v.net ? '' : bad ? v.net.text : v.net.text.split(' · ')[0];
      if (shown.bad !== bad) { shown.bad = bad; netRow.classList.toggle('bad', bad); badEl.hidden = !bad; tellHeight(); }
      if (bad) put('badTxt', nt, badEl);
      if (!open) return; // 서랍이 닫혀 있으면 아래는 안 그림

      // 단계: 같은 이름이 이어지는 구간(3배·6배 = 통통냥)을 한 단계로 보고, 다음 이름까지 먹을 양으로 막대를 채운다
      const S = GROWTH.stageSizes, N = STAGE_NAMES;
      const cur = Math.min(N.length - 1, Math.max(Math.floor(v.stage) || 0, stageOfSize(v.size)));
      let lo = cur, hi = cur + 1;
      while (lo > 0 && N[lo - 1] === N[cur]) lo--;
      while (hi < N.length && N[hi] === N[cur]) hi++;
      put('name', `우리 냥님 · ${N[cur]}`, name);
      put('size', `${v.size.toFixed(v.size < 10 ? 2 : 1)}배`, size);
      if (hi >= N.length) {
        put('fill', '100%', fill);
        put('next', '다 자랐어요!', next);
      } else {
        const a = foodNeededForSize(S[lo]), b = foodNeededForSize(S[hi]);
        const p = Math.min(1, Math.max(0, (v.eaten - a) / Math.max(1, b - a)));
        const left = Math.ceil(Math.max(0, b - v.eaten) / (GROWTH.foodValue.churu * RULES.town.feedMul));
        put('fill', `${(p * 100).toFixed(1)}%`, fill);
        put('next', `${N[hi]}까지 ${Math.floor(p * 100)}% · 츄르 약 ${fmt(left)}개`, next);
      }
      put('fed', v.roundFed !== undefined ? `이번 판 내가 바친 츄르 ${fmt(v.roundFed)}개` : `오늘 내가 바친 츄르 ${fmt(v.todayFed)}개`, fedText);
      put('net', nt, netRow);
      if (netRow.hidden !== !v.net) netRow.hidden = !v.net;
      put('dbg', v.debug ?? '', dbg);
      dbg.hidden = !v.debug;
    },
  };
}

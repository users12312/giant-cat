// 명예의 전당 화면: 왼쪽 위 작은 '🏆' 단추 → 카드(오늘 냥님 · 오늘의 집사 순위 · 지난 7일 기록).
// 이 파일은 그리기만 한다. 값은 load() 가 가져다 준다(lab/mapHall.ts: 온라인이면 서버, 혼자 모드면 예시 값).
// 폰 세로 390×844 에 맞춤: 카드가 넘치면 안에서만 스크롤, 닫기는 ✕ · 아래 큰 단추 · 바깥 누르기 · Esc 4가지.
// 🏆 옆에 소리 켜기·끄기 단추(soundBtn.ts)도 여기서 같이 붙이고 자리를 잡는다.
import './theme';
import { RULES } from '../../shared/rules';
import { isPc, onDeviceChange } from './device';
import { GC_ICONS } from './icons';
import { stageName } from '../cat/stages';
import { uiZoom } from './theme';
import { createSoundBtn } from './soundBtn';

export interface HallToday {
  /** 오늘 냥님 이름(무늬 이름) */
  name: string;
  /** 크기 배율 */
  size: number;
  /** 단계 번호(0부터) */
  stage: number;
  /** 먹인 사람 수 */
  feeders: number;
  /** 오늘 바친 츄르 수 */
  fed: number;
}
export interface HallRank { nick: string; fed: number }
export interface HallDay {
  /** 'YYYY-MM-DD' */
  day: string;
  /** 그날 마지막 크기 */
  size: number;
  stage: number;
  /** 그날 1등 집사 닉네임(없으면 null) */
  top: string | null;
}
/** null 이면 "못 가져왔어요" 로 보인다 */
export interface HallView {
  /** true 면 '예시' 표시 (혼자 모드의 가짜 값) */
  sample: boolean;
  today: HallToday | null;
  ranks: HallRank[] | null;
  days: HallDay[] | null;
}
export interface HallUi {
  open(): void;
  close(): void;
  readonly isOpen: boolean;
}

/** 1~3등 동그라미 수 (그 아래는 숫자만) */
const MEDALS = 3;
// 색·글꼴·둥글기는 theme.css 변수(--gc-*). 1~3등은 금·주황·회색 동그라미 숫자(이모지 대신)
const CSS = `
.hall-btn{position:fixed;left:10px;top:120px;width:44px;height:44px;margin:0;padding:6px;box-sizing:border-box;border:3px solid var(--gc-wood);border-radius:50%;background:var(--gc-cream);color:var(--gc-wood);
  box-shadow:var(--gc-shadow);pointer-events:auto;cursor:pointer;z-index:6;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.hall-btn svg{display:block;pointer-events:none}
.hall-btn:active{background:var(--gc-gold)}
.hall-dim{position:fixed;inset:0;z-index:2000;display:none;align-items:center;justify-content:center;box-sizing:border-box;
  padding:max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom));background:color-mix(in srgb,var(--gc-wood-dark) 65%,transparent);pointer-events:auto;font-family:var(--gc-font);font-weight:400}
.hall-dim b{font-weight:400}
.hall-dim.open{display:flex}
.hall-card{display:flex;flex-direction:column;width:min(360px,100%);max-height:100%;box-sizing:border-box;background:var(--gc-cream);color:var(--gc-wood);border:3px solid var(--gc-wood);border-radius:var(--gc-r-panel);box-shadow:var(--gc-panel-shadow);overflow:hidden}
.hall-head{display:flex;align-items:center;gap:8px;padding:8px 8px 4px 16px}
.hall-ico{flex:none;width:28px;height:28px}
.hall-title{flex:1;margin:0;font-size:19px;font-weight:400}
.hall-tag{font-size:12px;background:var(--gc-gold);border-radius:var(--gc-r-chip);padding:3px 9px}
.hall-x{flex:none;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:50%;background:color-mix(in srgb,var(--gc-wood) 10%,transparent);color:var(--gc-wood);font:400 20px/1 var(--gc-font);cursor:pointer;touch-action:manipulation}
.hall-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch;padding:0 16px 6px}
.hall-h{margin:12px 0 6px;font-size:15px;font-weight:400;color:var(--gc-orange-dark)}
.hall-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.hall-stat{border:2px solid var(--gc-gold);border-radius:var(--gc-r-btn);padding:8px 2px;text-align:center}
.hall-stat b{display:block;font-size:20px;line-height:1.25}
.hall-stat small{font-size:12px;color:var(--gc-wood-soft)}
.hall-sub{margin:6px 0 0;font-size:13px;color:var(--gc-wood-soft);text-align:center}
.hall-row{display:flex;align-items:center;gap:8px;min-height:30px;font-size:15px;border-bottom:1px solid color-mix(in srgb,var(--gc-wood) 15%,transparent)}
.hall-rk{flex:none;width:30px;text-align:center}
.hall-rk.m{width:24px;height:24px;margin:0 3px;border-radius:50%;line-height:22px;box-sizing:border-box;border:2px solid var(--gc-wood);color:var(--gc-cream);font-size:13px}
.hall-rk.m1{background:var(--gc-gold)}.hall-rk.m2{background:var(--gc-gray)}.hall-rk.m3{background:var(--gc-orange)}
.hall-dt{flex:none;width:46px;color:var(--gc-wood-soft)}
.hall-nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hall-nm small{font-size:13px;color:var(--gc-wood-soft)}
.hall-ct{flex:none}
.hall-empty{margin:8px 0;font-size:13px;color:var(--gc-wood-soft);text-align:center}
.hall-foot{padding:8px 16px 14px}
.hall-close{display:block;width:100%;height:48px;font-size:18px}
.clean .hall-btn{display:none}
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}

const fmtSize = (s: number) => `${s.toFixed(1)}배`;
/** '2026-11-05' → '11/05' */
const fmtDay = (d: string) => (d.length >= 10 ? d.slice(5, 10).replace('-', '/') : d);

/**
 * ui = 화면 덮개(#ui), anchor = 왼쪽 위 글자판(#hud). 🏆 단추는 글자판 바로 아래에 놓인다(글자판 높이가 바뀌면 따라감).
 * load = 카드를 열 때마다 불러오는 값(서버를 기다리는 동안 "불러오는 중…")
 */
export function createHall(ui: HTMLElement, anchor: HTMLElement, load: () => Promise<HallView>): HallUi {
  if (!document.getElementById('hall-style')) {
    const style = el('style');
    style.id = 'hall-style';
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  const btn = el('button', 'hall-btn');
  btn.innerHTML = GC_ICONS.trophy;
  btn.type = 'button';
  btn.setAttribute('aria-label', '명예의 전당');

  const dim = el('div', 'hall-dim');
  const card = el('div', 'hall-card');
  const head = el('div', 'hall-head');
  const tag = el('span', 'hall-tag', '예시');
  tag.hidden = true;
  const x = el('button', 'hall-x', '✕');
  x.type = 'button';
  x.setAttribute('aria-label', '닫기');
  const ico = el('i', 'hall-ico');
  ico.innerHTML = GC_ICONS.trophy;
  head.append(ico, el('h2', 'hall-title', '명예의 전당'), tag, x);
  const body = el('div', 'hall-body');
  const foot = el('div', 'hall-foot');
  const closeBtn = el('button', 'hall-close gc-btn', '닫기');
  closeBtn.type = 'button';
  foot.appendChild(closeBtn);
  card.append(head, body, foot);
  dim.appendChild(card);

  let isOpen = false;
  let token = 0; // 열 때마다 올림: 늦게 온 옛 답은 버린다

  function section(title: string) { body.appendChild(el('h3', 'hall-h', title)); }
  function empty(text: string) { body.appendChild(el('p', 'hall-empty', text)); }

  function renderToday(t: HallToday | null) {
    section('오늘의 냥님');
    if (!t) { empty('냥님 소식을 못 가져왔어요'); return; }
    const stats = el('div', 'hall-stats');
    const tile = (big: string, small: string) => {
      const d = el('div', 'hall-stat');
      d.append(el('b', '', big), el('small', '', small));
      return d;
    };
    stats.append(
      tile(fmtSize(t.size), '크기'),
      tile(`${Math.floor(t.stage) + 1}단계`, stageName(t.stage)),
      tile(`${t.feeders}명`, '먹인 사람'),
    );
    body.append(stats, el('p', 'hall-sub', [t.name, `오늘 츄르 ${t.fed}개`].filter(Boolean).join(' · ')));
  }

  function renderRanks(list: HallRank[] | null) {
    section(`오늘의 집사 ${RULES.hall.topShow}등까지`);
    if (!list) { empty('순위를 못 가져왔어요'); return; }
    if (list.length === 0) { empty('아직 아무도 안 먹였어요'); return; }
    list.slice(0, RULES.hall.topShow).forEach((r, i) => {
      const row = el('div', 'hall-row');
      row.append(el('span', i < MEDALS ? `hall-rk m m${i + 1}` : 'hall-rk', String(i + 1)), el('span', 'hall-nm', r.nick), el('span', 'hall-ct', `${r.fed}개`));
      body.appendChild(row);
    });
  }

  function renderDays(list: HallDay[] | null) {
    section(`지난 ${RULES.hall.pastDays}일 냥님`);
    if (!list) { empty('기록을 못 가져왔어요'); return; }
    if (list.length === 0) { empty('아직 지난 기록이 없어요'); return; }
    for (const d of list.slice(0, RULES.hall.pastDays)) {
      const row = el('div', 'hall-row');
      const nm = el('span', 'hall-nm');
      if (d.top) { nm.append('1등 ', el('small', '', d.top)); }
      row.append(el('span', 'hall-dt', fmtDay(d.day)), el('span', 'hall-ct', fmtSize(d.size)), nm);
      body.appendChild(row);
    }
  }

  function render(v: HallView) {
    tag.hidden = !v.sample;
    body.replaceChildren();
    if (v.sample) empty('혼자 모드라서 예시 값이에요');
    renderToday(v.today);
    renderRanks(v.ranks);
    renderDays(v.days);
    body.scrollTop = 0;
  }

  async function open() {
    if (isOpen) return;
    isOpen = true;
    const my = ++token;
    dim.classList.add('open');
    tag.hidden = true;
    body.replaceChildren(el('p', 'hall-empty', '불러오는 중…'));
    let v: HallView;
    try { v = await load(); } catch { v = { sample: false, today: null, ranks: null, days: null }; }
    if (my !== token || !isOpen) return;
    render(v);
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    token++;
    dim.classList.remove('open');
  }

  btn.addEventListener('click', () => { btn.blur(); void open(); });
  x.addEventListener('click', () => { x.blur(); close(); });
  closeBtn.addEventListener('click', () => { closeBtn.blur(); close(); });
  dim.addEventListener('click', (e) => { if (e.target === dim) close(); }); // 카드 바깥(어두운 곳)을 누르면 닫힘
  dim.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true }); // 목록을 휠로 내릴 때 뒤 카메라가 확대되지 않게
  // 카드가 열려 있는 동안은 키 입력이 게임(이동·행동·감정)으로 새지 않게 먼저 가로챈다. Esc 는 닫기
  addEventListener('keydown', (e) => {
    if (!isOpen) return;
    if (e.code === 'Escape') close();
    e.stopImmediatePropagation();
  }, true);

  // 소리 켜기·끄기 단추(soundBtn.ts): 🏆 와 같은 크기. 폰은 🏆 바로 아래(위 가운데 알림과 안 겹치게), PC 는 🏆 오른쪽 옆
  const snd = createSoundBtn();
  const STEP = 44 + 8; // 단추 지름 + 사이

  /** 🏆 단추를 글자판 바로 아래에 놓는다. PC 는 글자판이 작은 상자라서 그 오른쪽 옆.
   *  PC 는 단추가 zoom 되므로(theme.css) 화면 px(getBoundingClientRect)를 uiZoom 으로 나눠서 쓴다 */
  function place() {
    const r = anchor.getBoundingClientRect();
    if (isPc()) {
      const z = uiZoom(), x = Math.round(r.right / z + 8), y = Math.round(r.top / z);
      btn.style.left = `${x}px`; btn.style.top = `${y}px`;
      snd.style.left = `${x + STEP}px`; snd.style.top = `${y}px`;
      return;
    }
    btn.style.left = ''; snd.style.left = ''; // 폰: 원래 왼쪽 자리(CSS)
    btn.style.top = `${Math.round(r.bottom + 8)}px`;
    snd.style.top = `${Math.round(r.bottom + 8 + STEP)}px`;
  }
  new ResizeObserver(place).observe(anchor);
  addEventListener('resize', place);
  onDeviceChange(place);
  place();

  ui.append(btn, snd, dim);
  return { open: () => { void open(); }, close, get isOpen() { return isOpen; } };
}

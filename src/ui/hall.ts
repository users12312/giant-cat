// 명예의 전당 화면: 위 HUD 메뉴(menu.ts)의 '명예의 전당' → 창(오늘 냥님 · 오늘의 집사 순위 · 지난 7일 기록).
// 이 파일은 그리기만 한다. 값은 load() 가 가져다 준다(lab/mapHall.ts: 온라인이면 서버, 혼자 모드면 예시 값).
// 폰 세로 390×844 에 맞춤: 카드가 넘치면 안에서만 스크롤, 닫기는 ✕ · 아래 큰 단추 · 바깥 누르기 · Esc 4가지.
// 메뉴(명예의 전당 · 소리 · 조작법)도 여기서 같이 만든다(menu.ts).
import './theme';
import { RULES } from '../../shared/rules';
import { GC_ICONS } from './icons';
import { stageName } from '../cat/stages';
import { createMenu, createModal } from './menu';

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
// 창 모양은 theme.css .gc-dim/.gc-modal(menu.ts createModal). 여기는 안쪽 칸만. 1~3등은 금·은·동 동그라미 숫자(이모지 대신)
const CSS = `
.hall-tag{font-size:var(--gc-fs-s);background:var(--gc-gold);border:2px solid var(--gc-ink);border-radius:var(--gc-r-chip);padding:1px 10px}
.hall-h{margin:var(--gc-s3) 0 var(--gc-s2);font-size:var(--gc-fs-b);font-weight:400;color:var(--gc-ink-sub)}
.hall-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--gc-s2)}
.hall-stat{border-radius:var(--gc-r-btn);background:var(--gc-paper-2);padding:var(--gc-s2) 2px;text-align:center}
.hall-stat b{display:block;font-size:var(--gc-fs-n1);line-height:1.2;font-variant-numeric:tabular-nums}
.hall-stat small{font-size:var(--gc-fs-s);color:var(--gc-ink-sub)}
.hall-sub{margin:var(--gc-s2) 0 0;font-size:var(--gc-fs-s);color:var(--gc-ink-sub);text-align:center}
.hall-row{display:flex;align-items:center;gap:var(--gc-s2);min-height:36px;font-size:var(--gc-fs-b);border-bottom:2px solid var(--gc-paper-2);font-variant-numeric:tabular-nums}
.hall-rk{flex:none;width:30px;text-align:center}
.hall-rk.m{width:26px;height:26px;margin:0 2px;border-radius:50%;line-height:22px;box-sizing:border-box;border:2px solid var(--gc-ink);color:var(--gc-ink);font-size:var(--gc-fs-s)}
.hall-rk.m1{background:var(--gc-gold)}.hall-rk.m2{background:#D9D4CC}.hall-rk.m3{background:#E2A26A}
.hall-dt{flex:none;width:50px;color:var(--gc-ink-sub)}
.hall-nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hall-nm small{font-size:var(--gc-fs-s);color:var(--gc-ink-sub)}
.hall-ct{flex:none}
.hall-empty{margin:var(--gc-s2) 0;font-size:var(--gc-fs-s);color:var(--gc-ink-sub);text-align:center}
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
 * ui = 화면 덮개(#ui), _anchor = (옛 자리 기준, 지금은 안 씀).
 * load = 카드를 열 때마다 불러오는 값(서버를 기다리는 동안 "불러오는 중…")
 */
export function createHall(ui: HTMLElement, _anchor: HTMLElement, load: () => Promise<HallView>): HallUi {
  if (!document.getElementById('hall-style')) {
    const style = el('style');
    style.id = 'hall-style';
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  // 창(theme.css .gc-modal, body 바로 아래 층 40) + 위 HUD 메뉴(menu.ts)의 '명예의 전당' 칸
  const modal = createModal('명예의 전당', GC_ICONS.trophy);
  const tag = el('span', 'hall-tag', '예시');
  tag.hidden = true;
  modal.head.insertBefore(tag, modal.head.lastElementChild);
  const body = modal.body;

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
    modal.open();
    tag.hidden = true;
    body.replaceChildren(el('p', 'hall-empty', '불러오는 중…'));
    let v: HallView;
    try { v = await load(); } catch { v = { sample: false, today: null, ranks: null, days: null }; }
    if (my !== token || !isOpen) return;
    render(v);
  }

  function close() { modal.close(); }
  modal.onClose = () => { isOpen = false; token++; };
  createMenu(ui, () => { void open(); });

  return { open: () => { void open(); }, close, get isOpen() { return isOpen; } };
}

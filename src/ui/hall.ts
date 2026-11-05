// 명예의 전당 화면: 왼쪽 위 작은 '🏆' 단추 → 카드(오늘 냥님 · 오늘의 집사 순위 · 지난 7일 기록).
// 이 파일은 그리기만 한다. 값은 load() 가 가져다 준다(lab/mapHall.ts: 온라인이면 서버, 혼자 모드면 예시 값).
// 폰 세로 390×844 에 맞춤: 카드가 넘치면 안에서만 스크롤, 닫기는 ✕ · 아래 큰 단추 · 바깥 누르기 · Esc 4가지.
import { RULES } from '../../shared/rules';
import { isPc, onDeviceChange } from './device';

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

/** 단계 번호 → 모습 이름 (src/cat/stages.ts: 0~1 아기→청년, 2~3 통통해짐, 4 왕냥) */
const STAGE_NAMES = ['아기냥', '청년냥', '청년냥', '통통냥', '왕냥'];
const MEDALS = ['🥇', '🥈', '🥉'];
const EMOJI_FONT = 'system-ui,"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji","Malgun Gothic",sans-serif';

const CSS = `
.hall-btn{position:fixed;left:10px;top:120px;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:50%;background:#fffaf0;color:#2a2f45;
  font:22px/1 ${EMOJI_FONT};box-shadow:0 3px 0 #0002;pointer-events:auto;cursor:pointer;z-index:6;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.hall-btn:active{background:#ffe08a}
.hall-dim{position:fixed;inset:0;z-index:2000;display:none;align-items:center;justify-content:center;box-sizing:border-box;
  padding:max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom));background:#2a2f45b3;pointer-events:auto;font-family:${EMOJI_FONT}}
.hall-dim.open{display:flex}
.hall-card{display:flex;flex-direction:column;width:min(360px,100%);max-height:100%;background:#fffaf0;color:#2a2f45;border-radius:22px;box-shadow:0 8px 0 #0003;overflow:hidden}
.hall-head{display:flex;align-items:center;gap:8px;padding:8px 8px 4px 16px}
.hall-title{flex:1;margin:0;font-size:18px;font-weight:800}
.hall-tag{font-size:12px;font-weight:800;background:#ffb02e;border-radius:10px;padding:3px 9px}
.hall-x{flex:none;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:50%;background:#2a2f4514;color:#2a2f45;font-size:20px;line-height:1;cursor:pointer;touch-action:manipulation}
.hall-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch;padding:0 16px 6px}
.hall-h{margin:12px 0 6px;font-size:14px;font-weight:800;color:#8b6f47}
.hall-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.hall-stat{background:#fff;border-radius:14px;padding:8px 2px;text-align:center}
.hall-stat b{display:block;font-size:20px;line-height:1.25}
.hall-stat small{font-size:11px;color:#2a2f45a0}
.hall-sub{margin:6px 0 0;font-size:12px;color:#2a2f45b0;text-align:center}
.hall-row{display:flex;align-items:center;gap:8px;min-height:30px;font-size:14px;border-bottom:1px solid #2a2f4510}
.hall-rk{flex:none;width:30px;text-align:center;font-weight:800}
.hall-dt{flex:none;width:46px;color:#2a2f45b0}
.hall-nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hall-nm small{color:#2a2f45a0}
.hall-ct{flex:none;font-weight:700}
.hall-empty{margin:8px 0;font-size:13px;color:#2a2f45a0;text-align:center}
.hall-foot{padding:8px 16px 14px}
.hall-close{display:block;width:100%;height:48px;margin:0;border:0;border-radius:16px;background:#ffb02e;color:#2a2f45;font-size:17px;font-weight:800;box-shadow:0 3px 0 #0002;cursor:pointer;touch-action:manipulation}
.clean .hall-btn{display:none}
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}

const fmtSize = (s: number) => `${s.toFixed(1)}배`;
const stageName = (stage: number) => STAGE_NAMES[Math.min(Math.max(0, Math.floor(stage)), STAGE_NAMES.length - 1)];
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

  const btn = el('button', 'hall-btn', '🏆');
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
  head.append(el('h2', 'hall-title', '🏆 명예의 전당'), tag, x);
  const body = el('div', 'hall-body');
  const foot = el('div', 'hall-foot');
  const closeBtn = el('button', 'hall-close', '닫기');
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
    section(`오늘의 집사 TOP ${RULES.hall.topShow}`);
    if (!list) { empty('순위를 못 가져왔어요'); return; }
    if (list.length === 0) { empty('아직 아무도 안 먹였어요'); return; }
    list.slice(0, RULES.hall.topShow).forEach((r, i) => {
      const row = el('div', 'hall-row');
      row.append(el('span', 'hall-rk', i < MEDALS.length ? MEDALS[i] : String(i + 1)), el('span', 'hall-nm', r.nick), el('span', 'hall-ct', `${r.fed}개`));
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
      if (d.top) { nm.append('👑 ', el('small', '', d.top)); }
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
  // 카드가 열려 있는 동안은 키 입력이 게임(이동·행동·감정)으로 새지 않게 먼저 가로챈다. Esc 는 닫기
  addEventListener('keydown', (e) => {
    if (!isOpen) return;
    if (e.code === 'Escape') close();
    e.stopImmediatePropagation();
  }, true);

  /** 🏆 단추를 글자판 바로 아래에 놓는다. PC 는 글자판이 작은 상자라서 그 오른쪽 옆 */
  function place() {
    const r = anchor.getBoundingClientRect();
    if (isPc()) { btn.style.left = `${Math.round(r.right + 8)}px`; btn.style.top = `${Math.round(r.top)}px`; return; }
    btn.style.left = ''; // 폰: 원래 왼쪽 자리(CSS)
    btn.style.top = `${Math.round(r.bottom + 8)}px`;
  }
  new ResizeObserver(place).observe(anchor);
  addEventListener('resize', place);
  onDeviceChange(place);
  place();

  ui.append(btn, dim);
  return { open: () => { void open(); }, close, get isOpen() { return isOpen; } };
}

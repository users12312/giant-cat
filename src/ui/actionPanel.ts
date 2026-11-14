// 행동 시트: 진상품 가게·곡괭이 상점·옷장·조공 자리에 들어가면 아래에서 올라오는 판. 같은 모양 한 벌(제목 줄 + 한 줄 설명 + 단추 줄).
// 이 파일은 그리기와 누르기만 한다. 무엇을 보일지(PanelView)는 lab/mapPanel.ts 가 매 프레임 만들어 준다(바뀐 글자만 고침).
// 주 단추 하나 규칙: 폰은 주 단추를 시트 안에 그리지 않는다 — 오른쪽 아래 큰 행동 단추(actButton.ts)가 그 주 단추다(같은 자리·같은 상태).
//   PC 는 큰 단추가 없으므로 시트 안 오른쪽에 금색 주 단추(글쇠 F)를 그린다. 보조 단추는 크림색(글쇠 Z·X).
// 폰: 아래 엄지 자리(오른쪽 행동 단추 줄은 비워 둠). PC: 아래 가운데, 감정 줄 바로 위.
// PC: 시트 위에서 누른 것은 캔버스로 가지 않으므로 카메라 끌기·이동이 되지 않는다. 휠(확대)도 여기서 막는다.
// 폰: 시트 몸통은 터치를 통과시키고(시트 위에서도 조이스틱이 생김) 단추만 받는다.
import { uiZoom } from './theme';
import { onDeviceChange } from './device';

export interface PanelRow {
  icon?: string;
  label: string;
  value: string;
  /** 0~1 이면 금색 막대(가진 양/필요 양) */
  bar?: number;
  /** 모자라면 빨강 */
  warn?: boolean;
  /** 반 칸(두 개가 한 줄에) */
  half?: boolean;
}
export interface PanelButton {
  id: string;
  label: string;
  /** 단추 아래 작은 글자(값·개수). off 이면 why 가 대신 보인다 */
  sub?: string;
  /** PC 글쇠 표시: 'F' 또는 'Z'·'X'·'C' */
  key?: string;
  /** 주 단추(폰은 큰 행동 단추가 대신함) */
  primary?: boolean;
  /** 못 누름(회색) */
  off?: boolean;
  /** 못 누르는 짧은 이유("광석 3개 더") */
  why?: string;
}
export interface PanelView {
  /** 카드 종류(모양 다시 짜기 기준) */
  kind: string;
  title: string;
  icon: string;
  /** 제목 줄 오른쪽: 지금 가진 것(예: 내 광석 12) */
  have?: { icon: string; value: string; label: string };
  rows: PanelRow[];
  /** 짧은 한 줄(없으면 숨김) */
  note?: string;
  buttons: PanelButton[];
}
export interface ActionPanel {
  /** null 이면 내려감 */
  show(v: PanelView | null): void;
  readonly open: boolean;
}

const STYLE_ID = 'gc-ap-style';
const KEY_CODE: Record<string, string> = { Z: 'KeyZ', X: 'KeyX', C: 'KeyC' };
const CSS = `
.ap{position:fixed;z-index:var(--gc-z-sheet);left:calc(var(--gc-edge) + env(safe-area-inset-left));right:calc(128px + env(safe-area-inset-right));bottom:calc(34px + env(safe-area-inset-bottom));
  max-width:380px;box-sizing:border-box;padding:var(--gc-s2) var(--gc-s3) var(--gc-s3);
  display:flex;flex-direction:column;gap:var(--gc-s2);pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;
  transition:transform var(--gc-t-up) ease-out,opacity var(--gc-t-up) ease-out}
.ap:not(.on){transform:translateY(24px);opacity:0;pointer-events:none;visibility:hidden;transition:transform var(--gc-t-down) ease-in,opacity var(--gc-t-down) ease-in,visibility 0s var(--gc-t-down)}
.ap-head{display:flex;align-items:center;gap:var(--gc-s2);min-height:32px}
.ap-head>i{display:block;flex:none;width:30px;height:30px}
.ap-title{flex:1;min-width:0;font-size:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ap-have{flex:none;display:flex;align-items:center;gap:var(--gc-s1);height:30px;padding:0 var(--gc-s2) 0 6px;border-radius:var(--gc-r-chip);background:var(--gc-paper-2);
  font-size:var(--gc-fs-n2);font-variant-numeric:tabular-nums;white-space:nowrap}
.ap-have i{display:block;width:22px;height:22px}
.ap-rows{display:grid;grid-template-columns:1fr 1fr;gap:var(--gc-s1) var(--gc-s3)}
.ap-row{grid-column:1/-1;display:flex;align-items:center;gap:0 var(--gc-s1);font-size:var(--gc-fs-b);min-width:0}
.ap-row.bar{flex-wrap:wrap}
.ap-row.half{grid-column:auto}
.ap-row i{display:block;flex:none;width:22px;height:22px}
.ap-l{min-width:0;color:var(--gc-ink-sub);font-size:var(--gc-fs-s);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ap-v{flex:none;margin-left:auto;font-variant-numeric:tabular-nums;white-space:nowrap}
.ap-row.warn .ap-v{color:var(--gc-danger)}
.ap-bar{flex:0 0 100%;height:10px;margin-top:3px;box-sizing:border-box;border:2px solid var(--gc-ink);border-radius:var(--gc-r-chip);background:var(--gc-paper-2);overflow:hidden}
.ap-bar>span{display:block;height:100%;width:0;background:var(--gc-gold)}
.ap-note{font-size:var(--gc-fs-s);line-height:1.35;color:var(--gc-ink-sub);word-break:keep-all}
.ap-btns{display:flex;gap:var(--gc-s2)}
.ap-btns:empty{display:none}
.ap-btn{flex:1 1 0;min-width:0;min-height:56px;padding:var(--gc-s1);display:flex;align-items:center;justify-content:center;gap:var(--gc-s2);line-height:1.1}
.ap-btn.primary{flex-grow:1.35}
.ap-tx{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0}
.ap-lb{font-size:var(--gc-fs-n2);white-space:nowrap}
.ap-sub{font-size:var(--gc-fs-s);line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;color:var(--gc-ink-sub)}
.ap-btn.primary .ap-sub{color:var(--gc-ink)}
.ap-btn.off .ap-sub{color:var(--gc-off-ink)}
body.touch .ap-btn.primary,body.touch .ap-btns.pri-only{display:none}
.ap [hidden]{display:none!important}
body.pc .ap{left:0;right:0;width:min(440px,calc(100% - 24px));max-width:none;bottom:90px;margin:0 auto}
body.pc .ap-btn{min-height:52px;justify-content:flex-start;padding-left:var(--gc-s2)}
body.pc .ap-tx{flex:1}
body.touch .ap{pointer-events:none}
body.touch .ap.on .ap-btn{pointer-events:auto}
.clean .ap{display:none}
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}

interface RowRef { root: HTMLElement; l: HTMLElement; v: HTMLElement; fill: HTMLElement | null; icon: HTMLElement | null }
interface BtnRef { root: HTMLButtonElement; label: HTMLElement; sub: HTMLElement }

/**
 * ui = 화면 덮개(#ui). onPress(id) = 켜진 단추를 누름, onBlocked(why) = 회색 단추를 누름(짧은 이유를 알림으로)
 */
export function createActionPanel(ui: HTMLElement, onPress: (id: string) => void, onBlocked: (why: string) => void): ActionPanel {
  if (!document.getElementById(STYLE_ID)) {
    const s = el('style');
    s.id = STYLE_ID;
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  const root = el('div', 'ap gc-panel');
  root.setAttribute('role', 'dialog');
  const head = el('div', 'ap-head');
  const icon = el('i'), title = el('b', 'ap-title');
  const have = el('span', 'ap-have'), haveI = el('i'), haveV = el('b');
  have.append(haveI, haveV);
  head.append(icon, title, have);
  const note = el('div', 'ap-note');
  const rowsEl = el('div', 'ap-rows');
  const btnsEl = el('div', 'ap-btns');
  root.append(head, note, rowsEl, btnsEl);
  ui.appendChild(root);

  // 시트 위 휠·오른쪽 클릭이 게임(확대·시점)으로 새지 않게
  root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  root.addEventListener('contextmenu', (e) => e.preventDefault());

  let view: PanelView | null = null;
  let layout = '';
  let rows: RowRef[] = [];
  let btns: BtnRef[] = [];
  let open = false;
  let iconHtml = '', haveHtml = '';

  function press(i: number) {
    const b = view?.buttons[i];
    if (!b) return;
    if (b.off) { if (b.why) onBlocked(b.why); return; }
    onPress(b.id);
  }

  /** 줄·단추 개수나 종류가 바뀌었을 때만 다시 짠다(누르는 도중 단추가 바뀌어 클릭이 사라지지 않게) */
  function build(v: PanelView) {
    rowsEl.replaceChildren();
    btnsEl.replaceChildren();
    rows = v.rows.map((r) => {
      const root = el('div', 'ap-row' + (r.half ? ' half' : '') + (r.bar !== undefined ? ' bar' : '')); // 막대가 있는 줄만 두 줄(글자 줄 + 막대)
      const ic = r.icon ? el('i') : null;
      const l = el('span', 'ap-l'), val = el('b', 'ap-v');
      if (ic) root.appendChild(ic);
      root.append(l, val);
      let fill: HTMLElement | null = null;
      if (r.bar !== undefined) { const bar = el('span', 'ap-bar'); fill = el('span'); bar.appendChild(fill); root.appendChild(bar); }
      rowsEl.appendChild(root);
      return { root, l, v: val, fill, icon: ic };
    });
    rowsEl.hidden = rows.length === 0;
    btnsEl.classList.toggle('pri-only', v.buttons.every((b) => b.primary)); // 폰: 주 단추뿐이면 단추 줄 없음(큰 단추가 대신)
    btns = v.buttons.map((b, i) => {
      const root = el('button', 'gc-btn ap-btn' + (b.primary ? ' primary' : ' sub'));
      root.type = 'button';
      const tx = el('span', 'ap-tx'), label = el('span', 'ap-lb'), sub = el('span', 'ap-sub');
      if (b.key) root.appendChild(el('kbd', 'gc-kbd', b.key));
      tx.append(label, sub);
      root.appendChild(tx);
      root.addEventListener('click', () => { root.blur(); press(i); }); // blur: 스페이스가 이 단추를 또 누르지 않게
      btnsEl.appendChild(root);
      return { root, label, sub };
    });
  }

  const text = (n: HTMLElement, s: string) => { if (n.textContent !== s) n.textContent = s; };

  function paint(v: PanelView) {
    if (iconHtml !== v.icon) { iconHtml = v.icon; icon.innerHTML = v.icon; }
    text(title, v.title);
    have.hidden = !v.have;
    if (v.have) {
      if (haveHtml !== v.have.icon) { haveHtml = v.have.icon; haveI.innerHTML = v.have.icon; }
      text(haveV, v.have.value);
      have.setAttribute('aria-label', `${v.have.label} ${v.have.value}`);
      have.title = v.have.label;
    }
    v.rows.forEach((r, i) => {
      const ref = rows[i];
      if (ref.icon && ref.icon.dataset.k !== r.icon) { ref.icon.dataset.k = r.icon ?? ''; ref.icon.innerHTML = r.icon ?? ''; }
      text(ref.l, r.label);
      text(ref.v, r.value);
      ref.root.classList.toggle('warn', !!r.warn);
      if (ref.fill) ref.fill.style.width = `${Math.round(Math.min(1, Math.max(0, r.bar ?? 0)) * 100)}%`;
    });
    text(note, v.note ?? '');
    note.hidden = !v.note;
    v.buttons.forEach((b, i) => {
      const ref = btns[i];
      text(ref.label, b.label);
      // 못 누르면 이유(짧게, 단추 안). 이유 전체는 누르면 알림으로도 나오고 화면 낭독기에도 읽힌다
      const sub = b.off ? (b.why ?? b.sub ?? '') : (b.sub ?? '');
      text(ref.sub, sub);
      ref.sub.hidden = !sub;
      ref.root.classList.toggle('off', !!b.off);
      ref.root.setAttribute('aria-disabled', b.off ? 'true' : 'false');
      ref.root.setAttribute('aria-label', b.label + (sub ? ` (${sub})` : ''));
    });
  }

  // 시트 높이를 알려 줌: 처음 안내 말풍선(lab/mapGuide.ts)이 시트 위로 비켜 서게.
  // 값은 zoom 전 px(화면 px ÷ uiZoom): 쓰는 쪽도 같은 zoom 이라 그대로 더하면 맞는다(폰은 1)
  const tellHeight = () => document.body.style.setProperty('--gc-ap-h', `${Math.round(root.getBoundingClientRect().height / uiZoom())}px`);
  new ResizeObserver(tellHeight).observe(root);
  onDeviceChange(tellHeight);

  // PC 글쇠 Z·X·C (F·스페이스는 mapLab 의 기본 행동 = 주 단추)
  addEventListener('keydown', (e) => {
    if (!open || !view || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const i = view.buttons.findIndex((b) => b.key && KEY_CODE[b.key] === e.code);
    if (i < 0) return;
    e.preventDefault();
    btns[i]?.root.classList.add('gc-bump');
    setTimeout(() => btns[i]?.root.classList.remove('gc-bump'), 220);
    press(i);
  });

  return {
    show(v) {
      if (!v) {
        if (open) { open = false; root.classList.remove('on'); document.body.classList.remove('ap-open'); }
        view = null; // 내려가는 동안은 마지막 글자 그대로
        return;
      }
      const key = v.kind + '|' + v.rows.map((r) => `${r.icon ? 'i' : ''}${r.bar !== undefined ? 'b' : ''}${r.half ? 'h' : ''}`).join(',') +
        '|' + v.buttons.map((b) => `${b.id}:${b.key ?? ''}:${b.primary ? 1 : 0}`).join(',');
      if (key !== layout) { layout = key; build(v); }
      view = v;
      paint(v);
      if (!open) { open = true; root.classList.add('on'); document.body.classList.add('ap-open'); tellHeight(); }
    },
    get open() { return open; },
  };
}

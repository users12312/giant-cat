// 행동 카드: 진상품 가게·곡괭이 상점·조공 자리에 들어가면 화면 아래에 올라오는 나무판 카드.
// 이 파일은 그리기와 누르기만 한다. 무엇을 보일지(PanelView)는 lab/mapPanel.ts 가 매 프레임 만들어 준다(바뀐 글자만 고침).
// 폰: 아래쪽 엄지 자리(오른쪽 행동 단추·감정 단추 줄은 비워 둠). PC: 아래 가운데, 폭 최대 420px, 감정 줄 바로 위.
// PC 글쇠: F·스페이스(기본 단추)는 mapLab 이 처리하고, 여기서는 Z·X·C 만 듣는다(감정 숫자키 1~8 과 안 겹침).
// PC: 카드 위에서 누른 것은 캔버스로 가지 않으므로 카메라 끌기·이동이 되지 않는다. 휠(확대)도 여기서 막는다.
// 폰: 카드 몸통은 터치를 통과시키고(카드 위에서도 조이스틱이 생김) 단추만 받는다.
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
.ap{position:fixed;z-index:4;left:var(--gc-s3);right:128px;bottom:calc(34px + env(safe-area-inset-bottom));box-sizing:border-box;padding:var(--gc-s2) var(--gc-s3) var(--gc-s3);
  display:flex;flex-direction:column;gap:var(--gc-s2);pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;
  transition:transform var(--gc-t-up) ease-out,opacity var(--gc-t-up) ease-out}
.ap:not(.on){transform:translateY(24px);opacity:0;pointer-events:none;visibility:hidden;transition:transform var(--gc-t-up) ease-in,opacity var(--gc-t-up) ease-in,visibility 0s var(--gc-t-up)}
.ap-head{display:flex;align-items:center;gap:var(--gc-s2);font-size:19px}
.ap-head i{display:block;flex:none;width:28px;height:28px}
.ap-rows{display:grid;grid-template-columns:1fr 1fr;gap:var(--gc-s1) var(--gc-s3)}
.ap-row{grid-column:1/-1;display:flex;align-items:center;gap:0 var(--gc-s1);font-size:15px;min-width:0}
.ap-row.bar{flex-wrap:wrap}
.ap-row.half{grid-column:auto}
.ap-row i{display:block;flex:none;width:20px;height:20px}
.ap-l{min-width:0;font-family:var(--gc-font-small);color:var(--gc-wood-soft);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ap-v{flex:none;margin-left:auto;font-variant-numeric:tabular-nums;white-space:nowrap}
.ap-row.warn .ap-v{color:var(--gc-red)}
.ap-bar{flex:0 0 100%;height:8px;margin-top:2px;border:2px solid var(--gc-wood);border-radius:var(--gc-r-chip);background:var(--gc-track);overflow:hidden;box-sizing:content-box}
.ap-bar>span{display:block;height:100%;width:0;background:var(--gc-gold)}
.ap-note{font-family:var(--gc-font-small);font-size:13px;line-height:1.35;color:var(--gc-wood-soft);word-break:keep-all}
.ap-btns{display:flex;gap:var(--gc-s2)}
.ap-btn{flex:1 1 0;min-width:0;min-height:52px;padding:var(--gc-s1) var(--gc-s1) 6px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:17px;line-height:1.1}
.ap-btn.primary{flex-grow:1.4}
.ap-btn .gc-kbd{position:absolute;left:-6px;top:-8px}
.ap-sub{font-size:13px;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;opacity:.95}
.ap-btn.off .ap-sub{color:var(--gc-red);opacity:1;text-shadow:none;background:var(--gc-cream);border-radius:var(--gc-r-chip);padding:1px 6px}
body.pc .ap{left:0;right:0;width:min(420px,calc(100% - 24px));bottom:76px;margin:0 auto}
body.pc .ap-btn{min-height:46px}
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
/** fit = 마지막으로 폭을 잰 '못 누르는 이유' 글자, tight = 그 글자가 단추에 안 들어감 */
interface BtnRef { root: HTMLButtonElement; label: HTMLElement; sub: HTMLElement; kbd: HTMLElement | null; fit: string; tight: boolean }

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
  const icon = el('i'), title = el('b');
  head.append(icon, title);
  const rowsEl = el('div', 'ap-rows');
  const note = el('div', 'ap-note');
  const btnsEl = el('div', 'ap-btns');
  root.append(head, rowsEl, note, btnsEl);
  ui.appendChild(root);

  // 카드 위 휠·오른쪽 클릭이 게임(확대·시점)으로 새지 않게
  root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  root.addEventListener('contextmenu', (e) => e.preventDefault());

  let view: PanelView | null = null;
  let layout = '';
  let rows: RowRef[] = [];
  let btns: BtnRef[] = [];
  let open = false;
  let iconHtml = '';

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
    btns = v.buttons.map((b, i) => {
      const root = el('button', 'gc-btn ap-btn' + (b.primary ? ' primary' : ''));
      root.type = 'button';
      const label = el('span', 'ap-lb'), sub = el('span', 'ap-sub');
      const kbd = b.key ? el('kbd', 'gc-kbd', b.key) : null;
      if (kbd) root.appendChild(kbd);
      root.append(label, sub);
      root.addEventListener('click', () => { root.blur(); press(i); }); // blur: 스페이스가 이 단추를 또 누르지 않게
      btnsEl.appendChild(root);
      return { root, label, sub, kbd, fit: '', tight: false };
    });
  }
  /** 화면 크기·기기·글꼴이 바뀌면 단추 폭이 바뀌므로 이유 글자를 다음 그리기 때 다시 잰다 */
  const refit = () => { for (const b of btns) b.fit = '\u0000'; };
  addEventListener('resize', refit);
  onDeviceChange(refit);
  document.fonts?.addEventListener?.('loadingdone', refit);

  const text = (n: HTMLElement, s: string) => { if (n.textContent !== s) n.textContent = s; };

  function paint(v: PanelView) {
    if (iconHtml !== v.icon) { iconHtml = v.icon; icon.innerHTML = v.icon; }
    text(title, v.title);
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
      // 못 누르는 이유가 단추 폭에 안 들어가면(폰의 작은 단추) 잘린 글자 대신 값(sub, 예: '광석 25')을 보인다.
      // 이유 전체는 누르면 알림으로 나오고 화면 낭독기에도 읽힌다. 재기는 이유 글자가 바뀔 때·화면 크기가 바뀔 때만
      const why = b.off ? (b.why ?? '') : '';
      if (why !== ref.fit) {
        ref.fit = why;
        ref.tight = false;
        if (why && b.sub) { text(ref.sub, why); ref.sub.hidden = false; ref.tight = ref.sub.scrollWidth > ref.sub.clientWidth + 1; }
      }
      const sub = b.off ? (ref.tight && b.sub ? b.sub : why) : (b.sub ?? '');
      text(ref.sub, sub);
      ref.sub.hidden = !sub;
      ref.root.classList.toggle('off', !!b.off);
      ref.root.setAttribute('aria-disabled', b.off ? 'true' : 'false');
      const said = b.off ? why : sub;
      ref.root.setAttribute('aria-label', b.label + (said ? ` (${said})` : ''));
    });
  }

  // 행동 카드 높이를 알려 줌: 처음 안내 말풍선(lab/mapGuide.ts)·준비 단추(roundBar.ts)가 카드 위로 비켜 서게.
  // 값은 zoom 전 px(화면 px ÷ uiZoom): 쓰는 쪽도 같은 zoom 이라 그대로 더하면 맞는다(폰은 1)
  const tellHeight = () => document.body.style.setProperty('--gc-ap-h', `${Math.round(root.getBoundingClientRect().height / uiZoom())}px`);
  new ResizeObserver(tellHeight).observe(root);

  // PC 글쇠 Z·X·C (F·스페이스는 mapLab 의 기본 행동)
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

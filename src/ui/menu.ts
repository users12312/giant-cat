// 메뉴: 명예의 전당 · 소리 켜기/끄기 · 조작법. 위 HUD 오른쪽 끝.
// 폰: ☰ 단추 하나 → 누르면 아래로 세 칸 목록(칸마다 48px). PC: 세 칸이 동그란 단추 줄로 늘 보인다(마우스를 올리면 이름).
// 조작법 창은 폰·PC 글이 다르다. PC 는 H 키로도 연다. 창은 theme.css .gc-dim/.gc-modal(층 40).
import './theme';
import { GC_ICONS } from './icons';
import { isPc, onDeviceChange } from './device';
import { createSoundBtn } from './soundBtn';

const STYLE_ID = 'gc-mn-style';
// 폰: 대결 띠(8~58) 아래 지갑 줄과 같은 줄(위 64px), 오른쪽 12. PC: 위 12 오른쪽 12(zoom 됨)
const CSS = `
.mn{position:fixed;right:calc(var(--gc-edge) + env(safe-area-inset-right));top:calc(64px + env(safe-area-inset-top));z-index:var(--gc-z-hud);display:flex;flex-direction:column;align-items:flex-end;gap:var(--gc-s2);
  font-family:var(--gc-font);pointer-events:none}
.mn-toggle{width:44px;height:44px;padding:7px}
.mn.open .mn-toggle{background:var(--gc-gold)}
.mn-list{display:none;flex-direction:column;min-width:188px;padding:var(--gc-s1);box-sizing:border-box;pointer-events:auto;animation:gc-drop .14s ease-out}
.mn.open .mn-list{display:flex}
.mn-item{display:flex;align-items:center;gap:var(--gc-s3);height:48px;margin:0;padding:0 var(--gc-s3);border:0;border-radius:var(--gc-r-btn);background:transparent;color:var(--gc-ink);
  font:400 var(--gc-fs-b)/1 var(--gc-font);text-align:left;white-space:nowrap;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.mn-item:active,.mn-item:focus-visible{background:var(--gc-paper-2);outline:0}
.mn-item i{display:block;flex:none;width:28px;height:28px}
.mn-item+.mn-item{border-top:2px solid var(--gc-paper-2);border-radius:0}
body.pc .mn{top:12px;right:12px}
body.pc .mn-toggle{display:none}
body.pc .mn-list{display:flex;flex-direction:row;gap:var(--gc-s2);min-width:0;padding:0;background:none;border:0;box-shadow:none;animation:none}
body.pc .mn-item{width:48px;height:48px;padding:8px;border:3px solid var(--gc-ink);border-radius:50%;background:var(--gc-paper);box-shadow:var(--gc-shine),0 4px 0 var(--gc-paper-lip)}
body.pc .mn-item+.mn-item{border-top:3px solid var(--gc-ink);border-radius:50%}
body.pc .mn-item:hover{background:var(--gc-gold)}
body.pc .mn-item:active{transform:translateY(3px);box-shadow:0 1px 0 var(--gc-paper-lip)}
body.pc .mn-item i{width:100%;height:100%}
body.pc .mn-item span{display:none}
.hp-rows{display:flex;flex-direction:column;gap:var(--gc-s2);margin:var(--gc-s1) 0 var(--gc-s2)}
.hp-row{display:grid;grid-template-columns:92px 1fr;align-items:center;gap:var(--gc-s3);min-height:36px;font-size:var(--gc-fs-b);line-height:1.3}
.hp-row span{color:var(--gc-ink-sub);font-size:var(--gc-fs-s)}
.hp-row kbd{display:inline-block;min-width:26px;margin:0 2px;padding:0 6px;box-sizing:border-box;border:2px solid var(--gc-ink);border-radius:var(--gc-r-key);background:var(--gc-paper-2);
  font:400 var(--gc-fs-s)/22px var(--gc-font);text-align:center}
.clean .mn{display:none}
`;

/** [이름, 설명(HTML)] — 폰 */
const HELP_TOUCH: [string, string][] = [
  ['걷기', '화면 왼쪽을 엄지로 끌기<br>끝까지 밀면 달려요'],
  ['둘러보기', '화면 오른쪽을 끌기<br>두 손가락으로 확대'],
  ['행동', '오른쪽 아래 큰 단추<br>광석은 꾹 누르면 계속 캐요'],
  ['감정', '큰 단추 위 웃는 얼굴'],
];
/** PC */
const HELP_PC: [string, string][] = [
  ['걷기', '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> · 달리기 <kbd>Shift</kbd>'],
  ['둘러보기', '마우스 끌기 · <kbd>Q</kbd><kbd>E</kbd> · 확대 휠'],
  ['행동', '<kbd>F</kbd> 또는 <kbd>Space</kbd> · 광석 클릭'],
  ['가게 단추', '<kbd>Z</kbd><kbd>X</kbd> (카드에 적힌 글쇠)'],
  ['대결 시작', '<kbd>R</kbd>'],
  ['감정', '<kbd>1</kbd> ~ <kbd>8</kbd>'],
  ['소리 · 조작법', '<kbd>M</kbd> · <kbd>H</kbd>'],
];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}

/** 덮개 창 하나 만들기(제목 + ✕ + 몸통 + 아래 '닫기'). Esc·바깥 누르기로도 닫힘. 열려 있는 동안 키 입력이 게임으로 새지 않는다 */
export function createModal(title: string, icon: string): { dim: HTMLElement; body: HTMLElement; head: HTMLElement; open(): void; close(): void; readonly isOpen: boolean; onClose?: () => void } {
  const dim = el('div', 'gc-dim');
  const card = el('div', 'gc-modal gc-panel');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', title);
  const head = el('div', 'gc-modal-head');
  const ic = el('i'); ic.innerHTML = icon;
  const x = el('button', 'gc-x'); x.type = 'button'; x.innerHTML = GC_ICONS.x; x.setAttribute('aria-label', '닫기');
  head.append(ic, el('h2', 'gc-modal-title', title), x);
  const body = el('div', 'gc-modal-body');
  const foot = el('div', 'gc-modal-foot');
  const closeBtn = el('button', 'gc-btn', '닫기'); closeBtn.type = 'button';
  foot.appendChild(closeBtn);
  card.append(head, body, foot);
  dim.appendChild(card);
  document.body.appendChild(dim); // body 바로 아래: 다른 HUD 상자 위에 확실히 뜨게(층 40)
  let isOpen = false;
  const m = {
    dim, body, head,
    open() { if (isOpen) return; isOpen = true; dim.classList.add('open'); },
    close() { if (!isOpen) return; isOpen = false; dim.classList.remove('open'); m.onClose?.(); },
    get isOpen() { return isOpen; },
    onClose: undefined as undefined | (() => void),
  };
  x.addEventListener('click', () => { x.blur(); m.close(); });
  closeBtn.addEventListener('click', () => { closeBtn.blur(); m.close(); });
  dim.addEventListener('click', (e) => { if (e.target === dim) m.close(); });
  dim.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true }); // 목록을 휠로 내릴 때 뒤 카메라가 확대되지 않게
  dim.addEventListener('pointerdown', (e) => e.stopPropagation());
  addEventListener('keydown', (e) => {
    if (!isOpen) return;
    if (e.code === 'Escape') m.close();
    e.stopImmediatePropagation();
  }, true);
  return m;
}

export interface Menu { close(): void }

/** onHall = 명예의 전당 열기 */
export function createMenu(ui: HTMLElement, onHall: () => void): Menu {
  if (!document.getElementById(STYLE_ID)) { const s = el('style'); s.id = STYLE_ID; s.textContent = CSS; document.head.appendChild(s); }
  const root = el('div', 'mn');
  const toggle = el('button', 'gc-round mn-toggle');
  toggle.type = 'button';
  toggle.innerHTML = GC_ICONS.menu;
  toggle.setAttribute('aria-label', '메뉴');
  toggle.setAttribute('aria-expanded', 'false');
  const list = el('div', 'mn-list gc-panel');
  const item = (icon: string, label: string, key: string, fn: () => void) => {
    const b = el('button', 'mn-item');
    b.type = 'button';
    const i = el('i'); i.innerHTML = icon;
    b.append(i, el('span', '', label));
    b.setAttribute('aria-label', label);
    b.title = `${label} (${key})`;
    b.addEventListener('click', () => { b.blur(); fn(); });
    return b;
  };
  const help = createModal('조작법', GC_ICONS.help);
  const helpRows = el('div', 'hp-rows');
  help.body.appendChild(helpRows);
  let helpFor = '';
  const openHelp = () => {
    const pc = isPc(), k = pc ? 'pc' : 'touch';
    if (k !== helpFor) {
      helpFor = k;
      helpRows.replaceChildren(...(pc ? HELP_PC : HELP_TOUCH).map(([a, b]) => { const r = el('div', 'hp-row'); const s = el('span', '', a), d = el('div'); d.innerHTML = b; r.append(s, d); return r; }));
    }
    close(); help.open();
  };
  const hallBtn = item(GC_ICONS.trophy, '명예의 전당', '', () => { close(); onHall(); });
  hallBtn.title = '명예의 전당';
  list.append(hallBtn, createSoundBtn('mn-item'), item(GC_ICONS.help, '조작법', 'H', openHelp));
  root.append(toggle, list);
  ui.appendChild(root);

  let open = false;
  function set(v: boolean) { open = v; root.classList.toggle('open', v); toggle.setAttribute('aria-expanded', String(v)); }
  function close() { if (open) set(false); }
  toggle.addEventListener('click', () => { toggle.blur(); set(!open); });
  root.addEventListener('pointerdown', (e) => e.stopPropagation()); // 메뉴를 누른 것이 화면 끌기로 새지 않게
  addEventListener('pointerdown', (e) => { if (open && !root.contains(e.target as Node)) close(); }); // 바깥을 누르면 닫힘
  onDeviceChange(close);
  // H 키: 조작법(글 쓰는 칸·조합키 무시)
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyH' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return;
    if (help.isOpen) help.close(); else openHelp();
  });
  return { close };
}

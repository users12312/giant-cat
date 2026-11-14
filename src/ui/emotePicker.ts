// 감정 고르기: 행동 단추(anchor) 바로 위 웃는 얼굴 단추 → 누르면 그 위에 4×2 칸 판(칸마다 그림 + 이름, 64px) → 고르면 닫힘.
// PC 는 아래 가운데 한 줄(글쇠 1~8 표시)이 늘 보이고 숫자키로 바로 고른다.
// onPick 이 true 를 돌려주면(받아들임) 닫고, false(연타 막힘)면 그대로 둔다. 연타 막기·말풍선은 부르는 쪽 몫.
import './theme';
import { EMOTE_LIST, EmoteDef, EmoteId } from './emotes';
import { onDeviceChange } from './device';
import { GC_ICONS } from './icons';
import { uiZoom } from './theme';

const TOGGLE = 54; // 웃는 얼굴 단추 지름(px)
const GAP = 14; // 행동 단추와 웃는 얼굴 단추 사이(px)

// 칸 판은 단추 가운데(root)에서 오른쪽 끝을 화면 끝 12px 에 맞춘다(행동 단추 가운데 = 오른쪽 68px → 56px 더 오른쪽)
const CSS = `
.emo-root{position:fixed;width:0;height:0;z-index:var(--gc-z-hud);pointer-events:none;font-family:var(--gc-font)}
.emo-toggle{position:absolute;left:0;top:0;width:${TOGGLE}px;height:${TOGGLE}px;padding:8px;transform:translate(-50%,-50%)}
.emo-toggle:active{transform:translate(-50%,calc(-50% + 3px))}
.emo-root.open{z-index:var(--gc-z-sheet)}
.emo-root.open .emo-toggle{background:var(--gc-gold)}
.emo-grid{position:absolute;right:-56px;bottom:${TOGGLE / 2 + 10}px;display:none;grid-template-columns:repeat(4,64px);gap:var(--gc-s2);padding:var(--gc-s3);pointer-events:auto;
  transform-origin:100% 100%;animation:emo-in .18s var(--gc-ease-pop)}
.emo-root.open .emo-grid{display:grid}
@keyframes emo-in{from{opacity:0;transform:scale(.85)}to{opacity:1;transform:none}}
.emo-item{position:relative;width:64px;height:68px;margin:0;padding:4px 0 0;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
  border:0;border-radius:var(--gc-r-btn);background:var(--gc-paper-2);color:var(--gc-ink);cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none;
  font-family:'Jua',"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji","Malgun Gothic",sans-serif;font-size:28px;line-height:1}
.emo-item:active{background:var(--gc-gold);transform:translateY(2px)}
.emo-ico{display:flex;align-items:center;justify-content:center;width:36px;height:36px}
.emo-ico img{width:36px;height:36px;display:block;pointer-events:none;-webkit-user-drag:none;user-select:none}
.emo-item small{font-family:var(--gc-font);font-size:var(--gc-fs-s);line-height:1}
.emo-key{display:none}
.emo-root.cool .emo-item,.emo-root.cool .emo-toggle{filter:grayscale(1) opacity(.6)}
.clean .emo-root{display:none}
body.pc .emo-root{left:0!important;right:0;top:auto!important;bottom:12px;width:max-content;height:auto;margin:0 auto;pointer-events:auto}
body.pc .emo-toggle{display:none}
body.pc .emo-grid{position:static;display:flex;gap:2px;padding:4px 6px;animation:none}
body.pc .emo-item{width:46px;height:52px;padding:2px 0 0;background:transparent;font-size:22px}
body.pc .emo-item:hover{background:var(--gc-gold);transform:translateY(-2px)}
body.pc .emo-ico,body.pc .emo-ico img{width:28px;height:28px}
body.pc .emo-item small{display:none}
body.pc .emo-key{display:block;font:400 var(--gc-fs-s)/1 var(--gc-font);color:var(--gc-ink-sub)}
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  n.className = cls;
  if (text) n.textContent = text;
  return n;
}

/** 단추 안 아이콘: 그림(public/emotes). 못 받으면 이모지 글자로 바꾼다 */
function iconEl(e: EmoteDef): HTMLSpanElement {
  const box = el('span', 'emo-ico');
  const im = new Image();
  im.alt = ''; im.draggable = false; im.decoding = 'async';
  im.addEventListener('error', () => { box.textContent = e.icon; }); // 그림이 안 오면 이모지로
  im.src = e.img;
  box.appendChild(im);
  return box;
}

export interface EmotePicker {
  /** 연타 막히는 동안 단추를 회색으로 */
  setCooling(on: boolean): void;
  close(): void;
}

export function createEmotePicker(ui: HTMLElement, anchor: HTMLElement, onPick: (id: EmoteId) => boolean): EmotePicker {
  if (!document.getElementById('emo-style')) {
    const style = el('style', '');
    style.id = 'emo-style';
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  const root = el('div', 'emo-root');
  const toggle = el('button', 'gc-round emo-toggle');
  toggle.innerHTML = GC_ICONS.smile; // 이모지 대신 그린 아이콘(theme 규칙)
  toggle.type = 'button';
  toggle.setAttribute('aria-label', '감정 표현');
  toggle.setAttribute('aria-expanded', 'false');
  const grid = el('div', 'emo-grid gc-panel');
  root.append(toggle, grid);

  let open = false, cooling = false;
  const setOpen = (v: boolean) => { open = v; root.classList.toggle('open', v); toggle.setAttribute('aria-expanded', String(v)); if (v) place(); };
  const choose = (id: EmoteId) => { if (onPick(id)) setOpen(false); };

  EMOTE_LIST.forEach((e, i) => {
    const b = el('button', 'emo-item');
    b.type = 'button';
    b.setAttribute('aria-label', e.name);
    b.title = `${i + 1} ${e.name}`; // PC: 마우스를 올리면 이름
    b.append(iconEl(e), el('small', '', e.name), el('i', 'emo-key', String(i + 1)));
    b.addEventListener('click', () => { b.blur(); choose(e.id); }); // blur: 포커스가 남아 스페이스가 다시 눌리는 것 방지
    grid.appendChild(b);
  });

  /** 행동 단추 바로 위 가운데에 맞춘다(행동 단추가 안 보이면 오른쪽 아래 기본 자리).
   *  PC 는 CSS 가 아래 가운데 줄로 덮어쓰고, root 가 zoom 되므로(theme.css) 화면 px 를 uiZoom 으로 나눠서 쓴다(폰은 1) */
  function place() {
    const r = anchor.getBoundingClientRect();
    const ok = r.width > 0, z = uiZoom();
    const cx = ok ? r.left + r.width / 2 : innerWidth - 68;
    const top = ok ? r.top : innerHeight - 126;
    root.style.left = `${cx / z}px`;
    root.style.top = `${top / z - GAP - TOGGLE / 2}px`;
  }
  place();
  addEventListener('resize', place);
  onDeviceChange(() => { setOpen(false); place(); }); // PC↔폰 바뀌면 행동 단추 자리를 다시 읽는다

  toggle.addEventListener('click', () => { toggle.blur(); setOpen(!open); });
  root.addEventListener('pointerdown', (e) => e.stopPropagation()); // 판을 누른 것이 화면 끌기로 새지 않게
  // 바깥(화면)을 누르면 닫힘
  addEventListener('pointerdown', (e) => { if (open && !root.contains(e.target as Node)) setOpen(false); });
  // PC: 숫자키 1~8 (윗줄·숫자패드)
  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const m = /^(?:Digit|Numpad)([1-8])$/.exec(e.code);
    if (m) choose(EMOTE_LIST[Number(m[1]) - 1].id);
  });

  ui.appendChild(root);
  return {
    setCooling(on) { if (on === cooling) return; cooling = on; root.classList.toggle('cool', on); },
    close: () => setOpen(false),
  };
}

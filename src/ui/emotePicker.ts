// 감정 고르기 화면: 행동 단추(anchor) 바로 위에 작은 '😊' 단추 → 누르면 8개(그림 아이콘, 안 오면 이모지)가 부채꼴로 펼쳐짐 → 고르면 닫힘.
// PC 는 숫자키 1~8 로 바로 고른다(펼치지 않아도 됨). 단추는 모두 52px 이상(엄지용).
// onPick 이 true 를 돌려주면(받아들임) 닫고, false(연타 막힘)면 그대로 둔다. 연타 막기·말풍선은 부르는 쪽 몫.
import './theme';
import { EMOTE_LIST, EmoteDef, EmoteId } from './emotes';
import { onDeviceChange } from './device';
import { GC_ICONS } from './icons';
import { uiZoom } from './theme';

const TOGGLE = 54; // 😊 단추 지름(px)
const GAP = 14; // 행동 단추와 😊 단추 사이(px)
// 부채꼴 두 줄: 안쪽 4개(1~4번), 바깥 4개(5~8번). 각도 0 = 오른쪽, 90 = 위, 180 = 왼쪽. 반지름·간격은 px·도
const RINGS = [{ r: 98, from: 100, step: 35 }, { r: 170, from: 98, step: 26 }] as const;
const PER_RING = 4;

// 색·글꼴은 theme.css 변수(--gc-*). 이모지는 그림이 안 올 때만 쓰는 대신 글자라 이모지 글꼴을 뒤에 둔다
const CSS = `
.emo-root{position:fixed;width:0;height:0;z-index:5;pointer-events:none}
.emo-btn{position:absolute;left:0;top:0;margin:0;padding:0;border:3px solid var(--gc-wood);box-sizing:border-box;border-radius:50%;background:var(--gc-cream);color:var(--gc-wood);
  box-shadow:var(--gc-shadow);pointer-events:auto;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;
  font-family:'Jua',"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji","Malgun Gothic",sans-serif;font-weight:400;
  touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none}
.emo-btn:active{background:var(--gc-gold)}
.emo-toggle{width:${TOGGLE}px;height:${TOGGLE}px;padding:8px;font-size:28px;line-height:1;transform:translate(-50%,-50%);transition:transform .18s,background .15s}
.emo-toggle svg{display:block;pointer-events:none}
.emo-root.open .emo-toggle{background:var(--gc-gold);transform:translate(-50%,-50%) rotate(-14deg)}
.emo-item{width:52px;height:52px;font-size:25px;line-height:1;transform:translate(-50%,-50%) scale(0);opacity:0;pointer-events:none;
  transition:transform .22s cubic-bezier(.34,1.56,.64,1) calc(var(--i)*18ms),opacity .12s calc(var(--i)*18ms)}
.emo-root.open .emo-item{transform:translate(calc(-50% + var(--x)),calc(-50% + var(--y))) scale(1);opacity:1;pointer-events:auto}
.emo-ico{display:flex;align-items:center;justify-content:center}
.emo-ico img{width:30px;height:30px;display:block;pointer-events:none;-webkit-user-drag:none;user-select:none}
.emo-item small{font-size:12px;line-height:1;margin-top:2px}
.emo-key{display:none;position:absolute;left:-5px;top:-5px;width:16px;height:16px;border-radius:50%;background:var(--gc-wood);color:var(--gc-cream);
  font:400 12px/16px var(--gc-font);text-align:center}
@media (hover:hover) and (pointer:fine){.emo-key{display:block}}
.emo-root.cool .emo-btn{filter:grayscale(1) opacity(.6)}
.clean .emo-root{display:none}
body.pc .emo-root{left:0!important;right:0;top:auto!important;bottom:12px;width:max-content;height:auto;margin:0 auto;transform:none;display:flex;gap:2px;
  padding:4px 6px;border:3px solid var(--gc-wood);border-radius:var(--gc-r-panel);background:var(--gc-cream);box-shadow:var(--gc-panel-shadow);pointer-events:auto}
body.pc .emo-toggle{display:none}
body.pc .emo-root .emo-item{position:relative;left:auto;top:auto;width:38px;height:42px;border:0;border-radius:var(--gc-r-btn);font-size:21px;background:transparent;box-shadow:none;
  transform:none;opacity:1;pointer-events:auto;transition:background .15s,transform .1s}
body.pc .emo-root .emo-item:hover{background:var(--gc-gold);transform:translateY(-2px)}
body.pc .emo-ico img{width:26px;height:26px}
body.pc .emo-item small{display:none}
body.pc .emo-key{display:block;position:static;width:auto;height:auto;margin-top:1px;background:none;color:var(--gc-wood-soft);font:400 12px/1 var(--gc-font)}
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
  const toggle = el('button', 'emo-btn emo-toggle');
  toggle.innerHTML = GC_ICONS.smile; // 이모지 대신 그린 아이콘(theme 규칙)
  toggle.type = 'button';
  toggle.setAttribute('aria-label', '감정 표현');
  root.appendChild(toggle);

  let open = false, cooling = false;
  const setOpen = (v: boolean) => { open = v; root.classList.toggle('open', v); if (v) place(); };
  const choose = (id: EmoteId) => { if (onPick(id)) setOpen(false); };

  EMOTE_LIST.forEach((e, i) => {
    const ring = RINGS[Math.floor(i / PER_RING)];
    const a = ((ring.from + (i % PER_RING) * ring.step) * Math.PI) / 180;
    const b = el('button', 'emo-btn emo-item');
    b.type = 'button';
    b.setAttribute('aria-label', e.name);
    b.title = `${i + 1} ${e.name}`; // PC: 마우스를 올리면 이름
    b.style.setProperty('--x', `${Math.round(ring.r * Math.cos(a))}px`);
    b.style.setProperty('--y', `${Math.round(-ring.r * Math.sin(a))}px`);
    b.style.setProperty('--i', String(i));
    b.append(iconEl(e), el('small', '', e.name), el('i', 'emo-key', String(i + 1)));
    b.addEventListener('click', () => { b.blur(); choose(e.id); }); // blur: 포커스가 남아 스페이스가 다시 눌리는 것 방지
    root.appendChild(b);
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

// 화면 위 단추·숫자·교환소 판. 글자는 최소로, 단추는 엄지로 누르기 쉽게 크게.
import './theme';
import './hud.css';
import { RULES } from '../../shared/rules';
import { ICONS } from './icons';
import type { GameState } from '../game/state';

export interface HudHandlers {
  onEmote(id: string): void;
  onFeed(): void;
  onCatView(): void;
  onBuy(kind: 'food' | 'churu'): void;
  onShopClose(): void;
  onAction(down: boolean): void; // 캐기·교환 큰 버튼(꾹 누르면 계속)
}
const EMOTES = [['hi', '안녕!'], ['love', '좋아'], ['sleepy', '졸려'], ['cheer', '최고!']] as const;

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '') => {
  const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e;
};

export function createHud(root: HTMLElement, hd: HudHandlers) {
  root.innerHTML = '';
  const top = h('div', 'hud-top');
  const pill = (icon: string) => { const p = h('div', 'pill', `<i>${icon}</i><span>0</span>`); top.appendChild(p); return p; };
  const pStone = pill(ICONS.stone), pFood = pill(ICONS.food), pChuru = pill(ICONS.churu);
  const pFeeds = h('div', 'pill feeds', '밥 0번'); top.appendChild(pFeeds);
  const hint = h('div', 'hint off');
  const edge = h('div', 'edge off', `<i>${ICONS.arrow}</i>`);
  root.append(top, hint, edge);

  function pop(el: HTMLElement) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); setTimeout(() => el.classList.remove('pop'), 160); }
  const btn = (cls: string, icon: string, label: string, fn: () => void) => {
    const b = h('button', 'btn ' + cls, `<i>${icon}</i><span>${label}</span>`);
    b.addEventListener('click', () => { pop(b); fn(); });
    return b;
  };

  const emotes = h('div', 'emotes');
  const bottom = h('div', 'hud-bottom');
  const emoteBtn = btn('', ICONS.heart, '감정', () => emotes.classList.toggle('open'));
  const feedBtn = btn('feed', ICONS.bowl, '밥 주기', () => { emotes.classList.remove('open'); hd.onFeed(); });
  const viewBtn = btn('', ICONS.cat, '고양이 보기', () => { emotes.classList.remove('open'); hd.onCatView(); });
  bottom.append(emoteBtn, feedBtn, viewBtn);

  for (const [id, label] of EMOTES) {
    const b = h('button', '', label);
    b.addEventListener('click', () => { emotes.classList.remove('open'); hd.onEmote(id); });
    emotes.appendChild(b);
  }

  // 교환소 판
  const sheet = h('div', 'sheet');
  sheet.innerHTML = `<h2><span>교환소</span><button class="x" aria-label="닫기">${ICONS.close}</button></h2><div class="cards"></div>`;
  const cards = sheet.querySelector('.cards')!;
  const own: Record<string, HTMLElement> = {}, buyBtn: Record<string, HTMLButtonElement> = {};
  for (const [kind, name, icon] of [['food', '밥', ICONS.food], ['churu', '츄르', ICONS.churu]] as const) {
    const c = h('div', 'card', `<i>${icon}</i><div class="nm">${name}</div><div class="pr"><i>${ICONS.stone}</i>${RULES.exchange[kind]}</div><div class="own"></div>`);
    const b = h('button', '', '+1');
    b.addEventListener('click', () => { pop(b); hd.onBuy(kind); });
    c.appendChild(b); cards.appendChild(c);
    own[kind] = c.querySelector('.own')!; buyBtn[kind] = b;
  }
  sheet.querySelector('.x')!.addEventListener('click', () => hd.onShopClose());
  const toastEl = h('div', 'toast');
  // 상황 행동 큰 버튼(바위 근처 '캐기', 교환소 근처 '교환') — 터치 기기에서만 보인다
  const act = h('button', 'act off', '<span></span>');
  const stopAct = () => { if (act.classList.contains('down')) { act.classList.remove('down'); hd.onAction(false); } };
  act.addEventListener('pointerdown', (e) => { e.preventDefault(); act.setPointerCapture(e.pointerId); act.classList.add('down'); hd.onAction(true); });
  act.addEventListener('pointerup', stopAct); act.addEventListener('pointercancel', stopAct);
  act.addEventListener('contextmenu', (e) => e.preventDefault());
  const help = h('div', 'deskhelp off', 'WASD 이동 · 드래그 시점 · F 캐기/교환/밥');
  root.append(bottom, emotes, sheet, toastEl, act, help);
  // 터치 기기: 큰 버튼·조이스틱 보이기 / 컴퓨터: 키 안내를 8초만
  const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  root.classList.toggle('touch', touch);
  window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') root.classList.add('touch'); }, { capture: true });
  if (!touch) { help.classList.remove('off'); setTimeout(() => help.classList.add('off'), 8000); }

  let toastT = 0, hasFood = false, inReach = false;
  const paintFeed = () => { feedBtn.classList.toggle('ready', hasFood && inReach); feedBtn.classList.toggle('dim', !(hasFood && inReach)); };
  const setNum = (p: HTMLElement, v: number) => {
    const s = p.querySelector('span')!;
    if (s.textContent !== String(v)) { s.textContent = String(v); p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); }
  };
  return {
    setState(s: Readonly<GameState>) {
      setNum(pStone, s.stones); setNum(pFood, s.food); setNum(pChuru, s.churu);
      pFeeds.textContent = `밥 ${s.feeds}번`;
      own.food.textContent = `가진 것 ${s.food}`; own.churu.textContent = `가진 것 ${s.churu}`;
      buyBtn.food.disabled = s.stones < RULES.exchange.food; buyBtn.churu.disabled = s.stones < RULES.exchange.churu;
      hasFood = s.food + s.churu > 0; paintFeed();
    },
    openShop() { sheet.classList.add('open'); emotes.classList.remove('open'); },
    closeShop() { sheet.classList.remove('open'); },
    isShopOpen: () => sheet.classList.contains('open'),
    setHint(html: string | null) { if (html) { hint.innerHTML = html; hint.classList.remove('off'); } else hint.classList.add('off'); },
    /** 가리키는 곳이 화면 밖일 때만 가장자리 화살표(x,y: 화면 좌표, rot: 라디안, 0 = 아래쪽 향함) */
    setEdge(pos: { x: number; y: number; rot: number } | null) {
      if (!pos) { edge.classList.add('off'); return; }
      edge.classList.remove('off'); edge.style.left = pos.x + 'px'; edge.style.top = pos.y + 'px';
      (edge.firstElementChild as HTMLElement).style.transform = `rotate(${pos.rot}rad)`;
    },
    floatText(x: number, y: number, text: string, cls = '') {
      const f = h('div', 'float ' + cls, text); f.style.left = x + 'px'; f.style.top = y + 'px';
      root.appendChild(f); setTimeout(() => f.remove(), 1700);
    },
    toast(text: string) { toastEl.textContent = text; toastEl.classList.add('show'); clearTimeout(toastT); toastT = window.setTimeout(() => toastEl.classList.remove('show'), 1800); },
    setCatViewActive(on: boolean) { viewBtn.classList.toggle('on', on); },
    /** 큰 버튼 글자(null 이면 숨김) */
    setAction(label: string | null) {
      if (label) { (act.firstElementChild as HTMLElement).textContent = label; act.classList.remove('off'); }
      else { act.classList.add('off'); stopAct(); }
    },
    /** 고양이 바로 앞이면 true → 밥 주기 단추가 노랗게 통통 */
    setFeedReach(v: boolean) { inReach = v; paintFeed(); },
    closeEmotes() { emotes.classList.remove('open'); },
  };
}
export type Hud = ReturnType<typeof createHud>;

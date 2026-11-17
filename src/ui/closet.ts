// 옷장 화면(콘솔 파티 게임 느낌): 위 털실 · 가운데 내 캐릭터가 돌며 입어 봄 · 칸(꼬리·귀·배지) · 큰 둥근 카드 · 아래 큰 [사기]/[입기].
// 카드를 누르면 바로 입어 본 모습(못 가진 것도 미리보기). 사면 바로 입고 기뻐함. 값은 rewardStore(지금은 이 브라우저에만 — TODO server 는 rewardStore.ts).
// 주소: game.html?closet=1 (closetBoot.ts) 또는 openCloset() 를 불러서.
import './theme';
import { CLOSET_CSS } from './closetCss';
import { rewardStore } from './rewardStore';
import { itemArt, yarnIcon, badgeChip } from './rewardArt';
import { uiSfx } from './soundBtn';
import { ITEMS, SLOTS, WEAR_SLOTS, itemOf, howText, SLOT_KO, STAT_KO, type ItemId, type Slot, type RewardState, type Lifetime } from '../../shared/reward';
import type { ClosetPreview } from './closetPreview';

const el = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', html = '') => { const e = document.createElement(t); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const LOCK = '<svg class="lk" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="12" rx="3" fill="#B3A28C" stroke="#4A2A14" stroke-width="2"/><path d="M8 10 V7 a4 4 0 0 1 8 0 V10" fill="none" stroke="#4A2A14" stroke-width="2.4"/></svg>';
const NONE = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="20" fill="none" stroke="#CDB28A" stroke-width="5" stroke-dasharray="6 7"/></svg>';

export interface ClosetOpts { /** 막 열린 물건(NEW 표시) */ fresh?: ItemId[]; /** 처음 고를 칸 */ slot?: Slot; /** 처음 골라 둘 물건(그 칸으로) */ pick?: ItemId }

let openNow: Promise<void> | null = null;
/** 옷장 열기. 닫히면 끝나는 Promise. 이미 열려 있으면 그것을 돌려줌 */
export function openCloset(o: ClosetOpts = {}): Promise<void> {
  return (openNow ??= run(o).finally(() => { openNow = null; }));
}

async function run(o: ClosetOpts): Promise<void> {
  if (!document.getElementById('cl-css')) { const s = el('style'); s.id = 'cl-css'; s.textContent = CLOSET_CSS; document.head.appendChild(s); }
  const sfx = uiSfx();
  const tap = () => { sfx.unlock(); sfx.uiTap(0.7); };
  const fresh = new Set(o.fresh ?? []);
  let st: RewardState = rewardStore.get();
  let slot: Slot = o.slot ?? 'tail';
  const pk = o.pick ? itemOf(o.pick) : o.fresh?.length ? itemOf(o.fresh[0]) : null; // 막 열린 것이 있으면 그것을 골라 둠
  if (pk) slot = pk.slot;
  let sel: ItemId | null = pk ? pk.id : st.equip[slot];

  const root = el('div', 'cl'); root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', '옷장');
  const top = el('div', 'cl-top');
  const title = el('div', 'cl-title', '옷장');
  const yarn = el('div', 'cl-yarn', `${yarnIcon(32)}<b>${st.yarn}</b>`); yarn.title = '털실';
  const yarnN = yarn.querySelector('b')!;
  const x = el('button', 'cl-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', '닫기');
  top.append(title, yarn, x);
  const body = el('div', 'cl-body');
  const stage = el('div', 'cl-stage');
  const hint = el('div', 'cl-hint', '끌어서 돌려 보기');
  const name = el('div', 'cl-name');
  stage.append(hint, name);
  const panel = el('div', 'cl-panel');
  const tabs = el('div', 'cl-tabs'), grid = el('div', 'cl-grid'), info = el('div', 'cl-info');
  const bar = el('div', 'cl-bar'), go = el('button', 'cl-go'); go.type = 'button'; bar.append(go);
  panel.append(tabs, grid, info, bar);
  body.append(stage, panel);
  root.append(top, body);
  document.body.appendChild(root);

  // 미리보기(3D 는 따로 받음 — 화면은 먼저 뜬다)
  let pv: ClosetPreview | null = null;
  const look = () => {
    const l = Object.fromEntries(WEAR_SLOTS.map((k) => [k, k === slot ? sel : st.equip[k]]));
    return l as unknown as import('../miner/cat2Cos').CosLook;
  };
  void import('./closetPreview').then((m) => m.createClosetPreview(stage, look())).then((p) => {
    if (!root.isConnected) { p.dispose(); return; }
    pv = p;
    if (sel && fresh.has(sel)) setTimeout(() => pv?.reveal(slot), 350); // 막 열린 꾸미기: 반짝 + 다가가기
  });
  // 카드 아이콘: 3D 꾸미기를 찍은 그림이 준비되면 손그림을 바꿈
  let thumbs = new Map<ItemId, string>();
  void import('./cosThumbs').then((m) => m.cosThumbs()).then((t) => { thumbs = t; if (root.isConnected && t.size) drawGrid(); });

  const owned = (id: ItemId) => st.owned.includes(id);
  const have = (k: keyof Lifetime) => st.life[k];

  function drawTabs() {
    tabs.innerHTML = '';
    for (const s of SLOTS) {
      const b = el('button', 'cl-tab' + (s === slot ? ' on' : ''), SLOT_KO[s]); b.type = 'button';
      if (ITEMS.some((i) => i.slot === s && fresh.has(i.id))) b.append(el('i', '', 'NEW'));
      b.onclick = () => { if (s === slot) return; tap(); slot = s; sel = st.equip[s]; drawAll(); pv?.set(look()); };
      tabs.append(b);
    }
  }
  function card(id: ItemId | null, i: number) {
    const it = id ? itemOf(id) : null;
    const it0 = id ? itemOf(id) : null, canBuy = !!it0 && it0.how.k === 'yarn' && !owned(it0.id) && st.yarn >= it0.how.price;
    const lock = !!id && !owned(id) && !canBuy, worn = st.equip[slot] === id;
    const c = el('button', 'cl-card' + (id === sel ? ' sel' : '') + (lock ? ' lock' : '') + (canBuy ? ' buy' : '') + (id ? '' : ' none')); c.type = 'button';
    c.style.animationDelay = `${i * 0.035}s`;
    const th = it && thumbs.get(it.id);
    c.innerHTML = (th ? `<img class="th" src="${th}" alt="">` : it ? itemArt(it.id, 52) : NONE) + `<span class="nm">${it ? it.name : '없음'}</span>`;
    if (it && !owned(it.id)) c.innerHTML += it.how.k === 'yarn' ? `<span class="hw">${yarnIcon(18)}${it.how.price}</span>` : `<span class="hw">${howText(it)}</span>` + (lock ? LOCK : '');
    else if (it) c.innerHTML += `<span class="hw">${worn ? '' : '가짐'}</span>`;
    if (worn) c.append(el('span', 'tag', '입는 중'));
    else if (id && fresh.has(id)) c.append(el('span', 'tag new', 'NEW!'));
    c.onclick = () => { tap(); sel = id; drawGrid(); drawAction(); pv?.set(look()); if (id) pv?.show(slot); };
    return c;
  }
  function drawGrid() {
    grid.innerHTML = '';
    const list = ITEMS.filter((i) => i.slot === slot).map((i) => i.id);
    const ids: (ItemId | null)[] = slot === 'badge' ? list : [null, ...list];
    ids.forEach((id, i) => grid.append(card(id, i)));
  }
  function drawName() {
    const b = slot === 'badge' && sel ? sel : st.equip.badge;
    name.innerHTML = `<span>나</span>${badgeChip(b, 18)}`;
  }
  function drawAction() {
    const it = sel ? itemOf(sel) : null, worn = st.equip[slot] === sel;
    go.className = 'cl-go'; go.disabled = false;
    info.innerHTML = it ? it.line : slot === 'badge' ? '' : `${SLOT_KO[slot]} 꾸미기 없이`;
    if (worn) { go.classList.add('on'); go.textContent = slot === 'badge' || sel ? '입는 중' : '아무것도 안 입음'; go.disabled = true; }
    else if (!it || owned(it.id)) go.textContent = it ? (slot === 'badge' ? '달기' : '입기') : '벗기';
    else if (it.how.k === 'yarn') {
      const need = it.how.price - st.yarn;
      if (need <= 0) go.innerHTML = `${yarnIcon(30)}${it.how.price} 털실로 사기`;
      else { go.classList.add('off'); go.disabled = true; go.innerHTML = `${yarnIcon(30)}털실 ${need} 더 모으면 돼요`; }
    } else {
      go.classList.add('off'); go.disabled = true;
      if (it.how.k === 'mile') { const h = have(it.how.stat as keyof Lifetime); go.textContent = `${STAT_KO[it.how.stat]} ${Math.min(h, it.how.at)} / ${it.how.at}`; }
      else go.textContent = '새 층이 열릴 때 받아요';
    }
    drawName();
  }
  function drawAll() { drawTabs(); drawGrid(); drawAction(); }
  function pop(text: string) { const p = el('div', 'cl-pop', text); stage.append(p); setTimeout(() => p.remove(), 1150); }
  function countTo(from: number, to: number) {
    const t0 = performance.now(), dur = 450;
    const step = () => { const k = Math.min(1, (performance.now() - t0) / dur); yarnN.textContent = String(Math.round(from + (to - from) * k)); if (k < 1) requestAnimationFrame(step); };
    step(); yarnN.classList.remove('bump'); void yarnN.offsetWidth; yarnN.classList.add('bump');
  }

  go.onclick = () => {
    if (go.disabled) return;
    const it = sel ? itemOf(sel) : null;
    if (it && !owned(it.id)) {
      const before = st.yarn;
      if (!rewardStore.buy(it.id)) return;
      st = rewardStore.get(); sfx.unlock(); sfx.upgrade(0.8); countTo(before, st.yarn); pop('새 꾸미기!');
      fresh.delete(it.id); drawAll(); pv?.set(look()); pv?.reveal(slot); return;
    } else {
      tap(); rewardStore.setEquip(slot, sel); st = rewardStore.get();
      if (sel) { sfx.poof(0.6); pop(slot === 'badge' ? '달았다!' : '입었다!'); }
    }
    fresh.delete(sel as ItemId);
    drawAll(); pv?.set(look()); if (sel) pv?.show(slot);
  };

  drawAll();
  return new Promise<void>((done) => {
    const close = () => { tap(); root.classList.add('out'); pv?.dispose(); setTimeout(() => { root.remove(); done(); }, 160); removeEventListener('keydown', key); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', key);
    x.onclick = close;
  });
}

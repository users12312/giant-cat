// 오르기 화면 글자(docs/오르기-설계.md): 위 = 멈춤 단추·털실 칩·소리 / 오른쪽 = 높이 막대(층 띠·내 최고·지금) / 가운데 = 층 도착 큰 글자·새 기록·
// 몸 털기 "!" 예고 / 아래 = 한 줄 안내 / 멈춤 창(계속·깃발에서 다시·처음부터·광장으로) / 귀끝 도착 카드(걸린 시간·털실·새 꾸미기).
import './theme';
import { yarnIcon, itemArt } from './rewardArt';
import { createSoundBtn } from './soundBtn';
import { itemOf, type ItemId } from '../../shared/reward';

const CSS = `
.cl-top{position:fixed;left:0;right:0;top:calc(10px + env(safe-area-inset-top));z-index:var(--gc-z-hud);display:flex;justify-content:space-between;align-items:center;padding:0 12px;pointer-events:none;font-family:var(--gc-font);color:var(--gc-ink)}
.cl-top>*{pointer-events:auto}
.cl-top .l,.cl-top .r{display:flex;gap:8px;align-items:center}
.cl-pill{display:flex;align-items:center;gap:6px;height:44px;padding:0 16px 0 6px;border-radius:999px;background:var(--gc-paper);box-shadow:0 4px 0 var(--gc-paper-lip);font-size:21px}
.cl-pill.pop{animation:cl-pop .45s var(--gc-ease-pop)}
.cl-ic{width:46px;height:46px;border-radius:50%;border:0;background:var(--gc-paper);box-shadow:0 4px 0 var(--gc-paper-lip);display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer}
.cl-ic svg{width:26px;height:26px}
.cl-top .snd{width:46px;height:46px;border-radius:50%;border:0;background:var(--gc-paper);box-shadow:0 4px 0 var(--gc-paper-lip);padding:10px}
.cl-top .snd span{display:none}
.cl-meter{position:fixed;right:calc(10px + env(safe-area-inset-right));top:calc(76px + env(safe-area-inset-top));bottom:calc(200px + env(safe-area-inset-bottom));width:58px;z-index:var(--gc-z-hud);pointer-events:none;font-family:var(--gc-font);color:var(--gc-ink)}
body.pc .cl-meter{bottom:110px}
.cl-meter .bar{position:absolute;right:8px;top:30px;bottom:6px;width:14px;border-radius:999px;background:rgba(255,246,227,.55);box-shadow:inset 0 0 0 2px rgba(74,42,20,.25);overflow:hidden}
.cl-meter .band{position:absolute;left:0;right:0}
.cl-meter .fill{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(0deg,#ffb84a,#ffe08a);border-radius:999px;transition:height .25s}
.cl-meter .me,.cl-meter .best{position:absolute;right:0;width:30px;height:0;transition:bottom .25s}
.cl-meter .me::after{content:"";position:absolute;right:2px;top:-9px;width:18px;height:18px;border-radius:50%;background:var(--gc-gold);border:3px solid var(--gc-ink);box-sizing:border-box}
.cl-meter .best::after{content:"최고";position:absolute;right:26px;top:-9px;font-size:11px;line-height:18px;padding:0 5px;border-radius:9px;background:var(--gc-paper);color:var(--gc-ink-sub);white-space:nowrap}
.cl-meter .best::before{content:"";position:absolute;right:4px;top:-1px;width:22px;height:2px;background:var(--gc-ink-sub)}
.cl-meter .num{position:absolute;right:0;top:0;font-size:21px;line-height:26px;white-space:nowrap;color:var(--gc-paper);-webkit-text-stroke:5px var(--gc-ink);paint-order:stroke fill}
.cl-meter .num small{font-size:14px}
.cl-meter .ly{position:absolute;right:26px;font-size:11px;line-height:14px;padding:0 5px;border-radius:7px;background:rgba(255,246,227,.85);color:var(--gc-ink-sub);white-space:nowrap;transform:translateY(50%)}
.cl-meter .ly.on{background:var(--gc-gold);color:var(--gc-ink)}
.cl-banner{position:fixed;left:0;right:0;top:22%;z-index:var(--gc-z-toast);text-align:center;pointer-events:none;font-family:var(--gc-font);opacity:0}
.cl-banner b{display:block;font-weight:400;font-size:40px;line-height:1.1;color:var(--gc-gold);-webkit-text-stroke:8px var(--gc-ink);paint-order:stroke fill;text-shadow:0 5px 0 rgba(74,42,20,.3);word-break:keep-all;padding:0 16px}
.cl-banner span{display:inline-block;margin-top:10px;padding:6px 14px;border-radius:999px;background:var(--gc-paper);border:3px solid var(--gc-ink);font-size:17px;color:var(--gc-ink)}
.cl-banner.show{animation:cl-ban 2.6s ease forwards}
.cl-banner.rec b{color:#FF8FB1}
@keyframes cl-ban{0%{opacity:0;transform:scale(.6)}12%{opacity:1;transform:scale(1.08)}20%{transform:scale(1)}80%{opacity:1}100%{opacity:0;transform:translateY(-20px)}}
@keyframes cl-pop{40%{transform:scale(1.2)}}
.cl-tip{position:fixed;left:50%;top:calc(116px + env(safe-area-inset-top));transform:translateX(-50%);z-index:var(--gc-z-hud);max-width:min(280px,66vw);padding:8px 16px;border-radius:999px;background:var(--gc-paper);border:3px solid var(--gc-ink);
  font:400 16px/1.25 var(--gc-font);color:var(--gc-ink);text-align:center;word-break:keep-all;pointer-events:none;transition:opacity .3s;opacity:0}
.cl-tip.on{opacity:1}
body.pc .cl-tip{top:84px}
.cl-warn{position:fixed;left:0;top:0;z-index:var(--gc-z-toast);pointer-events:none;font-family:var(--gc-font);display:none;transform:translate(-50%,-100%)}
.cl-warn.on{display:block;animation:cl-shk .18s linear infinite alternate}
.cl-warn i{display:block;width:64px;height:64px;margin:0 auto;border-radius:50%;background:#FF8FB1;border:4px solid var(--gc-ink);font-style:normal;font-size:46px;line-height:56px;text-align:center;color:var(--gc-paper);-webkit-text-stroke:5px var(--gc-ink);paint-order:stroke fill}
.cl-warn span{display:block;margin-top:6px;padding:4px 12px;border-radius:999px;background:var(--gc-paper);border:3px solid var(--gc-ink);font-size:16px;color:var(--gc-ink);white-space:nowrap}
@keyframes cl-shk{to{transform:translate(-50%,-100%) rotate(6deg)}}
.cl-flash{position:fixed;inset:0;z-index:var(--gc-z-sheet);background:#fff8ec;opacity:0;pointer-events:none}
.cl-flash.go{animation:cl-fl .7s ease}
@keyframes cl-fl{0%{opacity:0}35%{opacity:.85}100%{opacity:0}}
.cl-float{position:fixed;z-index:var(--gc-z-toast);pointer-events:none;font:400 22px var(--gc-font);color:var(--gc-gold);-webkit-text-stroke:5px var(--gc-ink);paint-order:stroke fill;transform:translate(-50%,-50%);animation:cl-flt 1.4s ease-out forwards;white-space:nowrap}
@keyframes cl-flt{to{transform:translate(-50%,-160%);opacity:0}}
.cl-modal{position:fixed;inset:0;z-index:var(--gc-z-modal);background:var(--gc-scrim);display:none;align-items:center;justify-content:center;font-family:var(--gc-font);color:var(--gc-ink)}
.cl-modal.on{display:flex;pointer-events:auto}
.cl-card{width:min(320px,86vw);background:var(--gc-paper);border-radius:26px;padding:20px 18px 18px;box-shadow:0 6px 0 var(--gc-paper-lip);text-align:center;animation:cl-pop .4s var(--gc-ease-pop)}
.cl-card h2{margin:0 0 6px;font-weight:400;font-size:28px}
.cl-card p{margin:4px 0 12px;font-size:16px;color:var(--gc-ink-sub);word-break:keep-all}
.cl-card .row{display:flex;justify-content:center;gap:10px;margin:6px 0 12px;font-size:18px}
.cl-card .row div{flex:1;padding:8px 4px;border-radius:14px;background:var(--gc-paper-2)}
.cl-card .row small{display:block;font-size:13px;color:var(--gc-ink-sub)}
.cl-card .item{display:flex;align-items:center;gap:10px;justify-content:center;margin:0 0 12px;padding:8px;border-radius:16px;background:#fff1c9;font-size:17px}
.cl-card button{display:block;width:100%;margin-top:10px;height:52px;border-radius:16px;border:0;font:400 20px var(--gc-font);color:var(--gc-ink);background:var(--gc-paper-2);box-shadow:0 4px 0 var(--gc-paper-lip);cursor:pointer}
.cl-card button.main{background:var(--gc-gold);box-shadow:0 4px 0 var(--gc-gold-lip)}
.cl-snack{padding:0 14px 0 4px}
.cl-snack svg{width:36px;height:36px}
.cl-snack.full span{color:#d9534f}
.cl-snack.pop{animation:cl-pop .45s var(--gc-ease-pop)}
.cl-skip{position:fixed;left:50%;bottom:calc(26px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:var(--gc-z-hud);padding:6px 14px;border-radius:999px;background:rgba(255,246,227,.82);font:400 15px var(--gc-font);color:var(--gc-ink-sub);pointer-events:none;opacity:0;transition:opacity .4s}
.cl-skip.on{opacity:1}
.cl-float.plus{color:#fff;-webkit-text-stroke:6px var(--gc-ink);font-size:26px;filter:drop-shadow(0 3px 0 rgba(74,42,20,.45))}
.cl-float.big{font-size:30px;color:var(--gc-ink);-webkit-text-stroke:0;padding:6px 18px 8px;border-radius:999px;background:var(--gc-paper);border:4px solid var(--gc-ink);box-shadow:0 5px 0 rgba(74,42,20,.35);animation:cl-big 2.2s var(--gc-ease-pop) forwards}
.cl-float.big b{font-weight:400;color:#e2557a}
@keyframes cl-big{0%{transform:translate(-50%,-50%) scale(.4);opacity:0}14%{transform:translate(-50%,-50%) scale(1.12);opacity:1}24%{transform:translate(-50%,-50%) scale(1)}80%{opacity:1;transform:translate(-50%,-60%)}100%{opacity:0;transform:translate(-50%,-90%)}}
.cl-dip{position:fixed;inset:0;z-index:var(--gc-z-sheet);background:#2a1a12;opacity:0;pointer-events:none}
.cl-dip.go{animation:cl-dp .7s ease-in-out}
@keyframes cl-dp{0%{opacity:0}36%{opacity:.6}100%{opacity:0}}
.cl-card .fat{margin:2px 0 12px;font-size:14px;color:var(--gc-ink-sub)}
.cl-card .fat i{display:block;height:12px;margin-top:5px;border-radius:999px;background:var(--gc-paper-2);overflow:hidden}
.cl-card .fat b{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#ffb84a,#ff8fb1);transition:width 1s var(--gc-ease-pop)}
.clean .cl-top,.clean .cl-meter,.clean .cl-tip{display:none!important}
body.pc .cl-top,body.pc .cl-meter{zoom:var(--gc-zoom,1)}
@media (prefers-reduced-motion:reduce){.cl-banner.show,.cl-warn.on,.cl-card{animation-duration:.01s}}
`;
const PAUSE = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="8" y="7" width="6" height="18" rx="2.5" fill="#4A2A14"/><rect x="18" y="7" width="6" height="18" rx="2.5" fill="#4A2A14"/></svg>';
const LAYER_COL = ['#bfe3f2', '#ffd9a8', '#ffc0b0', '#c9a7e8', '#5d4fa8'];
/** 간식(발바닥 쿠키) 그림 */
const SNACK = '<svg viewBox="0 0 36 36" aria-hidden="true"><ellipse cx="18" cy="20" rx="14" ry="11" fill="#d08d45"/><ellipse cx="18" cy="18" rx="13" ry="10" fill="#f7c97c"/><ellipse cx="18" cy="21" rx="4.6" ry="3.6" fill="#ff9fb0"/><circle cx="11.5" cy="16" r="2" fill="#ff9fb0"/><circle cx="15.5" cy="13" r="2" fill="#ff9fb0"/><circle cx="20.5" cy="13" r="2" fill="#ff9fb0"/><circle cx="24.5" cy="16" r="2" fill="#ff9fb0"/></svg>';

export type MenuAct = 'pause' | 'resume' | 'flag' | 'restart' | 'hub' | 'again';
export interface TopInfo { time: number; first: boolean; yarn: number; items: ItemId[]; best: number }
/** 배달 결과: 먹인 간식 수 · 자람 합 · 이번 판 털실 · 통통함 0~1(먹기 전 → 뒤) · 걸린 초(0 = 숨김: 시험 주소로 중간에서 시작했을 때) */
export interface FeedInfo { count: number; grow: number; yarn: number; fat0: number; fat1: number; time: number }

export function createClimbHud(hudEl: HTMLElement, ui: HTMLElement, o: { top: number; layers: readonly { name: string; from: number }[]; onMenu: (a: MenuAct) => void; fromHub: boolean }) {
  if (!document.getElementById('cl-hud-css')) { const s = document.createElement('style'); s.id = 'cl-hud-css'; s.textContent = CSS; document.head.appendChild(s); }
  const el = (cls: string, html = '', parent: HTMLElement = ui) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; parent.appendChild(d); return d; };
  // 위 줄
  const top = el('cl-top', '', hudEl);
  const left = el('l', '', top), right = el('r', '', top);
  const pauseBtn = document.createElement('button'); pauseBtn.className = 'cl-ic'; pauseBtn.innerHTML = PAUSE; pauseBtn.setAttribute('aria-label', '멈춤'); pauseBtn.title = '멈춤 (Esc)'; left.appendChild(pauseBtn);
  const yarn = el('cl-pill', `${yarnIcon(32)}<span>0</span>`, left);
  const snack = el('cl-pill cl-snack', `${SNACK}<span>0</span>`, left);
  snack.setAttribute('aria-label', '등에 진 간식');
  const skip = el('cl-skip', '누르면 넘어가요');
  right.appendChild(createSoundBtn());
  // 높이 막대
  const meter = el('cl-meter', '<div class="num">0<small>m</small></div><div class="bar"></div>');
  const bar = meter.querySelector('.bar') as HTMLElement;
  o.layers.forEach((l, i) => {
    const b = document.createElement('div'); b.className = 'band';
    const to = i + 1 < o.layers.length ? o.layers[i + 1].from : o.top;
    b.style.cssText = `bottom:${(l.from / o.top) * 100}%;height:${((to - l.from) / o.top) * 100}%;background:${LAYER_COL[i]};opacity:.55`;
    bar.appendChild(b);
  });
  const fill = document.createElement('div'); fill.className = 'fill'; bar.appendChild(fill);
  const lys = o.layers.map((l, i) => { const d = el('ly', `${i + 1}층`, meter); d.style.bottom = `calc(6px + ${(l.from / o.top)} * (100% - 36px))`; return d; });
  const meMk = el('me', '', meter), bestMk = el('best', '', meter);
  const num = meter.querySelector('.num') as HTMLElement;
  const banner = el('cl-banner', '<b></b><span></span>');
  const tip = el('cl-tip');
  const warn = el('cl-warn', '<i>!</i><span>몸을 털어요 · 꼭 잡기!</span>');
  const flash = el('cl-flash');
  const dip = el('cl-dip');
  // 멈춤 창 · 도착 카드
  const modal = el('cl-modal');
  const card = el('cl-card', '', modal);
  pauseBtn.onclick = () => { pauseBtn.blur(); o.onMenu(modal.classList.contains('on') ? 'resume' : 'pause'); };
  const btn = (label: string, act: MenuAct, main = false) => { const b = document.createElement('button'); b.textContent = label; if (main) b.className = 'main'; b.onclick = () => o.onMenu(act); return b; };
  let lastNum = '';
  const y01 = (h: number) => `calc(6px + ${Math.max(0, Math.min(1, h / o.top))} * (100% - 36px))`;
  return {
    pauseBtn,
    /** 등에 진 간식 수(n/max). pop = 통 튀기 */
    setSnacks(n: number, max: number, pop = false) {
      snack.querySelector('span')!.textContent = `${n}/${max}`; snack.classList.toggle('full', n >= max);
      if (pop) { snack.classList.remove('pop'); void snack.offsetWidth; snack.classList.add('pop'); }
    },
    showSkip(on: boolean) { skip.classList.toggle('on', on); },
    setYarn(n: number, pop = false) { yarn.querySelector('span')!.textContent = String(n); if (pop) { yarn.classList.remove('pop'); void yarn.offsetWidth; yarn.classList.add('pop'); } },
    setHeight(h: number, best: number, layer: number) {
      const t = `${Math.max(0, Math.floor(h))}<small>m</small>`;
      if (t !== lastNum) { num.innerHTML = t; lastNum = t; }
      fill.style.height = `${Math.max(0, Math.min(1, h / o.top)) * 100}%`;
      meMk.style.bottom = y01(h); bestMk.style.bottom = y01(best); bestMk.style.display = best > 1 ? '' : 'none';
      lys.forEach((d, i) => d.classList.toggle('on', i + 1 === layer));
    },
    banner(title: string, sub = '', rec = false) {
      banner.querySelector('b')!.textContent = title;
      const s = banner.querySelector('span') as HTMLElement; s.textContent = sub; s.style.display = sub ? '' : 'none';
      banner.classList.toggle('rec', rec); banner.classList.remove('show'); void banner.offsetWidth; banner.classList.add('show');
    },
    tip(text: string | null) { if (text) tip.textContent = text; tip.classList.toggle('on', !!text); },
    /** 몸 털기 예고·털기 중: 화면 위 가운데 "!" + 한 줄 */
    warn(on: boolean, label?: string) {
      warn.classList.toggle('on', on);
      if (on) { warn.style.left = '50%'; warn.style.top = `calc(${Math.round(innerHeight * 0.36)}px + env(safe-area-inset-top))`; }
      if (label && warn.querySelector('span')!.textContent !== label) warn.querySelector('span')!.textContent = label;
    },
    flash() { flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go'); },
    /** 장면 넘어갈 때: 짧게 어둡게 → 밝게(0.7초, 가장 어두울 때 0.25초) */
    dip() { dip.classList.remove('go'); void dip.offsetWidth; dip.classList.add('go'); },
    /** 떠오르는 글자. style: 'plus' = 흰 글자 진한 테(+1) · 'big' = 종이 띠 안 진한 글자(자람 +N, 뒤 숫자 강조) */
    float(text: string, p: { x: number; y: number }, style: '' | 'plus' | 'big' = '') {
      const d = el(style ? `cl-float ${style}` : 'cl-float', '');
      if (style === 'big') { const m = /^(.*?)(\+\d+)$/.exec(text); d.innerHTML = ''; d.append(m ? m[1] : text); if (m) { const b = document.createElement('b'); b.textContent = m[2]; d.append(b); } } else d.textContent = text;
      d.style.left = `${p.x}px`; d.style.top = `${p.y}px`; setTimeout(() => d.remove(), style === 'big' ? 2300 : 1500);
    },
    isOpen: () => modal.classList.contains('on'),
    openPause(hasFlag: boolean) {
      card.innerHTML = '<h2>잠깐 쉬기</h2><p>고양이도 같이 숨을 고르고 있어요</p>';
      card.append(btn('계속 오르기', 'resume', true));
      if (hasFlag) card.append(btn('깃발에서 다시', 'flag'));
      card.append(btn('처음부터', 'restart'), btn(o.fromHub ? '광장으로' : '광장 가 보기', 'hub'));
      modal.classList.add('on');
    },
    openTop(t: TopInfo) {
      const mm = Math.floor(t.time / 60), ss = Math.floor(t.time % 60);
      card.innerHTML = `<h2>귀끝 도착!</h2><p>${t.first ? '처음으로 고양이 꼭대기에 올랐어요' : '또 꼭대기에 올랐어요'}</p>
        <div class="row"><div><small>걸린 시간</small>${mm}분 ${ss}초</div><div><small>털실</small>+${t.yarn}</div></div>`;
      for (const id of t.items) { const it = itemOf(id); if (it) { const d = document.createElement('div'); d.className = 'item'; d.innerHTML = `${itemArt(id, 44)}<span>새 꾸미기: ${it.name}</span>`; card.append(d); } }
      card.append(btn('다시 오르기', 'restart', true), btn('광장으로', 'hub'));
      modal.classList.add('on');
    },
    /** 배달 결과 카드: [한 번 더 배달] · [광장으로] */
    openFeed(f: FeedInfo) {
      const mm = Math.floor(f.time / 60), ss = Math.floor(f.time % 60);
      card.innerHTML = `<h2>냠냠, 배달 완료!</h2><p>간식 ${f.count}개를 먹였어요. 고양이가 조금 통통해졌어요</p>
        <div class="row"><div><small>자람</small>+${f.grow}</div>${f.time > 0 ? `<div><small>걸린 시간</small>${mm}분 ${ss}초</div>` : ''}${f.yarn > 0 ? `<div><small>털실</small>+${f.yarn}</div>` : ''}</div>
        <div class="fat">통통함<i><b style="width:${Math.round(f.fat0 * 100)}%"></b></i></div>`;
      card.append(btn('한 번 더 배달', 'again', true), btn('광장으로', 'hub'));
      modal.classList.add('on');
      const bar = card.querySelector('.fat b') as HTMLElement;
      requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = `${Math.round(Math.min(1, f.fat1) * 100)}%`; }));
    },
    close() { modal.classList.remove('on'); },
  };
}
export type ClimbHud = ReturnType<typeof createClimbHud>;

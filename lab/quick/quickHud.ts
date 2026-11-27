// 빠른 판 화면 글자(판 도중): 위 가운데 생선 동전 수 + 남은 시간 · 무대 이름 · 연쇄 ×2·×3 · 물건 자리에서 튀어나오는 +N 동전 · 잡힘 -5초 · 첫 판 한 줄 안내.
// 글꼴 주아 하나(@fontsource, 크림·주황·갈색). 이야기 판 글자(말썽 게이지·할 일 카드)는 body.quick 일 때 숨김(아래 CSS).
import '@fontsource/jua/korean-400.css';
import '@fontsource/jua/latin-400.css';
import * as THREE from 'three';

export const FONT = `'Jua','Malgun Gothic','Apple SD Gothic Neo',sans-serif`;
/** 생선 동전(금빛 동그라미 + 크림 생선) */
export const COIN = (s = 26) => `<svg class="qk-coin" viewBox="0 0 32 32" width="${s}" height="${s}" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#c9692a"/><circle cx="16" cy="15" r="13.4" fill="#f6c453"/>` +
  `<circle cx="16" cy="15" r="10.6" fill="none" stroke="#e8a531" stroke-width="1.4"/><path d="M8.6 15.2c2.6-3.6 7.6-4.4 11.2-1.4l3.4-2.4v8l-3.4-2.4c-3.6 3-8.6 2.2-11.2-1.8z" fill="#fff4de"/><circle cx="12.2" cy="14.6" r="1.1" fill="#7a4a22"/></svg>`;
const CSS = `
body.quick .hr-top,body.quick .hr-hint,body.quick .hr-pop,body.quick .hm-list,body.quick .hr-card,body.quick .hr-fade,body.quick .ht-tip,
body.quick .mk-top,body.quick .mk-hint,body.quick .mk-name,body.quick .mk-todo,body.quick .mk-pop,body.quick .mk-card,body.quick .mk-dim,body.quick .bc-top,body.quick .bc-go{display:none!important}
.qk-hud{position:fixed;left:50%;top:calc(10px + env(safe-area-inset-top));transform:translateX(-50%);z-index:24;display:flex;align-items:center;gap:10px;pointer-events:none;font-family:${FONT}}
.qk-pill{display:flex;align-items:center;gap:6px;background:rgba(255,248,236,.92);border-radius:999px;padding:5px 14px 5px 6px;box-shadow:0 3px 12px rgba(60,40,20,.18);color:#4a2f17}
.qk-num{font-size:26px;line-height:1;min-width:2.2ch;font-variant-numeric:tabular-nums}
.qk-pill.bump{animation:qk-bump .28s}
@keyframes qk-bump{40%{transform:scale(1.12)}}
.qk-time{display:flex;flex-direction:column;align-items:center;background:#4a2f17;color:#fff4de;border-radius:18px;padding:4px 12px 5px;box-shadow:0 3px 12px rgba(60,40,20,.25)}
.qk-time b{font-weight:400;font-size:24px;line-height:1;font-variant-numeric:tabular-nums}
.qk-time i{font-style:normal;font-size:11px;color:#f6c453;line-height:1.2;white-space:nowrap}
.qk-time.low{background:#c8443a;animation:qk-bump .5s infinite}
.qk-chain{position:fixed;left:50%;top:calc(66px + env(safe-area-inset-top));transform:translateX(-50%);z-index:24;font:400 34px/1 ${FONT};color:#f08a3c;
  -webkit-text-stroke:6px #fff8ee;paint-order:stroke fill;pointer-events:none;opacity:0;transition:opacity .25s;white-space:nowrap}
.qk-chain small{font-size:16px;color:#8b6f55;margin-left:4px}
.qk-chain.on{opacity:1}.qk-chain.pop{animation:qk-chain .45s cubic-bezier(.3,1.6,.5,1)}
@keyframes qk-chain{0%{transform:translateX(-50%) scale(.5)}100%{transform:translateX(-50%) scale(1)}}
.qk-fly{position:fixed;left:0;top:0;z-index:23;display:flex;align-items:center;gap:2px;font:400 22px/1 ${FONT};color:#f6a531;-webkit-text-stroke:5px #fff8ee;paint-order:stroke fill;
  pointer-events:none;opacity:0;white-space:nowrap}
.qk-fly.on{animation:qk-fly .9s ease-out forwards}
.qk-fly.big{font-size:30px;color:#f08a3c}
@keyframes qk-fly{0%{opacity:0;transform:translate(-50%,-30%) scale(.5)}18%{opacity:1;transform:translate(-50%,-90%) scale(1.15)}70%{opacity:1}100%{opacity:0;transform:translate(-50%,-190%) scale(1)}}
.qk-minus{position:fixed;left:50%;top:calc(70px + env(safe-area-inset-top));transform:translateX(-50%);z-index:25;font:400 30px/1 ${FONT};color:#c8443a;-webkit-text-stroke:6px #fff8ee;paint-order:stroke fill;pointer-events:none;opacity:0}
.qk-minus.on{animation:qk-fly .9s ease-out forwards}
.qk-tip{position:fixed;left:50%;bottom:calc(24% + env(safe-area-inset-bottom));transform:translate(-50%,8px);z-index:24;background:rgba(255,248,236,.95);color:#4a2f17;border-radius:999px;
  padding:9px 18px;font:400 18px/1.3 ${FONT};box-shadow:0 4px 16px rgba(60,40,20,.22);pointer-events:none;opacity:0;transition:opacity .4s,transform .4s;white-space:nowrap}
.qk-tip b{color:#f08a3c;font-weight:400}.qk-tip.on{opacity:1;transform:translate(-50%,0)}
.qk-go{position:fixed;left:50%;top:38%;transform:translate(-50%,-50%);z-index:25;font:400 64px/1 ${FONT};color:#fff4de;-webkit-text-stroke:9px #5a3417;paint-order:stroke fill;
  text-shadow:0 6px 0 rgba(240,138,60,.9);pointer-events:none;opacity:0;white-space:nowrap}
.qk-go.on{animation:qk-go 1.1s ease-out forwards}
@keyframes qk-go{0%{opacity:0;transform:translate(-50%,-50%) scale(.4)}20%{opacity:1;transform:translate(-50%,-50%) scale(1.1)}35%{transform:translate(-50%,-50%) scale(1)}75%{opacity:1}100%{opacity:0;transform:translate(-50%,-60%) scale(1)}}
body.clean .qk-hud,body.clean .qk-chain,body.clean .qk-tip{display:none}
`;
const STAGE_NAME = { house: '거실', market: '시장', bigcat: '빅캣' } as const;

export function createQuickHud(camera: THREE.Camera, canvas: HTMLCanvasElement) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const hud = document.createElement('div'); hud.className = 'qk-hud';
  hud.innerHTML = `<div class="qk-pill">${COIN(30)}<span class="qk-num">0</span></div><div class="qk-time"><b>1:00</b><i></i></div>`;
  const chain = document.createElement('div'); chain.className = 'qk-chain';
  const minus = document.createElement('div'); minus.className = 'qk-minus'; minus.textContent = '-5초';
  const tip = document.createElement('div'); tip.className = 'qk-tip';
  const go = document.createElement('div'); go.className = 'qk-go';
  const flies = Array.from({ length: 10 }, () => { const d = document.createElement('div'); d.className = 'qk-fly'; return d; });
  document.body.append(hud, chain, minus, tip, go, ...flies);
  const pill = hud.querySelector('.qk-pill') as HTMLElement, num = hud.querySelector('.qk-num') as HTMLElement;
  const time = hud.querySelector('.qk-time') as HTMLElement, timeB = time.querySelector('b') as HTMLElement, timeI = time.querySelector('i') as HTMLElement;
  let fi = 0, lastSec = -1, lastMult = 1;
  const v = new THREE.Vector3();
  const replay = (el: HTMLElement, cls: string) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  return {
    stage(kind: keyof typeof STAGE_NAME, name: string) { timeI.textContent = kind === 'house' ? `${STAGE_NAME[kind]} · ${name}` : STAGE_NAME[kind]; },
    coins(n: number, bump = true) { num.textContent = String(n); if (bump) replay(pill, 'bump'); },
    time(left: number) {
      const s = Math.ceil(Math.max(0, left));
      if (s === lastSec) return;
      lastSec = s;
      timeB.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      time.classList.toggle('low', s <= 10);
    },
    /** 연쇄 배수 글씨(×1 이면 숨김) */
    chain(mult: number, count: number) {
      if (mult <= 1) { chain.classList.remove('on'); lastMult = 1; return; }
      chain.innerHTML = `×${mult}<small>연쇄 ${count}</small>`;
      chain.classList.add('on');
      if (mult !== lastMult) replay(chain, 'pop');
      lastMult = mult;
    },
    /** 물건 자리(세상 좌표)에서 +N 동전이 튀어나옴(화면 밖이면 화면 가운데 조금 위) */
    fly(n: number, at?: THREE.Vector3 | null) {
      const el = flies[fi++ % flies.length], r = canvas.getBoundingClientRect();
      let x = r.width / 2, y = r.height * 0.42;
      if (at) {
        v.copy(at).project(camera);
        if (v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1) { x = (v.x + 1) / 2 * r.width; y = (1 - v.y) / 2 * r.height; }
      }
      el.style.left = `${Math.min(r.width - 40, Math.max(40, x))}px`; el.style.top = `${Math.max(90, y)}px`;
      el.innerHTML = `+${n}${COIN(n >= 10 ? 26 : 20)}`;
      el.classList.toggle('big', n >= 10);
      replay(el, 'on');
    },
    minus(sec: number) { minus.textContent = `-${sec}초`; replay(minus, 'on'); },
    tip(html: string | null) { if (html) { tip.innerHTML = html; tip.classList.add('on'); } else tip.classList.remove('on'); },
    go(text: string) { go.textContent = text; replay(go, 'on'); },
    show(on: boolean) { for (const e of [hud, chain, tip]) e.style.display = on ? '' : 'none'; },
  };
}
export type QuickHud = ReturnType<typeof createQuickHud>;

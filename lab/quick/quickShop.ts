// 강화소(정산 뒤): 받침대 고양이(quickStage, 놀이 장면 대신 그림) 위에 강화 판 — 능력 셋(앞발 힘·쿵 범위·몸 크기) 탭 · 지금 → 다음 효과 ·
// 도전 강화(값 1배, 확률 숫자 늘 보임) · 집중 게이지(실패마다 +5%p) · 안전 강화(값 2배, 100%) · +11부터 실패하면 한 단계 떨어짐(설정) · [바로 한 판].
// 두근 1초 → 성공(반짝·통) / 실패(재채기·시무룩). 동전은 게임 안 생선 동전만. 숫자 shared/rules/quick.ts · 셈 quickSave.ts
import { RULES } from '../../shared/rules';
import { COIN, FONT } from './quickHud';
import { quickSfx } from './quickSfx';
import { load, upgrade, costOf, safeCostOf, chanceOf, dropsAt, pawPushOf, shockOf, houseScaleOf, stageOfSize, heavierOf, type Ability } from './quickSave';
import type { QuickStageView } from './quickStage';

const QR = RULES.quick;
const NAME: Record<Ability, string> = { paw: '앞발 힘', shock: '쿵 범위', size: '몸 크기' };
const ICON: Record<Ability, string> = {
  paw: '<svg viewBox="0 0 32 32" width="30" height="30"><ellipse cx="16" cy="20" rx="7.5" ry="6.5" fill="#f08a3c"/><circle cx="8.5" cy="11.5" r="3.2" fill="#f08a3c"/><circle cx="13.5" cy="7.5" r="3.2" fill="#f08a3c"/><circle cx="19" cy="7.5" r="3.2" fill="#f08a3c"/><circle cx="24" cy="11.5" r="3.2" fill="#f08a3c"/></svg>',
  shock: '<svg viewBox="0 0 32 32" width="30" height="30"><ellipse cx="16" cy="22" rx="13" ry="5" fill="none" stroke="#f6c453" stroke-width="2.4"/><ellipse cx="16" cy="22" rx="8" ry="3" fill="none" stroke="#f08a3c" stroke-width="2.4"/><path d="M16 4v12M11 10l5 6 5-6" stroke="#c9692a" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  size: '<svg viewBox="0 0 32 32" width="30" height="30"><path d="M6 28c0-8 4-13 10-13s10 5 10 13z" fill="#f08a3c"/><path d="M9.5 17l1.5-7 4.5 5M22.5 17l-1.5-7-4.5 5" fill="#f08a3c"/><path d="M27 4l-5 5M27 4h-5M27 4v5" stroke="#c9692a" stroke-width="2.4" stroke-linecap="round"/></svg>',
};
const CSS = `
.qp{position:fixed;inset:0;z-index:50;pointer-events:none;font-family:${FONT};color:#4a2f17;opacity:0;transition:opacity .35s}
.qp.on{opacity:1}
.qp button{font-family:${FONT};cursor:pointer;-webkit-tap-highlight-color:transparent}
.qp-top{position:absolute;left:0;right:0;top:calc(10px + env(safe-area-inset-top));display:flex;justify-content:center;align-items:center;gap:10px;pointer-events:none}
.qp-coins{display:flex;align-items:center;gap:6px;background:rgba(255,248,236,.95);border-radius:999px;padding:5px 16px 5px 6px;font-size:28px;box-shadow:0 3px 12px rgba(60,40,20,.18);font-variant-numeric:tabular-nums}
.qp-coins.spend{animation:qp-shake .3s}
@keyframes qp-shake{30%{transform:translateX(-4px)}60%{transform:translateX(4px)}}
.qp-home{position:absolute;left:calc(12px + env(safe-area-inset-left));top:calc(12px + env(safe-area-inset-top));pointer-events:auto;font-size:15px;padding:8px 14px;border-radius:999px;border:0;background:rgba(255,248,236,.85);color:#5a3417;box-shadow:0 2px 8px rgba(60,40,20,.15)}
.qp-msg{position:absolute;left:50%;top:calc(13% + env(safe-area-inset-top));transform:translate(-50%,-50%) scale(.6);font-size:40px;white-space:nowrap;-webkit-text-stroke:7px #fff8ee;paint-order:stroke fill;opacity:0;pointer-events:none}
.qp-msg.on{animation:qp-msg 1.6s ease-out forwards}
.qp-msg.ok{color:#f08a3c}.qp-msg.no{color:#8b6f55}.qp-msg.beat{color:#c8443a;font-size:30px}
@keyframes qp-msg{0%{opacity:0;transform:translate(-50%,-50%) scale(.5)}15%{opacity:1;transform:translate(-50%,-50%) scale(1.15)}30%{transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-70%)}}
.qp-panel{position:absolute;left:0;right:0;bottom:0;pointer-events:auto;background:#fff8ee;border-radius:26px 26px 0 0;padding:14px 16px calc(14px + env(safe-area-inset-bottom));box-shadow:0 -8px 30px rgba(40,20,10,.22)}
@media (min-aspect-ratio:1/1){.qp-panel{left:auto;right:calc(32px + env(safe-area-inset-right));top:50%;bottom:auto;transform:translateY(-50%);width:440px;border-radius:30px;padding:22px 24px}.qp-msg{left:calc((100% - 470px)/2);top:20%}}
body.qk-shop .cp-hint,body.qk-shop .cp-btns{display:none}
.qp-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.qp-tab{display:flex;flex-direction:column;align-items:center;gap:1px;padding:7px 0 6px;border-radius:16px;border:3px solid transparent;background:#f3e6d2;color:#5a3417;font-size:15px;line-height:1.15}
.qp-tab b{font-weight:400;font-size:19px;color:#c9692a}
.qp-tab.on{background:#fff;border-color:#f08a3c;box-shadow:0 3px 0 #f2c79a}
.qp-body{margin-top:12px}
.qp-lv{display:flex;align-items:baseline;justify-content:center;gap:10px;font-size:34px;line-height:1}
.qp-lv i{font-style:normal;font-size:22px;color:#b9a088}.qp-lv em{font-style:normal;color:#f08a3c}
.qp-eff{text-align:center;font-size:16px;color:#7a5a3e;margin:6px 0 2px;min-height:20px;word-break:keep-all}
.qp-ladder{position:relative;height:32px;margin:8px 22px 2px}
.qp-ladder s{position:absolute;left:0;right:0;top:9px;height:8px;border-radius:999px;background:#f1e4d2}
.qp-ladder u{position:absolute;left:0;top:9px;height:8px;border-radius:999px;background:linear-gradient(90deg,#f6c453,#f08a3c);text-decoration:none}
.qp-ladder span{position:absolute;top:0;transform:translateX(-50%);font-size:12px;color:#8b6f55;white-space:nowrap;padding-top:18px}
.qp-ladder span::before{content:"";position:absolute;left:50%;top:5px;width:12px;height:12px;margin-left:-6px;border-radius:50%;background:#fff8ee;border:3px solid #d8c2a4}
.qp-ladder span.got::before{border-color:#f08a3c;background:#ffc94a}
.qp-odds{display:grid;grid-template-columns:auto 1fr auto;gap:6px 10px;align-items:center;margin:10px 4px 0;font-size:16px}
.qp-odds .bar{height:12px;border-radius:999px;background:#f1e4d2;overflow:hidden}.qp-odds .bar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#f6c453,#f08a3c);transition:width .4s}
.qp-odds .bar.pity i{background:linear-gradient(90deg,#ffd9a8,#e88a6a)}
.qp-odds b{font-weight:400;text-align:right;min-width:3.2ch;color:#c9692a}
.qp-warn{margin:6px 0 0;text-align:center;font-size:14px;color:#c8443a;min-height:18px}
.qp-btns{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
.qp-up{display:flex;flex-direction:column;align-items:center;gap:2px;padding:10px 4px 9px;border-radius:18px;border:3px solid #4a2a14;background:#ffc94a;color:#4a2a14;font-size:19px;line-height:1.1;box-shadow:0 4px 0 #4a2a14}
.qp-up.safe{background:#fff;}
.qp-up small{display:flex;align-items:center;gap:3px;font-size:15px;color:#7a4a22}
.qp-up:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #4a2a14}
.qp-up:disabled{opacity:.42;filter:grayscale(.4)}
.qp-play{width:100%;margin-top:10px;padding:15px 0 14px;border-radius:20px;border:3px solid #4a2a14;background:#f08a3c;color:#fff8ee;font-size:24px;box-shadow:0 5px 0 #4a2a14;-webkit-text-stroke:0}
.qp-play:active{transform:translateY(3px);box-shadow:0 2px 0 #4a2a14}
.qp-play small{display:block;font-size:14px;color:#ffe3c4;margin-top:2px}
@media (min-aspect-ratio:1/1) and (min-width:1200px){.qp-panel{width:500px;padding:26px 28px}.qp-msg{left:calc((100% - 530px)/2)}.qp-tab{font-size:18px;padding:10px 0 8px}.qp-tab b{font-size:22px}.qp-lv{font-size:42px}.qp-eff{font-size:19px}.qp-odds{font-size:18px}.qp-up{font-size:22px}.qp-up small{font-size:17px}.qp-play{font-size:28px}.qp-play small{font-size:16px}.qp-home{font-size:17px}.qp-ladder span{font-size:14px}}
`;
/** 몸 크기 단계 → 무대·크기 이름 */
export function sizeLabel(lv: number) {
  const st = stageOfSize(lv);
  if (st === 'bigcat') return '시장 · 빅캣';
  if (st === 'market') return '시장 · 어른 고양이';
  const k = houseScaleOf(lv);
  return `거실 · ${k >= 1 ? '어른' : k >= 0.7 ? '청소년' : '아기'} 고양이`;
}
/** 몸 크기 효과 줄: 몸길이(배율 × 0.5 m)까지 */
function sizeEff(lv: number) {
  const st = stageOfSize(lv), m = (st === 'bigcat' ? RULES.bigCat.scale : st === 'market' ? 1 : houseScaleOf(lv)) * 0.5;
  return `${sizeLabel(lv).split(' · ')[1]} ${m < 1 ? Math.round(m * 100) + ' cm' : m.toFixed(1) + ' m'}`;
}
function effect(a: Ability, lv: number) {
  if (a === 'paw') return `미는 힘 ×${pawPushOf(lv).toFixed(2)}${heavierOf(lv) ? ` · 큰 것 +${heavierOf(lv)}` : ''}`;
  if (a === 'shock') return lv ? `쿵! 몸길이 ${shockOf(lv).toFixed(1)}배` : '쿵 없음';
  return sizeEff(lv);
}

export function openShop(o: { stage: QuickStageView; onLayout: () => void }): Promise<'play' | 'title'> {
  if (!document.getElementById('qp-css')) { const st = document.createElement('style'); st.id = 'qp-css'; st.textContent = CSS; document.head.appendChild(st); }
  const w = document.createElement('div'); w.className = 'qp';
  w.innerHTML = `<div class="qp-top"><div class="qp-coins">${COIN(32)}<span></span></div></div><button class="qp-home">처음으로</button><div class="qp-msg"></div>
  <div class="qp-panel"><div class="qp-tabs">${(['paw', 'shock', 'size'] as Ability[]).map((a) => `<button class="qp-tab" data-a="${a}">${ICON[a]}<span>${NAME[a]}</span><b></b></button>`).join('')}</div>
  <div class="qp-body"><div class="qp-lv"></div><div class="qp-eff"></div><div class="qp-ladder"></div>
  <div class="qp-odds"><span>성공</span><div class="bar"><i></i></div><b class="pc"></b><span>집중</span><div class="bar pity"><i></i></div><b class="pt"></b></div><p class="qp-warn"></p>
  <div class="qp-btns"><button class="qp-up chal"></button><button class="qp-up safe"></button></div></div>
  <button class="qp-play">바로 한 판<small></small></button></div>`;
  document.body.appendChild(w); document.body.classList.add('qk-shop');
  requestAnimationFrame(() => w.classList.add('on'));
  const $ = <T extends HTMLElement>(s: string) => w.querySelector(s) as T;
  const coins = $('.qp-coins span'), coinBox = $('.qp-coins'), msg = $('.qp-msg'), lvEl = $('.qp-lv'), eff = $('.qp-eff'), ladder = $('.qp-ladder'), warn = $('.qp-warn');
  const chal = $<HTMLButtonElement>('.qp-up.chal'), safe = $<HTMLButtonElement>('.qp-up.safe'), play = $<HTMLButtonElement>('.qp-play');
  const tabs = [...w.querySelectorAll('.qp-tab')] as HTMLButtonElement[];
  let sel: Ability = 'size', busy = false;

  function say(text: string, cls: string) { msg.textContent = text; msg.className = `qp-msg ${cls}`; void msg.offsetWidth; msg.classList.add('on'); }
  function render() {
    const s = load(), lv = s.lv[sel], max = lv >= QR.maxLv;
    coins.textContent = String(s.coins);
    tabs.forEach((b) => { const a = b.dataset.a as Ability; b.classList.toggle('on', a === sel); (b.querySelector('b') as HTMLElement).textContent = `+${s.lv[a]}`; });
    lvEl.innerHTML = max ? `<em>+${lv}</em><i>최고 단계</i>` : `<span>+${lv}</span><i>→</i><em>+${lv + 1}</em>`;
    eff.textContent = max ? effect(sel, lv) : `${effect(sel, lv)} → ${effect(sel, lv + 1)}`;
    if (sel === 'size') {
      const S = QR.stage, pos = (v: number) => `${(v / QR.maxLv) * 100}%`;
      ladder.style.display = '';
      ladder.innerHTML = `<s></s><u style="width:${pos(s.lv.size)}"></u>` + ([[0, '거실'], [S.market, '시장'], [S.bigcat, '빅캣'], [QR.maxLv, '+20']] as [number, string][])
        .map(([v, n]) => `<span class="${s.lv.size >= v ? 'got' : ''}" style="left:${pos(v)}">${n}</span>`).join('');
    } else ladder.style.display = 'none';
    const pc = max ? 0 : chanceOf(lv, s.pity[sel]), base = max ? 0 : chanceOf(lv, 0);
    ($('.qp-odds .bar i')).style.width = `${pc}%`;
    $('.pc').textContent = max ? '-' : `${pc}%`;
    ($('.qp-odds .pity i')).style.width = `${Math.min(100, s.pity[sel] / 50 * 100)}%`;
    $('.pt').textContent = `+${s.pity[sel]}%p`;
    warn.textContent = max ? '' : dropsAt(lv) ? '실패하면 한 단계 떨어져요' : base < 100 ? '실패하면 동전만 써요 · 집중 +5%p' : '';
    const c = costOf(lv), sc = safeCostOf(lv);
    chal.innerHTML = `도전 강화<small>${COIN(18)}${max ? '-' : c} · ${max ? '-' : pc + '%'}</small>`;
    safe.innerHTML = `안전 강화<small>${COIN(18)}${max ? '-' : sc} · 100%</small>`;
    chal.disabled = busy || max || s.coins < c;
    safe.disabled = busy || max || s.coins < sc || pc >= 100;
    play.disabled = busy;
    ($('.qp-play small')).textContent = sizeLabel(s.lv.size);
  }
  tabs.forEach((b) => { b.onclick = () => { if (busy) return; sel = b.dataset.a as Ability; quickSfx.tap(); render(); }; });
  function go(isSafe: boolean) {
    if (busy) return;
    const r = upgrade(sel, isSafe);
    if (!('from' in r)) { say(r.reason === 'coins' ? '동전이 모자라요' : '최고 단계예요', 'no'); return; }
    busy = true; render();
    coinBox.classList.remove('spend'); void coinBox.offsetWidth; coinBox.classList.add('spend');
    o.stage.beat(); quickSfx.beat(0); quickSfx.beat(1);
    say('두근두근…', 'beat');
    setTimeout(() => {
      if (r.ok) {
        if (sel === 'size') o.stage.setSize(r.to);
        o.stage.win(sel); quickSfx.success();
        say(`성공! ${NAME[sel]} +${r.to}`, 'ok');
      } else {
        o.stage.fail(r.to < r.from); quickSfx.sneeze(); setTimeout(() => quickSfx.fail(), 450);
        if (r.to < r.from) { if (sel === 'size') setTimeout(() => o.stage.setSize(r.to), 600); setTimeout(() => quickSfx.drop(), 600); }
        say(r.to < r.from ? `에취! +${r.from} → +${r.to}` : '에취! 실패…', 'no');
      }
      setTimeout(() => { busy = false; render(); }, 1300);
      render();
    }, RULES.quick.pedestal.beat * 1000);
  }
  chal.onclick = () => go(false);
  safe.onclick = () => go(true);
  render();
  o.onLayout();
  return new Promise((done) => {
    const close = (v: 'play' | 'title') => { if (busy) return; quickSfx.tap(); w.classList.remove('on'); document.body.classList.remove('qk-shop'); setTimeout(() => w.remove(), 350); done(v); };
    play.onclick = () => close('play');
    ($('.qp-home')).onclick = () => close('title');
  });
}

// 결과 카드 속 보상 조각: "+N 털실"(숫자가 0부터 올라감 + 어디서 왔는지 한 줄) → 다음에 열릴 것까지 막대(이번 판 만큼 차오름) → NEW! 새로 열린 꾸미기(통 튀어 나옴).
// 꼬리 뺏기 결과 카드(src/ui/tailFlow.ts 의 // reward hook 자리)가 rewardBlock(rewardStore.recordMatch(...)) 를 붙인다. 폭은 결과 카드 안(약 300px)에 맞춤.
import './theme';
import { nextGoal, itemOf, type MatchReward, type Lifetime, type RewardState, type Goal } from '../../shared/reward';
import { itemArt, yarnIcon } from './rewardArt';

const CSS = `
.rw{background:#fbefd9;border-radius:18px;padding:10px 14px 12px;margin:8px 0 14px;text-align:left;font-family:var(--gc-font);color:var(--gc-ink);animation:rw-in .32s .2s var(--gc-ease-pop) both}
.rw-gain{display:flex;align-items:center;gap:8px}
.rw-gain b{font-weight:400;font-size:34px;line-height:1;color:var(--gc-ink)}
.rw-gain b.done{animation:rw-bump .3s var(--gc-ease-pop)}
.rw-gain span{font-size:17px;color:var(--gc-ink-sub)}
.rw-parts{font-size:14px;color:var(--gc-ink-sub);margin:2px 0 8px;word-break:keep-all;line-height:1.35}
.rw-goal{display:flex;align-items:center;gap:8px}
.rw-goal svg{flex:0 0 auto}
.rw-gw{flex:1;min-width:0}
.rw-gl{display:flex;justify-content:space-between;font-size:15px;margin-bottom:3px;gap:6px}
.rw-gl span:last-child{color:var(--gc-ink-sub);white-space:nowrap}
.rw-track{position:relative;height:14px;border-radius:999px;background:var(--gc-paper-2);overflow:hidden;box-shadow:inset 0 2px 0 rgba(74,42,20,.12)}
.rw-fill{position:absolute;left:0;top:0;bottom:0;border-radius:999px;background:linear-gradient(#ffd877,var(--gc-gold));transition:width .9s cubic-bezier(.3,.9,.3,1)}
.rw-fill.old{background:#e9c98a;transition:none}
.rw-ready{font-size:14px;color:var(--gc-ok);margin-top:3px}
.rw-new{display:flex;gap:8px;justify-content:center;margin-top:10px;flex-wrap:wrap}
.rw-item{position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;width:96px;padding:8px 4px 6px;border-radius:18px;background:#fff;box-shadow:0 0 0 3px var(--gc-gold),0 5px 0 var(--gc-gold-lip);font-size:15px;animation:rw-pop .5s var(--gc-ease-pop) both}
.rw-item i{position:absolute;top:-10px;left:50%;transform:translateX(-50%);font-style:normal;font-size:13px;padding:1px 9px;border-radius:999px;background:var(--gc-danger);color:#fff;box-shadow:0 2px 0 #8e2a1e;white-space:nowrap}
.rw-item::after{content:'';position:absolute;inset:-8px;border-radius:24px;pointer-events:none;background:radial-gradient(circle,rgba(255,201,74,.55),transparent 70%);animation:rw-glow 1.6s ease-out .6s both}
.rw-more{display:block;margin:10px auto 0;border:0;background:none;font:400 16px var(--gc-font);color:var(--gc-or-deep);cursor:pointer;padding:4px 10px;text-decoration:underline;text-underline-offset:3px}
@keyframes rw-in{0%{opacity:0;transform:scale(.85)}100%{opacity:1;transform:none}}
@keyframes rw-bump{50%{transform:scale(1.25)}}
@keyframes rw-pop{0%{opacity:0;transform:scale(.2) rotate(-12deg)}100%{opacity:1;transform:none}}
@keyframes rw-glow{0%{opacity:1;transform:scale(.6)}100%{opacity:0;transform:scale(1.4)}}
@media (prefers-reduced-motion:reduce){.rw,.rw-item{animation-duration:.01s}.rw-fill{transition:none}}
`;
const el = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', html = '') => { const e = document.createElement(t); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };

/** 같은 목표의 '판 전' 값(막대가 어디서부터 차오를지) */
function goalBefore(g: Goal, before: RewardState) {
  const h = g.item.how;
  const v = h.k === 'yarn' ? before.yarn : h.k === 'mile' ? before.life[h.stat as keyof Lifetime] : 0;
  return Math.min(1, v / g.need);
}

export interface RewardBlockOpts {
  /** 있으면 [옷장에서 입어 보기] 글자 단추(새로 열린 게 있거나 살 수 있을 때) */
  onCloset?: () => void;
  /** 효과음(새 물건 '짠') */
  sfx?: { upgrade(v?: number): void; coin(v?: number): void };
}

/** 결과 카드에 넣는 보상 조각. r = rewardStore.recordMatch(...) 결과 */
export function rewardBlock(r: MatchReward, o: RewardBlockOpts = {}): HTMLElement {
  if (!document.getElementById('rw-css')) { const s = el('style'); s.id = 'rw-css'; s.textContent = CSS; document.head.appendChild(s); }
  const box = el('div', 'rw');
  const gain = el('div', 'rw-gain', `${yarnIcon(34)}<b>+0</b><span>털실</span>`);
  const num = gain.querySelector('b')!;
  const parts = el('div', 'rw-parts', r.parts.map((p) => `${p.label} +${p.n}`).join(' · '));
  box.append(gain, parts);

  const g = nextGoal(r.after);
  if (g) {
    const from = goalBefore(g, r.before);
    const row = el('div', 'rw-goal');
    row.innerHTML = `${itemArt(g.item.id, 40)}<div class="rw-gw"><div class="rw-gl"><span>다음: ${g.item.name}</span><span>${Math.min(g.have, g.need)} / ${g.need} ${g.unit}</span></div>`
      + `<div class="rw-track"><div class="rw-fill old" style="width:${from * 100}%"></div><div class="rw-fill" style="width:${from * 100}%"></div></div>`
      + (g.frac >= 1 && g.item.how.k === 'yarn' ? '<div class="rw-ready">옷장에서 살 수 있어요!</div>' : '') + '</div>';
    box.append(row);
    const fill = row.querySelectorAll<HTMLElement>('.rw-fill')[1];
    setTimeout(() => { fill.style.width = `${g.frac * 100}%`; }, 700);
  }

  if (r.newItems.length) {
    const nw = el('div', 'rw-new');
    r.newItems.forEach((id, i) => {
      const it = itemOf(id); if (!it) return;
      const c = el('div', 'rw-item', `<i>NEW!</i>${itemArt(id, 50)}<span>${it.name}</span>`);
      c.style.animationDelay = `${1.5 + i * 0.18}s`;
      nw.append(c);
    });
    box.append(nw);
    setTimeout(() => o.sfx?.upgrade(0.8), 1500);
  }
  if (o.onCloset && (r.newItems.length || (g && g.frac >= 1))) {
    const b = el('button', 'rw-more', '옷장에서 입어 보기'); b.type = 'button';
    b.onclick = (e) => { e.stopPropagation(); o.onCloset!(); };
    box.append(b);
  }

  // 숫자 0 → +N (0.6초, 결과 카드가 뜬 뒤)
  const t0 = performance.now() + 350, dur = 600;
  const step = () => {
    const k = Math.max(0, Math.min(1, (performance.now() - t0) / dur));
    num.textContent = '+' + Math.round(r.gained * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step); else { num.classList.add('done'); o.sfx?.coin(0.6); }
  };
  requestAnimationFrame(step);
  return box;
}

// 광장 화면 글자(docs/광장-설계.md): 위 털실 칩·소리 단추(#hud) · 고양이 머리 위 고양이 귀 띠(전국 고양이 크기·다음 층까지) ·
// 문·가게·기록판·나루 이름표(가까울수록 또렷) · 내 머리 위 '+1 털실' · 자람 숫자 올라가기. 3D 자리 → 화면 자리는 부르는 쪽(hubMain)이 넘긴다.
import './theme';
import { yarnIcon } from './rewardArt';
import { createSoundBtn } from './soundBtn';
import { rewardStore } from './rewardStore';
import { uiZoom } from './theme';

const CSS = `
.hb-top{position:fixed;left:0;right:0;top:calc(10px + env(safe-area-inset-top));z-index:var(--gc-z-hud);display:flex;justify-content:space-between;align-items:center;padding:0 12px;pointer-events:none;font-family:var(--gc-font);color:var(--gc-ink)}
.hb-top>*{pointer-events:auto}
.hb-yarn{display:flex;align-items:center;gap:6px;height:44px;padding:0 16px 0 6px;border-radius:999px;background:var(--gc-paper);box-shadow:0 4px 0 var(--gc-paper-lip);font-size:22px}
.hb-yarn.pop{animation:hb-pop .45s var(--gc-ease-pop)}
.hb-top .snd{width:46px;height:46px;border-radius:50%}
.hb-top .snd span{display:none}
body.pc .hb-top{zoom:var(--gc-zoom,1)}
.hb-band{position:fixed;left:0;top:0;z-index:var(--gc-z-tag);width:250px;margin-left:-125px;pointer-events:none;font-family:var(--gc-font);color:var(--gc-ink);text-align:center;transition:opacity .25s}
.hb-band .ears{position:absolute;left:0;right:0;top:-15px;height:24px}
.hb-band .ears i{position:absolute;top:0;width:34px;height:30px;background:var(--gc-paper);border-radius:6px 22px 4px 22px;box-shadow:inset 0 0 0 3px #f6c38a}
.hb-band .ears i:first-child{left:24px;transform:rotate(-12deg)}
.hb-band .ears i:last-child{right:24px;transform:scaleX(-1) rotate(-12deg)}
.hb-card{position:relative;background:var(--gc-paper);border-radius:22px;padding:8px 14px 10px;box-shadow:0 5px 0 var(--gc-paper-lip),0 10px 22px rgba(43,26,16,.18);border:3px solid #f6c38a}
.hb-t{font-size:15px;color:var(--gc-ink-sub);line-height:1.1}
.hb-n{font-size:25px;line-height:1.15}
.hb-n b{font-weight:400;color:var(--gc-or-deep)}
.hb-bar{position:relative;height:14px;border-radius:999px;background:#f0dfc2;margin:5px 2px 3px;overflow:hidden}
.hb-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:999px;background:linear-gradient(90deg,#ffb84a,#ffd36a);transition:width .9s var(--gc-ease-pop)}
.hb-bar em{position:absolute;inset:0;font-style:normal;font-size:11px;line-height:14px;color:#7a4a1c}
.hb-next{font-size:14px;color:var(--gc-ink-sub);word-break:keep-all}
.hb-band.grow .hb-card{animation:hb-pop .6s var(--gc-ease-pop)}
.hb-band{transform-origin:50% 0}
.hb-band.mini .hb-card{padding:5px 12px 6px}.hb-band.mini .hb-next{display:none}.hb-band.mini .hb-n{font-size:20px}
.hb-hint{display:none;margin:8px auto 0;width:max-content;max-width:240px;padding:5px 12px;border-radius:999px;background:var(--gc-gold);box-shadow:0 3px 0 var(--gc-gold-lip);font-size:15px;word-break:keep-all}
.hb-hint.on{display:block}.hb-hint.ping{animation:hb-pop .8s ease-in-out infinite}
.hb-band.grow .hb-n b{color:#e0631c}
.hb-tag{position:fixed;left:0;top:0;z-index:var(--gc-z-tag);pointer-events:none;font-family:var(--gc-font);white-space:nowrap;padding:5px 12px;border-radius:999px;background:var(--gc-paper);color:var(--gc-ink);font-size:16px;
  box-shadow:0 3px 0 var(--gc-paper-lip);transform:translate(-50%,-100%);transition:opacity .2s}
.hb-tag.go{background:var(--gc-gold);box-shadow:0 3px 0 var(--gc-gold-lip);font-size:18px}
.hb-tag.lock{background:#e9e1d3;color:#7b6a58;font-size:14px}
.hb-tag.ping{animation:hb-ping .8s ease-in-out infinite alternate}
.hb-tag small{font-size:12px;opacity:.75;margin-left:4px}
.hb-float.big{font-size:54px;-webkit-text-stroke:9px var(--gc-ink);animation-duration:2s}
.hb-float{position:fixed;left:0;top:0;z-index:var(--gc-z-tag);pointer-events:none;font:400 22px var(--gc-font);color:var(--gc-gold);-webkit-text-stroke:5px var(--gc-ink);paint-order:stroke fill;animation:hb-up 1.1s ease-out forwards;white-space:nowrap}
.hb-tag.main{font-size:26px;padding:7px 20px 8px;background:linear-gradient(180deg,#ffb3c8,#ff8fb1);color:#5a1f2e;box-shadow:0 4px 0 #d9667f,0 0 0 4px rgba(255,246,227,.85),0 8px 22px rgba(255,120,150,.45);animation:hb-bob 1.6s ease-in-out infinite}
.hb-tag.main small{display:block;font-size:13px;margin:0;opacity:.85;text-align:center}
.hb-tag.side{font-size:16px;background:var(--gc-gold);box-shadow:0 3px 0 var(--gc-gold-lip)}
.hb-gain{position:absolute;right:-14px;top:-18px;padding:2px 12px;border-radius:999px;background:#ff8fb1;color:#fff;font-size:24px;-webkit-text-stroke:5px #7a2a3e;paint-order:stroke fill;box-shadow:0 3px 0 #d9667f;animation:hb-gain 2.2s var(--gc-ease-pop) forwards}
.hb-burst{position:absolute;left:50%;top:50%;width:12px;height:12px;margin:-6px;border-radius:50%;pointer-events:none;
  box-shadow:0 -70px 0 #ffd36a,49px -49px 0 #ff8fb1,70px 0 0 #ffd36a,49px 49px 0 #ff8fb1,0 70px 0 #ffd36a,-49px 49px 0 #ff8fb1,-70px 0 0 #ffd36a,-49px -49px 0 #ff8fb1;animation:hb-burst .8s ease-out forwards}
.hb-note{margin:8px auto 0;width:max-content;max-width:280px;padding:6px 14px;border-radius:16px;background:var(--gc-paper);box-shadow:0 3px 0 var(--gc-paper-lip);font-size:15px;line-height:1.35;word-break:keep-all;animation:hb-fade 4.5s ease forwards}
.hb-skip{position:fixed;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:var(--gc-z-tag);padding:4px 12px;border-radius:999px;background:rgba(43,26,16,.45);color:#fff;font:400 13px var(--gc-font);pointer-events:none}
@keyframes hb-bob{0%,100%{translate:0 0}50%{translate:0 -6px}}
@keyframes hb-gain{0%{transform:scale(.3);opacity:0}18%{transform:scale(1.25);opacity:1}30%{transform:scale(1)}80%{opacity:1}100%{transform:translateY(-12px);opacity:0}}
@keyframes hb-burst{0%{transform:scale(.2);opacity:1}100%{transform:scale(1.6);opacity:0}}
@keyframes hb-fade{0%{opacity:0}8%{opacity:1}85%{opacity:1}100%{opacity:0}}
@keyframes hb-pop{0%{transform:scale(1)}35%{transform:scale(1.12)}100%{transform:scale(1)}}
@keyframes hb-ping{to{transform:translate(-50%,-100%) scale(1.12)}}
@keyframes hb-up{0%{transform:translate(-50%,0) scale(.6);opacity:0}20%{transform:translate(-50%,-14px) scale(1.1);opacity:1}100%{transform:translate(-50%,-60px);opacity:0}}
body.pc .hb-band,body.pc .hb-tag{zoom:var(--gc-zoom,1)}
@media (prefers-reduced-motion:reduce){.hb-tag.ping,.hb-tag.main,.hb-band.grow .hb-card{animation:none}}
`;
const el = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', html = '') => { const e = document.createElement(t); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const fmt = (n: number) => Math.round(n).toLocaleString('ko-KR');

export interface BandView { layer: number; name: string; nextName: string | null; have: number; need: number; frac: number; size: number; pts: number }
export interface Pt { x: number; y: number }

export function createHubHud(hud: HTMLElement, ui: HTMLElement) {
  if (!document.getElementById('hb-css')) { const s = el('style'); s.id = 'hb-css'; s.textContent = CSS; document.head.appendChild(s); }
  // 위 줄: 털실 · 소리
  const top = el('div', 'hb-top'), yarn = el('div', 'hb-yarn', `${yarnIcon(34)}<b>0</b>`); yarn.title = '털실';
  const yn = yarn.querySelector('b')!;
  top.append(yarn, createSoundBtn());
  hud.append(top); // #hud 가 차면 불러오는 화면(#load)이 사라짐
  let lastYarn = rewardStore.get().yarn; yn.textContent = String(lastYarn);
  rewardStore.on((s) => { if (s.yarn !== lastYarn) { yarn.classList.remove('pop'); void yarn.offsetWidth; yarn.classList.add('pop'); } lastYarn = s.yarn; yn.textContent = String(s.yarn); });

  // 고양이 띠
  const band = el('div', 'hb-band', '<div class="ears"><i></i><i></i></div><div class="hb-card"><div class="hb-t"></div><div class="hb-n"></div><div class="hb-bar"><i></i><em></em></div><div class="hb-next"></div></div><div class="hb-hint"></div>');
  ui.append(band);
  const bt = band.querySelector('.hb-t')!, bn = band.querySelector('.hb-n')!, bar = band.querySelector<HTMLElement>('.hb-bar i')!, bem = band.querySelector('.hb-bar em')!, bnext = band.querySelector('.hb-next')!;
  const hint = band.querySelector<HTMLElement>('.hb-hint')!;
  let shownPts = 0, view: BandView | null = null, hintKey = '';
  function paintBand(v: BandView, pts = v.pts) {
    bt.textContent = `전국 고양이 · ${v.layer}층 ${v.name}`;
    bn.innerHTML = `크기 <b>${v.size.toFixed(1)}</b>배`;
    bar.style.width = `${Math.max(3, Math.min(100, v.frac * 100)).toFixed(1)}%`;
    bem.textContent = v.nextName ? `${fmt(v.have - (v.pts - pts))} / ${fmt(v.need)}` : '꼭대기!';
    bnext.textContent = v.nextName ? `${v.layer + 1}층 ${v.nextName}까지 ${fmt(Math.max(0, v.need - (v.have - (v.pts - pts))))} 남음` : '우주에 닿았어요';
  }
  // 이름표
  const tags = new Map<string, HTMLElement>();

  return {
    setBand(v: BandView) { view = v; shownPts = v.pts; paintBand(v); },
    /** 자람: 숫자를 from → to 로 올리며 띠가 통통 */
    growBand(from: BandView, to: BandView, sec = 1.6) {
      view = to; band.classList.add('grow'); const t0 = performance.now();
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / (sec * 1000)), e = 1 - (1 - k) ** 3;
        shownPts = from.pts + (to.pts - from.pts) * e;
        paintBand({ ...to, frac: to.layer === from.layer ? from.frac + (to.frac - from.frac) * e : to.frac, size: from.size + (to.size - from.size) * e }, shownPts);
        if (k < 1) requestAnimationFrame(step); else setTimeout(() => band.classList.remove('grow'), 600);
      };
      requestAnimationFrame(step);
    },
    /** 띠 자리(고양이 머리 위 화면 점, 고양이가 화면에 없으면 null → 위 가운데에 작게) */
    placeBand(p: Pt | null) {
      if (!view) return;
      const z = uiZoom(), W = innerWidth, y = p ? Math.max(84 * z, Math.min(innerHeight * 0.42, p.y - 70 * z)) : 76 * z, x = p ? Math.max(135 * z, Math.min(W - 135 * z, p.x)) : W / 2;
      band.style.transform = `translate(${(x / z).toFixed(0)}px,${(y / z).toFixed(0)}px)${p ? '' : ' scale(.82)'}`; // PC 는 zoom 이 걸려 있어 화면 px 를 나눠 줌
      band.classList.toggle('mini', !p);
    },
    /** 자람 순간: 띠 오른쪽 위 '+N' 배지 + 둘레 터짐(약 2초 뒤 사라짐) */
    bandGain(text: string) {
      const card = band.querySelector('.hb-card')!, g = el('div', 'hb-gain'), b = el('div', 'hb-burst');
      g.textContent = text; card.append(g, b); setTimeout(() => { g.remove(); b.remove(); }, 2300);
    },
    /** 띠 아래 짧은 글 몇 줄(돌아온 순간 내 기록 등). 4.5초 뒤 사라짐 */
    note(lines: string[]) {
      band.querySelector('.hb-note')?.remove();
      const n = el('div', 'hb-note'); n.innerHTML = lines.map((l) => l.replace(/[<>&]/g, '')).join('<br>'); band.append(n);
      setTimeout(() => n.remove(), 4600);
    },
    /** 띠 아래 금빛 한 줄(놀이 문이 고양이 뒤에 가려졌을 때 등). null 이면 숨김 */
    hint(text: string | null, ping = false) {
      const k = `${text}|${ping}`; if (k === hintKey) return; hintKey = k;
      hint.classList.toggle('on', !!text); hint.classList.toggle('ping', ping); if (text) hint.textContent = text;
    },
    /** 이름표 하나(키마다 하나). p = 화면 점(null 이면 숨김), a = 투명도 */
    tag(key: string, text: string, cls: string, p: Pt | null, a = 1) {
      let t = tags.get(key);
      if (!t) { t = el('div', 'hb-tag ' + cls); ui.append(t); tags.set(key, t); }
      if (t.dataset.k !== text + cls) { t.dataset.k = text + cls; t.className = 'hb-tag ' + cls; t.innerHTML = text; }
      if (!p || a <= 0.02) { t.style.opacity = '0'; return; }
      t.style.opacity = a.toFixed(2);
      const z = uiZoom(), hw = (t.offsetWidth || 120) / 2 + 8, px = Math.max(hw, Math.min(innerWidth / z - hw, p.x / z)); t.style.left = `${px.toFixed(0)}px`; // 화면 가장자리에서 잘리지 않게 안쪽으로 붙잡음
      t.style.top = `${(Math.max(172 * z, p.y) / z).toFixed(0)}px`; // 위 띠 아래로
    },
    /** 머리 위로 떠오르는 글자(+1 털실) */
    float(text: string, p: Pt, big = false) {
      const z = uiZoom(), f = el('div', 'hb-float' + (big ? ' big' : '')); f.textContent = text; f.style.left = `${p.x / z}px`; f.style.top = `${p.y / z}px`;
      ui.append(f); setTimeout(() => f.remove(), big ? 2100 : 1200);
    },
  };
}
export type HubHud = ReturnType<typeof createHubHud>;

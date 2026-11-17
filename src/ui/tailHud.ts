// 꼬리 뺏기 판 화면(docs/꼬리잡기-설계.md 4장): 위 가운데 시간 알약 + 두 팀(고양이 얼굴 + 점수) · 그 아래 내 꼬리(있음/자라는 중 + 든 꼬리 칸 3) ·
// 오른쪽 아래 큰 [덮치기](다시 쓰기 원 게이지) + 작은 [점프] · 왼쪽 아래 조이스틱 자리(쉬는 동안 흐리게) · 등 뒤 추격자 방향 · 황금 꼬리 방향 · 떠오르는 짧은 글자.
// 면과 여백: 둥근 크림 판 + 부드러운 그림자, 굵은 테두리 없음. 주 단추 하나만 금색. 누르면 0.92배로 눌렸다 통 튀어 돌아옴.
import './theme';
import { isPc } from './device';
import { createSoundBtn } from './soundBtn';
import { catFace, tailIcon, PAW, JUMP, TEAM_FILL, GOLD } from './tailArt';
import { createTailHudFx } from './tailHudFx';

const CSS = `
.tt-hud{position:fixed;inset:0;pointer-events:none;z-index:var(--gc-z-hud);font-family:var(--gc-font);color:var(--gc-ink);user-select:none;-webkit-user-select:none}
.tt-hud.off{display:none}
.tt-top{position:absolute;left:50%;top:calc(10px + env(safe-area-inset-top));transform:translateX(-50%);display:flex;align-items:center;gap:8px}
body.pc .tt-top,body.pc .tt-btns,body.pc .tt-me{zoom:var(--gc-zoom,1)}
.tt-pill{background:var(--gc-paper);border-radius:999px;box-shadow:0 4px 14px rgba(74,42,20,.22)}
.tt-time{min-width:92px;height:52px;display:flex;align-items:center;justify-content:center;gap:4px;font-size:32px;line-height:1;padding:0 14px;box-sizing:border-box;transition:background .3s}
.tt-time.gold{background:var(--gc-gold)}
.tt-time.hurry{background:#ffd2c2}
.tt-time.tick{animation:tt-tick .45s var(--gc-ease-pop)}
.tt-time.tick.last3{animation:tt-tick3 .5s var(--gc-ease-pop)}
.tt-time b{font-weight:400;font-variant-numeric:tabular-nums}
.tt-team{height:46px;display:flex;align-items:center;gap:4px;padding:0 12px 0 6px;color:#fff;font-size:28px;line-height:1;text-shadow:0 2px 0 rgba(74,42,20,.35)}
.tt-team.t1{flex-direction:row-reverse;padding:0 6px 0 12px}
.tt-team svg{flex:none;filter:drop-shadow(0 1px 0 rgba(255,255,255,.4))}
.tt-team b{font-weight:400;min-width:24px;text-align:center;display:inline-block}
.tt-team b.bump{animation:tt-bump .35s var(--gc-ease-pop)}
.tt-team small{position:absolute;top:47px;font-size:14px;color:var(--gc-ink);text-shadow:0 0 4px var(--gc-paper),0 0 8px var(--gc-paper);white-space:nowrap}
.tt-team{position:relative}
.tt-team.t0 small{left:12px}.tt-team.t1 small{right:12px}
.tt-me{position:absolute;left:50%;top:calc(76px + env(safe-area-inset-top));transform:translateX(-50%);display:flex;align-items:center;gap:6px;padding:5px 12px 5px 8px;height:44px;box-sizing:border-box}
.tt-own{position:relative;width:34px;height:34px;display:grid;place-items:center}
.tt-own svg.ring{position:absolute;inset:0;transform:rotate(-90deg)}
.tt-own.bare .ic{opacity:.28}
.tt-own.pop{animation:tt-bump .4s var(--gc-ease-pop)}
.tt-sep{width:2px;height:22px;border-radius:2px;background:var(--gc-paper-2)}
.tt-slot{width:30px;height:30px;border-radius:50%;background:var(--gc-paper-2);display:grid;place-items:center}
.tt-slot.on{background:transparent;animation:tt-bump .35s var(--gc-ease-pop)}
.tt-slot.gold{background:radial-gradient(circle,#fff3c4 0,#ffd863 60%,rgba(255,201,74,0) 72%)}
.tt-me.full .tt-slot{box-shadow:0 0 0 2px var(--gc-gold) inset}
.tt-btns{position:absolute;right:calc(14px + env(safe-area-inset-right));bottom:calc(22px + env(safe-area-inset-bottom));width:190px;height:190px}
.tt-b{position:absolute;border:0;padding:0;margin:0;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0;font-family:var(--gc-font);color:var(--gc-ink);pointer-events:auto;touch-action:none;
  -webkit-tap-highlight-color:transparent;transition:transform .16s var(--gc-ease-pop),filter .2s;cursor:pointer}
.tt-b.down{transform:scale(.92);transition-duration:.05s}
.tt-lunge{right:0;bottom:0;width:116px;height:116px;background:radial-gradient(circle at 50% 35%,#ffe08a,var(--gc-gold) 70%);box-shadow:0 6px 0 var(--gc-gold-lip),0 10px 22px rgba(74,42,20,.25)}
.tt-lunge svg.paw{width:48px;height:48px;margin-top:4px}
.tt-lunge span{font-size:17px;margin-top:-1px}
.tt-lunge.cool{filter:saturate(.25) brightness(1.05)}
.tt-lunge.cool svg.paw{opacity:.5}
.tt-lunge svg.cd{position:absolute;inset:-7px;width:130px;height:130px;transform:rotate(-90deg);pointer-events:none}
.tt-lunge.hot{animation:tt-hot .7s ease-in-out infinite}
.tt-jump{right:120px;bottom:70px;width:70px;height:70px;background:var(--gc-paper);box-shadow:0 4px 0 var(--gc-paper-lip),0 8px 16px rgba(74,42,20,.2)}
.tt-jump svg{width:28px;height:28px}
.tt-jump span{font-size:14px}
.tt-jump.cool{opacity:.55}
.tt-b kbd{position:absolute;top:-6px;right:-4px;font:400 13px/1 var(--gc-font);background:var(--gc-ink);color:var(--gc-paper);border-radius:6px;padding:4px 6px;display:none}
body.pc .tt-b kbd{display:block}
.tt-joy{position:absolute;left:calc(34px + env(safe-area-inset-left));bottom:calc(46px + env(safe-area-inset-bottom));width:110px;height:110px;border-radius:50%;border:3px solid rgba(255,246,227,.75);background:rgba(255,246,227,.16);opacity:.7;transition:opacity .2s}
.tt-joy::after{content:"";position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,246,227,.85)}
body.pc .tt-joy,body:has(.joy:not(.off)) .tt-joy{opacity:0}
body.pc .tt-joy{display:none}
.tt-snd{position:absolute;right:calc(10px + env(safe-area-inset-right));top:calc(10px + env(safe-area-inset-top));width:44px;height:44px;border-radius:50%;border:0;background:var(--gc-paper);box-shadow:0 4px 14px rgba(74,42,20,.2);pointer-events:auto;padding:9px;cursor:pointer}
.tt-snd span{display:none}.tt-snd i{display:block;width:100%;height:100%}
.tt-chase{position:absolute;width:64vmin;height:64vmin;margin:-32vmin 0 0 -32vmin;border-radius:50%;background:radial-gradient(circle,rgba(200,64,47,.5) 0,rgba(200,64,47,.18) 40%,rgba(200,64,47,0) 70%);opacity:0;transition:opacity .15s}
.tt-chase.on{opacity:1;animation:tt-pulse .5s ease-in-out infinite alternate}
.tt-chase i{position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px;border-radius:50%;background:var(--gc-danger);color:#fff;font:400 24px/34px var(--gc-font);text-align:center;font-style:normal;box-shadow:0 3px 8px rgba(0,0,0,.25)}
.tt-gold{position:absolute;width:50px;height:50px;margin:-25px;border-radius:50%;background:var(--gc-gold);box-shadow:0 0 0 4px rgba(255,201,74,.35),0 6px 14px rgba(74,42,20,.3);display:none;place-items:center}
.tt-gold.on{display:grid;animation:tt-bob 1s ease-in-out infinite alternate}
.tt-gold u{position:absolute;inset:0}
.tt-gold u::after{content:"";position:absolute;right:-17px;top:50%;margin-top:-9px;border:9px solid transparent;border-left:13px solid var(--gc-ink);border-right:0}
.tt-float{position:absolute;transform:translate(-50%,-50%);font-size:30px;color:var(--gc-paper);-webkit-text-stroke:6px var(--gc-ink);paint-order:stroke fill;white-space:nowrap;animation:tt-float .8s ease-out forwards}
.tt-float.big{font-size:40px;color:var(--gc-gold)}
.tt-float.sad{font-size:26px;color:#fff}
.tt-dbg{position:absolute;left:8px;bottom:4px;font:12px/1.3 monospace;color:#fff;text-shadow:0 1px 2px #000;white-space:pre}
@keyframes tt-bump{0%{transform:scale(1)}40%{transform:scale(1.35)}100%{transform:scale(1)}}
@keyframes tt-tick{0%{transform:scale(1.22)}100%{transform:scale(1)}}
@keyframes tt-tick3{0%{transform:scale(1.45);box-shadow:0 0 0 10px rgba(200,64,47,.35),0 4px 14px rgba(74,42,20,.22)}100%{transform:scale(1)}}
@keyframes tt-hot{50%{box-shadow:0 6px 0 var(--gc-gold-lip),0 0 0 8px rgba(255,201,74,.45),0 10px 22px rgba(74,42,20,.25)}}
@keyframes tt-pulse{to{transform:scale(1.08)}}
@keyframes tt-bob{to{transform:scale(1.1)}}
@keyframes tt-float{0%{transform:translate(-50%,-30%) scale(.6);opacity:0}18%{transform:translate(-50%,-60%) scale(1.12);opacity:1}100%{transform:translate(-50%,-160%) scale(1);opacity:0}}
@media (prefers-reduced-motion:reduce){.tt-chase.on,.tt-gold.on,.tt-time.tick{animation:none}}
`;

export interface MeView { tail: boolean; regrow: number; carried: number; gold: boolean; enemy: 0 | 1 }

const el = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', html = '') => { const e = document.createElement(t); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };

export function createTailHud(o: { onLunge(): void; onJump(): void; myTeam: 0 | 1; onTap?(): void }) {
  if (!document.getElementById('tt-hud-css')) { const s = el('style'); s.id = 'tt-hud-css'; s.textContent = CSS; document.head.appendChild(s); }
  const root = el('div', 'tt-hud off');
  // 위: 두 팀 + 시간
  const top = el('div', 'tt-top');
  const team = (t: 0 | 1) => { const p = el('div', `tt-pill tt-team t${t}`); p.style.background = TEAM_FILL[t]; p.innerHTML = catFace(t, 36) + '<b>0</b>' + `<small>${t === o.myTeam ? '우리 팀' : '상대 팀'}</small>`; return p; };
  const t0 = team(0), t1 = team(1), time = el('div', 'tt-pill tt-time', '<b>1:30</b>');
  top.append(t0, time, t1);
  // 내 꼬리
  const me = el('div', 'tt-pill tt-me');
  const own = el('div', 'tt-own', `<svg class="ring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="15" fill="none" stroke="var(--gc-paper-2)" stroke-width="3.5"/><circle class="fill" cx="17" cy="17" r="15" fill="none" stroke="${TEAM_FILL[o.myTeam]}" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="94.2" stroke-dashoffset="94.2"/></svg><span class="ic">${tailIcon(TEAM_FILL[o.myTeam], 26)}</span>`);
  const slots = [0, 1, 2].map(() => el('div', 'tt-slot'));
  me.append(own, el('div', 'tt-sep'), ...slots);
  // 단추
  const btns = el('div', 'tt-btns');
  const lunge = el('button', 'tt-b tt-lunge', `<svg class="cd" viewBox="0 0 130 130"><circle cx="65" cy="65" r="60" fill="none" stroke="rgba(74,42,20,.85)" stroke-width="6" stroke-linecap="round" stroke-dasharray="377" stroke-dashoffset="377"/></svg>${PAW.replace('<svg', '<svg class="paw"')}<span>덮치기</span><kbd>F</kbd>`);
  const jump = el('button', 'tt-b tt-jump', `${JUMP}<span>점프</span><kbd>Space</kbd>`);
  lunge.setAttribute('aria-label', '덮치기'); jump.setAttribute('aria-label', '점프');
  btns.append(jump, lunge);
  const press = (b: HTMLElement, f: () => void) => {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('down'); f(); try { navigator.vibrate?.(10); } catch { /* 진동 없음 */ } });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const) b.addEventListener(ev, () => b.classList.remove('down'));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  press(lunge, o.onLunge); press(jump, o.onJump);
  const joy = el('div', 'tt-joy');
  const snd = createSoundBtn('tt-snd');
  snd.addEventListener('click', () => o.onTap?.());
  const chase = el('div', 'tt-chase', '<i>!</i>');
  const gold = el('div', 'tt-gold', tailIcon(GOLD, 30) + '<u></u>');
  const dbg = el('div', 'tt-dbg');
  root.append(chase, gold, top, me, joy, btns, snd, dbg);
  document.body.appendChild(root);

  const cdCircle = lunge.querySelector('svg.cd circle') as SVGCircleElement, ownFill = own.querySelector('.fill') as SVGCircleElement;
  const scoreEl = [t0.querySelector('b')!, t1.querySelector('b')!];
  const shown = [-1, -1];
  const fx = createTailHudFx(root, o.myTeam, (t) => (t === 0 ? t0 : t1));
  let lastTime = '', lastMe = '', wasTail = true;
  root.classList.toggle('is-pc', isPc());

  return {
    root, fx,
    show(on: boolean) { root.classList.toggle('off', !on); },
    /** 남은 시간. 마지막 10초는 초가 바뀔 때마다 시간 알약이 통 튀고(3초부터 더 크게), 그 초를 돌려줌(소리용). 아니면 null */
    setTime(sec: number): number | null {
      const s = Math.ceil(Math.max(0, sec)), txt = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      let tick: number | null = null;
      if (txt !== lastTime) {
        if (lastTime && s <= 10 && s > 0) { tick = s; time.classList.remove('tick', 'last3'); void time.offsetWidth; time.classList.add('tick'); time.classList.toggle('last3', s <= 3); }
        lastTime = txt; time.firstElementChild!.textContent = txt;
      }
      time.classList.toggle('gold', s <= 30 && s > 10); time.classList.toggle('hurry', s <= 10 && s > 0);
      return tick;
    },
    setScores(a: number, b: number) {
      [a, b].forEach((v, i) => { if (v !== shown[i]) { const e = scoreEl[i]; e.textContent = String(v); if (shown[i] >= 0) { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); } shown[i] = v; } });
    },
    setMe(v: MeView) {
      const key = `${v.tail}|${Math.round(v.regrow * 40)}|${v.carried}|${v.gold}`;
      if (key === lastMe) return; lastMe = key;
      own.classList.toggle('bare', !v.tail);
      ownFill.style.strokeDashoffset = String(v.tail ? 94.2 : 94.2 * (1 - v.regrow));
      if (v.tail && !wasTail) { own.classList.remove('pop'); void own.offsetWidth; own.classList.add('pop'); }
      wasTail = v.tail;
      const n = v.carried + (v.gold ? 1 : 0);
      slots.forEach((s, i) => {
        const on = i < n, g = v.gold && i === n - 1, want = on ? (g ? 'gold' : 'tail') : '';
        if (s.dataset.k === want) return; s.dataset.k = want;
        s.className = 'tt-slot' + (on ? ' on' : '') + (g ? ' gold' : '');
        s.innerHTML = on ? tailIcon(g ? GOLD : TEAM_FILL[v.enemy], 26) : '';
      });
      me.classList.toggle('full', n >= 3);
    },
    /** 덮치기 다시 쓰기(0 = 바로 됨 … 1 = 방금 씀) · 점프 · 덮칠 꼬리가 있음(단추가 숨 쉬듯 빛남) */
    setCd(lungeLeft: number, jumpLeft: number, hot: boolean) {
      cdCircle.style.strokeDashoffset = String(377 * (1 - lungeLeft));
      lunge.classList.toggle('cool', lungeLeft > 0); jump.classList.toggle('cool', jumpLeft > 0);
      lunge.classList.toggle('hot', hot && lungeLeft <= 0);
    },
    /** 등 뒤 추격자: 화면 가장자리 자리(px), 없으면 null */
    setChase(at: { x: number; y: number } | null) {
      chase.classList.toggle('on', !!at);
      if (at) { chase.style.left = at.x + 'px'; chase.style.top = at.y + 'px'; }
    },
    /** 황금 꼬리가 화면 밖이면 가장자리 자리와 방향(라디안), 아니면 null */
    setGold(at: { x: number; y: number; a: number } | null) {
      gold.classList.toggle('on', !!at);
      if (at) { gold.style.left = at.x + 'px'; gold.style.top = at.y + 'px'; (gold.lastElementChild as HTMLElement).style.transform = `rotate(${at.a}rad)`; }
    },
    /** 떠오르는 짧은 글자(뽁! · +1 · 앗!) */
    float(text: string, x: number, y: number, kind: '' | 'big' | 'sad' = '') {
      const f = el('div', 'tt-float' + (kind ? ' ' + kind : '')); f.textContent = text; f.style.left = x + 'px'; f.style.top = y + 'px';
      root.appendChild(f); setTimeout(() => f.remove(), 850);
    },
    debug(s: string | null) { dbg.textContent = s ?? ''; },
    lungeEl: lunge,
  };
}
export type TailHud = ReturnType<typeof createTailHud>;

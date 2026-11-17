// 꼬리 뺏기 흐름 화면(docs/꼬리잡기-설계.md 4장): 시작 카드 → 우리 팀 색으로 화면 닦기(1.5초) → 규칙 3컷(누르면 넘김) → 3·2·1 → (판) → "끝!" → 결과 → [한 판 더].
// 모두 Promise 를 돌려줘서 tailGame 이 차례로 기다린다. 나타남 0.25~0.35초 살짝 넘쳤다 돌아옴, 사라짐 0.15초.
import './theme';
import { catFace, tailIcon, RULE_CUTS, TEAM_FILL, TEAM_DEEP, GOLD } from './tailArt';

const CSS = `
.tf{position:fixed;inset:0;z-index:var(--gc-z-modal);display:grid;place-items:center;font-family:var(--gc-font);color:var(--gc-ink);pointer-events:auto;user-select:none;-webkit-user-select:none}
.tf.pass{pointer-events:none}
.tf.dim{background:radial-gradient(ellipse at 50% 40%,rgba(43,26,16,.18),rgba(43,26,16,.5))}
.tf.out{animation:tf-out .15s ease-in forwards}
.tf-card{width:min(340px,calc(100vw - 32px));box-sizing:border-box;background:var(--gc-paper);border-radius:28px;box-shadow:0 10px 0 rgba(74,42,20,.18),0 18px 40px rgba(43,26,16,.3);padding:22px 20px 20px;text-align:center;animation:tf-in .32s var(--gc-ease-pop)}
body.pc .tf-card,body.pc .tf-big,body.pc .tf-wipe b{zoom:var(--gc-zoom,1)}
.tf-title{display:flex;align-items:center;justify-content:center;gap:8px;font-size:40px;line-height:1.1;margin:2px 0 6px}
.tf-sub{font-size:17px;color:var(--gc-ink-sub);margin:0 0 16px;word-break:keep-all}
.tf-team{display:inline-flex;align-items:center;gap:6px;padding:4px 14px 4px 6px;border-radius:999px;color:#fff;font-size:17px;margin-bottom:18px;text-shadow:0 1px 0 rgba(74,42,20,.35)}
.tf-go{display:block;width:100%;height:68px;border:0;border-radius:22px;background:radial-gradient(circle at 50% 30%,#ffe08a,var(--gc-gold) 70%);box-shadow:0 6px 0 var(--gc-gold-lip);font:400 26px var(--gc-font);color:var(--gc-ink);cursor:pointer;transition:transform .16s var(--gc-ease-pop)}
.tf-go:active{transform:scale(.94);transition-duration:.05s}
.tf-wipe{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;animation:tf-wipe 1.5s cubic-bezier(.65,0,.35,1) forwards}
.tf-wipe b{font-weight:400;font-size:40px;color:#fff;text-shadow:0 4px 0 rgba(74,42,20,.3)}
.tf-wipe i{display:grid;place-items:center;width:168px;height:168px;border-radius:50%;background:var(--gc-paper);box-shadow:0 8px 0 rgba(74,42,20,.18);animation:tf-in .4s .25s var(--gc-ease-pop) both}
.tf-rule .pic{height:170px;background:#eaf6fb;border-radius:20px;margin:0 0 14px;overflow:hidden;animation:tf-in .3s var(--gc-ease-pop)}
.tf-rule p{font-size:20px;margin:0 0 12px;min-height:52px;line-height:1.3;word-break:keep-all}
.tf-rule p b{font-weight:400;color:var(--gc-or-deep)}
.tf-dots{display:flex;justify-content:center;gap:8px;margin-bottom:12px}
.tf-dots i{width:10px;height:10px;border-radius:50%;background:var(--gc-paper-2);transition:all .2s}
.tf-dots i.on{background:var(--gc-ink);width:24px;border-radius:5px}
.tf-skip{border:0;background:none;font:400 15px var(--gc-font);color:var(--gc-ink-sub);padding:6px 12px;cursor:pointer}
.tf-big{font-size:150px;line-height:1;color:var(--gc-paper);-webkit-text-stroke:14px var(--gc-ink);paint-order:stroke fill;text-shadow:0 10px 0 rgba(74,42,20,.3);animation:tf-num .9s var(--gc-ease-pop) forwards}
.tf-big.word{font-size:96px;color:var(--gc-gold)}
.tf-res{max-height:calc(100dvh - 24px);overflow-y:auto;overscroll-behavior:contain;padding-top:16px;padding-bottom:16px}
.tf-res h2{font-weight:400;font-size:40px;margin:0 0 2px;line-height:1.1}
.tf-res h2.win{color:var(--gc-or-deep)}.tf-res h2.lose{color:var(--gc-ink-sub)}
.tf-cats{display:flex;align-items:flex-end;justify-content:center;gap:16px;height:138px;margin:2px 0 4px}
.tf-res.has-rw .tf-cats{height:124px}
.tf-cat svg{display:block}
.tf-cat{display:flex;flex-direction:column;align-items:center;gap:2px;font-size:15px}
.tf-cat svg{transition:transform .9s var(--gc-ease-pop);transform-origin:50% 100%}
.tf-cat b{font-weight:400;font-size:24px}
.tf-cat.t0 b{color:${TEAM_DEEP[0]}}.tf-cat.t1 b{color:${TEAM_DEEP[1]}}
.tf-cat.winner{position:relative}
.tf-nat{display:flex;align-items:center;justify-content:center;gap:6px;font-size:16px;color:var(--gc-ink-sub);margin:0 0 2px;animation:tf-in .3s .25s var(--gc-ease-pop) both;word-break:keep-all}
.tf-nat b{font-weight:400;color:var(--gc-or-deep);font-size:19px}
.tf-rows{background:#fbefd9;border-radius:18px;padding:6px 14px;margin:8px 0 14px;text-align:left}
.tf-res.has-rw .tf-rows{margin-bottom:0}
.tf-res.has-rw .tf-row{height:30px}
.tf-closet{display:inline-flex;align-items:center;gap:4px;margin-top:10px;border:0;background:var(--gc-paper-2);border-radius:999px;padding:7px 14px;font:400 16px var(--gc-font);color:var(--gc-ink);cursor:pointer}
.tf-closet:active{transform:scale(.94)}
.tf-conf{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:1}
.tf-conf i{position:absolute;top:-24px;width:10px;height:16px;border-radius:3px;animation:tf-fall var(--d,2.4s) var(--w,0s) cubic-bezier(.3,.6,.6,1) forwards}
@keyframes tf-fall{0%{transform:translate(0,0) rotate(0)}100%{transform:translate(var(--x,0px),105vh) rotate(var(--r,540deg))}}
.tf-row{display:flex;align-items:center;gap:8px;font-size:17px;height:34px;animation:tf-in .3s var(--gc-ease-pop) both}
.tf-row span{flex:1}.tf-row b{font-weight:400;font-size:22px}
.tf-badge{display:inline-flex;align-items:center;gap:4px;background:var(--gc-gold);border-radius:999px;padding:3px 10px 3px 6px;font-size:15px}
@keyframes tf-in{0%{transform:scale(.7);opacity:0}70%{transform:scale(1.08);opacity:1}100%{transform:scale(1)}}
@keyframes tf-out{to{opacity:0;transform:scale(.96)}}
@keyframes tf-num{0%{transform:scale(.3);opacity:0}25%{transform:scale(1.15);opacity:1}40%{transform:scale(1)}85%{opacity:1}100%{transform:scale(1.05);opacity:0}}
@keyframes tf-wipe{0%{clip-path:inset(0 100% 0 0)}20%{clip-path:inset(0 0 0 0)}80%{clip-path:inset(0 0 0 0)}100%{clip-path:inset(0 0 0 100%)}}
@media (prefers-reduced-motion:reduce){.tf-card,.tf-big,.tf-wipe svg{animation-duration:.01s}.tf-conf{display:none}}
`;

const el = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', html = '') => { const e = document.createElement(t); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const TEAM_NAME = ['주황', '파랑'] as const;

export interface ResultView {
  myTeam: 0 | 1; win: 0 | 1 | -1; score: [number, number];
  gain: number; // 이번 판 전국 고양이 성장 몫(두 팀 점수 합, 이긴 팀 1.5배 — shared/tailTag nationalGain). 서버가 없어 지금은 이 판 값만 보임
  steals: number; delivers: number; badge: string | null; // 내 기록 · 으뜸 이름(없으면 null)
  // reward hook: 보상 조각(src/ui/rewardCard.ts rewardBlock). 있으면 내 기록 아래·[한 판 더] 위에 붙는다
  reward?: HTMLElement;
  /** 광장에서 왔으면 주 단추 글자(예: '광장으로'). 있으면 [한 판 더]는 작은 단추로 */
  back?: string;
}

/** 이긴 팀 색 색종이(한 번, DOM 40개, 2.5초 뒤 지움). 비기면 두 팀 색 */
function confetti(host: HTMLElement, win: 0 | 1 | -1) {
  const box = el('div', 'tf-conf'), cols = win === -1 ? [TEAM_FILL[0], TEAM_FILL[1], GOLD] : [TEAM_FILL[win], TEAM_FILL[win], GOLD, '#FFF6E3'];
  for (let i = 0; i < 40; i++) {
    const c = el('i'); c.style.left = (Math.random() * 100) + '%'; c.style.background = cols[i % cols.length];
    c.style.setProperty('--d', (1.8 + Math.random() * 1.2).toFixed(2) + 's'); c.style.setProperty('--w', (Math.random() * 0.5).toFixed(2) + 's');
    c.style.setProperty('--x', ((Math.random() - 0.5) * 160).toFixed(0) + 'px'); c.style.setProperty('--r', ((Math.random() - 0.5) * 1440).toFixed(0) + 'deg');
    if (i % 3 === 0) { c.style.width = '8px'; c.style.height = '8px'; c.style.borderRadius = '50%'; }
    box.append(c);
  }
  host.prepend(box); setTimeout(() => box.remove(), 3400);
}

export function createTailFlow(o: { tap(): void; closet?(): Promise<void> }) {
  if (!document.getElementById('tf-css')) { const s = el('style'); s.id = 'tf-css'; s.textContent = CSS; document.head.appendChild(s); }
  let cur: HTMLElement | null = null;
  function open(cls: string): HTMLElement {
    close();
    cur = el('div', 'tf ' + cls); document.body.appendChild(cur); return cur;
  }
  function close() { const c = cur; if (!c) return; cur = null; c.classList.add('out'); setTimeout(() => c.remove(), 160); }
  const click = (b: HTMLElement) => new Promise<void>((r) => b.addEventListener('click', () => { o.tap(); r(); }, { once: true }));

  return {
    close,
    /** 시작 카드: 제목 · 한 줄 · 내 팀 · [시작] */
    async start(myTeam: 0 | 1) {
      const f = open('dim');
      const c = el('div', 'tf-card');
      c.innerHTML = `<div class="tf-title">${tailIcon(TEAM_FILL[1], 46)}꼬리 뺏기</div><p class="tf-sub">상대 꼬리를 뺏어 가운데 고양이에게 갖다 줘요</p>`;
      const tm = el('div', 'tf-team', `${catFace(myTeam, 30)}나는 ${TEAM_NAME[myTeam]} 팀`); tm.style.background = TEAM_FILL[myTeam];
      const go = el('button', 'tf-go', '시작'); go.type = 'button';
      c.append(tm, go);
      if (o.closet) { // 옷장(꾸미기): 닫으면 이 카드로 돌아옴
        const cl = el('button', 'tf-closet', `${tailIcon(GOLD, 20, 'rgba(74,42,20,.35)')}옷장`); cl.type = 'button';
        cl.addEventListener('click', () => { o.tap(); void o.closet!(); });
        c.append(cl);
      }
      f.append(c);
      await click(go); close();
    },
    /** 우리 팀 색으로 화면 닦기 */
    async team(myTeam: 0 | 1) {
      const f = open('pass');
      const w = el('div', 'tf-wipe', `<i class="tf-badge-face">${catFace(myTeam, 112)}</i><b>우리 팀은 ${TEAM_NAME[myTeam]}!</b>`); w.style.background = TEAM_FILL[myTeam];
      f.append(w); await wait(1500); close();
    },
    /** 규칙 3컷(각 1.4초, 누르면 다음, 건너뛰기) */
    async rules() {
      const f = open('dim');
      const c = el('div', 'tf-card tf-rule'), pic = el('div', 'pic'), line = el('p'), dots = el('div', 'tf-dots', '<i></i><i></i><i></i>');
      const skip = el('button', 'tf-skip', '건너뛰기'); skip.type = 'button';
      c.append(pic, line, dots, skip); f.append(c);
      let i = 0, done = false, next: () => void = () => {};
      const show = () => { pic.innerHTML = RULE_CUTS[i][0]; line.innerHTML = RULE_CUTS[i][1]; dots.querySelectorAll('i').forEach((d, k) => d.classList.toggle('on', k === i)); pic.style.animation = 'none'; void pic.offsetWidth; pic.style.animation = ''; };
      skip.addEventListener('click', (e) => { e.stopPropagation(); o.tap(); done = true; next(); });
      f.addEventListener('click', () => { o.tap(); next(); });
      for (; i < 3 && !done; i++) {
        show();
        await new Promise<void>((r) => { next = r; setTimeout(r, 1700); });
      }
      close();
    },
    /** 큰 숫자·낱말 하나(3·2·1·시작!·끝!) */
    async big(text: string, ms = 900) {
      const f = open('pass');
      f.append(el('div', 'tf-big' + (text.length > 1 ? ' word' : ''), text));
      await wait(ms); close();
    },
    /** 결과: 이김/짐 → 두 팀 점수 → 전국 고양이가 자란 몫 한 줄 → 내 기록 + 으뜸 → [한 판 더] */
    async result(v: ResultView) {
      const f = open('dim');
      const c = el('div', 'tf-card tf-res' + (v.reward ? ' has-rw' : ''));
      if (v.win !== -1 && v.win === v.myTeam) confetti(f, v.win); else if (v.win === -1) confetti(f, -1);
      const head = v.win === -1 ? '비겼다!' : v.win === v.myTeam ? '이겼다!' : '아쉽게 졌다';
      const h = el('h2', v.win === -1 ? '' : v.win === v.myTeam ? 'win' : 'lose', head);
      const cats = el('div', 'tf-cats'), mx = Math.max(v.score[0], v.score[1], 1);
      for (const t of [0, 1] as const) {
        const k = 0.5 + 0.5 * Math.sqrt(v.score[t] / mx);
        const box = el('div', `tf-cat t${t}${v.win === t ? ' winner' : ''}`, `${catFace(t, v.reward ? 76 : 96)}<b>${v.score[t]}점</b><span>${t === v.myTeam ? '우리 팀' : '상대 팀'}</span>`);
        const svg = box.querySelector('svg')!; svg.style.transform = 'scale(.3)';
        setTimeout(() => { svg.style.transform = `scale(${k})`; }, 120 + t * 120);
        cats.append(box);
      }
      const rows = el('div', 'tf-rows');
      rows.innerHTML = `<div class="tf-row" style="animation-delay:.35s">${tailIcon(TEAM_FILL[v.myTeam === 0 ? 1 : 0], 26)}<span>뺏은 꼬리</span><b>${v.steals}</b></div>`
        + `<div class="tf-row" style="animation-delay:.5s">${catFace(v.myTeam, 26)}<span>갖다 준 꼬리</span><b>${v.delivers}</b></div>`
        + `<div class="tf-row" style="animation-delay:.65s">${v.badge ? `<span class="tf-badge">${tailIcon(GOLD, 20, 'rgba(74,42,20,.35)')}${v.badge}</span><span></span>` : '<span style="color:var(--gc-ink-sub)">다음엔 으뜸을 노려 봐요</span>'}</div>`;
      const again = el('button', v.back ? 'tf-closet' : 'tf-go', '한 판 더'); again.type = 'button';
      const home = v.back ? el('button', 'tf-go', v.back) : null; if (home) home.type = 'button';
      const nat = el('p', 'tf-nat', `${tailIcon(GOLD, 22, 'rgba(74,42,20,.35)')}<span>전국 고양이가 <b>+${Math.round(v.gain * 10) / 10}</b> 자랐어요</span>`);
      c.append(h, cats, nat, rows, ...(v.reward ? [v.reward] : []), ...(home ? [home] : []), again); f.append(c); // reward hook: 보상 조각 자리
      const r = await Promise.race([click(again).then(() => 'again' as const), ...(home ? [click(home).then(() => 'back' as const)] : [])]);
      if (r === 'again') close();
      return r;
    },
  };
}
export type TailFlow = ReturnType<typeof createTailFlow>;

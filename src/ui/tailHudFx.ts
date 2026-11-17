// 꼬리 뺏기 판 화면 덧붙이기(tailHud 옆): 알림 한 줄(처음 10초 안내·"뒤로 돌아가요!") · 꼬리 2개 이상 든 사람 머리 위 개수 배지 ·
// 갖다 준 점수가 팀 점수로 날아가는 칩 · 꼬리를 들었을 때 가운데 고양이 방향(화면 밖이면 가장자리 화살).
// 모두 DOM 몇 개를 돌려 쓴다(배지 8 · 칩 8). 숫자 모양은 tailHud 와 같은 크림 판 + 진갈색.
import './theme';
import { catFace, tailIcon, TEAM_FILL, GOLD } from './tailArt';

const CSS = `
.tt-hint{position:absolute;left:50%;top:calc(130px + env(safe-area-inset-top));transform:translateX(-50%) scale(.6);opacity:0;padding:9px 18px;border-radius:999px;background:var(--gc-ink);color:var(--gc-paper);
  font-size:20px;line-height:1.15;white-space:nowrap;box-shadow:0 6px 16px rgba(43,26,16,.3);transition:transform .28s var(--gc-ease-pop),opacity .15s}
.tt-hint.on{transform:translateX(-50%) scale(1);opacity:1}
.tt-hint b{font-weight:400;color:var(--gc-gold)}
body.pc .tt-hint{zoom:var(--gc-zoom,1)}
.tt-bdg{position:absolute;left:0;top:0;display:none;align-items:center;gap:1px;height:26px;padding:0 8px 0 3px;border-radius:999px;background:var(--gc-paper);box-shadow:0 2px 6px rgba(43,26,16,.3);
  font-size:18px;line-height:1;color:var(--gc-ink);will-change:transform}
.tt-bdg.on{display:flex}
.tt-bdg.gold{background:var(--gc-gold)}
.tt-chip{position:absolute;left:0;top:0;display:grid;place-items:center;min-width:44px;height:36px;padding:0 8px;border-radius:999px;color:#fff;font-size:22px;line-height:1;
  text-shadow:0 2px 0 rgba(74,42,20,.35);box-shadow:0 3px 10px rgba(43,26,16,.3);pointer-events:none;will-change:transform,opacity}
.tt-home{position:absolute;width:56px;height:56px;margin:-28px;border-radius:50%;background:var(--gc-paper);box-shadow:0 0 0 4px rgba(255,201,74,.55),0 6px 14px rgba(74,42,20,.3);display:none;place-items:center}
.tt-home.on{display:grid;animation:tt-bob .7s ease-in-out infinite alternate}
.tt-home u{position:absolute;inset:0}
.tt-home u::after{content:"";position:absolute;right:-18px;top:50%;margin-top:-10px;border:10px solid transparent;border-left:14px solid var(--gc-ink);border-right:0}
@media (prefers-reduced-motion:reduce){.tt-home.on{animation:none}}
`;

const el = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', html = '') => { const e = document.createElement(t); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };

/** 머리 위 배지 하나: 화면 자리 · 든 꼬리 수 · 꼬리 색(누구 꼬리) · 황금 포함 */
export interface Badge { x: number; y: number; n: number; team: 0 | 1; gold: boolean }

export function createTailHudFx(root: HTMLElement, myTeam: 0 | 1, scoreEl: (t: 0 | 1) => HTMLElement) {
  if (!document.getElementById('tt-hudfx-css')) { const s = el('style'); s.id = 'tt-hudfx-css'; s.textContent = CSS; document.head.appendChild(s); }
  const hint = el('div', 'tt-hint');
  const home = el('div', 'tt-home', catFace(myTeam, 40) + '<u></u>');
  const badges = Array.from({ length: 8 }, () => el('div', 'tt-bdg'));
  root.append(home, ...badges, hint);
  let hintKey = '', hintT = 0;
  let flying = 0;

  return {
    /** 알림 한 줄(html). sec 동안, 같은 글이면 다시 띄우지 않고 시간만 늘림. null = 지금 것 끄기 */
    hint(html: string | null, sec = 3) {
      if (html === null) { hintT = 0; hint.classList.remove('on'); hintKey = ''; return; }
      if (html !== hintKey) { hintKey = html; hint.innerHTML = html; hint.classList.remove('on'); void hint.offsetWidth; }
      hint.classList.add('on'); hintT = Math.max(hintT, sec);
    },
    /** 매 프레임: 알림 시간 */
    tick(dt: number) { if (hintT > 0 && (hintT -= dt) <= 0) { hint.classList.remove('on'); hintKey = ''; } },
    /** 머리 위 배지들(최대 8) */
    setBadges(list: Badge[]) {
      badges.forEach((b, i) => {
        const v = list[i];
        b.classList.toggle('on', !!v);
        if (!v) return;
        const key = `${v.n}|${v.team}|${v.gold}`;
        if (b.dataset.k !== key) { b.dataset.k = key; b.className = 'tt-bdg on' + (v.gold ? ' gold' : ''); b.innerHTML = `${tailIcon(v.gold ? GOLD : TEAM_FILL[v.team], 22)}×${v.n}`; }
        b.style.transform = `translate(${Math.round(v.x)}px,${Math.round(v.y)}px) translate(-50%,-100%)`;
      });
    },
    /** 갖다 준 점수 칩: 화면 (x,y)에서 팀 점수로 날아가 닿으면 arrive(). 너무 많으면 바로 arrive */
    scoreFly(x: number, y: number, team: 0 | 1, text: string, arrive: () => void) {
      if (flying >= 8) { arrive(); return; }
      const to = scoreEl(team).getBoundingClientRect(), tx = to.left + to.width / 2, ty = to.top + to.height / 2;
      const c = el('div', 'tt-chip'); c.textContent = text; c.style.background = TEAM_FILL[team];
      root.appendChild(c); flying++;
      const a = c.animate([
        { transform: `translate(${x}px,${y}px) translate(-50%,-50%) scale(.4)`, opacity: 0 },
        { transform: `translate(${x}px,${y - 34}px) translate(-50%,-50%) scale(1.15)`, opacity: 1, offset: 0.22 },
        { transform: `translate(${(x + tx) / 2}px,${Math.min(y, ty) - 30}px) translate(-50%,-50%) scale(1)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${tx}px,${ty}px) translate(-50%,-50%) scale(.55)`, opacity: 0.9 },
      ], { duration: 720, easing: 'cubic-bezier(.45,0,.55,1)' });
      let done = false;
      const fin = () => { if (done) return; done = true; flying--; c.remove(); arrive(); };
      a.onfinish = fin; setTimeout(fin, 900); // 숨긴 탭 등에서 애니메이션이 안 끝나도
    },
    /** 꼬리를 들었을 때 가운데 고양이가 화면 밖이면 가장자리 자리·방향, 아니면 null */
    setHome(at: { x: number; y: number; a: number } | null) {
      home.classList.toggle('on', !!at);
      if (at) { home.style.left = at.x + 'px'; home.style.top = at.y + 'px'; (home.lastElementChild as HTMLElement).style.transform = `rotate(${at.a}rad)`; }
    },
  };
}
export type TailHudFx = ReturnType<typeof createTailHudFx>;

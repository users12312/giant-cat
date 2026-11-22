// 거실 놀이 한 판(하루): 위쪽 엉망 게이지 + 남은 시간. 떨어뜨리기·쓰러뜨리기·깨기·말썽으로 차고, 짧은 사이에 이어지면 연쇄(+N)로 더 참.
// 아빠가 하나 치우면 조금 내려감. 가득 차면 승리(아빠가 소파에 털썩 드러누움 = giveUp), 시간이 다 되면 아빠 품에서 TV 보는 마무리.
// 끝나면 결과 카드(최고 연쇄·걸린 시간·깨진 물건·아빠 한숨) + [한 판 더]. 숫자 shared/rules/houseMission.ts round
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import type { CatPlayer } from '../catmove/catPlayer';

const RR = RULES.houseMission.round;
type Kind = keyof typeof RR.add;
const CSS = `
.hr-top span{white-space:nowrap}
.hr-top{position:fixed;left:50%;top:calc(10px + env(safe-area-inset-top));transform:translateX(-50%);z-index:21;display:flex;align-items:center;gap:8px;
  background:rgba(255,248,236,.86);border-radius:999px;padding:6px 12px;font:700 13px system-ui,"Malgun Gothic",sans-serif;color:#3b322b;box-shadow:0 2px 10px rgba(60,40,20,.15);pointer-events:none}
.hr-bar{width:min(34vw,220px);height:12px;border-radius:999px;background:#eadccb;overflow:hidden;position:relative}
.hr-bar i{position:absolute;inset:0;width:0;border-radius:999px;background:linear-gradient(90deg,#f6c453,#ef8a3a 60%,#e2553f);transition:width .35s cubic-bezier(.3,1.4,.6,1)}
.hr-bar.hot i{animation:hr-glow .6s}
@keyframes hr-glow{50%{filter:brightness(1.35)}}
.hr-time{min-width:34px;text-align:right;font-variant-numeric:tabular-nums}
.hr-time.low{color:#d24c3c}
.hr-pop{position:fixed;left:50%;top:32%;transform:translateX(-50%);z-index:22;font:900 30px system-ui,"Malgun Gothic",sans-serif;color:#ef8a3a;
  -webkit-text-stroke:5px #fff8ee;paint-order:stroke fill;pointer-events:none;opacity:0}
.hr-pop.on{animation:hr-pop 1.1s ease-out}
@keyframes hr-pop{0%{opacity:0;transform:translate(-50%,8px) scale(.6)}15%{opacity:1;transform:translate(-50%,0) scale(1.25)}35%{transform:translate(-50%,0) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-14px)}}
.hr-fade{position:fixed;inset:0;z-index:35;background:radial-gradient(circle at 50% 60%,rgba(255,196,120,.55),rgba(40,22,10,.85));opacity:0;pointer-events:none;transition:opacity 1s;
  display:flex;align-items:center;justify-content:center;font:700 20px/1.6 system-ui,"Malgun Gothic",sans-serif;color:#fff3e0;text-align:center;text-shadow:0 2px 8px rgba(0,0,0,.5)}
.hr-fade.on{opacity:1}
.hr-card{position:fixed;left:0;right:0;bottom:0;display:none;justify-content:center;padding:0 16px 18px;z-index:40;pointer-events:none}
.hr-card.on{display:flex;animation:hrUp .35s ease-out}
@keyframes hrUp{from{transform:translateY(40px);opacity:0}to{transform:none;opacity:1}}
.hr-card>div{pointer-events:auto;background:#fff8ee;border-radius:22px;padding:16px 22px;text-align:center;font:600 14px/1.5 system-ui,"Malgun Gothic",sans-serif;color:#3b322b;box-shadow:0 8px 30px rgba(40,20,10,.3);min-width:240px;max-width:360px}
@media (min-width:900px) and (orientation:landscape){.hr-card{left:auto;right:28px;top:0;bottom:0;align-items:center;padding:0}.hr-card>div{padding:20px 24px;font-size:15px}}
.hr-card h2{margin:0 0 4px;font-size:22px}
.hr-card table{margin:8px auto 0;border-collapse:collapse}
.hr-card td{padding:2px 8px;text-align:left}
.hr-card td+td{text-align:right;font-weight:800}
.hr-card button{margin-top:14px;font:700 16px system-ui,"Malgun Gothic",sans-serif;padding:11px 24px;border-radius:999px;border:3px solid #4A2A14;background:#FFC94A;color:#4A2A14;box-shadow:0 3px 0 #4A2A14}
body.clean .hr-top{display:none}
`;

export interface RoundHooks {
  player: CatPlayer;
  /** 아빠 기분(없으면 null) · 아빠 항복 장면(없으면 대역) */
  mood(): string | null;
  giveUp(): boolean;
  /** 아빠가 고양이를 안고 TV 보는 마무리(없으면 대역 글) */
  cuddle(): boolean;
  restart(): void;
  /** 끝 장면: 잠깐 어두워졌다가 소파 쪽 넓은 고정 시점으로(회전 없음) */
  cinema?(kind: 'win' | 'lose'): void;
}

export function createRound(h: RoundHooks) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const top = document.createElement('div'); top.className = 'hr-top';
  top.innerHTML = '<span>엉망</span><div class="hr-bar"><i></i></div><span class="hr-time">6:00</span>';
  const pop = document.createElement('div'); pop.className = 'hr-pop';
  const fade = document.createElement('div'); fade.className = 'hr-fade';
  const card = document.createElement('div'); card.className = 'hr-card';
  card.innerHTML = '<div><h2></h2><p class="sub"></p><table></table><button>한 판 더</button></div>';
  document.body.append(top, pop, fade, card);
  const fill = top.querySelector('.hr-bar i') as HTMLElement, bar = top.querySelector('.hr-bar') as HTMLElement, clock = top.querySelector('.hr-time') as HTMLElement;

  let mess = 0, t = 0, over: 'win' | 'lose' | null = null;
  let chain = 0, chainT = -99, best = 0, broken = 0, sighs = 0, lastMood: string | null = null;
  function show() {
    fill.style.width = `${Math.min(100, mess / RR.full * 100)}%`;
    const left = Math.max(0, RR.day - t);
    clock.textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    clock.classList.toggle('low', left < 30);
  }
  function popUp(text: string) {
    pop.textContent = text;
    pop.classList.remove('on'); void pop.offsetWidth; pop.classList.add('on');
  }
  function end(kind: 'win' | 'lose') {
    if (over) return;
    over = kind;
    const sec = Math.round(t);
    const rows: [string, string][] = [['최고 연쇄', `${best}`], ['걸린 시간', `${Math.floor(sec / 60)}분 ${sec % 60}초`], ['깨진 물건', `${broken}개`], ['아빠 한숨', `${sighs}번`]];
    (card.querySelector('h2') as HTMLElement).textContent = kind === 'win' ? '아빠가 항복했어요!' : '오늘 하루 끝';
    (card.querySelector('.sub') as HTMLElement).textContent = kind === 'win' ? '집이 엉망이 됐어요. 아빠는 소파에 누워 버렸어요.' : '저녁이에요. 아빠 품에서 TV를 봤어요.';
    (card.querySelector('table') as HTMLElement).innerHTML = rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
    h.cinema?.(kind);
    if (kind === 'win') {
      const real = h.giveUp();
      setTimeout(() => { card.classList.add('on'); h.player.sfx.done(); }, real ? 4500 : 1500); // 0.5초 넘어가기 + 드러눕는 모습 약 4초
    } else {
      const real = h.cuddle();
      if (!real) { fade.textContent = '저녁이 됐어요.\n아빠 품에 안겨 TV를 봐요.'; fade.style.whiteSpace = 'pre-line'; fade.classList.add('on'); }
      setTimeout(() => { card.classList.add('on'); h.player.sfx.done(); }, real ? 7000 : 2600); // 아빠가 고양이를 안고 소파에 앉기까지
    }
  }
  (card.querySelector('button') as HTMLButtonElement).onclick = () => {
    card.classList.remove('on'); fade.classList.remove('on');
    mess = 0; t = 0; over = null; chain = 0; chainT = -99; best = 0; broken = 0; sighs = 0;
    h.restart(); show();
  };
  show();

  return {
    get over() { return over; },
    /** 말썽이 일어남(물건 떨어짐·쓰러짐·깨짐·말썽 완료) */
    add(kind: Kind, _at?: THREE.Vector3, worth = 1) {
      if (over) return;
      if (kind === 'break') broken++;
      if (t - chainT <= RR.chainWindow) chain++; else chain = 1;
      chainT = t;
      best = Math.max(best, chain);
      mess += RR.add[kind] * worth * Math.min(RR.chainMax, 1 + RR.chainBonus * (chain - 1));
      if (chain >= 2) popUp(`+${chain}`);
      bar.classList.remove('hot'); void bar.offsetWidth; bar.classList.add('hot');
      show();
      if (mess >= RR.full) end('win');
    },
    /** 아빠가 하나 치움 */
    cleaned() { if (!over) { mess = Math.max(0, mess - RR.cleanup); show(); } },
    /** 아빠가 스스로 드러누움(집사 쪽 규칙) → 가득 찬 것으로 */
    forceWin() { if (!over) { mess = RR.full; show(); end('win'); } },
    update(dt: number) {
      const m = h.mood();
      if (m === 'sigh' && lastMood !== 'sigh') sighs++;
      lastMood = m;
      if (over) return;
      t += dt;
      if (t >= RR.day) end('lose');
      show();
    },
    stats: () => ({ mess, t, chain, best, broken, sighs, over }),
    /** 시험용: 하루 시계를 이 초로 */
    skipTo(sec: number) { t = sec; },
  };
}
export type Round = ReturnType<typeof createRound>;

// 거실 놀이 한 판(하루): 위쪽 말썽 게이지(11-26 사장님: 크기 게이지 대신 · '말썽' · 구간 눈금 막대 · 지금 크기 이름) + 남은 시간 + 아빠 얼굴.
// 떨어뜨리기·쓰러뜨리기·깨기·먹기로 차고(catGrow 점수), 짧은 사이에 이어지면 연쇄(+N)로 더 참. 눈금(구간)을 지나면 '쑥' 자람(아기 → 청소년 → 어른).
// 가득 = onFull(catHouse → 현관 탈출 장면 houseEscape → 시장). 잡히면 게이지 조금 깎임(lost). 시간이 다 되면 아빠 품에서 TV 보는 마무리.
// 끝나면 결과 카드(크기·말썽·가장 큰 것·걸린 시간·깨진 물건·아빠 한숨·잡힘) + [한 판 더]. 숫자 shared/rules/houseMission.ts round·grow
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { STORY_RULES } from '../../shared/rules/story';
import type { CatPlayer } from '../catmove/catPlayer';
import { itemRule, type Grow } from './catGrow';
import { stamp } from '../../src/ui/stamps';

const RR = RULES.houseMission.round;
/** 말썽 도장(src/ui/stamps.ts): 물건 사건 → 도장 id */
function stampOf(kind: Kind, id?: string) {
  if (kind === 'fall' || kind === 'break') stamp('h_fall');
  if (!id) return;
  if (kind === 'break' && /^(mug|cup)/.test(id)) stamp('h_cup');
  if (kind === 'break' && /plant|succulent/.test(id)) stamp('h_plant');
  if (id === 'tv' && kind !== 'mission') stamp('h_tv');
  if (id === 'laptop' && kind !== 'mission') stamp('h_laptop');
}
type Kind = 'fall' | 'topple' | 'break' | 'mission';
const CSS = `
.hr-top span{white-space:nowrap}
.hr-top{position:fixed;left:50%;top:calc(10px + env(safe-area-inset-top));transform:translateX(-50%);z-index:21;display:flex;align-items:center;gap:8px;
  background:rgba(255,248,236,.86);border-radius:999px;padding:6px 12px;font:700 13px system-ui,"Malgun Gothic",sans-serif;color:#3b322b;box-shadow:0 2px 10px rgba(60,40,20,.15);pointer-events:none}
.hr-bar{width:min(30vw,240px);height:12px;border-radius:999px;background:#eadccb;overflow:hidden;position:relative}
.hr-bar u{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:rgba(255,248,236,.95);z-index:1}
.hr-bar i{position:absolute;inset:0;width:0;border-radius:999px;background:linear-gradient(90deg,#f6c453,#ef8a3a 60%,#e2553f);transition:width .35s cubic-bezier(.3,1.4,.6,1)}
.hr-bar.hot i{animation:hr-glow .6s}
@keyframes hr-glow{50%{filter:brightness(1.35)}}
.hr-time{min-width:34px;text-align:right;font-variant-numeric:tabular-nums}
.hr-stg{min-width:44px;text-align:center;color:#c2611f;font-weight:900;white-space:nowrap;font-size:12px}
.hr-top.max .hr-bar i{background:linear-gradient(90deg,#ffd27a,#ffb347);animation:hr-glow 1.2s infinite}
.hr-top.grow{animation:hr-big .6s}
@keyframes hr-big{30%{transform:translateX(-50%) scale(1.12)}}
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
.hr-card>div{pointer-events:auto;background:#fff8ee;border-radius:22px;padding:16px 22px;text-align:center;word-break:keep-all;font:600 14px/1.5 system-ui,"Malgun Gothic",sans-serif;color:#3b322b;box-shadow:0 8px 30px rgba(40,20,10,.3);min-width:240px;max-width:360px}
@media (min-width:900px) and (orientation:landscape){.hr-card{left:auto;right:28px;top:0;bottom:0;align-items:center;padding:0}.hr-card>div{padding:20px 24px;font-size:15px}}
.hr-card h2{margin:0 0 4px;font-size:22px}
.hr-card table{margin:8px auto 0;border-collapse:collapse}
.hr-card td{padding:2px 8px;text-align:left}
.hr-card td+td{text-align:right;font-weight:800}
.hr-card button{margin-top:14px;font:700 16px system-ui,"Malgun Gothic",sans-serif;padding:11px 24px;border-radius:999px;border:3px solid #4A2A14;background:#FFC94A;color:#4A2A14;box-shadow:0 3px 0 #4A2A14}
.hr-hint{position:fixed;left:50%;top:calc(50px + env(safe-area-inset-top));transform:translateX(-50%);z-index:21;background:#ffc94a;color:#4a2a14;border-radius:999px;padding:4px 12px;
  font:800 13px system-ui,"Malgun Gothic",sans-serif;box-shadow:0 2px 8px rgba(60,40,20,.2);pointer-events:none;display:none;white-space:nowrap}
.hr-hint.on{display:block;animation:hr-glow 1.4s infinite}
body.clean .hr-top,body.clean .hr-hint{display:none}
.hr-dad{width:24px;height:24px;flex:none;display:block}
.hr-dad.up{animation:hr-bump .5s}
@keyframes hr-bump{40%{transform:scale(1.35)}}
.hr-time.held{color:#d24c3c;animation:hr-glow .7s infinite}
`;
/** 아빠 경계도 얼굴(0 초록 웃음 · 1 노랑 무표정 · 2 빨강 찡그림 + 눈썹) */
const DAD = ['#8cc58a', '#f2c14e', '#e5674f'].map((bg, i) => `<svg viewBox="0 0 24 24" width="24" height="24"><circle cx="12" cy="12" r="12" fill="${bg}"/>` +
  '<circle cx="12" cy="13" r="7.6" fill="#f6d9bb"/><path d="M4.6 11.6a7.6 7.2 0 0 1 14.8 0c-2.2-2.6-4.6-3.4-7.4-3.4s-5.2.8-7.4 3.4z" fill="#4a3a30"/>' +
  '<circle cx="9.3" cy="13.2" r="1" fill="#3b322b"/><circle cx="14.7" cy="13.2" r="1" fill="#3b322b"/>' +
  [`<path d="M9.4 16.2q2.6 2 5.2 0" stroke="#3b322b" stroke-width="1.2" fill="none" stroke-linecap="round"/>`,
    `<path d="M9.6 16.8h4.8" stroke="#3b322b" stroke-width="1.2" stroke-linecap="round"/>`,
    `<path d="M9.4 17.4q2.6-2 5.2 0M8 11.4l2.6 1M16 11.4l-2.6 1" stroke="#3b322b" stroke-width="1.2" fill="none" stroke-linecap="round"/>`][i] + '</svg>');

export interface RoundHooks {
  player: CatPlayer;
  /** 아빠 기분(없으면 null) · 아빠 항복 장면(없으면 대역) */
  mood(): string | null;
  /** (있으면) 아빠 경계도 단계 0 초록 · 1 노랑 · 2 빨강 — 화면 위 아빠 얼굴 */
  alert?(): number;
  giveUp(): boolean;
  /** 아빠가 고양이를 안고 TV 보는 마무리(없으면 대역 글) */
  cuddle(): boolean;
  restart(): void;
  /** 끝 장면: 잠깐 어두워졌다가 소파 쪽 넓은 고정 시점으로(회전 없음) */
  cinema?(kind: 'win' | 'lose'): void;
  /** 말썽 게이지·커지는 순간(catGrow) · 물건 이름(결과 카드 '가장 큰 것') */
  grow: Grow;
  labelOf?(id: string): string | undefined;
  /** 물건 무게(kg): '가장 큰 것' = 넘어뜨린 것 중 가장 무거운 것 */
  massOf?(id: string): number | undefined;
}

export function createRound(h: RoundHooks) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const top = document.createElement('div'); top.className = 'hr-top';
  top.innerHTML = '<span>말썽</span><div class="hr-bar"><i></i>' + h.grow.marks().map((m) => `<u style="left:${(m * 100).toFixed(1)}%"></u>`).join('') + '</div><b class="hr-stg"></b><span class="hr-time">6:00</span><span class="hr-dad" title="아빠 경계"></span>';
  const pop = document.createElement('div'); pop.className = 'hr-pop';
  const hint = document.createElement('div'); hint.className = 'hr-hint'; hint.textContent = '말썽 가득!'; // 가득 찬 순간(곧 현관 탈출 장면)
  const fade = document.createElement('div'); fade.className = 'hr-fade';
  const card = document.createElement('div'); card.className = 'hr-card';
  card.innerHTML = '<div><h2></h2><p class="sub"></p><table></table><button>한 판 더</button></div>';
  document.body.append(top, pop, hint, fade, card);
  const fill = top.querySelector('.hr-bar i') as HTMLElement, bar = top.querySelector('.hr-bar') as HTMLElement, clock = top.querySelector('.hr-time') as HTMLElement;
  const dad = top.querySelector('.hr-dad') as HTMLElement;
  let dadLv = -1;
  const stg = top.querySelector('.hr-stg') as HTMLElement;
  const G = h.grow;

  let t = 0, over: 'win' | 'lose' | null = null, frozen = false; // frozen = 탈출 장면(현관 → 골목) 도는 동안 시계·끝 판정 멈춤
  const againFns: (() => void)[] = [], fullFns: (() => void)[] = [];
  let chain = 0, chainT = -99, best = 0, broken = 0, sighs = 0, caughtN = 0, lastMood: string | null = null, biggest = { pts: -1, label: '' };
  function show() {
    fill.style.width = `${Math.min(100, G.total * 100)}%`;
    stg.textContent = G.name();
    top.classList.toggle('max', G.maxed);
    hint.classList.toggle('on', G.maxed && !over && !frozen);
    const left = Math.max(0, RR.day - t);
    clock.textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    clock.classList.toggle('low', left < 30);
    clock.classList.toggle('held', h.player.held); // 아빠 품에 안겨 있는 동안에도 시계는 흐름(그 시간을 잃음)
    const lv = h.alert?.() ?? -1;
    dad.style.display = lv < 0 ? 'none' : '';
    if (lv >= 0 && lv !== dadLv) { if (lv > dadLv && dadLv >= 0) { dad.classList.remove('up'); void dad.offsetWidth; dad.classList.add('up'); } dadLv = lv; dad.innerHTML = DAD[lv]; }
  }
  function popUp(text: string) {
    pop.textContent = text;
    pop.classList.remove('on'); void pop.offsetWidth; pop.classList.add('on');
  }
  /** quiet = 탈출 장면(현관 → 골목) 뒤: 아빠 항복 장면·시점 넘김 없이 카드만 */
  function end(kind: 'win' | 'lose', quiet = false, showCard = true) {
    if (over) return;
    over = kind;
    const sec = Math.round(t);
    const rows: [string, string][] = [['크기', G.name()], ['말썽', `${Math.round(G.total * 100)}%`], ['가장 큰 것', biggest.label || '없음'], ['최고 연쇄', `${best}`], ['걸린 시간', `${Math.floor(sec / 60)}분 ${sec % 60}초`], ['깨진 물건', `${broken}개`], ['아빠 한숨', `${sighs}번`], ['잡힘', `${caughtN}번`]];
    (card.querySelector('h2') as HTMLElement).textContent = kind === 'lose' ? '오늘 하루 끝' : quiet ? '집을 빠져나갔어요!' : '아빠가 항복했어요!';
    (card.querySelector('.sub') as HTMLElement).textContent = kind === 'lose' ? `저녁이에요. 아빠 품에서 TV를 봤어요. ${STORY_RULES.lines.houseLose}` : quiet ? '아빠가 쓰레기 버리러 문을 연 틈에 쏙! 처음 보는 골목이에요.' : '집이 엉망이 됐어요. 아빠는 소파에 누워 버렸어요.';
    (card.querySelector('table') as HTMLElement).innerHTML = rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
    if (quiet) { if (showCard) setTimeout(() => { card.classList.add('on'); h.player.sfx.done(); }, 400); return; } // card false = 카드 없이(시장으로 이어짐)
    h.cinema?.(kind);
    if (kind === 'win') {
      const real = h.giveUp();
      setTimeout(() => { card.classList.add('on'); h.player.sfx.done(); }, real ? 4500 : 1500); // 0.5초 넘어가기 + 드러눕는 모습 약 4초
    } else {
      stamp('h_night'); // 하루 끝: 아빠 품에서 TV
      const real = h.cuddle();
      if (!real) { fade.textContent = '저녁이 됐어요.\n아빠 품에 안겨 TV를 봐요.'; fade.style.whiteSpace = 'pre-line'; fade.classList.add('on'); }
      setTimeout(() => { card.classList.add('on'); h.player.sfx.done(); }, real ? 7000 : 2600); // 아빠가 고양이를 안고 소파에 앉기까지
    }
  }
  (card.querySelector('button') as HTMLButtonElement).onclick = () => {
    card.classList.remove('on'); fade.classList.remove('on');
    t = 0; over = null; chain = 0; chainT = -99; best = 0; broken = 0; sighs = 0; caughtN = 0; biggest = { pts: -1, label: '' };
    for (const f of againFns) f(); // 끝 장면 되돌리기(골목 숨기기·카메라·문) — houseMain
    frozen = false;
    h.restart(); show();
  };
  // 구간을 지남: 큰 글자 '쑥!' + 게이지 통통 · 가득 = onFull(현관 탈출)
  G.on((e, stage) => {
    if (e === 'start') { // 커지기 시작하는 순간 큰 글자(다음 단계 이름)
      top.classList.remove('grow'); void top.offsetWidth; top.classList.add('grow');
      popUp(`쑥! ${G.name(stage + 1)}`);
    }
    if (e === 'stage' && stage >= RULES.houseSize.stages.length - 1) stamp('h_adult');
    if (e === 'max' && !over) { popUp('말썽 가득!'); stamp('h_full'); for (const f of fullFns) f(); }
    show();
  });
  show();

  return {
    get over() { return over; },
    /** 말썽이 일어남(물건 떨어짐·쓰러짐·깨짐 + 물건 id · 말썽 완료) → 말썽 게이지 */
    add(kind: Kind, _at?: THREE.Vector3, id?: string) {
      if (over) return;
      if (kind === 'break') broken++;
      if (t - chainT <= RR.chainWindow) chain++; else chain = 1;
      chainT = t;
      best = Math.max(best, chain);
      stampOf(kind, id); if (chain >= 5) stamp('h_chain5');
      G.add(G.points(kind, id) * Math.min(RR.chainMax, 1 + RR.chainBonus * (chain - 1)));
      if (id && kind !== 'mission') { const r = itemRule(id), v = h.massOf?.(id) ?? r.pts * (1 + r.need); if (v > biggest.pts) biggest = { pts: v, label: h.labelOf?.(id) ?? id }; }
      if (chain >= 2) popUp(`+${chain}`);
      bar.classList.remove('hot'); void bar.offsetWidth; bar.classList.add('hot');
      show();
    },
    /** 떨어진 먹을 것을 먹음(catEat): 말썽 게이지에 바로 더함(연쇄와 따로) + '냠!' */
    ate(pts: number) {
      if (over) return;
      stamp('h_eat');
      G.add(pts);
      popUp('냠!');
      bar.classList.remove('hot'); void bar.offsetWidth; bar.classList.add('hot');
      show();
    },
    /** 아빠가 하나 치움(말썽 게이지는 줄지 않음) */
    cleaned() { /* 게이지는 아빠가 치워도 그대로 */ },
    /** 잡혀 방석으로 옮겨짐: 말썽 게이지가 지금 구간의 frac 만큼 깎임(rules houseMission.grow.lose) */
    lost(frac: number) { if (over) return 0; caughtN++; stamp('h_caught'); const d = G.lose(frac); if (d > 0) popUp('잡혔다!'); show(); return d; },
    /** 말썽 게이지 가득(catGrow 'max'): 현관 탈출 장면을 붙임(catHouse) */
    onFull(fn: () => void) { fullFns.push(fn); },
    /** 이김(아빠가 스스로 드러누움 · 시험) */
    forceWin() { if (!over) { show(); end('win'); } },
    /** 탈출 장면(현관 → 골목) 동안 시계·시간 끝 판정을 멈춤 */
    freeze(on: boolean) { frozen = on; show(); },
    /** 끝 장면이 끝남 → 이김 카드만(아빠 항복 장면 없이) */
    winQuiet(showCard = true) { if (!over) { show(); end('win', true, showCard); } },
    /** [한 판 더] 눌렀을 때 먼저 부를 것 */
    onAgain(fn: () => void) { againFns.push(fn); },
    update(dt: number) {
      const m = h.mood();
      if (m === 'sigh' && lastMood !== 'sigh') sighs++;
      lastMood = m;
      if (over || frozen) return;
      t += dt;
      if (t >= RR.day) end('lose');
      show();
    },
    stats: () => ({ size: G.stage, ratio: +G.ratio.toFixed(3), total: +G.total.toFixed(3), maxed: G.maxed, t, chain, best, broken, sighs, caught: caughtN, over, biggest: biggest.label }),
    /** 시험용: 하루 시계를 이 초로 */
    skipTo(sec: number) { t = sec; },
  };
}
export type Round = ReturnType<typeof createRound>;

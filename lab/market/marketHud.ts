// 시장 한 판(5분): 위쪽 말썽 게이지('말썽' · 막대 · 크기 이름 · 남은 시간) · 연쇄 '+N' · 장치 D 이름 카드('시장') · 장치 A 할 일 카드(그림 3칸) · 결과 카드.
// 게이지는 거실 catGrow(시장 표, 어른 한 구간)로 차고, 떨어짐·쓰러짐·깨짐이 짧은 사이에 이어지면 연쇄로 더 참(거실 catRound 와 같은 식).
// 끝: 말썽 게이지가 가득('max') → '가득' 신호(marketPlay.setFull — 다음 담당 빅캣 20초) · 지금 기본은 광장 천창 아래로(빛 고리 · 위 띠) → marketEnd 가 장면 뒤 win() ·
// 시간이 다 되면 lose()(결과 카드만). 숫자 shared/rules/houseMarket.ts round·cards. 그림 기호만(글자 간판·상표 없음), 글은 쉬운 말 짧게.
// 결과 카드에 몸길이 비교(아기 → 어른 → 빅캣 자리는 다음 담당: bigLen) · 거실에서 이어 왔으면(from) 거실 결과 한 줄 · 상인에게 잡힌 횟수.
// 11-26 엔딩: 끝 종류 win(지붕 → 꿈) · lose(시간 끝 = 낮잠 엔딩 뒤, timeUp) · carrier(상인에게 catchMax 번 = 이동장 엔딩 뒤) — 카드에 등급·새 도장·[도장 n/30](marketCard).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import type { Grow } from '../house/catGrow';
import { stamp } from '../../src/ui/stamps';
import { CARD_CSS, fillCard, type EndKind } from './marketCard';
import { hush } from '../../src/ui/storyLine';

const MR = RULES.houseMarket, RR = MR.round, ST = MR.stages;
type Kind = 'fall' | 'topple' | 'break' | 'mission';
const CSS = `
.mk-top{position:fixed;left:50%;top:calc(10px + env(safe-area-inset-top));transform:translateX(-50%);z-index:21;display:flex;align-items:center;gap:8px;
  background:rgba(255,248,236,.86);border-radius:999px;padding:6px 12px;font:700 13px system-ui,"Malgun Gothic",sans-serif;color:#3b322b;box-shadow:0 2px 10px rgba(60,40,20,.15);pointer-events:none}
.mk-top span{white-space:nowrap}
.mk-bar{width:min(22vw,220px);height:12px;border-radius:999px;background:#eadccb;overflow:hidden;position:relative}
.mk-bar i{position:absolute;inset:0;width:0;border-radius:999px;background:linear-gradient(90deg,#f6c453,#ef8a3a 60%,#e2553f);transition:width .35s cubic-bezier(.3,1.4,.6,1)}
.mk-bar.hot i{animation:mk-glow .6s}
@keyframes mk-glow{50%{filter:brightness(1.35)}}
.mk-stg{min-width:44px;text-align:center;color:#c2611f;font-weight:900;white-space:nowrap;font-size:12px}
.mk-top.max .mk-bar i{background:linear-gradient(90deg,#ffd27a,#ffb347);animation:mk-glow 1.2s infinite}
.mk-time{min-width:34px;text-align:right;font-variant-numeric:tabular-nums}.mk-time.low{color:#d24c3c}
.mk-pop{position:fixed;left:50%;top:32%;transform:translateX(-50%);z-index:22;font:900 30px system-ui,"Malgun Gothic",sans-serif;color:#ef8a3a;-webkit-text-stroke:5px #fff8ee;paint-order:stroke fill;pointer-events:none;opacity:0}
.mk-pop.on{animation:mk-pop 1.1s ease-out}
@keyframes mk-pop{0%{opacity:0;transform:translate(-50%,8px) scale(.6)}15%{opacity:1;transform:translate(-50%,0) scale(1.25)}35%{transform:translate(-50%,0) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-14px)}}
.mk-hint{position:fixed;left:50%;top:calc(50px + env(safe-area-inset-top));transform:translateX(-50%);z-index:21;background:#ffc94a;color:#4a2a14;border-radius:999px;padding:4px 12px;
  font:800 13px system-ui,"Malgun Gothic",sans-serif;box-shadow:0 2px 8px rgba(60,40,20,.2);pointer-events:none;display:none;white-space:nowrap}
.mk-hint.on{display:block;animation:mk-glow 1.4s infinite}
.mk-tip{position:fixed;left:50%;top:calc(max(20%, 112px) + env(safe-area-inset-top));transform:translate(-50%,6px);z-index:21;box-sizing:border-box;width:max-content;max-width:min(90vw,470px);text-align:center;background:rgba(255,248,236,.94);color:#4a2f17;
  border-radius:18px;padding:9px 16px;font:700 14px/1.5 system-ui,"Malgun Gothic",sans-serif;word-break:keep-all;box-shadow:0 3px 14px rgba(60,40,20,.2);pointer-events:none;opacity:0;transition:opacity .5s,transform .5s}
.mk-tip.on{opacity:1;transform:translate(-50%,0)}
.mk-tip b{color:#c9692a;font-weight:800}
.mk-tip small{display:block;margin-top:1px;font-size:12px;font-weight:600;color:#8a6f58}
body.st-on .mk-tip,body.clean .mk-tip{visibility:hidden}
.mk-name{position:fixed;left:50%;top:38%;transform:translate(-50%,-50%) scale(.9);z-index:24;display:flex;align-items:center;gap:14px;padding:14px 26px;border-radius:22px;
  background:rgba(255,248,236,.94);box-shadow:0 8px 30px rgba(40,20,10,.25);font:900 34px system-ui,"Malgun Gothic",sans-serif;color:#3b322b;letter-spacing:.08em;opacity:0;pointer-events:none;transition:opacity .25s,transform .35s}
.mk-name.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
.mk-todo{position:fixed;z-index:23;display:flex;gap:10px;padding:10px 12px;border-radius:18px;background:rgba(255,248,236,.92);box-shadow:0 4px 18px rgba(40,20,10,.2);pointer-events:none;
  left:50%;top:calc(62px + env(safe-area-inset-top));transform:translate(-50%,0) scale(1.08);transform-origin:50% 0;opacity:0;transition:all .6s cubic-bezier(.3,1.2,.5,1)} /* 처음엔 위 띠 바로 아래(화면 가운데 놀이 화면을 안 가림) → 왼쪽 위 구석 */
.mk-todo.on{opacity:1}
.mk-todo.small{left:12px;top:calc(56px + env(safe-area-inset-top));transform:translate(0,0) scale(.62);transform-origin:0 0;opacity:.95}
.mk-todo b{width:58px;height:58px;border-radius:14px;background:#f1e4d2;display:flex;align-items:center;justify-content:center;position:relative;transition:background .3s}
.mk-todo b.done{background:#ffe08a;animation:mk-glow .8s 2}
.mk-todo b.done::after{content:"";position:absolute;right:-4px;top:-4px;width:20px;height:20px;border-radius:50%;background:#ef8a3a url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M5 10.5l3.2 3L15 7' stroke='%23fff' stroke-width='2.6' fill='none' stroke-linecap='round'/%3E%3C/svg%3E")}
.mk-card{position:fixed;left:0;right:0;bottom:0;display:none;justify-content:center;padding:0 16px 18px;z-index:40;pointer-events:none}
.mk-card.on{display:flex;animation:mkUp .35s ease-out}
@keyframes mkUp{from{transform:translateY(40px);opacity:0}to{transform:none;opacity:1}}
.mk-card>div{pointer-events:auto;background:#fff8ee;border-radius:22px;padding:16px 22px;text-align:center;word-break:keep-all;font:600 14px/1.5 system-ui,"Malgun Gothic",sans-serif;color:#3b322b;box-shadow:0 8px 30px rgba(40,20,10,.3);min-width:240px;max-width:360px}
@media (min-width:900px) and (orientation:landscape){.mk-card{left:auto;right:28px;top:0;bottom:0;align-items:center;padding:0}.mk-card>div{padding:20px 24px;font-size:15px}}
.mk-card h2{margin:0 0 4px;font-size:22px}.mk-card table{margin:8px auto 0;border-collapse:collapse}.mk-card td{padding:2px 8px;text-align:left}.mk-card td+td{text-align:right;font-weight:800}
.mk-len{margin:10px auto 0;display:grid;grid-template-columns:auto 1fr auto;gap:4px 8px;align-items:center;font-size:12px;max-width:300px}
.mk-len b{height:10px;border-radius:999px;background:linear-gradient(90deg,#f6c453,#ef8a3a);min-width:6px}.mk-len span{white-space:nowrap}.mk-len em{font-style:normal;font-weight:800}
.mk-card button{margin-top:14px;font:700 16px system-ui,"Malgun Gothic",sans-serif;padding:11px 24px;border-radius:999px;border:3px solid #4A2A14;background:#FFC94A;color:#4A2A14;box-shadow:0 3px 0 #4A2A14}
body.clean .mk-top,body.clean .mk-hint,body.clean .mk-todo,body.clean .mk-name{display:none}
.mk-dim{position:fixed;inset:0;z-index:35;pointer-events:none;opacity:0;transition:opacity .8s;background:linear-gradient(180deg,rgba(20,13,8,.5),#140d08 78%)}
@media (min-width:900px) and (orientation:landscape){.mk-dim{background:linear-gradient(90deg,rgba(20,13,8,.5),#140d08 72%)}}
`;
/** 그림 기호(글자 없음): 시장 천막 · 생선 토막 · 무너지는 상자 탑 · 천창 아래 고양이 */
const ICON = {
  market: '<svg viewBox="0 0 48 48" width="44" height="44"><path d="M6 20h36v20H6z" fill="#e9dcc6"/><path d="M4 12h40l-3 10H7z" fill="#c9533f"/><path d="M12 12l-2 10M20 12l-1 10M28 12l1 10M36 12l2 10" stroke="#fff3e0" stroke-width="3"/><rect x="11" y="27" width="10" height="13" rx="1" fill="#7d6a58"/><circle cx="31" cy="31" r="3.4" fill="#ef8a3a"/><circle cx="36" cy="33" r="3" fill="#ef8a3a"/></svg>',
  fish: '<svg viewBox="0 0 48 48" width="42" height="42"><path d="M8 24c6-8 18-10 26-4l7-5v18l-7-5c-8 6-20 4-26-4z" fill="#8aa1b0"/><circle cx="15" cy="23" r="2" fill="#2f3a40"/><path d="M22 18c2 4 2 8 0 12" stroke="#d6dde2" stroke-width="2" fill="none"/></svg>',
  crates: '<svg viewBox="0 0 48 48" width="42" height="42"><rect x="6" y="32" width="16" height="10" rx="1.5" fill="#b8433a"/><rect x="24" y="32" width="16" height="10" rx="1.5" fill="#3e6b9c"/><rect x="16" y="14" width="16" height="10" rx="1.5" fill="#d6a63a" transform="rotate(24 24 19)"/><path d="M38 12l4-4M40 20l5-1" stroke="#ef8a3a" stroke-width="2.4" stroke-linecap="round"/></svg>',
  sky: '<svg viewBox="0 0 48 48" width="42" height="42"><path d="M8 8h32v12H8z" fill="#bfe0f2"/><path d="M8 8h32v12H8zM18.6 8v12M29.3 8v12M8 14h32" stroke="#4e5b60" stroke-width="2" fill="none"/><path d="M16 44c0-9 3-15 8-15s8 6 8 15z" fill="#ef8a3a"/><path d="M18 31l1.5-5 3.5 3.5M30 31l-1.5-5-3.5 3.5" fill="#ef8a3a"/><path d="M24 26v-4" stroke="#ef8a3a" stroke-width="2.4" stroke-linecap="round"/></svg>',
};

/** 거실에서 이어 들어올 때 넘겨받는 거실 결과(lab/house/houseToMarket.ts) */
export interface HouseCarry { t: number; broken: number; best: number; biggest: string }
/** 몸길이(m) = 배율 × 0.5(거실 아기 0.4배 = 0.2 m · 어른 1.0 = 0.5 m — 실제 집고양이 머리-몸 약 46 cm, rules houseSize.real) */
const LEN = (k: number) => k * 0.5;

export interface MarketRoundHooks {
  /** 거실 결과(거실 → 시장으로 이어 옴) */
  from?: HouseCarry | null;
  grow: Grow;
  sfx: { done(): void };
  chime(): void; tick(): void;
  labelOf?(id: string): string | undefined;
  restart(): void;
  /** (다음 담당) 빅캣 몸길이(m) — 있으면 결과 카드 몸길이 줄에 '빅캣' 칸을 더함 */
  bigLen?(): number | null;
  /** 빅캣 20초 동안 부순 수(lab/market/bigcat.ts) — 있으면 결과 카드에 '빅캣 와장창' 줄 */
  bigCount?(): number | null;
  /** 위 띠 '광장 천창 아래로' 를 보일 때(기본 천창 끝 장면을 기다리는 동안만 — setFull 로 끝을 바꿔 끼우면 안 보임) */
  skyHint?(): boolean;
  /** 시간이 다 됨: 낮잠 엔딩(장면 뒤 lose()). 없으면 바로 카드 */
  timeUp?(): void;
}

export function createMarketRound(h: MarketRoundHooks) {
  const st = document.createElement('style'); st.textContent = CSS + CARD_CSS; document.head.appendChild(st);
  const top = document.createElement('div'); top.className = 'mk-top';
  top.innerHTML = '<span>말썽</span><div class="mk-bar"><i></i></div><b class="mk-stg"></b><span class="mk-time">5:00</span>';
  const pop = document.createElement('div'); pop.className = 'mk-pop';
  const hint = document.createElement('div'); hint.className = 'mk-hint'; hint.textContent = '광장 천창 아래로 가요!';
  const tipEl = document.createElement('div'); tipEl.className = 'mk-tip'; // 시장 첫 화면 자막 뒤 한 번(첫 말썽·먹기·끝에 사라짐)
  let tipT = 0;
  const tipOff = () => { clearTimeout(tipT); tipEl.classList.remove('on'); };
  const name = document.createElement('div'); name.className = 'mk-name'; name.innerHTML = ICON.market + '<span>시장</span>';
  const todo = document.createElement('div'); todo.className = 'mk-todo';
  todo.innerHTML = `<b>${ICON.fish}</b><b>${ICON.crates}</b><b>${ICON.sky}</b>`;
  const slots = [...todo.querySelectorAll('b')] as HTMLElement[];
  const card = document.createElement('div'); card.className = 'mk-card';
  card.innerHTML = '<div><b class="mk-grade"></b><h2></h2><p class="sub"></p><div class="mk-len"></div><table></table><div class="mk-new"></div>' +
    '<div class="mk-btns"><button>한 판 더</button><button class="mk-stampbtn">도장</button><button class="mk-photo">사진 저장</button></div></div>';
  const dim = document.createElement('div'); dim.className = 'mk-dim'; // 결과 카드 뒤 장면을 살짝 어둡게(카드 쪽이 더)
  document.body.append(top, pop, hint, tipEl, name, todo, dim, card);
  const fill = top.querySelector('.mk-bar i') as HTMLElement, bar = top.querySelector('.mk-bar') as HTMLElement, clock = top.querySelector('.mk-time') as HTMLElement;
  const stg = top.querySelector('.mk-stg') as HTMLElement;
  const G = h.grow;
  let t = 0, over: EndKind | null = null, frozen = false, maxT = -1, grade: ReturnType<typeof fillCard> | null = null;
  let chain = 0, chainT = -99, best = 0, broken = 0, ate = 0, caughtN = 0;
  const done = [false, false, false];
  const timers: number[] = [];

  function show() {
    fill.style.width = `${Math.min(100, G.total * 100)}%`;
    stg.textContent = G.name();
    top.classList.toggle('max', G.maxed);
    hint.classList.toggle('on', G.maxed && !over && !frozen && !!h.skyHint?.());
    const left = Math.max(0, RR.secs - t);
    clock.textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    clock.classList.toggle('low', left < 30);
  }
  function popUp(text: string) { pop.textContent = text; pop.classList.remove('on'); void pop.offsetWidth; pop.classList.add('on'); }
  function mark(i: number) {
    if (done[i]) return;
    done[i] = true; slots[i].classList.add('done'); h.tick();
  }
  /** 처음 카드: 이름 카드(D) → 할 일 카드(A) 크게 → 구석에 작게 */
  function intro() {
    for (const k of timers) clearTimeout(k);
    timers.length = 0;
    const C = MR.cards;
    name.classList.add('on'); h.chime();
    timers.push(window.setTimeout(() => name.classList.remove('on'), C.name * 1000));
    timers.push(window.setTimeout(() => { todo.classList.remove('small'); todo.classList.add('on'); }, C.gap * 1000));
    timers.push(window.setTimeout(() => todo.classList.add('small'), (C.gap + C.big) * 1000));
  }
  function end(kind: EndKind) {
    if (over) return;
    over = kind;
    hush(); // 이야기 자막이 남아 있으면 카드와 안 겹치게 끊음
    tipOff();
    if (kind === 'win') mark(2);
    const sec = Math.round(t);
    const rows: [string, string][] = [['크기', G.name()], ['말썽', `${Math.round(G.total * 100)}%`], ['걸린 시간', `${Math.floor(sec / 60)}분 ${sec % 60}초`], ['깨진 물건', `${broken}개`], ['먹은 것', `${ate}개`], ['최고 연쇄', `${best}`], ['상인에게 잡힘', `${caughtN}번`]];
    const F = h.from;
    const bc = h.bigCount?.(); if (bc != null) rows.splice(4, 0, ['빅캣 와장창', `${bc}개`]);
    if (F) rows.unshift(['거실', `${Math.floor(F.t / 60)}분 ${Math.round(F.t % 60)}초 · 깬 것 ${F.broken}개`]);
    const lens: [string, number][] = [['아기', LEN(RULES.houseSize.stages[0].scale)], ['어른', LEN(ST[G.stage].scale)]];
    const big = h.bigLen?.(); if (big) lens.push(['빅캣', big]); // 빅캣 20초(다음 담당)가 붙으면
    const most = Math.max(...lens.map((l) => l[1]));
    (card.querySelector('.mk-len') as HTMLElement).innerHTML = lens.map(([a, m]) => `<span>${a}</span><b style="width:${Math.max(3, m / most * 100).toFixed(0)}%"></b><em>${m < 1 ? Math.round(m * 100) + ' cm' : m.toFixed(1) + ' m'}</em>`).join('');
    const TITLE: Record<EndKind, [string, string]> = {
      win: ['지붕을 뚫었어요!', '동네를 내려다보다 쿨쿨 잠들었어요. 꿈이었을까요?'],
      lose: ['시장 한복판에서 낮잠', '해가 기울었어요. 다음엔 말썽 게이지를 가득 채워 봐요.'],
      carrier: ['이동장에 쏙!', `상인에게 ${caughtN}번 잡혔어요. 다음엔 점포 틈에 숨어 봐요.`],
    };
    (card.querySelector('h2') as HTMLElement).textContent = TITLE[kind][0];
    (card.querySelector('.sub') as HTMLElement).textContent = TITLE[kind][1];
    (card.querySelector('table') as HTMLElement).innerHTML = rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
    grade = fillCard(card, lens, { kind, total: G.total, big: h.bigCount?.() ?? null, caught: caughtN, t, secs: RR.secs }); // 등급·새 도장·[도장 n/30]
    card.classList.add('on'); h.sfx.done(); hint.classList.remove('on');
    const DM = RULES.marketEnding.cardDim; dim.style.opacity = String(kind === 'win' ? DM.win : DM.fail);
  }
  let quick = false; // 빠른 판(lab/quick): 시계·이동장 셈 없이 사건만 알림
  const ears: { add?(kind: Kind, id: string | undefined, at?: THREE.Vector3): void; ate?(pts: number, id: string): void; caught?(): void }[] = [];
  /** 새 판(결과 카드 [한 판 더] · 빠른 판 [바로 한 판]) */
  function again() {
    card.classList.remove('on'); dim.style.opacity = '0';
    t = 0; over = null; frozen = false; chain = 0; chainT = -99; best = 0; broken = 0; ate = 0; maxT = -1; caughtN = 0; grade = null;
    done.fill(false); for (const s of slots) s.classList.remove('done');
    h.restart(); show(); intro();
  }
  (card.querySelector('button') as HTMLButtonElement).onclick = again;
  G.on((e, stage) => {
    if (e === 'start') popUp(`쑥! ${ST[Math.min(ST.length - 1, stage + 1)].name}`);
    if (e === 'max') { maxT = t; popUp('말썽 가득!'); }
    show();
  });
  show();
  return {
    get over() { return over; },
    get time() { return t; },
    intro,
    again,
    /** 빠른 판: 시장 시계가 안 가고(낮잠 엔딩 없음) 잡힌 횟수를 안 셈(이동장 엔딩 없음) — 시간·동전은 빠른 판이 셈 */
    setQuick(on: boolean) { quick = on; },
    /** 한 줄 안내(시장 첫 화면 자막 뒤 — marketPlay.story): secs 초 뒤 또는 첫 말썽·먹기에 사라짐 */
    tip(html: string, secs: number) { if (over || quick) return; tipEl.innerHTML = html; tipEl.classList.add('on'); clearTimeout(tipT); tipT = window.setTimeout(tipOff, secs * 1000); },
    /** 사건 듣기(빠른 판 동전): 물건 사건 · 먹기 · 상인에게 잡힘 */
    listen(e: (typeof ears)[number]) { ears.push(e); },
    /** 물건이 떨어짐·쓰러짐·깨짐 → 게이지(연쇄 배수) · 상자가 무너지면 할 일 칸 2 */
    add(kind: Kind, _at?: THREE.Vector3, id?: string) {
      if (over || frozen) return;
      tipOff();
      for (const e of ears) e.add?.(kind, id, _at);
      if (kind === 'break') broken++;
      if (t - chainT <= RR.chainWindow) chain++; else chain = 1;
      chainT = t; best = Math.max(best, chain);
      G.add(G.points(kind, id) * Math.min(RR.chainMax, 1 + RR.chainBonus * (chain - 1)));
      if (id && /crate/.test(id) && kind !== 'break') { mark(1); stamp('m_crate'); }
      if (id && kind === 'break' && /bowls|siru/.test(id)) stamp('m_bowls');
      if (chain >= 2) popUp(`+${chain}`);
      bar.classList.remove('hot'); void bar.offsetWidth; bar.classList.add('hot');
      show();
    },
    /** 떨어진 먹을 것을 먹음 → 게이지 + '냠!' · 생선이면 할 일 칸 1 */
    ate(pts: number, id: string) {
      if (over) return;
      for (const e of ears) e.ate?.(pts, id);
      tipOff();
      ate++;
      G.add(pts);
      if (/fish|mackerel/.test(id)) { mark(0); stamp('m_fish'); }
      popUp('냠!');
      show();
    },
    /** 상인에게 잡혀 입구로 옮겨짐(게이지는 merchants 가 깎음) */
    caught() { if (over) return; for (const e of ears) e.caught?.(); if (quick) return; caughtN++; stamp('m_caught'); popUp(caughtN >= RULES.marketEnding.catchMax ? '잡혔다!' : '잡혔다! 입구로'); show(); },
    /** 상인에게 잡힌 횟수(이동장 엔딩 판정) */
    get caughtCount() { return caughtN; },
    /** 끝 장면 동안 시계 멈춤 */
    freeze(on: boolean) { frozen = on; show(); },
    win() { end('win'); },
    /** 낮잠 엔딩 뒤(시간 끝) 결과 카드 */
    lose() { end('lose'); },
    /** 이동장 엔딩 뒤 결과 카드 */
    carrier() { end('carrier'); },
    /** 시험용: 결과 카드 등급·점수·새 도장 */
    grade: () => grade,
    /** 매 화면: 시간 · 말썽 가득 뒤 endWait 초 = 끝 장면을 부르라고 알림(true) */
    update(dt: number) {
      if (over || frozen || quick) return false;
      t += dt;
      show();
      if (t >= RR.secs) { // 시간 끝: 낮잠 엔딩(장면 뒤 lose) · 장면이 없으면 바로 카드
        if (h.timeUp) { frozen = true; h.timeUp(); } else end('lose');
        return false;
      }
      return maxT >= 0 && t - maxT >= RR.endWait;
    },
    stats: () => ({ t: +t.toFixed(1), over, chain, best, broken, ate, caught: caughtN, done: [...done], stage: G.stage, ratio: +G.ratio.toFixed(3), total: +G.total.toFixed(3), maxed: G.maxed, from: !!h.from }),
    skipTo(sec: number) { t = sec; },
    /** 시험용: 카드가 보이나 */
    cards: () => ({ name: name.classList.contains('on'), todo: todo.classList.contains('on'), small: todo.classList.contains('small'), card: card.classList.contains('on'), hint: hint.classList.contains('on'), dim: +(dim.style.opacity || 0) }),
  };
}
export type MarketRound = ReturnType<typeof createMarketRound>;

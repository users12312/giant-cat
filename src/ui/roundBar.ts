// 팀 대결 화면 표시. 값은 서버의 'round' 메시지(단계가 바뀔 때)와 'cat' 메시지(크기, 초당 1번 이하)에서 오고, 사이 시간은 여기서 센다.
// 판 상태는 모두 위쪽 "판 띠" 한 자리에서 보인다(폰: 지갑 칩 줄 아래 전체 폭, PC: 위 가운데 420px). 화면 가운데·아래 가운데는 비운다.
//  lobby = 큰 '준비!' 단추 · wait = 나무판(곧 시작 N초 · 인원 · 작은 준비/쉬기) · count·play·result = 줄다리기 막대(구경이면 아래 '참가하기')
// 그 밖: 판 띠 아래 알림 띠(마지막 1분 · 역전 · 목표 가까움) · 가운데 3·2·1 숫자 · 결과 카드(판 띠 아래).
// body class: rb-on(판 띠가 보임) · rb-busy(3·2·1 또는 결과 카드, 폰 냥님 카드가 접힌 모양) · rb-card-on(결과 카드).
// CSS 변수(화면 px): --gc-band-b = 판 띠 아래 끝(냥님 알약·알림이 그 아래로) · --gc-card-b = 결과 카드 아래 끝(알림이 그 아래로).
// 주의: body 에 붙이는 class 이름은 이 파일 요소 class(rb-top·rb-card 등)와 절대 같게 하지 않는다(같으면 그 규칙이 body 에 걸린다).
// 시계는 끝 시각이 있는 단계에서만, 초가 바뀌는 순간에만 돈다. 글자·class 는 바뀐 것만 고친다.
import { uiZoom } from './theme';
import { isPc, onDeviceChange } from './device';
import { nickText } from './nickWords';
import { RULES } from '../../shared/rules';
import type { RoundMsg } from '../../shared/protocol';

export interface RoundBar {
  /** 서버가 판 상태를 줌. serverOff = 서버 시계 - 내 시계(ms) */
  setRound(r: RoundMsg, serverOff: number): void;
  /** 우리·상대 냥님 크기(배) */
  setSizes(own: number, rival: number): void;
  /** 이번 판에 내가 바친 츄르 수(결과 카드에 표시). 안 불리면 그 줄을 숨긴다 */
  setMyFed(n: number): void;
}

const R = RULES.round;
// 화면 표시 값(게임 숫자 아님. 나중에 rules.ts ui 로 옮길 후보)
const ALERT_MS = 2500; // 알림 띠가 떠 있는 시간
const ALERT_AGAIN_MS = 8000; // 같은 알림을 다시 띄우지 않는 시간
const NEAR_GOAL = 0.8; // 우리 크기가 목표의 이 비율을 처음 넘으면 '목표까지 조금만!'
const BAR_W = 420, BAR_MIN = 240, EDGE = 10, GAP = 12; // PC 판 띠 폭 · 최소 폭 · 화면 끝 여백 · 왼쪽 위 상자와 사이(zoom 전 px)
const RESERVE = ['#hud', '.hall-btn', '.snd-btn']; // PC 왼쪽 위에서 판 띠가 비켜야 할 것들
const CONFETTI = 18;

const STYLE_ID = 'gc-rb-style';
// 자리(zoom 전 px). 폰: 판 띠 위 56(+안전 영역) — 막대 30 · 준비 단추 52 · 나무판 40 · 구경(막대+6+참가 40) 76, 알림 띠는 판 띠 아래 6 에 34.
//  결과 카드는 냥님 알약 아래 8(--gc-sb-h), 오른쪽 붙임(왼쪽 🏆·소리 단추 줄 70px 비움). PC: 판 띠 위 10, 결과 카드 위 100(zoom 됨)
const RB_CSS = `
.rb-top{position:fixed;left:0;right:0;top:0;z-index:5;display:none;flex-direction:column;padding:0 var(--gc-s2);pointer-events:none}
.rb-top.on{display:flex}
.rb-col{display:flex;flex-direction:column;align-items:center;margin-top:calc(56px + env(safe-area-inset-top))}
.rb-band{display:flex;flex-direction:column;gap:6px;align-self:stretch;font-family:var(--gc-font)}
.rb-bar{position:relative;height:30px;box-sizing:border-box;border:3px solid var(--gc-wood);border-radius:var(--gc-r-chip);background:var(--gc-red);
  overflow:hidden;box-shadow:var(--gc-shadow);color:var(--gc-cream)}
.rb-fill{position:absolute;left:0;top:0;bottom:0;width:50%;background:var(--gc-orange);transition:width .4s ease-out}
.rb-fill::after{content:"";position:absolute;right:-2px;top:0;bottom:0;width:3px;background:var(--gc-cream)}
.rb-row{position:absolute;inset:0;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:6px;padding:0 10px;
  font-size:14px;line-height:1;white-space:nowrap;font-variant-numeric:tabular-nums;text-shadow:0 1px 0 var(--gc-wood-dark)}
.rb-l{justify-self:start}.rb-r{justify-self:end}
.rb-clock{display:flex;align-items:baseline;gap:var(--gc-s1);padding:2px var(--gc-s2);border-radius:var(--gc-r-chip);background:var(--gc-cream);color:var(--gc-wood);text-shadow:none;line-height:1.1}
.rb-t{font-weight:400;font-size:16px}
.rb-g{font-size:12px;color:var(--gc-wood-soft)}
.rb-go{display:flex;align-items:center;justify-content:center;gap:var(--gc-s3);height:52px;box-sizing:border-box;padding:0 var(--gc-s3);pointer-events:auto;animation:rb-pulse 1.1s ease-in-out infinite}
.rb-goT{display:flex;flex-direction:column;align-items:center;min-width:0;line-height:1.1}
.rb-goT b{font-weight:400;font-size:24px}
.rb-goT small{max-width:100%;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rb-wait{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:var(--gc-s2);height:40px;box-sizing:border-box;padding:0 5px 0 var(--gc-s3);
  border-radius:var(--gc-r-chip);font-size:15px;line-height:1;white-space:nowrap;font-variant-numeric:tabular-nums}
.rb-wm{text-align:center;overflow:hidden;text-overflow:ellipsis}
.rb-sm{display:inline-flex;align-items:center;justify-content:center;gap:var(--gc-s1);height:30px;box-sizing:border-box;padding:0 var(--gc-s3);font-size:15px;line-height:1;white-space:nowrap;pointer-events:auto}
.rb-sm::after{content:"";position:absolute;inset:-7px -4px} /* 30px 작은 단추: 누르는 자리만 44px 쯤으로(모양 그대로) */
.rb-sm.rest{background:var(--gc-cream);color:var(--gc-wood);text-shadow:none;border:2px solid var(--gc-wood);box-shadow:0 3px 0 var(--gc-wood-dark)}
.rb-sm.rest:active{box-shadow:0 1px 0 var(--gc-wood-dark)}
.rb-join{display:flex;align-items:center;justify-content:center;gap:var(--gc-s2);height:40px;box-sizing:border-box;font-size:18px;pointer-events:auto}
.rb-kbd{margin-left:var(--gc-s1)}
.rb-alert{display:none;margin-top:6px;padding:var(--gc-s1) var(--gc-s3);border-radius:var(--gc-r-chip);font-size:15px;line-height:1.35;white-space:nowrap;animation:gc-up var(--gc-t-up) ease-out}
.rb-alert.on{display:block}
.rb-alert.hot{color:var(--gc-orange-dark)}.rb-alert.bad{color:var(--gc-red)}
@keyframes rb-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.03)}}
body.pc .rb-top{padding:0;align-items:center}
body.pc .rb-top.right{align-items:flex-end}
body.pc .rb-col{margin:10px ${EDGE}px 0}
body.pc .rb-band{align-self:center;width:${BAR_W}px}
body.pc .rb-bar{height:34px}
body.pc .rb-row{font-size:15px}
body.pc .rb-t{font-size:18px}
body.pc .rb-go{height:56px}
body.pc .rb-wait{height:44px;padding-right:7px}

.rb-center{position:fixed;inset:0;z-index:6;display:flex;flex-direction:column;align-items:center;padding-top:30vh;box-sizing:border-box;pointer-events:none}
.rb-big{display:none;font-family:var(--gc-font);font-weight:400;font-size:96px;line-height:1;color:var(--gc-orange);text-shadow:0 4px 0 var(--gc-wood)}
.rb-big.on{display:block}

.rb-card{position:fixed;z-index:6;top:calc(var(--gc-sb-h, 146px) + 8px);right:calc(var(--gc-s2) + env(safe-area-inset-right));display:none;width:min(320px,calc(100% - 70px));
  box-sizing:border-box;padding:var(--gc-s3) var(--gc-s4);text-align:center;line-height:1.3;pointer-events:none}
.rb-card.on{display:block;animation:gc-up var(--gc-t-up) ease-out}
body.pc .rb-card{left:0;right:0;top:100px;width:340px;margin:0 auto}
.rb-sub{font-size:13px;color:var(--gc-wood-soft)}
.rb-h{font-size:28px;white-space:nowrap}.rb-h.win{color:var(--gc-orange)}
.rb-vs{margin-top:var(--gc-s1);font-size:18px;font-variant-numeric:tabular-nums}
.rb-vs .me{color:var(--gc-orange-dark)}.rb-vs .rv{color:var(--gc-red)}
.rb-tag{display:inline-block;margin-top:var(--gc-s1);padding:2px 10px;border-radius:var(--gc-r-chip);background:var(--gc-gold);font-size:14px}
.rb-line{margin-top:var(--gc-s1);font-size:15px}
.rb-foot{display:flex;align-items:center;justify-content:space-between;gap:var(--gc-s2);margin-top:var(--gc-s3)}
.rb-next{font-size:13px;color:var(--gc-wood-soft);white-space:nowrap}
.rb-conf{position:absolute;left:0;right:0;top:0;height:0;overflow:visible;pointer-events:none}
.rb-conf i{position:absolute;top:0;width:8px;height:12px;border-radius:2px;opacity:0;animation:rb-fall 1.8s ease-in var(--d) 2 forwards}
.rb-conf i:nth-child(4n+1){background:var(--gc-gold)}.rb-conf i:nth-child(4n+2){background:var(--gc-orange)}
.rb-conf i:nth-child(4n+3){background:var(--gc-red)}.rb-conf i:nth-child(4n){background:var(--gc-gray)}
@keyframes rb-fall{0%{opacity:1;transform:translateY(-8px) rotate(0)}100%{opacity:0;transform:translateY(220px) rotate(var(--r))}}

.rb-top [hidden],.rb-card [hidden]{display:none!important}
@media (prefers-reduced-motion:reduce){.rb-go{animation:none}.rb-conf{display:none}.rb-fill{transition:none}.rb-card.on{animation:none}}
.clean .rb-top,.clean .rb-center,.clean .rb-card{display:none}
`;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}
const txt = (n: HTMLElement, s: string) => { if (n.textContent !== s) n.textContent = s; };
const tog = (n: Element, c: string, v: boolean) => { if (n.classList.contains(c) !== v) n.classList.toggle(c, v); };
const hide = (n: HTMLElement, h: boolean) => { if (n.hidden !== h) n.hidden = h; };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const sz = (v: number) => v.toFixed(v < 10 ? 2 : 1); // 크기 '2.31'
const num = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1)); // 목표 '5'
const typing = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable);
const FINAL_TEXT = `마지막 ${R.finalSec % 60 === 0 ? `${R.finalSec / 60}분` : `${R.finalSec}초`}! 조공 ${R.finalMul}배`;

/** 단추 + 글자 칸 + PC 글쇠 R */
function button(cls: string, label: HTMLElement): HTMLButtonElement {
  const b = el('button', `gc-btn ${cls}`), k = el('span', 'gc-kbd rb-kbd', 'R');
  b.type = 'button';
  b.append(label, k);
  return b;
}

/** onReady = 준비(true)/쉬기(false) 단추를 눌렀을 때 */
export function createRoundBar(host: HTMLElement = document.body, onReady: (v: boolean) => void = () => {}): RoundBar {
  if (!document.getElementById(STYLE_ID)) { const s = el('style'); s.id = STYLE_ID; s.textContent = RB_CSS; document.head.appendChild(s); }
  const body = document.body, root = document.documentElement;

  // ① 판 띠: 막대 · 큰 준비 단추 · 대기 나무판 · 참가하기 (+ 아래 알림 띠)
  const top = el('div', 'rb-top'), col = el('div', 'rb-col'), band = el('div', 'rb-band');
  const bar = el('div', 'rb-bar'), fill = el('i', 'rb-fill'), row = el('div', 'rb-row');
  const lMe = el('span', 'rb-l'), clock = el('span', 'rb-clock'), cT = el('b', 'rb-t'), cG = el('small', 'rb-g'), lRv = el('span', 'rb-r');
  clock.append(cT, cG); row.append(lMe, clock, lRv); bar.append(fill, row);
  const goT = el('span', 'rb-goT');
  goT.append(el('b', '', '준비!'), el('small', '', `누르면 ${R.waitSec}초 뒤 시작 · 빈자리는 AI 친구가 채워요`));
  const go = button('rb-go', goT);
  const waitP = el('div', 'rb-wait gc-panel'), wL = el('span'), wM = el('span', 'rb-wm'), wBtnT = el('span');
  const wBtn = button('rb-sm', wBtnT);
  waitP.append(wL, wM, wBtn);
  const join = button('rb-join', el('span', '', '참가하기'));
  band.append(bar, go, waitP, join);
  const alertEl = el('div', 'rb-alert gc-panel');
  alertEl.setAttribute('role', 'status');
  col.append(band, alertEl); top.append(col);
  // ② 가운데 3·2·1 (나무판 없이 숫자만)
  const center = el('div', 'rb-center'), big = el('div', 'rb-big');
  center.append(big);
  // ③ 결과 카드
  const card = el('div', 'rb-card gc-panel'), conf = el('div', 'rb-conf'), cSub = el('div', 'rb-sub'), cH = el('div', 'rb-h'), vs = el('div', 'rb-vs');
  const vMe = el('span', 'me'), vRv = el('span', 'rv'), goal = el('div', 'rb-tag'), mvp = el('div', 'rb-line'), fed = el('div', 'rb-line');
  const foot = el('div', 'rb-foot'), nextL = el('span', 'rb-next'), cBtnT = el('span');
  const cBtn = button('rb-sm', cBtnT);
  vs.append(vMe, document.createTextNode(':'), vRv);
  foot.append(nextL, cBtn);
  card.append(conf, cSub, cH, vs, goal, mvp, fed, foot);
  for (const n of [bar, go, waitP, join]) n.hidden = true;
  host.append(top, center, card);

  let r: RoundMsg | null = null, off = 0, own = 1, rival = 1, myFed: number | null = null;
  let roundNo = NaN, lead = 0, nearDone = false, fresh = true, prevLeft = -1, confRound = NaN;
  let timer = 0, alertT = 0, fitKey = '', bandB = '', cardB = '';
  let act: HTMLButtonElement | null = null; // 지금 보이는 준비·쉬기·참가 단추(R 키가 누른다)
  const said = new Map<string, number>();
  const left = () => (r ? Math.max(0, (r.endsAt - (Date.now() + off)) / 1000) : 0);

  for (const b of [go, wBtn, join, cBtn]) b.addEventListener('click', () => { b.blur(); if (r) onReady(!r.ready); });
  // R 키: Ctrl·Meta·Alt 조합(새로고침 등)·키 반복·글 쓰는 칸이면 무시
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyR' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    if (!act) return;
    e.preventDefault();
    act.click();
  });

  function say(text: string, tone: '' | 'hot' | 'bad') {
    const now = performance.now();
    if (now - (said.get(text) ?? -Infinity) < ALERT_AGAIN_MS) return;
    said.set(text, now);
    alertEl.textContent = text;
    tog(alertEl, 'hot', tone === 'hot'); tog(alertEl, 'bad', tone === 'bad');
    if (alertEl.classList.contains('on')) { alertEl.classList.remove('on'); void alertEl.offsetWidth; } // 떠 있으면 올라오기를 다시
    alertEl.classList.add('on');
    clearTimeout(alertT);
    alertT = window.setTimeout(() => alertEl.classList.remove('on'), ALERT_MS);
  }
  function quiet() { clearTimeout(alertT); tog(alertEl, 'on', false); }

  function drawSizes() {
    const tot = own + rival, p = tot > 0 ? own / tot : 0.5;
    const w = `${(Math.min(0.97, Math.max(0.03, p)) * 100).toFixed(1)}%`;
    if (fill.style.width !== w) fill.style.width = w;
    txt(lMe, `우리 ${sz(own)}배`); txt(lRv, `상대 ${sz(rival)}배`);
    txt(vMe, `우리 ${sz(own)}배 `); txt(vRv, ` 상대 ${sz(rival)}배`);
  }

  /** 판 중 알림 ②역전 ③목표 가까움 (크기가 바뀔 때) */
  function watchSizes() {
    if (!r || r.phase !== 'play') return;
    if (fresh) { fresh = false; nearDone = own >= r.target * NEAR_GOAL; } // 중간에 들어온 사람은 이미 넘은 것을 알리지 않음
    const d = own - rival, now = Math.abs(d) < R.tieSize ? 0 : d > 0 ? 1 : -1;
    if (now !== 0 && lead !== 0 && now !== lead) say(now > 0 ? '역전! 우리가 앞서요' : '상대가 앞서가요!', now > 0 ? 'hot' : 'bad');
    if (now !== 0) lead = now;
    if (!nearDone && own >= r.target * NEAR_GOAL) { nearDone = true; say('목표까지 조금만!', 'hot'); }
  }

  /** PC: 판 띠를 위 가운데에. 왼쪽 위 상자(지갑·🏆·소리)와 겹치면 오른쪽으로 붙이고 폭을 줄인다(단추·나무판일 때도 같은 폭) */
  function fitTop() {
    if (!top.classList.contains('on')) return;
    let w = 0, right = false;
    if (isPc()) {
      const z = uiZoom(), vw = innerWidth / z;
      let reserve = 0;
      for (const s of RESERVE) {
        const b = document.querySelector(s)?.getBoundingClientRect();
        if (b && b.width > 0) reserve = Math.max(reserve, b.right / z);
      }
      right = (vw - BAR_W) / 2 < reserve + GAP;
      w = right ? Math.round(Math.max(BAR_MIN, Math.min(BAR_W, vw - reserve - GAP - EDGE))) : BAR_W;
    }
    const key = `${w}|${right}`;
    if (key === fitKey) return;
    fitKey = key;
    band.style.width = w ? `${w}px` : '';
    tog(top, 'right', right);
  }

  /** 판 띠·결과 카드 아래 끝을 CSS 변수로(바뀔 때만): 냥님 알약(statusBar)·알림(toast)이 그 아래로 */
  function tellBand() {
    if (!top.classList.contains('on')) return;
    const v = `${Math.round(band.getBoundingClientRect().bottom)}px`;
    if (v !== bandB) { bandB = v; root.style.setProperty('--gc-band-b', v); }
  }
  function tellCard() {
    if (!card.classList.contains('on')) return;
    const v = `${Math.round(card.getBoundingClientRect().bottom)}px`;
    if (v !== cardB) { cardB = v; root.style.setProperty('--gc-card-b', v); }
  }

  function confetti() {
    conf.replaceChildren();
    for (let i = 0; i < CONFETTI; i++) {
      const c = el('i');
      c.style.left = `${(i * 37 + 7) % 100}%`;
      c.style.setProperty('--d', `${((i * 7) % 10) * 0.09}s`);
      c.style.setProperty('--r', `${((i * 53) % 360) - 180}deg`);
      conf.appendChild(c);
    }
  }

  /** 작은 단추: 준비했으면 크림 '쉬기', 아니면 주황 '준비!' */
  function small(b: HTMLButtonElement, t: HTMLElement, rdy: boolean) {
    tog(b, 'rest', rdy);
    txt(t, rdy ? '쉬기' : '준비!');
  }

  function paintCard(t: number, ph: RoundMsg['phase']) {
    if (!r) return;
    const win = r.win ?? -1, mine = win === r.team, tie = win === -1;
    hide(cSub, tie);
    if (!tie) txt(cSub, mine ? '냥님이 더 크게 자랐어요!' : '아쉬워요, 다음 판엔 꼭!');
    txt(cH, tie ? '무승부!' : mine ? '우리 팀 승리!' : '상대 팀 승리');
    tog(cH, 'win', mine);
    hide(goal, !r.byTarget);
    if (r.byTarget) txt(goal, mine ? '우리가 목표 달성!' : '상대가 목표 달성');
    hide(mvp, !r.mvp);
    if (r.mvp) txt(mvp, `이긴 팀 MVP · ${nickText(r.mvp)}`);
    hide(fed, myFed === null);
    if (myFed !== null) txt(fed, `내가 바친 츄르 ${myFed.toLocaleString('ko-KR')}개`);
    txt(nextL, `다음 판까지 ${Math.ceil(ph === 'result' ? t + R.nextSec : t)}초`);
    small(cBtn, cBtnT, r.ready);
    if (mine && confRound !== r.round) { confRound = r.round; confetti(); } // 이긴 판마다 한 번
    hide(conf, !mine);
  }

  function tick() {
    if (!r) return;
    const t = left(), ph = r.phase, rdy = r.ready;
    const res = ph === 'result' || ph === 'next';
    tog(top, 'on', true);
    tog(body, 'rb-on', true);
    tog(body, 'rb-busy', ph === 'count' || res);
    // 막대(count·play·result·next)
    const barOn = ph !== 'lobby' && ph !== 'wait';
    hide(bar, !barOn);
    if (barOn) {
      txt(cT, ph === 'play' ? mmss(t) : ph === 'count' ? '곧 시작' : '판 끝');
      const g = ph === 'play' || ph === 'count' ? `목표 ${num(r.target)}배` : '';
      txt(cG, g); hide(cG, !g);
    } else quiet();
    // 대기실: 큰 준비 단추 / 준비한 뒤(또는 wait): 나무판
    const goOn = ph === 'lobby' && !rdy;
    hide(go, !goOn);
    const waitOn = ph === 'wait' || (ph === 'lobby' && rdy);
    hide(waitP, !waitOn);
    if (waitOn) {
      txt(wL, ph === 'wait' ? `곧 시작 ${Math.ceil(t)}초` : '곧 시작해요');
      txt(wM, `우리 ${r.members[r.team]}명 : 상대 ${r.members[r.team === 0 ? 1 : 0]}명`);
      small(wBtn, wBtnT, rdy);
    }
    // 구경(준비 안 함)이면 막대 아래 참가하기
    const joinOn = !rdy && (ph === 'play' || ph === 'count');
    hide(join, !joinOn);
    // 마지막 1분 알림: 남은 초가 finalSec 을 막 넘어 내려온 순간만(중간에 들어온 사람은 안 알림)
    if (ph === 'play') {
      const s = Math.ceil(t);
      if (prevLeft > R.finalSec && s <= R.finalSec && s > 0) say(FINAL_TEXT, 'hot');
      prevLeft = s;
    } else prevLeft = -1;
    // 3·2·1
    tog(big, 'on', ph === 'count');
    if (ph === 'count') txt(big, String(Math.max(1, Math.ceil(t))));
    // 결과 카드
    tog(card, 'on', res);
    tog(body, 'rb-card-on', res);
    if (res) paintCard(t, ph);
    act = goOn ? go : waitOn ? wBtn : joinOn ? join : res ? cBtn : null;
    fitTop();
    tellBand();
    tellCard();
  }

  /** 다음 초가 바뀌는 순간에 한 번 더(끝 시각이 없는 대기실은 시계 없음) */
  function schedule() {
    clearTimeout(timer);
    timer = 0;
    if (!r || r.phase === 'lobby') return;
    const ms = r.endsAt - (Date.now() + off);
    if (ms <= 0) return;
    timer = window.setTimeout(() => { tick(); schedule(); }, (ms % 1000 || 1000) + 15);
  }

  const relayout = () => { fitTop(); tellBand(); tellCard(); };
  addEventListener('resize', relayout);
  onDeviceChange(relayout);
  new ResizeObserver(tellBand).observe(band);
  new ResizeObserver(tellCard).observe(card);

  return {
    setRound(m, serverOff) {
      if (m.round !== roundNo) { // 새 판: 알림 상태 초기화
        roundNo = m.round; lead = 0; nearDone = false; fresh = true; prevLeft = -1; said.clear(); quiet();
        if (myFed !== null) myFed = 0;
      }
      r = m; off = serverOff;
      own = m.sizes[m.team]; rival = m.sizes[m.team === 0 ? 1 : 0];
      drawSizes(); watchSizes(); tick(); schedule();
    },
    setSizes(o, v) {
      if (o === own && v === rival) return;
      own = o; rival = v;
      drawSizes(); watchSizes();
    },
    setMyFed(n) {
      if (n === myFed) return;
      myFed = n;
      if (r && card.classList.contains('on')) paintCard(left(), r.phase);
    },
  };
}

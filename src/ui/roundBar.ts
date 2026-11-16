// 팀 대결 판 표시. 값은 서버 'round'(단계가 바뀔 때)·'cat'(크기, 초당 1번 이하) 메시지, 혼자 모드는 mapLab 이 주는 두 냥님 크기. 사이 시간은 여기서 센다.
//  ① 맨 위 대결 띠(duelBar.ts): 주황은 왼쪽·파랑은 오른쪽에서 가운데(목표)로. 가운데 알약 = 시계(혼자 모드는 목표 12배)
//  ② 아래 판 시트: lobby(자유 시간) = 맨 아래 얇은 한 줄 '자유 시간 · 마음껏 캐고 키워요' + 금색 '대결 시작'(= 준비. 엄지 구역을 비움)
//     · 준비함/wait = 곧 시작 N초 + 쉬기 · 구경 중(play) = 참가하기. 판이 시작되면(count→play) '대결 시작! 모두 처음부터예요' 알림
//  ③ 가운데 3·2·1 큰 숫자  ④ 결과(resultScreen.ts: 위 리본 + 아래 시트)
//  알림(마지막 1분 · 역전 · 목표 가까움)은 알림 한 체계(toast.ts)의 '중요' 모양으로 띄운다.
// body class: rs-open(판 시트가 보임, 높이 --gc-rs-h: 안내 말풍선이 그 위로) · rf-open(자유 시간 한 줄만 보임, 높이 --gc-rs-h) · rb-busy(3·2·1 또는 결과)
// 주의: body 에 붙이는 class 이름은 이 파일 요소 class(rb-sheet 등)와 절대 같게 하지 않는다(같으면 그 규칙이 body 에 걸린다).
// 시계는 끝 시각이 있는 단계에서만, 초가 바뀌는 순간에만 돈다. 글자·class 는 바뀐 것만 고친다.
import './theme';
import { createDuelBar, type Team } from './duelBar';
import { createResultScreen } from './resultScreen';
import { teamEmblem } from './icons';
import { uiZoom } from './theme';
import { nickText } from './nickWords';
import { RULES } from '../../shared/rules';
import type { RoundMsg } from '../../shared/protocol';

export interface RoundBar {
  /** 서버가 판 상태를 줌. serverOff = 서버 시계 - 내 시계(ms) */
  setRound(r: RoundMsg, serverOff: number): void;
  /** 우리·상대 냥님 크기(배). 혼자 모드는 매 프레임 불러도 됨(바뀐 것만 그림) */
  setSizes(own: number, rival: number): void;
  /** 이번 판에 내가 바친 츄르 수(결과 화면). 안 불리면 그 줄을 숨긴다 */
  setMyFed(n: number): void;
  /** 내 팀(혼자 모드 기본 0. 온라인은 판 메시지의 팀) */
  setTeam(t: Team): void;
  /** 혼자 모드 가운데 알약 글자(?loop=2: 지난 시간 · 목표 150배). 안 부르면 '목표 N배' */
  setSolo?(text: string, sub: string): void;
}
export type Notify = (text: string, tone?: 'hot') => void;

const R = RULES.round;
// 화면 표시 값(게임 숫자 아님)
const ALERT_AGAIN_MS = 8000; // 같은 알림을 다시 띄우지 않는 시간
const NEAR_GOAL = 0.8; // 우리 크기가 목표의 이 비율을 처음 넘으면 '목표까지 조금만!'

const STYLE_ID = 'gc-rb-style';
// 판 시트: 폰은 왼쪽 아래(오른쪽 행동 단추 줄 128px 비움), PC 는 아래 가운데(감정 줄 위). 행동 카드가 뜨면(body.ap-open) 숨김
const RB_CSS = `
.rb-sheet{position:fixed;left:var(--gc-edge);right:128px;bottom:calc(34px + env(safe-area-inset-bottom));z-index:var(--gc-z-sheet);display:none;flex-direction:column;gap:var(--gc-s2);
  max-width:360px;box-sizing:border-box;padding:var(--gc-s3);pointer-events:none;animation:gc-up var(--gc-t-up) ease-out}
.rb-sheet.on{display:flex}
body.ap-open .rb-sheet{display:none}
.rb-line{display:flex;align-items:center;justify-content:space-between;gap:var(--gc-s2);min-height:24px}
.rb-msg{min-width:0;font-size:var(--gc-fs-b);line-height:1.2;font-variant-numeric:tabular-nums}
.rb-teams{display:flex;align-items:center;justify-content:center;gap:var(--gc-s3);font-size:var(--gc-fs-n2);font-variant-numeric:tabular-nums}
.rb-team{display:flex;align-items:center;gap:var(--gc-s1);white-space:nowrap}
.rb-team i{display:block;width:26px;height:28px}
.rb-team small{padding:0 6px;border:2px solid var(--gc-ink);border-radius:var(--gc-r-chip);background:var(--gc-gold);font-size:var(--gc-fs-s);line-height:18px}
.rb-vs{font-size:var(--gc-fs-s);color:var(--gc-ink-sub)}
.rb-sm{flex:none;display:flex;align-items:center;justify-content:center;gap:var(--gc-s2);min-width:88px;height:44px;padding:0 var(--gc-s3);font-size:var(--gc-fs-b);pointer-events:auto}
.rb-sheet [hidden]{display:none!important}
.rb-sheet.rb-free{bottom:calc(6px + env(safe-area-inset-bottom));padding:var(--gc-s1) var(--gc-s1) var(--gc-s1) var(--gc-s3);border-radius:var(--gc-r-chip)}
.rb-free .rb-line{min-height:0}
.rb-fm{display:flex;flex-direction:column;line-height:1.15}
.rb-fm b{font-weight:400;font-size:var(--gc-fs-b)}
.rb-fm small{font-size:var(--gc-fs-s);color:var(--gc-ink-sub);white-space:nowrap}
.rb-free .rb-sm{min-width:0;height:38px;animation:rb-breath 1.6s ease-in-out 3}
@keyframes rb-breath{0%,100%{transform:scale(1)}50%{transform:scale(1.04)}}
body.pc .rb-sheet{left:0;right:0;width:360px;margin:0 auto;bottom:90px}
body.pc .rb-sheet.rb-free{width:max-content;max-width:none}
body.pc .rb-fm{flex-direction:row;align-items:baseline;gap:var(--gc-s2)}
body.pc .rb-fm small{font-size:var(--gc-fs-b)}
body.pc .rb-fm b::after{content:' ·';color:var(--gc-ink-sub)}
.rb-big{position:fixed;left:0;right:0;top:26vh;z-index:var(--gc-z-sheet);display:none;text-align:center;pointer-events:none;font-family:var(--gc-font);font-weight:400;
  font-size:120px;line-height:1;color:var(--gc-gold);-webkit-text-stroke:10px var(--gc-ink);paint-order:stroke fill;text-shadow:0 8px 0 rgba(74,42,20,.3)}
.rb-big.on{display:block;animation:rb-count .5s var(--gc-ease-pop)}
@keyframes rb-count{0%{transform:scale(1.6);opacity:0}100%{transform:none;opacity:1}}
body.pc .rb-big{font-size:140px}
@media (prefers-reduced-motion:reduce){.rb-free .rb-sm,.rb-big.on{animation:none}}
.clean .rb-sheet,.clean .rb-big{display:none!important}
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
const typing = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable);
const FINAL_TEXT = `마지막 ${R.finalSec % 60 === 0 ? `${R.finalSec / 60}분` : `${R.finalSec}초`}! 조공 ${R.finalMul}배`;

/** 단추(+ PC 글쇠 R) */
function button(cls: string, label: HTMLElement): HTMLButtonElement {
  const b = el('button', `gc-btn ${cls}`);
  b.type = 'button';
  b.append(el('kbd', 'gc-kbd', 'R'), label);
  return b;
}

/** onReady = 준비(true)/쉬기(false) 단추를 눌렀을 때. notify = 알림(없으면 안 띄움) */
export function createRoundBar(host: HTMLElement = document.body, onReady: (v: boolean) => void = () => {}, notify: Notify = () => {}): RoundBar {
  if (!document.getElementById(STYLE_ID)) { const s = el('style'); s.id = STYLE_ID; s.textContent = RB_CSS; document.head.appendChild(s); }
  const body = document.body;
  const bar = createDuelBar(host);
  const res = createResultScreen(host);

  // ② 판 시트
  const sheet = el('div', 'rb-sheet gc-panel');
  sheet.setAttribute('role', 'group');
  const line = el('div', 'rb-line'), msg = el('span', 'rb-msg'), smT = el('span');
  const fm = el('span', 'rb-msg rb-fm'); // 자유 시간 글(폰은 두 줄로 쌓고, PC 는 한 줄)
  fm.append(el('b', '', '자유 시간'), el('small', '', '마음껏 캐고 키워요'));
  const sm = button('rb-sm', smT);
  line.append(msg, fm, sm);
  const teams = el('div', 'rb-teams');
  const teamEl = (t: Team) => {
    const d = el('span', 'rb-team'), ic = el('i'), n = el('b'), me = el('small', '', '우리');
    ic.innerHTML = teamEmblem(t);
    d.append(ic, n, me);
    return { d, n, me };
  };
  const T0 = teamEl(0), T1 = teamEl(1);
  teams.append(T0.d, el('span', 'rb-vs', 'vs'), T1.d);
  sheet.append(line, teams);
  // ③ 3·2·1
  const big = el('div', 'rb-big');
  big.setAttribute('aria-live', 'assertive');
  host.append(sheet, big);

  let solo: [string, string] | null = null;
  let r: RoundMsg | null = null, off = 0, own = 1, rival = 1, myFed: number | null = null, team: Team = 0;
  let roundNo = NaN, lead = 0, nearDone = false, fresh = true, prevLeft = -1, lastBig = '';
  let timer = 0, rsH = '';
  let act: HTMLButtonElement | null = null; // 지금 보이는 준비·쉬기·참가 단추(R 키가 누른다)
  const said = new Map<string, number>();
  const left = () => (r ? Math.max(0, (r.endsAt - (Date.now() + off)) / 1000) : 0);

  for (const b of [sm, res.btn]) b.addEventListener('click', () => { b.blur(); if (r) onReady(!r.ready); });
  // R 키: Ctrl·Meta·Alt 조합(새로고침 등)·키 반복·글 쓰는 칸이면 무시
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyR' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    if (!act) return;
    e.preventDefault();
    act.click();
  });

  function say(text: string, hot: boolean) {
    const now = performance.now();
    if (now - (said.get(text) ?? -Infinity) < ALERT_AGAIN_MS) return;
    said.set(text, now);
    notify(text, hot ? 'hot' : undefined);
  }

  function drawSizes() {
    bar.setSizes(team === 0 ? own : rival, team === 0 ? rival : own);
  }

  /** 판 중 알림 ②역전 ③목표 가까움 (크기가 바뀔 때) */
  function watchSizes() {
    if (!r || r.phase !== 'play') return;
    if (fresh) { fresh = false; nearDone = own >= r.target * NEAR_GOAL; } // 중간에 들어온 사람은 이미 넘은 것을 알리지 않음
    const d = own - rival, now = Math.abs(d) < R.tieSize ? 0 : d > 0 ? 1 : -1;
    if (now !== 0 && lead !== 0 && now !== lead) say(now > 0 ? '역전! 우리가 앞서요' : '상대가 앞서가요!', now > 0);
    if (now !== 0) lead = now;
    if (!nearDone && own >= r.target * NEAR_GOAL) { nearDone = true; say('목표까지 조금만!', true); }
  }

  /** 판 시트 높이를 알려 줌(zoom 전 px): 안내 말풍선이 그 위로 비켜 선다 */
  function tellSheet() {
    const on = sheet.classList.contains('on') && !body.classList.contains('ap-open'), free = sheet.classList.contains('rb-free');
    tog(body, 'rs-open', on && !free); // 자유 시간 한 줄은 rf-open: 안내를 줄이거나 조이스틱 안내를 숨기지 않고 말풍선만 그 위로
    tog(body, 'rf-open', on && free);
    if (!on) return;
    const v = `${Math.round(sheet.getBoundingClientRect().height / uiZoom())}px`;
    if (v !== rsH) { rsH = v; body.style.setProperty('--gc-rs-h', v); }
  }

  function tick() {
    if (!r) { bar.setCenter(solo?.[0] ?? `${R.targetSize}배`, solo?.[1] ?? '목표'); return; }
    const t = left(), ph = r.phase, rdy = r.ready;
    const resOn = ph === 'result' || ph === 'next';
    tog(body, 'rb-busy', ph === 'count' || resOn);
    // ① 가운데 알약
    bar.setCenter(ph === 'play' ? mmss(t) : ph === 'count' ? mmss(R.playSec) : ph === 'lobby' && !rdy ? '자유' : ph === 'lobby' || ph === 'wait' ? '대기' : '끝', `${r.target}배`);
    // ② 판 시트
    const freeOn = ph === 'lobby' && !rdy; // 자유 시간: 얇은 한 줄 + '대결 시작'
    const waitOn = ph === 'wait' || (ph === 'lobby' && rdy);
    const joinOn = !rdy && (ph === 'play' || ph === 'count');
    tog(sheet, 'on', freeOn || waitOn || joinOn);
    tog(sheet, 'rb-free', freeOn);
    const anyone = r.members[0] + r.members[1] > 0; // 아무도 준비 안 한 대기실은 '0명 vs 0명' 대신 인원 줄을 숨김
    hide(teams, !waitOn || !anyone); hide(msg, freeOn); hide(fm, !freeOn);
    if (waitOn) {
      const mine = r.team;
      txt(T0.n, `${r.members[0]}명`); txt(T1.n, `${r.members[1]}명`);
      hide(T0.me, mine !== 0); hide(T1.me, mine !== 1);
    }
    if (freeOn) {
      txt(smT, '대결 시작'); tog(sm, 'sub', false);
    } else if (waitOn) {
      txt(msg, ph === 'wait' ? `곧 시작 ${Math.ceil(t)}초` : '다른 사람을 기다려요');
      txt(smT, rdy ? '쉬기' : '준비!'); tog(sm, 'sub', rdy);
    } else if (joinOn) {
      txt(msg, '구경 중이에요');
      txt(smT, '참가하기'); tog(sm, 'sub', false);
    }
    // 마지막 1분 알림: 남은 초가 finalSec 을 막 넘어 내려온 순간만(중간에 들어온 사람은 안 알림)
    if (ph === 'play') {
      const s = Math.ceil(t);
      if (prevLeft > R.finalSec && s <= R.finalSec && s > 0) say(FINAL_TEXT, true);
      prevLeft = s;
    } else prevLeft = -1;
    // ③ 3·2·1 (숫자가 바뀔 때마다 다시 튕김)
    const bigTxt = ph === 'count' ? String(Math.max(1, Math.ceil(t))) : '';
    if (bigTxt !== lastBig) {
      lastBig = bigTxt;
      big.classList.remove('on');
      if (bigTxt) { big.textContent = bigTxt; void big.offsetWidth; big.classList.add('on'); }
    }
    // ④ 결과
    res.show(resOn ? {
      win: (r.win ?? -1) as 0 | 1 | -1, mine: r.team, byTarget: !!r.byTarget, target: r.target,
      mvp: r.mvp ? nickText(r.mvp) : null, myFed, nextSec: ph === 'result' ? t + R.nextSec : t, ready: rdy,
    } : null);
    act = freeOn || waitOn || joinOn ? sm : resOn ? res.btn : null;
    tellSheet();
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

  bar.setMine(team);
  new ResizeObserver(tellSheet).observe(sheet);
  // 행동 카드가 오르내리면(body.ap-open) 판 시트 자리 알림을 다시
  new MutationObserver(tellSheet).observe(body, { attributes: true, attributeFilter: ['class'] });
  tick();

  return {
    setRound(m, serverOff) {
      if (m.round !== roundNo) { // 새 판: 알림 상태 초기화
        roundNo = m.round; lead = 0; nearDone = false; fresh = true; prevLeft = -1; said.clear();
        if (myFed !== null) myFed = 0;
      }
      if (r?.phase === 'count' && m.phase === 'play') say('대결 시작! 모두 처음부터예요', true); // 자유 시간에 모은 것은 판에 안 넘어감
      r = m; off = serverOff;
      team = m.team; bar.setMine(team); bar.setTarget(m.target);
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
      if (r) tick();
    },
    setSolo(text, sub) { if (solo?.[0] === text && solo[1] === sub) return; solo = [text, sub]; if (!r) tick(); },
    setTeam(t) { if (t === team) return; team = t; bar.setMine(t); drawSizes(); },
  };
}

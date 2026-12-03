// 이야기 자막(docs/이야기-설계.md "아빠, 나 좀 봐 줘", 12-03): 화면 아래 가운데 크림 둥근 띠에 짧은 줄(최대 두 줄, '\n' = 줄 바꿈) · 글꼴 주아.
//  say(줄들) = 차례로 보여 줌: 읽는 시간이 지나면 다음 줄 · 탭·클릭·스페이스·엔터 = 다음 줄 · [건너뛰기](오른쪽 아래 — 위 띠·도장 알림과 안 겹침, 줄이 떠 있는 동안 늘) · ESC = 건너뛰기.
//   끝나면 Promise: 'done'(다 봄) · 'skip'(건너뛰기 — onSkip 도 부름) · 'cut'(다른 say·hush 가 끊음) · 'off'(자막 안 씀).
//  자막이 떠 있는 동안 누름은 놀이·엔딩 건너뛰기(endPose.onSkip)로 새지 않음(창 capture 단계에서 막음) · 조이스틱·단추는 숨김(body.st-on).
//  storyOn() = 이야기 자막을 쓸 때만(빠른 판 body.quick · 주소 ?story=0 이면 끔). 시작 장면 본 적 = localStorage(try/catch — 막히면 늘 처음).
// 숫자·글 shared/rules/story.ts. 사람 목소리 없음, 세상 안 글자 없음.
import '@fontsource/jua/korean-400.css'; // 시장 단독 화면·거실 어디서 떠도 같은 글꼴(이 파일을 부르는 화면마다 CSS 가 같이 옴)
import '@fontsource/jua/latin-400.css';
import { STORY_RULES as SR } from '../../shared/rules/story';

const RD = SR.read;
const CSS = `
.st-line{position:fixed;left:50%;bottom:calc(8vh + env(safe-area-inset-bottom));transform:translate(-50%,10px);z-index:60;box-sizing:border-box;
  width:max-content;max-width:min(90vw,640px);padding:10px 22px 12px;border-radius:24px;background:rgba(255,248,236,.95);color:#4a2f17;
  font:400 21px/1.45 'Jua','Malgun Gothic','Apple SD Gothic Neo',sans-serif;text-align:center;white-space:pre-line;word-break:keep-all;letter-spacing:.01em;
  box-shadow:0 4px 18px rgba(40,20,10,.3),inset 0 0 0 2px rgba(240,138,60,.22);pointer-events:none;opacity:0;transition:opacity .3s,transform .35s}
.st-line.on{opacity:1;transform:translate(-50%,0)}
.st-skip{position:fixed;right:calc(12px + env(safe-area-inset-right));bottom:calc(12px + env(safe-area-inset-bottom));z-index:61;display:flex;align-items:center;gap:4px;
  font:400 16px/1 'Jua','Malgun Gothic',sans-serif;padding:8px 14px 8px 15px;border-radius:999px;border:2px solid rgba(90,52,23,.55);background:rgba(255,248,236,.88);color:#5a3417;
  box-shadow:0 2px 0 rgba(74,42,20,.3);cursor:pointer;opacity:0;pointer-events:none;transition:opacity .3s;-webkit-tap-highlight-color:transparent}
.st-skip svg{width:14px;height:14px}
.st-skip.on{opacity:1;pointer-events:auto}
body.st-on .joy,body.st-on .cp-btns,body.st-on .cp-hint,body.st-on .gc-joyhint,body.st-on .ht-tip{visibility:hidden}
@media (min-width:900px){.st-line{font-size:27px;padding:13px 32px 15px;border-radius:30px;bottom:calc(7vh + env(safe-area-inset-bottom))}.st-skip{font-size:18px;padding:9px 16px 9px 18px;right:22px;bottom:20px}}
`;
const SKIP_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l6 5-6 5zM9 3l6 5-6 5z" fill="currentColor"/></svg>';

export type SayEnd = 'done' | 'skip' | 'cut' | 'off';
export interface SayOpts {
  /** 줄 i 가 뜰 때(시작 장면: 컷 바꾸기) */
  onLine?(i: number): void;
  /** [건너뛰기]·ESC 를 누름(장면 전체를 건너뛸 곳) */
  onSkip?(): void;
  /** 줄마다 보이는 초(없으면 글자 수로) */
  secs?: readonly number[];
  /** false = 건너뛰기 단추 없이 */
  skip?: boolean;
}
interface Run { lines: readonly string[]; i: number; o: SayOpts; res: (e: SayEnd) => void; timer: number; swapT: number; t0: number }

let el: HTMLDivElement | null = null, btn: HTMLButtonElement | null = null, cur: Run | null = null, lastEnd = -1e9, wired = false;
const now = () => performance.now();

/** 이야기 자막을 쓰나(빠른 판·?story=0 이면 안 씀) */
export function storyOn() {
  if (document.body.classList.contains('quick')) return false;
  try { return new URLSearchParams(location.search).get('story') !== '0'; } catch { return true; }
}
/** 시작 장면을 본 적(두 번째 판부터 자동 건너뛰기) */
export function introSeen() { try { return localStorage.getItem(SR.seenKey) === '1'; } catch { return false; } }
export function markIntroSeen() { try { localStorage.setItem(SR.seenKey, '1'); } catch { /* 저장이 막히면 다음에도 보여 줌 */ } }
/** 한 줄 보이는 초(글자 수로) */
export function readSecs(line: string) { return Math.min(RD.max, Math.max(RD.min, RD.base + line.replace(/\s/g, '').length * RD.perChar)); }

function ensure() {
  if (!wired) {
    wired = true;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    addEventListener('pointerdown', onDown, true); addEventListener('keydown', onKey, true);
    void document.fonts?.load('400 21px Jua', '아빠').catch(() => {}); // 첫 줄이 대체 글꼴로 번쩍 바뀌지 않게
  }
  if (!el || !document.body.contains(el)) { el = document.createElement('div'); el.className = 'st-line'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  if (!btn || !document.body.contains(btn)) {
    btn = document.createElement('button'); btn.className = 'st-skip'; btn.type = 'button'; btn.innerHTML = '건너뛰기' + SKIP_ICON;
    document.body.appendChild(btn);
  }
}
/** 누름: 자막이 떠 있으면 다음 줄(놀이·엔딩으로 안 샘) · 건너뛰기 단추면 건너뛰기 · 막 끝난 직후 누름도 삼킴 */
function onDown(e: PointerEvent) {
  if (btn && e.target instanceof Node && btn.contains(e.target)) { if (cur) { e.stopPropagation(); e.preventDefault(); skip(); } return; }
  if (cur) { e.stopPropagation(); if (now() - cur.t0 > RD.tapAfter * 1000) show(cur.i + 1); return; }
  if (now() - lastEnd < RD.eatAfter * 1000) e.stopPropagation();
}
function onKey(e: KeyboardEvent) {
  if (!cur) return;
  if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); e.stopPropagation(); if (!e.repeat && now() - cur.t0 > RD.tapAfter * 1000) show(cur.i + 1); }
  else if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); skip(); }
}
function show(i: number) {
  const c = cur; if (!c || !el) return;
  clearTimeout(c.timer); clearTimeout(c.swapT);
  if (i >= c.lines.length) { finish('done'); return; }
  c.i = i; c.t0 = now();
  const put = () => { if (cur !== c || !el) return; el.textContent = c.lines[i]; void el.offsetWidth; el.classList.add('on'); };
  if (el.classList.contains('on')) { el.classList.remove('on'); c.swapT = window.setTimeout(put, RD.swap * 1000); } else put();
  c.timer = window.setTimeout(() => { if (cur === c) show(i + 1); }, ((c.o.secs?.[i] ?? readSecs(c.lines[i])) + (i ? RD.swap : 0)) * 1000);
  c.o.onLine?.(i);
}
function finish(end: SayEnd) {
  const c = cur; if (!c) return;
  clearTimeout(c.timer); clearTimeout(c.swapT);
  cur = null; lastEnd = now();
  el?.classList.remove('on'); btn?.classList.remove('on'); document.body.classList.remove('st-on');
  if (end === 'skip') c.o.onSkip?.();
  c.res(end);
}
function skip() { if (cur) finish('skip'); }

/** 줄들을 차례로 보여 줌(앞서 떠 있던 줄은 끊음) */
export function say(lines: readonly string[], o: SayOpts = {}): Promise<SayEnd> {
  if (!lines.length || !storyOn()) return Promise.resolve('off');
  ensure();
  finish('cut');
  return new Promise<SayEnd>((res) => {
    cur = { lines, i: -1, o, res, timer: 0, swapT: 0, t0: now() };
    document.body.classList.add('st-on');
    btn!.classList.toggle('on', o.skip !== false);
    show(0);
  });
}
/** 떠 있는 줄을 끊음('cut') */
export function hush() { finish('cut'); }
/** 자막이 떠 있나 */
export function lineBusy() { return !!cur; }
/** 시험 손잡이: 지금 줄 · 건너뛰기 단추 */
(window as unknown as Record<string, unknown>).__story = { info: () => ({ on: !!cur, i: cur?.i ?? -1, text: cur ? cur.lines[cur.i] ?? '' : '', seen: introSeen() }), skip: () => skip(), next: () => cur && show(cur.i + 1) };

// 판 결과 화면: 위 리본(이긴 팀 색 띠 + 큰 글자) + 아래 시트(어떻게 이겼나 · MVP · 내가 바친 츄르 · 다음 판 · 쉬기/준비).
// 가운데는 비워 둔다(이긴 냥님이 보이게). 최종 크기는 맨 위 대결 띠가 그대로 보여 준다(같은 값을 두 번 쓰지 않음).
// 이 파일은 그리기만 한다. 값과 단추 누르기는 roundBar.ts 가 준다.
import './theme';
import { teamEmblem } from './icons';

export interface ResultView {
  /** 이긴 팀(-1 무승부) · 내 팀 */
  win: 0 | 1 | -1;
  mine: 0 | 1;
  /** 목표에 닿아 일찍 끝남 */
  byTarget: boolean;
  target: number;
  /** 이긴 팀 조공 1등 닉네임(없으면 null) */
  mvp: string | null;
  /** 이번 판 내가 바친 츄르(모르면 null) */
  myFed: number | null;
  /** 다음 판까지 초 */
  nextSec: number;
  /** 준비 중이면 '쉬기', 아니면 '준비!' */
  ready: boolean;
}
export interface ResultScreen {
  show(v: ResultView | null): void;
  /** 쉬기/준비 단추(R 키가 누름) */
  readonly btn: HTMLButtonElement;
}

const STYLE_ID = 'gc-res-style';
const TEAM = ['주황', '파랑'];
// 리본: 대결 띠 아래(폰 64px, PC 80px). 시트: 아래 엄지 구역(폰 왼쪽 12 ~ 오른쪽 12), PC 아래 가운데 400px
const CSS = `
.rb-ribbon{position:fixed;left:0;right:0;top:calc(120px + env(safe-area-inset-top));z-index:var(--gc-z-sheet);display:none;flex-direction:column;align-items:center;pointer-events:none;
  font-family:var(--gc-font);animation:rb-ribbon .7s var(--gc-ease-pop)}
.rb-ribbon.on{display:flex}
.rb-band{position:relative;display:flex;align-items:center;gap:var(--gc-s2);height:64px;padding:0 var(--gc-s5) 0 var(--gc-s3);box-sizing:border-box;max-width:calc(100% - 24px);
  background:var(--gc-gold);border:3px solid var(--gc-ink);border-radius:20px;box-shadow:var(--gc-sh-panel),inset 0 3px 0 rgba(255,255,255,.35)}
.rb-band.tie{padding:0 var(--gc-s5)}
.rb-band.t0{background:var(--gc-or)}.rb-band.t1{background:var(--gc-bl)}
.rb-band i{display:block;flex:none;width:40px;height:44px}
.rb-band b{font-weight:400;font-size:34px;line-height:1;white-space:nowrap;color:var(--gc-paper);-webkit-text-stroke:6px var(--gc-ink);paint-order:stroke fill}
.rb-band.tie b{color:var(--gc-paper)}
.rb-why{margin-top:10px;padding:4px 14px;border-radius:var(--gc-r-chip);font-size:var(--gc-fs-b);line-height:1.3;white-space:nowrap}
@keyframes rb-ribbon{0%{opacity:0;transform:scale(.6)}60%{opacity:1}100%{transform:none}}
.rb-res{position:fixed;left:var(--gc-edge);right:128px;bottom:calc(34px + env(safe-area-inset-bottom));z-index:var(--gc-z-sheet);display:none;max-width:360px;box-sizing:border-box;
  padding:var(--gc-s3) var(--gc-s4) var(--gc-s4);flex-direction:column;gap:var(--gc-s2);pointer-events:none;animation:gc-up var(--gc-t-up) ease-out}
.rb-res.on{display:flex}
.rb-res-row{display:flex;align-items:center;justify-content:space-between;gap:var(--gc-s2);font-size:var(--gc-fs-b);line-height:1.2}
.rb-res-row span{color:var(--gc-ink-sub);font-size:var(--gc-fs-s)}
.rb-res-row b{font-size:var(--gc-fs-n2);font-variant-numeric:tabular-nums;text-align:right;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rb-res-row.mvp b{color:var(--gc-ink)}
.rb-res-foot{display:flex;flex-direction:column;align-items:stretch;gap:var(--gc-s2);margin-top:var(--gc-s1)}
.rb-res-next{font-size:var(--gc-fs-s);color:var(--gc-ink-sub);text-align:center;font-variant-numeric:tabular-nums}
.rb-res-foot .gc-btn{height:52px;padding:0 var(--gc-s4);font-size:var(--gc-fs-n2);pointer-events:auto;display:flex;align-items:center;justify-content:center;gap:var(--gc-s2)}
body.pc .rb-ribbon{top:96px}
body.pc .rb-res{left:0;right:0;margin:0 auto;bottom:90px;width:360px}
body.rb-res-on .gc-joyhint{display:none}
.rb-ribbon [hidden],.rb-res [hidden]{display:none!important}
.clean .rb-ribbon,.clean .rb-res{display:none!important}
`;

export function createResultScreen(host: HTMLElement): ResultScreen {
  if (!document.getElementById(STYLE_ID)) { const s = document.createElement('style'); s.id = STYLE_ID; s.textContent = CSS; document.head.appendChild(s); }
  const ribbon = document.createElement('div');
  ribbon.className = 'rb-ribbon';
  ribbon.setAttribute('role', 'status');
  const band = document.createElement('div');
  const emb = document.createElement('i');
  const head = document.createElement('b');
  band.append(emb, head);
  const why = document.createElement('div');
  why.className = 'rb-why gc-panel';
  ribbon.append(band, why);

  const sheet = document.createElement('div');
  sheet.className = 'rb-res gc-panel';
  const row = (cls: string, label: string) => {
    const r = document.createElement('div'); r.className = `rb-res-row ${cls}`;
    const l = document.createElement('span'); l.textContent = label;
    const v = document.createElement('b');
    r.append(l, v);
    return { r, v };
  };
  const mvp = row('mvp', 'MVP'), fed = row('fed', '내가 바친 츄르');
  const foot = document.createElement('div');
  foot.className = 'rb-res-foot';
  const next = document.createElement('span');
  next.className = 'rb-res-next';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'gc-btn';
  const btnT = document.createElement('span');
  const kbd = document.createElement('kbd');
  kbd.className = 'gc-kbd';
  kbd.textContent = 'R';
  btn.append(kbd, btnT);
  foot.append(btn, next);
  sheet.append(mvp.r, fed.r, foot);
  host.append(ribbon, sheet);

  let lastKey = '';
  return {
    btn,
    show(v) {
      const on = !!v;
      ribbon.classList.toggle('on', on);
      sheet.classList.toggle('on', on);
      document.body.classList.toggle('rb-res-on', on);
      if (!v) { lastKey = ''; return; }
      const key = `${v.win}|${v.mine}|${v.byTarget}`;
      if (key !== lastKey) { // 판이 바뀌면 리본을 다시 튕긴다
        lastKey = key;
        const tie = v.win === -1, mine = v.win === v.mine;
        band.className = `rb-band ${tie ? 'tie' : `t${v.win}`}`;
        emb.hidden = tie;
        if (!tie) emb.innerHTML = teamEmblem(v.win as 0 | 1);
        head.textContent = tie ? '무승부!' : mine ? '우리 팀 승리!' : `${TEAM[v.win]} 팀 승리`;
        why.textContent = tie ? '두 냥님 크기가 같아요'
          : v.byTarget ? `${mine ? '우리' : TEAM[v.win]} 냥님이 ${v.target}배에 먼저 닿았어요` : `시간 끝! ${mine ? '우리' : TEAM[v.win]} 냥님이 더 컸어요`;
      }
      mvp.r.hidden = !v.mvp;
      if (v.mvp && mvp.v.textContent !== v.mvp) mvp.v.textContent = v.mvp;
      fed.r.hidden = v.myFed === null;
      const f = v.myFed === null ? '' : `${v.myFed.toLocaleString('ko-KR')}개`;
      if (fed.v.textContent !== f) fed.v.textContent = f;
      const n = `다음 판까지 ${Math.max(0, Math.ceil(v.nextSec))}초`;
      if (next.textContent !== n) next.textContent = n;
      const t = v.ready ? '쉬기' : '준비!';
      if (btnT.textContent !== t) { btnT.textContent = t; btn.classList.toggle('sub', v.ready); }
    },
  };
}

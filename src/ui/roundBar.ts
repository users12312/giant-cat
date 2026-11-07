// 팀 대결 화면 표시: ① 오른쪽 위 작은 나무판(남은 시간 + 우리·상대 냥님 크기 막대) ② 한가운데 큰 안내(3·2·1 · 승패 · 다음 판).
// 값은 서버의 'round' 메시지(단계가 바뀔 때)와 'cat' 메시지(크기, 초당 1번 이하)에서 오고, 사이 시간은 여기서 스스로 센다.
import './theme';
import type { RoundMsg } from '../../shared/protocol';

export interface RoundBar {
  /** 서버가 판 상태를 줌. serverOff = 서버 시계 - 내 시계(ms) */
  setRound(r: RoundMsg, serverOff: number): void;
  /** 우리·상대 냥님 크기(배) */
  setSizes(own: number, rival: number): void;
}

const STYLE_ID = 'gc-rb-style';
const CSS = `
.rb{position:fixed;right:var(--gc-s2);top:calc(var(--gc-s2) + env(safe-area-inset-top));z-index:4;width:124px;box-sizing:border-box;padding:var(--gc-s2) var(--gc-s3) var(--gc-s3);
  pointer-events:none;text-align:center;line-height:1.2;display:none}
.rb.on{display:block}
.rb-t{font-size:26px;font-variant-numeric:tabular-nums}
.rb-s{font-size:13px;color:var(--gc-wood-soft)}
.rb-tug{display:flex;height:12px;margin:var(--gc-s1) 0;border:2px solid var(--gc-wood);border-radius:var(--gc-r-chip);overflow:hidden;background:var(--gc-track)}
.rb-tug>i{display:block;height:100%;transition:width .4s}
.rb-me{background:var(--gc-orange)}.rb-rv{background:var(--gc-red);opacity:.85}
.rb-sz{display:flex;justify-content:space-between;font-size:13px;font-variant-numeric:tabular-nums}
.rb-big{position:fixed;left:50%;top:34%;transform:translate(-50%,-50%);z-index:6;pointer-events:none;text-align:center;display:none;min-width:200px;padding:var(--gc-s3) var(--gc-s4) var(--gc-s4);line-height:1.25}
.rb-big.on{display:block}
.rb-h{font-size:34px}.rb-h.win{color:var(--gc-orange)}.rb-h.lose{color:var(--gc-wood)}
.rb-n{font-size:84px;line-height:1;color:var(--gc-orange);text-shadow:0 4px 0 var(--gc-wood)}
.rb-p{font-size:16px;margin-top:var(--gc-s1)}
.rb-p.small{font-size:14px;color:var(--gc-wood-soft)}
body.pc .rb{width:150px}
.clean .rb,.clean .rb-big{display:none}
`;

const el = (cls: string, tag = 'div') => { const n = document.createElement(tag); n.className = cls; return n; };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fx = (v: number) => (Math.round(v * 100) / 100).toString();

export function createRoundBar(host: HTMLElement = document.body): RoundBar {
  if (!document.getElementById(STYLE_ID)) { const s = el('', 'style'); s.id = STYLE_ID; s.textContent = CSS; document.head.appendChild(s); }
  const box = el('rb gc-panel'), time = el('rb-t'), sub = el('rb-s'), tug = el('rb-tug'), me = el('rb-me', 'i'), rv = el('rb-rv', 'i'), sz = el('rb-sz');
  const szMe = el('', 'span'), szRv = el('', 'span');
  tug.append(me, rv); sz.append(szMe, szRv); box.append(time, sub, tug, sz);
  const big = el('rb-big gc-panel'), head = el('rb-h'), num = el('rb-n'), p1 = el('rb-p'), p2 = el('rb-p small');
  big.append(head, num, p1, p2);
  host.append(box, big);

  let r: RoundMsg | null = null, off = 0, own = 1, rival = 1;
  const left = () => (r ? Math.max(0, (r.endsAt - (Date.now() + off)) / 1000) : 0);

  function drawSizes() {
    const tot = Math.max(0.0001, own + rival);
    me.style.width = `${(own / tot) * 100}%`; rv.style.width = `${(rival / tot) * 100}%`;
    szMe.textContent = `우리 ${fx(own)}배`; szRv.textContent = `상대 ${fx(rival)}배`;
  }

  function tick() {
    if (!r || r.endsAt === 0) { box.classList.remove('on'); big.classList.remove('on'); return; }
    const t = left(), ph = r.phase;
    box.classList.toggle('on', ph === 'play' || ph === 'wait' || ph === 'count');
    time.textContent = ph === 'play' ? mmss(t) : ph === 'wait' ? `${Math.ceil(t)}초` : '준비';
    sub.textContent = ph === 'play' ? `목표 ${fx(r.target)}배 · ${r.members[r.team]}:${r.members[r.team === 0 ? 1 : 0]}` : ph === 'wait' ? '곧 시작해요' : '';
    const showBig = ph === 'count' || ph === 'result' || ph === 'next' || (ph === 'wait');
    big.classList.toggle('on', showBig);
    num.style.display = 'none'; p1.textContent = ''; p2.textContent = ''; head.className = 'rb-h'; head.textContent = '';
    if (ph === 'wait') { head.textContent = '팀 대결 준비!'; p1.textContent = `우리 팀 ${r.members[r.team]}명 · 상대 ${r.members[r.team === 0 ? 1 : 0]}명`; p2.textContent = 'AI 친구가 모자란 자리를 채워요'; }
    else if (ph === 'count') { num.style.display = 'block'; num.textContent = String(Math.max(1, Math.ceil(t))); head.textContent = '곧 시작!'; }
    else if (ph === 'result' || ph === 'next') {
      const win = r.win === undefined ? -1 : r.win, mine = win === r.team;
      head.textContent = win === -1 ? '무승부!' : mine ? '우리 팀 승리!' : '아쉬워요, 상대 팀 승리';
      head.classList.add(win === -1 ? 'lose' : mine ? 'win' : 'lose');
      p1.textContent = `우리 ${fx(own)}배 · 상대 ${fx(rival)}배${r.byTarget ? ' (목표 달성!)' : ''}`;
      p2.textContent = ph === 'next' ? `다음 판까지 ${Math.ceil(t)}초` : '냥님들이 서로 인사해요';
    }
  }

  setInterval(tick, 200);
  return {
    setRound(m, serverOff) { r = m; off = serverOff; own = m.sizes[m.team]; rival = m.sizes[m.team === 0 ? 1 : 0]; drawSizes(); tick(); },
    setSizes(o, v) { own = o; rival = v; drawSizes(); },
  };
}

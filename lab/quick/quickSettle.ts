// 정산(판 끝 5초): 멈춘 장면 위에 카드 — 이번 판 동전이 세어 올라감 · 새 기록 · 전 판보다 · 줄(부순 것·연쇄·쿵·잡힘·빅캣 조각) · 아래 막대가 차면 강화소(누르면 바로).
import { RULES } from '../../shared/rules';
import { COIN, FONT } from './quickHud';
import { quickSfx } from './quickSfx';
import type { RoundStats } from './quickRound';

const CSS = `
.qs-wrap{position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;padding:16px;background:radial-gradient(circle at 50% 45%,rgba(74,47,23,.25),rgba(40,24,10,.62));
  opacity:0;transition:opacity .3s;font-family:${FONT};color:#4a2f17}
.qs-wrap.on{opacity:1}
.qs-card{width:min(92vw,380px);background:#fff8ee;border-radius:28px;padding:22px 22px 18px;text-align:center;box-shadow:0 12px 40px rgba(40,20,10,.35),inset 0 -5px 0 #f1e2c8;
  transform:translateY(20px) scale(.94);transition:transform .45s cubic-bezier(.3,1.5,.5,1)}
.qs-wrap.on .qs-card{transform:none}
.qs-h{font-size:22px;color:#8b6f55;margin:0}
.qs-big{display:flex;align-items:center;justify-content:center;gap:8px;margin:6px 0 2px;font-size:58px;line-height:1.05;color:#f08a3c;-webkit-text-stroke:2px #c9692a;font-variant-numeric:tabular-nums}
.qs-badge{display:inline-block;margin:2px 4px;padding:3px 12px;border-radius:999px;font-size:15px;background:#f1e4d2;color:#5a3417}
.qs-badge.new{background:#ffc94a;color:#4a2a14;animation:qs-glow 1s infinite}
@keyframes qs-glow{50%{filter:brightness(1.15);transform:scale(1.06)}}
.qs-rows{display:grid;grid-template-columns:1fr auto;gap:5px 14px;margin:14px 6px 4px;font-size:17px;text-align:left}
.qs-rows b{font-weight:400;text-align:right;color:#c9692a}
.qs-go{margin-top:14px;width:100%;font:400 21px/1 ${FONT};padding:14px 0 13px;border-radius:18px;border:3px solid #4a2a14;background:#ffc94a;color:#4a2a14;box-shadow:0 4px 0 #4a2a14;cursor:pointer;position:relative;overflow:hidden}
.qs-go:active{transform:translateY(3px);box-shadow:0 1px 0 #4a2a14}
.qs-go i{position:absolute;left:0;bottom:0;height:5px;width:0;background:#f08a3c}
`;

export function showSettle(s: RoundStats, rec: { prev: number; newBest: boolean; best: number }): Promise<void> {
  if (!document.getElementById('qs-css')) { const st = document.createElement('style'); st.id = 'qs-css'; st.textContent = CSS; document.head.appendChild(st); }
  const w = document.createElement('div'); w.className = 'qs-wrap';
  const diff = rec.prev >= 0 ? s.coins - rec.prev : null;
  const rows: [string, string][] = [['부순 것', `${s.events}개`], ['최고 연쇄', `×${s.best}`]];
  if (s.pieces > 0) rows.push(['빅캣 와장창', `${s.pieces}조각`]);
  if (s.shocks > 0) rows.push(['쿵!', `${s.shocks}번`]);
  if (s.ate > 0) rows.push(['먹은 것', `${s.ate}개`]);
  rows.push(['잡힘', s.caught ? `${s.caught}번 (-${s.caught * RULES.quick.caught}초)` : '없음']);
  w.innerHTML = `<div class="qs-card"><p class="qs-h">시간 끝!</p><div class="qs-big">${COIN(48)}<span>0</span></div>` +
    `<div>${rec.newBest ? '<span class="qs-badge new">새 기록!</span>' : `<span class="qs-badge">최고 ${rec.best}</span>`}` +
    (diff === null ? '' : `<span class="qs-badge">전 판보다 ${diff >= 0 ? '+' : ''}${diff}</span>`) + '</div>' +
    `<div class="qs-rows">${rows.map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join('')}</div>` +
    `<button class="qs-go">강화하러 가기<i></i></button></div>`;
  document.body.appendChild(w);
  requestAnimationFrame(() => w.classList.add('on'));
  quickSfx.end();
  const num = w.querySelector('.qs-big span') as HTMLElement, bar = w.querySelector('.qs-go i') as HTMLElement;
  const t0 = performance.now(), countMs = Math.min(1400, 300 + s.coins * 12), total = RULES.quick.settle * 1000;
  return new Promise((done) => {
    let fin = false, lastN = -1;
    const finish = () => { if (fin) return; fin = true; quickSfx.tap(); w.classList.remove('on'); setTimeout(() => w.remove(), 300); done(); };
    (w.querySelector('.qs-go') as HTMLButtonElement).onclick = finish;
    const step = () => {
      if (fin) return;
      const ms = performance.now() - t0, u = Math.min(1, ms / countMs), n = Math.round(s.coins * (1 - (1 - u) ** 3));
      if (n !== lastN) { lastN = n; num.textContent = String(n); if (n % 3 === 0 && u < 1) quickSfx.count(); }
      bar.style.width = `${Math.min(100, ms / total * 100)}%`;
      if (ms >= total) finish(); else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

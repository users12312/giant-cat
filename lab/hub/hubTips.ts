// 광장 첫 방문 안내(한 번만): 짧은 말풍선 셋(오르기 문 · 옷장 가게 · 호수 낚시). 누르면 다음, '그만 보기'로 바로 닫음, 다시는 안 나옴.
// 말풍선 꼬리는 가리키는 곳(화면 점)이 보이면 그쪽으로, 안 보이면 방향 글만. 시험 주소 &tips=1 이면 본 적 있어도 다시 보여 줌.
import { isPc } from '../../src/ui/device';
import { uiZoom } from '../../src/ui/theme';

const KEY = 'gc-hub-tips-v1';
const CSS = `
.ht{position:fixed;left:0;top:0;z-index:calc(var(--gc-z-hud) + 5);width:280px;margin-left:-140px;font-family:var(--gc-font);color:var(--gc-ink);pointer-events:auto;transition:opacity .25s,transform .25s}
.ht.hide{opacity:0;pointer-events:none}
.ht-card{position:relative;background:var(--gc-paper);border:3px solid #ffb3c8;border-radius:20px;padding:12px 14px 10px;box-shadow:0 5px 0 var(--gc-paper-lip),0 10px 24px rgba(43,26,16,.2);animation:ht-in .35s var(--gc-ease-pop)}
.ht-card:after{content:'';position:absolute;left:var(--tx,50%);bottom:-13px;margin-left:-11px;border:11px solid transparent;border-bottom:0;border-top:13px solid #ffb3c8}
.ht.up .ht-card:after{bottom:auto;top:-13px;border-top:0;border-bottom:13px solid #ffb3c8}
.ht.flat .ht-card:after{display:none}
.ht.left .ht-card:after{left:-13px;bottom:auto;top:var(--ty,50%);margin:-11px 0 0;border:11px solid transparent;border-left:0;border-right:13px solid #ffb3c8}
.ht-t{font-size:18px;line-height:1.3;word-break:keep-all}
.ht-s{font-size:14px;color:var(--gc-ink-sub);margin-top:3px;word-break:keep-all}
.ht-row{display:flex;justify-content:space-between;align-items:center;margin-top:9px}
.ht-row i{font-style:normal;font-size:13px;color:var(--gc-ink-sub)}
.ht-row button{font:inherit;border:0;cursor:pointer;border-radius:999px}
.ht-no{background:none;color:var(--gc-ink-sub);font-size:14px!important;padding:6px 6px}
.ht-go{background:#ff8fb1;color:#fff;font-size:17px!important;padding:7px 18px;box-shadow:0 3px 0 #d9667f}
body.pc .ht{zoom:var(--gc-zoom,1)}
@keyframes ht-in{0%{transform:scale(.7);opacity:0}100%{transform:scale(1);opacity:1}}
@media (prefers-reduced-motion:reduce){.ht-card{animation:none}}
`;
/** at = 가리킬 화면 점(안 보이면 null) · lift = 그 점에서 위로 띄울 css px(이름표 위를 가리킬 때) */
export interface Tip { title: string; sub: string; at(): { x: number; y: number } | null; lift?: number; side?: boolean /* PC: 대상 옆(오른쪽)에 띄워 대상을 안 가림 */ }

/** 처음이면 보여 줌. 닫히면 onDone. 돌려준 update 를 매 프레임 부름(꼬리 자리 따라감) */
export function startHubTips(tips: Tip[], force = false, onDone?: () => void) {
  let seen = false;
  try { seen = localStorage.getItem(KEY) === '1'; } catch { /* 처음으로 봄 */ }
  if (seen && !force) return null;
  if (!document.getElementById('ht-css')) { const s = document.createElement('style'); s.id = 'ht-css'; s.textContent = CSS; document.head.appendChild(s); }
  const box = document.createElement('div'); box.className = 'ht'; box.setAttribute('role', 'dialog');
  box.innerHTML = '<div class="ht-card"><div class="ht-t"></div><div class="ht-s"></div><div class="ht-row"><button class="ht-no">그만 보기</button><i></i><button class="ht-go"></button></div></div>';
  document.getElementById('ui')!.append(box);
  const tt = box.querySelector('.ht-t')!, ts = box.querySelector('.ht-s')!, ti = box.querySelector('.ht-row i')!, go = box.querySelector<HTMLButtonElement>('.ht-go')!;
  let i = 0, done = false;
  const save = () => { try { localStorage.setItem(KEY, '1'); } catch { /* 이번만 */ } };
  save(); // 한 번 보인 것으로 셈(중간에 나가도 다시 안 나옴)
  function show() {
    const t = tips[i]; tt.textContent = t.title; ts.textContent = t.sub; ti.textContent = `${i + 1} / ${tips.length}`;
    go.textContent = i + 1 < tips.length ? '다음' : '알았어요';
    const c = box.querySelector<HTMLElement>('.ht-card')!; c.style.animation = 'none'; void c.offsetWidth; c.style.animation = '';
  }
  function close() { if (done) return; done = true; box.classList.add('hide'); setTimeout(() => box.remove(), 300); onDone?.(); }
  go.addEventListener('click', (e) => { e.stopPropagation(); if (++i >= tips.length) close(); else show(); });
  box.querySelector('.ht-no')!.addEventListener('click', (e) => { e.stopPropagation(); close(); });
  box.addEventListener('pointerdown', (e) => e.stopPropagation()); // 말풍선을 눌러도 화면 끌기·걷기로 안 넘어감
  show();
  return {
    get open() { return !done; },
    update() {
      if (done) return;
      const z = uiZoom(), W = innerWidth / z, Hh = innerHeight / z, p = tips[i].at(), half = 140;
      let x = W / 2, y = Hh * (isPc() ? 0.66 : 0.6), cls = 'flat', tx = 50;
      if (p) {
        const px = p.x / z, py = p.y / z - (tips[i].lift ?? 0);
        x = Math.max(half + 10, Math.min(W - half - 10, px)); tx = Math.max(12, Math.min(88, 50 + ((px - x) / 280) * 100));
        if (py - 160 > 200) { y = py - 160; cls = ''; } else { y = py + 22; cls = 'up'; } // 위 띠 아래 자리가 있으면 점 위에(꼬리가 아래로)
        y = Math.min(y, Hh - 250);
        if (tips[i].side && isPc() && px + 140 + 40 + 280 < W) { x = px + 140 + 60 + half; y = Math.max(210, py - 80); cls = 'left'; box.style.setProperty('--ty', '70px'); } // 대상 오른쪽 옆, 꼬리는 왼쪽(대상) 쪽
      }
      box.className = 'ht ' + cls; box.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px)`;
      box.style.setProperty('--tx', `${tx.toFixed(0)}%`);
    },
  };
}

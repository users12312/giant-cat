// 광장 기록판(서쪽 게시판 앞에서 열기): 전국 고양이 이번 시즌 · 내 기록(rewardStore) · 개척자(층을 처음 연 사람들).
// 온라인이면 시즌 값·개척자 이름·지난 시즌은 서버(lab/hub/hubNation.ts → GET /nation). 혼자 모드는 이 브라우저 값과 빈 칸 안내만.
import './theme';
import { rewardStore } from './rewardStore';
import { yarnIcon } from './rewardArt';
import { uiSfx } from './soundBtn';
import { NICK_FRONT, NICK_BACK } from './nickWords';
import type { Nick } from '../../shared/protocol';

const CSS = `
.hbd{position:fixed;inset:0;z-index:var(--gc-z-modal);display:grid;place-items:center;background:radial-gradient(ellipse at 50% 40%,rgba(43,26,16,.15),rgba(43,26,16,.5));font-family:var(--gc-font);color:var(--gc-ink);pointer-events:auto}
.hbd.out{animation:hbd-out .15s ease-in forwards}
.hbd-card{width:min(360px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow-y:auto;box-sizing:border-box;background:var(--gc-paper);border-radius:26px;padding:18px 18px 16px;
  box-shadow:0 8px 0 var(--gc-paper-lip),0 18px 40px rgba(43,26,16,.3);animation:hbd-in .3s var(--gc-ease-pop);border:4px solid #b07c48}
body.pc .hbd-card{zoom:var(--gc-zoom,1)}
.hbd h2{font-weight:400;font-size:30px;margin:0 0 10px;text-align:center}
.hbd h3{font-weight:400;font-size:17px;margin:12px 0 6px;color:var(--gc-or-deep)}
.hbd-box{background:#fbefd9;border-radius:16px;padding:6px 12px}
.hbd-row{display:flex;align-items:center;gap:8px;height:30px;font-size:16px}
.hbd-row span{flex:1}.hbd-row b{font-weight:400;font-size:19px}
.hbd-row svg{flex:none}
.hbd-note{font-size:14px;color:var(--gc-ink-sub);line-height:1.35;word-break:keep-all;padding:6px 0}
.hbd-close{display:block;width:100%;height:56px;margin-top:14px;border:0;border-radius:18px;background:var(--gc-gold);box-shadow:0 5px 0 var(--gc-gold-lip);font:400 22px var(--gc-font);color:var(--gc-ink);cursor:pointer}
.hbd-close:active{transform:translateY(3px);box-shadow:0 2px 0 var(--gc-gold-lip)}
@keyframes hbd-in{0%{transform:scale(.75);opacity:0}70%{transform:scale(1.05);opacity:1}100%{transform:scale(1)}}
@keyframes hbd-out{to{opacity:0}}
`;
const fmt = (n: number) => Math.round(n).toLocaleString('ko-KR');

export interface BoardNation {
  season: number; layer: number; name: string; nextName: string | null; size: number; pts: number; need: number; have: number;
  pioneers?: Record<string, Nick[]>; history?: { season: number; total: number }[];
}
const nickName = (n: Nick) => `${NICK_FRONT[n[0]] ?? ""} ${NICK_BACK[n[1]] ?? ""}`.trim() || "고양이";
/** 개척자 칸: 층마다 이름(온라인), 없으면 안내 */
function pioneerHtml(n: BoardNation): string {
  const rows = Object.entries(n.pioneers ?? {}).filter(([, v]) => v.length).sort(([a], [b]) => Number(a) - Number(b))
    .map(([k, v]) => `<p class="hbd-note"><b>${k}층 꼭대기</b> ${v.slice(0, 10).map(nickName).join(", ")}</p>`);
  const past = (n.history ?? []).slice(0, 3).map((h) => `<p class="hbd-note">시즌 ${h.season}: 우주까지 ${fmt(h.total)}</p>`);
  return rows.length || past.length ? [...rows, ...past].join("")
    : `<p class="hbd-note">층이 처음 열릴 때 함께 키운 사람들의 이름이 여기에 적혀요.${n.layer < 2 ? " 아직 2층은 열리지 않았어요." : ""}</p>`;
}

let open = false;
/** 기록판 열기(닫히면 끝나는 Promise) */
export function openHubBoard(n: BoardNation): Promise<void> {
  if (open) return Promise.resolve();
  open = true;
  if (!document.getElementById('hbd-css')) { const s = document.createElement('style'); s.id = 'hbd-css'; s.textContent = CSS; document.head.appendChild(s); }
  const sfx = uiSfx(); sfx.unlock(); sfx.uiTap(0.7);
  const st = rewardStore.get(), L = st.life, fish = rewardStore.fishToday();
  const row = (k: string, v: string, icon = '') => `<div class="hbd-row">${icon}<span>${k}</span><b>${v}</b></div>`;
  const root = document.createElement('div'); root.className = 'hbd'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', '기록판');
  root.innerHTML = `<div class="hbd-card"><h2>기록판</h2>
<h3>전국 고양이 · 시즌 ${n.season}</h3><div class="hbd-box">
${row('지금 층', `${n.layer}층 ${n.name}`)}${row('크기', `${n.size.toFixed(1)}배`)}${row('함께 키운 만큼', fmt(n.pts))}
${n.nextName ? row(`${n.layer + 1}층 ${n.nextName}까지`, fmt(Math.max(0, n.need - n.have))) : row('다음 층', '없음(꼭대기)')}</div>
<h3>내 기록</h3><div class="hbd-box">
${row('한 판', fmt(L.matches))}${row('이긴 판', fmt(L.wins))}${row('뺏은 꼬리', fmt(L.steals))}${row('갖다 준 꼬리', fmt(L.delivers))}
${row('모은 털실', fmt(L.yarnEarned), yarnIcon(22))}${row('오늘 낚시 털실', `${fish.got} / ${fish.cap}`)}</div>
<h3>개척자</h3><div class="hbd-box">${pioneerHtml(n)}</div>
<button type="button" class="hbd-close">닫기</button></div>`;
  document.body.appendChild(root);
  return new Promise<void>((res) => {
    const close = () => { if (!open) return; open = false; sfx.uiTap(0.5); root.classList.add('out'); setTimeout(() => root.remove(), 160); removeEventListener('keydown', key); res(); };
    const key = (e: KeyboardEvent) => { if (e.code === 'Escape') close(); };
    root.querySelector('.hbd-close')!.addEventListener('click', close);
    setTimeout(() => root.addEventListener('click', (e) => { if (e.target === root) close(); }), 350); // 연 손가락의 click 이 바로 닫지 않게
    addEventListener('keydown', key);
  });
}

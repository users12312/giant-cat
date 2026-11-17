// 광장 ↔ 미니게임 넘어가기: 하늘색 화면이 동그랗게 닫히며(발바닥 + 한 줄) 다음 주소로 간다.
// 다음 장(game.html)의 불러오는 화면(#load, 같은 하늘색·발바닥)이 그대로 이어받아서 한 장면처럼 보인다. 움직임 줄이기 설정이면 바로 덮음.
const CSS = `
.hg{position:fixed;inset:0;z-index:200;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#bfe3f2;color:#4A2A14;
  font:400 18px 'Jua','Malgun Gothic',sans-serif;clip-path:circle(0% at 50% 50%);animation:hg-in .45s cubic-bezier(.6,0,.4,1) forwards;pointer-events:auto}
.hg svg{width:64px;height:64px;filter:drop-shadow(0 4px 0 rgba(74,42,20,.3));animation:hg-bob 1.2s ease-in-out infinite}
.hg b{font-weight:400;font-size:44px;line-height:1;color:#FFC94A;-webkit-text-stroke:7px #4A2A14;paint-order:stroke fill;text-shadow:0 5px 0 rgba(74,42,20,.3)}
@keyframes hg-in{to{clip-path:circle(75% at 50% 50%)}}
@keyframes hg-bob{50%{transform:translateY(-8px)}}
@media (prefers-reduced-motion:reduce){.hg{animation:none;clip-path:none}.hg svg{animation:none}}
`;
const PAW = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#FFF6E3"/><g fill="#FFC94A" stroke="#4A2A14" stroke-width="2.4"><ellipse cx="32" cy="42" rx="13" ry="10"/><ellipse cx="17" cy="28" rx="5" ry="7"/><ellipse cx="27" cy="19" rx="5" ry="7"/><ellipse cx="38" cy="19" rx="5" ry="7"/><ellipse cx="48" cy="28" rx="5" ry="7"/></g></svg>';

let going = false;
/** 화면을 덮고 url 로 간다. title = 큰 글자, line = 아래 한 줄 */
export function goScene(url: string, title: string, line: string) {
  if (going) return;
  going = true;
  if (!document.getElementById('hg-css')) { const s = document.createElement('style'); s.id = 'hg-css'; s.textContent = CSS; document.head.appendChild(s); }
  const d = document.createElement('div'); d.className = 'hg'; d.setAttribute('role', 'status');
  d.innerHTML = `${PAW}<b></b><span></span>`;
  d.querySelector('b')!.textContent = title; d.querySelector('span')!.textContent = line;
  document.body.appendChild(d);
  setTimeout(() => location.assign(url), 520);
}

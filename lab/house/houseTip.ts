// 시작 뒤 한 줄 안내: 로딩 화면이 사라지면 뜨고, 첫 말썽(떨어짐·쓰러짐·깨짐)이 일어나면 사라짐. 한 판에 한 번만.
import type { CatHouse } from './catHouse';

const CSS = `
.ht-tip{position:fixed;left:50%;top:calc(20% + env(safe-area-inset-top));transform:translate(-50%,6px);z-index:21;max-width:min(90vw,470px);text-align:center;
  background:rgba(255,248,236,.94);color:#4a2f17;border-radius:18px;padding:9px 16px;font:700 14px/1.5 system-ui,"Malgun Gothic",sans-serif;word-break:keep-all;
  box-shadow:0 3px 14px rgba(60,40,20,.2);pointer-events:none;opacity:0;transition:opacity .5s,transform .5s}
.ht-tip.on{opacity:1;transform:translate(-50%,0)}
.ht-tip b{color:#c9692a;font-weight:800}
body.clean .ht-tip{display:none}
`;

export function createTip(house: CatHouse) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement('div'); el.className = 'ht-tip';
  el.innerHTML = '물건을 <b>떨어뜨리고 부숴</b> 말썽 게이지를 채워요 · 아빠에게 들키지 마세요';
  document.body.appendChild(el);
  let gone = false;
  const hide = () => { if (gone) return; gone = true; el.classList.remove('on'); setTimeout(() => el.remove(), 700); };
  house.onNaughty(hide);
  const wait = setInterval(() => { // 로딩 화면(#load)이 치워진 뒤에 보임
    const ld = document.getElementById('load');
    if (ld && !ld.classList.contains('off')) return;
    clearInterval(wait);
    if (!gone) { el.classList.add('on'); setTimeout(hide, 25000); }
  }, 150);
}

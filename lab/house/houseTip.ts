// 시작 뒤 한 줄 안내: 로딩 화면이 사라지면(시작 장면이 있으면 그 뒤 — after) 뜨고, 첫 말썽(떨어짐·쓰러짐·깨짐)이 일어나면 사라짐. 한 판에 한 번만.
// 글 = 이야기 '아빠, 나 좀 봐 줘'(shared/rules/story.ts lines.tip).
import type { CatHouse } from './catHouse';
import { STORY_RULES } from '../../shared/rules/story';

const CSS = `
.ht-tip{position:fixed;left:50%;top:calc(max(20%, 112px) + env(safe-area-inset-top));transform:translate(-50%,6px);z-index:21;box-sizing:border-box;width:max-content;max-width:min(90vw,470px);text-align:center;
  background:rgba(255,248,236,.94);color:#4a2f17;border-radius:18px;padding:9px 16px;font:700 14px/1.5 system-ui,"Malgun Gothic",sans-serif;word-break:keep-all;
  box-shadow:0 3px 14px rgba(60,40,20,.2);pointer-events:none;opacity:0;transition:opacity .5s,transform .5s}
.ht-tip.on{opacity:1;transform:translate(-50%,0)}
.ht-tip b{color:#c9692a;font-weight:800}
.ht-tip small{display:block;margin-top:1px;font-size:12px;font-weight:600;color:#8a6f58}
@media (max-aspect-ratio:1/1){body:has(.ht-tip.on) .hm-list{opacity:0;transition:opacity .4s}} /* 폰 세로: 안내가 떠 있는 동안 왼쪽 '다음 크기' 판은 잠깐 비킴(위쪽 글 판이 넷 겹쳐 쌓이지 않게) */
body.clean .ht-tip,body:has(.hr-card.on) .ht-tip,body:has(.hr-fade.on) .ht-tip{display:none} /* 끝 카드·저녁 장면 위에는 안 남게 */
`;

/** after = 이것이 끝난 뒤에 보임(시작 장면 houseIntro) */
export function createTip(house: CatHouse, after?: Promise<unknown>) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement('div'); el.className = 'ht-tip';
  el.innerHTML = STORY_RULES.lines.tip;
  document.body.appendChild(el);
  let gone = false;
  const hide = () => { if (gone) return; gone = true; el.classList.remove('on'); setTimeout(() => el.remove(), 700); };
  house.onNaughty(hide);
  let ready = !after;
  void after?.then(() => { ready = true; }, () => { ready = true; });
  const wait = setInterval(() => { // 로딩 화면(#load)이 치워진 뒤(시작 장면이 있으면 그 뒤)에 보임
    const ld = document.getElementById('load');
    if (!ready || (ld && !ld.classList.contains('off'))) return;
    clearInterval(wait);
    if (!gone) { el.classList.add('on'); setTimeout(hide, 25000); }
  }, 150);
}

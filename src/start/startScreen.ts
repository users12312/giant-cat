// 첫 화면: 내 닉네임 보여 주기 + "시작하기" 주소 만들기. 3D·고양이 모델은 여기서 불러오지 않는다(게임 안 game.html 에서 불러옴).
import { NICK_FRONT, NICK_BACK, nickText } from '../ui/nickWords';
import type { Nick } from '../../shared/protocol';

const NICK_KEY = 'bigcat.nick'; // src/net/client.ts 와 같은 이름·형식 "앞번호-뒷번호"
const GUIDE_KEY = 'bigcat.guideDone'; // lab/mapGuide.ts 가 안내를 끝내면 적는 표시

function readStore(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; } // 저장소가 막혀도 화면은 뜬다
}

/** 저장된 닉네임 번호를 읽고, 없거나 이상하면 새로 뽑아 저장 */
function myNick(): Nick {
  const m = /^(\d+)-(\d+)$/.exec(readStore(NICK_KEY) ?? '');
  if (m) return [Number(m[1]), Number(m[2])];
  const n: Nick = [Math.floor(Math.random() * NICK_FRONT.length), Math.floor(Math.random() * NICK_BACK.length)];
  try { localStorage.setItem(NICK_KEY, `${n[0]}-${n[1]}`); } catch { /* 저장 못 하면 다음에 또 뽑는다 */ }
  return n;
}

const nickEl = document.getElementById('nick');
if (nickEl) nickEl.textContent = nickText(myNick());

// "시작하기" 주소: 서버 연결은 빌드 설정(VITE_ONLINE=1)일 때만, 처음 온 사람이면 안내(guide=1)
const startEls = ['start', 'start2'].map((id) => document.getElementById(id) as HTMLAnchorElement | null).filter((e): e is HTMLAnchorElement => !!e);
if (startEls.length) {
  const p = new URLSearchParams();
  if (import.meta.env.VITE_ONLINE === '1') p.set('online', '1');
  if (readStore(GUIDE_KEY) !== '1') p.set('guide', '1');
  const qs = p.toString();
  for (const startEl of startEls) startEl.href = qs ? `/game.html?${qs}` : '/game.html';
}

// 시장 결과 카드 꾸밈(marketHud 가 부름): 등급 S~C 한 글자(크게) · 이번 판에 새로 얻은 말썽 도장(작게) · [도장 n/30] → 도장판(src/ui/stamps.ts).
// 등급 점수 = 말썽 게이지 × mischief + 빅캣 와장창(bigFull 개면 가득) × big + 남은 시간 몫 × time(이김만) − 잡힌 횟수 × caught.
//  실패 엔딩(낮잠·이동장)은 failMax(B) 까지만. 숫자 shared/rules/marketEnding.ts grade.
import { RULES } from '../../shared/rules';
import { saveGrade } from '../../src/ui/records';
import { savePhoto } from './marketShare';
import { stamp, takeFresh, stampCount, stampHtml, openBoard, STAMPS } from '../../src/ui/stamps';

const G = RULES.marketEnding.grade;
export type EndKind = 'win' | 'lose' | 'carrier';
export type Grade = 'S' | 'A' | 'B' | 'C';
const ORDER: Grade[] = ['S', 'A', 'B', 'C'];

export const CARD_CSS = `
.mk-grade{display:flex;align-items:center;justify-content:center;width:64px;height:64px;margin:0 auto 6px;border-radius:50%;font:900 40px/1 system-ui,"Malgun Gothic",sans-serif;
  color:#fff;background:#b9ada0;box-shadow:0 4px 0 rgba(60,40,20,.25),inset 0 -4px 0 rgba(0,0,0,.12);animation:mkGrade .5s cubic-bezier(.3,1.6,.5,1)}
.mk-grade.S{background:linear-gradient(160deg,#ffd76a,#f0a92e)}.mk-grade.A{background:linear-gradient(160deg,#ffb37a,#ec7a3c)}.mk-grade.B{background:linear-gradient(160deg,#8fd0c0,#4f9f8e)}
@keyframes mkGrade{from{transform:scale(.3) rotate(-20deg);opacity:0}to{transform:none;opacity:1}}
.mk-new{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;margin-top:8px;font-size:12px;color:#7a6a5c}
.mk-new:empty{display:none}
.mk-btns{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.mk-card button.mk-stampbtn,.mk-card button.mk-photo{background:#fff8ee;font-size:14px;padding:9px 16px}
.mk-card button:disabled{opacity:.6}
`;

/** 등급(점수는 시험용) */
export function gradeOf(o: { kind: EndKind; total: number; big: number | null; caught: number; t: number; secs: number }) {
  let s = o.total * G.mischief + Math.min(1, (o.big ?? 0) / G.bigFull) * G.big - o.caught * G.caught;
  if (o.kind === 'win') s += Math.max(0, 1 - o.t / o.secs) * G.time;
  let g: Grade = s >= G.S ? 'S' : s >= G.A ? 'A' : s >= G.B ? 'B' : 'C';
  if (o.kind !== 'win' && ORDER.indexOf(g) < ORDER.indexOf(G.failMax)) g = G.failMax;
  return { grade: g, score: Math.round(s) };
}

/** 결과 카드 안을 채움(카드 틀은 marketHud): 등급 · 끝에서 얻는 도장 · 새 도장 · 도장 단추 */
export function fillCard(card: HTMLElement, lens: [string, number][], o: { kind: EndKind; total: number; big: number | null; caught: number; t: number; secs: number }) {
  const g = gradeOf(o);
  if (o.kind === 'win' && o.caught === 0) stamp('nocatch');
  if (g.grade === 'S') stamp('grade_s');
  if ((o.big ?? 0) >= RULES.marketEnding.bigStamp) stamp('big');
  const gEl = card.querySelector('.mk-grade') as HTMLElement;
  saveGrade(g.grade); // 최고 등급 기록(시작 화면 칩)
  gEl.textContent = g.grade; gEl.className = 'mk-grade ' + g.grade;
  const fresh = takeFresh();
  (card.querySelector('.mk-new') as HTMLElement).innerHTML = fresh.length ? `<span>새 도장</span>${fresh.map((d) => stampHtml(d, true, true)).join('')}` : '';
  const btn = card.querySelector('.mk-stampbtn') as HTMLButtonElement;
  btn.textContent = `도장 ${stampCount()}/${STAMPS.length}`;
  btn.onclick = () => openBoard();
  const ph = card.querySelector('.mk-photo') as HTMLButtonElement; // 사진 저장: 지금 화면 + 등급·몸길이·도장 → PNG
  ph.textContent = '사진 저장'; ph.disabled = false;
  ph.onclick = async () => {
    ph.disabled = true; ph.textContent = '만드는 중…';
    const r = await savePhoto({ grade: g.grade, kind: o.kind, lens, stamps: [stampCount(), STAMPS.length] }).catch((e) => { console.warn('[사진 저장]', e); return 'fail' as const; });
    ph.disabled = false; ph.textContent = r === 'fail' ? '다시 눌러 주세요' : r === 'saved' ? '저장했어요' : '사진 저장';
  };
  return { ...g, fresh: fresh.map((d) => d.id) };
}

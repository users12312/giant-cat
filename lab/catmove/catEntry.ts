// lab/catmove.html 입구: ?play=1 이면 놀이 모드(catPlay.ts, 내가 조작), ?clip=이름 이면 동작 하나 보기(catClipView.ts, 커튼 오르기 등),
// 아니면 동작 시험장(catMove.ts, 정해진 순서 반복)
const q = new URLSearchParams(location.search);
if (q.has('play')) void import('./catPlay');
else if (q.has('clip')) void import('./catClipView');
else void import('./catMove');
export {};

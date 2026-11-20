// lab/catmove.html 입구: ?play=1 이면 놀이 모드(catPlay.ts, 내가 조작), 아니면 동작 시험장(catMove.ts, 정해진 순서 반복)
if (new URLSearchParams(location.search).has('play')) void import('./catPlay');
else void import('./catMove');
export {};

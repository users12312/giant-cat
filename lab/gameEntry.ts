// game.html 입구 하나: ?hub=1 이면 새 광장(lab/hub/hubMain.ts), ?game=climb 이면 거대 고양이 오르기(lab/climb/climbMain.ts),
// 아니면 예전 그대로 마을 본체(lab/mapLab.ts). 모두 따로 받는다(광장·오르기는 옛 마을·광산 코드를 안 받음).
const gq = new URLSearchParams(location.search);
if (gq.get('hub') === '1') void import('./hub/hubMain');
else if (gq.get('game') === 'climb') void import('./climb/climbMain');
else void import('./mapLab');
export {};

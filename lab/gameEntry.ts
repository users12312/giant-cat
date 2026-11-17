// game.html 입구 하나: ?hub=1 이면 새 광장(lab/hub/hubMain.ts), 아니면 예전 그대로 마을 본체(lab/mapLab.ts).
// 둘 다 따로 받는다(광장은 옛 마을·광산 코드를 안 받음).
if (new URLSearchParams(location.search).get('hub') === '1') void import('./hub/hubMain');
else void import('./mapLab');
export {};

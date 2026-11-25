// 처음 받는 동안 보이는 로딩 화면(lab/house.html 의 #load): 받은 양(%)을 막대로 · 조작 한 줄 · 다 되면 부드럽게 사라짐.
// 받은 양 = fetch 로 받는 모델·json 바이트(이 파일이 houseMain 맨 앞에서 불려 fetch 를 감쌈) → 예상 합계 대비 비율 + 단계마다 바닥값(textures 는 단계로 보충). 거꾸로 가지 않음.
const EXPECT = 5.2 * 1048576; // 처음 받는 양 약 5.1MB(docs/기록/검토-1126.md)
const box = document.getElementById('load');
const fill = box?.querySelector<HTMLElement>('.ld-bar i');
const pct = box?.querySelector<HTMLElement>('.ld-pct');
let got = 0, floor = 0, shown = 0, over = false;

function paint() {
  const p = Math.min(over ? 1 : 0.97, Math.max(floor, (got / EXPECT) * 0.9));
  shown = Math.max(shown, p);
  const n = Math.round(shown * 100);
  if (fill) fill.style.width = n + '%';
  if (pct) pct.textContent = n + '%';
}
const nativeFetch = window.fetch.bind(window);
window.fetch = async (...a: Parameters<typeof fetch>) => {
  const r = await nativeFetch(...a);
  try {
    const rd = r.clone().body?.getReader();
    if (rd) void (async () => { for (;;) { const { done, value } = await rd.read(); if (done) break; got += value.byteLength; paint(); } })();
  } catch { /* 세는 것만 실패 — 게임은 그대로 */ }
  return r;
};

/** 단계 바닥값(0~1): 방 받음 0.45 · 빛 준비 0.6 · 놀이·집사 0.8 … */
export function loadStep(p: number) { floor = Math.max(floor, p); paint(); }
/** 다 됐을 때: 100% 보여 주고 부드럽게 치움 */
export function loadDone() {
  if (!box || over) return;
  over = true; paint();
  setTimeout(() => { box.classList.add('off'); setTimeout(() => box.remove(), 700); }, 200);
}

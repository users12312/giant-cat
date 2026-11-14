// 폰에서 게임 화면이 확대된 채 못 돌아오던 것을 막는다(game.html · lab/map.html 이 따로 불러 스스로 켜진다).
// ① 확대되는 길을 막는다: 두 손가락 벌리기 · 두 번 두드리기 · 글자 길게 눌러 고르기 · 길게 눌러 뜨는 메뉴.
// ② 그래도 확대됐으면(브라우저의 '강제 확대' 설정 등) 되돌린다: 배율 표(meta viewport)를 다시 적어 1배로 돌리고,
//    그동안은 두 손가락 오므리기를 풀어 줘서 사람이 직접 줄일 수도 있게 한다.
// 조이스틱·시점 돌리기는 pointer 이벤트라서 여기서 막는 기본 동작(확대·고르기)과 겹치지 않는다.

const ZOOMED = 1.02; // 이 배율을 넘으면 확대된 것으로 본다
const HEAL_MS = 250; // 확대를 알아챈 뒤 되돌리기까지

const vv = window.visualViewport;
const zoomed = () => !!vv && vv.scale > ZOOMED;

/** 확대돼 있을 때는 막지 않는다(막으면 오므려서 줄일 수도 없다) */
const stop = (e: Event) => { if (!zoomed() && e.cancelable) e.preventDefault(); };
const typing = (e: Event) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, stop, { passive: false }); // iOS 두 손가락
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) stop(e); }, { passive: false });
document.addEventListener('dblclick', stop);
document.addEventListener('selectstart', (e) => { if (!typing(e)) e.preventDefault(); });
document.addEventListener('contextmenu', (e) => { if (!typing(e)) e.preventDefault(); }); // 길게 눌러 뜨는 '복사·그림 저장'

if (vv) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  const base = meta?.content ?? '';
  let timer = 0;
  const heal = () => {
    const z = zoomed();
    const ta = z ? 'pinch-zoom' : '';
    document.documentElement.style.touchAction = ta;
    document.body.style.touchAction = ta;
    window.clearTimeout(timer);
    if (!z || !meta) return;
    timer = window.setTimeout(() => {
      if (!zoomed()) return;
      meta.content = `${base}, minimum-scale=1`; // 표를 바꿔 적으면 브라우저가 배율을 다시 맞춘다
      requestAnimationFrame(() => { meta.content = base; });
    }, HEAL_MS);
  };
  vv.addEventListener('resize', heal);
  heal();
}

export {};

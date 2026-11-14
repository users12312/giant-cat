// 달리기 입력: PC 는 Shift 를 누르는 동안. 폰은 조이스틱을 끝까지 밀면(src/ui/joystick.ts RUN_PUSH, 고리가 금색) — mapLab 이 input.stickRun() 과 합친다.
// mapLab 은 running() 만 읽어 속도(rules town.runMul)·광부 동작(town.minerAnim)을 바꾼다. 온라인이면 동작 2(달리기)로 보낸다(mapOnline).
// (예전 폰 '달리기 켜짐/꺼짐' 단추는 2026-11-14 UI 개편에서 없앰: 상태를 외워야 했고 글자가 작았다)

export interface MapRun {
  /** 지금 Shift 로 달리기인가 */
  running(): boolean;
}

/** _ui = 화면 덮개(#ui, 지금은 안 씀) */
export function createMapRun(_ui?: HTMLElement): MapRun {
  let shift = false;
  addEventListener('keydown', (e) => { if (e.key === 'Shift') shift = true; });
  addEventListener('keyup', (e) => { if (e.key === 'Shift') shift = false; });
  addEventListener('blur', () => { shift = false; }); // 창을 벗어나면 Shift 뗀 걸로(계속 달리지 않게)
  return { running: () => shift };
}

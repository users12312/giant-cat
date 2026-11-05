// 키보드: WASD·방향키 이동, Shift 달리기, Q/E 시점 돌리기, Space/F 상황 행동. 입력창·교환소 판이 열려 있으면 무시.
export interface KeyHandlers {
  blocked(): boolean; // 교환소 판 열림 등
  onAction(down: boolean): void;
  onEscape(): void;
}
const MAP: Record<string, string> = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', KeyQ: 'q', KeyE: 'e' };

export function createKeys(h: KeyHandlers) {
  const down = new Set<string>();
  let shift = false, action = false;
  const typing = (e: Event) => { const t = e.target as HTMLElement | null; return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); };
  window.addEventListener('keydown', (e) => {
    if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') { h.onEscape(); return; }
    if (h.blocked()) return;
    shift = e.shiftKey;
    const k = MAP[e.code];
    if (k) { down.add(k); e.preventDefault(); }
    else if ((e.code === 'Space' || e.code === 'KeyF') && !e.repeat) { action = true; h.onAction(true); e.preventDefault(); }
    else if (e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    shift = e.shiftKey;
    const k = MAP[e.code]; if (k) down.delete(k);
    if ((e.code === 'Space' || e.code === 'KeyF') && action) { action = false; h.onAction(false); }
  });
  window.addEventListener('blur', () => { down.clear(); if (action) { action = false; h.onAction(false); } });
  return {
    /** 이동값(대각선도 길이 1) */
    move() {
      const x = (down.has('r') ? 1 : 0) - (down.has('l') ? 1 : 0), y = (down.has('u') ? 1 : 0) - (down.has('d') ? 1 : 0);
      const l = Math.hypot(x, y) || 1;
      return { x: x / l, y: y / l, run: shift };
    },
    /** 시점 돌리기 키: -1(E) ~ +1(Q) (+ = 왼쪽으로 돈다) */
    turn: () => (down.has('q') ? 1 : 0) - (down.has('e') ? 1 : 0),
    any: () => down.size > 0,
  };
}

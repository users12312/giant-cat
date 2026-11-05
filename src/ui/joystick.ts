// 떠 있는 가상 조이스틱(터치 전용): 엄지를 댄 자리에 나타나고, 끌면 아날로그 값(-1..1)이 나온다.
const RADIUS = 55; // 손잡이가 움직이는 반지름(px) = 겉지름 110px
const DEAD = 0.12;

export function createJoystick(root: HTMLElement) {
  const base = document.createElement('div'); base.className = 'joy off';
  const knob = document.createElement('div'); knob.className = 'joy-knob';
  base.appendChild(knob); root.appendChild(base);
  let ox = 0, oy = 0;
  return {
    radius: RADIUS,
    show(x: number, y: number) { ox = x; oy = y; base.style.left = x + 'px'; base.style.top = y + 'px'; knob.style.transform = 'translate(-50%,-50%)'; base.classList.remove('off'); },
    /** 현재 손가락 위치 → {x,y} (y 위쪽이 +) */
    move(px: number, py: number) {
      let dx = px - ox, dy = py - oy;
      const len = Math.hypot(dx, dy), cl = Math.min(len, RADIUS);
      if (len > 0) { dx = (dx / len) * cl; dy = (dy / len) * cl; }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      const m = cl / RADIUS;
      if (m < DEAD) return { x: 0, y: 0 };
      const k = ((m - DEAD) / (1 - DEAD)) / m;
      return { x: (dx / RADIUS) * k, y: (-dy / RADIUS) * k };
    },
    hide() { base.classList.add('off'); },
  };
}
export type Joystick = ReturnType<typeof createJoystick>;

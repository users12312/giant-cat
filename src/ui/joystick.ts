// 떠 있는 가상 조이스틱(터치 전용): 엄지를 댄 자리에 나타나고, 끌면 아날로그 값(-1..1)이 나온다.
// 끝까지(RUN_PUSH 넘게) 밀면 달리기: 고리·손잡이가 금색이 된다(달리기 켜기·끄기 단추 대신).
// 처음 한 번도 안 써 본 사람에게는 왼쪽에 흐린 고리 + '끌어서 걷기'를 보여 준다(한 번 쓰면 기억하고 다시 안 보임).
const RADIUS = 55; // 손잡이가 움직이는 반지름(px) = 겉지름 110px
const DEAD = 0.12;
/** 이만큼(반지름 비율) 넘게 밀면 달리기. 입력 느낌 값(rules.ts input 으로 옮길 후보) */
export const RUN_PUSH = 0.86;
const HINT_KEY = 'bigcat.joyUsed';
const HINT_CSS = `
.gc-joyhint{position:fixed;left:calc(24px + env(safe-area-inset-left));bottom:calc(210px + env(safe-area-inset-bottom));z-index:var(--gc-z-hud);display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;
  font:400 var(--gc-fs-s)/1 var(--gc-font);color:var(--gc-paper);-webkit-text-stroke:4px var(--gc-ink);paint-order:stroke fill}
.gc-joyhint i{position:relative;display:block;width:96px;height:96px;box-sizing:border-box;border-radius:50%;border:3px dashed rgba(255,246,227,.9);background:rgba(255,246,227,.18)}
.gc-joyhint i::after{content:"";position:absolute;left:50%;top:50%;width:40px;height:40px;margin:-20px 0 0 -20px;box-sizing:border-box;border-radius:50%;background:var(--gc-paper);border:3px solid var(--gc-ink);
  animation:gc-joyhint 1.6s ease-in-out 4}
@keyframes gc-joyhint{0%,100%{transform:none}35%{transform:translate(0,-22px)}65%{transform:translate(18px,-8px)}}
body.pc .gc-joyhint,.clean .gc-joyhint,body.ap-open .gc-joyhint,body.rs-open .gc-joyhint{display:none}
@media (prefers-reduced-motion:reduce){.gc-joyhint i::after{animation:none}}
`;

export function createJoystick(root: HTMLElement) {
  const base = document.createElement('div'); base.className = 'joy off';
  const knob = document.createElement('div'); knob.className = 'joy-knob';
  base.appendChild(knob); root.appendChild(base);
  let ox = 0, oy = 0, running = false;
  let used = false;
  try { used = localStorage.getItem(HINT_KEY) === '1'; } catch { /* 기억 못 해도 됨 */ }
  let hint: HTMLElement | null = null;
  if (!used) {
    const s = document.createElement('style'); s.textContent = HINT_CSS; document.head.appendChild(s);
    hint = document.createElement('div'); hint.className = 'gc-joyhint';
    hint.innerHTML = '<i></i><span>끌어서 걷기</span>';
    root.appendChild(hint);
  }
  const setRun = (v: boolean) => { if (v !== running) { running = v; base.classList.toggle('run', v); } };
  return {
    radius: RADIUS,
    /** 지금 끝까지 밀고 있나(달리기) */
    get running() { return running; },
    show(x: number, y: number) { ox = x; oy = y; base.style.left = x + 'px'; base.style.top = y + 'px'; knob.style.transform = 'translate(-50%,-50%)'; setRun(false); base.classList.remove('off'); },
    /** 현재 손가락 위치 → {x,y} (y 위쪽이 +) */
    move(px: number, py: number) {
      let dx = px - ox, dy = py - oy;
      const len = Math.hypot(dx, dy), cl = Math.min(len, RADIUS);
      if (len > 0) { dx = (dx / len) * cl; dy = (dy / len) * cl; }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      const m = cl / RADIUS;
      setRun(m >= RUN_PUSH);
      if (m < DEAD) return { x: 0, y: 0 };
      if (hint) { hint.remove(); hint = null; try { localStorage.setItem(HINT_KEY, '1'); } catch { /* 무시 */ } } // 한 번 걸었으면 안내 끝
      const k = ((m - DEAD) / (1 - DEAD)) / m;
      return { x: (dx / RADIUS) * k, y: (-dy / RADIUS) * k };
    },
    hide() { setRun(false); base.classList.add('off'); },
  };
}
export type Joystick = ReturnType<typeof createJoystick>;

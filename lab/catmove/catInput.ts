// 집고양이 놀이 입력: PC = WASD(방향키)·Shift 뛰기·스페이스 점프·클릭(또는 F) 앞발·끌기 시점·휠 거리.
// 폰 = 왼쪽 떠 있는 조이스틱(끝까지 밀면 뛰기) · 오른쪽 [점프][앞발] 단추 · 오른쪽 끌기 시점 · 두 손가락 거리.
import { createJoystick } from '../../src/ui/joystick';

export interface PadState { x: number; y: number; run: boolean; jump: boolean; paw: boolean; jumpHeld: boolean }

const CSS = `
.joy{position:fixed;z-index:20;width:110px;height:110px;margin:-55px 0 0 -55px;box-sizing:border-box;border-radius:50%;background:rgba(255,246,227,.25);border:3px solid rgba(255,246,227,.85);pointer-events:none}
.joy.off{display:none}
.joy-knob{position:absolute;left:50%;top:50%;width:48px;height:48px;border-radius:50%;background:#FFF6E3;border:3px solid #4A2A14;box-sizing:border-box;transform:translate(-50%,-50%)}
.joy.run .joy-knob{background:#FFC94A}
.cp-btns{position:fixed;right:calc(18px + env(safe-area-inset-right));bottom:calc(26px + env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:flex-end;gap:14px;z-index:21}
.cp-btn{width:78px;height:78px;border-radius:50%;border:3px solid #4A2A14;background:#FFF6E3;color:#4A2A14;font:700 17px/1 system-ui,"Malgun Gothic",sans-serif;
  box-shadow:0 4px 0 #4A2A14;touch-action:none;user-select:none;-webkit-user-select:none}
.cp-btn.big{width:92px;height:92px;background:#FFC94A}
.cp-btn:active,.cp-btn.on{transform:translateY(3px);box-shadow:0 1px 0 #4A2A14}
.cp-hint{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);font:13px/1.3 system-ui,"Malgun Gothic",sans-serif;color:#4A2A14;background:#fff6e3d9;padding:6px 12px;border-radius:12px;z-index:21;white-space:nowrap}
body.cp-touch .cp-hint{display:none}
body:not(.cp-touch) .cp-btns{display:none}
`;

export interface InputHooks { rotate(dx: number, dy: number): void; zoom(k: number): void }

export function createCatInput(canvas: HTMLCanvasElement, hooks: InputHooks, touchUi: boolean) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  document.body.classList.add(touchUi ? 'cp-touch' : 'pc'); // pc = 조이스틱 첫 안내 숨김(joystick.ts)
  const keys = new Set<string>();
  let jump = false, paw = false, joyX = 0, joyY = 0, jumpBtn = false; // jumpBtn = 점프 단추를 누르고 있나(꾹 = 높게)
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space') { jump = true; e.preventDefault(); }
    if (e.code === 'KeyF' || e.code === 'KeyE') paw = true;
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  // 단추(폰)
  const box = document.createElement('div'); box.className = 'cp-btns';
  const mk = (label: string, cls: string, on: () => void) => {
    const b = document.createElement('button'); b.className = 'cp-btn ' + cls; b.textContent = label;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('on'); on(); });
    const off = () => b.classList.remove('on');
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
    box.appendChild(b);
  };
  mk('앞발', '', () => { paw = true; });
  mk('점프', 'big', () => { jump = true; jumpBtn = true; });
  const jb = box.lastElementChild as HTMLElement;
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) jb.addEventListener(ev, () => { jumpBtn = false; });
  document.body.appendChild(box);
  const hint = document.createElement('div'); hint.className = 'cp-hint';
  hint.textContent = 'WASD 이동 · Shift 뛰기 · 스페이스 점프 · 클릭(F) 앞발 · 끌어서 시점 · 휠 거리';
  document.body.appendChild(hint);

  // 손가락·마우스
  const joy = createJoystick(document.body);
  let joyId = -1;
  const drags = new Map<number, { x: number; y: number; sx: number; sy: number; t: number; moved: boolean; mouse: boolean }>();
  let pinch0 = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const mouse = e.pointerType === 'mouse';
    if (!mouse && joyId < 0 && e.clientX < innerWidth * 0.45) { joyId = e.pointerId; joy.show(e.clientX, e.clientY); return; }
    drags.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false, mouse });
    if (drags.size === 2) { const [a, b] = [...drags.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === joyId) { const v = joy.move(e.clientX, e.clientY); joyX = v.x; joyY = v.y; return; }
    const d = drags.get(e.pointerId); if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
    if (Math.hypot(d.x - d.sx, d.y - d.sy) > 6) d.moved = true;
    if (drags.size === 2) {
      const [a, b] = [...drags.values()];
      const p = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch0 > 0 && p > 0) hooks.zoom(pinch0 / p);
      pinch0 = p;
    } else if (d.moved) hooks.rotate(dx, dy);
  });
  const up = (e: PointerEvent) => {
    if (e.pointerId === joyId) { joyId = -1; joyX = joyY = 0; joy.hide(); return; }
    const d = drags.get(e.pointerId); if (!d) return;
    drags.delete(e.pointerId);
    if (d.mouse && e.button === 0 && !d.moved && performance.now() - d.t < 350) paw = true; // 클릭 = 앞발
    pinch0 = 0;
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); hooks.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    /** 이번 프레임 입력(점프·앞발은 한 번 읽으면 지워짐). y = 앞(카메라가 보는 쪽) */
    read(): PadState {
      let x = 0, y = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || joy.running;
      if (x || y) { const l = Math.hypot(x, y); x /= l; y /= l; } else { x = joyX; y = joyY; }
      const out = { x, y, run, jump, paw, jumpHeld: keys.has('Space') || jumpBtn };
      jump = false; paw = false;
      return out;
    },
  };
}

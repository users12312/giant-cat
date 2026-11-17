// 오르기 입력: 폰 = 왼쪽 절반 떠 있는 조이스틱 · 오른쪽 끌기 = 시점 · 두 손가락 = 거리 · 큰 [점프](꾹 = 높게) · 몸 털 때만 [꼭 잡기].
// PC = WASD·방향키 · 스페이스 점프(꾹 = 높게) · Shift 꼭 잡기 · 마우스 끌기 시점 · 휠 거리 · Q/E 돌리기 · Esc 멈춤.
// 카메라는 사용자만 돌린다(스스로 안 돎). 숫자는 RULES.climb.cam.
import { createJoystick } from '../../src/ui/joystick';
import { RULES } from '../../shared/rules';

const CAM = RULES.climb.cam;
const DRAG = 0.0055, KEY_YAW = 1.8;
const CSS = `
.cl-btn{position:fixed;z-index:30;border-radius:50%;border:4px solid var(--gc-ink,#4A2A14);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
  font:400 17px/1 var(--gc-font,'Jua',sans-serif);color:var(--gc-ink,#4A2A14);box-shadow:0 6px 0 rgba(74,42,20,.35);touch-action:none;user-select:none;-webkit-user-select:none;padding:0;pointer-events:auto}
.cl-btn svg{width:34px;height:34px}
.cl-btn.down{transform:translateY(4px) scale(.94);box-shadow:0 2px 0 rgba(74,42,20,.35)}
#cl-jump{right:calc(20px + env(safe-area-inset-right));bottom:calc(30px + env(safe-area-inset-bottom));width:104px;height:104px;background:var(--gc-gold,#FFC94A)}
#cl-grip{right:calc(26px + env(safe-area-inset-right));bottom:calc(150px + env(safe-area-inset-bottom));width:92px;height:92px;background:#FF8FB1;display:none;animation:cl-grip .5s ease-in-out infinite alternate}
#cl-grip.on{display:flex}
@keyframes cl-grip{to{transform:scale(1.08)}}
body.pc #cl-jump,body.pc #cl-grip{display:none}
.clean .cl-btn{display:none!important}
body.pc #c{cursor:grab} body.pc.cl-drag #c{cursor:grabbing}
@media (prefers-reduced-motion:reduce){#cl-grip{animation:none}}
`;
const UP = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 5l9 10h-5.5v11h-7V15H7z" fill="#FFF6E3" stroke="#4A2A14" stroke-width="2.4" stroke-linejoin="round"/></svg>';
const HAND = '<svg viewBox="0 0 32 32" aria-hidden="true"><g fill="#FFF6E3" stroke="#4A2A14" stroke-width="2.2"><ellipse cx="16" cy="20" rx="8" ry="6.5"/><ellipse cx="8" cy="11" rx="3" ry="4"/><ellipse cx="13.5" cy="7.5" rx="3" ry="4"/><ellipse cx="19.5" cy="7.5" rx="3" ry="4"/><ellipse cx="25" cy="11" rx="3" ry="4"/></g></svg>';

export interface ClimbInput {
  readonly yaw: number; readonly pitch: number; readonly zoom: number;
  /** 화면 기준 이동(x 오른쪽, z 화면 아래쪽 +) */
  stick(): { x: number; z: number };
  jumpHeld(): boolean;
  gripHeld(): boolean;
  /** 꼭 잡기 단추 보이기(몸 털기 예고~끝) */
  showGrip(on: boolean): void;
  update(dt: number): void;
  /** 멈춤 동안 입력 끄기 */
  setEnabled(on: boolean): void;
  /** 처음 방향 */
  setYaw(y: number): void;
  /** 처음 올려다보는 각·거리 */
  setView(pitch: number, zoom: number): void;
}

export function createClimbInput(canvas: HTMLCanvasElement, ui: HTMLElement, onPause: () => void, startYaw: number): ClimbInput {
  if (!document.getElementById('cl-input-css')) { const s = document.createElement('style'); s.id = 'cl-input-css'; s.textContent = CSS; document.head.appendChild(s); }
  let yaw = startYaw, pitch: number = CAM.pitch, zoom: number = CAM.dist, enabled = true;
  const keys = new Set<string>();
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); onPause(); return; }
    if (!enabled) return;
    keys.add(e.code);
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  const releaseAll = () => { keys.clear(); jumpBtn = false; gripBtn = false; joyId = -1; joyV = { x: 0, y: 0 }; joy.hide(); drags.clear(); document.body.classList.remove('cl-drag'); };
  addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

  // 단추
  const mk = (id: string, html: string, label: string) => {
    const b = document.createElement('button'); b.id = id; b.className = 'cl-btn'; b.type = 'button'; b.innerHTML = `${html}<span>${label}</span>`; b.setAttribute('aria-label', label);
    ui.appendChild(b); return b;
  };
  const jb = mk('cl-jump', UP, '점프'), gb = mk('cl-grip', HAND, '꼭 잡기');
  let jumpBtn = false, gripBtn = false;
  const hold = (b: HTMLElement, set: (v: boolean) => void) => {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* 이미 뗌 */ } set(true); b.classList.add('down'); });
    const up = () => { set(false); b.classList.remove('down'); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  hold(jb, (v) => { jumpBtn = v; }); hold(gb, (v) => { gripBtn = v; });

  // 끌기·조이스틱·확대
  const joy = createJoystick(ui);
  let joyId = -1, joyV = { x: 0, y: 0 }, pinchD = 0;
  const drags = new Map<number, { x: number; y: number }>();
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (!enabled) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* 이미 뗌 */ }
    if (e.pointerType !== 'mouse' && e.clientX < innerWidth / 2 && joyId < 0) { joyId = e.pointerId; joy.show(e.clientX, e.clientY); return; }
    drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (e.pointerType === 'mouse') document.body.classList.add('cl-drag');
    if (drags.size === 2) { const [a, b] = [...drags.values()]; pinchD = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === joyId) { joyV = joy.move(e.clientX, e.clientY); return; }
    const prev = drags.get(e.pointerId); if (!prev) return;
    if (drags.size === 2) {
      drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...drags.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > 0 && pinchD > 0) zoom = Math.min(CAM.zoomMax, Math.max(CAM.zoomMin, zoom * (pinchD / d)));
      pinchD = d; return;
    }
    yaw -= (e.clientX - prev.x) * DRAG;
    pitch = Math.min(CAM.pitchMax, Math.max(CAM.pitchMin, pitch + (e.clientY - prev.y) * DRAG));
    drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  const up = (e: PointerEvent) => {
    drags.delete(e.pointerId); if (e.pointerType === 'mouse') document.body.classList.remove('cl-drag');
    if (e.pointerId === joyId) { joyId = -1; joyV = { x: 0, y: 0 }; joy.hide(); }
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.min(CAM.zoomMax, Math.max(CAM.zoomMin, zoom * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });

  const k = (...c: string[]) => c.some((x) => keys.has(x));
  return {
    get yaw() { return yaw; }, get pitch() { return pitch; }, get zoom() { return zoom; },
    stick() {
      if (!enabled) return { x: 0, z: 0 };
      let x = joyV.x, z = -joyV.y;
      if (k('KeyA', 'ArrowLeft')) x -= 1; if (k('KeyD', 'ArrowRight')) x += 1;
      if (k('KeyW', 'ArrowUp')) z -= 1; if (k('KeyS', 'ArrowDown')) z += 1;
      const L = Math.hypot(x, z); return L > 1 ? { x: x / L, z: z / L } : { x, z };
    },
    jumpHeld: () => enabled && (jumpBtn || keys.has('Space')),
    gripHeld: () => enabled && (gripBtn || keys.has('ShiftLeft') || keys.has('ShiftRight')),
    showGrip(on) { gb.querySelector('span')!.textContent = document.body.classList.contains('pc') ? 'Shift' : '꼭 잡기'; gb.classList.toggle('on', on); document.body.classList.toggle('cl-shake', on); if (!on) { gripBtn = false; gb.classList.remove('down'); } },
    update(dt) { if (k('KeyQ')) yaw += KEY_YAW * dt; if (k('KeyE')) yaw -= KEY_YAW * dt; },
    setEnabled(on) { enabled = on; if (!on) releaseAll(); },
    setYaw(y) { yaw = y; },
    setView(p, z) { pitch = p; zoom = z; },
  };
}

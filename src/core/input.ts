// 한 손가락 조작: 톡 / 꾹 / 끌기 / 두 손가락 벌리기를 터치·마우스 똑같이 구분한다.
import * as THREE from 'three';
import { createJoystick } from '../ui/joystick';

export type PickKind = 'ground' | 'rock' | 'shop' | 'cat';
export interface PickTarget { object: THREE.Object3D; kind: PickKind; id?: string }
export interface PickHit { kind: PickKind; id?: string; object: THREE.Object3D; point: THREE.Vector3 }

export interface InputHandlers {
  onTap(hit: PickHit | null): void;
  onHoldStart(hit: PickHit): void; // 바위 꾹 누르기
  onHoldEnd(): void;
  onPet(hit: PickHit, dx: number, dy: number): void; // 고양이 위에서 끌기
  onPinch(ratio: number): void; // >1 = 벌림(물러나기)
  onLook(dx: number, dy: number): void; // 빈 땅·하늘 끌기 = 시점 돌리기(px)
  onMove(x: number, y: number): void; // 가상 조이스틱 값(-1..1), 손 떼면 0,0
}

const SLOP = 10; // 이만큼(px) 움직이면 '끌기'
const HOLD_MS = 260;
const TAP_MAX_MS = 600;
const LENIENT_PX = 34; // 바위·교환소는 손가락이 굵으니 근처까지 인정

export function createInput(canvas: HTMLCanvasElement, camera: THREE.Camera, targets: PickTarget[], h: InputHandlers, uiRoot: HTMLElement) {
  const joy = createJoystick(uiRoot);
  let joyId = -1;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const box = new THREE.Box3(), c = new THREE.Vector3(), p = new THREE.Vector3();
  let enabled = true;

  function pick(cx: number, cy: number): PickHit | null {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(targets.map((t) => t.object), true);
    let best: PickHit | null = null;
    for (const hit of hits) {
      let o: THREE.Object3D | null = hit.object;
      let found: PickTarget | undefined;
      while (o && !found) { const oo = o; found = targets.find((t) => t.object === oo); o = o.parent; }
      if (found) { best = { kind: found.kind, id: found.id, object: found.object, point: hit.point }; break; }
    }
    if (best && best.kind !== 'ground') return best;
    // 헛디딤 보정: 화면에서 가까운 바위·교환소
    let near: PickHit | null = null, nd = LENIENT_PX;
    for (const t of targets) {
      if (t.kind !== 'rock' && t.kind !== 'shop') continue;
      box.setFromObject(t.object); box.getCenter(c);
      p.copy(c).project(camera);
      if (p.z > 1) continue;
      const d = Math.hypot((p.x * 0.5 + 0.5) * r.width + r.left - cx, (-p.y * 0.5 + 0.5) * r.height + r.top - cy);
      if (d < nd) { nd = d; near = { kind: t.kind, id: t.id, object: t.object, point: c.clone() }; }
    }
    return near ?? best;
  }

  const pts = new Map<number, { x: number; y: number }>();
  let down: { x: number; y: number; t: number; hit: PickHit | null; dragged: boolean; held: boolean } | null = null;
  let holdTimer = 0;
  let pinchDist = 0, pinching = false;

  const dist = () => { const a = [...pts.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
  const endHold = () => { if (down?.held) { down.held = false; h.onHoldEnd(); } clearTimeout(holdTimer); };

  /** 터치로 시작한 땅 끌기가 화면 왼쪽 아래 쪽이면 조이스틱 */
  const joyZone = (x: number, y: number) => x < window.innerWidth * 0.5 && y > window.innerHeight * 0.38;

  canvas.addEventListener('pointerdown', (e) => {
    if (!enabled) return;
    canvas.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { endHold(); down = null; pinching = true; pinchDist = dist(); return; }
    if (pts.size > 2) return;
    const hit = pick(e.clientX, e.clientY);
    down = { x: e.clientX, y: e.clientY, t: performance.now(), hit, dragged: false, held: false };
    if (hit?.kind === 'rock') {
      holdTimer = window.setTimeout(() => {
        if (down && !down.dragged && !pinching) { down.held = true; h.onHoldStart(hit); }
      }, HOLD_MS);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === joyId) { const v = joy.move(e.clientX, e.clientY); h.onMove(v.x, v.y); return; }
    const q = pts.get(e.pointerId);
    if (!q) return;
    const ox = q.x, oy = q.y;
    q.x = e.clientX; q.y = e.clientY;
    if (pinching && pts.size === 2) {
      const d = dist();
      if (pinchDist > 0) h.onPinch(d / pinchDist);
      pinchDist = d;
      return;
    }
    if (!down) return;
    if (!down.dragged && Math.hypot(e.clientX - down.x, e.clientY - down.y) > SLOP) {
      down.dragged = true;
      if (!down.held) clearTimeout(holdTimer);
      const k = down.hit?.kind;
      if (e.pointerType === 'touch' && joyId < 0 && !down.held && (k === 'ground' || !k) && joyZone(down.x, down.y)) {
        joyId = e.pointerId; pts.delete(e.pointerId); // 이 손가락은 조이스틱
        joy.show(down.x, down.y); down = null;
        const v = joy.move(e.clientX, e.clientY); h.onMove(v.x, v.y);
        return;
      }
    }
    if (down.dragged && !down.held) {
      if (down.hit?.kind === 'cat') h.onPet(down.hit, e.clientX - ox, e.clientY - oy);
      else h.onLook(e.clientX - ox, e.clientY - oy);
    }
  });

  const up = (e: PointerEvent) => {
    if (e.pointerId === joyId) { joyId = -1; joy.hide(); h.onMove(0, 0); return; }
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pinching) { if (pts.size === 0) pinching = false; down = null; return; }
    if (!down) return;
    const d = down;
    endHold();
    down = null;
    if (e.type === 'pointerup' && !d.dragged && !d.held && performance.now() - d.t < TAP_MAX_MS) h.onTap(d.hit);
    else if (e.type === 'pointerup' && d.held) { /* 꾹 누르기 끝 */ }
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  canvas.addEventListener('wheel', (e) => { e.preventDefault(); h.onPinch(Math.exp(e.deltaY * 0.0015)); }, { passive: false });
  // 브라우저 확대·스크롤·길게 눌러 메뉴 막기
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault());
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => { if ((e.target as HTMLElement).closest('.scroll') == null) e.preventDefault(); }, { passive: false });

  return { pick, setEnabled(v: boolean) { enabled = v; } };
}

// 입력 모음(mapLab 에서 옮김): 키보드 · 마우스 · 터치 · 휠, 그리고 이동 가속·감속 · 몸 돌리기(createMover).
// PC: WASD·방향키 이동, F·스페이스 = 행동(누르고 있으면 광석만 계속 캐기), 마우스 끌기·Q/E = 시점, 휠 = 확대, 광석 앞에서 왼쪽 누르기 = 캐기.
// 폰: 왼쪽 절반 = 떠 있는 조이스틱, 오른쪽 절반 끌기 = 시점, 두 손가락 = 확대, 큰 행동 단추(꾹 누르면 광석만 계속 캐기).
// Ctrl·Meta·Alt 가 눌린 키는 무시(브라우저 단축키). 창을 벗어나면 눌린 키·단추를 모두 뗀다. 숫자는 shared/rules.ts input·town.
import * as THREE from 'three';
import { createJoystick } from '../src/ui/joystick';
import { RULES } from '../shared/rules';

const T = RULES.town, I = RULES.input;
const DRAG_YAW = 0.006; // 끌기 1px 당 시점 회전(라디안)
const KEY_YAW = 1.8; // Q·E 시점 돌리기(라디안/초)
const CLICK_PX = 6; // 마우스가 이만큼 넘게 움직이면 누르기가 아니라 시점 끌기
const STYLE_ID = 'gc-input-style';
export const PITCH0 = Math.atan(0.32); // default elevation (same as the old fixed angle)
const PITCH_MIN = -0.5, PITCH_MAX = 1.25; // look up from near the ground .. look down from above
const CSS = `body.pc #c{cursor:grab} body.pc.dragging #c{cursor:grabbing}`;

export interface InputCtx {
  canvas: HTMLCanvasElement;
  /** 화면 덮개(#ui): 조이스틱을 넣는다 */
  ui: HTMLElement;
  /** 폰 큰 행동 단추(#act) · PC 'F 캐기' 칩(#keychip) */
  actBtn: HTMLElement;
  chip: HTMLElement;
  zoom: number; zMin: number; zMax: number; yaw: number;
  /** 한 번 행동(지금 대상이 무엇이든) */
  act(): void;
  /** 지금 대상이 광석인가(마우스 누르기는 광석 앞에서만 행동) */
  isOre(): boolean;
  /** 있으면 스페이스 = 점프(꼬리 뺏기), F 만 행동 */
  jump?(): void;
  /** 처음 올려다보는 각(라디안, 없으면 기본). 광장은 고양이가 보이게 조금 올려다보고 시작 */
  pitch?: number;
}

export interface MapInput {
  /** 카메라가 보는 방향(0 = 북쪽) */
  readonly yaw: number;
  /** camera elevation angle (rad): drag up/down. Low = look up at the giant cat */
  readonly pitch: number;
  /** 사용자 확대 값(카메라 거리, m) */
  readonly zoom: number;
  /** 이동 입력(조이스틱 + 키): x 오른쪽, z 화면 아래쪽(+). 길이는 1 넘을 수 있음 */
  stick(): { x: number; z: number };
  /** F·스페이스·마우스 왼쪽·큰 단추를 누르고 있나(광석 계속 캐기용) */
  holding(): boolean;
  /** 폰 조이스틱을 끝까지 밀고 있나(달리기) */
  stickRun(): boolean;
  /** 매 프레임: Q·E 시점 돌리기 */
  update(dt: number): void;
}

export function createMapInput(c: InputCtx): MapInput {
  if (!document.getElementById(STYLE_ID)) {
    const s = document.createElement('style'); s.id = STYLE_ID; s.textContent = CSS; document.head.appendChild(s);
  }
  let yaw = c.yaw, zoom = c.zoom, pitch = c.pitch ?? PITCH0;
  const clampZoom = (z: number) => THREE.MathUtils.clamp(z, c.zMin, c.zMax);

  // ── 키보드
  const keys = new Set<string>();
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl+F·Ctrl+R 등은 브라우저 몫
    keys.add(e.code);
    if (e.code === 'Space' && c.jump) { e.preventDefault(); if (!e.repeat) c.jump(); }
    else if (e.code === 'KeyF' || e.code === 'Space') { e.preventDefault(); if (!e.repeat) c.act(); } // 키 반복은 무시(계속 캐기는 holding)
  });
  addEventListener('keyup', (e) => keys.delete(e.code));

  // ── 마우스·터치(캔버스)
  const joy = createJoystick(c.ui);
  let joyV = { x: 0, y: 0 }, joyId = -1;
  const pinch = new Map<number, { x: number; y: number }>();
  let pinchD = 0;
  let click: { id: number; x: number; y: number } | null = null; // 마우스 왼쪽을 누른 채 아직 끌지 않음 = 누르기
  let btnHold = false; // 큰 단추·칩을 누르고 있음

  function releaseAll() {
    keys.clear(); btnHold = false; click = null; pinch.clear();
    if (joyId >= 0) { joyId = -1; joyV = { x: 0, y: 0 }; joy.hide(); }
    document.body.classList.remove('dragging');
  }
  addEventListener('blur', releaseAll); // Alt+Tab·알림 창: keyup 이 안 와도 뗀 것으로
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

  const cv = c.canvas;
  cv.addEventListener('contextmenu', (e) => e.preventDefault()); // 오른쪽 끌기 뒤 메뉴가 뜨지 않게
  cv.addEventListener('pointerdown', (e) => {
    try { cv.setPointerCapture(e.pointerId); } catch { /* 이미 떼어진 포인터 */ } // 끌다가 단추·카드 위로 가도 계속 받음
    if (e.pointerType === 'mouse') {
      document.body.classList.add('dragging');
      if (e.button === 0) { click = { id: e.pointerId, x: e.clientX, y: e.clientY }; if (c.isOre()) c.act(); }
    }
    if (e.pointerType !== 'mouse' && e.clientX < innerWidth / 2 && joyId < 0) { joyId = e.pointerId; joy.show(e.clientX, e.clientY); return; }
    pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.size === 2) { const [a, b] = [...pinch.values()]; pinchD = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  cv.addEventListener('pointermove', (e) => {
    if (click && e.pointerId === click.id && Math.hypot(e.clientX - click.x, e.clientY - click.y) > CLICK_PX) click = null;
    if (e.pointerId === joyId) { joyV = joy.move(e.clientX, e.clientY); return; }
    const prev = pinch.get(e.pointerId);
    if (!prev) return;
    if (pinch.size === 2) {
      pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...pinch.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > 0) zoom = clampZoom(zoom * (pinchD / d));
      pinchD = d; return;
    }
    if (e.pointerType === 'mouse' && e.buttons === 0) return;
    yaw -= (e.clientX - prev.x) * DRAG_YAW;
    pitch = Math.min(PITCH_MAX, Math.max(PITCH_MIN, pitch + (e.clientY - prev.y) * DRAG_YAW));
    pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  const up = (e: PointerEvent) => {
    if (click && e.pointerId === click.id) click = null;
    if (e.pointerType === 'mouse') document.body.classList.remove('dragging');
    pinch.delete(e.pointerId);
    if (e.pointerId === joyId) { joyId = -1; joyV = { x: 0, y: 0 }; joy.hide(); }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  // 휠: Ctrl+휠(브라우저 확대)은 무시, 줄 단위 휠 보정, 곱셈(지수)이라 큰 값에도 뒤집히지 않음
  addEventListener('wheel', (e) => {
    if (e.ctrlKey) return;
    const d = e.deltaY * (e.deltaMode === 1 ? I.wheelLinePx : e.deltaMode === 2 ? innerHeight : 1);
    zoom = clampZoom(zoom * Math.exp(d * I.wheelK));
  }, { passive: true });

  // ── 큰 행동 단추·칩: 누를 때 한 번 행동, 누르고 있는 동안 holding
  for (const el of [c.actBtn, c.chip]) {
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); btnHold = true; c.act(); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave'] as const) el.addEventListener(t, () => { btnHold = false; });
    el.addEventListener('contextmenu', (e) => e.preventDefault()); // 폰 길게 누르기 메뉴 막기
  }

  return {
    get yaw() { return yaw; },
    get pitch() { return pitch; },
    get zoom() { return zoom; },
    stick() {
      let x = joyV.x, z = -joyV.y;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1;
      return { x, z };
    },
    holding: () => keys.has('KeyF') || keys.has('Space') || btnHold || click !== null,
    stickRun: () => joyId >= 0 && joy.running,
    update(dt) {
      if (keys.has('KeyQ')) yaw += dt * KEY_YAW;
      if (keys.has('KeyE')) yaw -= dt * KEY_YAW;
    },
  };
}

const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export interface Mover {
  /** 서 있을 때 바라볼 방향(캘 때 광석 쪽). 움직이면 이동 방향이 다시 목표가 된다 */
  face(angle: number): void;
  /** 매 프레임: (wx, wz) = 세계 이동 방향 × 세기(길이 0~1), speed = 최고 속도. pos 를 옮기고 root 를 돌린다 */
  step(dt: number, pos: THREE.Vector3, wx: number, wz: number, speed: number): void;
}

/** 이동 가속·감속(속도가 목표를 시간 상수로 따라감) + 몸 방향 부드럽게 돌리기. 숫자는 rules town.accelSec·stopSec·turnK */
export function createMover(root: THREE.Object3D): Mover {
  let vx = 0, vz = 0, aim = root.rotation.y;
  return {
    face(a) { aim = a; },
    step(dt, pos, wx, wz, speed) {
      const moving = wx * wx + wz * wz > 1e-6;
      const k = 1 - Math.exp(-dt / (moving ? T.accelSec : T.stopSec));
      vx += (wx * speed - vx) * k; vz += (wz * speed - vz) * k;
      if (!moving && vx * vx + vz * vz < 1e-4) { vx = 0; vz = 0; }
      pos.x += vx * dt; pos.z += vz * dt;
      if (moving) aim = Math.atan2(wx, wz);
      const r = root.rotation.y + angleDiff(aim, root.rotation.y) * (1 - Math.exp(-T.turnK * dt));
      root.rotation.y = Math.atan2(Math.sin(r), Math.cos(r)); // -π~π 로 유지(온라인으로 보내는 값)
    },
  };
}

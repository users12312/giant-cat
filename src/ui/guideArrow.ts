import * as THREE from 'three';
import { uiZoom } from './theme';

/**
 * 다음 목표 지점을 가리키는 화면 HUD
 * 카메라가 플레이어 뒤에 있어서 광산이나 상점이 보이지 않을 때 방향 표시
 */

export interface GuideTarget {
  id: string;
  label: string;
  pos: THREE.Vector3;
}

export interface Guide {
  setTargets(targets: GuideTarget[]): void;
  setActive(id: string | null): void;
  update(camera: THREE.Camera, playerPos: THREE.Vector3): void;
  dispose(): void;
}

const STYLE_ID = 'guide-arrow-style';

// 색·글꼴은 theme.css 변수(--gc-*). 층 = 세계 이름표(10). 글자는 최소 14px
const CSS = `
.guide-container{position:fixed;pointer-events:none;z-index:var(--gc-z-tag);font-family:var(--gc-font);font-weight:400}
.guide-marker{position:absolute;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;animation:guide-bounce 1s ease-in-out 6}
.guide-pin,.guide-arrow{position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0}
.guide-marker-label{display:flex;align-items:center;gap:6px;background:var(--gc-paper);color:var(--gc-ink);border:3px solid var(--gc-ink);padding:4px 12px;border-radius:var(--gc-r-chip);
  font-size:var(--gc-fs-b);white-space:nowrap;box-shadow:var(--gc-sh-panel)}
.guide-marker-distance{font-size:var(--gc-fs-s);color:var(--gc-ink-sub)}
.guide-marker::after{content:"";width:0;height:0;margin-top:2px;border-left:10px solid transparent;border-right:10px solid transparent;border-top:13px solid var(--gc-ink)}
/* 화면 밖 표시: 글자 알약이 가운데, 금색 세모가 알약 가장자리 바깥에서 목표 쪽을 가리킨다(자리·각도는 아래 update 가 정함) */
.guide-arrow-icon{position:absolute;left:-14px;top:-9px;width:28px;height:18px;transform-origin:14px 9px;
  background:var(--gc-ink);clip-path:polygon(50% 0,100% 100%,0 100%)}
.guide-arrow-icon::after{content:"";position:absolute;left:5px;top:5px;width:18px;height:10px;background:var(--gc-gold);clip-path:polygon(50% 0,100% 100%,0 100%)}
.guide-arrow-label{position:absolute;left:0;top:0;transform:translate(-50%,-50%);display:flex;align-items:center;gap:6px;background:var(--gc-paper);color:var(--gc-ink);border:3px solid var(--gc-ink);
  padding:3px 12px;border-radius:var(--gc-r-chip);font-size:var(--gc-fs-b);white-space:nowrap;box-shadow:var(--gc-sh-panel)}
@keyframes guide-bounce{0%,100%{transform:translate(-50%,-100%)}50%{transform:translate(-50%,calc(-100% - 8px))}}
@media (prefers-reduced-motion:reduce){.guide-marker{animation:none}}
.clean .guide-container{display:none}
`;

/** 안내 화살표 여러 벌(처음 안내 · 옷장 안내)이 동시에 켜지면 가장 늦게 켜진 것 하나만 보인다(같은 화면에 화살표 둘 금지) */
let seq = 0;
const stamps = new Map<object, number>(); // 켜져 있는 화살표 → 켜진 순서

// 매 프레임 새로 만들지 않는 임시 값
const _dir = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3();

export function createGuide(root: HTMLElement): Guide {
  injectStyles();
  
  const container = document.createElement('div');
  container.className = 'guide-container';
  root.appendChild(container);

  // 화살표 노드는 처음에 한 번만 만들고, 자리는 transform 으로만 옮긴다(배치 다시 계산 안 함)
  // 표시: 자리 잡는 껍데기(pin) 안에 튕기는 .guide-marker (튕김 애니메이션이 transform 을 쓰므로 껍데기를 따로 둠)
  const pin = document.createElement('div');
  pin.className = 'guide-pin';
  pin.style.display = 'none';
  const marker = document.createElement('div');
  marker.className = 'guide-marker';
  marker.style.left = '0px'; marker.style.top = '0px';
  const markerBox = document.createElement('div');
  markerBox.className = 'guide-marker-label';
  const markerLabel = document.createElement('span');
  const markerDist = document.createElement('span');
  markerDist.className = 'guide-marker-distance';
  markerBox.append(markerLabel, markerDist);
  marker.append(markerBox);
  pin.appendChild(marker);
  // 화면 밖 화살표
  const arrow = document.createElement('div');
  arrow.className = 'guide-arrow';
  arrow.style.display = 'none';
  const arrowIcon = document.createElement('div');
  arrowIcon.className = 'guide-arrow-icon';
  const arrowLabel = document.createElement('div');
  arrowLabel.className = 'guide-arrow-label';
  arrow.append(arrowIcon, arrowLabel);
  container.append(pin, arrow);

  // 지난번에 쓴 값(같으면 다시 쓰지 않음)
  let shown: 'none' | 'marker' | 'arrow' = 'none';
  const last = { pin: '', mLabel: '', mDist: '', arrow: '', aLabel: '', aRot: '' };
  let labelHalf = { w: 30, h: 13 }; // 화면 밖 알약 반 크기(글자가 바뀔 때 잼, 확대 전 px)
  function show(s: typeof shown) {
    if (s === shown) return;
    shown = s;
    pin.style.display = s === 'marker' ? '' : 'none';
    arrow.style.display = s === 'arrow' ? '' : 'none';
  }
  function setText(el: HTMLElement, key: 'mLabel' | 'mDist' | 'aLabel', v: string) {
    if (last[key] === v) return;
    last[key] = v; el.textContent = v;
    if (key === 'aLabel') labelHalf = { w: el.offsetWidth / 2 || 30, h: el.offsetHeight / 2 || 15 };
  }
  
  const targets = new Map<string, GuideTarget>();
  let activeId: string | null = null;
  
  const tempVec = new THREE.Vector3();
  const tempVec2 = new THREE.Vector2();

  function injectStyles(): void {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  function setTargets(newTargets: GuideTarget[]): void {
    targets.clear();
    for (const target of newTargets) {
      targets.set(target.id, target);
    }
  }

  const me = {};
  function setActive(id: string | null): void {
    if (id === activeId) return;
    activeId = id;
    if (id) stamps.set(me, ++seq); else stamps.delete(me);
  }
  /** 켜진 화살표 중 가장 늦게 켜진 것인가 */
  const winner = () => { let best = -1, who: object | null = null; for (const [k, v] of stamps) if (v > best) { best = v; who = k; } return who === me; };

  function update(camera: THREE.Camera, playerPos: THREE.Vector3): void {
    const target = activeId ? targets.get(activeId) : undefined;
    if (!target || !winner()) { show('none'); return; }
    
    const distance = playerPos.distanceTo(target.pos);
    const distanceText = `${distance.toFixed(0)}m`;
    
    // Project target to screen space
    tempVec.copy(target.pos);
    tempVec.project(camera);
    
    const screenWidth = window.innerWidth;
    const screenHeight = window.innerHeight;
    
    const screenX = (tempVec.x * 0.5 + 0.5) * screenWidth;
    const screenY = (-tempVec.y * 0.5 + 0.5) * screenHeight;
    
    // 화면 안 + 카메라 앞(가까운 면 뒤쪽 -1 ~ 먼 면 1)이면 목표 위 표시
    const isOnScreen =
      tempVec.z > -1 && tempVec.z < 1 &&
      screenX >= 0 && screenX <= screenWidth &&
      screenY >= 0 && screenY <= screenHeight;
    const z = uiZoom(); // PC 는 다른 HUD 처럼 키운다(폰 1)

    if (isOnScreen) {
      // 목표 위에 튕기는 표시
      show('marker');
      const tf = `translate(${Math.round(screenX)}px, ${Math.round(screenY)}px) scale(${z})`;
      if (last.pin !== tf) { last.pin = tf; pin.style.transform = tf; }
      setText(markerLabel, 'mLabel', target.label);
      setText(markerDist, 'mDist', distanceText);
    } else {
      // 화면 밖: 땅 위 나침반 방향(카메라 앞 = 화면 위, 뒤 = 화면 아래). 카메라가 위·아래로 기울어도(거대 냥님 올려다보기) 방향이 뒤집히지 않는다
      show('arrow');
      setText(arrowLabel, 'aLabel', target.label);
      const right = _right.set(1, 0, 0).applyQuaternion(camera.quaternion).setY(0);
      if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
      right.normalize();
      const fwd = _up.set(right.z, 0, -right.x); // 오른쪽에서 90도 = 땅 위 앞쪽
      const d = _dir.subVectors(target.pos, playerPos).setY(0);
      tempVec2.set(d.dot(right), d.dot(fwd));
      if (tempVec2.lengthSq() < 1e-6) tempVec2.set(0, 1);
      tempVec2.normalize();
      const angle = Math.atan2(tempVec2.x, tempVec2.y); // 0 = 위, 시계 방향

      // 화면 가운데를 둘러싼 타원 위(위쪽 30% · 아래쪽 25% · 좌우 38%): 위 HUD·아래 행동 카드와 덜 겹치게. 가장자리 여백 안으로
      const margin = 56 * z;
      const ax = screenWidth / 2 + tempVec2.x * screenWidth * 0.38;
      const ay = screenHeight / 2 - tempVec2.y * screenHeight * (tempVec2.y > 0 ? 0.3 : 0.25);
      const arrowX = Math.max(margin, Math.min(screenWidth - margin, ax));
      const arrowY = Math.max(margin, Math.min(screenHeight - margin, ay));

      const tf = `translate(${Math.round(arrowX)}px, ${Math.round(arrowY)}px) scale(${z})`;
      if (last.arrow !== tf) { last.arrow = tf; arrow.style.transform = tf; }
      // 세모: 알약 가장자리 바로 바깥 6px 에서 목표 쪽을 가리킴(알약 = 양끝이 반원인 막대, 세모 중심은 밑변에서 8px)
      const r = Math.round(Math.max(0, labelHalf.w - labelHalf.h) * Math.abs(Math.sin(angle)) + labelHalf.h + 14);
      const rot = `rotate(${Math.round(angle * 1000) / 1000}rad) translateY(-${r}px)`;
      if (last.aRot !== rot) { last.aRot = rot; arrowIcon.style.transform = rot; }
    }
  }

  function dispose(): void {
    stamps.delete(me);
    container.remove();
  }

  return {
    setTargets,
    setActive,
    update,
    dispose,
  };
}

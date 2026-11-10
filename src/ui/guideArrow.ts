import * as THREE from 'three';
import './theme';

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

// 색·글꼴은 theme.css 변수(--gc-*)
const CSS = `
.guide-container {
  position: fixed;
  pointer-events: none;
  z-index: 1000;
  font-family: var(--gc-font);
  font-weight: 400;
}

.guide-marker {
  position: absolute;
  transform: translate(-50%, -100%);
  text-align: center;
  animation: guide-bounce 1s ease-in-out infinite;
}

.guide-marker-label {
  background: var(--gc-cream);
  color: var(--gc-wood);
  border: 3px solid var(--gc-wood);
  padding: 4px 12px;
  border-radius: var(--gc-r-chip);
  font-size: 15px;
  white-space: nowrap;
  box-shadow: var(--gc-panel-shadow);
  margin-bottom: 4px;
}

.guide-marker-distance {
  font-size: 12px;
  color: var(--gc-wood);
  text-shadow: 0 1px 0 var(--gc-cream);
}

.guide-arrow {
  position: absolute;
  width: 60px;
  height: 60px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
}

.guide-arrow-icon {
  width: 0;
  height: 0;
  border-left: 12px solid transparent;
  border-right: 12px solid transparent;
  border-bottom: 16px solid var(--gc-orange);
  filter: drop-shadow(0 2px 0 var(--gc-wood));
}

.guide-arrow-label {
  background: var(--gc-cream);
  color: var(--gc-wood);
  border: 2px solid var(--gc-wood);
  padding: 2px 10px;
  border-radius: var(--gc-r-chip);
  font-size: 13px;
  white-space: nowrap;
  box-shadow: var(--gc-shadow);
}

@keyframes guide-bounce {
  0%, 100% {
    transform: translate(-50%, -100%);
  }
  50% {
    transform: translate(-50%, calc(-100% - 8px));
  }
}
`;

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
  pin.style.cssText = 'position:absolute;left:0;top:0;display:none';
  const marker = document.createElement('div');
  marker.className = 'guide-marker';
  marker.style.left = '0px'; marker.style.top = '0px';
  const markerLabel = document.createElement('div');
  markerLabel.className = 'guide-marker-label';
  const markerDist = document.createElement('div');
  markerDist.className = 'guide-marker-distance';
  marker.append(markerLabel, markerDist);
  pin.appendChild(marker);
  // 화면 밖 화살표
  const arrow = document.createElement('div');
  arrow.className = 'guide-arrow';
  arrow.style.left = '0px'; arrow.style.top = '0px'; arrow.style.display = 'none';
  const arrowIcon = document.createElement('div');
  arrowIcon.className = 'guide-arrow-icon';
  const arrowLabel = document.createElement('div');
  arrowLabel.className = 'guide-arrow-label';
  arrow.append(arrowIcon, arrowLabel);
  container.append(pin, arrow);

  // 지난번에 쓴 값(같으면 다시 쓰지 않음)
  let shown: 'none' | 'marker' | 'arrow' = 'none';
  const last = { pin: '', mLabel: '', mDist: '', arrow: '', aLabel: '', aRot: '' };
  function show(s: typeof shown) {
    if (s === shown) return;
    shown = s;
    pin.style.display = s === 'marker' ? '' : 'none';
    arrow.style.display = s === 'arrow' ? '' : 'none';
  }
  function setText(el: HTMLElement, key: 'mLabel' | 'mDist' | 'aLabel', v: string) {
    if (last[key] !== v) { last[key] = v; el.textContent = v; }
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

  function setActive(id: string | null): void {
    activeId = id;
  }

  function update(camera: THREE.Camera, playerPos: THREE.Vector3): void {
    const target = activeId ? targets.get(activeId) : undefined;
    if (!target) { show('none'); return; }
    
    const distance = playerPos.distanceTo(target.pos);
    const distanceText = `${distance.toFixed(0)}m`;
    
    // Project target to screen space
    tempVec.copy(target.pos);
    tempVec.project(camera);
    
    const screenWidth = window.innerWidth;
    const screenHeight = window.innerHeight;
    
    const screenX = (tempVec.x * 0.5 + 0.5) * screenWidth;
    const screenY = (-tempVec.y * 0.5 + 0.5) * screenHeight;
    
    // Check if target is on screen and in front of camera
    const isOnScreen = 
      tempVec.z < 1 &&
      screenX >= 0 && screenX <= screenWidth &&
      screenY >= 0 && screenY <= screenHeight;
    
    if (isOnScreen) {
      // 목표 위에 튕기는 표시
      show('marker');
      const tf = `translate(${Math.round(screenX)}px, ${Math.round(screenY)}px)`;
      if (last.pin !== tf) { last.pin = tf; pin.style.transform = tf; }
      setText(markerLabel, 'mLabel', target.label);
      setText(markerDist, 'mDist', distanceText);
    } else {
      // 화면 가장자리 화살표
      show('arrow');
      const dirToTarget = _dir.subVectors(target.pos, playerPos).normalize();
      const cameraRight = _right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      const cameraUp = _up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      
      // Project direction onto camera plane
      const rightAmount = dirToTarget.dot(cameraRight);
      const upAmount = dirToTarget.dot(cameraUp);
      
      tempVec2.set(rightAmount, upAmount).normalize();
      
      // Calculate angle
      const angle = Math.atan2(tempVec2.x, tempVec2.y);
      
      // Clamp to screen edges with margin
      const margin = 50;
      const maxX = screenWidth - margin;
      const maxY = screenHeight - margin;
      
      let arrowX = screenWidth / 2 + tempVec2.x * screenWidth * 0.4;
      let arrowY = screenHeight / 2 - tempVec2.y * screenHeight * 0.4;
      
      arrowX = Math.max(margin, Math.min(maxX, arrowX));
      arrowY = Math.max(margin, Math.min(maxY, arrowY));
      
      // left/top 대신 앞에 translate 를 붙인다(같은 자리, 배치 다시 계산 없음)
      const a = Math.round(angle * 1000) / 1000;
      const tf = `translate(${Math.round(arrowX)}px, ${Math.round(arrowY)}px) translate(-50%, -50%) rotate(${a}rad)`;
      if (last.arrow !== tf) { last.arrow = tf; arrow.style.transform = tf; }
      const rot = `rotate(${-a}rad)`;
      if (last.aRot !== rot) { last.aRot = rot; arrowLabel.style.transform = rot; }
      setText(arrowLabel, 'aLabel', target.label);
    }
  }

  function dispose(): void {
    container.remove();
  }

  return {
    setTargets,
    setActive,
    update,
    dispose,
  };
}

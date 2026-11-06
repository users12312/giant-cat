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

export function createGuide(root: HTMLElement): Guide {
  injectStyles();
  
  const container = document.createElement('div');
  container.className = 'guide-container';
  root.appendChild(container);
  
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
    container.innerHTML = '';
    
    if (!activeId) return;
    
    const target = targets.get(activeId);
    if (!target) return;
    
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
      // Show bouncing marker above target
      const marker = document.createElement('div');
      marker.className = 'guide-marker';
      marker.style.left = `${screenX}px`;
      marker.style.top = `${screenY}px`;
      
      const label = document.createElement('div');
      label.className = 'guide-marker-label';
      label.textContent = target.label;
      
      const dist = document.createElement('div');
      dist.className = 'guide-marker-distance';
      dist.textContent = distanceText;
      
      marker.appendChild(label);
      marker.appendChild(dist);
      container.appendChild(marker);
    } else {
      // Show arrow clamped to screen edge
      const dirToTarget = new THREE.Vector3()
        .subVectors(target.pos, playerPos)
        .normalize();
      
      // Get camera forward and right vectors
      const cameraDir = new THREE.Vector3(0, 0, -1)
        .applyQuaternion(camera.quaternion);
      const cameraRight = new THREE.Vector3(1, 0, 0)
        .applyQuaternion(camera.quaternion);
      const cameraUp = new THREE.Vector3(0, 1, 0)
        .applyQuaternion(camera.quaternion);
      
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
      
      const arrow = document.createElement('div');
      arrow.className = 'guide-arrow';
      arrow.style.left = `${arrowX}px`;
      arrow.style.top = `${arrowY}px`;
      arrow.style.transform = `translate(-50%, -50%) rotate(${angle}rad)`;
      
      const icon = document.createElement('div');
      icon.className = 'guide-arrow-icon';
      
      const label = document.createElement('div');
      label.className = 'guide-arrow-label';
      label.textContent = target.label;
      label.style.transform = `rotate(${-angle}rad)`;
      
      arrow.appendChild(icon);
      arrow.appendChild(label);
      container.appendChild(arrow);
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

// 화면 그리기 + 폰 성능 자동 조절(해상도 낮추기)
import * as THREE from 'three';

export interface Gfx {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** 매 프레임 호출: 프레임 시간으로 해상도 자동 조절 */
  adapt(dtMs: number): void;
}

export function createGfx(canvas: HTMLCanvasElement): Gfx {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 2000);

  const maxRatio = Math.min(window.devicePixelRatio || 1, 2);
  let ratio = maxRatio;
  let avg = 16.7;
  let cooldown = 0;

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  function adapt(dtMs: number) {
    avg = avg * 0.95 + Math.min(dtMs, 100) * 0.05;
    if (--cooldown > 0) return;
    if (avg > 21 && ratio > 1) { ratio = Math.max(1, ratio - 0.25); resize(); cooldown = 120; }
    else if (avg < 15 && ratio < maxRatio) { ratio = Math.min(maxRatio, ratio + 0.25); resize(); cooldown = 240; }
  }

  return { renderer, scene, camera, adapt };
}

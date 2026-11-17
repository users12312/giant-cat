// 옷장 미리보기: 내 캐릭터(cat2)가 둥근 받침 위에서 천천히 돈다. 손가락·마우스로 끌면 돌리고, 입으면 그 자리가 보이게 돌아서 기뻐함.
// 그리기 작음(캐릭터 1 + 꾸미기 1~3 + 받침 + 그림자 판 1). 화면 밖·숨김이면 그리지 않음.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { loadCat2 } from '../miner/cat2Load';
import { createCat2Miner, type Cat2Miner } from '../miner/cat2';
import { dressCat2, type CosLook, type Cat2Dress } from '../miner/cat2Cos';
import type { Slot } from '../../shared/reward';

export interface ClosetPreview {
  set(look: CosLook): void;
  /** 그 자리가 보이게 돌고 기뻐함(꼬리 = 뒤, 귀 = 앞 비스듬히) */
  show(slot: Slot): void;
  dispose(): void;
}

export async function createClosetPreview(host: HTMLElement, look: CosLook): Promise<ClosetPreview> {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
  host.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4e2, 0xb89a74, 1.25));
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.7); sun.position.set(2.5, 5, 3.5); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 6;
  const sc = sun.shadow.camera as THREE.OrthographicCamera; sc.left = sc.bottom = -1.5; sc.right = sc.top = 1.5; sc.near = 0.5; sc.far = 12;
  scene.add(sun);
  // 받침: 둥근 크림 방석(옆면 살짝) + 그림자 받는 윗면
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.16, 40), new THREE.MeshLambertMaterial({ color: 0xf3e2c4 }));
  stand.position.y = -0.08; stand.receiveShadow = true; scene.add(stand);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.05, 8, 48).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xffc94a }));
  rim.position.y = -0.01; scene.add(rim);

  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  await loadCat2();
  const cat: Cat2Miner = createCat2Miner(RULES.duel.teamHat[0]);
  const H = 1.06 * cat.root.children[0].scale.y; // 귀 끝까지 키(모델 1.06 × 화면 배율)
  cat.root.scale.setScalar(1.25 / H); // 키 1.25 로 맞춤
  cat.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o !== cat.root) o.castShadow = true; });
  cat.ownShadow(false);
  cat.setOutfit('butler'); // 곡괭이 숨기고 팔 내림(옷장에선 꾸미기가 잘 보이게)
  scene.add(cat.root);
  const dress: Cat2Dress = dressCat2(cat, look);
  dress.castShadow(true);

  const qy = new URLSearchParams(location.search).get('yaw'); // 사진용: 돌지 않고 이 각도로
  let yaw = qy ? Number(qy) : 0.5, yawV = 0, target: number | null = null, drag: { x: number; t: number } | null = null, idleT = 0, alive = true, visible = true;
  const resize = () => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false); cam.aspect = w / h;
    // 세로로 긴 칸이면 멀리서, 가로로 넓으면 가까이(캐릭터가 칸 높이의 약 75%)
    const dist = (cam.aspect > 0.9 ? 4.5 : 3.9) / Math.min(1, Math.max(0.6, cam.aspect));
    cam.position.set(0, 1.1, dist); cam.lookAt(0, 0.55, 0); cam.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize); ro.observe(host); resize();
  const io = new IntersectionObserver((e) => { visible = e[0]?.isIntersecting ?? true; }); io.observe(host);

  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, t: performance.now() }; target = null; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x; drag.x = e.clientX; yaw += dx * 0.012; yawV = dx * 0.6; idleT = 0; });
  const up = () => { if (drag && performance.now() - drag.t < 220 && Math.abs(yawV) < 2) cat.hop(); drag = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

  let last = performance.now();
  const loop = () => {
    if (!alive) return;
    requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible || document.hidden) return;
    idleT += dt;
    if (target !== null) {
      const d = Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw));
      yaw += d * (1 - Math.exp(-6 * dt));
      if (Math.abs(d) < 0.01) target = null;
    } else if (!drag) { yawV *= Math.exp(-4 * dt); yaw += (yawV * 0.02 + (idleT > 1.5 && !qy ? 0.35 : 0) * dt); }
    cat.root.rotation.y = yaw;
    cat.update(dt);
    renderer.render(scene, cam);
  };
  loop();

  return {
    set(l) { dress.set(l); dress.castShadow(true); },
    show(slot) {
      target = slot === 'tail' ? Math.PI * 0.82 : slot === 'ear' ? 0.35 : 0.2; idleT = -2.5;
      setTimeout(() => cat.cheer(), 260);
    },
    dispose() { alive = false; ro.disconnect(); io.disconnect(); renderer.dispose(); canvas.remove(); },
  };
}

// 옷장 미리보기: 내 캐릭터(cat2)가 둥근 받침 위에서 천천히 돈다. 손가락·마우스로 끌면 돌리고, 입으면 그 자리가 보이게 돌아서 기뻐함.
// 빛은 세 갈래(따뜻한 주광 + 차가운 보조광 + 뒤에서 테두리 빛) + 발밑 부드러운 그림자. 새 꾸미기는 reveal: 반짝 터짐 + 카메라가 그 자리로 살짝 다가감.
// 그리기 작음(캐릭터 1 + 꾸미기 1~2 + 받침 2 + 그림자 판 1 + 반짝이 1). 화면 밖·숨김이면 그리지 않음.
// 사진용 주소 값: &yaw=각도(돌지 않음) · &focus=tail|ear(그 자리로 다가간 채)
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { loadCat2 } from '../miner/cat2Load';
import { createCat2Miner, type Cat2Miner } from '../miner/cat2';
import { dressCat2, loadCosmetics, type CosLook, type Cat2Dress } from '../miner/cat2Cos';
import { contactShadow, stand, sparkles } from './closetFx';
import type { Slot } from '../../shared/reward';

export interface ClosetPreview {
  set(look: CosLook): void;
  /** 그 자리가 보이게 돌고 기뻐함(꼬리 = 뒤, 귀 = 앞 비스듬히) */
  show(slot: Slot): void;
  /** 새 꾸미기 보여 주기: 그 자리로 돌고 · 카메라가 다가가고 · 반짝 터짐 */
  reveal(slot: Slot): void;
  dispose(): void;
}

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export async function createClosetPreview(host: HTMLElement, look: CosLook): Promise<ClosetPreview> {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
  host.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  // 빛 세 갈래: 주광(따뜻, 오른쪽 위 앞, 그림자) · 보조광(차갑고 약하게, 왼쪽) · 테두리 빛(뒤 위 양쪽 → 윤곽이 살짝 빛남)
  scene.add(new THREE.HemisphereLight(0xfff3e2, 0xa88c6a, 0.8));
  const key = new THREE.DirectionalLight(0xffe2b8, 2.0); key.position.set(2.4, 4.2, 3.2); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 7; key.shadow.bias = -0.0008;
  const sc = key.shadow.camera as THREE.OrthographicCamera; sc.left = sc.bottom = -1.4; sc.right = sc.top = 1.4; sc.near = 0.5; sc.far = 12;
  const fill = new THREE.DirectionalLight(0xdce6ff, 0.55); fill.position.set(-3.2, 1.8, 2.2);
  const rimA = new THREE.DirectionalLight(0xfff0d6, 1.5); rimA.position.set(-2.2, 3.0, -4.0);
  const rimB = new THREE.DirectionalLight(0xffe4c4, 0.9); rimB.position.set(2.6, 2.4, -3.6);
  scene.add(key, fill, rimA, rimB);
  const base = stand(); base.position.y = 0; scene.add(base);
  scene.add(contactShadow());
  const fx = sparkles(); scene.add(fx.obj);

  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  await Promise.all([loadCat2(), loadCosmetics()]);
  const cat: Cat2Miner = createCat2Miner(RULES.duel.teamHat[0]);
  const H = 1.06 * cat.root.children[0].scale.y; // 귀 끝까지 키(모델 1.06 × 화면 배율)
  cat.root.scale.setScalar(1.25 / H); // 키 1.25 로 맞춤
  cat.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o !== cat.root) o.castShadow = true; });
  cat.ownShadow(false);
  cat.setOutfit('butler'); // 곡괭이 숨기고 팔 내림(옷장에선 꾸미기가 잘 보이게)
  scene.add(cat.root);
  const dress: Cat2Dress = dressCat2(cat, look);
  dress.castShadow(true);
  const bone = (n: string) => cat.body.skeleton.bones.find((b) => b.name === n)!;
  const spot: Record<Slot, THREE.Bone[]> = { tail: [bone('tail_4'), bone('tail_5')], ear: [bone('ear_L'), bone('ear_R')], neck: [bone('body_top'), bone('body_mid')], back: [bone('body_mid'), bone('body_top')], badge: [bone('body_top')] };
  const spotPos = (s: Slot, out: THREE.Vector3) => {
    const bs = spot[s], v = new THREE.Vector3(); out.set(0, 0, 0);
    for (const b of bs) out.add(b.getWorldPosition(v));
    return out.multiplyScalar(1 / bs.length);
  };

  const q = new URLSearchParams(location.search);
  const qy = q.get('yaw'); // 사진용: 돌지 않고 이 각도로
  const qf = q.get('focus') as Slot | null;
  let yaw = qy ? Number(qy) : 0.5, yawV = 0, target: number | null = null, drag: { x: number; t: number } | null = null, idleT = 0, alive = true, visible = true;
  // 카메라: 기본 자리 ↔ 다가간 자리(push 0~1). reveal 때 0 → 1(0.55초) → 잠시 → 0
  const camBase = new THREE.Vector3(), look0 = new THREE.Vector3(0, 0.55, 0), lookAt = new THREE.Vector3(), focusP = new THREE.Vector3();
  let push = qf ? 1 : 0, pushT = -1, pushSlot: Slot = qf ?? 'tail';
  const resize = () => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false); cam.aspect = w / h;
    // 세로로 긴 칸이면 멀리서, 가로로 넓으면 가까이(캐릭터가 칸 높이의 약 75%)
    const dist = (cam.aspect > 0.9 ? 4.5 : 3.9) / Math.min(1, Math.max(0.6, cam.aspect));
    camBase.set(0, 1.1, dist); cam.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize); ro.observe(host); resize();
  const io = new IntersectionObserver((e) => { visible = e[0]?.isIntersecting ?? true; }); io.observe(host);

  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, t: performance.now() }; target = null; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x; drag.x = e.clientX; yaw += dx * 0.012; yawV = dx * 0.6; idleT = 0; });
  const up = () => { if (drag && performance.now() - drag.t < 220 && Math.abs(yawV) < 2) cat.hop(); drag = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

  const faceYaw = (slot: Slot) => ({ tail: Math.PI * 0.8, back: Math.PI * 0.85, ear: 0.35, neck: 0.3, badge: 0.2 })[slot];
  let pendingBurst = -1;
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
    } else if (!drag) { yawV *= Math.exp(-4 * dt); yaw += (yawV * 0.02 + (idleT > 1.5 && !qy ? 0.22 : 0) * dt); }
    cat.root.rotation.y = yaw;
    cat.update(dt);
    // 카메라 다가가기: 0.55초 들어가 1.3초 머물고 0.8초 돌아옴
    if (pushT >= 0) {
      pushT += dt;
      push = pushT < 0.55 ? ease(pushT / 0.55) : pushT < 1.85 ? 1 : 1 - ease((pushT - 1.85) / 0.8);
      if (pushT > 2.65) { pushT = -1; push = 0; }
    }
    cat.root.updateMatrixWorld(true);
    if (push > 0) spotPos(pushSlot, focusP);
    lookAt.copy(look0).lerp(focusP, push * 0.8);
    cam.position.copy(camBase).lerp(focusP.clone().add(new THREE.Vector3(0, 0.2, 1.6)), push * (qf ? 0.8 : 0.55));
    cam.lookAt(lookAt);
    if (pendingBurst >= 0 && (pendingBurst -= dt) < 0) { fx.burst(spotPos(pushSlot, new THREE.Vector3()), 0.55); pendingBurst = -1; }
    fx.update(dt);
    renderer.render(scene, cam);
  };
  loop();

  return {
    set(l) { dress.set(l); dress.castShadow(true); },
    show(slot) {
      target = faceYaw(slot); idleT = -2.5;
      setTimeout(() => cat.cheer(), 260);
    },
    reveal(slot) {
      target = faceYaw(slot); idleT = -4; pushSlot = slot; pushT = 0; pendingBurst = 0.45;
      setTimeout(() => cat.cheer(), 500);
    },
    dispose() { alive = false; ro.disconnect(); io.disconnect(); renderer.dispose(); canvas.remove(); },
  };
}

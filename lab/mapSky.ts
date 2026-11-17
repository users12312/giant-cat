// 하늘 층: 하늘색 돔 + 구름 띠(120m, 묶음 1번 그리기) + '하늘 뚫기' 연출(구름 갈라짐·빛줄기·큰 글씨·번쩍). 숫자는 shared/rules.ts giant.
import * as THREE from 'three';
import { RULES } from '../shared/rules';
import { GROWTH } from '../shared/growth';
import { createClouds } from './mapClouds';
import { skyColors } from './mapLook';

const G = RULES.giant;
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const SEEN_KEY = 'giantcat.skySeen';

function gradTex(kind: 'ray' | 'glow') {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!;
  if (kind === 'ray') { const g = x.createLinearGradient(0, 128, 0, 0); g.addColorStop(0, 'rgba(255,248,210,0.9)'); g.addColorStop(1, 'rgba(255,248,210,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const m = x.createLinearGradient(0, 0, 128, 0); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.5, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)'); x.globalCompositeOperation = 'destination-in'; x.fillStyle = m; x.fillRect(0, 0, 128, 128); }
  else { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,250,225,1)'); g.addColorStop(0.35, 'rgba(255,236,170,0.45)'); g.addColorStop(1, 'rgba(255,230,160,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  return new THREE.CanvasTexture(c);
}

export interface Sky {
  /** 매 프레임. L = 냥님 몸길이, 입 z, 중심 x, 앉는 높이 */
  update(dt: number, cam: THREE.PerspectiveCamera, size: number, L: number, headZ: number, cx: number, catY: number): void;
  /** 처음 하늘냥 단계에 닿을 때 한 번만 연출을 시작(이미 봤으면 무시) */
  maybeBreak(stageIndex: number, size: number): boolean;
  /** 카메라를 살짝 올려 보게 하는 정도(0~1) */
  readonly tilt: number;
  readonly breaking: boolean;
}

export function createSky(scene: THREE.Scene, startSize: number, testSky: boolean): Sky {
  let seen = startSize >= GROWTH.stageSizes[GROWTH.stageSizes.length - 1] * 0.97;
  if (testSky) seen = false;
  else { try { if (localStorage.getItem(SEEN_KEY)) seen = true; } catch { /* 저장 못 해도 괜찮음 */ } }
  // 돔
  const dg = new THREE.SphereGeometry(1, 24, 12);
  const c = new THREE.Color(), p = dg.attributes.position, colAttr = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
  dg.setAttribute('color', colAttr);
  let domeRev = -1;
  /** 시간대 하늘색(mapLook skyColors)이 바뀌면 돔 점 색을 다시 칠한다(점 약 300개) */
  const paintDome = () => {
    domeRev = skyColors.rev;
    for (let i = 0; i < p.count; i++) { c.copy(skyColors.hor).lerp(skyColors.top, Math.pow(Math.max(0, p.getY(i)), 0.7)); colAttr.setXYZ(i, c.r, c.g, c.b); }
    colAttr.needsUpdate = true;
  };
  paintDome();
  const domeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, transparent: true, opacity: 0, fog: false, depthWrite: false });
  const dome = new THREE.Mesh(dg, domeMat); dome.renderOrder = -10; dome.frustumCulled = false; dome.visible = false; scene.add(dome);
  const clouds = createClouds(scene);
  // 빛줄기·번쩍임
  const rayTex = gradTex('ray'), glowTex = gradTex('glow');
  const rays = new THREE.Group(); rays.visible = false; scene.add(rays);
  const rayMat = new THREE.MeshBasicMaterial({ map: rayTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0, side: THREE.DoubleSide });
  const rayGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const NR = 14, rayMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < NR; i++) { const m = new THREE.Mesh(rayGeo, rayMat); m.rotation.z = (i / NR) * Math.PI * 2; m.scale.set(0.05 + (i % 3) * 0.04, 1.2 + (i % 4) * 0.35, 1); rays.add(m); rayMeshes.push(m); }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0 }));
  glow.visible = false; scene.add(glow);
  // 큰 글씨·번쩍
  const text = document.createElement('div');
  text.innerHTML = '<div>냥님이</div><div>하늘을 뚫었다!</div>'; // 줄을 직접 나눠 폰에서 어색하게 안 꺾이게
  Object.assign(text.style, { position: 'fixed', left: '0', right: '0', top: '22%', textAlign: 'center', fontSize: 'min(12vw,64px)', lineHeight: '1.18', whiteSpace: 'nowrap', fontWeight: '900', color: '#fffdf0', pointerEvents: 'none', opacity: '0', zIndex: '30',
    webkitTextStroke: '7px #b8473e', paintOrder: 'stroke fill', textShadow: '0 5px 0 #8a2f2a, 0 8px 18px rgba(60,20,10,0.45)', fontFamily: 'inherit', transform: 'scale(0.6)' } as Partial<CSSStyleDeclaration>);
  const flash = document.createElement('div');
  Object.assign(flash.style, { position: 'fixed', inset: '0', background: '#ffe9a8', pointerEvents: 'none', opacity: '0', zIndex: '29' });
  document.body.append(flash, text);

  let ev = -1, tilt = 0;
  const sky: Sky = {
    get tilt() { return tilt; }, get breaking() { return ev >= 0 && ev < 9; },
    maybeBreak(stage, size) {
      if (seen || ev >= 0 || stage < GROWTH.stageSizes.length - 1 || size < 148) return false;
      ev = 0; seen = true;
      if (!testSky) { try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* 무시 */ } }
      return true;
    },
    update(dt, cam, size, L, headZ, cx, catY) {
      const show = sm(G.skyShowSize, G.skyShowSize + 30, size);
      dome.visible = show > 0.001;
      domeMat.opacity = show;
      if (ev >= 0) ev += dt;
      if (dome.visible) {
        if (domeRev !== skyColors.rev) paintDome();
        dome.position.copy(cam.position); dome.scale.setScalar(cam.far * 0.9);
        // 머리가 구름을 넘은 정도 → 구멍 크기. 연출 중엔 구멍이 더 넓어짐
        const pierce = sm(G.cloudY - 20, G.cloudY + 20, 0.4 * L);
        const wide = 1 + (ev >= 0 ? 0.6 * (1 - Math.pow(1 - Math.min(1, ev / 2.8), 3)) : 0);
        clouds.update(G.clouds ? show : 0, cam, { hole: (0.13 * L + 4) * wide, az: headZ - 0.04 * L, bz: headZ - 0.7 * L, cx, collar: pierce });
      } else clouds.update(0, cam, { hole: 0, az: 0, bz: 0, cx, collar: 0 });
      // 연출
      const t = ev;
      const base = seen && size > 140 ? 0.1 : 0;
      const k = t >= 0 ? sm(0, 1.6, t) * (1 - 0.7 * sm(5, 10, t)) : base;
      const amt = Math.max(base * sm(8, 12, t < 0 ? 99 : t), k);
      rays.visible = glow.visible = amt > 0.01;
      if (rays.visible) {
        const hy = catY + 0.46 * L, hz = headZ - 0.3 * L; // 머리 뒤쪽에 둬서 고양이를 가리지 않게
        rays.position.set(cx, hy, hz); rays.quaternion.copy(cam.quaternion); rays.rotateZ(performance.now() * 0.00003);
        rays.scale.setScalar(L * 0.9); rayMat.opacity = amt * 0.42;
        glow.position.set(cx, hy, hz); glow.scale.setScalar(L * (0.2 + 0.25 * Math.max(0, amt - 0.12))); glow.material.opacity = amt * 0.5;
      }
      if (t >= 0) {
        const fl = t < 0.25 ? t / 0.25 : Math.max(0, 1 - (t - 0.25) / 1.4);
        flash.style.opacity = String(fl * 0.3);
        const ti = sm(0.4, 1.0, t) * (1 - sm(4.2, 5.4, t));
        text.style.opacity = String(ti); text.style.transform = `scale(${0.7 + 0.3 * Math.min(1, (t - 0.4) / 0.8) + 0.05 * Math.sin(t * 3)})`;
        tilt = Math.sin(Math.PI * Math.min(1, t / 6));
      } else tilt = 0;
    },
  };
  return sky;
}

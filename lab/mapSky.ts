// 하늘 층: 하늘색 돔 + 구름 띠(120m, 묶음 1번 그리기) + '하늘 뚫기' 연출(구름 갈라짐·빛줄기·큰 글씨·번쩍). 숫자는 shared/rules.ts giant.
import * as THREE from 'three';
import { RULES } from '../shared/rules';
import { GROWTH } from '../shared/growth';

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
  const col: number[] = [], top = new THREE.Color(0x4f9fe0), hor = new THREE.Color(0xbfe3f2), c = new THREE.Color();
  const p = dg.attributes.position;
  for (let i = 0; i < p.count; i++) { c.copy(hor).lerp(top, Math.pow(Math.max(0, p.getY(i)), 0.7)); col.push(c.r, c.g, c.b); }
  dg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const domeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, transparent: true, opacity: 0, fog: false, depthWrite: false });
  const dome = new THREE.Mesh(dg, domeMat); dome.renderOrder = -10; dome.frustumCulled = false; dome.visible = false; scene.add(dome);
  // 구름: 격자에서 흔들어 놓은 납작한 덩어리들
  const N0: { x: number; z: number; s: number; y: number }[] = [];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let gx = -700; gx < 700; gx += 85) for (let gz = -780; gz < 300; gz += 85) {
    if (rnd() > 0.68) continue;
    N0.push({ x: gx + (rnd() - 0.5) * 70, z: gz + (rnd() - 0.5) * 70, s: 38 + rnd() * 34, y: G.cloudY + (rnd() - 0.5) * 12 });
  }
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xa4b4c6, flatShading: true, transparent: true, opacity: 0.94 });
  const clouds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), cloudMat, N0.length);
  const cc = new THREE.Color(); for (let i = 0; i < N0.length; i++) clouds.setColorAt(i, cc.setHSL(0.58, 0.25, 0.86 + rnd() * 0.14)); // 구름마다 살짝 다른 밝기
  clouds.frustumCulled = false; clouds.visible = false; scene.add(clouds);
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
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
  text.textContent = '냥님이 하늘을 뚫었다!';
  Object.assign(text.style, { position: 'fixed', left: '0', right: '0', top: '30%', textAlign: 'center', fontSize: 'min(9vw,60px)', whiteSpace: 'nowrap', fontWeight: '900', color: '#fff', pointerEvents: 'none', opacity: '0', zIndex: '30',
    textShadow: '0 0 18px #ffd86b, 0 4px 0 #c4554a, 0 0 40px #fff6c8', fontFamily: 'inherit', transform: 'scale(0.6)' });
  const flash = document.createElement('div');
  Object.assign(flash.style, { position: 'fixed', inset: '0', background: '#fff8dc', pointerEvents: 'none', opacity: '0', zIndex: '29' });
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
      dome.visible = clouds.visible = show > 0.001;
      domeMat.opacity = show; cloudMat.opacity = 0.94 * show;
      if (dome.visible) {
        dome.position.copy(cam.position); dome.scale.setScalar(cam.far * 0.9);
        // 머리가 구름을 넘은 정도 → 구멍 크기. 연출 중엔 구멍이 더 넓어짐
        if (ev >= 0) ev += dt;
        const pierce = sm(G.cloudY - 20, G.cloudY + 20, 0.4 * L);
        const wide = 1 + (ev >= 0 ? 1.6 * (1 - Math.pow(1 - Math.min(1, ev / 2.8), 3)) : 0);
        const R = (0.15 * L + 8) * pierce * wide;
        const az = headZ + 0.3 * L, bz = headZ - 0.65 * L;
        for (let i = 0; i < N0.length; i++) {
          const n = N0[i], pr = n.s * 0.95;
          let x = n.x, z = n.z;
          if (R > 0) {
            const zc = Math.min(az, Math.max(bz, z)), dx = x - cx, dz = z - zc, d = Math.hypot(dx, dz), need = R + pr;
            if (d < need) { const k = need / Math.max(d, 0.001); x = cx + dx * k; z = zc + dz * k; if (d < 0.001) x = cx + need; }
          }
          if (Math.abs(cam.position.y - n.y) < 45) { const ex = x - cam.position.x, ez = z - cam.position.z, ed = Math.hypot(ex, ez), en = 55 + pr; if (ed < en) { const k = en / Math.max(ed, 0.001); x = cam.position.x + ex * k; z = cam.position.z + ez * k; } } // 카메라 둘레 구름 비움
          m4.compose(v.set(x, n.y, z), q0, sc.set(n.s * 1.25, n.s * 0.36, n.s)); clouds.setMatrixAt(i, m4);
        }
        clouds.instanceMatrix.needsUpdate = true;
      }
      // 연출
      const t = ev;
      const base = seen && size > 140 ? 0.1 : 0;
      const k = t >= 0 ? sm(0, 1.6, t) * (1 - 0.7 * sm(5, 10, t)) : base;
      const amt = Math.max(base * sm(8, 12, t < 0 ? 99 : t), k);
      rays.visible = glow.visible = amt > 0.01;
      if (rays.visible) {
        const hy = catY + 0.4 * L, hz = headZ - 0.08 * L;
        rays.position.set(cx, hy, hz); rays.quaternion.copy(cam.quaternion); rays.rotateZ(performance.now() * 0.00003);
        rays.scale.setScalar(L * 0.9); rayMat.opacity = amt * 0.8;
        glow.position.set(cx, hy, hz); glow.scale.setScalar(L * (0.25 + 0.3 * Math.max(0, amt - 0.12))); glow.material.opacity = amt * 0.9;
      }
      if (t >= 0) {
        const fl = t < 0.25 ? t / 0.25 : Math.max(0, 1 - (t - 0.25) / 1.4);
        flash.style.opacity = String(fl * 0.85);
        const ti = sm(0.4, 1.0, t) * (1 - sm(4.2, 5.4, t));
        text.style.opacity = String(ti); text.style.transform = `scale(${0.7 + 0.3 * Math.min(1, (t - 0.4) / 0.8) + 0.05 * Math.sin(t * 3)})`;
        tilt = Math.sin(Math.PI * Math.min(1, t / 6));
      } else tilt = 0;
    },
  };
  return sky;
}

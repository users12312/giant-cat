// 강화소 받침대 장면(놀이 장면 대신 그림 — quickView): 따뜻한 배경 · 나무 받침대 + 크림 방석 · 진짜 고양이 모델(몸 크기 단계만큼 정말 커짐).
// 두근(1초) → 성공 = 반짝이 터짐 + 통 튀기(능력마다 앞발 톡 · 쿵 고리 · 쑥 커짐) / 실패 = 재채기(몸 움찔 + 먼지) → 시무룩(엎드려 눈 반쯤 감음).
// 화면 배치: 폰 세로 = 받침대가 위쪽(아래는 강화 판) · PC = 왼쪽 가운데(오른쪽은 강화 판) — setViewOffset 으로 그림만 옮김.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createCat, type Cat, type CatAction } from '../../src/cat/cat';
import { RULES } from '../../shared/rules';
import type { Ability } from './quickSave';

const PD = RULES.quick.pedestal;
const ease = (u: number) => u * u * (3 - 2 * u);
/** 몸 크기 단계 → 받침대 위 고양이 크기 */
export const pedestalScale = (lv: number) => PD.base + PD.per * lv + (lv >= RULES.quick.stage.bigcat ? PD.big : 0);

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export async function createStage(renderer: THREE.WebGLRenderer, catUrl: string, sizeLv: number) {
  const scene = new THREE.Scene();
  scene.background = canvasTex(4, 256, (g) => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#ffe9c9'); gr.addColorStop(0.55, '#fbd7a6'); gr.addColorStop(1, '#e9b27a'); g.fillStyle = gr; g.fillRect(0, 0, 4, 256); });
  const pm = new THREE.PMREMGenerator(renderer);
  const envRT = pm.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture; scene.environmentIntensity = 0.75;
  pm.dispose();
  const key = new THREE.DirectionalLight(0xfff1dc, 2.2); key.position.set(1.6, 3.2, 2.4); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -1.5; key.shadow.camera.right = 1.5; key.shadow.camera.top = 1.5; key.shadow.camera.bottom = -1.5; key.shadow.bias = -0.0008; key.shadow.normalBias = 0.02;
  scene.add(key, new THREE.HemisphereLight(0xfff4e0, 0x8a5a33, 0.6));
  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);

  // 받침대: 둥근 나무 받침(옆이 둥글게 깎인 단면 돌리기) + 주황 띠 + 크림 방석
  const wood = new THREE.MeshStandardMaterial({ color: 0x9a6438, roughness: 0.55 });
  const prof = [[0, 0], [0.62, 0], [0.66, 0.03], [0.67, 0.1], [0.64, 0.16], [0.58, 0.19], [0.58, 0.24], [0, 0.24]].map(([x, y]) => new THREE.Vector2(x, y));
  const base = new THREE.Mesh(new THREE.LatheGeometry(prof, 72), wood);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.022, 12, 72), new THREE.MeshStandardMaterial({ color: 0xf08a3c, roughness: 0.4 }));
  band.rotation.x = Math.PI / 2; band.position.y = 0.215;
  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.55, 0.07, 64), new THREE.MeshStandardMaterial({ color: 0xfff4de, roughness: 0.9 }));
  cushion.position.y = 0.275;
  const ped = new THREE.Group(); ped.add(base, band, cushion); ped.scale.set(0.78, 1, 0.78); // 고양이가 주인공: 받침은 고양이 몸길이쯤
  ped.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  scene.add(ped);
  const TOP = 0.31;
  // 바닥 그늘 + 받침대 위 빛 고리(두근·쿵)
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false,
    map: canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 8, 64, 64, 64); gr.addColorStop(0, 'rgba(90,52,23,.45)'); gr.addColorStop(1, 'rgba(90,52,23,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }) }));
  shade.rotation.x = -Math.PI / 2; shade.position.y = 0.002; scene.add(shade);
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const glow = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.44, 64), glowMat);
  glow.rotation.x = -Math.PI / 2; glow.position.y = TOP + 0.004; scene.add(glow);

  // 반짝이·먼지(그림 한 장씩, 스프라이트 몇 개를 돌려 씀)
  const star = canvasTex(64, 64, (g) => {
    g.translate(32, 32); g.fillStyle = '#fff6d8';
    g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 6 : 30, a = i * Math.PI / 4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill();
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,220,140,0)'); g.fillStyle = gr; g.fillRect(-16, -16, 32, 32);
  });
  const puffT = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,248,236,.95)'); gr.addColorStop(1, 'rgba(255,248,236,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  type Bit = { s: THREE.Sprite; v: THREE.Vector3; t: number; life: number; size: number };
  const bits: Bit[] = [];
  function burst(tex: THREE.Texture, n: number, at: THREE.Vector3, speed: number, size: number, color: number, life = 1, up = 1) {
    for (let i = 0; i < n; i++) {
      let b = bits.find((x) => x.t >= x.life && x.s.material.map === tex);
      if (!b) { b = { s: new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })), v: new THREE.Vector3(), t: 0, life: 1, size: 1 }; bits.push(b); scene.add(b.s); }
      const a = Math.random() * Math.PI * 2, e = Math.random() * 0.9;
      b.v.set(Math.cos(a) * Math.cos(e), Math.sin(e) * up + 0.3, Math.sin(a) * Math.cos(e)).multiplyScalar(speed * (0.5 + Math.random() * 0.6));
      b.s.position.copy(at); b.t = 0; b.life = life * (0.7 + Math.random() * 0.5); b.size = size * (0.6 + Math.random() * 0.7);
      b.s.material.color.set(color); b.s.visible = true;
    }
  }

  // 고양이
  const cat: Cat = await createCat({ url: catUrl, length: 1 });
  cat.root.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; } });
  const has = (a: CatAction) => cat.available.includes(a);
  const rest: CatAction = has('idle_sit') ? 'idle_sit' : 'idle';
  cat.play(rest, 0);
  cat.root.position.y = TOP;
  scene.add(cat.root);
  let scale = pedestalScale(sizeLv), shown = scale, t = 0;
  let fx: { kind: 'beat' | 'win' | 'fail' | 'drop'; t: number; ab?: Ability } | null = null;
  let sadT = 0;
  const yaw0 = -0.5;

  const view = { w: 1, h: 1, cx: 0.5, cy: 0.5 };
  function frame() {
    const s = shown, lookY = TOP + 0.26 * s, dist = (1.45 + 1.35 * s) * (view.w < view.h ? 1.5 : 1);
    camera.position.set(Math.sin(0.18) * dist, lookY + dist * 0.22, Math.cos(0.18) * dist);
    camera.lookAt(0, lookY, 0);
  }
  return {
    scene, camera,
    /** 화면 크기와 받침대를 둘 자리(화면 몫 0~1) */
    layout(w: number, h: number, cx: number, cy: number) {
      Object.assign(view, { w, h, cx, cy });
      camera.aspect = w / h;
      camera.fov = w < h ? 44 : 30;
      camera.setViewOffset(w, h, (0.5 - cx) * w, (0.5 - cy) * h, w, h);
      camera.updateProjectionMatrix();
    },
    /** 몸 크기 단계가 바뀜(성공·떨어짐 애니메이션 안에서 부드럽게 따라감) */
    setSize(lv: number) { scale = pedestalScale(lv); },
    beat() { fx = { kind: 'beat', t: 0 }; },
    win(ab: Ability) {
      fx = { kind: 'win', t: 0, ab };
      burst(star, 16, new THREE.Vector3(0, TOP + 0.4 * scale, 0), 1.3, 0.075, 0xffd36b, 1.1);
      burst(star, 8, new THREE.Vector3(0, TOP + 0.15, 0), 0.9, 0.05, 0xffffff, 0.9);
      if (ab === 'paw' && has('paw_tap')) cat.play('paw_tap', 0.15);
      if (ab === 'shock') glowMat.opacity = 0.8;
    },
    fail(drop: boolean) {
      fx = { kind: drop ? 'drop' : 'fail', t: 0 };
      if (has('shake_off')) cat.play('shake_off', 0.1);
    },
    /** 시험용 */
    info: () => ({ scale: +scale.toFixed(3), shown: +shown.toFixed(3), fx: fx?.kind ?? null }),
    update(dt: number) {
      t += dt;
      shown += (scale - shown) * Math.min(1, dt * 5);
      let sx = 1, sy = 1, pitch = 0;
      if (fx) {
        fx.t += dt;
        const u = fx.t;
        if (fx.kind === 'beat') { // 두근두근: 두 번 부풀고 받침 고리가 같이 뜀
          const b = Math.max(0, Math.sin(u * Math.PI * 2 / (PD.beat / 2))) ** 6;
          sx = sy = 1 + 0.07 * b; glowMat.opacity = 0.35 * b;
          if (u > PD.beat) fx = null;
        } else if (fx.kind === 'win') { // 통! 늘어났다 돌아옴
          const e = Math.exp(-u * 6) * Math.sin(u * 22);
          sy = 1 + 0.22 * e; sx = 1 - 0.12 * e;
          glowMat.opacity = Math.max(0, 0.6 - u * 0.9);
          glow.scale.setScalar(1 + u * (fx.ab === 'shock' ? 1.8 : 0.4));
          if (u > 1.4) { fx = null; glow.scale.setScalar(1); if (cat.current() !== rest) cat.play(rest, 0.3); }
        } else { // 재채기: 뒤로 들썩 → 앞으로 '에취' 움찔 + 먼지 → 시무룩
          if (u < 0.35) pitch = -0.12 * ease(u / 0.35);
          else if (u < 0.5) { pitch = 0.22 * Math.sin((u - 0.35) / 0.15 * Math.PI); if (sadT === 0) { sadT = 1; burst(puffT, 9, new THREE.Vector3(0.12 * scale, TOP + 0.32 * scale, 0.42 * scale), 0.5, 0.18 * scale + 0.06, 0xfff8ee, 0.8, 0.3); } }
          else if (u < 0.6) { sy = 0.94; }
          if (u > 0.6 && cat.current() !== 'loaf' && has('loaf')) { cat.play('loaf', 0.35); cat.setShape('eyes_closed', 0.55); }
          if (u > 2.2) { fx = null; sadT = 0; cat.setShape('eyes_closed', -1); cat.play(rest, 0.4); }
        }
      }
      const k = shown;
      cat.root.scale.set(k * sx, k * sy, k * sx);
      cat.root.rotation.set(pitch, yaw0 + Math.sin(t * 0.45) * 0.28, 0);
      cat.update(dt);
      for (const b of bits) {
        if (b.t >= b.life) { b.s.visible = false; continue; }
        b.t += dt; b.v.y -= dt * 1.2; b.v.multiplyScalar(1 - dt * 1.6);
        b.s.position.addScaledVector(b.v, dt);
        const u = b.t / b.life; b.s.material.opacity = u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85;
        b.s.scale.setScalar(b.size * (0.6 + 0.4 * Math.sin(u * Math.PI)));
        b.s.material.rotation += dt * 2;
      }
      frame();
    },
    dispose() {
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mt = m.material as THREE.Material | undefined; mt?.dispose(); });
      envRT.dispose();
    },
  };
}
export type QuickStageView = Awaited<ReturnType<typeof createStage>>;

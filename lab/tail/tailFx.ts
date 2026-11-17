// 꼬리 뺏기 효과(3D): 뺏는 순간 '뽁' 터짐(작은 알갱이 + 고리) · 가운데 고양이 앞발 톡 신호(진치기: 바닥 빛 고리가 차오름 → 톡 충격 고리) ·
// 황금 꼬리 빛기둥 + 둘레 따뜻한 빛무리 + 반짝이 8개(점 1번) · 구르는 사람 머리 위 어지러운 별. 모두 합쳐 그리기 8번 안팎. 화면 흔들림 값은 shake(카메라에 rules.camera.shakeMul 을 곱해 더함).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { TAIL_CAT } from '../../shared/mapPoints';

const R = RULES.tailTag;
const BITS = 48;
interface Bit { p: THREE.Vector3; v: THREE.Vector3; t: number; life: number; s: number; c: THREE.Color; g: number } // g = 무게(먼지는 가볍게)
interface Heart { s: THREE.Sprite; t: number; life: number; x: number; z: number; y0: number; sway: number }

function softTex(inner: string, outer: string) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const x = cv.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, inner); g.addColorStop(1, outer); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}
/** 빛기둥: 가운데가 밝고 옆으로 부드럽게 사라짐 × 아래 진하고 위로 사라짐 */
function pillarTex() {
  const W = 32, H = 128, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d')!, img = x.createImageData(W, H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = (i + 0.5) / W * 2 - 1, v = 1 - (j + 0.5) / H, a = Math.exp(-u * u * 5) * Math.pow(1 - v, 1.6) * (0.55 + 0.45 * Math.exp(-u * u * 40)), k = (j * W + i) * 4;
    img.data[k] = 255; img.data[k + 1] = 205 + 40 * Math.exp(-u * u * 30); img.data[k + 2] = 90 + 120 * Math.exp(-u * u * 40); img.data[k + 3] = Math.round(255 * a);
  }
  x.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(cv);
}

export function createTailFx(scene: THREE.Scene) {
  // 알갱이(작은 공 인스턴싱 1번)
  const bitMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), BITS);
  bitMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); bitMesh.frustumCulled = false; bitMesh.count = 0;
  bitMesh.setColorAt(0, new THREE.Color(1, 1, 1));
  scene.add(bitMesh);
  const bits: Bit[] = [];
  // 터짐 고리(뺏기·톡) 3개 돌려 씀
  const ringGeo = new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2);
  const rings = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.visible = false; m.renderOrder = 4; scene.add(m);
    return { m, t: 1, dur: 0.35, r0: 0.2, r1: 1.4 };
  });
  let ringI = 0;
  // 앞발 톡 신호: 고양이 앞자리 바닥 원(테두리 + 차오르는 속)
  const warnTex = softTex('rgba(200,64,47,0.0)', 'rgba(200,64,47,0.55)');
  const F = TAIL_CAT.face;
  const paws = [0].map(() => {
    const f = F;
    const edge = new THREE.Mesh(new THREE.RingGeometry(R.pawR - 0.35, R.pawR, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xc8402f, transparent: true, opacity: 0.8, depthWrite: false }));
    const fill = new THREE.Mesh(new THREE.CircleGeometry(R.pawR, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: warnTex, transparent: true, depthWrite: false }));
    const g = new THREE.Group(); g.add(fill, edge); g.position.set(f.x, 0.06, f.z); g.visible = false; g.renderOrder = 3;
    scene.add(g);
    return { g, fill, edge, t: -1 };
  });
  // 황금 꼬리 빛기둥
  const pillar = new THREE.Sprite(new THREE.SpriteMaterial({ map: pillarTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pillar.center.set(0.5, 0); pillar.scale.set(2.6, 22, 1);
  pillar.visible = false; pillar.renderOrder = 6; scene.add(pillar);
  // 황금 꼬리 빛무리(꼬리 자리에서 숨 쉬듯) + 반짝이(꼬리 둘레를 돌며 깜빡, 점 8개 = 그리기 1번)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex('rgba(255,170,60,0.55)', 'rgba(255,140,20,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.visible = false; halo.renderOrder = 6; scene.add(halo);
  const SPK = 8, spkPos = new Float32Array(SPK * 3), spkCol = new Float32Array(SPK * 3);
  const spkGeo = new THREE.BufferGeometry();
  spkGeo.setAttribute('position', new THREE.BufferAttribute(spkPos, 3).setUsage(THREE.DynamicDrawUsage));
  spkGeo.setAttribute('color', new THREE.BufferAttribute(spkCol, 3).setUsage(THREE.DynamicDrawUsage));
  const sparkTex = (() => { // 네 갈래 반짝(가운데 하얗고 끝은 금빛으로 사라짐)
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d')!;
    x.translate(32, 32);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.25, 'rgba(255,226,140,.8)'); g.addColorStop(1, 'rgba(255,190,60,0)');
    x.fillStyle = g;
    for (let i = 0; i < 2; i++) { x.rotate(Math.PI / 2 * i); x.beginPath(); x.moveTo(-30, 0); x.quadraticCurveTo(0, -3.5, 30, 0); x.quadraticCurveTo(0, 3.5, -30, 0); x.fill(); }
    x.beginPath(); x.arc(0, 0, 7, 0, Math.PI * 2); x.fill();
    return new THREE.CanvasTexture(cv);
  })();
  const sparks = new THREE.Points(spkGeo, new THREE.PointsMaterial({ map: sparkTex, size: 0.6, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false; sparks.visible = false; sparks.renderOrder = 7; scene.add(sparks);
  // 어지러운 별(구르는 사람 머리 위, 많아야 몇 명)
  const starTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d')!;
    x.translate(32, 32); x.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 11 : 26; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    x.closePath(); x.fillStyle = '#FFC94A'; x.strokeStyle = '#4A2A14'; x.lineWidth = 5; x.lineJoin = 'round'; x.stroke(); x.fill();
    return new THREE.CanvasTexture(cv);
  })();
  const stars = Array.from({ length: 9 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, depthWrite: false })); s.scale.setScalar(0.3); s.visible = false; scene.add(s); return s; });

  // 하트(가운데 고양이가 꼬리를 받을 때 머리 위로 뿅). 스프라이트 10개 돌려 씀, 떠 있는 것만 그림
  const heartTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d')!;
    x.translate(32, 34); x.beginPath(); x.moveTo(0, 20);
    x.bezierCurveTo(-30, 2, -24, -24, 0, -10); x.bezierCurveTo(24, -24, 30, 2, 0, 20); x.closePath();
    x.lineWidth = 6; x.lineJoin = 'round'; x.strokeStyle = '#4A2A14'; x.stroke(); x.fillStyle = '#ffffff'; x.fill();
    x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.ellipse(-10, -6, 5, 3.5, -0.6, 0, Math.PI * 2); x.fill();
    return new THREE.CanvasTexture(cv);
  })();
  const hearts: Heart[] = Array.from({ length: 10 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false, depthTest: false }));
    s.visible = false; s.renderOrder = 8; scene.add(s); return { s, t: 1, life: 1, x: 0, z: 0, y0: 0, sway: 0 };
  });
  let heartI = 0;
  const shake = new THREE.Vector3();
  let shakeT = 0, shakeA = 0, time = 0;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();

  function ring(at: THREE.Vector3, color: number, r1: number, dur: number) {
    const r = rings[ringI++ % rings.length];
    r.m.position.copy(at); (r.m.material as THREE.MeshBasicMaterial).color.set(color);
    r.t = 0; r.dur = dur; r.r1 = r1; r.m.visible = true;
  }

  return {
    shake,
    /** '뽁': 알갱이 n 개(팀 색·크림·금) + 고리 */
    pop(at: THREE.Vector3, colors: number[], n = 14, ringR = 1.3) {
      for (let i = 0; i < n; i++) {
        if (bits.length >= BITS) bits.shift();
        const a = Math.random() * Math.PI * 2, up = 2.5 + Math.random() * 3, sp = 2.5 + Math.random() * 3;
        bits.push({ p: at.clone(), v: new THREE.Vector3(Math.cos(a) * sp, up, Math.sin(a) * sp), t: 0, life: 0.45 + Math.random() * 0.25, s: 0.7 + Math.random() * 0.8, c: new THREE.Color(colors[i % colors.length]), g: 1 });
      }
      ring(at.clone().setY(at.y - 0.3), 0xfff6e3, ringR, 0.32);
    },
    /** 덮치기 착지 먼지: 발밑에서 앞·옆으로 낮게 퍼지는 흙빛 알갱이 n 개(dx,dz = 미끄러지는 방향) */
    dust(at: THREE.Vector3, dx: number, dz: number, n = 6) {
      for (let i = 0; i < n; i++) {
        if (bits.length >= BITS) bits.shift();
        const a = Math.atan2(dz, dx) + (Math.random() - 0.5) * 2.4, sp = 1.2 + Math.random() * 1.6;
        bits.push({ p: at.clone().setY(0.12), v: new THREE.Vector3(Math.cos(a) * sp, 0.8 + Math.random() * 0.9, Math.sin(a) * sp), t: 0, life: 0.35 + Math.random() * 0.2, s: 1.1 + Math.random() * 0.8, c: new THREE.Color(i % 2 ? 0xe9dcc4 : 0xcdb894), g: 0.25 });
      }
    },
    /** 하트 n 개(가운데 고양이 머리 위). gold = 금빛 */
    hearts(at: THREE.Vector3, n = 1, gold = false) {
      for (let i = 0; i < n; i++) {
        const h = hearts[heartI++ % hearts.length];
        h.t = -i * 0.08; h.life = 1.1 + Math.random() * 0.3; h.x = at.x + (Math.random() - 0.5) * 2.2; h.z = at.z + (Math.random() - 0.5) * 1.2; h.y0 = at.y; h.sway = Math.random() * 6;
        (h.s.material as THREE.SpriteMaterial).color.set(gold ? 0xffc94a : i % 2 ? 0xff8fb0 : 0xff6f91);
      }
    },
    /** 화면 흔들림(약하게. 실제 카메라에는 rules.camera.shakeMul 이 또 곱해짐) */
    kick(a: number, sec = 0.16) { shakeA = Math.max(shakeA, a); shakeT = Math.max(shakeT, sec); },
    /** 앞발 톡 신호 시작 / 톡(충격 고리) */
    pawWarn() { paws[0].t = 0; paws[0].g.visible = true; },
    pawHit() {
      paws[0].t = -1; paws[0].g.visible = false;
      ring(new THREE.Vector3(F.x, 0.1, F.z), 0xffe9c0, R.pawR + 1.5, 0.45);
    },
    /** 매 프레임. gold = 황금 꼬리 자리(없으면 null) · dizzy = 구르는 사람 머리 위 자리들 · cam = 카메라 자리(빛기둥·빛무리를 꼬리 뒤로 살짝 물려 꼬리 색을 덮지 않게) */
    update(dt: number, gold: THREE.Vector3 | null, dizzy: THREE.Vector3[], cam?: THREE.Vector3) {
      time += dt;
      // 알갱이
      bitMesh.count = 0;
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]; b.t += dt;
        if (b.t >= b.life) { bits.splice(i, 1); continue; }
        b.v.y -= 14 * b.g * dt; if (b.g < 1) b.v.multiplyScalar(Math.exp(-dt * 4)); b.p.addScaledVector(b.v, dt);
        const k = 1 - b.t / b.life;
        _s.setScalar(b.s * (0.4 + k * 0.6)); _m.compose(b.p, _q, _s);
        bitMesh.setMatrixAt(bitMesh.count, _m); bitMesh.setColorAt(bitMesh.count, b.c); bitMesh.count++;
      }
      bitMesh.instanceMatrix.needsUpdate = true; if (bitMesh.instanceColor) bitMesh.instanceColor.needsUpdate = true;
      for (const r of rings) {
        if (!r.m.visible) continue;
        r.t += dt / r.dur;
        if (r.t >= 1) { r.m.visible = false; continue; }
        const e = 1 - Math.pow(1 - r.t, 3);
        r.m.scale.setScalar(r.r0 + (r.r1 - r.r0) * e); (r.m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - r.t);
      }
      for (const h of hearts) { // 통 커졌다가 흔들리며 떠오르고 사라짐
        if (h.t >= h.life) { h.s.visible = false; continue; }
        h.t += dt; if (h.t < 0) { h.s.visible = false; continue; }
        const u = h.t / h.life, pop = u < 0.15 ? u / 0.15 * 1.25 : u < 0.25 ? 1.25 - (u - 0.15) * 2.5 : 1;
        h.s.visible = true; h.s.scale.setScalar(0.95 * pop);
        h.s.position.set(h.x + Math.sin(h.t * 5 + h.sway) * 0.25, h.y0 + h.t * 1.6, h.z);
        (h.s.material as THREE.SpriteMaterial).opacity = u > 0.7 ? (1 - u) / 0.3 : 1;
      }
      for (const p of paws) {
        if (p.t < 0) continue;
        p.t += dt / R.pawWarn;
        const k = Math.min(1, p.t);
        p.fill.scale.setScalar(0.15 + k * 0.85); (p.fill.material as THREE.MeshBasicMaterial).opacity = 0.5 + k * 0.5;
        (p.edge.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.45 * Math.abs(Math.sin(time * 14));
      }
      pillar.visible = halo.visible = sparks.visible = !!gold;
      if (gold) {
        let bx = 0, bz = 0;
        if (cam) { const dx = gold.x - cam.x, dz = gold.z - cam.z, d = Math.hypot(dx, dz) || 1; bx = dx / d * 0.8; bz = dz / d * 0.8; }
        pillar.position.set(gold.x + bx, 0, gold.z + bz); pillar.material.opacity = 0.8 + Math.sin(time * 5) * 0.2;
        const gy = gold.y > 0.2 ? gold.y : 0.85; // 땅의 황금 꼬리는 떠서 돎(tailActors)
        halo.position.set(gold.x + bx, gy, gold.z + bz); halo.scale.setScalar(1.25 + Math.sin(time * 3.2) * 0.15); halo.material.opacity = 0.6 + Math.sin(time * 3.2) * 0.15;
        for (let i = 0; i < SPK; i++) {
          const a = time * 1.3 + (i / SPK) * Math.PI * 2, r = 0.55 + 0.2 * Math.sin(time * 1.7 + i * 2.3);
          spkPos[i * 3] = gold.x + Math.cos(a) * r; spkPos[i * 3 + 1] = gy - 0.2 + 0.5 * (0.5 + 0.5 * Math.sin(time * 2.1 + i * 1.9)); spkPos[i * 3 + 2] = gold.z + Math.sin(a) * r;
          const tw = Math.pow(Math.max(0, Math.sin(time * 4.2 + i * 1.7)), 3); // 하나씩 번갈아 깜빡
          spkCol[i * 3] = tw; spkCol[i * 3 + 1] = tw * 0.92; spkCol[i * 3 + 2] = tw * 0.7;
        }
        spkGeo.attributes.position.needsUpdate = true; spkGeo.attributes.color.needsUpdate = true;
      }
      stars.forEach((s, i) => {
        const at = dizzy[Math.floor(i / 3)];
        s.visible = !!at;
        if (at) { const a = time * 7 + (i % 3) * 2.09; s.position.set(at.x + Math.cos(a) * 0.45, at.y + Math.sin(a * 2) * 0.06, at.z + Math.sin(a) * 0.45); }
      });
      // 흔들림
      if (shakeT > 0) { shakeT -= dt; const a = shakeA * Math.max(0, shakeT) / 0.16; shake.set((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * a); }
      else { shake.set(0, 0, 0); shakeA = 0; }
    },
    reset() { bits.length = 0; for (const p of paws) { p.t = -1; p.g.visible = false; } for (const h of hearts) { h.t = h.life; h.s.visible = false; } },
  };
}
export type TailFx = ReturnType<typeof createTailFx>;

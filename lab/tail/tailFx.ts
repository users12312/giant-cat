// 꼬리 뺏기 효과(3D): 뺏는 순간 '뽁' 터짐(작은 알갱이 + 고리) · 상대 단 앞발 톡 신호(바닥 빛 고리가 차오름 → 톡 충격 고리) ·
// 황금 꼬리 빛기둥 · 구르는 사람 머리 위 어지러운 별. 모두 합쳐 그리기 6번 안팎. 화면 흔들림 값은 shake(카메라에 rules.camera.shakeMul 을 곱해 더함).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { TEAM_POINTS } from '../../shared/mapPoints';
import type { TeamId } from '../../shared/round';
import { daisGroundY } from '../mapWorld';

const R = RULES.tailTag;
const BITS = 48;
interface Bit { p: THREE.Vector3; v: THREE.Vector3; t: number; life: number; s: number; c: THREE.Color }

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
  // 앞발 톡 신호: 팀 고양이마다 바닥 원(테두리 + 차오르는 속)
  const warnTex = softTex('rgba(200,64,47,0.0)', 'rgba(200,64,47,0.55)');
  const paws = ([0, 1] as TeamId[]).map((t) => {
    const f = TEAM_POINTS[t].face;
    const edge = new THREE.Mesh(new THREE.RingGeometry(R.pawR - 0.35, R.pawR, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xc8402f, transparent: true, opacity: 0.8, depthWrite: false }));
    const fill = new THREE.Mesh(new THREE.CircleGeometry(R.pawR, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: warnTex, transparent: true, depthWrite: false }));
    const g = new THREE.Group(); g.add(fill, edge); g.position.set(f.x, daisGroundY(f.x, f.z) + 0.06, f.z); g.visible = false; g.renderOrder = 3;
    scene.add(g);
    return { g, fill, edge, t: -1 };
  });
  // 황금 꼬리 빛기둥
  const pillar = new THREE.Sprite(new THREE.SpriteMaterial({ map: pillarTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pillar.center.set(0.5, 0); pillar.scale.set(2.6, 22, 1);
  pillar.visible = false; pillar.renderOrder = 6; scene.add(pillar);
  // 어지러운 별(구르는 사람 머리 위, 많아야 몇 명)
  const starTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d')!;
    x.translate(32, 32); x.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 11 : 26; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    x.closePath(); x.fillStyle = '#FFC94A'; x.strokeStyle = '#4A2A14'; x.lineWidth = 5; x.lineJoin = 'round'; x.stroke(); x.fill();
    return new THREE.CanvasTexture(cv);
  })();
  const stars = Array.from({ length: 9 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, depthWrite: false })); s.scale.setScalar(0.3); s.visible = false; scene.add(s); return s; });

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
        bits.push({ p: at.clone(), v: new THREE.Vector3(Math.cos(a) * sp, up, Math.sin(a) * sp), t: 0, life: 0.45 + Math.random() * 0.25, s: 0.7 + Math.random() * 0.8, c: new THREE.Color(colors[i % colors.length]) });
      }
      ring(at.clone().setY(at.y - 0.3), 0xfff6e3, ringR, 0.32);
    },
    /** 화면 흔들림(약하게. 실제 카메라에는 rules.camera.shakeMul 이 또 곱해짐) */
    kick(a: number, sec = 0.16) { shakeA = Math.max(shakeA, a); shakeT = Math.max(shakeT, sec); },
    /** 앞발 톡 신호 시작 / 톡(충격 고리) */
    pawWarn(t: TeamId) { paws[t].t = 0; paws[t].g.visible = true; },
    pawHit(t: TeamId) {
      paws[t].t = -1; paws[t].g.visible = false;
      const f = TEAM_POINTS[t].face; ring(new THREE.Vector3(f.x, daisGroundY(f.x, f.z) + 0.1, f.z), 0xffe9c0, R.pawR + 1.5, 0.45);
    },
    /** 매 프레임. gold = 황금 꼬리 자리(없으면 null) · dizzy = 구르는 사람 머리 위 자리들 */
    update(dt: number, gold: THREE.Vector3 | null, dizzy: THREE.Vector3[]) {
      time += dt;
      // 알갱이
      bitMesh.count = 0;
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]; b.t += dt;
        if (b.t >= b.life) { bits.splice(i, 1); continue; }
        b.v.y -= 14 * dt; b.p.addScaledVector(b.v, dt);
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
      for (const p of paws) {
        if (p.t < 0) continue;
        p.t += dt / R.pawWarn;
        const k = Math.min(1, p.t);
        p.fill.scale.setScalar(0.15 + k * 0.85); (p.fill.material as THREE.MeshBasicMaterial).opacity = 0.5 + k * 0.5;
        (p.edge.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.45 * Math.abs(Math.sin(time * 14));
      }
      pillar.visible = !!gold;
      if (gold) { pillar.position.set(gold.x, 0, gold.z); pillar.material.opacity = 0.8 + Math.sin(time * 5) * 0.2; }
      stars.forEach((s, i) => {
        const at = dizzy[Math.floor(i / 3)];
        s.visible = !!at;
        if (at) { const a = time * 7 + (i % 3) * 2.09; s.position.set(at.x + Math.cos(a) * 0.45, at.y + Math.sin(a * 2) * 0.06, at.z + Math.sin(a) * 0.45); }
      });
      // 흔들림
      if (shakeT > 0) { shakeT -= dt; const a = shakeA * Math.max(0, shakeT) / 0.16; shake.set((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * a); }
      else { shake.set(0, 0, 0); shakeA = 0; }
    },
    reset() { bits.length = 0; for (const p of paws) { p.t = -1; p.g.visible = false; } },
  };
}
export type TailFx = ReturnType<typeof createTailFx>;

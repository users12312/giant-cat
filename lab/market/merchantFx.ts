// 상인 손 도구 효과(11-26, merchantTools.ts 가 부름): 물방울(물바가지) · 바닥 물 자국(옅어져 사라짐) · 바람 덩이(부채) · 먼지(빗자루) · 짧은 소리(코드 합성, 사람 목소리 없음).
//  물방울·바람 알갱이·먼지는 인스턴싱 한 번씩 · 물 자국은 매끈한 둥근 얼룩(lab/house/catShatterFx 와 같은 결: 반투명·반질) 최대 RULES …merchant.wet.max 개.
//  물: 바가지에서 0.1초 동안 이어 나오는 가는 물줄기(날아가는 쪽으로 길게 늘인 작은 반투명 방울, 반짝임) → 바닥에 닿으면 바로 사라지며 작은 물 고리 몇 개 + 물 자국.
//  먼지(빗자루·부채 바람이 닿은 바닥): 납작하고 흐린 흙빛 덩이가 낮게 퍼지며 옅어짐(덩이마다 투명도 — aFade).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RULES } from '../../shared/rules';

const WET = RULES.houseMarket.merchant.wet, G = 9.81, MAXD = 120, MAXP = 40, MAXU = 40, RINGS = 8;
interface Drop { p: THREE.Vector3; v: THREE.Vector3; s: number; floor: number; t: number; wait: number }
interface Puff { p: THREE.Vector3; v: THREE.Vector3; s: number; t: number; life: number; c: THREE.Color }
interface Wet { mesh: THREE.Mesh; t: number }

export function createMerchantFx(scene: THREE.Scene, envAt: (x: number, z: number) => THREE.Texture | null, floorAt: (x: number, z: number, y: number) => number) {
  // 물방울: 방울 하나(늘이는 건 행렬로)
  const dGeo = new THREE.IcosahedronGeometry(1, 1);
  const dMat = new THREE.MeshStandardMaterial({ color: 0xeef8fc, roughness: 0.02, metalness: 0, emissive: 0x9cc6d8, emissiveIntensity: 0.22, envMapIntensity: 2.4, transparent: true, opacity: 0.55, depthWrite: false });
  const dIm = new THREE.InstancedMesh(dGeo, dMat, MAXD);
  dIm.count = 0; dIm.visible = false; dIm.frustumCulled = false;
  // 덩이(바람·먼지)
  const pGeo = new THREE.IcosahedronGeometry(1, 1);
  const pMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 1.2, emissive: 0xffffff, emissiveIntensity: 0.08 });
  const pIm = new THREE.InstancedMesh(pGeo, pMat, MAXP);
  pIm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 3), 3);
  pIm.count = 0; pIm.visible = false; pIm.frustumCulled = false;
  // 먼지: 납작한 흙빛 덩이, 덩이마다 옅어짐(aFade 를 셰이더에서 곱함)
  const uGeo = new THREE.IcosahedronGeometry(1, 1);
  const fade = new THREE.InstancedBufferAttribute(new Float32Array(MAXU), 1);
  uGeo.setAttribute('aFade', fade);
  const uMat = new THREE.MeshStandardMaterial({ color: 0xc2ad8c, roughness: 1, metalness: 0, transparent: true, opacity: 0.36, emissive: 0x3a3022, emissiveIntensity: 0.6, depthWrite: false, envMapIntensity: 1 });
  uMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;');
    sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= vFade;');
  };
  const uIm = new THREE.InstancedMesh(uGeo, uMat, MAXU);
  uIm.count = 0; uIm.visible = false; uIm.frustumCulled = false; uIm.renderOrder = 2;
  // 물 고리: 바닥에 닿은 방울 몇 개만 — 얇은 흰 고리가 퍼지며 사라짐(0.28초)
  const rGeo = new THREE.RingGeometry(0.72, 1, 20).rotateX(-Math.PI / 2);
  const rings = Array.from({ length: RINGS }, () => { const r = new THREE.Mesh(rGeo, new THREE.MeshBasicMaterial({ color: 0xf2fbff, transparent: true, opacity: 0, depthWrite: false })); r.visible = false; r.renderOrder = 3; scene.add(r); return { r, t: 0, s: 0 }; });
  scene.add(dIm, pIm, uIm);
  const drops: Drop[] = [], puffs: Puff[] = [], dusts: Puff[] = [], wets: Wet[] = [];
  // 바람 결(부채): 끝이 가는 흰 곡선 그림(만화 바람 줄) — 늘 카메라를 보는 Sprite, 부채에서 고양이 쪽으로 날며 커졌다 옅어짐(한꺼번에 최대 6)
  const arcTex = windArcTexture();
  const arcs: { sp: THREE.Sprite; v: THREE.Vector3; t: number; life: number; s: number }[] = [];
  const arcPool = Array.from({ length: 6 }, () => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: arcTex, transparent: true, depthWrite: false, opacity: 0 })); sp.visible = false; sp.renderOrder = 3; scene.add(sp); return sp; });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  const sound = createToolSfx();

  function env(x: number, z: number) {
    const e = envAt(x, z);
    if (e && dMat.envMap !== e) { dMat.envMap = e; pMat.envMap = e; dMat.needsUpdate = pMat.needsUpdate = true; }
  }

  /** 물 뿌림: from(바가지 입) → to(고양이 쪽 바닥) 로 n 방울이 포물선 · 떨어질 곳에 물 자국 */
  function splash(from: THREE.Vector3, to: THREE.Vector3, n = 90) {
    env(from.x, from.z);
    const d = Math.hypot(to.x - from.x, to.z - from.z) || 1, hx = (to.x - from.x) / d, hz = (to.z - from.z) / d;
    const T = 0.4, sx = -hz, sz = hx;
    for (let i = 0; i < n; i++) { // 0.1초 동안 이어 나오는 물줄기: 먼저 나온 것이 멀리, 옆으로는 좁게(얇은 부채꼴 막)
      if (drops.length >= MAXD) drops.shift();
      const u = i / n, k = 1.05 - u * 0.45 + (Math.random() - 0.5) * 0.18, side = (Math.random() - 0.5) * d / T * 0.28 * (0.5 + u);
      const vh = d / T * k, vy = (to.y - from.y + 0.5 * G * T * T) / T * (0.92 + (Math.random() - 0.5) * 0.16);
      drops.push({ p: from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.02, (Math.random() - 0.5) * 0.03)),
        v: new THREE.Vector3(hx * vh + sx * side, vy, hz * vh + sz * side), s: 0.0035 + Math.random() * Math.random() * 0.007, floor: to.y, t: 0, wait: u * 0.1 });
    }
    for (const [f, k, dl] of [[0.85, 1.0, 0.9], [0.5, 0.55, 0.6]]) {
      const x = from.x + hx * d * f, z = from.z + hz * d * f;
      wet(x, floorAt(x, z, from.y), z, k, T * dl);
    }
    sound.splash();
  }

  function ring(x: number, y: number, z: number) {
    const r = rings.find((x) => !x.r.visible) ?? rings[Math.floor(Math.random() * RINGS)];
    r.r.position.set(x, y + 0.006, z); r.t = 0; r.s = 0.035 + Math.random() * 0.03; r.r.visible = true; r.r.scale.setScalar(0.001);
  }
  /** 바닥 물 자국(delay 초 뒤 번짐 → secs 초 동안 옅어짐) */
  function wet(x: number, y: number, z: number, k: number, delay: number) {
    while (wets.length >= WET.max * 2) drop(wets[0]);
    const R = WET.r * k, parts: THREE.BufferGeometry[] = [blob(R, 26)];
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2, dd = R * (1.05 + Math.random() * 0.45), rr = R * (0.1 + Math.random() * 0.13);
      parts.push(blob(rr, 10).translate(Math.cos(a) * dd, Math.sin(a) * dd, 0));
    }
    const g = mergeGeometries(parts, false)!.rotateX(-Math.PI / 2);
    for (const p of parts) p.dispose();
    const mat = new THREE.MeshStandardMaterial({ color: 0x2f4552, roughness: 0.04, metalness: 0, transparent: true, opacity: 0, depthWrite: false, envMap: envAt(x, z), envMapIntensity: 1.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(x, y + 0.003, z); mesh.rotation.y = Math.random() * Math.PI * 2; mesh.renderOrder = 2;
    mesh.scale.setScalar(0.01);
    scene.add(mesh);
    wets.push({ mesh, t: -delay });
  }
  function drop(w: Wet) { scene.remove(w.mesh); w.mesh.geometry.dispose(); (w.mesh.material as THREE.Material).dispose(); wets.splice(wets.indexOf(w), 1); }

  /** 둥근 덩이 하나(바람 = 크림색 · 먼지 = 흙빛) */
  function puff(p: THREE.Vector3, v: THREE.Vector3, s: number, life: number, c: THREE.Color) {
    env(p.x, p.z);
    if (puffs.length >= MAXP) puffs.shift();
    puffs.push({ p: p.clone(), v: v.clone(), s, t: 0, life, c });
  }
  const AIR = new THREE.Color(0xffffff), DUST = new THREE.Color(0xb9a68a);
  /** 부채 바람 한 번: from(부채) → dir 쪽으로 덩이 몇 개 */
  function gust(from: THREE.Vector3, to: THREE.Vector3) {
    dir.copy(to).sub(from).setY(0).normalize();
    const sx = -dir.z, sz = dir.x;
    const d = Math.min(2.4, Math.hypot(to.x - from.x, to.z - from.z)), drop = (from.y - to.y - 0.1) / 0.32;
    for (let i = 0; i < 2; i++) {
      const sp = arcPool.find((x) => !x.visible) ?? arcs.shift()!.sp;
      const sd = (i - 0.5) * 0.5 + (Math.random() - 0.5) * 0.3, k = d / 0.4 * (0.75 + Math.random() * 0.3);
      sp.position.copy(from).add(new THREE.Vector3(sx * sd * 0.25, 0.05 - i * 0.12, sz * sd * 0.25)); sp.visible = true;
      (sp.material as THREE.SpriteMaterial).rotation = (Math.random() - 0.5) * 0.8 + (Math.random() < 0.5 ? 0 : Math.PI);
      arcs.push({ sp, v: new THREE.Vector3(dir.x * k + sx * sd, -drop * 0.6, dir.z * k + sz * sd), t: 0, life: 0.42, s: 0.22 + Math.random() * 0.08 });
    }
    for (let i = 0; i < 4; i++) { // 부채 앞에서 고양이 쪽으로 빠르게 흐르는 작은 공기 알갱이(줄지어)
      const sp = d / 0.32 * (0.7 + Math.random() * 0.5), sd = (Math.random() - 0.5) * 1.6;
      puff(from.clone().add(new THREE.Vector3(sx * sd * 0.08 + dir.x * i * 0.03, (Math.random() - 0.5) * 0.12, sz * sd * 0.08 + dir.z * i * 0.03)),
        new THREE.Vector3(dir.x * sp + sx * sd, -drop * (0.6 + Math.random() * 0.5), dir.z * sp + sz * sd), 0.011 + Math.random() * 0.01, 0.32 + Math.random() * 0.12, AIR);
    }
    sound.whoosh();
  }
  /** 바람이 닿은 자리: 바닥 먼지가 바깥으로 흩어짐(부채) */
  function dust(p: THREE.Vector3, v: THREE.Vector3, s: number, life: number) {
    env(p.x, p.z);
    if (uMat.envMap !== dMat.envMap) { uMat.envMap = dMat.envMap; uMat.needsUpdate = true; }
    if (dusts.length >= MAXU) dusts.shift();
    dusts.push({ p: p.clone(), v: v.clone(), s, t: 0, life, c: DUST });
  }
  function blowAt(at: THREE.Vector3, d: THREE.Vector3) {
    for (let i = 0; i < 5; i++) {
      const a = Math.atan2(d.z, d.x) + (Math.random() - 0.5) * 1.4, sp = 0.7 + Math.random() * 0.6;
      dust(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.25, 0.015, (Math.random() - 0.5) * 0.25)), new THREE.Vector3(Math.cos(a) * sp, 0.04, Math.sin(a) * sp), 0.05 + Math.random() * 0.03, 0.7 + Math.random() * 0.3);
    }
  }
  /** 빗자루 먼지: 쓸리는 자리(at)에서 dir 쪽으로 낮게 */
  function sweepDust(at: THREE.Vector3, d: THREE.Vector3) {
    const sp = 0.6 + Math.random() * 0.5;
    dust(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.015, (Math.random() - 0.5) * 0.2)),
      new THREE.Vector3(d.x * sp + (Math.random() - 0.5) * 0.25, 0.05 + Math.random() * 0.05, d.z * sp + (Math.random() - 0.5) * 0.25), 0.055 + Math.random() * 0.035, 0.8 + Math.random() * 0.35);
  }

  return {
    splash, gust, blowAt, sweepDust, sound,
    /** 이 자리 바닥(디딜 면) 높이(y 아래 중 가장 높은 곳) */
    floor: floorAt,
    update(dt: number) {
      // 물방울
      let n = 0;
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        if (d.wait > 0) { d.wait -= dt; continue; }
        d.t += dt;
        d.v.y -= G * dt; d.p.addScaledVector(d.v, dt);
        const fl = floorAt(d.p.x, d.p.z, d.p.y);
        if (d.p.y <= Math.max(fl, d.floor - 0.4) || d.t > 0.7) { // 닿으면 바로 사라짐 · 몇 개는 작은 물 고리
          if (d.t <= 0.7 && Math.random() < 0.12) ring(d.p.x, Math.max(fl, d.floor - 0.4), d.p.z);
          drops.splice(i, 1); i--; continue;
        }
        const sp = d.v.length(), st = 2 + Math.min(7, sp * 1.4); // 날아가는 쪽으로 가늘고 길게
        q.setFromUnitVectors(up, dir.copy(d.v).divideScalar(sp || 1));
        m4.compose(d.p, q, sc.set(d.s, d.s * st, d.s));
        dIm.setMatrixAt(n++, m4);
      }
      dIm.count = n; dIm.visible = n > 0; if (n) dIm.instanceMatrix.needsUpdate = true;
      // 덩이
      n = 0;
      for (let i = 0; i < puffs.length; i++) {
        const p = puffs[i];
        p.t += dt;
        if (p.t >= p.life) { puffs.splice(i, 1); i--; continue; }
        const damp = Math.exp(-3.2 * dt);
        p.v.multiplyScalar(damp); p.p.addScaledVector(p.v, dt);
        const fl = floorAt(p.p.x, p.p.z, p.p.y + 0.05) + 0.02;
        if (p.p.y < fl) { p.p.y = fl; p.v.y = Math.abs(p.v.y) * 0.3; }
        const u = p.t / p.life, k = p.s * Math.min(1, p.t / 0.07) * (1 - u * u) * (1 + u * 0.9);
        m4.compose(p.p, q.identity(), sc.set(k, k * 0.8, k));
        pIm.setMatrixAt(n, m4); pIm.setColorAt(n, p.c); n++;
      }
      pIm.count = n; pIm.visible = n > 0;
      // 먼지: 낮게 퍼지며 납작하게 커지고 옅어짐
      let nu = 0;
      for (let i = 0; i < dusts.length; i++) {
        const p = dusts[i];
        p.t += dt;
        if (p.t >= p.life) { dusts.splice(i, 1); i--; continue; }
        p.v.multiplyScalar(Math.exp(-2.6 * dt)); p.p.addScaledVector(p.v, dt);
        const fl = floorAt(p.p.x, p.p.z, p.p.y + 0.05);
        const u = p.t / p.life, k = p.s * (0.55 + u * 1.1);
        p.p.y = Math.max(p.p.y, fl + k * 0.25);
        m4.compose(p.p, q.identity(), sc.set(k, k * 0.42, k));
        uIm.setMatrixAt(nu, m4); fade.setX(nu, Math.min(1, p.t / 0.12) * (1 - u) ** 1.4); nu++;
      }
      uIm.count = nu; uIm.visible = nu > 0;
      if (nu) { uIm.instanceMatrix.needsUpdate = true; fade.needsUpdate = true; }
      for (const r of rings) { // 물 고리
        if (!r.r.visible) continue;
        r.t += dt;
        const u = r.t / 0.28;
        if (u >= 1) { r.r.visible = false; continue; }
        r.r.scale.setScalar(r.s * (0.3 + 0.7 * Math.sqrt(u)));
        (r.r.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - u);
      }
      if (n) { pIm.instanceMatrix.needsUpdate = true; if (pIm.instanceColor) pIm.instanceColor.needsUpdate = true; }
      for (let i = 0; i < arcs.length; i++) { // 바람 결
        const a = arcs[i];
        a.t += dt;
        if (a.t >= a.life) { a.sp.visible = false; arcs.splice(i, 1); i--; continue; }
        a.v.multiplyScalar(Math.exp(-2 * dt)); a.sp.position.addScaledVector(a.v, dt);
        const u = a.t / a.life;
        a.sp.scale.set(a.s * (0.6 + u * 0.9), a.s * 0.5 * (0.6 + u * 0.9), 1);
        (a.sp.material as THREE.SpriteMaterial).opacity = 0.95 * Math.min(1, a.t / 0.06) * (1 - u) ** 1.3;
      }
      // 물 자국: 번짐(0.35초) → 옅어짐
      for (const w of wets.slice()) {
        w.t += dt;
        if (w.t < 0) continue;
        const mm = w.mesh.material as THREE.MeshStandardMaterial;
        w.mesh.scale.setScalar(Math.max(0.01, 1 - (1 - Math.min(1, w.t / 0.35)) ** 3));
        mm.opacity = 0.62 * Math.min(1, w.t / 0.15) * Math.max(0, 1 - Math.max(0, w.t - WET.secs * 0.4) / (WET.secs * 0.6));
        if (w.t > WET.secs) drop(w);
      }
    },
    /** [한 판 더] · 빅캣: 다 치움 */
    clear() { drops.length = 0; puffs.length = 0; dusts.length = 0; uIm.count = 0; uIm.visible = false; for (const r of rings) r.r.visible = false; for (const a of arcs) a.sp.visible = false; arcs.length = 0; for (const w of wets.slice()) drop(w); dIm.count = pIm.count = 0; dIm.visible = pIm.visible = false; },
    info: () => ({ drops: drops.length, puffs: puffs.length + dusts.length, wets: wets.filter((w) => w.t >= 0).length }),
  };
}
export type MerchantFx = ReturnType<typeof createMerchantFx>;

/** 바람 결 그림: 끝이 가는 흰 곡선 두 줄(가운데 굵게, 부드러운 가장자리) */
function windArcTexture() {
  const W = 256, H = 128, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.lineCap = 'round'; g.shadowColor = 'rgba(255,255,255,0.6)'; g.shadowBlur = 6;
  for (const [y0, bend, w0, a0] of [[70, 34, 9, 0.95], [98, 22, 5, 0.75]] as const) {
    const N = 26;
    for (let i = 0; i < N; i++) {
      const u0 = i / N, u1 = (i + 1) / N, x = (u: number) => 18 + u * (W - 36), y = (u: number) => y0 - Math.sin(u * Math.PI) * bend + (u > 0.75 ? (u - 0.75) * 40 : 0);
      g.strokeStyle = `rgba(255,255,255,${a0})`; g.lineWidth = Math.max(0.6, w0 * Math.sin(Math.PI * (u0 + u1) / 2) ** 0.8);
      g.beginPath(); g.moveTo(x(u0), y(u0)); g.lineTo(x(u1), y(u1)); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 매끈한 둥근 얼룩(가장자리 두세 물결만 — catShatterFx 와 같은 모양) */
function blob(R: number, seg: number) {
  const p1 = Math.random() * 6, p2 = Math.random() * 6, a1 = 0.08 + Math.random() * 0.08, a2 = 0.04 + Math.random() * 0.05;
  const sh = new THREE.Shape();
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, r = R * (1 + a1 * Math.sin(2 * a + p1) + a2 * Math.sin(3 * a + p2));
    if (i === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ShapeGeometry(sh, 1);
  g.deleteAttribute('uv');
  return g.toNonIndexed();
}

/** 도구 소리(코드 합성): 물 찰방 · 부채 휙 · 빗자루 사각 — 처음 누르거나 키를 눌러야 남(브라우저 규칙) */
function createToolSfx() {
  let ctx: AudioContext | null = null, out: GainNode | null = null;
  const unlock = () => { if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0.45; out.connect(ctx.destination); } if (ctx.state === 'suspended') void ctx.resume(); };
  addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
  function noise(dur: number, freq: number, qv: number, vol: number, delay = 0, f1 = freq) {
    if (!ctx || !out) return;
    const t = ctx.currentTime + delay, n = Math.ceil(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n) ** 1.5;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.Q.value = qv; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.value = vol;
    s.connect(f).connect(g).connect(out); s.start(t);
  }
  function blip(f0: number, f1: number, dur: number, vol: number, delay: number) {
    if (!ctx || !out) return;
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  return {
    splash() { noise(0.22, 1600, 0.7, 0.16, 0, 700); for (let i = 0; i < 5; i++) blip(900 + Math.random() * 900, 1600 + Math.random() * 900, 0.05, 0.035, 0.32 + i * 0.05 + Math.random() * 0.04); noise(0.18, 2400, 0.9, 0.07, 0.36); },
    whoosh() { noise(0.26, 500, 0.8, 0.2, 0, 1400); },
    swish() { noise(0.2, 3600, 0.9, 0.08, 0, 2200); },
  };
}

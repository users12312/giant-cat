// 깨지는 순간 작은 효과(⑥, catShatter 가 부름): 바닥 둘레로 퍼지는 둥근 먼지 퐁퐁(인스턴싱 1번) + 꽃병 물·화분 흙 자국(납작한 둥근 얼룩, 아빠가 치우면 사라짐).
// 저폴리·툰: 반투명 없이 둥근 덩이가 커졌다 작아지며 사라짐(물 자국만 반투명). 숫자 RULES.houseMission.shatter(puffs·puffLife·maxStains·spill).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RULES } from '../../shared/rules';

const S = RULES.houseMission.shatter;
const MAXP = 72;
const DUST = new THREE.Color(0xf3ebdf), SOIL = new THREE.Color(0x6b5240);

interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; s: number; t: number; life: number }
interface Stain { id: string; mesh: THREE.Mesh; t: number; grow: number }

export function createShatterFx(scene: THREE.Scene, envAt: (x: number, z: number) => THREE.Texture | null) {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 1.25 });
  const im = new THREE.InstancedMesh(geo, mat, MAXP);
  im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 3), 3);
  im.count = 0; im.visible = false; im.frustumCulled = false;
  scene.add(im);
  const puffs: Puff[] = [], cols: THREE.Color[] = [];
  const stains: Stain[] = [];
  let warm = false; // 셰이더 미리 만드는 동안 먼지 인스턴싱을 켜 둠(바닥 밑)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();

  function puff(p: Puff, c: THREE.Color) {
    if (puffs.length >= MAXP) { puffs.shift(); cols.shift(); }
    puffs.push(p); cols.push(c);
  }

  /** 깨진 자리(x, y = 바닥 높이, z) · r = 조각이 흩어진 반지름 · spill = 물·흙 자국 · (vx, vz) = 떨어지던 쪽 */
  function burst(id: string, x: number, y: number, z: number, r: number, spill: 'water' | 'soil' | undefined, vx: number, vz: number) {
    const env = envAt(x, z);
    if (env && mat.envMap !== env) { mat.envMap = env; mat.needsUpdate = true; }
    const n = S.puffs, k = THREE.MathUtils.clamp(r / 0.06, 0.7, 1.6), a0 = Math.random() * Math.PI * 2;
    for (let i = 0; i < n; i++) { // 바닥 둘레 고리: 바깥으로 퍼지며 느려짐
      const a = a0 + (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.5, sp = (0.55 + Math.random() * 0.35) * k;
      puff({ x: x + Math.cos(a) * r * 0.35, y: y + 0.008 * k, z: z + Math.sin(a) * r * 0.35, vx: Math.cos(a) * sp, vy: 0.05 + Math.random() * 0.12, vz: Math.sin(a) * sp,
        s: (0.009 + Math.random() * 0.006) * k, t: 0, life: S.puffLife * (0.75 + Math.random() * 0.45) }, spill === 'soil' && i % 2 ? SOIL : DUST);
    }
    for (let i = 0; i < 3; i++) { // 가운데 위로 살짝 피어오름
      const a = Math.random() * Math.PI * 2;
      puff({ x: x + Math.cos(a) * r * 0.15, y: y + 0.015 * k, z: z + Math.sin(a) * r * 0.15, vx: Math.cos(a) * 0.12, vy: 0.3 + Math.random() * 0.15, vz: Math.sin(a) * 0.12,
        s: (0.011 + Math.random() * 0.004) * k, t: 0, life: S.puffLife * 1.1 }, spill === 'soil' ? SOIL : DUST);
    }
    if (spill) stain(id, x + vx * 0.02, z + vz * 0.02, spill, k);
  }

  /** 물·흙 자국: 매끈한 둥근 얼룩(몇 개 겹친 원) — 흙은 작은 흙덩이도 몇 개 */
  function stain(id: string, x: number, z: number, kind: 'water' | 'soil', k: number) {
    clear(id);
    while (stains.length >= S.maxStains) drop(stains[0]);
    const R = (kind === 'water' ? 0.075 : 0.055) * k, parts: THREE.BufferGeometry[] = [];
    parts.push(blob(R, 28));
    const m = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < m; i++) { // 둘레 작은 방울·흩뿌림
      const a = Math.random() * Math.PI * 2, d = R * (1.05 + Math.random() * 0.5), rr = R * (0.12 + Math.random() * 0.16);
      parts.push(blob(rr, 12).translate(Math.cos(a) * d, Math.sin(a) * d, 0));
    }
    const flat = mergeGeometries(parts, false)!.rotateX(-Math.PI / 2);
    for (const p of parts) p.dispose();
    let g = flat;
    if (kind === 'soil') { // 흙덩이: 납작한 저폴리 돌멩이 몇 개(같은 색, 한 몸으로)
      const lumps: THREE.BufferGeometry[] = [flat];
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2, d = R * Math.random() * 1.2, s = R * (0.1 + Math.random() * 0.12);
        lumps.push(new THREE.IcosahedronGeometry(1, 0).deleteAttribute('uv').scale(s, s * 0.55, s * (0.8 + Math.random() * 0.4)).rotateY(Math.random() * 3).translate(Math.cos(a) * d, s * 0.35, Math.sin(a) * d));
      }
      for (const l of lumps) if (l.getAttribute('uv')) l.deleteAttribute('uv');
      g = mergeGeometries(lumps.map((l) => l.index ? l.toNonIndexed() : l), false)!;
      for (const l of lumps) l.dispose();
    }
    const mesh = new THREE.Mesh(g, stainMat(kind, envAt(x, z)));
    mesh.position.set(x, 0.0025, z); mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(0.01); mesh.receiveShadow = true;
    if (kind === 'water') mesh.renderOrder = 2;
    scene.add(mesh);
    stains.push({ id, mesh, t: 0, grow: kind === 'water' ? 0.7 : 0.22 });
  }

  function drop(s: Stain) {
    scene.remove(s.mesh); s.mesh.geometry.dispose(); (s.mesh.material as THREE.Material).dispose();
    stains.splice(stains.indexOf(s), 1);
  }
  function clear(id: string) { for (const s of stains.filter((x) => x.id === id)) drop(s); }

  return {
    burst, clear,
    /** 셰이더 미리 만들기용(catShatter warm): 자국 재질 둘과 같은 설정의 아주 작은 메쉬 + 먼지 인스턴싱을 잠깐 켬 */
    warmMeshes(tri: THREE.BufferGeometry, env: THREE.Texture | null) {
      if (env) { mat.envMap = env; mat.needsUpdate = true; } // 깨질 때도 빛 탐침을 입으니 같은 셰이더로
      im.count = 1; im.visible = true; im.setMatrixAt(0, m4.makeTranslation(0, -2, 0)); im.instanceMatrix.needsUpdate = true; warm = true;
      return [stainMat('water', env), stainMat('soil', env)].map((m) => new THREE.Mesh(tri, m));
    },
    step(dt: number) {
      for (const s of stains) if (s.t < s.grow) { s.t = Math.min(s.grow, s.t + dt); const u = s.t / s.grow; s.mesh.scale.setScalar(Math.max(0.01, 1 - (1 - u) ** 3)); }
      if (warm && !puffs.length) return;
      if (!puffs.length) { if (im.visible) { im.visible = false; im.count = 0; } return; }
      let n = 0;
      for (let i = 0; i < puffs.length; i++) {
        const p = puffs[i];
        p.t += dt;
        if (p.t >= p.life) { puffs.splice(i, 1); cols.splice(i, 1); i--; continue; }
        const damp = Math.exp(-7 * dt);
        p.vx *= damp; p.vz *= damp; p.vy *= Math.exp(-4 * dt);
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const u = p.t / p.life, grow = Math.min(1, p.t / 0.06), k = p.s * grow * (1 - u * u) * (1 + u * 0.6); // 퐁 커졌다 → 부풀며 작아져 사라짐
        m4.compose(v.set(p.x, p.y + k * 0.6, p.z), q.identity(), sc.set(k, k * 0.82, k));
        im.setMatrixAt(n, m4); im.setColorAt(n, cols[i]); n++;
      }
      im.count = n; im.visible = n > 0;
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    },
    warmDone() { warm = false; },
    info: () => ({ stains: stains.length, puffs: puffs.length }),
  };
}

function stainMat(kind: 'water' | 'soil', env: THREE.Texture | null) {
  return kind === 'water'
    ? new THREE.MeshStandardMaterial({ color: 0x4a6a80, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.5, depthWrite: false, envMap: env, envMapIntensity: 1.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    : new THREE.MeshStandardMaterial({ color: 0x4a3628, roughness: 1, metalness: 0, envMap: env, envMapIntensity: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

/** 매끈한 둥근 얼룩(가장자리를 두세 물결로만 흔듦 — 들쭉날쭉하면 싸 보임) */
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

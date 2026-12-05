// 깨지는 모습(⑥): 작은 깨지는 물건(머그·컵·접시·그릇·꽃병·화분)이 세게 부딪히면 미리 나눈 조각으로 바꿔 튀게 하고, 멈추면 한 덩어리로 굳힘.
// 조각 = 원래 모델을 코드로 곧게 자른 것(catShatterCut: 보로노이 칸, 재질은 꼭짓점 색 하나, 잘린 가장자리 두께 띠 — 유약 바른 도자기는 크림 속살).
//  물건마다 한 번 잘라 두고(첫 깨짐 때) 와르르 때는 작은 조각부터 가까운 것에 합쳐 수를 줄임.
// 물리는 잠깐만(멈추거나 life 초 뒤 굳힘), 동시에 튀는 조각 전체 상한 maxLive. 숫자 RULES.houseMission.shatter. 먼지·물·흙 자국은 catShatterFx.ts.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RULES } from '../../shared/rules';
import type { ItemModel } from './catItems';
import { cutModel } from './catShatterCut';
import { createShatterFx } from './catShatterFx';

const S = RULES.houseMission.shatter;

interface Piece { geo: THREE.BufferGeometry; c: THREE.Vector3; half: THREE.Vector3 }
interface Prepared { pieces: Map<number, Piece[]>; raw: { geo: THREE.BufferGeometry; c: THREE.Vector3; tris: number }[]; rough: number }
interface Break { id: string; t: number; mat: THREE.MeshStandardMaterial; live: { body: CANNON.Body; mesh: THREE.Mesh }[]; rubble: THREE.Mesh | null }

export interface ShatterCtx {
  w: CANNON.World; scene: THREE.Scene; mat: CANNON.Material; group: number; mask: number;
  envAt(x: number, z: number): THREE.Texture | null;
}

export function createShatter(o: ShatterCtx) {
  const prep = new WeakMap<ItemModel, Prepared>();
  const breaks: Break[] = [];
  const fx = createShatterFx(o.scene, o.envAt);
  const tq = new THREE.Quaternion(), tv = new THREE.Vector3();
  let liveN = 0;
  const cost = { spawn: 0, settle: 0, step: 0 }; // 시험용: 한 번에 걸린 가장 긴 시간(ms)

  /** 물건 하나를 한 번만 잘라 둠(물건마다 캐시 — 같은 모양 컵 넷도 금이 제각각) */
  function prepare(model: ItemModel): Prepared {
    let p = prep.get(model);
    if (p) return p;
    const cut = cutModel(model.obj, S.pieces, S.rim);
    const raw = cut.pieces.map((geo) => {
      geo.computeBoundingBox();
      return { geo, c: geo.boundingBox!.getCenter(new THREE.Vector3()), tris: geo.getAttribute('position').count / 3 };
    });
    p = { pieces: new Map(), raw, rough: cut.rough };
    prep.set(model, p);
    return p;
  }

  /** n 조각으로(작은 것부터 가장 가까운 조각에 합침) — 가운데로 옮긴 모양 + 자리 + 물리 상자 반 크기 */
  function piecesOf(pr: Prepared, n: number): Piece[] {
    n = Math.max(1, Math.min(n, pr.raw.length));
    const hit = pr.pieces.get(n);
    if (hit) return hit;
    let list = pr.raw.map((r) => ({ geos: [r.geo], c: r.c.clone(), tris: r.tris }));
    while (list.length > n) {
      list.sort((a, b) => a.tris - b.tris);
      const s = list.shift()!;
      let best = list[0], bd = 1e9;
      for (const x of list) { const d = x.c.distanceToSquared(s.c); if (d < bd) { bd = d; best = x; } }
      best.c.multiplyScalar(best.tris).addScaledVector(s.c, s.tris).divideScalar(best.tris + s.tris);
      best.geos.push(...s.geos); best.tris += s.tris;
    }
    const out = list.map((x) => {
      const geo = x.geos.length > 1 ? mergeGeometries(x.geos, false)! : x.geos[0].clone();
      geo.computeBoundingBox();
      const c = geo.boundingBox!.getCenter(new THREE.Vector3()), half = geo.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(0.5);
      geo.translate(-c.x, -c.y, -c.z); geo.computeBoundingSphere();
      return { geo, c, half };
    });
    pr.pieces.set(n, out);
    return out;
  }

  /** 오래된 것부터 굳혀 튀는 조각을 room 개 비움 */
  function makeRoom(room: number) {
    for (const b of breaks) { if (liveN + room <= S.maxLive) break; if (b.live.length) settle(b); }
  }

  /** 깬다: p·q = 물건 몸 자리·방향, v = 부딪히기 전 빠르기, low = 몸 아래 끝 높이, awake = 이미 움직이는 작은 몸 수(와르르면 조각을 줄임) */
  function spawn(id: string, model: ItemModel, p: CANNON.Vec3, q: CANNON.Quaternion, v: CANNON.Vec3, low: number, awake: number) {
    const t0 = performance.now();
    try { return spawnNow(id, model, p, q, v, low, awake); } finally { cost.spawn = Math.max(cost.spawn, performance.now() - t0); }
  }
  function spawnNow(id: string, model: ItemModel, p: CANNON.Vec3, q: CANNON.Quaternion, v: CANNON.Vec3, low: number, awake: number) {
    const pr = prepare(model);
    if (!pr.raw.length) return false;
    clear(id);
    const want = Math.max(S.min, Math.min(S.pieces, RULES.houseMission.maxAwake - 4 - awake));
    makeRoom(want);
    const n = Math.max(S.min, Math.min(want, S.maxLive - liveN));
    const env = o.envAt(p.x, p.z);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: pr.rough, metalness: 0, side: THREE.DoubleSide, envMap: env, envMapIntensity: 1 });
    const b: Break = { id, t: 0, mat, live: [], rubble: null };
    tq.set(q.x, q.y, q.z, q.w);
    const sp = Math.hypot(v.x, v.z);
    for (const pc of piecesOf(pr, n)) {
      const off = tv.copy(pc.c).applyQuaternion(tq);
      const mesh = new THREE.Mesh(pc.geo, mat);
      mesh.receiveShadow = true;
      const h = pc.half, vol = Math.max(1e-6, h.x * h.y * h.z);
      const body = new CANNON.Body({ mass: THREE.MathUtils.clamp(vol * 900, 0.008, 0.08), material: o.mat, collisionFilterGroup: o.group, collisionFilterMask: o.mask,
        linearDamping: 0.12, angularDamping: 0.35, allowSleep: true, sleepSpeedLimit: 0.1, sleepTimeLimit: 0.3 });
      body.addShape(new CANNON.Box(new CANNON.Vec3(Math.max(0.003, h.x * 0.85), Math.max(0.003, h.y * 0.85), Math.max(0.003, h.z * 0.85))));
      body.position.set(p.x + off.x, Math.max(p.y + off.y, low + 0.004), p.z + off.z);
      body.quaternion.copy(q);
      // 바깥(물건 가운데에서 조각 쪽)으로 퍼지고 위로 튐 + 오던 쪽으로 조금 · 작은 조각일수록 더 멀리
      const ox = off.x, oz = off.z, ol = Math.hypot(ox, oz) || 1, a = Math.random() * Math.PI * 2;
      const k = S.kick * (0.7 + Math.random() * 0.6) * THREE.MathUtils.clamp(0.03 / Math.max(h.x, h.y, h.z, 0.01), 0.7, 1.4);
      const dx = ol > 1e-3 ? ox / ol : Math.cos(a), dz = ol > 1e-3 ? oz / ol : Math.sin(a);
      body.velocity.set(dx * k + v.x * 0.22 + (Math.random() - 0.5) * 0.25, S.up[0] + Math.random() * (S.up[1] - S.up[0]) + Math.min(0.3, sp * 0.05), dz * k + v.z * 0.22 + (Math.random() - 0.5) * 0.25);
      body.angularVelocity.set((Math.random() - 0.5) * S.spin * 2, (Math.random() - 0.5) * S.spin * 2, (Math.random() - 0.5) * S.spin * 2);
      o.w.addBody(body); o.scene.add(mesh);
      b.live.push({ body, mesh });
      sync(body, mesh);
    }
    liveN += b.live.length;
    breaks.push(b);
    const r = Math.max(...piecesOf(pr, n).map((x) => Math.hypot(x.c.x, x.c.z) + Math.max(x.half.x, x.half.z)), 0.04);
    fx.burst(id, p.x, Math.max(0.006, low + 0.006), p.z, r, low < 0.08 ? S.spill[id] ?? S.spill[id.replace(/\d+$/, '')] : undefined, v.x, v.z);
    return true;
  }

  function sync(body: CANNON.Body, mesh: THREE.Mesh) {
    mesh.position.set(body.position.x, body.position.y, body.position.z);
    mesh.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
  }

  /** 멈춘(또는 시간이 다 된) 조각을 한 덩어리로: 물리 몸을 빼고 그리기 1번 */
  function settle(b: Break) {
    const t0 = performance.now();
    const geos = b.live.map((s) => { s.mesh.updateMatrixWorld(); return s.mesh.geometry.clone().applyMatrix4(s.mesh.matrixWorld); });
    const g = mergeGeometries(geos, false);
    for (const x of geos) x.dispose();
    for (const s of b.live) { o.w.removeBody(s.body); o.scene.remove(s.mesh); } // 모양은 물건 캐시 것(지우지 않음)
    liveN -= b.live.length; b.live = [];
    if (!g) return;
    g.computeBoundingSphere();
    b.rubble = new THREE.Mesh(g, b.mat);
    b.rubble.receiveShadow = true;
    o.scene.add(b.rubble);
    cost.settle = Math.max(cost.settle, performance.now() - t0);
  }

  /** 치움(아빠가 주워 감·새 판): 조각·덩어리·자국 */
  function clear(id: string) {
    const i = breaks.findIndex((b) => b.id === id);
    fx.clear(id);
    if (i < 0) return;
    const b = breaks[i];
    for (const s of b.live) { o.w.removeBody(s.body); o.scene.remove(s.mesh); }
    liveN -= b.live.length;
    if (b.rubble) { o.scene.remove(b.rubble); b.rubble.geometry.dispose(); }
    b.mat.dispose();
    breaks.splice(i, 1);
  }

  /** 미리 준비(첫 깨짐 순간 멈칫 없게): 쉴 때 물건을 하나씩 잘라 두고, 조각·자국·먼지 그림 방식(셰이더)을 바닥 밑에서 한 번 그려 둠 */
  let warmN = 0, warmG: THREE.Group | null = null;
  function warm(models: ItemModel[]) {
    const idle = (f: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 1500 }) : setTimeout(f, 60));
    const q = [...models];
    const tick = () => { const m = q.shift(); if (!m) return; piecesOf(prepare(m), S.pieces); idle(tick); };
    idle(tick);
    const env = o.envAt(0, 0), tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.001, 0, 0, 0, 0, 0.001], 3));
    tri.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    tri.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
    warmG = new THREE.Group();
    warmG.add(new THREE.Mesh(tri, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, side: THREE.DoubleSide, envMap: env })), ...fx.warmMeshes(tri, env));
    warmG.position.y = -2;
    warmG.traverse((m) => { m.frustumCulled = false; m.receiveShadow = true; }); // 그림자 받기도 셰이더가 다름
    (warmG.children[0] as THREE.Mesh).onBeforeRender = (r) => { if (!r.getRenderTarget()) warmN++; }; // 화면에 실제로 몇 번 그려졌나(빛 탐침 같은 딴 그리기는 빼고 — 셰이더가 다름)
    o.scene.add(warmG);
  }

  return {
    spawn, clear, warm,
    /** 큰 착지 먼지(와르르 — catChainFx): 깨짐과 같은 둥근 먼지만(자국 없음) */
    dust: (x: number, y: number, z: number, r: number) => fx.burst('', x, y, z, r, undefined, 0, 0),
    step(dt: number) {
      if (warmG && warmN >= 3) { fx.warmDone(); o.scene.remove(warmG); warmG = null; } // 재질은 지우지 않음(지우면 셰이더도 같이 버려짐)
      for (const b of breaks) {
        if (!b.live.length) continue;
        b.t += dt;
        let still = true;
        for (const s of b.live) { sync(s.body, s.mesh); if (s.body.sleepState !== CANNON.Body.SLEEPING) still = false; }
        if (still || b.t > S.life) settle(b);
      }
      fx.step(dt);
    },
    /** 시험용: 튀는 조각 수 · 굳은 덩어리 수 · 자국 수 · 먼지 수 */
    info: () => ({ cost: { spawn: +cost.spawn.toFixed(1), settle: +cost.settle.toFixed(1) }, live: liveN, rubble: breaks.filter((b) => b.rubble).length, ...fx.info() }),
  };
}
export type Shatter = ReturnType<typeof createShatter>;

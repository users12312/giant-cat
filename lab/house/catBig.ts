// 큰 물건(catBigItems.ts BIG) 물리·막힘·깨짐 — catPhysics.ts 가 물건 하나처럼 다루고, 큰 물건만의 일은 여기로 넘긴다.
//  · 몸 = 상자 여럿(cannon) · 무게중심 = 몸 원점(com) · 고양이 막힘·올라설 면(HouseWorld solids)은 몸을 따라 움직임(움직이는 중엔 비움, 멈추면 다시 —
//    고양이 몸과 겹치면 그 상자는 고양이가 비킬 때까지 비워 둠 = 쓰러진 가구에 갇히지 않음). 누운 긴 상자는 chunk m 씩 나눠 대각선으로 누워도 빈 곳을 막지 않음
//  · 칠 때(tip): 받침 가장자리를 축으로 '넘어가는 데 꼭 필요한 돌림 빠르기'의 rock 배(흔들리고 제자리) / tip 배(넘어감). hits 번째에 넘어감.
//    넘어갈 쪽 = 친 쪽, 벽·큰 가구에 막혔으면 옆·앞(고양이 쪽은 덜). 큰 물건 몸은 고양이 물리 몸과 늘 안 부딪힘(키네마틱 몸에 끼면 튕겨 날아감)
//  · 화면(TV·노트북)은 세게 부딪히면 미리 쪼갠 유리 조각으로: 몇 개는 떨어지고 나머지는 금 간 채 붙어 있음
//  · 냉장고 문(door) = 경첩으로 열림(용수철) · 로봇청소기(robot) = 깨면 한동안 돌아다님(올라타면 같이 감)
// 숫자 shared/rules/houseMission.ts big·items(hits)
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RULES } from '../../shared/rules';
import { HR } from '../../shared/houseScale';
import type { HouseWorld, Solid } from '../../shared/houseWorld';
import { BigSpec, BigPart } from './catBigItems';
import { bakedGeometry, ItemMat } from './catItems';

const BR = RULES.houseMission.big, IT = RULES.houseMission.items, FAR = 1e4, D2R = Math.PI / 180;

interface PartState { p: BigPart; c: THREE.Vector3; he: THREE.Vector3; chunks: Solid[] }
export interface BigState {
  spec: BigSpec; parts: PartState[]; own: Set<Solid>;
  inner: THREE.Group; screen: THREE.Object3D | null; shardSrc: THREE.Mesh[]; kept: THREE.Mesh | null; loose: { body: CANNON.Body; mesh: THREE.Mesh }[];
  dbg?: string[]; rubble?: THREE.Mesh | null; hits: number; cracked: boolean; tipping: number; dirty: boolean; scored: boolean; slide: { t: number; x: number; z: number } | null; last?: number[]; // 마지막으로 넘긴 쪽(시험용)
  door: { a: number; v: number; open: boolean } | null;
  robot: { t: number; yaw: number; stuck: number; lx: number; lz: number; dx: number; dz: number } | null;
}
/** catPhysics 의 물건 중 큰 물건이 쓰는 부분 */
export interface BigItem { id: string; body: CANNON.Body; mesh: THREE.Object3D; pos: THREE.Vector3; r: number; h: number; home: CANNON.Vec3; homeQ: CANNON.Quaternion; locked: boolean; toppled: boolean; fell: boolean; big?: BigState }

export interface BigCtx {
  w: CANNON.World; scene: THREE.Scene; world: HouseWorld; props: THREE.Object3D; staticMat: CANNON.Material; wallMat: CANNON.Material; shardMat: CANNON.Material;
  groups: { item: number; stat: number; cat: number; shard: number };
  cat(): { x: number; y: number; z: number }; // 고양이 발 자리(물리 setCat 이 받은 것)
  onImpact(mat: ItemMat | 'shatter', v: number, at: THREE.Vector3): void;
  onEvent(kind: 'topple' | 'break', id: string, at: THREE.Vector3): void;
  screenMat?: THREE.Material; // 노트북 화면(구운 방의 켜진 문서 그림)을 그대로
  envAt(x: number, z: number): THREE.Texture | null; // 그 자리 빛 탐침(인스턴싱 재질용)
}

/** 깨진 조각이 다 멈추면 한 덩어리(그리기 1번)로 합치고 물리 몸을 뺌 — 와르르 뒤 그리기 호출이 조각 수만큼 늘지 않게. 합쳤으면 그 덩어리 */
export function settleShards(list: { body: CANNON.Body; mesh: THREE.Mesh }[], w: CANNON.World, scene: THREE.Scene) {
  if (list.length < 2 || list.some((s) => s.body.sleepState !== CANNON.Body.SLEEPING)) return null;
  // 재질·꼭짓점 정보가 같은 조각끼리 한 덩어리(다육이 화분 = 무늬 없는 화분 + 꼭짓점 색 잎처럼 섞이면 둘로) — 둘째부터는 첫 덩어리의 자식
  const groups = new Map<string, typeof list>();
  for (const s of list) { const k = (s.mesh.material as THREE.Material).name + '|' + Object.keys(s.mesh.geometry.attributes).sort().join(','); groups.set(k, [...(groups.get(k) ?? []), s]); }
  let m: THREE.Mesh | null = null;
  for (const part of groups.values()) {
    const geos = part.map((s) => { s.mesh.updateMatrixWorld(); return s.mesh.geometry.clone().applyMatrix4(s.mesh.matrixWorld); });
    const g = mergeGeometries(geos, false);
    for (const x of geos) x.dispose();
    if (!g) return null;
    const mm = new THREE.Mesh(g, part[0].mesh.material);
    mm.receiveShadow = true;
    if (m) m.add(mm); else { m = mm; scene.add(mm); }
  }
  const keep = new Set<THREE.Material>(); m!.traverse((o) => keep.add((o as THREE.Mesh).material as THREE.Material));
  for (const s of list) { w.removeBody(s.body); scene.remove(s.mesh); s.mesh.geometry.dispose(); if (!keep.has(s.mesh.material as THREE.Material)) (s.mesh.material as THREE.Material).dispose(); }
  return m;
}

export function createBig(o: BigCtx) {
  const bodies = new WeakSet<CANNON.Body>();
  const tq = new THREE.Quaternion(), tv = new THREE.Vector3(), tv2 = new THREE.Vector3();
  const G = o.groups, ALL = G.item | G.stat | G.shard; // 큰 물건은 고양이 몸(키네마틱)과 안 부딪힘: 고양이는 막힘 상자로 막히고, 미는 것은 앞발(push)만 — 키네마틱 몸에 끼면 튕겨 날아감

  // 같은 모델 여럿(의자 넷)은 인스턴싱: 재질마다 InstancedMesh 하나(그리기 8 → 2), 물건 몸은 빈 묶음(대리)이고 걸음마다 flush 로 행렬을 씀
  const inst = new Map<string, { meshes: THREE.InstancedMesh[]; items: { g: THREE.Object3D; com: THREE.Vector3 }[] }>();
  const im = new THREE.Matrix4(), it2 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), zero = new THREE.Vector3(0, 0, 0);
  function instanced(spec: BigSpec, group: THREE.Object3D, count: number) {
    let r = inst.get(spec.model);
    if (!r) {
      const rr = { meshes: [] as THREE.InstancedMesh[], items: [] as { g: THREE.Object3D; com: THREE.Vector3 }[] };
      o.props.getObjectByName('p_' + spec.model)?.traverse((m) => {
        const src = m as THREE.Mesh; if (!src.isMesh) return;
        const mat = (src.material as THREE.MeshStandardMaterial).clone(), env = o.envAt(spec.at[0], spec.at[1]);
        if (env) { mat.envMap = env; mat.envMapIntensity = 1; }
        const mesh = new THREE.InstancedMesh(bakedGeometry(src), mat, count);
        mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false;
        o.scene.add(mesh); rr.meshes.push(mesh);
      });
      inst.set(spec.model, rr);
      r = rr;
    }
    r.items.push({ g: group, com: new THREE.Vector3(...spec.com) });
  }
  /** 인스턴싱 행렬 쓰기(물리 걸음 끝마다) */
  function flush() {
    for (const r of inst.values()) {
      r.items.forEach((x, i) => {
        im.compose(x.g.position, x.g.quaternion, x.g.visible ? one : zero).multiply(it2.makeTranslation(-x.com.x, -x.com.y, -x.com.z));
        for (const m of r.meshes) m.setMatrixAt(i, im);
      });
      for (const m of r.meshes) m.instanceMatrix.needsUpdate = true;
    }
  }

  /** 모델(p_<model> + 덧붙임 + 화면) → 몸 원점(무게중심)에 맞춘 묶음 */
  function model(spec: BigSpec) {
    const group = new THREE.Group(), inner = new THREE.Group();
    inner.position.set(-spec.com[0], -spec.com[1], -spec.com[2]);
    group.add(inner);
    if (spec.inst) { instanced(spec, group, spec.inst); return { group, inner, screen: null, shardSrc: [] as THREE.Mesh[] }; }
    let screen: THREE.Object3D | null = null;
    for (const n of [spec.model, ...(spec.extra ?? []), ...(spec.screen ? [spec.screen] : [])]) {
      const src = o.props.getObjectByName('p_' + n);
      if (!src) { console.warn('[house] 큰 물건 모델 없음', n); continue; }
      const c = src.clone(true);
      c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.scale.set(1, 1, 1);
      c.traverse((m) => {
        const mm = m as THREE.Mesh; if (!mm.isMesh) return;
        mm.castShadow = false; mm.receiveShadow = true; // 해 그림자는 고양이만
        if (n === 'laptop_screen' && o.screenMat) mm.material = o.screenMat;
      });
      inner.add(c);
      if (n === spec.screen) screen = c;
    }
    for (const n of spec.fixed ?? []) { // 움직이지 않는 부분(냉장실 속): 원점 자리에 그대로
      const src = o.props.getObjectByName('p_' + n); if (!src) continue;
      const c = src.clone(true);
      c.position.set(spec.at[0], spec.y ?? 0, spec.at[1]); c.rotation.set(0, spec.at[2] * D2R, 0);
      c.traverse((m) => { const mm = m as THREE.Mesh; if (mm.isMesh) { mm.material = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xf2f2f2 }); mm.receiveShadow = true; } }); // 불 켜진 냉장실
      o.scene.add(c);
    }
    const shardSrc: THREE.Mesh[] = [];
    for (let i = 0; spec.screen; i++) {
      const s = o.props.getObjectByName(`p_${spec.model}_s${i}`); if (!s) break;
      s.traverse((m) => { if ((m as THREE.Mesh).isMesh) shardSrc.push(m as THREE.Mesh); });
    }
    return { group, inner, screen, shardSrc };
  }

  /** 몸 만들기 + 막힘 상자 자리 잡기 */
  function make(spec: BigSpec) {
    // cannon 마찰은 닿은 점마다 μ·m·g 라 다리 많은 가구는 바닥에 붙어 버림 → 물건마다 재질을 따로 두고 닿는 점 수로 나눔(벽에 닿아 있어도 안 붙잡힘)
    const minY = Math.min(...spec.parts.map((p) => p.y0));
    const touch = spec.parts.filter((p) => p.y0 <= minY + 0.02).reduce((n, p) => n + (p.round ? 12 : 4), 0);
    const mat = new CANNON.Material('big:' + spec.id);
    o.w.addContactMaterial(new CANNON.ContactMaterial(mat, o.staticMat, { friction: (spec.kind === 'slide' ? BR.slideFric : BR.fric) / Math.max(1, touch), restitution: 0.05 }));
    o.w.addContactMaterial(new CANNON.ContactMaterial(mat, o.wallMat, { friction: 0, restitution: 0.05 })); // 벽에 기대 넘어갈 때 붙잡히지 않게
    const body = new CANNON.Body({
      mass: spec.mass, material: mat, collisionFilterGroup: G.item, collisionFilterMask: ALL,
      linearDamping: 0.05, angularDamping: 0.12, allowSleep: true, sleepSpeedLimit: 0.12, sleepTimeLimit: 0.6, // 누운 스탠드가 끝없이 흔들리지 않게 조금 일찍 잠
    });
    const com = new THREE.Vector3(...spec.com);
    const parts: PartState[] = [];
    for (const p of spec.parts) {
      const he = new THREE.Vector3((p.x1 - p.x0) / 2, (p.y1 - p.y0) / 2, (p.z1 - p.z0) / 2);
      const c = new THREE.Vector3((p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2, (p.z0 + p.z1) / 2).sub(com);
      body.addShape(p.round ? new CANNON.Cylinder(he.x, he.x, he.y * 2, 12) : new CANNON.Box(new CANNON.Vec3(he.x, he.y, he.z)), new CANNON.Vec3(c.x, c.y, c.z));
      const n = p.ghost ? 0 : Math.max(1, Math.ceil(Math.max(he.x, he.y, he.z) * 2 / BR.chunk));
      const chunks: Solid[] = [];
      for (let i = 0; i < n; i++) { const s: Solid = { name: 'big:' + spec.id, x0: FAR, x1: FAR, z0: FAR, z1: FAR, y0: 0, y1: 0, round: p.round }; chunks.push(s); o.world.solids.push(s); }
      parts.push({ p, c, he, chunks });
    }
    if (spec.kind === 'door') { body.type = CANNON.Body.KINEMATIC; body.mass = 0; body.updateMassProperties(); }
    const yaw = spec.at[2] * D2R;
    body.quaternion.setFromEuler(0, yaw, 0);
    tv.copy(com).applyAxisAngle(tv2.set(0, 1, 0), yaw);
    body.position.set(spec.at[0] + tv.x, (spec.y ?? 0) + com.y + 0.0005, spec.at[1] + tv.z);
    o.w.addBody(body); body.sleep();
    bodies.add(body);
    const m = model(spec);
    const own = new Set(parts.flatMap((p) => p.chunks));
    const state: BigState = {
      spec, parts, own, inner: m.inner, screen: m.screen, shardSrc: m.shardSrc, kept: null, loose: [], hits: 0, cracked: false, tipping: 0, dirty: true, scored: false, slide: null,
      door: spec.kind === 'door' ? { a: 0, v: 0, open: false } : null,
      robot: spec.kind === 'robot' ? { t: 0, yaw: 0, stuck: 0, lx: 0, lz: 0, dx: 0, dz: 0 } : null,
    };
    return { body, mesh: m.group, state };
  }

  // ---------- 막힘 상자 ----------
  const up = new THREE.Vector3(0, 1, 0), ax = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  function far(s: Solid) { s.x0 = s.x1 = s.z0 = s.z1 = FAR; s.y0 = s.y1 = 0; }
  /** 고양이 몸(넉넉한 상자)과 겹치나 — 위에 올라서 있으면 겹친 것 아님 */
  function catIn(s: Solid) {
    const c = o.cat(), R = HR.move.half + HR.move.radius;
    if (c.y >= s.y1 - HR.move.stepUp) return false;
    return c.x + R > s.x0 && c.x - R < s.x1 && c.z + R > s.z0 && c.z - R < s.z1 && c.y + HR.move.height > s.y0 && c.y < s.y1;
  }
  /** 몸 자리대로 막힘 상자를 옮김(움직이는 중이면 비움) */
  function solids(it: BigItem) {
    const b = it.big!, body = it.body;
    const moving = body.type === CANNON.Body.DYNAMIC && body.sleepState === CANNON.Body.AWAKE &&
      (body.velocity.lengthSquared() > 0.0064 || body.angularVelocity.lengthSquared() > 0.04);
    if (moving || b.tipping > 0 || !body.world) { for (const p of b.parts) p.chunks.forEach(far); b.dirty = true; return; }
    if (!b.dirty && body.sleepState !== CANNON.Body.AWAKE) return;
    b.dirty = false;
    tq.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
    for (const p of b.parts) {
      if (!p.chunks.length) continue;
      // 가장 긴 축이 누워 있으면(수평) chunk 로 나눔
      const k = p.he.x >= p.he.y && p.he.x >= p.he.z ? 0 : p.he.y >= p.he.z ? 1 : 2;
      const dir = tv.copy(ax[k]).applyQuaternion(tq);
      const len = [p.he.x, p.he.y, p.he.z][k];
      // 돌린 상자의 축 정렬 반지름(가로·세로·높이)
      const R = [0, 1, 2].map((j) => ax[j].clone().applyQuaternion(tq));
      const ext = (h: THREE.Vector3) => [0, 1, 2].map((i) => Math.abs(R[0].getComponent(i)) * h.x + Math.abs(R[1].getComponent(i)) * h.y + Math.abs(R[2].getComponent(i)) * h.z);
      const e0 = ext(p.he), loose = e0[0] * e0[1] * e0[2] > p.he.x * p.he.y * p.he.z * 1.3; // 비스듬히 누워 상자가 많이 헐렁할 때만 나눔(바로 선 것은 그대로 = 윗면 가장자리 판정이 그대로)
      const n = loose && Math.abs(dir.y) < 0.7 && !p.p.round ? Math.min(p.chunks.length, Math.max(1, Math.ceil(len * 2 / BR.chunk))) : 1;
      const he = p.he.clone(); he.setComponent(k, len / n + (n > 1 ? 0.01 : 0)); // 나눈 조각은 1 cm 씩 겹침(이음매에 빈틈 없게)
      const e = n > 1 ? ext(he) : e0;
      p.chunks.forEach((s, i) => {
        if (i >= n) { far(s); return; }
        const off = (i + 0.5) / n * 2 - 1; // -1..1 축 위 자리
        const c = tv2.copy(p.c).addScaledVector(ax[k], off * len * (n > 1 ? 1 : 0)).applyQuaternion(tq).add(body.position as unknown as THREE.Vector3);
        const was = { ...s };
        s.x0 = c.x - e[0]; s.x1 = c.x + e[0]; s.y0 = c.y - e[1]; s.y1 = c.y + e[1]; s.z0 = c.z - e[2]; s.z1 = c.z + e[2];
        if (was.x0 === FAR && catIn(s)) { far(s); b.dirty = true; } // 고양이가 겹쳐 있으면 비킬 때까지 비워 둠
      });
    }
  }

  // ---------- 치기 ----------
  /** 넘어갈 쪽: 친 쪽부터 옆·뒤로 돌려 보며 벽·큰 가구에 안 막힌 쪽(고양이 쪽·앞(TV 화면 쪽)은 덜·더) */
  function tipDir(it: BigItem, dx: number, dz: number, H: number, base: number, bigBlocks = true) {
    const b = it.big!, cx = it.body.position.x, cz = it.body.position.z, c = o.cat(), W = o.world;
    const A = it.body.aabb;
    const wall = (q: Solid) => !b.own.has(q) && (bigBlocks || !q.name?.startsWith('big:')) && q.y1 > base + 0.2 && q.y0 < base + H;
      const hits = (q: Solid, sx: number, sz: number, m = 0) => A.lowerBound.x + sx + m < q.x1 && A.upperBound.x + sx - m > q.x0 && A.lowerBound.z + sz + m < q.z1 && A.upperBound.z + sz - m > q.z0;
    const tcl = Math.hypot(c.x - cx, c.z - cz) || 1, tcx = (c.x - cx) / tcl, tcz = (c.z - cz) / tcl;
    const fy = b.spec.id === 'tv' ? it.body.quaternion : null; // TV 는 화면 쪽(앞)으로 넘어지는 게 보기 좋음
    let best = { x: dx, z: dz }, bestS = -1e9;
    for (const a of [0, 45, -45, 90, -90, 135, -135, 180]) {
      const ca = Math.cos(a * D2R), sa = Math.sin(a * D2R), ux = dx * ca + dz * sa, uz = -dx * sa + dz * ca;
      let s = -Math.abs(a) * 0.012;
      if (W.solids.some((q) => wall(q) && hits(q, ux * 0.06, uz * 0.06, 0.004) && !hits(q, 0, 0, 0.01))) s -= 12; // 바로 옆에 붙은 가구(캣타워 옆 책장 등)
      if (ux * tcx + uz * tcz > 0.6) s -= 1.2;
      if (fy) { tv.set(0, 0, 1).applyQuaternion(tq.set(fy.x, fy.y, fy.z, fy.w)); s += 2.5 * (ux * tv.x + uz * tv.z); }
      const side = Math.min(0.3, 0.4 * ((A.upperBound.x - A.lowerBound.x) * Math.abs(uz) + (A.upperBound.z - A.lowerBound.z) * Math.abs(ux))); // 몸 폭만큼 세 줄(가운데·양옆)로 봄: 옆 가구 판 모서리에도 걸림
      for (let d = 0.12; d <= Math.min(1.7, H) + 1e-6; d += 0.12) {
        let hit = false;
        for (const o2 of [0, -side, side]) {
          const px = cx + ux * d - uz * o2, pz = cz + uz * d + ux * o2;
          if (px < W.x0 || px > W.x1 || pz < W.z0 || pz > W.z1 ||
            W.solids.some((q) => wall(q) && px > q.x0 && px < q.x1 && pz > q.z0 && pz < q.z1)) { hit = true; break; }
        }
        if (hit) { s -= 10 * (1 - d / Math.max(H, 0.3)) + 2; break; }
      }
      if (s > bestS) { bestS = s; best = { x: ux, z: uz }; }
      if (b.dbg) b.dbg.push(`${a}:${s.toFixed(1)}`);
    }
    return best;
  }

  /** 받침 가장자리를 축으로 돌려 기울임(흔들림 / 넘어감) */
  function tip(it: BigItem, dv: THREE.Vector3) {
    const b = it.big!, body = it.body, m = b.spec.mass;
    const need = IT[it.id]?.hits ?? 1;
    b.hits++;
    const q = body.quaternion, upY = 1 - 2 * (q.x * q.x + q.z * q.z);
    let dx = dv.x, dz = dv.z; const l = Math.hypot(dx, dz);
    if (l < 1e-4) { dx = 0; dz = 1; } else { dx /= l; dz /= l; }
    body.wakeUp();
    if (upY < 0.8) { // 이미 누움: 밀려남
      body.velocity.x += dx * BR.shove * 2; body.velocity.z += dz * BR.shove * 2; body.angularVelocity.y += (Math.random() - 0.5) * 1.5;
      return;
    }
    body.updateAABB();
    const A = body.aabb, base = A.lowerBound.y, H = A.upperBound.y - base;
    if (b.spec.kind === 'slide') { // 식탁: 넘어가지 않고 밀려나며 한쪽이 살짝 들림(위의 것들이 쏟아짐)
      const sd = tipDir(it, dx, dz, 0.75, base, false); b.last = [sd.x, sd.z]; // 의자는 밀고 감
      b.slide = { t: BR.slideT, x: sd.x, z: sd.z }; // 잠깐 밀어 줌(cannon 마찰은 다리 많은 가구를 바로 세움)
      body.angularVelocity.set(0, (Math.random() - 0.5) * 0.6, 0);
      o.onImpact(b.spec.mat, 1, tv.set(body.position.x, body.position.y, body.position.z));
      return;
    }
    const d0 = tipDir(it, dx, dz, H, base); dx = d0.x; dz = d0.z; b.last = [dx, dz];
    // 받침(바닥에 닿은 상자) 모서리 중 넘어갈 쪽으로 가장 먼 곳 = 축
    tq.set(q.x, q.y, q.z, q.w);
    const minY = Math.min(...b.spec.parts.map((p) => p.y0));
    let d = 0.02;
    for (const p of b.parts) {
      if (p.p.y0 > minY + 0.02) continue;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        tv.set(p.c.x + sx * p.he.x, 0, p.c.z + sz * p.he.z).applyQuaternion(tq);
        d = Math.max(d, tv.x * dx + tv.z * dz);
      }
    }
    const hc = body.position.y - base, D = (A.upperBound.x - A.lowerBound.x) * Math.abs(dx) + (A.upperBound.z - A.lowerBound.z) * Math.abs(dz);
    const I = m * (H * H + D * D) / 12 + m * (hc * hc + d * d);
    const wc = Math.sqrt(2 * m * RULES.house.props.g * (Math.hypot(hc, d) - hc) / I);
    const strong = b.hits >= need, w = wc * (strong ? BR.tip : BR.rock);
    // 돌림 = 축(위 × 쪽) · 무게중심 빠르기 = ω × (무게중심 - 축)
    body.angularVelocity.set(dz * w, 0, -dx * w);
    body.velocity.set(w * dx * hc + dx * BR.shove * (strong ? 1 : 0.4), w * d, w * dz * hc + dz * BR.shove * (strong ? 1 : 0.4));
    if (strong) b.tipping = 1.4;
    o.onImpact(b.spec.mat, 0.6, tv.set(body.position.x, body.position.y, body.position.z));
  }

  function push(it: BigItem, dv: THREE.Vector3) {
    const b = it.big!;
    if (b.door) { if (!b.door.open) { b.door.open = true; b.door.v = -3; score(it); } return; }
    if (b.robot) {
      const r = b.robot;
      if (r.t <= 0) { r.yaw = Math.atan2(dv.x, dv.z); r.lx = it.body.position.x; r.lz = it.body.position.z; score(it); }
      r.t = BR.robot.secs; r.stuck = 0;
      it.body.wakeUp();
      return;
    }
    if (b.spec.kind === 'slide' && under(it)) return; // 식탁 밑에 숨어 다리를 스친 것 = 밀지 않음(떨림·'탁' 소리·아빠 부름 없음)
    tip(it, dv);
  }
  /** 고양이가 식탁 윗판 아래(다리 사이)에 있나: 고양이 자리를 식탁 몸 기준으로 돌려 실제 윗판 범위로 봄(비스듬히 밀려도 세계축 상자 모서리는 빼고) */
  const uq = new THREE.Quaternion(), uv = new THREE.Vector3();
  function under(it: BigItem) {
    const c = o.cat(), body = it.body, A = body.aabb;
    body.updateAABB();
    if (c.y >= A.upperBound.y - 0.15) return false;
    const q = body.quaternion;
    uq.set(q.x, q.y, q.z, q.w).invert();
    uv.set(c.x - body.position.x, 0, c.z - body.position.z).applyQuaternion(uq);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of it.big!.parts) {
      x0 = Math.min(x0, p.c.x - p.he.x); x1 = Math.max(x1, p.c.x + p.he.x);
      z0 = Math.min(z0, p.c.z - p.he.z); z1 = Math.max(z1, p.c.z + p.he.z);
    }
    return uv.x > x0 && uv.x < x1 && uv.z > z0 && uv.z < z1;
  }
  /** 문 열림·로봇 깨움 = 한 판에 한 번 '넘어뜨림'으로 셈 */
  function score(it: BigItem) {
    if (it.toppled) return;
    it.toppled = it.fell = true;
    o.onEvent('topple', it.id, tv.set(it.pos.x, it.pos.y, it.pos.z));
  }

  // ---------- 화면 깨짐 ----------
  function crack(it: BigItem) {
    const b = it.big!;
    if (b.cracked || !b.screen || !b.shardSrc.length) return false;
    b.cracked = true;
    b.screen.visible = false;
    it.mesh.updateMatrixWorld(true);
    const geos = b.shardSrc.map((s) => { const g = bakedGeometry(s); g.computeBoundingBox(); return g; });
    // 가장 낮은(바닥에 부딪힌) 조각부터 떨어져 나감
    const order = geos.map((g, i) => ({ i, y: g.boundingBox!.getCenter(tv).applyMatrix4(b.inner.matrixWorld).y })).sort((a, c) => a.y - c.y);
    const nLoose = Math.min(BR.shards[it.id] ?? 2, geos.length - 1);
    const mat = (b.shardSrc[0].material as THREE.Material).clone();
    mat.side = THREE.DoubleSide;
    const keep: THREE.BufferGeometry[] = [];
    order.forEach(({ i }, k) => {
      const g = geos[i], c = g.boundingBox!.getCenter(new THREE.Vector3());
      g.deleteAttribute('uv');
      if (k >= nLoose) { // 붙어 있는 조각: 조금씩 다른 각으로 = 비친 빛이 끊겨 금 간 것처럼
        g.translate(-c.x, -c.y, -c.z);
        g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((Math.random() - 0.5) * 0.09, (Math.random() - 0.5) * 0.09, (Math.random() - 0.5) * 0.09)));
        g.translate(c.x, c.y, c.z);
        keep.push(g);
        return;
      }
      g.translate(-c.x, -c.y, -c.z);
      const mesh = new THREE.Mesh(g, mat);
      const wp = c.clone().applyMatrix4(b.inner.matrixWorld);
      const s = g.boundingBox!.getSize(tv2);
      const body = new CANNON.Body({ mass: 0.05, material: o.shardMat, collisionFilterGroup: G.shard, collisionFilterMask: G.stat | G.item | G.cat,
        linearDamping: 0.1, angularDamping: 0.3, allowSleep: true, sleepSpeedLimit: 0.08, sleepTimeLimit: 0.4 });
      body.addShape(new CANNON.Box(new CANNON.Vec3(Math.max(0.004, s.x / 2), Math.max(0.004, s.y / 2), Math.max(0.004, s.z / 2))));
      body.position.set(wp.x, wp.y + 0.01, wp.z);
      b.inner.getWorldQuaternion(tq); body.quaternion.set(tq.x, tq.y, tq.z, tq.w);
      const v = it.body.velocity;
      body.velocity.set(v.x * 0.3 + (Math.random() - 0.5) * 0.8, 0.8 + Math.random() * 0.8, v.z * 0.3 + (Math.random() - 0.5) * 0.8);
      body.angularVelocity.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
      o.w.addBody(body); o.scene.add(mesh);
      b.loose.push({ body, mesh });
    });
    const merged = keep.length ? mergeGeometries(keep, false) : null;
    if (merged) { b.kept = new THREE.Mesh(merged, mat); b.inner.add(b.kept); }
    const p = it.body.position;
    o.onImpact('shatter', 3, tv.set(p.x, p.y, p.z));
    o.onEvent('break', it.id, tv);
    return true;
  }

  // ---------- 매 걸음 ----------
  function step(it: BigItem, dt: number) {
    const b = it.big!, body = it.body;
    if (b.tipping > 0) {
      b.tipping -= dt;
      if (b.tipping <= 0 || (body.sleepState !== CANNON.Body.AWAKE)) {
        body.updateAABB();
        const c = o.cat(), A = body.aabb, R = HR.move.half + HR.move.radius;
        const inCat = c.x + R > A.lowerBound.x && c.x - R < A.upperBound.x && c.z + R > A.lowerBound.z && c.z - R < A.upperBound.z && c.y + HR.move.height > A.lowerBound.y && c.y < A.upperBound.y;
        if (inCat) b.tipping = 0.2; // 넘어지는 중(막힘 상자 비움)은 고양이가 비킬 때까지 이어 감
        else { b.tipping = 0; b.dirty = true; }
      }
    }
    // 안전: 키네마틱 고양이에 끼어 튀는 일이 없게 빠르기 상한
    if (body.velocity.lengthSquared() > 36) body.velocity.scale(6 / body.velocity.length(), body.velocity);
    if (body.angularVelocity.lengthSquared() > 100) body.angularVelocity.scale(10 / body.angularVelocity.length(), body.angularVelocity);
    if (b.slide) {
      const sl = b.slide, k = Math.max(0, sl.t / BR.slideT);
      sl.t -= dt;
      body.wakeUp(); body.velocity.x = sl.x * BR.slide * k; body.velocity.z = sl.z * BR.slide * k;
      if (sl.t <= 0) b.slide = null;
    }
    const dr = b.door;
    if (dr && (dr.open || dr.a !== 0) && !it.locked) {
      const target = dr.open ? BR.door.open * D2R : 0;
      dr.v += (BR.door.k * (target - dr.a) - BR.door.damp * dr.v) * dt;
      dr.a += dr.v * dt;
      if (Math.abs(target - dr.a) < 1e-3 && Math.abs(dr.v) < 1e-3) { dr.a = target; dr.v = 0; }
      body.quaternion.setFromEuler(0, b.spec.at[2] * D2R + dr.a, 0);
      body.angularVelocity.set(0, dr.v, 0);
      b.dirty = true;
    }
    const r = b.robot;
    if (r && r.t > 0 && !it.locked && body.world) {
      r.t -= dt;
      const q = body.quaternion, upY = 1 - 2 * (q.x * q.x + q.z * q.z);
      if (upY > 0.9) {
        const sp = r.t > 0 ? BR.robot.speed : 0;
        body.wakeUp();
        body.velocity.x = Math.sin(r.yaw) * sp; body.velocity.z = Math.cos(r.yaw) * sp;
        body.quaternion.setFromEuler(0, r.yaw, 0); body.angularVelocity.set(0, 0, 0);
        const moved = Math.hypot(body.position.x - r.lx, body.position.z - r.lz);
        r.dx += body.position.x - r.lx; r.dz += body.position.z - r.lz;
        r.lx = body.position.x; r.lz = body.position.z;
        r.stuck = moved < sp * dt * 0.3 ? r.stuck + dt : 0;
        if (r.stuck > 0.25) { r.yaw += (Math.random() < 0.5 ? -1 : 1) * BR.robot.turn * D2R * (0.7 + Math.random() * 0.6); r.stuck = 0; }
        b.dirty = true;
      } else r.t = 0;
    }
    for (const s of b.loose) {
      const m = s.mesh; m.position.set(s.body.position.x, s.body.position.y, s.body.position.z);
      m.quaternion.set(s.body.quaternion.x, s.body.quaternion.y, s.body.quaternion.z, s.body.quaternion.w);
    }
    if (b.loose.length) { const r = settleShards(b.loose, o.w, o.scene); if (r) { b.loose = []; b.rubble = r; } } // 멈춘 조각은 한 덩어리로
    solids(it);
  }

  /** 앞발 겨눌 높이: 고양이 발 높이에서 몸 1/4 위(가구 높이 안으로) · 고를 때 높이 = 고양이 발이 가구 높이 안이면 발 높이(앞발 팔 끝 맞추기로 닿는 만큼 아래도) */
  function aim(it: BigItem, bottom: number, top: number) {
    const c = o.cat();
    const y = Math.min(top - 0.05, Math.max(bottom, c.y + HR.move.height * 0.25));
    const reach = Math.max(HR.paw.maxIk * 0.85, HR.move.height); // 서서 앞발을 뻗으면 몸높이쯤까지 닿음(거대 고양이 → 냉장고 문)
    const pick = c.y >= bottom - reach && c.y <= top ? Math.max(c.y, Math.min(bottom, c.y + HR.paw.height)) : bottom;
    return { y, pick };
  }

  function restore(it: BigItem) {
    const b = it.big!;
    for (const s of b.loose) { o.w.removeBody(s.body); o.scene.remove(s.mesh); s.mesh.geometry.dispose(); }
    b.loose = [];
    if (b.rubble) { o.scene.remove(b.rubble); b.rubble.geometry.dispose(); b.rubble = null; }
    if (b.kept) { b.inner.remove(b.kept); b.kept.geometry.dispose(); b.kept = null; }
    if (b.screen) b.screen.visible = true;
    b.cracked = false; b.hits = 0; b.tipping = 0; b.dirty = true; b.scored = false; b.slide = null;
    if (b.door) { b.door.a = 0; b.door.v = 0; b.door.open = false; }
    if (b.robot) { b.robot.t = 0; b.robot.dx = b.robot.dz = 0; }
  }

  /** 필요 크기보다 작으면 움직이지 않는 몸(문은 열려 있으면 그대로 둠) */
  function setLocked(it: BigItem, lock: boolean) {
    const body = it.body, b = it.big!;
    body.velocity.setZero(); body.angularVelocity.setZero();
    if (lock) { body.type = CANNON.Body.STATIC; body.mass = 0; }
    else if (b.door) { body.type = CANNON.Body.KINEMATIC; body.mass = 0; }
    else { body.type = CANNON.Body.DYNAMIC; body.mass = b.spec.mass; }
    body.updateMassProperties();
    if (!lock) body.sleep();
    b.dirty = true;
  }

  /** 지금 막고 있는 바닥 사각형·높이(움직이는 중이면 null) */
  function footprint(it: BigItem) {
    const on = it.big!.parts.flatMap((p) => p.chunks).filter((s) => s.x0 !== FAR);
    if (!on.length) return null;
    return { x0: Math.min(...on.map((s) => s.x0)), x1: Math.max(...on.map((s) => s.x1)), z0: Math.min(...on.map((s) => s.z0)), z1: Math.max(...on.map((s) => s.z1)), y1: Math.max(...on.map((s) => s.y1)) };
  }

  /** 아빠가 다시 세우러 올 것(들고 갈 수 있는 작은 가구만): 넘어졌거나 많이 밀림 */
  const down = (it: BigItem) => !!it.big!.spec.carry && !it.big!.robot && (it.toppled || it.body.position.distanceTo(it.home) > BR.carry);

  /** 로봇청소기 위에 올라탄 고양이가 따라갈 거리(지난번 부른 뒤로 로봇이 간 만큼) */
  function ride(list: BigItem[], x: number, y: number, z: number) {
    for (const it of list) {
      const r = it.big?.robot; if (!r) continue;
      const dx = r.dx, dz = r.dz; r.dx = r.dz = 0;
      if (r.t <= 0 || (dx === 0 && dz === 0)) continue;
      const p = it.body.position;
      if (Math.abs(y - (p.y - it.big!.spec.com[1] + 0.095)) < 0.04 && Math.hypot(x - p.x, z - p.z) < 0.19) return { dx, dz };
    }
    return null;
  }

  return { make, push, crack, step, restore, setLocked, aim, down, ride, footprint, flush, isBig: (b: CANNON.Body) => bodies.has(b) };
}
export type BigHost = ReturnType<typeof createBig>;

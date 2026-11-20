// 거실 놀이 물건 물리(cannon-es, MIT): 가구 상자 = 움직이지 않는 몸, 물건 = 떨어지고 구르고 부딪힘, 고양이 = 미는 몸(키네마틱).
// 고양이 조작(lab/catmove/catPlayer.ts)과는 PropHost 약속으로만 잇는다. 깨지는 물건은 세게 부딪히면 미리 만든 조각으로 바꿈.
// 폰 예산: 깨어 움직이는 물체는 maxActive(20) 이하(넘으면 가장 느린 것부터 재움), 멈추면 저절로 잠듦.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RULES } from '../../shared/rules';
import { HR, catScale } from '../../shared/houseScale';
import type { HouseWorld } from '../../shared/houseWorld';
import type { PawTarget } from '../../shared/houseMove';
import type { PushTarget } from '../catmove/catProps';
import type { PropHost } from '../catmove/catPlayer';
import { ITEMS, ItemSpec, ItemMat, ItemModel, itemMesh, shardMeshes } from './catItems';

const MAT: Record<ItemMat, { f: number; e: number }> = {
  ceramic: { f: 0.4, e: 0.22 }, plastic: { f: 0.45, e: 0.28 }, paper: { f: 0.6, e: 0.08 }, soft: { f: 0.9, e: 0.02 },
  fruit: { f: 0.5, e: 0.3 }, wood: { f: 0.6, e: 0.2 }, yarn: { f: 0.7, e: 0.35 },
};
const BREAK_V = 2.4;          // 이보다 세게 부딪히면 깨짐(m/s, 러그 위는 1.4배까지 버팀)
const G_ITEM = 1, G_STATIC = 2, G_CAT = 4, G_SHARD = 8;

interface Item extends PushTarget {
  r: number; h: number;
  spec: ItemSpec; body: CANNON.Body; mesh: THREE.Object3D; home: CANNON.Vec3; homeQ: CANNON.Quaternion;
  broken: boolean; shards: { body: CANNON.Body; mesh: THREE.Mesh }[]; lastSound: number; mat: THREE.Material | null; model: ItemModel; hand: THREE.Object3D | null;
}

export interface PhysicsOpts {
  scene: THREE.Scene; world: HouseWorld;
  models: Record<string, ItemModel>; // house-props.glb 물건·조각(catItems.loadItemModels)
  envAt(x: number, z: number): THREE.Texture | null;
  rugAt(x: number, z: number): boolean;
  onImpact(mat: ItemMat | 'shatter', v: number, at: THREE.Vector3): void;
}

export function createHousePhysics(o: PhysicsOpts) {
  const w = new CANNON.World({ gravity: new CANNON.Vec3(0, -RULES.house.props.g, 0) });
  w.allowSleep = true;
  w.broadphase = new CANNON.SAPBroadphase(w);
  (w.solver as CANNON.GSSolver).iterations = 8;
  const staticMat = new CANNON.Material('static');
  w.defaultContactMaterial.friction = 0.5; w.defaultContactMaterial.restitution = 0.2;
  const mats = {} as Record<ItemMat, CANNON.Material>;
  for (const k of Object.keys(MAT) as ItemMat[]) {
    mats[k] = new CANNON.Material(k);
    w.addContactMaterial(new CANNON.ContactMaterial(mats[k], staticMat, { friction: MAT[k].f, restitution: MAT[k].e }));
  }
  const addStatic = (shape: CANNON.Shape, x: number, y: number, z: number, q?: CANNON.Quaternion) => {
    const b = new CANNON.Body({ mass: 0, material: staticMat, collisionFilterGroup: G_STATIC, collisionFilterMask: G_ITEM | G_SHARD });
    b.addShape(shape); b.position.set(x, y, z); if (q) b.quaternion.copy(q);
    w.addBody(b);
  };
  const fq = new CANNON.Quaternion().setFromEuler(-Math.PI / 2, 0, 0);
  addStatic(new CANNON.Plane(), 0, 0, 0, fq);
  const { x0, x1, z0, z1 } = o.world;
  addStatic(new CANNON.Box(new CANNON.Vec3(0.1, 1.3, (z1 - z0) / 2 + 0.2)), x0 - 0.1, 1.2, 0);
  addStatic(new CANNON.Box(new CANNON.Vec3(0.1, 1.3, (z1 - z0) / 2 + 0.2)), x1 + 0.1, 1.2, 0);
  addStatic(new CANNON.Box(new CANNON.Vec3((x1 - x0) / 2 + 0.2, 1.3, 0.1)), 0, 1.2, z0 - 0.1);
  addStatic(new CANNON.Box(new CANNON.Vec3((x1 - x0) / 2 + 0.2, 1.3, 0.1)), 0, 1.2, z1 + 0.1);
  for (const s of o.world.solids) {
    const hx = (s.x1 - s.x0) / 2, hy = (s.y1 - s.y0) / 2, hz = (s.z1 - s.z0) / 2;
    const shape = s.round ? new CANNON.Cylinder(hx, hx, hy * 2, 16) : new CANNON.Box(new CANNON.Vec3(hx, hy, hz));
    addStatic(shape, s.x0 + hx, s.y0 + hy, s.z0 + hz);
  }

  // 고양이 몸: 앞·가운데·뒤 공 셋 + 머리(키네마틱, 물건만 밂)
  const catMat = new CANNON.Material('cat');
  for (const k of Object.keys(MAT) as ItemMat[]) w.addContactMaterial(new CANNON.ContactMaterial(mats[k], catMat, { friction: 0, restitution: 0.1 })); // 몸에 걸려 붙잡히지 않게
  const cat = new CANNON.Body({ type: CANNON.Body.KINEMATIC, mass: 0, material: catMat, collisionFilterGroup: G_CAT, collisionFilterMask: G_ITEM | G_SHARD });
  const MV = HR.move;
  for (const k of [-1, 0, 1]) cat.addShape(new CANNON.Sphere(MV.radius), new CANNON.Vec3(0, 0, k * MV.half));
  const ks = catScale();
  cat.addShape(new CANNON.Sphere(0.055 * ks), new CANNON.Vec3(0, 0.1 * ks, MV.half + 0.08 * ks));
  w.addBody(cat);

  const items: Item[] = [];
  const tmpV = new THREE.Vector3();
  const breakQueue: Item[] = [];
  let clock = 0;

  for (const spec of ITEMS) {
    const s = spec.shape;
    const shape = s.kind === 'cyl' ? new CANNON.Cylinder(s.r, s.r, s.h, 12) : s.kind === 'box' ? new CANNON.Box(new CANNON.Vec3(s.x / 2, s.y / 2, s.z / 2)) : new CANNON.Sphere(s.r);
    const half = s.kind === 'cyl' ? s.h / 2 : s.kind === 'box' ? s.y / 2 : s.r;
    const ground = surfaceUnder(spec.at[0], spec.at[1]);
    const body = new CANNON.Body({
      mass: spec.mass, material: mats[spec.mat], collisionFilterGroup: G_ITEM, collisionFilterMask: G_ITEM | G_STATIC | G_CAT | G_SHARD,
      linearDamping: 0.05, angularDamping: spec.shape.kind === 'ball' ? 0.45 : 0.25, allowSleep: true, sleepSpeedLimit: 0.06, sleepTimeLimit: 0.5,
    });
    body.addShape(shape);
    body.position.set(spec.at[0], ground + half + 0.0005, spec.at[1]);
    body.quaternion.setFromEuler(0, ((spec.at[2] ?? 0) * Math.PI) / 180, 0);
    w.addBody(body); body.sleep();
    const model = o.models[spec.id];
    if (!model) { console.warn('[house] 물건 모델 없음', spec.id); continue; }
    const mesh = itemMesh(model);
    o.scene.add(mesh);
    let mat: THREE.Material | null = null;
    mesh.traverse((m) => { const mm = (m as THREE.Mesh).material as THREE.MeshStandardMaterial; if (mm?.isMeshStandardMaterial) { mat ??= mm; const e = o.envAt(spec.at[0], spec.at[1]); if (e) { mm.envMap = e; mm.envMapIntensity = 1; mm.needsUpdate = true; } } });
    const pos = new THREE.Vector3();
    const it: Item = {
      id: spec.id, kind: spec.mat, spec, body, mesh, home: body.position.clone(), homeQ: body.quaternion.clone(), broken: false, shards: [], lastSound: -1, mat, model, hand: null,
      pos, r: 0.05, h: 0.05,
      get resting() { return !it.broken && (body.sleepState !== CANNON.Body.AWAKE || body.velocity.length() < 0.08); },
      push(dv: THREE.Vector3) {
        const k = THREE.MathUtils.clamp(0.3 / spec.mass, 0.45, 1.4);
        body.wakeUp();
        body.velocity.x += dv.x * k; body.velocity.y += dv.y * k; body.velocity.z += dv.z * k;
        body.angularVelocity.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6);
      },
    };
    body.addEventListener('collide', (e: { body: CANNON.Body; contact: CANNON.ContactEquation }) => {
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (e.body === cat) return;
      if (v > 0.3 && clock - it.lastSound > 0.08) { it.lastSound = clock; o.onImpact(spec.mat, v, tmpV.set(body.position.x, body.position.y, body.position.z)); }
      const soft = o.rugAt(body.position.x, body.position.z) ? 1.4 : 1;
      if (spec.breakable && !it.broken && v > BREAK_V * soft && !breakQueue.includes(it)) breakQueue.push(it);
    });
    items.push(it);
    sync(it);
  }

  function surfaceUnder(x: number, z: number) {
    let h = 0;
    for (const s of o.world.solids) {
      const inside = s.round ? Math.hypot(x - (s.x0 + s.x1) / 2, z - (s.z0 + s.z1) / 2) < (s.x1 - s.x0) / 2 : x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1;
      if (inside && s.y1 > h && s.y1 < 1.0) h = s.y1;
    }
    return h;
  }

  function sync(it: Item) {
    it.mesh.position.set(it.body.position.x, it.body.position.y, it.body.position.z);
    it.mesh.quaternion.set(it.body.quaternion.x, it.body.quaternion.y, it.body.quaternion.z, it.body.quaternion.w);
    it.body.updateAABB();
    const a = it.body.aabb;
    it.pos.set(it.body.position.x, a.lowerBound.y, it.body.position.z);
    it.h = a.upperBound.y - a.lowerBound.y;
    it.r = Math.max(a.upperBound.x - a.lowerBound.x, a.upperBound.z - a.lowerBound.z) / 2;
  }

  function shatter(it: Item) {
    if (it.broken || !it.model.shards.length) return;
    it.broken = true;
    it.mesh.visible = false;
    w.removeBody(it.body);
    const p = it.body.position, v = it.body.velocity;
    const q = new THREE.Quaternion(it.body.quaternion.x, it.body.quaternion.y, it.body.quaternion.z, it.body.quaternion.w);
    const env = o.envAt(p.x, p.z);
    for (const m of shardMeshes(it.model)) {
      const sm = m.material as THREE.MeshStandardMaterial;
      if (env && sm.isMeshStandardMaterial) sm.envMap = env;
      const off = m.position.clone().applyQuaternion(q);
      m.position.set(0, 0, 0);
      const b = new CANNON.Body({ mass: 0.03, material: mats.ceramic, collisionFilterGroup: G_SHARD, collisionFilterMask: G_STATIC | G_ITEM | G_CAT,
        linearDamping: 0.1, angularDamping: 0.3, allowSleep: true, sleepSpeedLimit: 0.08, sleepTimeLimit: 0.4 });
      b.addShape(new CANNON.Box(new CANNON.Vec3(0.014, 0.01, 0.014)));
      b.position.set(p.x + off.x, p.y + off.y, p.z + off.z);
      b.quaternion.set(q.x, q.y, q.z, q.w);
      const out = off.clone().setY(0).normalize();
      b.velocity.set(v.x * 0.25 + out.x * 0.7 + (Math.random() - 0.5) * 0.3, 0.6 + Math.random() * 0.6, v.z * 0.25 + out.z * 0.7 + (Math.random() - 0.5) * 0.3);
      b.angularVelocity.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      w.addBody(b); o.scene.add(m);
      it.shards.push({ body: b, mesh: m });
    }
    o.onImpact('shatter', 3, tmpV.set(p.x, p.y, p.z));
  }

  function restore(it: Item) {
    it.hand = null;
    for (const s of it.shards) { w.removeBody(s.body); o.scene.remove(s.mesh); s.mesh.geometry.dispose(); (s.mesh.material as THREE.Material).dispose(); }
    it.shards = [];
    if (it.broken) { w.addBody(it.body); it.broken = false; it.mesh.visible = true; }
    it.body.position.copy(it.home); it.body.quaternion.copy(it.homeQ);
    it.body.velocity.setZero(); it.body.angularVelocity.setZero();
    it.body.sleep();
    sync(it);
  }

  const lastCat = new CANNON.Vec3();
  let catInit = false;
  const host = {
    targets(): PawTarget[] {
      return items.filter((i) => !i.broken && i.resting).map((i) => ({ id: i.id, x: i.pos.x, y: i.pos.y, z: i.pos.z, r: i.r, h: i.h }));
    },
    byId: (id: string): PushTarget | undefined => items.find((i) => i.id === id && !i.broken),
    step(dt: number) {
      clock += dt;
      w.step(dt);
      while (breakQueue.length) shatter(breakQueue.shift()!);
      // 깨어 있는 것이 너무 많으면 느린 것부터 재움
      const awake = w.bodies.filter((b) => b.type === CANNON.Body.DYNAMIC && b.sleepState === CANNON.Body.AWAKE);
      if (awake.length > RULES.house.props.maxActive) {
        awake.sort((a, b) => a.velocity.lengthSquared() - b.velocity.lengthSquared());
        for (const b of awake.slice(0, awake.length - RULES.house.props.maxActive)) b.sleep();
      }
      for (const it of items) {
        if (it.hand) { it.hand.getWorldPosition(it.mesh.position); continue; } // 집사가 들고 감
        if (!it.broken) sync(it);
        for (const s of it.shards) {
          s.mesh.position.set(s.body.position.x, s.body.position.y, s.body.position.z);
          s.mesh.quaternion.set(s.body.quaternion.x, s.body.quaternion.y, s.body.quaternion.z, s.body.quaternion.w);
        }
      }
    },
    /** 고양이 몸을 키네마틱으로 옮김(속도까지 줘야 물건이 자연스럽게 밀림) */
    setCat(x: number, y: number, z: number, yaw: number, dt: number, solid = true) {
      cat.collisionFilterMask = solid ? G_ITEM | G_SHARD : 0;
      const ny = y + MV.radius + 0.04 * catScale();
      if (!catInit) { cat.position.set(x, ny, z); catInit = true; }
      lastCat.copy(cat.position);
      cat.position.set(x, ny, z);
      cat.quaternion.setFromEuler(0, yaw, 0);
      cat.velocity.set((x - lastCat.x) / dt, (ny - lastCat.y) / dt, (z - lastCat.z) / dt);
    },
    /** 제자리에서 벗어난 물건(떨어짐·밀림·깨짐) */
    propsDown() {
      return items.filter((i) => !i.hand && (i.broken || i.body.position.distanceTo(i.home) > 0.08))
        .map((i) => ({ id: i.id, pos: new THREE.Vector3(i.body.position.x, i.body.position.y, i.body.position.z), home: new THREE.Vector3(i.home.x, i.home.y, i.home.z) }));
    },
    /** 집사가 주워 들고 감(hand = 손 뼈) / null 이면 제자리에 내려놓음. 깨진 것은 조각을 치우고 온전한 것을 들고 감(새 것으로 바꿔 놓는 셈) */
    carryProp(id: string, hand: THREE.Object3D | null) {
      const it = items.find((i) => i.id === id); if (!it) return;
      if (hand) {
        for (const s of it.shards) { w.removeBody(s.body); o.scene.remove(s.mesh); s.mesh.geometry.dispose(); }
        it.shards = [];
        if (!it.broken) w.removeBody(it.body);
        it.broken = true; // 물리에서 빠진 상태(목록·칠 대상에서 빠짐)
        it.mesh.visible = true; it.hand = hand;
      } else { it.hand = null; restore(it); }
    },
    restoreProp(id: string) { const it = items.find((i) => i.id === id); if (it) restore(it); },
    restoreAll() { for (const it of items) restore(it); },
    awakeCount: () => w.bodies.filter((b) => b.type === CANNON.Body.DYNAMIC && b.sleepState === CANNON.Body.AWAKE).length,
    items: () => items.map((i) => ({ id: i.id, label: i.spec.label, broken: i.broken, x: i.body.position.x, y: i.body.position.y, z: i.body.position.z, awake: i.body.sleepState === CANNON.Body.AWAKE, v: +i.body.velocity.length().toFixed(2) })),
  };
  const asHost: PropHost = host;
  void asHost;
  return host;
}
export type HousePhysics = ReturnType<typeof createHousePhysics>;

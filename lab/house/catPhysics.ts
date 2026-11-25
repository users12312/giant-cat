// 거실 놀이 물건 물리(cannon-es, MIT): 가구 상자 = 움직이지 않는 몸, 물건 = 떨어지고 구르고 부딪힘, 고양이 = 미는 몸(키네마틱).
// 고양이 조작(lab/catmove/catPlayer.ts)과는 PropHost 약속으로만 잇는다. 깨지는 물건은 세게 부딪히면 미리 만든 조각으로 바꿈.
// 폰 예산: 깨어 움직이는 물체는 maxAwake 이하(넘으면 가장 느린 것부터 재움 — 큰 물건은 빼고), 멈추면 저절로 잠듦.
// 큰 물건(의자·식탁·TV·책장…, catBigItems.ts)도 같은 물건 흐름에 넣고 큰 물건만의 일(쓰러짐·움직이는 막힘 상자·화면 깨짐·문·로봇)은 catBig.ts 로.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RULES } from '../../shared/rules';
import { HR, catScale } from '../../shared/houseScale';
import type { HouseWorld, Solid } from '../../shared/houseWorld';
import type { PawTarget } from '../../shared/houseMove';
import type { PushTarget } from '../catmove/catProps';
import type { PropHost } from '../catmove/catPlayer';
import { ITEMS, ItemSpec, ItemMat, ItemModel, itemMesh, shardMeshes } from './catItems';
import { BIG, takeOver } from './catBigItems';
import { createBig, BigState, settleShards } from './catBig';
import { calmCat, slideFlat } from './catSlide';

const MAT: Record<ItemMat, { f: number; e: number }> = {
  ceramic: { f: 0.4, e: 0.22 }, plastic: { f: 0.45, e: 0.28 }, paper: { f: 0.6, e: 0.08 }, soft: { f: 0.9, e: 0.02 },
  fruit: { f: 0.5, e: 0.3 }, wood: { f: 0.6, e: 0.2 }, yarn: { f: 0.7, e: 0.35 },
};
const BREAK_V = 2.4;          // 이보다 세게 부딪히면 깨짐(m/s, 러그 위는 1.4배까지 버팀)
const TP = RULES.houseMission.topple;
const G_ITEM = 1, G_STATIC = 2, G_CAT = 4, G_SHARD = 8;

interface Item extends PushTarget {
  r: number; h: number;
  spec: ItemSpec; body: CANNON.Body; mesh: THREE.Object3D; home: CANNON.Vec3; homeQ: CANNON.Quaternion;
  broken: boolean; shards: { body: CANNON.Body; mesh: THREE.Mesh }[]; lastSound: number; mat: THREE.Material | null; model: ItemModel | undefined; hand: THREE.Object3D | null; fell: boolean; toppled: boolean;
  need: number; locked: boolean; solid: Solid | null; // 필요 크기(0~3) · 지금 너무 작아 꿈쩍 않음 · 그동안 고양이를 막는 상자
  big?: BigState; // 큰 물건(catBig)
  rubble?: THREE.Mesh | null; // 멈춘 조각을 합친 덩어리
  wob: number; wobX: number; wobZ: number; wobAt: number; bumpAt: number; catAt: number; flat?: boolean; eaten?: boolean; // 못 넘기는 물건 흔들림(남은 초·민 쪽·시작 시각) · 몸으로 민 시각 · 고양이 몸에 닿은 시각
}

export interface PhysicsOpts {
  scene: THREE.Scene; world: HouseWorld;
  models: Record<string, ItemModel>; // house-props.glb 물건·조각(catItems.loadItemModels)
  envAt(x: number, z: number): THREE.Texture | null;
  rugAt(x: number, z: number): boolean;
  onImpact(mat: ItemMat | 'shatter', v: number, at: THREE.Vector3): void;
  /** 엉망 게이지용: 처음 바닥으로 떨어짐(fall) · 선 채로 있던 것이 쓰러짐(topple) · 깨짐(break) */
  onEvent?(kind: 'fall' | 'topple' | 'break', id: string, at: THREE.Vector3): void;
  /** 더 올릴 물건(벽 선반 소품 등: spec.view·spec.y 를 씀) · 걸음마다 그린 뒤 부름(인스턴싱 행렬 쓰기) */
  extra?: ItemSpec[];
  afterSync?(): void;
  /** 물건마다 필요 크기(0~3, shared/rules/houseMission.ts items) · 못 넘기는 물건을 고양이가 쳤을 때 */
  needOf?(id: string): number;
  onLocked?(id: string, at: THREE.Vector3): void;
  /** house-props.glb 장면(큰 물건 모델 p_<model>) · 노트북 화면 재질(구운 방의 켜진 문서) */
  props?: THREE.Object3D; screenMat?: THREE.Material;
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
  // 넓고 납작한 것(접시·컵받침): 받침과 마찰 0(엔진 마찰이 바로 붙잡아 버림) — 미끄럼 마찰은 catSlide slideFlat
  const flatMat = new CANNON.Material('flat');
  for (const m of [staticMat, ...Object.values(mats)]) w.addContactMaterial(new CANNON.ContactMaterial(flatMat, m, { friction: 0, restitution: 0.2 }));
  w.addContactMaterial(new CANNON.ContactMaterial(flatMat, flatMat, { friction: 0, restitution: 0.2 }));
  const wallMat = new CANNON.Material('wall'); // 방 네 벽(큰 물건은 미끄러지게 — catBig)
  w.addContactMaterial(new CANNON.ContactMaterial(flatMat, wallMat, { friction: 0, restitution: 0.2 }));
  const addStatic = (shape: CANNON.Shape, x: number, y: number, z: number, q?: CANNON.Quaternion, m = staticMat) => {
    const b = new CANNON.Body({ mass: 0, material: m, collisionFilterGroup: G_STATIC, collisionFilterMask: G_ITEM | G_SHARD });
    b.addShape(shape); b.position.set(x, y, z); if (q) b.quaternion.copy(q);
    w.addBody(b);
  };
  if (o.props) takeOver(o.world.solids); // 큰 물건 몫의 구운 방 상자는 빼고 움직이는 몸으로(아래 catBig)
  const fq = new CANNON.Quaternion().setFromEuler(-Math.PI / 2, 0, 0);
  addStatic(new CANNON.Plane(), 0, 0, 0, fq);
  const { x0, x1, z0, z1 } = o.world;
  addStatic(new CANNON.Box(new CANNON.Vec3(0.1, 1.3, (z1 - z0) / 2 + 0.2)), x0 - 0.1, 1.2, 0, undefined, wallMat);
  addStatic(new CANNON.Box(new CANNON.Vec3(0.1, 1.3, (z1 - z0) / 2 + 0.2)), x1 + 0.1, 1.2, 0, undefined, wallMat);
  addStatic(new CANNON.Box(new CANNON.Vec3((x1 - x0) / 2 + 0.2, 1.3, 0.1)), (x0 + x1) / 2, 1.2, z0 - 0.1, undefined, wallMat);
  addStatic(new CANNON.Box(new CANNON.Vec3((x1 - x0) / 2 + 0.2, 1.3, 0.1)), (x0 + x1) / 2, 1.2, z1 + 0.1, undefined, wallMat);
  for (const s of o.world.solids) {
    const hx = (s.x1 - s.x0) / 2, hy = (s.y1 - s.y0) / 2, hz = (s.z1 - s.z0) / 2;
    const shape = s.round ? new CANNON.Cylinder(hx, hx, hy * 2, 16) : new CANNON.Box(new CANNON.Vec3(hx, hy, hz));
    addStatic(shape, s.x0 + hx, s.y0 + hy, s.z0 + hz);
  }

  // 고양이 몸: 앞·가운데·뒤 공 셋 + 머리(키네마틱, 물건만 밂)
  const catMat = new CANNON.Material('cat');
  for (const k of Object.keys(MAT) as ItemMat[]) w.addContactMaterial(new CANNON.ContactMaterial(mats[k], catMat, { friction: 0, restitution: 0.1 })); // 몸에 걸려 붙잡히지 않게
  w.addContactMaterial(new CANNON.ContactMaterial(flatMat, catMat, { friction: 0, restitution: 0.1 }));
  const cat = new CANNON.Body({ type: CANNON.Body.KINEMATIC, mass: 0, material: catMat, collisionFilterGroup: G_CAT, collisionFilterMask: G_ITEM | G_SHARD });
  const MV = HR.move;
  let catK = 0;
  /** 고양이 몸 크기를 지금 배율로(커지는 동안 매 걸음 — 배율이 바뀌었을 때만 다시 만듦) */
  function catShapes() {
    const ks = catScale();
    if (Math.abs(ks - catK) < 1e-4) return;
    catK = ks;
    while (cat.shapes.length) cat.removeShape(cat.shapes[cat.shapes.length - 1]);
    for (const k of [-1, 0, 1]) cat.addShape(new CANNON.Sphere(MV.radius), new CANNON.Vec3(0, 0, k * MV.half));
    cat.addShape(new CANNON.Sphere(0.055 * ks), new CANNON.Vec3(0, 0.1 * ks, MV.half + 0.08 * ks));
    cat.aabbNeedsUpdate = true;
  }
  catShapes();
  w.addBody(cat);

  const items: Item[] = [];
  const tmpV = new THREE.Vector3();
  const breakQueue: Item[] = [];
  let clock = 0;

  const catFoot = { x: 0, y: 0, z: 0 };
  const big = createBig({
    w, scene: o.scene, world: o.world, props: o.props ?? new THREE.Object3D(), staticMat, wallMat, shardMat: mats.ceramic,
    groups: { item: G_ITEM, stat: G_STATIC, cat: G_CAT, shard: G_SHARD }, cat: () => catFoot, screenMat: o.screenMat, envAt: o.envAt,
    onImpact: (m, v, at) => o.onImpact(m, v, at), onEvent: (k, id, at) => o.onEvent?.(k, id, at),
  });
  // 큰 물건 먼저(막힘 상자가 들어가야 그 위 작은 물건 받침 높이를 앎)
  for (const b of o.props ? BIG : []) {
    const m = big.make(b);
    const spec: ItemSpec = { id: b.id, label: b.label, shape: { kind: 'box', x: 0.1, y: 0.1, z: 0.1 }, mass: b.mass, mat: b.mat, breakable: !!b.screen, at: [b.at[0], b.at[1], b.at[2]] };
    addItem(spec, m.body, m.mesh, undefined, m.state);
  }
  for (const m of new Set(w.bodies.map((b) => b.material).filter((m) => m?.name.startsWith('big:')))) w.addContactMaterial(new CANNON.ContactMaterial(flatMat, m!, { friction: 0, restitution: 0.2 })); // 식탁 위 접시도
  for (const spec of [...ITEMS, ...(o.extra ?? [])]) {
    const s = spec.shape;
    const flat = s.kind === 'cyl' && s.h < s.r; // 납작한 원기둥(접시·그릇 아래·컵받침)은 물리 엔진이 옆면으로 잘못 받쳐 멈춤 → 납작한 상자로
    const shape = flat ? new CANNON.Box(new CANNON.Vec3(s.r * 0.9, s.h / 2, s.r * 0.9)) : s.kind === 'cyl' ? new CANNON.Cylinder(s.r, s.r, s.h, 12) : s.kind === 'box' ? new CANNON.Box(new CANNON.Vec3(s.x / 2, s.y / 2, s.z / 2)) : new CANNON.Sphere(s.r);
    const half = s.kind === 'cyl' ? s.h / 2 : s.kind === 'box' ? s.y / 2 : s.r;
    const ground = spec.y ?? surfaceUnder(spec.at[0], spec.at[1]);
    const body = new CANNON.Body({
      mass: spec.mass, material: flat ? flatMat : mats[spec.mat], collisionFilterGroup: G_ITEM, collisionFilterMask: G_ITEM | G_STATIC | G_CAT | G_SHARD,
      linearDamping: 0.05, angularDamping: spec.shape.kind === 'ball' ? 0.45 : 0.25, allowSleep: true, sleepSpeedLimit: 0.06, sleepTimeLimit: 0.5,
    });
    body.addShape(shape);
    body.position.set(spec.at[0], ground + half + 0.0005, spec.at[1]);
    body.quaternion.setFromEuler(0, ((spec.at[2] ?? 0) * Math.PI) / 180, 0);
    w.addBody(body); body.sleep();
    const model = o.models[spec.id];
    if (!model && !spec.view) { console.warn('[house] 물건 모델 없음', spec.id); continue; }
    addItem(spec, body, spec.view ?? itemMesh(model), model);
  }

  function addItem(spec: ItemSpec, body: CANNON.Body, mesh: THREE.Object3D, model: ItemModel | undefined, bigState?: BigState) {
    if (!spec.view) o.scene.add(mesh);
    let mat: THREE.Material | null = null;
    mesh.traverse((m) => { const mm = (m as THREE.Mesh).material as THREE.MeshStandardMaterial; if (mm?.isMeshStandardMaterial) { mat ??= mm; const e = o.envAt(spec.at[0], spec.at[1]); if (e) { mm.envMap = e; mm.envMapIntensity = 1; mm.needsUpdate = true; } } });
    const pos = new THREE.Vector3();
    const it: Item = {
      id: spec.id, kind: spec.mat, spec, body, mesh, home: body.position.clone(), homeQ: body.quaternion.clone(), broken: false, shards: [], lastSound: -1, mat, model, hand: null, fell: false, toppled: false,
      pos, r: 0.05, h: 0.05, need: o.needOf?.(spec.id) ?? 0, locked: false, solid: null, big: bigState, wob: 0, wobX: 0, wobZ: 1, wobAt: -9, bumpAt: -9, catAt: -9, flat: spec.shape.kind === 'cyl' && spec.shape.h < spec.shape.r,
      get resting() { return !it.broken && (body.sleepState !== CANNON.Body.AWAKE || body.velocity.length() < 0.08); },
      push(dv: THREE.Vector3) {
        if (it.locked) { wobble(it, dv.x, dv.z); o.onLocked?.(it.id, it.pos); return; } // 너무 커서 꿈쩍 않음(살짝 흔들리기만)
        if (it.big) { big.push(it, dv); return; }
        const k = THREE.MathUtils.clamp(0.3 / spec.mass, 0.45, 1.4);
        body.wakeUp();
        body.velocity.x += dv.x * k; body.velocity.y += dv.y * k; body.velocity.z += dv.z * k;
        const hz = Math.hypot(dv.x, dv.z);
        if (it.h > it.r * 1.6 && hz > 0.01) { // 키 큰 것(세운 책·액자·꽃병): 윗부분을 밀어 넘어지게 = 도미노
          body.velocity.x -= dv.x * k * 0.6; body.velocity.z -= dv.z * k * 0.6; // 미끄러짐은 줄이고
          body.applyImpulse(new CANNON.Vec3(dv.x * k * spec.mass * 0.6, 0, dv.z * k * spec.mass * 0.6), new CANNON.Vec3(0, it.h * 0.42, 0));
        } else { // 구르며 밀려남. 넓은 것(접시·그릇·화분)은 덜 기울임: 테두리가 받침에 박혀 그 자리에 멈추지 않게
          const tilt = it.h < it.r * 0.8 ? 0 : 6 * Math.min(1, 0.045 / it.r);
          body.angularVelocity.set((Math.random() - 0.5) * tilt, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * tilt);
        }
      },
    };
    body.addEventListener('collide', (e: { body: CANNON.Body; contact: CANNON.ContactEquation }) => {
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (e.body === cat) { it.catAt = clock; return; } // 고양이 몸(키네마틱)에 닿음: 걸음 뒤 튕김 빠르기를 누름(calmCat)
      if (v > 0.3 && clock - it.lastSound > 0.08) { it.lastSound = clock; o.onImpact(spec.mat, v, tmpV.set(body.position.x, body.position.y, body.position.z)); }
      const soft = o.rugAt(body.position.x, body.position.z) ? 1.4 : 1;
      if (spec.breakable && !it.broken && v > (it.big ? RULES.houseMission.big.screenV : BREAK_V) * soft && !breakQueue.includes(it)) breakQueue.push(it);
    });
    items.push(it);
    sync(it);
    if (it.big) big.step(it, 0); // 막힘 상자를 바로 놓음(첫 걸음 전에 점프 계산이 봄)
  }

  /** 도미노 돕기: 기울며 넘어지는 키 큰 물건(책)이 옆의 선 물건에 닿으면 그 윗부분을 같은 쪽으로 살짝 밀어 줌(물리만으로는 촘촘한 책이 잘 안 넘어짐).
   *  앞(방 쪽, -z)으로 조금 섞어 줄줄이 선반 밖으로 떨어지게 */
  const pushed = new Set<string>();
  function domino() {
    for (const a of items) {
      if (a.broken || a.hand || a.body.sleepState !== CANNON.Body.AWAKE || a.h < a.r * 1.4) continue;
      const q = a.body.quaternion;
      const ux = 2 * (q.x * q.y - q.w * q.z), uy = 1 - 2 * (q.x * q.x + q.z * q.z), uz = 2 * (q.y * q.z + q.w * q.x);
      if (uy > 0.975) continue; // 아직 거의 섰음
      const l = Math.hypot(ux, uz) || 1, dx = ux / l, dz = uz / l;
      for (const b of items) {
        if (b === a || b.broken || b.hand || pushed.has(a.id + '>' + b.id) || b.h < b.r * 1.4) continue;
        const ox = b.body.position.x - a.body.position.x, oz = b.body.position.z - a.body.position.z;
        const along = ox * dx + oz * dz, side = Math.abs(ox * -dz + oz * dx);
        if (along <= 0 || along > 0.075 || side > 0.06 || Math.abs(b.body.position.y - a.body.position.y) > 0.1) continue;
        pushed.add(a.id + '>' + b.id);
        b.body.wakeUp();
        const J = b.spec.mass * 0.55, fz = -0.08 - Math.random() * 0.35; // 방 쪽으로 조금(어떤 것은 선반에서 넘어지고 어떤 것은 떨어짐)
        b.body.applyImpulse(new CANNON.Vec3(dx * J, 0, (dz + fz) * J), new CANNON.Vec3(0, b.h * 0.4, 0));
      }
    }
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
    if (it.big) { const y = big.aim(it, a.lowerBound.y, a.upperBound.y).y; it.pos.set((a.lowerBound.x + a.upperBound.x) / 2, y, (a.lowerBound.z + a.upperBound.z) / 2); it.h = a.upperBound.y - y; } // 큰 물건: 상자 가운데, 앞발은 고양이 몸높이 쪽을 침
  }

  /** 못 넘기는 물건이 살짝 흔들림(같은 물건은 1초에 한 번) — 모양만, 몸은 그대로 */
  function wobble(it: Item, dx: number, dz: number) {
    if (clock - it.wobAt < 1) return;
    const l = Math.hypot(dx, dz) || 1;
    it.wobAt = clock; it.wob = TP.wobble; it.wobX = dx / l; it.wobZ = dz / l;
  }
  const wobQ = new THREE.Quaternion(), wobAx = new THREE.Vector3();
  const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

  function shatter(it: Item) {
    if (it.big) { big.crack(it); return; } // 큰 물건은 화면만 깨짐
    if (it.broken || !it.model?.shards.length) return;
    it.broken = true;
    it.mesh.visible = false;
    w.removeBody(it.body);
    const p = it.body.position, v = it.body.velocity;
    const q = new THREE.Quaternion(it.body.quaternion.x, it.body.quaternion.y, it.body.quaternion.z, it.body.quaternion.w);
    const env = o.envAt(p.x, p.z);
    // 조각 수: 이미 깨어 있는 작은 것이 많으면(와르르) 줄임 — 깨어 있는 몸 상한(maxAwake)을 넘지 않게, 그래도 셋은
    const awakeSmall = w.bodies.filter((b) => b.type === CANNON.Body.DYNAMIC && b.sleepState === CANNON.Body.AWAKE && !big.isBig(b)).length;
    const all = shardMeshes(it.model!), n = Math.max(3, Math.min(all.length, RULES.houseMission.maxAwake - 4 - awakeSmall));
    for (const m of all.slice(0, n)) {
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
    o.onEvent?.('break', it.id, tmpV);
  }

  function restore(it: Item) {
    for (const k of [...pushed]) if (k.startsWith(it.id + '>') || k.endsWith('>' + it.id)) pushed.delete(k);
    it.hand = null; it.fell = false; it.toppled = false;
    for (const s of it.shards) { w.removeBody(s.body); o.scene.remove(s.mesh); s.mesh.geometry.dispose(); (s.mesh.material as THREE.Material).dispose(); }
    it.shards = [];
    if (it.rubble) { o.scene.remove(it.rubble); it.rubble.geometry.dispose(); (it.rubble.material as THREE.Material).dispose(); it.rubble = null; }
    if (it.broken) { w.addBody(it.body); it.broken = false; it.eaten = false; it.mesh.visible = true; it.mesh.scale.set(1, 1, 1); }
    if (it.big) big.restore(it);
    it.body.position.copy(it.home); it.body.quaternion.copy(it.homeQ);
    it.body.velocity.setZero(); it.body.angularVelocity.setZero();
    it.body.sleep();
    sync(it);
    if (it.big) big.step(it, 0);
  }

  const lastCat = new CANNON.Vec3();
  let catInit = false;
  const host = {
    targets(): PawTarget[] {
      return items.filter((i) => !i.broken && i.resting).map((i) => {
        if (!i.big) return { id: i.id, x: i.pos.x, y: i.pos.y, z: i.pos.z, r: i.r, h: i.h };
        const a = i.body.aabb, y = big.aim(i, a.lowerBound.y, a.upperBound.y).pick; // 큰 물건: 고양이 발이 가구 높이 안이면 그 높이로 골라짐
        return { id: i.id, x: i.pos.x, y, z: i.pos.z, r: i.r, h: a.upperBound.y - y };
      });
    },
    byId: (id: string): PushTarget | undefined => items.find((i) => i.id === id && !i.broken),
    step(dt: number) {
      clock += dt;
      w.step(dt);
      calmCat(items, cat, clock); slideFlat(items, dt);
      while (breakQueue.length) shatter(breakQueue.shift()!);
      domino();
      // 깨어 있는 것이 너무 많으면 느린 것부터 재움
      const awake = w.bodies.filter((b) => b.type === CANNON.Body.DYNAMIC && b.sleepState === CANNON.Body.AWAKE && !big.isBig(b)); // 큰 물건은 재우지 않음(넘어가는 중에 얼면 안 됨)
      const cap = RULES.houseMission.maxAwake;
      if (awake.length > cap) { // 거의 멈춘 것부터(빠르게 움직이거나 도는 것은 그대로 = 도미노가 중간에 얼지 않음)
        const slow = awake.filter((b) => b.velocity.lengthSquared() + b.angularVelocity.lengthSquared() * 0.01 < 0.09)
          .sort((a, b) => a.velocity.lengthSquared() - b.velocity.lengthSquared());
        for (const b of slow.slice(0, awake.length - cap)) b.sleep();
      }
      for (const it of items) {
        if (it.hand) { it.hand.getWorldPosition(it.mesh.position); continue; } // 집사가 들고 감
        if (!it.broken) sync(it);
        if (it.big && !it.broken) big.step(it, dt);
        if (it.wob > 0) { // 흔들림: 민 쪽으로 기울었다 돌아오며 잦아듦(sync 가 매 걸음 몸 자세로 되돌리므로 쌓이지 않음)
          it.wob = Math.max(0, it.wob - dt);
          const u = 1 - it.wob / TP.wobble, a = Math.sin(u * Math.PI * 3) * (1 - u) * TP.wobbleDeg * Math.PI / 180;
          it.mesh.quaternion.premultiply(wobQ.setFromAxisAngle(wobAx.set(it.wobZ, 0, -it.wobX), -a));
        }
        if (!it.broken && it.body.sleepState === CANNON.Body.AWAKE) {
          const bp = it.body.position;
          const q = it.body.quaternion, upY = 1 - 2 * (q.x * q.x + q.z * q.z); // 몸의 위쪽이 아직 위를 보나
          if (it.big) { // 큰 물건: 떨어짐·넘어짐을 한 번(topple)으로
            if (!it.toppled && (upY < 0.5 || bp.y < it.home.y - 0.12 || Math.hypot(bp.x - it.home.x, bp.z - it.home.z) > RULES.houseMission.big.moved)) { it.toppled = it.fell = true; o.onEvent?.('topple', it.id, tmpV.set(bp.x, bp.y, bp.z)); }
          } else {
            if (!it.fell && bp.y < it.home.y - 0.12) { it.fell = true; o.onEvent?.('fall', it.id, tmpV.set(bp.x, bp.y, bp.z)); }
            if (!it.toppled && upY < 0.5) { it.toppled = true; o.onEvent?.('topple', it.id, tmpV.set(bp.x, bp.y, bp.z)); }
          }
        }
        for (const s of it.shards) {
          s.mesh.position.set(s.body.position.x, s.body.position.y, s.body.position.z);
          s.mesh.quaternion.set(s.body.quaternion.x, s.body.quaternion.y, s.body.quaternion.z, s.body.quaternion.w);
        }
        if (it.shards.length) { const r = settleShards(it.shards, w, o.scene); if (r) { it.shards = []; it.rubble = r; } } // 멈춘 조각은 한 덩어리(그리기 1번)
      }
      big.flush();
      o.afterSync?.();
    },
    /** 앞발 돕기(RULES.houseMission.topple): (x,y,z) 발 자리 · yaw 쪽 ±cone 안 · 몸 앞끝(front)에서 reach 안 · 발 높이 -down ~ +up 인 가장 가까운 작은 물건.
     *  붙박이도 고름(치면 흔들림·말풍선). 큰 물건은 앞발 동작이 따로 겨눔(targets) */
    pawPick(x: number, y: number, z: number, yaw: number, front: number, reach: number, down: number, up: number, cone: number): PushTarget | null {
      let best: Item | null = null, bs = 1e9;
      for (const it of items) {
        if (it.big || it.broken || it.hand) continue;
        const dy = it.pos.y - y; if (dy < -down || dy > up) continue;
        const dx = it.pos.x - x, dz = it.pos.z - z, d = Math.hypot(dx, dz);
        if (d - it.r > front + reach) continue;
        const bear = Math.abs(wrapA(Math.atan2(dx, dz) - yaw)); if (bear > cone) continue;
        const sc = d + bear * 0.1 + (it.locked ? 0.3 : 0); // 움직일 수 있는 것 먼저
        if (sc < bs) { bs = sc; best = it; }
      }
      return best;
    },
    /** 몸으로 밀기: 걷거나 뛰는 고양이 몸 앞이 닿은 작은 물건을 가는 쪽으로 밂(물리 몸이 미는 것에 더해 확실히) · 붙박이는 흔들림.
     *  닿은 것 하나를 돌려줌(말풍선용) */
    bump(x: number, y: number, z: number, yaw: number, speed: number, half: number, radius: number, height: number) {
      if (speed < 0.05) return null;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      let out: Item | null = null;
      for (const it of items) {
        if (it.big || it.broken || it.hand || clock - it.bumpAt < TP.bumpGap || (it.locked && clock - it.wobAt < 1)) continue;
        const dy = it.pos.y - y; if (dy < -0.02 || dy > height) continue;
        const dx = it.pos.x - x, dz = it.pos.z - z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
        if (along < 0 || along > half + radius + it.r + 0.01 || side > radius + it.r) continue;
        const fresh = clock - it.bumpAt > 0.4; // 처음 닿음(다시 닿은 것과 구별)
        it.bumpAt = clock; out = it;
        const l = Math.hypot(dx, dz) || 1, v = Math.max(TP.bumpMin * Math.sqrt(catScale() / 0.4), speed * TP.bump);
        if (it.locked) { const qx = dx / l + fx, qz = dz / l + fz, ql = Math.hypot(qx, qz) || 1; it.push(tmpV.set(qx / ql * v, 0, qz / ql * v)); continue; } // 붙박이: 흔들림 + 말풍선(onLocked)
        // 닿아 있는 동안 계속 고양이 앞에서 가는 쪽으로 밀려 나감(가장자리에 오면 떨어짐): 가는 쪽 빠르기를 v 까지 채우고
        //  옆으로 새는 빠르기는 절반씩 줄임(옆으로 빠져 고양이가 지나쳐 버리지 않게)
        const b = it.body, vel = b.velocity, lat = vel.x * fz - vel.z * fx;
        vel.x -= fz * lat * 0.5; vel.z += fx * lat * 0.5;
        const add = v - (vel.x * fx + vel.z * fz);
        b.wakeUp();
        if (add > 0) { vel.x += fx * add; vel.z += fz * add; vel.y = Math.max(vel.y, v * 0.08); }
        const up = 1 - 2 * (b.quaternion.x ** 2 + b.quaternion.z ** 2);
        if (fresh && up > 0.85 && it.h > it.r * 2.2) b.angularVelocity.set(fz * v * 6, 0, -fx * v * 6); // 키 큰 것(세운 책·꽃병)은 처음 닿을 때 넘어지며 밀림
      }
      return out;
    },
    /** 고양이 몸을 키네마틱으로 옮김(속도까지 줘야 물건이 자연스럽게 밀림) */
    setCat(x: number, y: number, z: number, yaw: number, dt: number, solid = true) {
      cat.collisionFilterMask = solid ? G_ITEM | G_SHARD : 0;
      catFoot.x = x; catFoot.y = y; catFoot.z = z;
      const ny = y + MV.radius + 0.04 * catScale();
      if (!catInit) { cat.position.set(x, ny, z); catInit = true; }
      lastCat.copy(cat.position);
      cat.position.set(x, ny, z);
      cat.quaternion.setFromEuler(0, yaw, 0);
      // 순간 이동(reset·잡혀 옮겨짐)이면 빠르기 0: 아니면 키네마틱 몸이 다음 걸음에 그 빠르기로 날아가 물건을 뚫고 튕겨 냄
      const jump = Math.hypot(x - lastCat.x, ny - lastCat.y, z - lastCat.z) > 0.1 * catScale() / 0.4;
      if (jump) cat.velocity.setZero(); else cat.velocity.set((x - lastCat.x) / dt, (ny - lastCat.y) / dt, (z - lastCat.z) / dt);
    },
    /** 제자리에서 벗어난 물건(떨어짐·밀림·깨짐) */
    propsDown() {
      return items.filter((i) => !i.hand && !i.eaten && (i.big ? big.down(i) : i.broken || i.body.position.distanceTo(i.home) > 0.08)) // 큰 물건은 아빠가 들 수 있는 것만
        .map((i) => ({ id: i.id, pos: new THREE.Vector3(i.body.position.x, i.body.position.y, i.body.position.z), home: new THREE.Vector3(i.home.x, i.home.y, i.home.z) }));
    },
    /** 집사가 주워 들고 감(hand = 손 뼈) / null 이면 제자리에 내려놓음. 깨진 것은 조각을 치우고 온전한 것을 들고 감(새 것으로 바꿔 놓는 셈) */
    carryProp(id: string, hand: THREE.Object3D | null) {
      const it = items.find((i) => i.id === id); if (!it) return;
      if (hand) {
        for (const s of it.shards) { w.removeBody(s.body); o.scene.remove(s.mesh); s.mesh.geometry.dispose(); }
        it.shards = [];
        if (it.rubble) { o.scene.remove(it.rubble); it.rubble.geometry.dispose(); it.rubble = null; }
        if (!it.broken) w.removeBody(it.body);
        it.broken = true; // 물리에서 빠진 상태(목록·칠 대상에서 빠짐)
        it.mesh.visible = true; it.hand = hand;
        if (it.big) { big.restore(it); it.mesh.quaternion.set(it.homeQ.x, it.homeQ.y, it.homeQ.z, it.homeQ.w); big.step(it, 0); } // 바로 세워 듦(막힘 상자는 비움)
      } else { it.hand = null; restore(it); }
    },
    restoreProp(id: string) { const it = items.find((i) => i.id === id); if (it) restore(it); },
    /** 안전장치: 아빠가 물건을 높은 곳(at)으로 옮김 → 그 자리가 새 제자리 */
    secureProp(id: string, at: THREE.Vector3) {
      const it = items.find((i) => i.id === id); if (!it) return;
      it.home.set(at.x, at.y + (it.home.y - surfaceUnder(it.home.x, it.home.z)), at.z);
      restore(it);
    },
    /** 고양이 가까이 깨지는 물건(제자리에 그대로 있는 것) */
    nearBreakable(x: number, y: number, z: number, r: number) {
      for (const it of items) {
        if (!it.spec.breakable || it.big || it.broken || it.hand || it.body.position.distanceTo(it.home) > 0.05) continue;
        if (Math.abs(it.pos.y - y) < 0.15 && Math.hypot(it.pos.x - x, it.pos.z - z) < r) return { id: it.id, pos: new THREE.Vector3(it.pos.x, it.pos.y, it.pos.z) };
      }
      return null;
    },
    /** 모든 물건(안전장치·빈자리 고르기용): 깨지는 것 · 떨어진 것 */
    allProps: () => items.filter((i) => !i.hand).map((i) => ({ id: i.id, pos: new THREE.Vector3(i.pos.x, i.pos.y, i.pos.z), fragile: !!i.spec.breakable && !i.big, down: i.broken || i.body.position.distanceTo(i.home) > 0.08 })),
    brokenCount: () => items.filter((i) => i.broken && !i.hand).length,
    restoreAll() { for (const it of items) restore(it); },
    /** 먹기(catEat): k > 0 = 그만큼 작게(오물오물) · k <= 0 = 먹어 없앰(몸을 빼고 숨김, 아빠가 치울 것에서도 빠짐 — 한 판 새로 시작하면 돌아옴) */
    eat(id: string, k: number) {
      const it = items.find((i) => i.id === id && !i.broken && !i.hand && !i.big);
      if (!it) return false;
      if (k > 0) { it.mesh.scale.setScalar(k); return true; }
      it.broken = it.eaten = true; it.mesh.visible = false; it.mesh.scale.set(1, 1, 1); w.removeBody(it.body);
      return true;
    },
    /** 고양이 크기 단계(0~3): 필요 크기가 더 큰 물건은 붙박이(움직이지 않는 몸 + 고양이를 막는 상자), 닿는 단계가 되면 풀어 줌. 몸 크기도 다시 맞춤 */
    setStage(stage: number) {
      catShapes();
      for (const it of items) {
        const lock = it.need > stage && !it.broken && !it.hand;
        if (lock === it.locked) continue;
        it.locked = lock;
        const b = it.body;
        if (it.big) { big.setLocked(it, lock); continue; } // 큰 물건: 몸 종류만(막힘 상자는 늘 몸을 따라감)
        b.velocity.setZero(); b.angularVelocity.setZero();
        if (lock) {
          b.type = CANNON.Body.STATIC; b.mass = 0; b.updateMassProperties();
          sync(it);
          it.solid = { name: 'item:' + it.id, x0: it.pos.x - it.r, x1: it.pos.x + it.r, z0: it.pos.z - it.r, z1: it.pos.z + it.r, y0: it.pos.y, y1: it.pos.y + it.h };
          o.world.solids.push(it.solid);
        } else {
          b.type = CANNON.Body.DYNAMIC; b.mass = it.spec.mass; b.updateMassProperties(); b.sleep();
          const i = it.solid ? o.world.solids.indexOf(it.solid) : -1;
          if (i >= 0) o.world.solids.splice(i, 1);
          it.solid = null;
        }
      }
    },
    /** 못 넘기는 물건을 살짝 흔듦(고양이 몸이 닿음 — catHouse) */
    wobble(id: string, dx: number, dz: number) { const it = items.find((i) => i.id === id); if (it?.locked) wobble(it, dx, dz); },
    /** 고양이 몸 크기만 다시 맞춤(커지는 동안 매 화면) */
    resizeCat: () => catShapes(),
    /** 못 넘기는 물건 가운데 (x,y,z) 에서 r 안에 닿은 것(말풍선용) */
    lockedNear(x: number, y: number, z: number, r: number) {
      for (const it of items) if (it.locked && Math.abs(it.pos.y - y) < Math.max(0.06, HR.move.stepUp * 1.5) && Math.hypot(it.pos.x - x, it.pos.z - z) < r + it.r) return { id: it.id, label: it.spec.label, pos: it.pos };
      return null;
    },
    /** 물건 이름(결과 카드) */
    labelOf: (id: string) => items.find((i) => i.id === id)?.spec.label,
    /** 물건 하나의 필요 크기·붙박이 여부(시험용) */
    lockState: () => items.filter((i) => i.need > 0).map((i) => ({ id: i.id, need: i.need, locked: i.locked })),
    awakeCount: () => w.bodies.filter((b) => b.type === CANNON.Body.DYNAMIC && b.sleepState === CANNON.Body.AWAKE).length,
    /** 쓰러지거나 밀려난 큰 가구가 지금 막고 있는 바닥 자리(아빠 길찾기 humanNav 가 칸을 막을 때 씀 — 높이 y1 이 낮으면 넘어 다닐 수 있음) */
    fallen: () => items.filter((i) => i.big && i.toppled && !i.hand).flatMap((i) => { const f = big.footprint(i); return f ? [{ id: i.id, ...f }] : []; }),
    /** 로봇청소기에 올라탄 고양이가 따라갈 거리(catHouse 가 매 화면) */
    ride: (x: number, y: number, z: number) => big.ride(items, x, y, z),
    items: () => items.map((i) => ({ id: i.id, label: i.spec.label, big: !!i.big, cracked: !!i.big?.cracked, locked: i.locked, toppled: i.toppled, mass: i.spec.mass, broken: i.broken && !i.hand && !i.eaten, eaten: !!i.eaten, x: i.body.position.x, y: i.body.position.y, z: i.body.position.z, awake: i.body.sleepState === CANNON.Body.AWAKE, v: +i.body.velocity.length().toFixed(2), up: +(1 - 2 * (i.body.quaternion.x ** 2 + i.body.quaternion.z ** 2)).toFixed(2), w: +i.body.angularVelocity.length().toFixed(1) })),
  };
  const asHost: PropHost = host;
  void asHost;
  return host;
}
export type HousePhysics = ReturnType<typeof createHousePhysics>;

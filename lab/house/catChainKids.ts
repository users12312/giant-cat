// 아이방·복도 와르르 장치(docs/아파트-설계.md 4-2, 11-27) — 장치 엔진은 catChain.ts 그대로(조각 정의만 더함):
//  E 블록 탑 둘(②, 책상 위 각 10개) → 쓰러진 블록이 바닥 도미노 첫 개를 침
//  F S자 도미노 24개(①, 러그 위, 끝 = 장난감 실로폰) — 엔진의 도미노 돕기는 한 방향이라 S 를 곧은 조각 넷씩으로 나누고, 꺾이는 곳은 여기서 이어 줌(bridge)
//  G 복도 볼링(③ → ①): 교구장 위 공 → 아이방 문 → 복도 4 m → 끝 핀 10개. 복도에서는 공을 가운데 줄로 살짝 이끎(lane)
// 물건 모양은 코드로 만든 깔끔한 저폴리(꼭짓점 색 하나 + 인스턴스 색, BatchedMesh 하나 = 그리기 1번). 숫자 shared/rules/rooms.ts, 자리 kidsWorld.KIDS_SPOTS.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RULES } from '../../shared/rules';
import type { ItemSpec } from './catItems';
import type { PartDef } from './catChain';
import type { HousePhysics } from './catPhysics';
import { KIDS_SPOTS as S, zoneAt } from './kidsWorld';

const RR = RULES.rooms;
const COL = { birch: 0xe8d2ab, mint: 0xa9cbb9, butter: 0xefd48f, coral: 0xe5917a, sky: 0x9fc2d9, cream: 0xf4eee2 };
const RAINBOW = [COL.coral, COL.butter, COL.mint, COL.sky, COL.birch];
/** 블록 탑 한 층(가로·높이·깊이 m · 돌림 도) — 아래 → 위, 위로 갈수록 작고 흔들 */
const TOWER: [number, number, number, number][] = [
  [0.12, 0.05, 0.12, 0], [0.065, 0.065, 0.065, 12], [0.12, 0.04, 0.06, 90], [0.06, 0.06, 0.06, -8], [0.1, 0.04, 0.1, 20],
  [0.055, 0.06, 0.055, 0], [0.1, 0.035, 0.05, 70], [0.05, 0.05, 0.05, 15], [0.075, 0.035, 0.075, -10], [0.045, 0.045, 0.045, 30],
];
const DOM = { w: 0.05, h: 0.1, t: 0.016, mass: 0.03 };
const XYLO = { x: 0.24, y: 0.05, z: 0.1 };
const BALL_R = 0.05, PIN = { r: 0.024, h: 0.16, mass: 0.06 };

type Way = { x: number; z: number; tx: number; tz: number };
/** S 길을 같은 간격 n 점으로(길이로 다시 나눔) + 그 점의 진행 방향 */
function dominoPath(n: number): Way[] {
  const fine: [number, number][] = [];
  for (let i = 0; i <= 400; i++) fine.push(S.domino(i / 400));
  const acc = [0];
  for (let i = 1; i < fine.length; i++) acc.push(acc[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const L = acc[acc.length - 1], out: Way[] = [];
  for (let k = 0; k < n; k++) {
    const s = (k / (n - 1)) * L;
    let i = acc.findIndex((a) => a >= s); i = Math.max(1, i);
    const u = (s - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]);
    const x = fine[i - 1][0] + (fine[i][0] - fine[i - 1][0]) * u, z = fine[i - 1][1] + (fine[i][1] - fine[i - 1][1]) * u;
    const dx = fine[i][0] - fine[i - 1][0], dz = fine[i][1] - fine[i - 1][1], l = Math.hypot(dx, dz) || 1;
    out.push({ x, z, tx: dx / l, tz: dz / l });
  }
  return out;
}
const DOMS = dominoPath(RR.domino.n);
const segs = () => { const out: number[][] = []; for (let i = 0; i < DOMS.length; i += RR.domino.seg) out.push(DOMS.slice(i, i + RR.domino.seg).map((_, k) => i + k)); return out; };
const pinSpots = () => { const out: [number, number][] = []; for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) out.push([S.pins.x + row * S.pins.dx, S.pins.z + (i - row / 2) * S.pins.dz]); return out; };
const yawDeg = (tx: number, tz: number) => Math.atan2(tx, tz) * 180 / Math.PI; // 몸 z 축(도미노 두께 쪽)을 진행 방향으로

/** 장치 조각(catChain): 블록 탑 둘 · 도미노 조각들(마지막 조각 끝 = 실로폰) · 볼링 공·핀 */
export function kidsDefs(): PartDef[] {
  const g1 = '블록·도미노', g2 = '복도 볼링';
  const out: PartDef[] = [0, 1].map((t) => ({ name: `blocks${t + 1}`, group: g1, kind: 'tower', ids: TOWER.map((_, i) => `kblock${t * TOWER.length + i + 1}`), dir: [1, 0] }));
  const ss = segs();
  ss.forEach((idx, k) => {
    const a = DOMS[idx[0]], b = DOMS[idx[idx.length - 1]], dx = b.x - a.x + a.tx * 0.01, dz = b.z - a.z + a.tz * 0.01, l = Math.hypot(dx, dz) || 1;
    const ids = idx.map((i) => `domino${i + 1}`);
    if (k === ss.length - 1) ids.push('xylo1');
    out.push({ name: `domino${k + 1}`, group: g1, kind: 'domino', ids, dir: [dx / l, dz / l] });
  });
  const pins = pinSpots().map((_, i) => `pin${i + 1}`);
  out.push({ name: 'bowlBall', group: g2, kind: 'roll', ids: ['bball1'], target: pins });
  out.push({ name: 'pins', group: g2, kind: 'domino', ids: pins, dir: [1, 0] });
  return out;
}

// ---- 코드로 만든 모양(꼭짓점 색 rgb + a = 거칠기) ----
function paint(g: THREE.BufferGeometry, c: number, rough: number) {
  const out = g.index ? g.toNonIndexed() : g, n = out.getAttribute('position').count, col = new Float32Array(n * 4), cc = new THREE.Color(c);
  for (let i = 0; i < n; i++) { col[i * 4] = cc.r; col[i * 4 + 1] = cc.g; col[i * 4 + 2] = cc.b; col[i * 4 + 3] = rough; }
  out.setAttribute('color', new THREE.BufferAttribute(col, 4)); out.deleteAttribute('uv');
  return out;
}
/** 나무 블록·도미노(1 × 1 × 1, 크기는 인스턴스 배율 · 색은 인스턴스 색): 모서리 둥근 상자 */
const blockGeo = () => paint(new RoundedBoxGeometry(1, 1, 1, 1, 0.1), 0xffffff, 0.75);
/** 장난감 실로폰: 흰 틀 + 무지개 건반 여섯 */
function xyloGeo() {
  const parts = [paint(new RoundedBoxGeometry(XYLO.x, 0.022, XYLO.z, 1, 0.006), COL.cream, 0.6).translate(0, -XYLO.y / 2 + 0.011, 0)];
  const keys = [COL.coral, 0xeba66f, COL.butter, COL.mint, COL.sky, 0xb6a4d6];
  keys.forEach((c, i) => parts.push(paint(new RoundedBoxGeometry(0.03, 0.012, XYLO.z - 0.012 - i * 0.008, 1, 0.004), c, 0.35).translate(-XYLO.x / 2 + 0.03 + i * 0.036, -XYLO.y / 2 + 0.028, 0)));
  return mergeGeometries(parts, false)!;
}
/** 볼링 공: 하늘색 바탕 + 크림 띠 */
function ballGeo() {
  const g = new THREE.SphereGeometry(BALL_R, 16, 10).toNonIndexed(), p = g.getAttribute('position'), n = p.count, col = new Float32Array(n * 4);
  const A = new THREE.Color(COL.sky), Bc = new THREE.Color(COL.cream);
  for (let f = 0; f < n; f += 3) {
    const cy = (p.getY(f) + p.getY(f + 1) + p.getY(f + 2)) / 3, c = Math.abs(cy) < BALL_R * 0.22 ? Bc : A;
    for (let k = 0; k < 3; k++) { col[(f + k) * 4] = c.r; col[(f + k) * 4 + 1] = c.g; col[(f + k) * 4 + 2] = c.b; col[(f + k) * 4 + 3] = 0.3; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.deleteAttribute('uv');
  return g;
}
/** 장난감 볼링 핀(회전체): 크림 몸 · 산호 띠 둘 */
function pinGeo() {
  const h = PIN.h, hb = h / 2, r = PIN.r;
  const ring = (pts: [number, number][], c: number) => paint(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y - hb)), 10), c, 0.35);
  return mergeGeometries([
    ring([[0, 0], [r * 0.62, 0], [r * 0.95, 0.03], [r, 0.06], [r * 0.82, 0.095]], COL.cream),
    ring([[r * 0.82, 0.095], [r * 0.6, 0.108]], COL.coral),
    ring([[r * 0.6, 0.108], [r * 0.5, 0.117]], COL.cream),
    ring([[r * 0.5, 0.117], [r * 0.52, 0.124]], COL.coral),
    ring([[r * 0.52, 0.124], [r * 0.62, 0.14], [r * 0.5, 0.155], [0, h]], COL.cream),
  ], false)!;
}

/** 물건(물리 + 그림) · 그림 BatchedMesh 하나. flush = 물리 걸음 뒤 인스턴스 행렬 · step = 꺾인 도미노 잇기·볼링 줄 */
export function buildKidsProps(scene: THREE.Scene) {
  const items: ItemSpec[] = [];
  const geos = { block: blockGeo(), xylo: xyloGeo(), ball: ballGeo(), pin: pinGeo() };
  const nv = Object.values(geos).reduce((a, g) => a + g.getAttribute('position').count, 0);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 1 });
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor *= vColor.a;'); };
  mat.customProgramCacheKey = () => 'kids-rough-a';
  const n = TOWER.length * 2 + DOMS.length + 1 + 1 + RR.bowl.pins;
  const bm = new THREE.BatchedMesh(n, nv, 0, mat);
  bm.name = 'kidsToys'; bm.castShadow = false; bm.receiveShadow = false; bm.perObjectFrustumCulled = false;
  const gid = Object.fromEntries(Object.entries(geos).map(([k, g]) => [k, bm.addGeometry(g)])) as Record<keyof typeof geos, number>;
  const list: { proxy: THREE.Object3D; size: THREE.Vector3; id: number }[] = [];
  const add = (geo: keyof typeof geos, size = new THREE.Vector3(1, 1, 1), tint = 0xffffff) => {
    const proxy = new THREE.Object3D(), id = bm.addInstance(gid[geo]);
    bm.setColorAt(id, new THREE.Color(tint));
    list.push({ proxy, size, id });
    return proxy;
  };
  scene.add(bm);
  // E 블록 탑 둘(책상 위, 아래 → 위)
  // 두 탑은 쌓은 차례를 달리함(12-04 물건 현실성: 판박이 탑 둘은 어색 — 아이가 따로 쌓은 탑처럼)
  const ORDER = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [0, 2, 1, 4, 3, 6, 5, 8, 7, 9]];
  S.desk.towers.forEach(([tx, tz], t) => {
    let y = S.desk.y;
    ORDER[t].map((k) => TOWER[k]).forEach(([sx, sy, sz, rot], i) => {
      const c = RAINBOW[(i + t * 2) % RAINBOW.length], m = Math.max(0.03, sx * sy * sz * 600);
      items.push({ id: `kblock${t * TOWER.length + i + 1}`, label: '나무 블록', shape: { kind: 'box', x: sx, y: sy, z: sz }, mass: m, mat: 'wood', at: [tx + (i % 3 - 1) * 0.004, tz + ((i + t) % 2) * 0.004, rot + t * 25], y, view: add('block', new THREE.Vector3(sx, sy, sz), c) });
      y += sy + 0.0005;
    });
  });
  // F 도미노(러그 위, 무지개 차례) + 끝 실로폰
  DOMS.forEach((d, i) => items.push({ id: `domino${i + 1}`, label: '도미노', shape: { kind: 'box', x: DOM.w, y: DOM.h, z: DOM.t }, mass: DOM.mass, mat: 'wood', at: [d.x, d.z, yawDeg(d.tx, d.tz)], y: S.rug, view: add('block', new THREE.Vector3(DOM.w, DOM.h, DOM.t), RAINBOW[i % RAINBOW.length]) }));
  const last = DOMS[DOMS.length - 1];
  items.push({ id: 'xylo1', label: '장난감 실로폰', shape: { kind: 'box', x: XYLO.x, y: XYLO.y, z: XYLO.z }, mass: 0.25, mat: 'wood', at: [S.xylo.x, S.xylo.z, yawDeg(last.tx, last.tz) + 90], y: S.rug, view: add('xylo') });
  // G 볼링: 공(교구장 위) · 핀 10(복도 끝 삼각형)
  items.push({ id: 'bball1', label: '볼링 공', shape: { kind: 'ball', r: BALL_R }, mass: 0.22, mat: 'plastic', at: [S.ball.x, S.ball.z, 0], y: S.shelfTop, view: add('ball') });
  pinSpots().forEach(([x, z], i) => items.push({ id: `pin${i + 1}`, label: '볼링 핀', shape: { kind: 'cyl', r: PIN.r, h: PIN.h }, mass: PIN.mass, mat: 'plastic', at: [x, z, 0], y: 0, view: add('pin') }));

  const m4 = new THREE.Matrix4();
  let kidsOn = true; // 아이방을 안 그릴 땐 아이방 안 장난감도 안 그림(houseRooms — 복도 볼링 핀만)
  function flush() {
    for (const x of list) { bm.setMatrixAt(x.id, m4.compose(x.proxy.position, x.proxy.quaternion, x.size)); bm.setVisibleAt(x.id, x.proxy.visible && (kidsOn || zoneAt(x.proxy.position.x, x.proxy.position.z) !== 'kids')); }
  }
  return { items, flush, mesh: bm, showKids(on: boolean) { if (on !== kidsOn) { kidsOn = on; flush(); } }, setEnv(env: THREE.Texture | null) { mat.envMap = env; mat.needsUpdate = true; } };
}

type Body = { id: string; body: CANNON.Body; broken: boolean; hand: unknown };
const upOf = (q: CANNON.Quaternion) => 1 - 2 * (q.x * q.x + q.z * q.z);
/** 물리 한 걸음마다(catHouse afterSync, 장치 엔진 다음): 꺾인 도미노 잇기 · 블록이 도미노를 치면 줄 방향으로 · 복도 볼링 줄 */
export function createKidsAssist(physics: HousePhysics) {
  const D = RR.domino, BW = RR.bowl;
  const get = (id: string) => physics.byId(id) as unknown as Body | undefined;
  const parts = segs().map((idx) => idx.map((i) => get(`domino${i + 1}`)).filter((x): x is Body => !!x));
  const dirs = kidsDefs().filter((d) => d.kind === 'domino' && d.name.startsWith('domino')).map((d) => (d as { dir: [number, number] }).dir);
  const blocks = Array.from({ length: TOWER.length * 2 }, (_, i) => get(`kblock${i + 1}`)).filter((x): x is Body => !!x);
  const ball = get('bball1');
  const done = new Set<Body>();
  const due = new Map<Body, number>();
  let clock = 0, fellAt = -1;
  function push(b: Body, dx: number, dz: number, v: number) {
    if (b.broken || b.hand || done.has(b)) return;
    done.add(b);
    const body = b.body; body.wakeUp();
    body.updateAABB(); const hh = (body.aabb.upperBound.y - body.aabb.lowerBound.y) / 2;
    body.applyImpulse(new CANNON.Vec3(dx * v * body.mass, 0, dz * v * body.mass), new CANNON.Vec3(0, hh * 0.8, 0));
  }
  return {
    step(dt = 1 / 60) {
      clock += dt;
      // 꺾이는 곳: 앞 조각 끝 개가 기울면 다음 조각 첫 개를 그 조각 방향으로
      for (let k = 0; k + 1 < parts.length; k++) {
        const a = parts[k][parts[k].length - 1], b = parts[k + 1][0];
        if (!a || !b || done.has(b) || upOf(b.body.quaternion) < D.upY || upOf(a.body.quaternion) > D.upY) continue;
        if (!due.has(b)) due.set(b, clock + D.gap);
        if (clock >= due.get(b)!) push(b, dirs[k + 1][0], dirs[k + 1][1], D.push);
      }
      // 블록 탑이 무너지면(블록 하나가 제자리에서 tower 몫 넘게 떨어짐) late 초 뒤 첫 도미노를 침 — 쏟아진 블록이 책상 앞 첫 개 둘레로 떨어짐(E → F 연쇄)
      const d0 = parts[0]?.[0];
      if (d0 && !done.has(d0) && fellAt < 0 && blocks.some((b) => b.body.position.y < S.desk.y - 0.05)) fellAt = clock;
      if (d0 && !done.has(d0) && fellAt >= 0 && clock - fellAt > RR.domino.late) push(d0, dirs[0][0], dirs[0][1], D.push);
      // 블록이 선 도미노에 닿으면 그 도미노를 줄 방향으로
      for (const bl of blocks) {
        const v = bl.body.velocity; if (bl.body.sleepState !== CANNON.Body.AWAKE || v.lengthSquared() < 0.09) continue;
        parts.forEach((p, k) => p.forEach((d) => {
          if (done.has(d) || upOf(d.body.quaternion) < D.upY) return;
          const dx = d.body.position.x - bl.body.position.x, dz = d.body.position.z - bl.body.position.z;
          if (dx * dx + dz * dz < 0.07 * 0.07 && bl.body.position.y < 0.14) push(d, dirs[k][0], dirs[k][1], D.push);
        }));
      }
      // 복도 볼링 줄: 바닥에서 동쪽으로 구르는 공을 가운데 줄로 · 너무 느려지지 않게
      if (ball && !ball.broken && !ball.hand) {
        const p = ball.body.position, v = ball.body.velocity;
        if (p.y < 0.15 && p.x > S.lane.x0 && p.x < S.lane.x1 && p.z < -2.5 && p.z > -3.55 && v.x > 0.25) {
          v.z += (S.lane.z - p.z) * BW.steer * dt * 3 - v.z * BW.steer * dt;
          if (v.x < BW.min) v.x = BW.min;
        }
      }
    },
    /** 장치를 다시 세우면(아빠 치움·새 판) 이어 준 기록도 지움 */
    reset() { done.clear(); due.clear(); fellAt = -1; },
  };
}

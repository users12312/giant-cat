// 안방 와르르 장치(docs/아파트-설계.md 4-4, 11-28) — 장치 엔진은 catChain.ts 그대로(조각 정의만 더함):
//  N 화분 계단(①+④, 주인공): 창 아래 계단식 화분대 3칸 × 화분 3 — 맨 위 칸 화분을 톡 치면 그 칸이 차례로 방 쪽으로 쏟아지고 아래 칸으로 이어짐
//     화분은 바닥에 세게 떨어지면 깨져 흙 자국(catShatter · rules houseMission.shatter.spill)
//  L 화장대 병 쓸기(⑤): 상표 없는 병·통 7(향수병 둘은 유리라 깨짐)
//  O 머리맡 쿠션 줄(①, 12-04): 베개 앞에 세워 기대 둔 장식 쿠션 다섯(뒤 둘 · 앞 셋) — 하나를 치면 옆으로 차례로 쓰러지고 몇 개는 침대 밖으로
// 화분 모양은 house-props(p_plant · p_succulent, 조각도 같은 모델). 병·쿠션은 코드로 만든 깔끔한 저폴리. 그림은 BatchedMesh 하나(안방을 그릴 때만).
// 숫자 shared/rules/bed.ts, 자리 bedWorld.BED_SPOTS.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RULES } from '../../shared/rules';
import type { ItemModel, ItemSpec } from './catItems';
import type { PartDef } from './catChain';
import type { HousePhysics, ItemBody } from './catPhysics';
import { flatGeo } from './catMore';
import { BED_SPOTS as S } from './bedWorld';

const BR = RULES.bed;
/** 칸마다 화분 종류(맨 위 칸 → 아래 칸): s = 다육(작은 흰 화분) · p = 잎 화분 */
const POTS: ('s' | 'p')[][] = [['s', 's', 's'], ['p', 's', 'p'], ['p', 'p', 'p']];
const potIds = () => { let ns = 0, np = 0; return POTS.map((row) => row.map((k) => (k === 's' ? `bsucc${++ns}` : `bpot${++np}`))); };
type Bottle = 'tall' | 'jar' | 'perfume' | 'pump';
const BOTTLES: [Bottle, number][] = [['tall', 0xd9a7a0], ['jar', 0xf1e8d8], ['perfume', 0xd8a55c], ['pump', 0x8fae94], ['perfume', 0xe7c3c8], ['jar', 0xfaf7f1], ['tall', 0x3f5670]];
const bottleIds = () => { const n: Record<string, number> = {}; return BOTTLES.map(([k]) => { const b = k === 'perfume' ? 'bperfume' : k === 'jar' ? 'bjar' : 'bbottle'; n[b] = (n[b] ?? 0) + 1; return `${b}${n[b]}`; }); };
const cushionIds = () => BR.cushions.map((_, i) => `bcushion${i + 1}`);
const CUSH = [0xe2d6c3, 0x9cab95, 0xd6b46e, 0xc38a6a, 0xe2d6c3]; // 귀리 · 세이지 · 겨자 · 테라코타 · 귀리(양 끝 큰 것은 같은 색 한 쌍)
/** 쿠션 자리 [x, z, 방향 도](도미노 차례 = rules bed.cushions 차례): 뒤 줄은 베개(z ≈ 5.6) 바로 앞, 앞 줄은 그 앞에 엇갈려 */
const CUSH_AT: [number, number, number][] = [[5.79, 5.36, -8], [5.92, 5.2, 9], [6.08, 5.04, 0], [6.27, 5.19, -11], [6.37, 5.36, 6]];
/** 쿠션(원점 = 몸 가운데, 세운 꼴): 둥근 상자 → 가장자리로 갈수록 얇아짐(속 채운 쿠션) + 모서리 네 귀가 살짝 뾰족 · 가로 w · 세운 높이 d · 두께 h */
function cushionGeo(w: number, h: number, d: number, c: number) {
  const g = mergeVertices(new RoundedBoxGeometry(w, h, d, 4, Math.min(h * 0.45, 0.05)).deleteAttribute('normal').deleteAttribute('uv'), 1e-4), p = g.getAttribute('position'); // 이음매를 합쳐 부드러운 법선
  for (let i = 0; i < p.count; i++) {
    const u = Math.abs(p.getX(i)) / (w / 2), v = Math.abs(p.getZ(i)) / (d / 2), e = Math.max(u, v);
    p.setY(i, p.getY(i) * (1 - 0.5 * e * e) * (1 - 0.15 * u * v));
  }
  g.rotateX(-Math.PI / 2); // 눕힌 꼴(두께 = y) → 세운 꼴(두께 = z, 높이 = y)
  g.computeVertexNormals();
  return paint(g, c, 0.95);
}

/** 장치 조각(catChain): 화분 칸 셋(같은 무리 → 연쇄 ×3) · 화장대 쓸기 · 머리맡 쿠션 줄 */
export function bedDefs(): PartDef[] {
  const out: PartDef[] = potIds().map((ids, k) => ({ name: `stand${k + 1}`, group: '화분 계단', kind: 'domino', ids, dir: [0, 1] }));
  out.push({ name: 'vanity', group: '화장대 쓸기', kind: 'sweep', ids: bottleIds(), dir: [1, 0], out: [0, -1] });
  out.push({ name: 'cushions', group: '머리맡 쿠션', kind: 'domino', ids: cushionIds(), dir: [0.33, -0.94], wave: true, waveK: BR.cushionWaveK }); // 떨어져 선 쿠션은 서로 못 미니 wave(맞은 것부터 차례로 발치 쪽으로 엎어짐)
  return out;
}

// ---- 코드로 만든 모양(꼭짓점 색 rgb + a = 거칠기) ----
function paint(g: THREE.BufferGeometry, c: number, rough: number) {
  const out = g.index ? g.toNonIndexed() : g, n = out.getAttribute('position').count, col = new Float32Array(n * 4), cc = new THREE.Color(c);
  for (let i = 0; i < n; i++) { col[i * 4] = cc.r; col[i * 4 + 1] = cc.g; col[i * 4 + 2] = cc.b; col[i * 4 + 3] = rough; }
  out.setAttribute('color', new THREE.BufferAttribute(col, 4)); out.deleteAttribute('uv');
  return out;
}
/** p_<src> 모양(색 3) → 색 4(a = 거칠기), 색인 없이 */
function rough4(g: THREE.BufferGeometry, rough: number) {
  const out = g.index ? g.toNonIndexed() : g, c = out.getAttribute('color'), n = out.getAttribute('position').count, col = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { col[i * 4] = c.getX(i); col[i * 4 + 1] = c.getY(i); col[i * 4 + 2] = c.getZ(i); col[i * 4 + 3] = rough; }
  out.setAttribute('color', new THREE.BufferAttribute(col, 4));
  return out;
}
const lathe = (pts: [number, number][], seg: number, c: number, rough: number, y0: number) => paint(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y + y0)), seg), c, rough);
/** 병(원점 = 몸 가운데, 상표 없음): 키 큰 병 · 낮은 크림 통 · 향수병(유리 + 금빛 뚜껑) · 펌프 병 */
function bottleGeo(k: Bottle, c: number) {
  if (k === 'tall') { const h = 0.16, y0 = -h / 2; return mergeGeometries([lathe([[0, 0], [0.022, 0], [0.024, 0.006], [0.024, 0.11], [0.012, 0.13], [0.011, 0.135], [0, 0.135]], 18, c, 0.3, y0), lathe([[0, 0.135], [0.013, 0.135], [0.013, h], [0, h]], 14, 0xf1e8d8, 0.4, y0)], false)!; }
  if (k === 'jar') { const h = 0.06, y0 = -h / 2; return mergeGeometries([lathe([[0, 0], [0.034, 0], [0.036, 0.004], [0.036, 0.038], [0, 0.038]], 22, c, 0.25, y0), lathe([[0, 0.038], [0.037, 0.038], [0.037, h - 0.003], [0.033, h], [0, h]], 22, 0xd9cbb1, 0.35, y0)], false)!; }
  if (k === 'perfume') { const h = 0.1, y0 = -h / 2; return mergeGeometries([paint(new RoundedBoxGeometry(0.06, 0.07, 0.035, 2, 0.01), c, 0.08).translate(0, y0 + 0.035, 0), lathe([[0, 0.07], [0.008, 0.07], [0.008, 0.08], [0.014, 0.08], [0.014, h], [0, h]], 14, 0xc9a45c, 0.25, y0)], false)!; }
  const h = 0.15, y0 = -h / 2; // pump
  return mergeGeometries([lathe([[0, 0], [0.028, 0], [0.03, 0.006], [0.03, 0.1], [0.022, 0.11], [0, 0.11]], 18, c, 0.35, y0), lathe([[0, 0.11], [0.009, 0.11], [0.009, 0.135], [0.006, 0.135], [0.006, h], [0, h]], 10, 0xf3ede2, 0.4, y0),
    paint(new THREE.BoxGeometry(0.03, 0.008, 0.01), 0xf3ede2, 0.4).translate(0.012, y0 + h - 0.004, 0)], false)!;
}
const BOTTLE_SHAPE: Record<Bottle, { r: number; h: number; mass: number }> = { tall: { r: 0.024, h: 0.16, mass: 0.18 }, jar: { r: 0.036, h: 0.06, mass: 0.15 }, perfume: { r: 0.03, h: 0.1, mass: 0.2 }, pump: { r: 0.03, h: 0.15, mass: 0.22 } };

/** 물건(물리 + 그림): 화분 9 · 병 7 · 쿠션 5 → BatchedMesh 하나. models 에 깨질 모델(화분·향수병)을 넣음. flush = 물리 걸음 뒤 자리 옮겨 적기 */
export function buildBedProps(scene: THREE.Scene, props: THREE.Object3D, models: Record<string, ItemModel>) {
  const items: ItemSpec[] = [];
  const src = (name: string) => props.getObjectByName('p_' + name);
  const shardsOf = (name: string) => { const out: THREE.Mesh[] = []; for (let i = 0; ; i++) { const s = props.getObjectByName(`p_${name}_s${i}`); if (!s) break; s.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); }); } return out; };
  const plantRoot = src('plant'), succRoot = src('succulent');
  // 화분 모양(p_ 모델 원점 = 화분 몸통 가운데 = 물리 원점)
  const potGeo = plantRoot ? rough4(flatGeo(plantRoot), 0.45) : paint(new THREE.CylinderGeometry(0.09, 0.07, 0.14, 16), 0xb98466, 0.6);
  const succGeo = succRoot ? rough4(flatGeo(succRoot), 0.35) : paint(new THREE.CylinderGeometry(0.042, 0.035, 0.07, 14), 0xf1e8d8, 0.4);
  const geos: Record<string, THREE.BufferGeometry> = { p: potGeo, s: succGeo };
  BOTTLES.forEach(([k, c], i) => { geos['b' + i] = bottleGeo(k, c); });
  BR.cushions.forEach((c, i) => { geos['c' + i] = cushionGeo(c[0], c[2], c[1], CUSH[i % CUSH.length]); });
  const nv = Object.values(geos).reduce((a, g) => a + g.getAttribute('position').count, 0);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 1 });
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor *= vColor.a;'); };
  mat.customProgramCacheKey = () => 'bed-rough-a';
  const n = 9 + BOTTLES.length + BR.cushions.length;
  const bm = new THREE.BatchedMesh(n, nv, 0, mat);
  bm.name = 'bedProps'; bm.castShadow = false; bm.receiveShadow = false; bm.perObjectFrustumCulled = false;
  const gid = Object.fromEntries(Object.entries(geos).map(([k, g]) => [k, bm.addGeometry(g)]));
  const list: { proxy: THREE.Object3D; id: number }[] = [];
  const add = (geo: string) => { const proxy = new THREE.Object3D(), id = bm.addInstance(gid[geo]); bm.setColorAt(id, new THREE.Color(0xffffff)); list.push({ proxy, id }); return proxy; };
  // N 화분 계단: 칸마다 셋(z 줄)
  const pids = potIds();
  POTS.forEach((row, k) => row.forEach((kind, j) => {
    const id = pids[k][j], sp = S.pots[k], big = kind === 'p';
    items.push({ id, label: big ? '화분' : '작은 화분', shape: big ? { kind: 'cyl', r: 0.09, h: 0.14 } : { kind: 'cyl', r: 0.042, h: 0.07 }, mass: big ? 0.9 : 0.35, mat: 'ceramic', breakable: true,
      at: [sp.x + (big ? 0 : 0.03), sp.z[j], (k * 3 + j) * 40], y: sp.y, view: add(kind) });
    const root = big ? plantRoot : succRoot;
    if (root) models[id] = { obj: root, shards: shardsOf(big ? 'plant' : 'succulent') };
  }));
  // L 화장대 병 줄(앞 끝)
  bottleIds().forEach((id, i) => {
    const [k, c] = BOTTLES[i], sh = BOTTLE_SHAPE[k];
    items.push({ id, label: k === 'perfume' ? '향수병' : k === 'jar' ? '크림 통' : '화장품 병', shape: { kind: 'cyl', r: sh.r, h: sh.h }, mass: sh.mass, mat: k === 'perfume' ? 'ceramic' : 'plastic', breakable: k === 'perfume',
      at: [S.vanity.x[i], S.vanity.z + (i % 2 ? 0.012 : -0.008), i * 25], y: S.vanity.y, view: add('b' + i) });
    if (k === 'perfume') models[id] = { obj: new THREE.Mesh(geos['b' + i], new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1 })), shards: [] };
  });
  // O 머리맡 쿠션 줄(세워 둠)
  cushionIds().forEach((id, i) => {
    const c = BR.cushions[i], [x, z, yaw] = CUSH_AT[i];
    items.push({ id, label: '쿠션', shape: { kind: 'box', x: c[0], y: c[1], z: c[2] }, mass: c[3], mat: 'soft', at: [x, z, yaw], y: S.pillows.y, view: add('c' + i) });
  });
  scene.add(bm);

  const m4 = new THREE.Matrix4();
  let on = true;
  function flush() {
    if (!on) return;
    for (const x of list) { bm.setMatrixAt(x.id, m4.compose(x.proxy.position, x.proxy.quaternion, x.proxy.scale)); bm.setVisibleAt(x.id, x.proxy.visible); }
  }
  return {
    items, flush, meshes: [bm],
    /** 안방을 그릴 때만 그림(houseRooms) */
    show(v: boolean) { if (v === on) return; on = v; bm.visible = v; if (v) flush(); },
    setEnv(env: THREE.Texture | null) { mat.envMap = env; mat.needsUpdate = true; },
  };
}

const upOf = (q: CANNON.Quaternion) => 1 - 2 * (q.x * q.x + q.z * q.z);
/** 물리 한 걸음마다(catHouse afterSync, 장치 엔진 다음): 화분 계단 '물결' — 한 칸이 흔들리면 그 칸 화분을 stagger 초씩 차례로 방 쪽(-x)으로 쏟고,
 *  next 초 뒤 아래 칸도(떨어진 화분이 맞히기 전에도 이어지게). 떨어진 화분은 빨리 재움(깨어 있는 몸 상한을 남김) */
export function createBedAssist(physics: HousePhysics) {
  const P = BR.pots;
  const rows = potIds().map((ids) => ids.map((id) => physics.bodyOf(id)).filter((x): x is ItemBody => !!x));
  const ys = S.pots.map((p) => p.y);
  const t0 = rows.map(() => -1), due = new Map<ItemBody, number>(), fell = new Map<ItemBody, number>();
  let clock = 0, seed = 5;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const stirred = (b: ItemBody) => !b.broken && !b.hand && (upOf(b.body.quaternion) < 0.9 || b.body.position.distanceTo(b.home) > 0.03 || (b.body.sleepState === CANNON.Body.AWAKE && b.body.velocity.length() > 0.2));
  function start(k: number, i0: number) {
    if (t0[k] >= 0) return;
    t0[k] = clock;
    rows[k].forEach((b, j) => { if (!b.broken && !b.hand) due.set(b, clock + Math.abs(j - i0) * P.stagger); });
  }
  const again = new Map<ItemBody, number>(); // 기울였는데 아직 칸 위 제자리 근처면 한 번 더(떨어진 화분에 막히거나 무거운 잎 화분)
  function tip(b: ItemBody, k = 1) {
    if (b.broken || b.hand) return;
    const body = b.body; body.wakeUp();
    fell.set(b, clock);
    if (k === 1) again.set(b, clock + P.again);
    body.velocity.x -= P.kick * k * (0.8 + rnd() * 0.4); body.velocity.y += P.up * k; body.velocity.z += (rnd() - 0.5) * 0.3;
    body.angularVelocity.z += P.spin * (0.8 + rnd() * 0.5); // 위가 방 쪽으로 기울며 떨어짐
  }
  return {
    step(dt = 1 / 60) {
      clock += dt;
      rows.forEach((r, k) => {
        if (t0[k] < 0) { const i = r.findIndex(stirred); if (i >= 0) start(k, i); return; }
        if (k + 1 < rows.length && t0[k + 1] < 0 && clock > t0[k] + r.length * P.stagger + P.next) start(k + 1, 1);
      });
      for (const [b, at] of due) if (clock >= at) { due.delete(b); tip(b); }
      for (const [b, at] of again) if (clock >= at) { again.delete(b); if (!b.broken && !b.hand && b.body.position.distanceTo(b.home) < 0.08) tip(b, P.againK); }
      rows.forEach((r, k) => { for (const b of r) { const t = fell.get(b); if (t === undefined || clock - t < P.settle || b.broken || b.body.sleepState !== CANNON.Body.AWAKE) continue; if (b.body.position.y < ys[k] - 0.1 && b.body.velocity.length() < P.settleV) b.body.sleep(); } });
    },
    /** 장치를 다시 세우면(아빠 치움·새 판) 이어 준 기록도 지움 */
    reset() { t0.fill(-1); due.clear(); fell.clear(); again.clear(); },
    /** 시험: 칸마다 떨어진(또는 깨진) 화분 수 */
    info: () => ({ down: rows.map((r, k) => r.filter((b) => b.broken || b.body.position.y < ys[k] - 0.1).length), t0: t0.map((t) => +t.toFixed(2)), clock: +clock.toFixed(2) }),
  };
}

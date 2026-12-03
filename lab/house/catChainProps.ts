// 거실 와르르 장치 3개(docs/아파트-설계.md 4-1 B·C·D, 11-27 1단계 맛보기) — 책 30권 도미노(catShelf) 말고 더:
//  B 식기 건조대 쏟아짐(④): 싱크 옆 조리대 모퉁이, 접시 6 · 컵 4 가 건조대에 한 덩어리 → 밀면 방 쪽으로 굴러떨어지며 쏟아짐
//  C 식탁 그릇 쓸기(⑤): 아빠가 노트북 자리를 만들려고 아침 그릇을 식탁 앞 끝(거실 쪽)으로 밀어 둠 — 밥그릇·국그릇·반찬 접시(포갬)·유리컵·물주전자·숟가락·젓가락 11개
//     → 하나 치면 줄을 따라 차례로 떨어짐 (12-04 물건 현실성: 예전엔 같은 컵 10개 두 줄)
//  D 택배 상자 탑 → 공 → 생수 묶음(② → ③ → ①): 에어컨 옆 상자 4단 + 꼭대기 고양이 공, 탑 앞에 2 L 생수 여섯 병 묶음 셋(하나는 뜯어 한 병 꺼냄)
//     두 줄로 선 병이 줄마다 도미노 (12-04: 예전엔 500 mL 20개 S 자 — 방 한가운데 굽이친 병 줄은 어거지)
// 접시·컵은 house-props.glb 모델 · 식탁 그릇은 tableware.ts 코드 모양(둘 다 catMore BatchedMesh 에 같이 넣음 = 그리기 호출 그대로). 건조대·상자·생수병·공은 코드로 만든 깔끔한 저폴리(꼭짓점 색 하나, 종류마다 인스턴싱 1번).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { ItemSpec } from './catItems';
import type { More } from './catMore';
import type { PartDef } from './catChain';
import { contactShadow } from './houseLight';
import { BIG_BOTTLE, DISH, bigBottleGeo, dishGeo, type Dish } from './tableware';

const KITCHEN = 0.9, TABLE = 0.72;
// ---- 자리(three 좌표) ----
const RACK = { x: 6.93, z: -1.5, sx: 0.3, sz: 0.44, h: 0.022 }; // 싱크(z -1.2~-0.4) 옆 조리대 모퉁이, 방 쪽 가장자리 x 6.68
/** 식탁 앞 끝(z -0.04, 노트북 앞 z -0.24 까지) 밀어 둔 아침 그릇: [종류, x, z, 방향 도, 쌓인 높이 m, 겉 색] — 반찬 접시 둘은 포개고 숟가락·젓가락은 그 위에 걸침 */
const DISHES: [Dish, number, number, number, number, number][] = [
  ['glass', 3.81, -0.11, 0, 0, 0xcfe2e4],
  ['soup', 3.95, -0.11, 0, 0, 0x9fb69c],
  ['rice', 3.9, -0.235, 0, 0, 0xf4efe6],
  ['soup', 3.87, -0.385, 0, 0, 0x9fb69c],
  ['side', 4.085, -0.12, 0, 0, 0xd08a68],
  ['side', 4.09, -0.118, 0, 0.018, 0xe0b55a],
  ['spoon', 4.075, -0.125, 72, 0.036, 0xc9ccd0],
  ['chop', 4.1, -0.105, 80, 0.036, 0xc9ccd0],
  ['rice', 4.205, -0.135, 0, 0, 0xf4efe6],
  ['glass', 4.3, -0.1, 0, 0, 0xcfe2e4],
  ['jug', 4.425, -0.14, -35, 0, 0xf4eee2],
];
const dishIds = () => { const n: Record<string, number> = {}; return DISHES.map(([k]) => `t${k}${(n[k] = (n[k] ?? 0) + 1)}`); };
const TOWER = { x: 2.7, z: -2.17 }; // 에어컨(x ≤2.48) 오른쪽 벽 앞
const BOXES: [number, number, number, number][] = [[0.4, 0.27, 0.3, 0.6], [0.34, 0.22, 0.26, 0.45], [0.27, 0.18, 0.22, 0.35], [0.21, 0.14, 0.17, 0.25]]; // 가로·높이·깊이·무게(아래 → 위)
// 2 L 생수 묶음(여섯 병 = 2 × 3): 탑 앞(+z, 방 쪽)으로 묶음 셋을 붙여 둠 — 두 줄(x 0.104 간격) · 묶음 사이 gap. 마지막 묶음은 뜯어서 앞 오른쪽 한 병을 꺼냄
const BOTTLE = { mass: 0.7, x: [2.645, 2.749], z0: -1.925, dz: 0.103, gap: 0.035, packs: 3, take: [[2, 1, 2]] as [number, number, number][] }; // take = [묶음, 줄, 칸] 빈 자리
/** 줄마다 병 자리(z 가 작은 쪽 = 탑 쪽부터) */
const BOTTLE_ROWS: [number, number][][] = BOTTLE.x.map((x, row) => {
  const out: [number, number][] = [];
  for (let k = 0; k < BOTTLE.packs; k++) for (let j = 0; j < 3; j++) {
    if (BOTTLE.take.some(([pk, r, c]) => pk === k && r === row && c === j)) continue;
    out.push([x + (k % 2 ? 0.006 : -0.004) * (row ? -1 : 1), BOTTLE.z0 + (k * 3 + j) * BOTTLE.dz + k * BOTTLE.gap]); // 묶음마다 살짝 어긋남
  }
  return out;
});
const BOTTLES = BOTTLE_ROWS.flat();
const bottleRowIds = () => { let n = 0; return BOTTLE_ROWS.map((r) => r.map(() => `bottle${++n}`)); };
/** 두 줄을 섞어 z 차례(탑 쪽 → 방 쪽) */
const bottlesByZ = () => bottleRowIds().flatMap((r, k) => r.map((id, j) => ({ id, z: BOTTLE_ROWS[k][j][1] }))).sort((a, b) => a.z - b.z).map((x) => x.id);
const BALL_R = 0.042;

/** 받침 좌표 안 칸: 접시 4(세움, 면이 ±x) · 컵 3(엎음) */
const PLATE_SLOTS = [-0.11, -0.07, -0.03, 0.01, 0.05, 0.09].map((x) => ({ p: [x, 0.11 + RACK.h / 2, -0.09] as [number, number, number], q: qOf(0, 0, Math.PI / 2) }));
const CUP_SLOTS = [-0.105, -0.035, 0.035, 0.105].map((x) => ({ p: [x, 0.045 + RACK.h / 2 + 0.008, 0.13] as [number, number, number], q: qOf(Math.PI, 0, 0) }));
function qOf(x: number, y: number, z: number): [number, number, number, number] { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)); return [q.x, q.y, q.z, q.w]; }

/** 접시·컵(catMore 모델로 그림) */
export function chainMore(): More[] {
  const out: More[] = [];
  const cupC = [0xefe6d6, 0x9fb69c, 0xd08a68, 0x8fb3c9, 0xe0b55a];
  const zone = { key: 'r', env: 1.7 }; // 건조대: 창을 등져 어두워 보이던 접시 → 주방 빛 탐침 + 반사 세게(그리기 1번 더)
  PLATE_SLOTS.forEach((s, i) => out.push({ id: `rplate${i + 1}`, label: '접시', src: 'plate', gloss: true, zone, color: 0xf8f4ec, shape: { kind: 'cyl', r: 0.11, h: 0.022 }, mass: 0.35, mat: 'ceramic', breakable: true, at: [RACK.x + s.p[0], RACK.z + s.p[2], 0], y: KITCHEN + 0.1 }));
  CUP_SLOTS.forEach((s, i) => out.push({ id: `rcup${i + 1}`, label: '컵', src: 'cup', gloss: true, zone, color: cupC[i], shape: { kind: 'cyl', r: 0.036, h: 0.09 }, mass: 0.2, mat: 'ceramic', breakable: true, at: [RACK.x + s.p[0], RACK.z + s.p[2], 0], y: KITCHEN + 0.1 }));
  const ids = dishIds();
  DISHES.forEach(([k, x, z, yaw, y, c], i) => { const d = DISH[k];
    out.push({ id: ids[i], label: d.label, src: `dish:${k}:${c}`, geo: dishGeo(k, c), gloss: true, shape: d.shape, mass: d.mass, mat: d.breakable ? 'ceramic' : 'plastic', breakable: d.breakable, at: [x, z, yaw], y: TABLE + y }); });
  return out;
}

/** 장치 조각(catChain) */
export function chainDefs(): PartDef[] {
  const bottles = bottleRowIds().flat();
  return [
    { name: 'rack', group: '식기 건조대', kind: 'spill', ids: ['rack', ...PLATE_SLOTS.map((_, i) => `rplate${i + 1}`), ...CUP_SLOTS.map((_, i) => `rcup${i + 1}`)], dir: [-0.97, 0.24], slots: [...PLATE_SLOTS, ...CUP_SLOTS] },
    { name: 'dishes', group: '식탁 그릇', kind: 'sweep', ids: dishIds(), dir: [1, 0], out: [0, 1] },
    { name: 'boxes', group: '상자 탑', kind: 'tower', ids: BOXES.map((_, i) => `cbox${i + 1}`), dir: [0.2, 1] }, // 방 쪽(병 줄 위로)
    { name: 'ball', group: '상자 탑', kind: 'roll', ids: ['cball'], target: bottles, from: 'boxes' },
    { name: 'bottles', group: '상자 탑', kind: 'domino', ids: bottlesByZ(), dir: [0, 1], wave: true }, // 붙어 선 묶음 = 탑 쪽부터 차례 밀기(두 줄 섞어 z 차례)
  ];
}

// ---- 코드로 만든 모양(꼭짓점 색) ----
/** 꼭짓점 색 rgba: a = 거칠기(재질 하나로 골판지·플라스틱·철사를 같이 그림 — 그리기 1번) */
function paint(g: THREE.BufferGeometry, c: number, rough: number) {
  const out = g.index ? g.toNonIndexed() : g, m = out.getAttribute('position').count, col = new Float32Array(m * 4), cc = new THREE.Color(c);
  for (let i = 0; i < m; i++) { col[i * 4] = cc.r; col[i * 4 + 1] = cc.g; col[i * 4 + 2] = cc.b; col[i * 4 + 3] = rough; }
  out.setAttribute('color', new THREE.BufferAttribute(col, 4));
  out.deleteAttribute('uv');
  return out;
}
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0) => g.rotateX(rx).rotateZ(rz).translate(x, y, z);

/** 식기 건조대: 흰 물받이 판 + 회색 철사 테두리·칸 막대(원점 = 물리 판 가운데) */
function rackGeo() {
  const W = 0xd9dcdc, parts: THREE.BufferGeometry[] = [paint(new RoundedBoxGeometry(RACK.sx, RACK.h, RACK.sz, 1, 0.006), 0xf4f1ea, 0.4)];
  const rod = (len: number) => new THREE.CylinderGeometry(0.0035, 0.0035, len, 5, 1, true);
  const y0 = RACK.h / 2, hx = RACK.sx / 2 - 0.01, hz = RACK.sz / 2 - 0.01;
  for (const y of [0.05, 0.11]) { // 둘레 두 줄
    for (const s of [-1, 1]) {
      parts.push(paint(at(rod(RACK.sx - 0.02), 0, y0 + y, s * hz, 0, Math.PI / 2), W, 0.3));
      parts.push(paint(at(rod(RACK.sz - 0.02), s * hx, y0 + y, 0, Math.PI / 2), W, 0.3));
    }
  }
  for (const [x, z] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]]) parts.push(paint(at(rod(0.11), x, y0 + 0.055, z), W, 0.3));
  for (let i = 0; i < 7; i++) for (const z of [-0.19, 0.01]) parts.push(paint(at(rod(0.09), -0.13 + i * 0.04, y0 + 0.045, z), W, 0.3)); // 접시 칸 막대(접시 사이)
  for (const s of CUP_SLOTS) parts.push(paint(at(rod(0.05), s.p[0], y0 + 0.025, 0.13), W, 0.3)); // 컵 꽂이
  return mergeGeometries(parts, false)!;
}
/** 택배 상자(1 × 1 × 1, 크기는 인스턴스 배율): 골판지 + 가운데 테이프 띠 + 옆면 흰 송장 */
function boxGeo() {
  return mergeGeometries([
    paint(new THREE.BoxGeometry(1, 1, 1), 0xc59a68, 0.95),
    paint(new THREE.BoxGeometry(1.004, 1.004, 0.2), 0xe0c79c, 0.55),
    paint(at(new THREE.BoxGeometry(0.34, 0.3, 0.01), -0.18, -0.08, 0.501), 0xf6f3ec, 0.9),
  ], false)!;
}
/** 고양이 공: 크림·주홍 줄(여섯 쪽) */
function ballGeo() {
  const g = new THREE.SphereGeometry(BALL_R, 14, 9).toNonIndexed(), p = g.getAttribute('position'), n = p.count, col = new Float32Array(n * 4);
  const A = new THREE.Color(0xe8734f), B = new THREE.Color(0xf6ead6);
  for (let f = 0; f < n; f += 3) {
    const cx = (p.getX(f) + p.getX(f + 1) + p.getX(f + 2)) / 3, cz = (p.getZ(f) + p.getZ(f + 1) + p.getZ(f + 2)) / 3;
    const c = Math.floor(((Math.atan2(cz, cx) + Math.PI) / (Math.PI * 2)) * 6) % 2 ? A : B;
    for (let k = 0; k < 3; k++) { col[(f + k) * 4] = c.r; col[(f + k) * 4 + 1] = c.g; col[(f + k) * 4 + 2] = c.b; col[(f + k) * 4 + 3] = 0.6; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.deleteAttribute('uv');
  return g;
}

/** 코드로 만든 물건 4종(물리 물건 + 그림). flush = 물리 걸음 뒤 인스턴스 행렬 쓰기 */
export function buildChainProps(scene: THREE.Scene, envAt: (x: number, z: number) => THREE.Texture | null) {
  const items: ItemSpec[] = [];
  const geos = { rack: rackGeo(), box: boxGeo(), ball: ballGeo(), bottle: bigBottleGeo() };
  const nv = Object.values(geos).reduce((a, g) => a + g.getAttribute('position').count, 0);
  const n = 1 + BOXES.length + 1 + BOTTLES.length;
  // 하나의 BatchedMesh(그리기 1번): 거칠기는 꼭짓점 색 a 로
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMap: envAt(4.5, -1), envMapIntensity: 1 });
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor *= vColor.a;'); };
  mat.customProgramCacheKey = () => 'chain-rough-a';
  const bm = new THREE.BatchedMesh(n, nv, 0, mat);
  bm.castShadow = false; bm.receiveShadow = true; bm.perObjectFrustumCulled = false;
  const gid = Object.fromEntries(Object.entries(geos).map(([k, g]) => [k, bm.addGeometry(g)])) as Record<keyof typeof geos, number>;
  const list: { proxy: THREE.Object3D; size: THREE.Vector3; id: number }[] = [];
  const add = (geo: keyof typeof geos, size = new THREE.Vector3(1, 1, 1), tint = 0xffffff) => {
    const proxy = new THREE.Object3D(), id = bm.addInstance(gid[geo]);
    bm.setColorAt(id, new THREE.Color(tint));
    list.push({ proxy, size, id });
    return proxy;
  };
  scene.add(bm);
  // 건조대(물리 = 얇은 판 하나: 속 접시·컵은 catChain 이 붙여 둠)
  items.push({ id: 'rack', label: '식기 건조대', shape: { kind: 'box', x: RACK.sx, y: RACK.h, z: RACK.sz }, mass: 0.7, mat: 'plastic', at: [RACK.x, RACK.z, 0], y: KITCHEN, view: add('rack') });
  // 택배 상자 탑(아래 → 위, 위로 갈수록 살짝 엇갈려 돌림)
  let y = 0;
  BOXES.forEach(([sx, sy, sz, m], i) => {
    const view = add('box', new THREE.Vector3(sx, sy, sz), [0xffffff, 0xf2e6d6, 0xffffff, 0xe9dcc6][i]);
    items.push({ id: `cbox${i + 1}`, label: '택배 상자', shape: { kind: 'box', x: sx, y: sy, z: sz }, mass: m, mat: 'paper', at: [TOWER.x + [0, 0.02, -0.015, 0.01][i], TOWER.z + [0, 0.01, 0, 0.015][i], [0, 6, -5, 9][i]], y, view });
    y += sy + 0.001;
  });
  items.push({ id: 'cball', label: '고양이 공', shape: { kind: 'ball', r: BALL_R }, mass: 0.06, mat: 'yarn', at: [TOWER.x + 0.03, TOWER.z + 0.02, 0], y, view: add('ball') });
  BOTTLES.forEach(([x, z], i) => items.push({ id: `bottle${i + 1}`, label: '생수', shape: { kind: 'cyl', r: BIG_BOTTLE.r, h: BIG_BOTTLE.h }, mass: BOTTLE.mass, mat: 'plastic', at: [x, z, i * 37], y: 0, view: add('bottle') }));
  // 상자 탑 밑 바닥 그늘(움직이지 않는 판 — 무너진 뒤엔 빈 자리 흔적)
  const sh = contactShadow(0.62, 0.48, 0.32); sh.position.set(TOWER.x, 0.003, TOWER.z); scene.add(sh);
  const m4 = new THREE.Matrix4(), sz = new THREE.Vector3();
  function flush() { // 대리 물체 배율(빠른 판 다시 세울 때 통 튀어나옴)도 곱함
    for (const x of list) { bm.setMatrixAt(x.id, m4.compose(x.proxy.position, x.proxy.quaternion, sz.copy(x.size).multiplyScalar(x.proxy.scale.x))); bm.setVisibleAt(x.id, x.proxy.visible); }
  }
  return { items, flush };
}

// 거실 와르르 장치 3개(docs/아파트-설계.md 4-1 B·C·D, 11-27 1단계 맛보기) — 책 30권 도미노(catShelf) 말고 더:
//  B 식기 건조대 쏟아짐(④): 싱크 옆 조리대 모퉁이, 접시 4 · 컵 3 이 건조대에 한 덩어리 → 밀면 방 쪽으로 굴러떨어지며 쏟아짐
//  C 식탁 컵 줄 쓸기(⑤): 식탁 앞(거실 쪽) 가장자리 컵 5개 → 하나 치면 줄을 따라 차례로 떨어짐
//  D 택배 상자 탑 → 공 → 생수병 줄(② → ③ → ①): 에어컨 옆 상자 4단 + 꼭대기 고양이 공, 옆 벽을 따라 생수병 11개
// 접시·컵은 house-props.glb 모델(catMore BatchedMesh 에 같이 넣음 = 그리기 호출 그대로). 건조대·상자·생수병·공은 코드로 만든 깔끔한 저폴리(꼭짓점 색 하나, 종류마다 인스턴싱 1번).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { ItemSpec } from './catItems';
import type { More } from './catMore';
import type { PartDef } from './catChain';
import { contactShadow } from './houseLight';

const KITCHEN = 0.9, TABLE = 0.72;
// ---- 자리(three 좌표) ----
const RACK = { x: 6.93, z: -1.5, sx: 0.3, sz: 0.44, h: 0.022 }; // 싱크(z -1.2~-0.4) 옆 조리대 모퉁이, 방 쪽 가장자리 x 6.68
const CUPS = { x0: 3.84, dx: 0.12, n: 5, z: -0.115 }; // 식탁 앞 가장자리(z -0.05) 안쪽, 거실 쪽을 봄
const TOWER = { x: 2.7, z: -2.17 }; // 에어컨(x ≤2.48) 오른쪽 벽 앞
const BOXES: [number, number, number, number][] = [[0.4, 0.27, 0.3, 0.6], [0.34, 0.22, 0.26, 0.45], [0.27, 0.18, 0.22, 0.35], [0.21, 0.14, 0.17, 0.25]]; // 가로·높이·깊이·무게(아래 → 위)
const BOTTLE = { r: 0.033, h: 0.21, x0: 3.0, dx: 0.115, n: 11, z: -2.24, mass: 0.35 }; // 500 mL 생수병(벽을 따라 줄)
const BALL_R = 0.042;

/** 받침 좌표 안 칸: 접시 4(세움, 면이 ±x) · 컵 3(엎음) */
const PLATE_SLOTS = [-0.1, -0.04, 0.02, 0.08].map((x) => ({ p: [x, 0.11 + RACK.h / 2, -0.09] as [number, number, number], q: qOf(0, 0, Math.PI / 2) }));
const CUP_SLOTS = [-0.08, 0.0, 0.08].map((x) => ({ p: [x, 0.045 + RACK.h / 2 + 0.008, 0.13] as [number, number, number], q: qOf(Math.PI, 0, 0) }));
function qOf(x: number, y: number, z: number): [number, number, number, number] { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)); return [q.x, q.y, q.z, q.w]; }

/** 접시·컵(catMore 모델로 그림) */
export function chainMore(): More[] {
  const out: More[] = [];
  const cupC = [0xefe6d6, 0x9fb69c, 0xd08a68, 0x8fb3c9, 0xe0b55a];
  PLATE_SLOTS.forEach((s, i) => out.push({ id: `rplate${i + 1}`, label: '접시', src: 'plate', gloss: true, color: 0xf8f4ec, shape: { kind: 'cyl', r: 0.11, h: 0.022 }, mass: 0.35, mat: 'ceramic', breakable: true, at: [RACK.x + s.p[0], RACK.z + s.p[2], 0], y: KITCHEN + 0.1 }));
  CUP_SLOTS.forEach((s, i) => out.push({ id: `rcup${i + 1}`, label: '컵', src: 'cup', gloss: true, color: cupC[i], shape: { kind: 'cyl', r: 0.036, h: 0.09 }, mass: 0.2, mat: 'ceramic', breakable: true, at: [RACK.x + s.p[0], RACK.z + s.p[2], 0], y: KITCHEN + 0.1 }));
  for (let i = 0; i < CUPS.n; i++) out.push({ id: `tcup${i + 1}`, label: '컵', src: 'cup', gloss: true, color: cupC[(i + 2) % cupC.length], shape: { kind: 'cyl', r: 0.036, h: 0.09 }, mass: 0.2, mat: 'ceramic', breakable: true, at: [CUPS.x0 + i * CUPS.dx, CUPS.z, 30 * i], y: TABLE });
  return out;
}

/** 장치 조각(catChain) */
export function chainDefs(): PartDef[] {
  const bottles = Array.from({ length: BOTTLE.n }, (_, i) => `bottle${i + 1}`);
  return [
    { name: 'rack', group: '식기 건조대', kind: 'spill', ids: ['rack', ...PLATE_SLOTS.map((_, i) => `rplate${i + 1}`), ...CUP_SLOTS.map((_, i) => `rcup${i + 1}`)], dir: [-0.97, 0.24], slots: [...PLATE_SLOTS, ...CUP_SLOTS] },
    { name: 'cups', group: '식탁 컵 줄', kind: 'sweep', ids: Array.from({ length: CUPS.n }, (_, i) => `tcup${i + 1}`), dir: [1, 0], out: [0, 1] },
    { name: 'boxes', group: '상자 탑', kind: 'tower', ids: BOXES.map((_, i) => `cbox${i + 1}`), dir: [1, -0.04] },
    { name: 'ball', group: '상자 탑', kind: 'roll', ids: ['cball'], target: bottles, from: 'boxes' },
    { name: 'bottles', group: '상자 탑', kind: 'domino', ids: bottles, dir: [1, 0] },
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
  for (const x of [-0.13, -0.07, -0.01, 0.05, 0.11]) for (const z of [-0.19, 0.01]) parts.push(paint(at(rod(0.09), x, y0 + 0.045, z), W, 0.3)); // 접시 칸 막대
  for (const x of [-0.08, 0, 0.08]) parts.push(paint(at(rod(0.05), x, y0 + 0.025, 0.13), W, 0.3)); // 컵 꽂이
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
/** 500 mL 생수병(회전체): 맑은 하늘빛 몸 · 파란 띠 · 파란 뚜껑 */
function bottleGeo() {
  const r = BOTTLE.r, h = BOTTLE.h, hb = h / 2;
  const ring = (pts: [number, number][], c: number, rough = 0.15) => paint(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y - hb)), 9), c, rough);
  return mergeGeometries([
    ring([[0, 0], [r * 0.82, 0], [r, 0.012], [r, 0.075]], 0xcfe6ee),
    ring([[r * 1.01, 0.075], [r * 1.01, 0.125]], 0x5f9fd6, 0.45),
    ring([[r, 0.125], [r, 0.15], [r * 0.5, 0.18], [0.0125, 0.188]], 0xcfe6ee),
    ring([[0.014, 0.188], [0.014, h], [0, h]], 0x2f6fb8, 0.5),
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
  const geos = { rack: rackGeo(), box: boxGeo(), ball: ballGeo(), bottle: bottleGeo() };
  const nv = Object.values(geos).reduce((a, g) => a + g.getAttribute('position').count, 0);
  const n = 1 + BOXES.length + 1 + BOTTLE.n;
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
  for (let i = 0; i < BOTTLE.n; i++) items.push({ id: `bottle${i + 1}`, label: '생수병', shape: { kind: 'cyl', r: BOTTLE.r, h: BOTTLE.h }, mass: BOTTLE.mass, mat: 'plastic', at: [BOTTLE.x0 + i * BOTTLE.dx, BOTTLE.z, i * 37], y: 0, view: add('bottle') });
  // 상자 탑 밑 바닥 그늘(움직이지 않는 판 — 무너진 뒤엔 빈 자리 흔적)
  const sh = contactShadow(0.62, 0.48, 0.32); sh.position.set(TOWER.x, 0.003, TOWER.z); scene.add(sh);
  const m4 = new THREE.Matrix4();
  function flush() {
    for (const x of list) { bm.setMatrixAt(x.id, m4.compose(x.proxy.position, x.proxy.quaternion, x.size)); bm.setVisibleAt(x.id, x.proxy.visible); }
  }
  return { items, flush };
}

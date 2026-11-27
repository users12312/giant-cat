// 서재 와르르 장치(docs/아파트-설계.md 4-3, 11-28) — 장치 엔진은 catChain.ts 그대로(조각 정의만 더함):
//  I 큰 책장 쏟아짐(④→①, '책 도미노의 큰형'): 5칸마다 책 10권 줄 → 한 칸이 기울면 아래 칸 시작 책을 침(계단처럼 이어짐: 맨 위 → 맨 아래)
//     기운 책은 대부분 방 쪽으로 밀려 칸 밖으로 쏟아짐(나머지는 칸에 기대 남음). 깨어 있는 몸은 물리 상한(maxAwake)이 지킴 — 칸이 차례로 깨어남
//  J 책상 쓸기(⑤): 책상 앞 끝 머그·연필꽂이·펜 넷·공책 둘
//  K 서류 상자 탑(②): 책상 동쪽 끝 옆 바닥 크래프트 상자 다섯
// 책은 거실 선반과 같은 모델(house-props p_sbook_cover·pages, 인스턴싱 둘). 책상 물건·상자는 코드로 만든 깔끔한 저폴리(BatchedMesh 하나).
// 숫자 shared/rules/study.ts, 자리 studyWorld.STUDY_SPOTS.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RULES } from '../../shared/rules';
import { bakedGeometry, type ItemSpec } from './catItems';
import type { PartDef } from './catChain';
import type { HousePhysics } from './catPhysics';
import { CASE, STUDY_SPOTS as S } from './studyWorld';

const SR = RULES.study;
const COVERS = [0x7d8f74, 0xddd0b6, 0xb0674a, 0x3f5670, 0xcf9f55, 0x9aa58c, 0xc98f8f, 0x5f7f9e, 0xe8dcc4, 0xa45b4c];
const PEN = [0x3f5670, 0xcf9f55, 0xb0674a, 0x34363a];
type Kind = 'mug' | 'pencup' | 'pen' | 'note';
const DESK_KINDS: Kind[] = ['mug', 'pencup', 'pen', 'pen', 'note', 'pen', 'pen', 'note'];

/** 칸마다 책 치수(같은 씨앗 → 판마다 같음): [두께, 높이, 깊이] */
function bookSizes() {
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const B = SR.books;
  return S.rows.map(() => Array.from({ length: B.n }, () => [B.t0 + rnd() * (B.t1 - B.t0), B.h0 + rnd() * (B.h1 - B.h0), B.d0 + rnd() * (B.d1 - B.d0)] as [number, number, number]));
}
const SIZES = bookSizes();
/** 칸 r 의 책 id(x 가 작은 쪽부터) */
const rowIds = (r: number) => SIZES[r].map((_, i) => `sbook${r * SR.books.n + i + 1}`);
const deskIds = () => DESK_KINDS.map((k, i) => `d${k}${DESK_KINDS.slice(0, i + 1).filter((q) => q === k).length}`);
const fileIds = () => Array.from({ length: SR.files.n }, (_, i) => `sfile${i + 1}`);

/** 장치 조각(catChain): 책장 칸 다섯(같은 무리 → 연쇄 ×5) · 책상 쓸기 · 서류 상자 탑 */
export function studyDefs(): PartDef[] {
  const out: PartDef[] = S.rows.map((r, k) => ({ name: `case${k + 1}`, group: '책장 와르르', kind: 'domino', ids: rowIds(k), dir: [r.dir, 0] }));
  out.push({ name: 'desk', group: '책상 쓸기', kind: 'sweep', ids: deskIds(), dir: [1, 0], out: [0, 1] });
  out.push({ name: 'files', group: '서류 상자 탑', kind: 'tower', ids: fileIds(), dir: [-0.83, 0.55], alt: [0, 1] });
  return out;
}

// ---- 코드로 만든 모양(꼭짓점 색 rgb + a = 거칠기) ----
function paint(g: THREE.BufferGeometry, c: number, rough: number) {
  const out = g.index ? g.toNonIndexed() : g, n = out.getAttribute('position').count, col = new Float32Array(n * 4), cc = new THREE.Color(c);
  for (let i = 0; i < n; i++) { col[i * 4] = cc.r; col[i * 4 + 1] = cc.g; col[i * 4 + 2] = cc.b; col[i * 4 + 3] = rough; }
  out.setAttribute('color', new THREE.BufferAttribute(col, 4)); out.deleteAttribute('uv');
  return out;
}
const lathe = (pts: [number, number][], seg: number, c: number, rough: number, y0: number) => paint(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y + y0)), seg), c, rough);
/** 머그(원점 = 몸 가운데): 세이지 유약 몸 + 손잡이 + 크림 안쪽 */
function mugGeo() {
  const h = 0.095, r = 0.042, y0 = -h / 2;
  const body = lathe([[0, 0], [r * 0.85, 0], [r, 0.008], [r, h], [r * 0.9, h], [r * 0.9, 0.012], [0, 0.012]], 24, 0x8fae94, 0.25, y0);
  const handle = paint(new THREE.TorusGeometry(0.024, 0.007, 8, 16, Math.PI), 0x8fae94, 0.25).rotateZ(-Math.PI / 2).translate(r, 0, 0);
  return mergeGeometries([body, handle], false)!;
}
/** 연필꽂이(먹색 원통) + 연필 셋(색 다르게, 위로 7 cm 나옴) */
function pencupGeo() {
  const h = 0.1, r = 0.038, y0 = -h / 2;
  const parts = [lathe([[0, 0], [r, 0], [r, h], [r * 0.88, h], [r * 0.88, 0.01], [0, 0.01]], 20, 0x34363a, 0.5, y0)];
  [[-0.012, 0.008, 0.15, 0xcf9f55], [0.012, -0.004, -0.1, 0xb0674a], [0.0, -0.014, 0.05, 0x3f5670]].forEach(([dx, dz, tilt, c]) => {
    const p = paint(new THREE.CylinderGeometry(0.0045, 0.0045, 0.16, 6), c, 0.5);
    const tip = paint(new THREE.ConeGeometry(0.0045, 0.014, 6), 0xe8d2ab, 0.6).translate(0, 0.087, 0);
    parts.push(mergeGeometries([p, tip], false)!.rotateZ(tilt).translate(dx, y0 + 0.09, dz));
  });
  return mergeGeometries(parts, false)!;
}
/** 볼펜(누운, 길이 = z): 육각 몸 + 끝 */
function penGeo() {
  const body = paint(new THREE.CylinderGeometry(0.0045, 0.0045, 0.13, 6), 0xffffff, 0.4);
  const cap = paint(new THREE.ConeGeometry(0.0045, 0.02, 6), 0xd9d6cf, 0.3).translate(0, 0.075, 0);
  return mergeGeometries([body, cap], false)!.rotateX(Math.PI / 2);
}
/** 공책(누운): 표지 + 크림 속지 */
function noteGeo(c: number) {
  return mergeGeometries([paint(new RoundedBoxGeometry(0.15, 0.014, 0.21, 1, 0.003), c, 0.8), paint(new THREE.BoxGeometry(0.142, 0.01, 0.205), 0xefe7d6, 0.9).translate(0.005, 0, 0)], false)!;
}
/** 서류 상자(크래프트 + 앞뒤 손잡이 구멍) */
function fileGeo() {
  const F = SR.files;
  const box = paint(new RoundedBoxGeometry(F.x, F.y, F.z, 2, 0.008), 0xb99872, 0.85);
  const holes = [-1, 1].map((s) => paint(new RoundedBoxGeometry(0.09, 0.026, 0.004, 1, 0.002), 0x4a3a2c, 0.9).translate(0, F.y * 0.18, s * (F.z / 2 + 0.0015)));
  const lid = paint(new THREE.BoxGeometry(F.x - 0.01, 0.004, F.z - 0.01), 0xc7a882, 0.85).translate(0, F.y / 2 + 0.001, 0);
  return mergeGeometries([box, ...holes, lid], false)!;
}

/** 물건(물리 + 그림): 책(인스턴싱 둘) · 책상 물건·상자(BatchedMesh 하나). flush = 물리 걸음 뒤 자리 옮겨 적기 */
export function buildStudyProps(scene: THREE.Scene, props: THREE.Object3D) {
  const items: ItemSpec[] = [];
  // I 책장 책: 칸 줄마다 x 오름차순으로 촘촘히
  const books: { proxy: THREE.Object3D; size: THREE.Vector3 }[] = [];
  S.rows.forEach((r, k) => {
    const sz = SIZES[k], y = CASE.rows[r.row], span = sz.reduce((a, s) => a + s[0], 0) + SR.books.gap * (sz.length - 1);
    let x = (r.x0 + r.x1) / 2 - span / 2;
    sz.forEach(([t, h, d], i) => {
      const proxy = new THREE.Object3D();
      books.push({ proxy, size: new THREE.Vector3(t, h, d) });
      x += t / 2;
      items.push({ id: `sbook${k * SR.books.n + i + 1}`, label: '책', shape: { kind: 'box', x: t, y: h, z: d }, mass: 0.25 + h * 0.8, mat: 'paper', at: [x, S.front + d / 2, 0], y, view: proxy });
      x += t / 2 + SR.books.gap;
    });
  });
  const meshIn = (name: string) => { let m: THREE.Mesh | undefined; props.getObjectByName(name)?.traverse((o) => { if (!m && (o as THREE.Mesh).isMesh) m = o as THREE.Mesh; }); return m; };
  const inst = (src: THREE.Mesh | undefined, tint: boolean) => {
    if (!src) return null;
    const im = new THREE.InstancedMesh(bakedGeometry(src), (src.material as THREE.MeshStandardMaterial).clone(), books.length);
    im.castShadow = false; im.receiveShadow = false; im.frustumCulled = false; im.name = 'studyBooks';
    if (tint) books.forEach((_, i) => im.setColorAt(i, new THREE.Color(COVERS[(i * 7) % COVERS.length]).offsetHSL(0, 0, ((i * 5) % 3 - 1) * 0.04)));
    scene.add(im);
    return im;
  };
  const covers = inst(meshIn('p_sbook_cover'), true), pages = inst(meshIn('p_sbook_pages'), false);
  // J 책상 물건 · K 서류 상자(BatchedMesh 하나)
  const geos = { mug: mugGeo(), pencup: pencupGeo(), pen: penGeo(), noteA: noteGeo(0xb0674a), noteB: noteGeo(0x3f5670), file: fileGeo() };
  const nv = Object.values(geos).reduce((a, g) => a + g.getAttribute('position').count, 0);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 1 });
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor *= vColor.a;'); };
  mat.customProgramCacheKey = () => 'study-rough-a';
  const bm = new THREE.BatchedMesh(DESK_KINDS.length + SR.files.n, nv, 0, mat);
  bm.name = 'studyProps'; bm.castShadow = false; bm.receiveShadow = false; bm.perObjectFrustumCulled = false;
  const gid = Object.fromEntries(Object.entries(geos).map(([k, g]) => [k, bm.addGeometry(g)])) as Record<keyof typeof geos, number>;
  const list: { proxy: THREE.Object3D; id: number }[] = [];
  const add = (geo: keyof typeof geos, tint = 0xffffff) => { const proxy = new THREE.Object3D(), id = bm.addInstance(gid[geo]); bm.setColorAt(id, new THREE.Color(tint)); list.push({ proxy, id }); return proxy; };
  const ids = deskIds();
  let pens = 0, notes = 0;
  DESK_KINDS.forEach((k, i) => {
    const x = S.desk.x[i], z = S.desk.z, id = ids[i], y = S.desk.y;
    if (k === 'mug') items.push({ id, label: '아빠 머그', shape: { kind: 'cyl', r: 0.042, h: 0.095 }, mass: 0.32, mat: 'ceramic', at: [x, z, 200], y, view: add('mug') });
    else if (k === 'pencup') items.push({ id, label: '연필꽂이', shape: { kind: 'cyl', r: 0.038, h: 0.1 }, mass: 0.22, mat: 'plastic', at: [x, z, 30], y, view: add('pencup') });
    else if (k === 'pen') items.push({ id, label: '볼펜', shape: { kind: 'box', x: 0.009, y: 0.009, z: 0.15 }, mass: 0.02, mat: 'plastic', at: [x, z + 0.04, (pens % 2 ? 1 : -1) * 8], y, view: add('pen', PEN[pens++ % PEN.length]) });
    else items.push({ id, label: '공책', shape: { kind: 'box', x: 0.15, y: 0.014, z: 0.21 }, mass: 0.2, mat: 'paper', at: [x, z + 0.025, notes ? -6 : 4], y, view: add(notes++ ? 'noteB' : 'noteA') });
  });
  const F = SR.files;
  fileIds().forEach((id, i) => items.push({ id, label: '서류 상자', shape: { kind: 'box', x: F.x, y: F.y, z: F.z }, mass: F.mass, mat: 'paper', at: [S.files.x + (i % 2 ? 0.006 : -0.004), S.files.z + (i % 3 - 1) * 0.005, (i % 2 ? 4 : -3)], y: i * (F.y + 0.0005), view: add('file') }));
  scene.add(bm);

  const m4 = new THREE.Matrix4(), zero = new THREE.Vector3();
  let on = true;
  function flush() {
    if (!on) return;
    books.forEach((b, i) => { m4.compose(b.proxy.position, b.proxy.quaternion, b.proxy.visible ? b.size : zero); covers?.setMatrixAt(i, m4); pages?.setMatrixAt(i, m4); });
    if (covers) covers.instanceMatrix.needsUpdate = true;
    if (pages) pages.instanceMatrix.needsUpdate = true;
    for (const x of list) { bm.setMatrixAt(x.id, m4.compose(x.proxy.position, x.proxy.quaternion, x.proxy.scale)); bm.setVisibleAt(x.id, x.proxy.visible); }
  }
  const meshes: THREE.Object3D[] = [covers, pages, bm].filter((m) => !!m) as THREE.Object3D[];
  return {
    items, flush, meshes,
    /** 서재를 그릴 때만 그림(houseRooms) */
    show(v: boolean) { if (v === on) return; on = v; for (const m of meshes) m.visible = v; if (v) flush(); },
    setEnv(env: THREE.Texture | null) { for (const m of meshes) { const mm = (m as THREE.Mesh).material as THREE.MeshStandardMaterial; mm.envMap = env; mm.needsUpdate = true; } },
  };
}

type Body = { id: string; body: CANNON.Body; broken: boolean; hand: unknown; home: CANNON.Vec3 };
const upOf = (q: CANNON.Quaternion) => 1 - 2 * (q.x * q.x + q.z * q.z);
/** 물리 한 걸음마다(catHouse afterSync, 장치 엔진 다음): 책장 칸마다 '물결'(움직인 책에서 양옆으로 stagger 초씩 차례로 기울임 — 촘촘한 책 줄은 물리만으로는 중간에 멈춤)
 *  · 기운 책 일부는 방 쪽으로 쏟음 · 한 칸 물결이 끝나면 next 초 뒤 아래 칸 시작 끝에서 물결(계단처럼 맨 아래까지) · 책장 위에서 앞발 = 맨 윗줄 톡.
 *  칸이 차례로 깨어나서 깨어 있는 몸이 한꺼번에 몰리지 않음(물리 상한 maxAwake 도 지킴).
 *  cat = 고양이 발 자리·방향·앞발 중인가(책장 위 앞 끝에서 앞발을 내리면 맨 윗줄의 가까운 책을 침 — 칸 안은 위에서 안 닿음) */
export function createStudyAssist(physics: HousePhysics, cat?: () => { x: number; z: number; ground: number; yaw: number; paw: boolean }) {
  const C = SR.cascade;
  const rows = S.rows.map((_, k) => rowIds(k).map((id) => physics.bodyOf(id) as unknown as Body | undefined).filter((x): x is Body => !!x));
  const t0 = rows.map(() => -1), due = new Map<Body, { at: number; dir: number; low: number }>();
  const fell = new Map<Body, number>(); // 기울인 때(떨어져 바닥 더미가 되면 빨리 재움 — 깨어 있는 몸 상한을 다음 칸에 남김)
  const ys = S.rows.map((r) => CASE.rows[r.row]);
  let clock = 0, seed = 7, pawWas = false;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const tipped = (b: Body) => b.broken || upOf(b.body.quaternion) < C.tipY || b.body.position.y < b.home.y - 0.08;
  const stirred = (b: Body) => !b.broken && !b.hand && (tipped(b) || (b.body.sleepState === CANNON.Body.AWAKE && b.body.velocity.length() > 0.15));
  /** 칸 k 물결 시작: i0 번째 책부터 양옆으로(줄 끝이면 한쪽으로) */
  function start(k: number, i0: number) {
    if (t0[k] >= 0) return;
    t0[k] = clock;
    rows[k].forEach((b, j) => { if (!b.broken && !b.hand) due.set(b, { at: clock + Math.abs(j - i0) * C.stagger, dir: j === i0 ? (i0 === 0 ? 1 : i0 === rows[k].length - 1 ? -1 : S.rows[k].dir) : Math.sign(j - i0), low: 4 - S.rows[k].row }); });
  }
  /** 한 권 기울임(줄 방향으로 넘어지게) · spill 몫은 방 쪽(-z)으로 밀어 칸 밖으로 */
  function tip(b: Body, dir: number, low: number) {
    if (b.broken || b.hand) return;
    const body = b.body, v = body.velocity, w = body.angularVelocity; body.wakeUp();
    fell.set(b, clock);
    v.x += dir * C.slide; w.z += -dir * (C.spin + rnd() * 2);
    if (rnd() < C.spill) { v.z -= (C.out + rnd() * C.outJit) * (1 + low * C.lowOut); v.y += C.up + low * C.lowUp; w.x -= 5 + rnd() * 4; } // 앞으로 엎어지며 칸 밖으로(아래 칸일수록 앞에 쌓인 책 더미를 넘게 세게)
  }
  function topPaw() {
    const c = cat?.(); const on = !!c?.paw; const fresh = on && !pawWas; pawWas = on;
    if (!fresh || !c || c.ground < CASE.h - 0.06 || c.x < CASE.x0 - 0.05 || c.x > CASE.x1 + 0.05 || Math.cos(c.yaw) > 0.2) return;
    const r = rows[0];
    let best = -1, bd = 9;
    r.forEach((b, j) => { const d = Math.abs(b.body.position.x - c.x); if (!b.broken && !b.hand && !tipped(b) && d < bd) { bd = d; best = j; } });
    if (best >= 0) start(0, best);
  }
  return {
    step(dt = 1 / 60) {
      clock += dt;
      topPaw();
      rows.forEach((r, k) => {
        if (t0[k] < 0) { const i = r.findIndex(stirred); if (i >= 0) start(k, i); return; } // 고양이·떨어진 책이 건드림 → 그 책부터
        // 물결이 다 지나가면 next 초 뒤 아래 칸 시작 끝
        if (k + 1 < rows.length && t0[k + 1] < 0 && clock > t0[k] + r.length * C.stagger + C.next) {
          const n = rows[k + 1].length; start(k + 1, S.rows[k + 1].dir > 0 ? 0 : n - 1);
        }
      });
      for (const [b, d] of due) if (clock >= d.at) { due.delete(b); tip(b, d.dir, d.low); }
      // 쏟아져 칸 아래로 떨어진 책: settle 초 지나 거의 멈추면 바로 재움(바닥 더미가 꼼지락대며 깨어 있는 몸을 차지하지 않게)
      rows.forEach((r, k) => { for (const b of r) { const t = fell.get(b); if (t === undefined || clock - t < C.settle || b.body.sleepState !== CANNON.Body.AWAKE) continue; if (b.body.position.y < ys[k] - 0.1 && b.body.velocity.length() < C.settleV) b.body.sleep(); } });
    },
    /** 장치를 다시 세우면(아빠 치움·새 판) 이어 준 기록도 지움 */
    reset() { t0.fill(-1); due.clear(); fell.clear(); },
    /** 시험: 칸마다 기운 책 수 */
    info: () => ({ tipped: rows.map((r) => r.filter(tipped).length), t0: t0.map((t) => +t.toFixed(2)), due: due.size, clock: +clock.toFixed(2) }),
  };
}

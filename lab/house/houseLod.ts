// 보이는 세상 삼각형 줄이기(11-27, 예산 세상 5만): 멀리 있는 모양은 meshoptimizer 로 줄인 모양으로 그림.
//  줄인 모양 = 같은 꼭짓점(색·UV·라이트맵 그대로)에 색인만 다름 → 바꾸는 기준은 '줄인 모양의 어긋남(m)이 화면에서 lod.px 픽셀 아래'(눈에 안 보임).
//  · 물건 하나(Mesh·InstancedMesh): 모양을 통째로 바꿔 끼움  · BatchedMesh: 인스턴스마다 줄인 모양 id 로 바꿈
//  · 큰 구운 방 덩어리(거실·아이방 가구 한 덩어리): cell m 칸으로 나눠 칸마다 화면 밖이면 빼고 칸마다 단계를 골라 색인 하나로 다시 씀(그리기 호출 그대로)
//    (구운 방에서 숨긴 큰 물건 자리 = 한 점으로 접힌 삼각형도 이때 빠짐)
//  만들기는 판이 시작된 뒤 화면마다 조금씩(slice ms). 문틈 그림·빛 탐침을 찍기 전엔 full() = 모두 원래대로. `?lod=0` = 끔(견주기). 숫자 RULES.rooms.lod
import * as THREE from 'three';
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';
import { RULES } from '../../shared/rules';

const L = RULES.rooms.lod;
type Lvl = { idx: Uint32Array; err: number };
const _v = new THREE.Vector3(), _s = new THREE.Sphere(), _m = new THREE.Matrix4(), _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sz = new THREE.Vector2();

/** 꼭짓점 묶음(위치 + 무게 줄 속성)을 줄인 단계들. 위치 단위 = scale 곱하면 m. lock = 가장자리 고정(칸 사이 틈 막기) */
function levels(pos: Float32Array, att: Float32Array | null, aw: number[], idx: Uint32Array, scale: number, lock: boolean): Lvl[] {
  const out: Lvl[] = [];
  let prev = idx.length;
  const flags: ('ErrorAbsolute' | 'LockBorder')[] = lock ? ['ErrorAbsolute', 'LockBorder'] : ['ErrorAbsolute'];
  for (const r of L.ratios) {
    const want = Math.max(3, Math.floor(idx.length * r / 3) * 3);
    const [res, err] = att
      ? S.simplifyWithAttributes(idx, pos, 3, att, aw.length, aw, null, want, L.maxErr / scale, flags)
      : S.simplify(idx, pos, 3, want, L.maxErr / scale, flags);
    if (res.length > prev * L.keep || res.length < 3) break; // 거의 안 줄면 그만
    out.push({ idx: res, err: err * scale });
    prev = res.length;
  }
  return out;
}
/** 속성 → Float32(양자화 풀기). 없으면 null */
function f32(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined, n: number) {
  if (!a) return null;
  const o = new Float32Array(n * a.itemSize);
  for (let i = 0; i < n; i++) for (let k = 0; k < a.itemSize; k++) o[i * a.itemSize + k] = a.getComponent(i, k);
  return o;
}
/** 무게 줄 속성(법선·UV·라이트맵 UV·색)을 한 줄로 */
function attrs(g: THREE.BufferGeometry, n: number, gloss = 1) {
  const parts: [Float32Array, number, number][] = [];
  const add = (name: string, w: number) => { const a = g.getAttribute(name) as THREE.BufferAttribute | undefined; const f = f32(a, n); if (f && a) parts.push([f, a.itemSize, w]); };
  add('normal', L.wNormal * gloss); add('uv', L.wUv); add('uv1', L.wUv1); add('color', L.wColor);
  if (!parts.length) return { att: null, aw: [] as number[] };
  const st = parts.reduce((s, p) => s + p[1], 0), att = new Float32Array(n * st), aw: number[] = [];
  for (const p of parts) for (let k = 0; k < p[1]; k++) aw.push(p[2]);
  for (let i = 0; i < n; i++) { let o = 0; for (const p of parts) { for (let k = 0; k < p[1]; k++) att[i * st + o + k] = p[0][i * p[1] + k]; o += p[1]; } }
  return { att, aw };
}
/** 반사가 보이는 재질(표준 재질 거칠기 glossRough 아래) → 법선을 더 지킴 */
const glossy = (m: THREE.Material) => ((m as THREE.MeshStandardMaterial).roughness ?? 1) < L.glossRough;
/** 거울 같은 구운 방 반사(houseRoom addGloss = 셰이더 손질: 검은 펜던트·상판·타일) → 조금만 줄여도 반사 무늬가 바뀌어 줄이지 않음 */
const mirror = (m: THREE.Material) => m.type === 'MeshBasicMaterial' && m.onBeforeCompile.toString().length > 40;
const maxScale = (o: THREE.Object3D) => { o.updateWorldMatrix(true, false); return o.matrixWorld.getMaxScaleOnAxis(); };
const triCount = (g: THREE.BufferGeometry) => (g.index ? g.index.count : 0) / 3;

type Single = { mesh: THREE.Mesh; geos: THREE.BufferGeometry[]; errs: number[]; r: number; c: THREE.Vector3; cur: number };
type Batch = { bm: THREE.BatchedMesh; inst: { id: number; ids: number[]; errs: number[]; r: number; cur: number }[] };
type Chunk = { box: THREE.Box3; lv: Uint32Array[]; errs: number[] };
type Chunked = { mesh: THREE.Mesh; chunks: Chunk[]; pick: Int8Array; idx: THREE.BufferAttribute };

export function createLod(o: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; skip: THREE.Object3D[] }) {
  const on = new URLSearchParams(location.search).get('lod') !== '0';
  const singles: Single[] = [], batches: Batch[] = [], chunked: Chunked[] = [];
  const geoCache = new Map<THREE.BufferGeometry, { geos: THREE.BufferGeometry[]; errs: number[] }>();
  const queue: (() => void)[] = [];
  let ready = false, built = 0, forced = false;
  void S.ready.then(() => { ready = true; });

  /** 물건 하나: 줄인 모양(같은 속성 + 다른 색인) 단계 */
  function single(mesh: THREE.Mesh) {
    const g = mesh.geometry;
    let c = geoCache.get(g);
    if (!c) {
      const n = g.getAttribute('position').count, pos = f32(g.getAttribute('position') as THREE.BufferAttribute, n)!;
      const { att, aw } = attrs(g, n, glossy(mesh.material as THREE.Material) ? L.glossK : 1); // 반질한 면은 법선(반사)을 더 지킴
      const sc = maxScale(mesh) || 1; // gltfpack 양자화 = 마디 크기에 단위가 숨어 있음
      const lv = levels(pos, att, aw, new Uint32Array(g.index!.array), sc, false).map((l) => ({ ...l, err: l.err / sc }));
      if (!g.boundingSphere) g.computeBoundingSphere();
      const geos = [g, ...lv.map((l) => {
        const q = new THREE.BufferGeometry();
        for (const [k, a] of Object.entries(g.attributes)) q.setAttribute(k, a);
        q.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(l.idx) : l.idx, 1));
        q.boundingSphere = g.boundingSphere!.clone(); if (g.boundingBox) q.boundingBox = g.boundingBox.clone();
        return q;
      })];
      c = { geos, errs: [0, ...lv.map((l) => l.err)] };
      geoCache.set(g, c);
    }
    if (c.geos.length < 2) return;
    const sp = g.boundingSphere!;
    singles.push({ mesh, geos: c.geos, errs: c.errs, r: sp.radius, c: sp.center.clone(), cur: 0 });
  }
  /** BatchedMesh: 모양마다 줄인 모양을 더 넣고(꼭짓점 복사) 인스턴스마다 고름 */
  function batch(bm: THREE.BatchedMesh) {
    const made = new Map<number, { ids: number[]; errs: number[]; r: number }>();
    const insts: Batch['inst'] = [];
    const n = (bm as unknown as { _instanceInfo: unknown[] })._instanceInfo.length;
    const add: { gid: number; geos: { g: THREE.BufferGeometry; err: number }[] }[] = [];
    let needV = 0, needI = 0;
    const gids = new Set<number>();
    for (let i = 0; i < n; i++) { try { gids.add(bm.getGeometryIdAt(i)); } catch { /* 지운 인스턴스 */ } }
    for (const gid of gids) {
      const range = bm.getGeometryRangeAt(gid);
      if (range.indexCount / 3 < L.minTris) continue;
      const vs = range.vertexStart, vc = range.vertexCount, src = bm.geometry;
      const sub = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(src.attributes)) { const ba = a as THREE.BufferAttribute; sub.setAttribute(k, new THREE.BufferAttribute((ba.array as Float32Array).slice(vs * ba.itemSize, (vs + vc) * ba.itemSize), ba.itemSize, ba.normalized)); }
      const ix = new Uint32Array(range.indexCount);
      for (let k = 0; k < range.indexCount; k++) ix[k] = src.index!.getX(range.indexStart + k) - vs;
      const { att, aw } = attrs(sub, vc);
      const lv = levels(f32(sub.getAttribute('position') as THREE.BufferAttribute, vc)!, att, aw, ix, 1, false);
      if (!lv.length) continue;
      add.push({ gid, geos: lv.map((l) => { const q = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(sub.attributes)) q.setAttribute(k, a); q.setIndex(new THREE.BufferAttribute(l.idx, 1)); return { g: q, err: l.err }; }) });
      needV += vc * lv.length; needI += lv.reduce((s, l) => s + l.idx.length, 0);
    }
    if (!add.length) return;
    const bi = bm as unknown as { _maxVertexCount: number; _maxIndexCount: number; _nextVertexStart: number; _nextIndexStart: number };
    if (bi._nextVertexStart + needV > bi._maxVertexCount || bi._nextIndexStart + needI > bi._maxIndexCount) bm.setGeometrySize(bi._nextVertexStart + needV, bi._nextIndexStart + needI);
    for (const a of add) {
      const sp = new THREE.Sphere(); bm.getBoundingSphereAt(a.gid, sp);
      made.set(a.gid, { ids: [a.gid, ...a.geos.map((x) => bm.addGeometry(x.g))], errs: [0, ...a.geos.map((x) => x.err)], r: sp.radius });
    }
    for (let i = 0; i < n; i++) {
      let gid: number; try { gid = bm.getGeometryIdAt(i); } catch { continue; }
      const m = made.get(gid); if (m) insts.push({ id: i, ids: m.ids, errs: m.errs, r: m.r, cur: 0 });
    }
    batches.push({ bm, inst: insts });
  }
  /** 큰 구운 덩어리: 칸으로 나눠 칸마다 단계(세상 좌표 — 움직이지 않는 것만) */
  function chunk(mesh: THREE.Mesh) {
    const g = mesh.geometry, n = g.getAttribute('position').count;
    mesh.updateWorldMatrix(true, false);
    const pos = f32(g.getAttribute('position') as THREE.BufferAttribute, n)!;
    for (let i = 0; i < n; i++) { _v.fromArray(pos, i * 3).applyMatrix4(mesh.matrixWorld); _v.toArray(pos, i * 3); }
    const { att, aw } = attrs(g, n, glossy(mesh.material as THREE.Material) ? L.glossK : 1), st = aw.length;
    const src = g.index!, cells = new Map<string, number[]>();
    for (let t = 0; t < src.count; t += 3) {
      const a = src.getX(t), b = src.getX(t + 1), c = src.getX(t + 2);
      if (a === b || b === c || a === c) continue; // 숨긴 큰 물건 자리(한 점으로 접힘)
      const cx = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3, cy = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c * 3 + 1]) / 3, cz = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3;
      const k = `${Math.floor(cx / L.cell)},${Math.floor(cy / L.cellY)},${Math.floor(cz / L.cell)}`;
      let arr = cells.get(k); if (!arr) cells.set(k, arr = []); arr.push(a, b, c);
    }
    const chunks: Chunk[] = [];
    let total = 0;
    // 칸 하나씩 따로 일감으로(12-04 최적화): 예전엔 방 덩어리 하나를 한 화면에 다 줄여 방을 받을 때 0.2초쯤 멈칫(느린 폰은 더). 결과는 같음
    const cellJob = (tri: number[]) => () => {
      // 칸 안 꼭짓점만 모아 줄이고 다시 원래 번호로
      const map = new Map<number, number>(), back: number[] = [];
      const li = new Uint32Array(tri.length);
      tri.forEach((v, i) => { let j = map.get(v); if (j === undefined) { j = back.length; map.set(v, j); back.push(v); } li[i] = j; });
      const lp = new Float32Array(back.length * 3), la = att ? new Float32Array(back.length * st) : null;
      const box = new THREE.Box3();
      back.forEach((v, j) => { lp[j * 3] = pos[v * 3]; lp[j * 3 + 1] = pos[v * 3 + 1]; lp[j * 3 + 2] = pos[v * 3 + 2]; box.expandByPoint(_v.fromArray(lp, j * 3)); if (la && att) for (let k = 0; k < st; k++) la[j * st + k] = att[v * st + k]; });
      const lv = tri.length / 3 >= L.minChunk ? levels(lp, la, aw, li, 1, true) : [];
      const toG = (x: Uint32Array) => { const o2 = new Uint32Array(x.length); for (let i = 0; i < x.length; i++) o2[i] = back[x[i]]; return o2; };
      chunks.push({ box: box.expandByScalar(L.margin), lv: [new Uint32Array(tri), ...lv.map((l) => toG(l.idx))], errs: [0, ...lv.map((l) => l.err)] });
      total += tri.length;
    };
    for (const tri of cells.values()) queue.push(cellJob(tri));
    queue.push(() => { // 칸을 다 줄인 뒤 색인을 갈아 끼움(그 전엔 원래 모양 그대로 그림)
      mesh.userData.fullTris = src.count / 3; // 방 예산 셈(houseRooms)은 원래 삼각형으로
      const idx = new THREE.BufferAttribute(n < 65536 ? new Uint16Array(total) : new Uint32Array(total), 1);
      idx.setUsage(THREE.DynamicDrawUsage);
      g.setIndex(idx);
      const c: Chunked = { mesh, chunks, pick: new Int8Array(chunks.length).fill(-2), idx };
      write(c, new Int8Array(chunks.length));
      chunked.push(c);
    });
  }
  function write(c: Chunked, pick: Int8Array) {
    const a = c.idx.array as Uint16Array | Uint32Array;
    let k = 0;
    for (let i = 0; i < c.chunks.length; i++) { c.pick[i] = pick[i]; if (pick[i] < 0) continue; const l = c.chunks[i].lv[pick[i]]; a.set(l, k); k += l.length; }
    c.mesh.geometry.setDrawRange(0, k);
    c.idx.clearUpdateRanges(); c.idx.addUpdateRange(0, k); c.idx.needsUpdate = true;
  }

  /** 이 아래 그려지는 모양을 줄일 대상으로 넣음(화면마다 조금씩 만듦). bake = 움직이지 않는 구운 방(큰 덩어리는 칸으로) */
  function add(root: THREE.Object3D, bake = false) {
    if (!on) return;
    root.traverse((x) => {
      if (o.skip.some((s) => s === x)) return;
      const m = x as THREE.Mesh;
      if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || m.name === 'sky' || m.name === 'doorImpostor' || m.layers.isEnabled(31)) return; // 31 = houseBatch 가 대신 그림
      for (let p: THREE.Object3D | null = m; p; p = p.parent) if (o.skip.includes(p)) return;
      if ((m as THREE.BatchedMesh).isBatchedMesh) { queue.push(() => batch(m as unknown as THREE.BatchedMesh)); return; }
      if (Array.isArray(m.material) || mirror(m.material) || m.geometry.groups.length > 1 || !m.geometry.index || triCount(m.geometry) * ((m as THREE.InstancedMesh).isInstancedMesh ? 2 : 1) < L.minTris) return; // 인스턴싱(책 41권 등)은 작은 모양도
      if (bake && !m.matrixAutoUpdate && !(m as THREE.InstancedMesh).isInstancedMesh && triCount(m.geometry) >= L.chunkMin) queue.push(() => chunk(m));
      else queue.push(() => single(m));
    });
  }

  /** 모두 원래대로(다른 카메라로 찍기 전 — 문틈 그림·빛 탐침). 다음 update 에서 다시 고름 */
  function full() {
    forced = true;
    for (const s of singles) { if (s.cur) { s.mesh.geometry = s.geos[0]; s.cur = 0; } }
    for (const b of batches) for (const i of b.inst) if (i.cur) { b.bm.setGeometryIdAt(i.id, i.ids[0]); i.cur = 0; }
    for (const c of chunked) write(c, new Int8Array(c.chunks.length));
  }
  const pickOf = (errs: number[], sc: number, d: number, ppm: number) => { let k = 0; for (let i = 1; i < errs.length; i++) if (errs[i] * sc * ppm / Math.max(d, 0.05) < L.px) k = i; return k; };
  function update() {
    if (!on) return;
    const t0 = performance.now();
    while (ready && queue.length && performance.now() - t0 < L.slice) { queue.shift()!(); built++; }
    const cam = o.camera;
    cam.updateMatrixWorld();
    o.renderer.getDrawingBufferSize(_sz);
    const ppm = _sz.y / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)); // 거리 1 m 에서 1 m 가 몇 픽셀
    const cp = cam.position;
    for (let i = singles.length - 1; i >= 0; i--) {
      const s = singles[i];
      if (!s.geos.includes(s.mesh.geometry)) { singles.splice(i, 1); continue; } // 놀이 코드가 모양을 바꿈 = 손 뗌
      let d: number;
      const im = s.mesh as THREE.InstancedMesh;
      if (im.isInstancedMesh) { d = 1e9; for (let k = 0; k < im.count; k++) { im.getMatrixAt(k, _m); _v.copy(s.c).applyMatrix4(_m).applyMatrix4(im.matrixWorld); d = Math.min(d, _v.distanceTo(cp)); } d -= s.r * maxScale(im); }
      else { _s.center.copy(s.c).applyMatrix4(s.mesh.matrixWorld); d = _s.center.distanceTo(cp) - s.r * s.mesh.matrixWorld.getMaxScaleOnAxis(); }
      const sc = s.mesh.matrixWorld.getMaxScaleOnAxis();
      const k = pickOf(s.errs, sc, d, ppm);
      if (k !== s.cur) { s.cur = k; s.mesh.geometry = s.geos[k]; }
    }
    for (const b of batches) {
      for (const i of b.inst) {
        b.bm.getMatrixAt(i.id, _m); _v.setFromMatrixPosition(_m).applyMatrix4(b.bm.matrixWorld);
        const sc = _m.getMaxScaleOnAxis() || 1, k = pickOf(i.errs, sc, _v.distanceTo(cp) - i.r * sc, ppm);
        if (k !== i.cur) { i.cur = k; b.bm.setGeometryIdAt(i.id, i.ids[k]); }
      }
    }
    // 큰 덩어리: 칸마다 화면 밖이면 뺌 + 단계(바뀐 덩어리만 색인을 다시 씀)
    _fr.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const c of chunked) {
      let vis = c.mesh.visible; for (let p = c.mesh.parent; p && vis; p = p.parent) vis = p.visible;
      if (!vis || !cam.layers.test(c.mesh.layers)) continue;
      const pick = new Int8Array(c.chunks.length);
      let diff = forced;
      for (let i = 0; i < c.chunks.length; i++) {
        const ch = c.chunks[i];
        pick[i] = !_fr.intersectsBox(ch.box) ? -1 : pickOf(ch.errs, 1, ch.box.distanceToPoint(cp), ppm);
        if (pick[i] !== c.pick[i]) diff = true;
      }
      if (diff) write(c, pick);
    }
    forced = false;
  }
  /** root 안 구운 덩어리의 원래 삼각형(fr 이 있으면 화면 안 칸만) — 방 그리기 예산 어림(houseRooms). 칸이 아직 없으면 -1 */
  function trisIn(root: THREE.Object3D, fr?: THREE.Frustum) {
    let t = 0, any = false;
    for (const c of chunked) {
      let mine = false; for (let p: THREE.Object3D | null = c.mesh; p && !mine; p = p.parent) mine = p === root;
      if (!mine) continue;
      any = true;
      for (const ch of c.chunks) if (!fr || fr.intersectsBox(ch.box)) t += ch.lv[0].length / 3;
    }
    return any ? t : -1;
  }
  const api = {
    on, add, full, update, trisIn, skip: o.skip,
    /** 시험 숫자: 만든 것·남은 것·지금 줄인 수 */
    list: () => singles.map((x) => { x.mesh.updateWorldMatrix(true, false); const c = x.c.clone().applyMatrix4(x.mesh.matrixWorld); return { n: (x.mesh.parent?.name ?? '') + '/' + x.mesh.name, mat: (x.mesh.material as THREE.Material).name, at: c.toArray().map((v) => +v.toFixed(2)), cur: x.cur, tris: x.geos.map((g) => g.index!.count / 3), errs: x.errs.map((e) => +(e * x.mesh.matrixWorld.getMaxScaleOnAxis()).toExponential(1)) }; }),
    info: () => ({ on, ready, built, pending: queue.length, singles: singles.length, low: singles.filter((s) => s.cur > 0).length, batches: batches.reduce((a, b) => a + b.inst.length, 0), batchLow: batches.reduce((a, b) => a + b.inst.filter((i) => i.cur > 0).length, 0), chunks: chunked.map((c) => ({ name: c.mesh.name, n: c.chunks.length, shown: [...c.pick].filter((p) => p >= 0).length, low: [...c.pick].filter((p) => p > 0).length, tris: c.mesh.geometry.drawRange.count / 3 })) }),
  };
  (window as unknown as { __lod: unknown }).__lod = api;
  return api;
}
export type Lod = ReturnType<typeof createLod>;

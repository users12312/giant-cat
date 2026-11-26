// 빅캣 20초 — 부서지는 시장(lab/market/bigcat.ts 가 부름). 숫자 shared/rules/bigCat.ts break.
// 따로 만든 부서질 모델 없이 '구운 시장 그대로'를 부숨: 큰길·광장(zone) 안 좌판·천막·간판·상자·진열 더미·전구의 구운 삼각형을
//  시작 때 원래 덩어리(market.glb)에서 떼어 내(색인을 접어 숨김 — 되돌릴 수 있게 적어 둠) 같은 재질 그대로 '조각 덩어리'(재질마다 1번 그리기)로 옮김.
//  · 조각 = 이어진 면(꼭짓점 자리로 이음) — 큰 것(널·천막·간판)은 그대로 한 조각, 작은 것은 piece m 칸으로 묶음. 구운 빛·그늘이 조각에 붙어 같이 날아감(사장님: 커지면 그림자 신경 안 씀)
//  · 조각을 cell m 칸(구역)으로 나눔: 고양이 몸이 닿으면 그 구역이 와르르(날림) → 이웃 구역이 조금 늦게 약하게 무너짐(도미노)
//  · 조각 몸은 가벼운 손 물리(중력·바닥 튐·미끄럼·눕혀 재움, 가게 벽·바깥벽에 막힘) — cannon 을 안 씀(수백 개)
//  · 진열 장식(귤·사과·생선·배추·무 인스턴싱, marketProps decos)도 같은 조각으로 튐(그 인스턴스 행렬을 직접 씀 — 그리기 늘지 않음)
//  · 움직이는 물건(marketItems, cannon)은 받침(좌판·상자 붙박이 몸)을 빼고 밀어 날림
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RULES } from '../../shared/rules';
import type { Solid } from '../../shared/houseWorld';
import type { Market } from './marketWorld';
import type { MarketProps } from './marketProps';
import type { HousePhysics } from '../house/catPhysics';
import { compactIndex } from './bigcatScene';

const B = RULES.bigCat.break;
const inZone = (x: number, z: number) => B.zone.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);

interface Debris { mesh: THREE.Mesh; pos: THREE.BufferAttribute; local: Float32Array; lo: number; hi: number }
interface Range { d: Debris; start: number; count: number }
type Deco = MarketProps['decos'][number];
interface Piece {
  c: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; he: THREE.Vector3; size: number;
  ranges: Range[]; deco: { d: Deco; i: number; off: THREE.Vector3 } | null;
  region: Region; state: 0 | 1 | 2 | 3; // 0 제자리 · 1 날아감 · 2 눕는 중 · 3 잠
  still: number; flat: THREE.Quaternion | null; c0: THREE.Vector3; q0: THREE.Quaternion;
}
interface Region { x0: number; x1: number; z0: number; z1: number; cx: number; cz: number; pieces: Piece[]; broken: boolean; bodies: CANNON.Body[]; hop: number; foot: Solid[] }

/** 조각 재질 = 원래 재질 복사 + 구운 빛 바닥값(뒤집힌 밑면이 새까맣지 않게) + 카메라 코앞 조각은 안 그림. 같은 원래 재질은 한 번만 */
const mats = new Map<THREE.Material, THREE.Material>();
function debrisMat(src: THREE.Material) {
  let m = mats.get(src);
  if (m) return m;
  const c = src.clone();
  c.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float bcShade;\nvarying float vBcD;\nvarying float vBcS;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vBcD = -mvPosition.z; vBcS = bcShade;');
    sh.fragmentShader = 'varying float vBcD;\nvarying float vBcS;\n' + sh.fragmentShader
      .replace('reflectedLight.indirectDiffuse *= diffuseColor.rgb;', 'reflectedLight.indirectDiffuse *= diffuseColor.rgb * vBcS;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n  if (vBcD < ${B.near.toFixed(2)}) discard;`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, vec3(${B.light.toFixed(2)}));\n  #include <aomap_fragment>`);
  };
  c.customProgramCacheKey = () => 'bcdebris';
  mats.set(src, c);
  return c;
}

export interface BreakEvents {
  /** 구역이 무너짐: 자리 · 조각 수 · 세기(먼지·소리·흔들림) */
  onBreak(at: THREE.Vector3, n: number, power: number, domino: boolean): void;
  /** 조각이 바닥에 세게 떨어짐(먼지·소리, 부르는 쪽이 횟수 조절) */
  onLand(at: THREE.Vector3, v: number, size: number): void;
  /** 구역이 무너지며 바닥에 닿아 있던 붙박이(좌판·상자·자루) 자리가 드러남(구운 그늘 덮기) */
  onFloor?(foot: Solid[]): void;
}

export function createBreaker(o: { scene: THREE.Scene; market: Market; props: MarketProps; physics: HousePhysics; stat: Solid[]; ev: BreakEvents }) {
  const regions: Region[] = [], pieces: Piece[] = [], debris: Debris[] = [];
  const undo: { idx: THREE.BufferAttribute; t: number; b: number; c: number }[] = [];
  const cut: Solid[] = []; // 고양이를 막던 붙박이(빅캣 동안 뺌)
  const removedSolids: { s: Solid; at: number }[] = [];
  const bodyOut: CANNON.Body[] = [];
  let walls: Solid[] = [], world: CANNON.World | null = null, built = false, ready = false, broken = 0;
  const queue: { r: Region; t: number; power: number; dx: number; dz: number; hop: number }[] = [];
  const pushQ: { id: string; v: THREE.Vector3 }[] = [];
  const emptied: (() => void)[] = [];
  let clock = 0;
  const m4 = new THREE.Matrix4(), tv = new THREE.Vector3(), tq = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);

  /** 재질 이름(구운 면) · 전구(빛 안 받는 밝은 면 = 'lamp') */
  function matName(m: THREE.Mesh) {
    const mm = m.material as THREE.MeshBasicMaterial;
    if (!mm || Array.isArray(mm) || !(mm as THREE.MeshBasicMaterial).isMeshBasicMaterial || mm.transparent || m.renderOrder !== 0 || m.name === 'sky') return '';
    if (m.userData.lm) return mm.name;
    return !mm.map && !mm.lightMap ? 'lamp' : '';
  }

  function regionAt(x: number, z: number, map: Map<string, Region>) {
    const C = B.cell, i = Math.floor(x / C), j = Math.floor(z / C), key = i + ',' + j;
    let r = map.get(key);
    if (!r) { r = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, cx: (i + 0.5) * C, cz: (j + 0.5) * C, pieces: [], broken: false, bodies: [], hop: 0, foot: [] }; map.set(key, r); regions.push(r); }
    return r;
  }

  function newPiece(c: THREE.Vector3, he: THREE.Vector3, region: Region): Piece {
    const p: Piece = { c, v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), he, size: Math.max(he.x, he.y, he.z) * 2, ranges: [], deco: null, region, state: 0, still: 0, flat: null, c0: c.clone(), q0: new THREE.Quaternion() };
    region.pieces.push(p); pieces.push(p);
    region.x0 = Math.min(region.x0, c.x - he.x); region.x1 = Math.max(region.x1, c.x + he.x);
    region.z0 = Math.min(region.z0, c.z - he.z); region.z1 = Math.max(region.z1, c.z + he.z);
    return p;
  }

  /** 미리(시장이 뜬 뒤 쉴 때 한 번, 폰에서 약 0.1~0.3초): 부서질 삼각형·조각·구역을 계산하고 조각 덩어리를 만들어 둠(아직 숨김 — 원래 면 그대로) */
  function build() {
    if (built) return;
    built = true;
    const t0 = performance.now();
    const map = new Map<string, Region>();
    o.market.group.updateMatrixWorld(true);
    type Comp = { mesh: number; tris: number[]; min: THREE.Vector3; max: THREE.Vector3; open: [number, number][] };
    const comps: Comp[] = [];
    const srcs: { m: THREE.Mesh; W: Float32Array; sel: number[] }[] = [];
    o.market.group.traverse((ob) => {
      const m = ob as THREE.Mesh;
      if (!m.isMesh || !m.geometry.index || !B.mats.includes(matName(m))) return;
      const pa = m.geometry.getAttribute('position'), idx = m.geometry.index, n = pa.count;
      const W = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { tv.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld); W[i * 3] = tv.x; W[i * 3 + 1] = tv.y; W[i * 3 + 2] = tv.z; }
      const ok = (i: number) => W[i * 3 + 1] < B.yMax && inZone(W[i * 3], W[i * 3 + 2]);
      const sel: number[] = [];
      for (let t = 0; t < idx.count; t += 3) {
        const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
        if (a === b && b === c) continue; // 이미 접힌 것(천창 틀 등)
        if (ok(a) && ok(b) && ok(c)) sel.push(t);
      }
      if (!sel.length) return;
      // 이어진 면: 같은 자리 꼭짓점(1 mm)을 하나로 이음(면마다 꼭짓점이 따로라도 상자 하나는 한 덩어리)
      const par = new Int32Array(n).fill(-1);
      const find = (i: number): number => { while (par[i] >= 0 && par[par[i]] >= 0) { par[i] = par[par[i]]; i = par[i]; } return par[i] >= 0 ? par[i] : i; };
      const join = (a: number, b: number) => { const ra = find(a), rb = find(b); if (ra !== rb) par[rb] = ra; };
      const weld = new Map<string, number>();
      for (const t of sel) for (let k = 0; k < 3; k++) {
        const i = idx.getX(t + k), key = `${Math.round(W[i * 3] * 1000)},${Math.round(W[i * 3 + 1] * 1000)},${Math.round(W[i * 3 + 2] * 1000)}`;
        const f = weld.get(key); if (f === undefined) weld.set(key, i); else join(f, i);
      }
      for (const t of sel) { join(idx.getX(t), idx.getX(t + 1)); join(idx.getX(t), idx.getX(t + 2)); }
      const byRoot = new Map<number, Comp>(), mi = srcs.length;
      for (const t of sel) {
        const r = find(idx.getX(t));
        let c = byRoot.get(r);
        if (!c) { c = { mesh: mi, tris: [], min: new THREE.Vector3(1e9, 1e9, 1e9), max: new THREE.Vector3(-1e9, -1e9, -1e9), open: [] }; byRoot.set(r, c); }
        c.tris.push(t);
        for (let k = 0; k < 3; k++) { const i = idx.getX(t + k); tv.set(W[i * 3], W[i * 3 + 1], W[i * 3 + 2]); c.min.min(tv); c.max.max(tv); }
      }
      // 열린 면(천막·판 한 장): 한 삼각형에만 쓰인 가장자리 → 두께(뒷면 + 옆 띠)를 붙임
      const canon = (i: number) => weld.get(`${Math.round(W[i * 3] * 1000)},${Math.round(W[i * 3 + 1] * 1000)},${Math.round(W[i * 3 + 2] * 1000)}`)!;
      const keep: number[] = [];
      for (const c of byRoot.values()) {
        if (c.max.y < B.flat) continue;
        const ed = new Map<string, [number, number] | null>();
        for (const t of c.tris) for (let k = 0; k < 3; k++) {
          const a = idx.getX(t + k), b = idx.getX(t + (k + 1) % 3), ca = canon(a), cb = canon(b), key = ca < cb ? ca + '_' + cb : cb + '_' + ca;
          ed.set(key, ed.has(key) ? null : [a, b]);
        }
        for (const e of ed.values()) if (e) c.open.push(e);
        comps.push(c); keep.push(...c.tris);
      }
      srcs.push({ m, W, sel: keep });
    });
    // 조각: 큰 덩어리는 홀로, 작은 것은 piece 칸으로 묶음(재질이 달라도 한 조각)
    const groups = new Map<string, Comp[]>();
    comps.forEach((c, i) => {
      const ext = Math.max(c.max.x - c.min.x, c.max.y - c.min.y, c.max.z - c.min.z);
      const ctr = tv.addVectors(c.min, c.max).multiplyScalar(0.5);
      const key = ext > B.big ? 'big' + i : `${Math.floor(ctr.x / B.piece)},${Math.floor(ctr.y / B.piece)},${Math.floor(ctr.z / B.piece)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(c);
    });
    const plan: { p: Piece; parts: Comp[] }[] = [];
    for (const parts of groups.values()) {
      const mn = new THREE.Vector3(1e9, 1e9, 1e9), mx = new THREE.Vector3(-1e9, -1e9, -1e9);
      for (const c of parts) { mn.min(c.min); mx.max(c.max); }
      const c = mn.clone().add(mx).multiplyScalar(0.5), he = mx.clone().sub(mn).multiplyScalar(0.5).max(new THREE.Vector3(0.03, 0.03, 0.03));
      plan.push({ p: newPiece(c, he, regionAt(c.x, c.z, map)), parts });
    }
    // 조각 덩어리(원래 덩어리마다): 조각 차례로 삼각형을 늘어놓음(조각마다 이어진 범위)
    srcs.forEach((s, mi) => {
      const g0 = s.m.geometry, idx = g0.index!, uv = g0.getAttribute('uv'), uv1 = g0.getAttribute('uv1');
      let nT = 0;
      for (const c of comps) if (c.mesh === mi) nT += c.open.length ? c.tris.length * 2 + c.open.length * 2 : c.tris.length;
      const P = new Float32Array(nT * 9), L = new Float32Array(nT * 9), SH = new Float32Array(nT * 3);
      const U = uv ? new Float32Array(nT * 6) : null, U1 = uv1 ? new Float32Array(nT * 6) : null;
      const TH = B.thick, nv = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
      const pos = new THREE.BufferAttribute(P, 3); pos.setUsage(THREE.DynamicDrawUsage);
      const d: Debris = { mesh: null as unknown as THREE.Mesh, pos, local: L, lo: 1e9, hi: -1 };
      let v = 0;
      for (const { p, parts } of plan) {
        const start = v;
        for (const c of parts) {
          if (c.mesh !== mi) continue;
          const put = (i: number, off: number, sh: number) => { // 꼭짓점 하나(off = 면 법선 nv 반대쪽으로 민 거리)
            for (let a = 0; a < 3; a++) { const w = s.W[i * 3 + a] - nv.getComponent(a) * off; P[v * 3 + a] = w; L[v * 3 + a] = w - p.c.getComponent(a); }
            if (U && uv) { U[v * 2] = uv.getX(i); U[v * 2 + 1] = uv.getY(i); }
            if (U1 && uv1) { U1[v * 2] = uv1.getX(i); U1[v * 2 + 1] = uv1.getY(i); }
            SH[v++] = sh;
          };
          const normal = (a: number, b: number, cc: number) => {
            e1.set(s.W[b * 3] - s.W[a * 3], s.W[b * 3 + 1] - s.W[a * 3 + 1], s.W[b * 3 + 2] - s.W[a * 3 + 2]);
            e2.set(s.W[cc * 3] - s.W[a * 3], s.W[cc * 3 + 1] - s.W[a * 3 + 1], s.W[cc * 3 + 2] - s.W[a * 3 + 2]);
            nv.crossVectors(e1, e2).normalize();
          };
          const triN = new Map<number, THREE.Vector3>();
          for (const t of c.tris) {
            const a = idx.getX(t), b = idx.getX(t + 1), cc = idx.getX(t + 2);
            nv.set(0, 0, 0); put(a, 0, 1); put(b, 0, 1); put(cc, 0, 1);
            if (!c.open.length) continue;
            normal(a, b, cc); triN.set(a, nv.clone()); triN.set(b, nv.clone()); triN.set(cc, nv.clone());
            put(a, TH, B.back); put(cc, TH, B.back); put(b, TH, B.back); // 뒷면(어둡게)
          }
          for (const [a, b] of c.open) { // 옆 띠(더 어둡게): a → b 가장자리를 뒤로 민 a'·b' 와 이음
            nv.copy(triN.get(a) ?? triN.get(b) ?? nv);
            put(a, 0, B.edge); put(a, TH, B.edge); put(b, TH, B.edge);
            put(a, 0, B.edge); put(b, TH, B.edge); put(b, 0, B.edge);
          }
        }
        if (v > start) p.ranges.push({ d, start, count: v - start });
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', pos);
      if (U) g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      if (U1) g.setAttribute('uv1', new THREE.BufferAttribute(U1, 2));
      g.setAttribute('bcShade', new THREE.BufferAttribute(SH, 1));
      const mesh = new THREE.Mesh(g, debrisMat(s.m.material as THREE.Material));
      mesh.name = 'bigcat_debris'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
      d.mesh = mesh; debris.push(d);
      o.scene.add(mesh);
      for (const t of s.sel) undo.push({ idx, t, b: idx.getX(t + 1), c: idx.getX(t + 2) });
      mesh.visible = false;
    });
    // 진열 장식: 구역 안 인스턴스마다 조각 하나(원래 차례로 다시 씀 — 이제부터 이 인스턴싱은 여기서 그림)
    for (const d of o.props.decos) {
      d.im.geometry.computeBoundingBox();
      const bb = d.im.geometry.boundingBox!, bc = bb.getCenter(new THREE.Vector3()), hs = bb.getSize(new THREE.Vector3()).multiplyScalar(0.5).max(new THREE.Vector3(0.03, 0.03, 0.03));
      d.pos.forEach((at, i) => {
        if (at.y > B.yMax || !inZone(at.x, at.z)) return;
        m4.fromArray(d.mats, i * 16);
        const q = new THREE.Quaternion(), s = new THREE.Vector3(), pp = new THREE.Vector3();
        m4.decompose(pp, q, s);
        const c = bc.clone().applyQuaternion(q).add(pp);
        const p = newPiece(c, hs.clone(), regionAt(c.x, c.z, map));
        p.q.copy(q); p.q0.copy(q); p.deco = { d, i, off: bc.clone().negate() };
      });
    }
    // 고양이를 막던 좌판·상자·천막 상자(붙박이)는 뺌(빅캣은 못 막음) · 물건 받침(cannon 붙박이 몸)은 그 구역이 무너질 때 뺌
    const anyItem = o.physics.items().map((i) => o.physics.byId(i.id) as unknown as { body?: CANNON.Body }).find((x) => x?.body?.world);
    world = anyItem?.body?.world ?? null;
    const statics = world ? world.bodies.filter((b) => b.type === CANNON.Body.STATIC && b.shapes[0] instanceof CANNON.Box) : [];
    for (const s of o.stat) {
      if (s.name === 'shop' || s.name === 'roof' || s.y1 > B.yMax + 0.1 || !inZone((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2)) continue;
      cut.push(s);
      if (s.y0 < 1) { // 바닥 자국(구운 그늘) 덮개 자리: 가장 가까운 구역이 무너질 때
        const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2;
        let best: Region | null = null, bd = 1e9;
        for (const r of regions) { const d = Math.hypot(r.cx - cx, r.cz - cz); if (d < bd) { bd = d; best = r; } }
        if (best && bd < B.cell) best.foot.push(s);
      }
      const cx = (s.x0 + s.x1) / 2, cy = (s.y0 + s.y1) / 2, cz = (s.z0 + s.z1) / 2;
      const body = statics.find((b) => Math.abs(b.position.x - cx) < 1e-3 && Math.abs(b.position.y - cy) < 1e-3 && Math.abs(b.position.z - cz) < 1e-3);
      if (!body) continue;
      for (const r of regions) if (s.x1 > r.cx - B.cell / 2 && s.x0 < r.cx + B.cell / 2 && s.z1 > r.cz - B.cell / 2 && s.z0 < r.cz + B.cell / 2) r.bodies.push(body);
    }
    walls = o.stat.filter((s) => s.name === 'shop');
    // 셰이더 미리 만들기: 조각 덩어리를 바닥 밑에 두 화면만 그림(빅캣 첫 화면이 멈칫하지 않게)
    for (const d of debris) { d.mesh.position.y = -60; d.mesh.updateMatrix(); d.mesh.visible = true; }
    requestAnimationFrame(() => requestAnimationFrame(() => { for (const d of debris) { d.mesh.position.y = 0; d.mesh.updateMatrix(); d.mesh.visible = ready; } }));
    console.log(`[bigcat] 부서질 조각 ${pieces.length}개 · 구역 ${regions.length} · 덩어리 ${debris.length} · 뺄 붙박이 ${cut.length} · ${(performance.now() - t0).toFixed(0)}ms`);
  }

  /** 빅캣 시작: 원래 면에서 그 삼각형을 접어 숨기고 조각 덩어리를 보임(같은 자리·같은 재질이라 바뀐 게 안 보임) · 진열 장식 원래 차례로 · 고양이를 막던 붙박이를 뺌 */
  function arm() {
    build();
    if (ready) return;
    ready = true;
    const touched = new Set<THREE.BufferAttribute>();
    for (const u of undo) { const a = u.idx.getX(u.t); u.idx.setX(u.t + 1, a); u.idx.setX(u.t + 2, a); touched.add(u.idx); }
    for (const i of touched) i.needsUpdate = true;
    o.market.group.traverse((ob) => { // 접은 삼각형을 뺀 색인으로(그리는 삼각형 줄임) · 다 빠진 덩어리는 안 그림(그리기 호출 아낌)
      const m = ob as THREE.Mesh, ix = m.isMesh ? m.geometry.index : null;
      if (ix && touched.has(ix as THREE.BufferAttribute)) emptied.push(compactIndex(m));
    });
    for (const d of debris) { d.mesh.position.y = 0; d.mesh.updateMatrix(); d.mesh.visible = true; }
    for (const d of o.props.decos) {
      (d.im.instanceMatrix.array as Float32Array).set(d.mats); d.im.count = d.pos.length; d.im.instanceMatrix.needsUpdate = true;
      if (d.cols && d.im.instanceColor) { (d.im.instanceColor.array as Float32Array).set(d.cols); d.im.instanceColor.needsUpdate = true; }
      d.im.frustumCulled = false;
    }
    for (const s of cut) { const i = o.stat.indexOf(s); if (i >= 0) { removedSolids.push({ s, at: i }); o.stat.splice(i, 1); } }
  }

  /** 구역 무너뜨리기: (dx, dz) 쪽으로 power m/s · from = 고양이 자리(멀어지는 쪽으로 퍼짐) */
  function smash(r: Region, power: number, dx: number, dz: number, from: THREE.Vector3 | null, hop: number) {
    if (r.broken) return 0;
    r.broken = true; r.hop = hop;
    for (const b of r.bodies) if (b.world) { b.world.removeBody(b); bodyOut.push(b); }
    // 받침이 빠진 물건: 밀어 날림(한 화면에 몇 개씩 — 한꺼번에 깨우면 물리 한 걸음이 길어져 멈칫)
    for (const it of o.physics.items()) {
      if (it.broken || it.eaten || it.y > B.yMax || it.x < r.x0 - 0.4 || it.x > r.x1 + 0.4 || it.z < r.z0 - 0.4 || it.z > r.z1 + 0.4 || pushQ.some((q) => q.id === it.id)) continue;
      const ox = from ? it.x - from.x : 0, oz = from ? it.z - from.z : 0, ol = Math.hypot(ox, oz) || 1;
      pushQ.push({ id: it.id, v: new THREE.Vector3((dx * 0.6 + ox / ol * 0.4) * power * B.item, power * B.up * B.item * (0.6 + Math.random() * 0.6), (dz * 0.6 + oz / ol * 0.4) * power * B.item) });
    }
    if (r.foot.length) o.ev.onFloor?.(r.foot);
    for (const p of r.pieces) {
      p.state = 1; p.still = 0;
      const ox = from ? p.c.x - from.x : p.c.x - r.cx, oz = from ? p.c.z - from.z : p.c.z - r.cz, ol = Math.hypot(ox, oz) || 1;
      const k = (p.deco ? B.produce : 1) * (0.55 + Math.random() * 0.7) / Math.sqrt(Math.max(1, p.size));
      p.v.set((dx * 0.65 + ox / ol * 0.35) * power * k, power * B.up * k * (0.4 + Math.random() * 0.8) + (hop ? 0 : 0.8), (dz * 0.65 + oz / ol * 0.35) * power * k);
      const sp = B.spin * (0.4 + Math.random()) / Math.max(0.5, p.size);
      p.w.set((Math.random() - 0.5) * sp, (Math.random() - 0.5) * sp * 0.6, (Math.random() - 0.5) * sp);
    }
    broken += r.pieces.length;
    o.ev.onBreak(new THREE.Vector3((r.x0 + r.x1) / 2, 0.5, (r.z0 + r.z1) / 2), r.pieces.length, power, hop > 0);
    // 도미노: 이웃 구역이 조금 늦게 약하게(무너지는 쪽 = 이 구역에서 멀어지는 쪽)
    if (hop < B.domino.hops) for (const n of regions) {
      if (n.broken || n === r || queue.some((q) => q.r === n)) continue;
      const ex = n.cx - r.cx, ez = n.cz - r.cz, d = Math.hypot(ex, ez);
      if (d > B.domino.near) continue;
      const D = B.domino.delay;
      queue.push({ r: n, t: clock + D[0] + Math.random() * (D[1] - D[0]), power: power * B.domino.power, dx: ex / d, dz: ez / d, hop: hop + 1 });
    }
    return r.pieces.length;
  }

  /** 가게 덩어리·바깥 벽에 막힘(조각 가운데로만) */
  function wallPush(p: Piece) {
    for (const s of walls) {
      if (p.c.y < s.y0 || p.c.x < s.x0 || p.c.x > s.x1 || p.c.z < s.z0 || p.c.z > s.z1) continue;
      const a = p.c.x - s.x0, b = s.x1 - p.c.x, c = p.c.z - s.z0, d = s.z1 - p.c.z, m = Math.min(a, b, c, d);
      if (m === a) { p.c.x = s.x0; p.v.x = -Math.abs(p.v.x) * 0.3; } else if (m === b) { p.c.x = s.x1; p.v.x = Math.abs(p.v.x) * 0.3; }
      else if (m === c) { p.c.z = s.z0; p.v.z = -Math.abs(p.v.z) * 0.3; } else { p.c.z = s.z1; p.v.z = Math.abs(p.v.z) * 0.3; }
    }
    if (p.c.x < 0.4) { p.c.x = 0.4; p.v.x = Math.abs(p.v.x) * 0.3; } else if (p.c.x > 33.6) { p.c.x = 33.6; p.v.x = -Math.abs(p.v.x) * 0.3; }
    if (p.c.z < -29.6) { p.c.z = -29.6; p.v.z = Math.abs(p.v.z) * 0.3; } else if (p.c.z > -0.4) { p.c.z = -0.4; p.v.z = -Math.abs(p.v.z) * 0.3; }
  }

  const g = RULES.house.props.g;
  let landT = 0;
  function stepPiece(p: Piece, dt: number) {
    if (p.state === 1) {
      p.v.y -= g * dt;
      p.c.addScaledVector(p.v, dt);
      const wl = p.w.length();
      if (wl > 1e-4) { tq.setFromAxisAngle(tv.copy(p.w).divideScalar(wl), wl * dt); p.q.premultiply(tq).normalize(); }
      wallPush(p);
    }
    m4.makeRotationFromQuaternion(p.q);
    const e = m4.elements, ext = Math.abs(e[1]) * p.he.x + Math.abs(e[5]) * p.he.y + Math.abs(e[9]) * p.he.z;
    if (p.c.y - ext <= 0) {
      p.c.y = ext;
      if (p.v.y < -1.2) {
        if (p.v.y < -3 && clock - landT > 0.05) { landT = clock; o.ev.onLand(p.c, -p.v.y, p.size); }
        p.v.y = -p.v.y * B.bounce;
        p.w.multiplyScalar(0.7).add(tv.set(p.v.z, 0, -p.v.x).multiplyScalar(1.5 / Math.max(0.3, p.size))); // 구르기
      } else p.v.y = Math.max(0, p.v.y);
      const f = Math.exp(-B.slide * dt), fr = Math.exp(-B.roll * dt);
      p.v.x *= f; p.v.z *= f; p.w.multiplyScalar(fr);
      if (p.state === 1 && p.v.length() < B.rest && p.w.length() < 2.2) {
        p.still += dt;
        if (p.still > 0.12) { // 가장 아래를 향한 면이 바닥에 닿게 눕힘
          const hs = [p.he.x, p.he.y, p.he.z], sc = [0, 1, 2].map((i) => Math.sqrt(Math.abs(e[i * 4 + 1])) / (hs[i] + 0.03)), k = sc.indexOf(Math.max(...sc)); // 얇은 쪽이 아래로(선 널빤지도 눕힘)
          const dir = tv.set(e[k * 4], e[k * 4 + 1], e[k * 4 + 2]).normalize();
          const want = dir.y > 0 ? up : tv.clone().set(0, -1, 0);
          p.flat = new THREE.Quaternion().setFromUnitVectors(dir.clone(), want).multiply(p.q);
          p.state = 2; p.v.set(0, 0, 0); p.w.set(0, 0, 0); p.still = 0;
        }
      } else p.still = 0;
    }
    if (p.state === 2 && p.flat) {
      p.still += dt;
      p.q.slerp(p.flat, Math.min(1, dt / B.settle * 2.5));
      if (p.still > B.settle) { p.q.copy(p.flat); p.state = 3; p.flat = null; }
    }
  }

  function write(p: Piece) {
    if (p.deco) {
      const { d, i, off } = p.deco;
      m4.compose(p.c, p.q, tv.set(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(off.x, off.y, off.z));
      m4.toArray(d.im.instanceMatrix.array as Float32Array, i * 16);
      d.im.instanceMatrix.needsUpdate = true;
      return;
    }
    m4.makeRotationFromQuaternion(p.q);
    const e = m4.elements;
    for (const r of p.ranges) {
      const P = r.d.pos.array as Float32Array, L = r.d.local;
      for (let v = r.start; v < r.start + r.count; v++) {
        const x = L[v * 3], y = L[v * 3 + 1], z = L[v * 3 + 2];
        P[v * 3] = e[0] * x + e[4] * y + e[8] * z + p.c.x;
        P[v * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + p.c.y;
        P[v * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + p.c.z;
      }
      r.d.lo = Math.min(r.d.lo, r.start); r.d.hi = Math.max(r.d.hi, r.start + r.count);
    }
  }

  /** 고양이 몸(캡슐: 가운데 x,z · 앞 방향 · 반 길이 · 반지름 · 키)이 닿은 구역 */
  function capsuleHits(r: Region, x: number, z: number, fx: number, fz: number, half: number, rad: number) {
    for (let k = -1; k <= 1; k += 0.5) {
      const px = x + fx * half * k, pz = z + fz * half * k;
      const qx = Math.max(r.x0, Math.min(r.x1, px)), qz = Math.max(r.z0, Math.min(r.z1, pz));
      if (Math.hypot(px - qx, pz - qz) < rad) return true;
    }
    return false;
  }

  return {
    build, arm,
    get ready() { return ready; },
    get broken() { return broken; },
    /** 몸으로 밀기: 닿은 구역을 무너뜨림 · 누운 조각은 참. 무너진 구역 수 */
    body(x: number, z: number, yaw: number, half: number, rad: number, speed: number, height: number, cat: THREE.Vector3) {
      if (!ready) return 0;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      let n = 0;
      for (const r of regions) if (!r.broken && capsuleHits(r, x, z, fx, fz, half, rad + B.reach)) { smash(r, B.body + speed * B.speedK, speed > 0.5 ? fx : 0, speed > 0.5 ? fz : 0, cat, 0); n++; }
      // 바닥에 누운 조각·진열을 차고 지나감
      if (speed > 0.6) for (const p of pieces) {
        if (p.state !== 3 || p.c.y > height) continue;
        const dx = p.c.x - x, dz = p.c.z - z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
        if (Math.abs(along) > half + rad || side > rad + p.size * 0.5) continue;
        p.state = 1; p.still = 0;
        const sgn = Math.sign(dx * fz - dz * fx) || 1;
        p.v.set(fx * speed * B.kick + fz * sgn * speed * 0.5, 1.5 + Math.random() * 2, fz * speed * B.kick - fx * sgn * speed * 0.5);
        p.w.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 8);
      }
      return n;
    },
    /** 앞발·착지 쿵: (x,z) 둘레 rad 안 구역을 power 로(가운데에서 퍼지게) · 누운 조각도 튐 */
    blast(at: THREE.Vector3, rad: number, power: number) {
      if (!ready) return 0;
      let n = 0;
      for (const r of regions) {
        if (r.broken) continue;
        const qx = Math.max(r.x0, Math.min(r.x1, at.x)), qz = Math.max(r.z0, Math.min(r.z1, at.z));
        if (Math.hypot(at.x - qx, at.z - qz) < rad) { smash(r, power, 0, 0, at, 0); n++; }
      }
      for (const p of pieces) {
        if (p.state !== 3) continue;
        const dx = p.c.x - at.x, dz = p.c.z - at.z, d = Math.hypot(dx, dz);
        if (d > rad) continue;
        const k = power * 0.6 * (1 - d / rad) / Math.sqrt(Math.max(1, p.size));
        p.state = 1; p.v.set(dx / (d || 1) * k, k * 0.9, dz / (d || 1) * k); p.w.set((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6);
      }
      return n;
    },
    update(dt: number) {
      if (!ready) return;
      clock += dt;
      for (let i = queue.length - 1; i >= 0; i--) {
        const q = queue[i];
        if (clock < q.t) continue;
        queue.splice(i, 1);
        smash(q.r, q.power, q.dx, q.dz, null, q.hop);
      }
      for (const q of pushQ.splice(0, B.pushPerFrame)) o.physics.byId(q.id)?.push(q.v);
      const n = dt > 1 / 45 ? 2 : 1, h = dt / n;
      for (const p of pieces) {
        if (p.state === 0 || p.state === 3) continue;
        for (let k = 0; k < n; k++) stepPiece(p, h);
        write(p);
      }
      for (const d of debris) {
        if (d.hi < 0) continue;
        d.pos.clearUpdateRanges(); d.pos.addUpdateRange(d.lo * 3, (d.hi - d.lo) * 3); d.pos.needsUpdate = true;
        d.lo = 1e9; d.hi = -1;
      }
    },
    /** 날아가는 조각 수(시험·성능) */
    flying: () => pieces.reduce((a, p) => a + (p.state === 1 || p.state === 2 ? 1 : 0), 0),
    info: () => ({ pieces: pieces.length, regions: regions.length, brokenRegions: regions.filter((r) => r.broken).length, broken, flying: pieces.filter((p) => p.state === 1).length, debris: debris.length, queue: queue.length, minY: +Math.min(...pieces.map((p) => p.c.y)).toFixed(2) }),
    /** [한 판 더]: 모두 되돌림(만들어 둔 조각은 제자리로 돌려 다음 판에 다시 씀) */
    reset() {
      if (!ready) return;
      ready = false;
      const touched = new Set<THREE.BufferAttribute>();
      for (const u of undo) { u.idx.setX(u.t + 1, u.b); u.idx.setX(u.t + 2, u.c); touched.add(u.idx); }
      for (const u of emptied.splice(0).reverse()) u(); // 원래 색인으로(그 전에 접은 것을 펴 둠)
      for (const i of touched) i.needsUpdate = true;
      for (const p of pieces) {
        p.c.copy(p.c0); p.q.copy(p.q0); p.v.set(0, 0, 0); p.w.set(0, 0, 0); p.state = 0; p.still = 0; p.flat = null;
        if (!p.deco) write(p);
      }
      for (const d of debris) { d.mesh.visible = false; d.pos.clearUpdateRanges(); d.pos.needsUpdate = true; d.lo = 1e9; d.hi = -1; }
      for (const d of o.props.decos) { (d.im.instanceMatrix.array as Float32Array).set(d.mats); d.im.instanceMatrix.needsUpdate = true; d.im.frustumCulled = true; }
      for (const { s, at } of removedSolids.reverse()) o.stat.splice(Math.min(at, o.stat.length), 0, s);
      removedSolids.length = 0;
      for (const b of bodyOut) if (world && !b.world) world.addBody(b);
      bodyOut.length = 0;
      for (const r of regions) { r.broken = false; r.hop = 0; }
      queue.length = 0; pushQ.length = 0; broken = 0;
    },
  };
}
export type Breaker = ReturnType<typeof createBreaker>;

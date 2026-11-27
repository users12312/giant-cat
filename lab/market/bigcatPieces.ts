// 빅캣 부서짐 조각 도우미(lab/market/bigcatBreak.ts 가 씀). 숫자 shared/rules/bigCat.ts break.
//  · 조각 덩어리 만들기(buildDebris): 앞면은 늘 그림 · 두께(뒷면·옆 띠)는 따로 모아 두었다가 무너진 조각만 덩어리 끝에 붙여 그림(appendThick)
//    → 제자리 조각은 원래 구운 면과 똑같고, 그리는 삼각형은 무너진 만큼만 늚
//  · 덩어리 둘레 상자: 조각이 움직이면 넓힘 → 화면 밖 덩어리는 안 그림(그리기 아낌)
//  · 조각 재질(debrisMat) · 손 물리(createStepper: 중력·바닥 튐·미끄럼·눕혀 재움·가게 벽)
//  · 진열 장식 고르기(createDecoCull): 카메라에서 decoFar 밖 진열은 빼고 앞쪽에 모음(날아가는 조각은 늘 그림)
import * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { RULES } from '../../shared/rules';
import type { Solid } from '../../shared/houseWorld';
import type { MarketProps } from './marketProps';
import type { ViewCone } from './viewCone';

const B = RULES.bigCat.break;

export interface Debris {
  mesh: THREE.Mesh; pos: THREE.BufferAttribute; local: Float32Array; lo: number; hi: number;
  /** 앞면 꼭짓점 수(늘 그림) · 지금 그리는 꼭짓점 수(앞면 + 붙인 두께) */
  front: number; cur: number;
  /** 두께 꼭짓점 모아 둔 것(조각 자리 기준 · 조각 차례) */
  st: { L: Float32Array; U: Float32Array | null; U1: Float32Array | null; SH: Float32Array };
  uv: THREE.BufferAttribute | null; uv1: THREE.BufferAttribute | null; sh: THREE.BufferAttribute;
  /** 둘레 상자(조각이 움직이면 넓힘) · 처음 상자 · 바뀜 */
  bb: THREE.Box3; bb0: THREE.Box3; bbDirty: boolean;
}
export interface Range { d: Debris; start: number; count: number }
export type Deco = MarketProps['decos'][number];
export interface Region { x0: number; x1: number; z0: number; z1: number; cx: number; cz: number; pieces: Piece[]; broken: boolean; bodies: CANNON.Body[]; hop: number; foot: Solid[] }
export interface Piece {
  c: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; he: THREE.Vector3; size: number;
  /** 그리는 범위(앞에서 nFront 개 = 앞면, 그 뒤 = 무너질 때 붙인 두께) · 붙일 두께(모아 둔 범위) */
  ranges: Range[]; nFront: number; thick: { d: Debris; s0: number; n: number }[];
  /** 진열 장식: 원래 차례 i · 지금 그리는 칸 slot(-1 = 안 그림) */
  deco: { d: Deco; i: number; slot: number; off: THREE.Vector3 } | null;
  region: Region; state: 0 | 1 | 2 | 3; // 0 제자리 · 1 날아감 · 2 눕는 중 · 3 잠
  still: number; flat: THREE.Quaternion | null; c0: THREE.Vector3; q0: THREE.Quaternion;
}
/** 이어진 면 덩어리: 원래 덩어리 번호 · 삼각형(색인 자리) · 둘레 · 열린 가장자리 */
export interface Comp { mesh: number; tris: number[]; min: THREE.Vector3; max: THREE.Vector3; open: [number, number][] }

/** 조각 재질 = 원래 재질 복사 + 구운 빛 바닥값(뒤집힌 밑면이 새까맣지 않게) + 카메라 코앞 조각은 안 그림. 같은 원래 재질은 한 번만 */
const mats = new Map<THREE.Material, THREE.Material>();
export function debrisMat(src: THREE.Material) {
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

/** 원래 덩어리 하나(s.m, 세상 꼭짓점 W)의 조각 덩어리: 조각 차례로 앞면을 늘어놓고, 두께는 따로 모아 둠(p.ranges·p.thick 를 채움) */
export function buildDebris(s: { m: THREE.Mesh; W: Float32Array }, mi: number, comps: Comp[], plan: { p: Piece; parts: Comp[] }[]): Debris {
  const g0 = s.m.geometry, idx = g0.index!, uv = g0.getAttribute('uv'), uv1 = g0.getAttribute('uv1');
  let nF = 0, nK = 0;
  for (const c of comps) if (c.mesh === mi) { nF += c.tris.length; if (c.open.length) nK += c.tris.length + c.open.length * 2; }
  const nV = (nF + nK) * 3, kV = nK * 3;
  const P = new Float32Array(nV * 3), L = new Float32Array(nV * 3), SH = new Float32Array(nV);
  const U = uv ? new Float32Array(nV * 2) : null, U1 = uv1 ? new Float32Array(nV * 2) : null;
  const sL = new Float32Array(kV * 3), sSH = new Float32Array(kV), sU = uv ? new Float32Array(kV * 2) : null, sU1 = uv1 ? new Float32Array(kV * 2) : null;
  const TH = B.thick, nv = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), tv = new THREE.Vector3();
  const bb = new THREE.Box3();
  const pos = new THREE.BufferAttribute(P, 3); pos.setUsage(THREE.DynamicDrawUsage);
  const d: Debris = { mesh: null as unknown as THREE.Mesh, pos, local: L, lo: 1e9, hi: -1, front: nF * 3, cur: nF * 3,
    st: { L: sL, U: sU, U1: sU1, SH: sSH }, uv: null, uv1: null, sh: null as unknown as THREE.BufferAttribute, bb, bb0: new THREE.Box3(), bbDirty: false };
  let v = 0, k = 0; // 앞면 · 두께 꼭짓점 차례
  const put = (p: Piece, i: number, off: number, sh: number, thick: boolean) => { // 꼭짓점 하나(off = 면 법선 nv 반대쪽으로 민 거리)
    const at = thick ? k++ : v++, LL = thick ? sL : L, UU = thick ? sU : U, UU1 = thick ? sU1 : U1;
    for (let a = 0; a < 3; a++) { const w = s.W[i * 3 + a] - nv.getComponent(a) * off; if (!thick) P[at * 3 + a] = w; LL[at * 3 + a] = w - p.c.getComponent(a); }
    if (!thick) bb.expandByPoint(tv.set(P[at * 3], P[at * 3 + 1], P[at * 3 + 2]));
    if (UU && uv) { UU[at * 2] = uv.getX(i); UU[at * 2 + 1] = uv.getY(i); }
    if (UU1 && uv1) { UU1[at * 2] = uv1.getX(i); UU1[at * 2 + 1] = uv1.getY(i); }
    (thick ? sSH : SH)[at] = sh;
  };
  const normal = (a: number, b: number, cc: number) => {
    e1.set(s.W[b * 3] - s.W[a * 3], s.W[b * 3 + 1] - s.W[a * 3 + 1], s.W[b * 3 + 2] - s.W[a * 3 + 2]);
    e2.set(s.W[cc * 3] - s.W[a * 3], s.W[cc * 3 + 1] - s.W[a * 3 + 1], s.W[cc * 3 + 2] - s.W[a * 3 + 2]);
    nv.crossVectors(e1, e2).normalize();
  };
  for (const { p, parts } of plan) {
    const f0 = v, k0 = k;
    for (const c of parts) {
      if (c.mesh !== mi) continue;
      const triN = new Map<number, THREE.Vector3>();
      for (const t of c.tris) {
        const a = idx.getX(t), b = idx.getX(t + 1), cc = idx.getX(t + 2);
        nv.set(0, 0, 0); put(p, a, 0, 1, false); put(p, b, 0, 1, false); put(p, cc, 0, 1, false);
        if (!c.open.length) continue;
        normal(a, b, cc); triN.set(a, nv.clone()); triN.set(b, nv.clone()); triN.set(cc, nv.clone());
        put(p, a, TH, B.back, true); put(p, cc, TH, B.back, true); put(p, b, TH, B.back, true); // 뒷면(어둡게)
      }
      for (const [a, b] of c.open) { // 옆 띠(더 어둡게): a → b 가장자리를 뒤로 민 a'·b' 와 이음
        nv.copy(triN.get(a) ?? triN.get(b) ?? nv);
        put(p, a, 0, B.edge, true); put(p, a, TH, B.edge, true); put(p, b, TH, B.edge, true);
        put(p, a, 0, B.edge, true); put(p, b, TH, B.edge, true); put(p, b, 0, B.edge, true);
      }
    }
    if (v > f0) p.ranges.push({ d, start: f0, count: v - f0 });
    if (k > k0) p.thick.push({ d, s0: k0, n: k - k0 });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', pos);
  if (U) { d.uv = new THREE.BufferAttribute(U, 2); g.setAttribute('uv', d.uv); }
  if (U1) { d.uv1 = new THREE.BufferAttribute(U1, 2); g.setAttribute('uv1', d.uv1); }
  d.sh = new THREE.BufferAttribute(SH, 1); g.setAttribute('bcShade', d.sh);
  g.setDrawRange(0, d.front);
  d.bb0.copy(bb);
  g.boundingBox = bb.clone();
  g.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
  const mesh = new THREE.Mesh(g, debrisMat(s.m.material as THREE.Material));
  mesh.name = 'bigcat_debris'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; // 화면 밖 끄기는 arm 에서 켬(셰이더 미리 그리기 뒤)
  d.mesh = mesh;
  return d;
}

/** 무너진 조각: 모아 둔 두께를 덩어리 끝에 붙여 그리기 시작(한 번만 — 자리는 다음 write 가 씀) */
export function appendThick(p: Piece) {
  for (const th of p.thick) {
    const d = th.d, at = d.cur, n = th.n, s0 = th.s0;
    d.local.set(d.st.L.subarray(s0 * 3, (s0 + n) * 3), at * 3);
    (d.sh.array as Float32Array).set(d.st.SH.subarray(s0, s0 + n), at); d.sh.addUpdateRange(at, n); d.sh.needsUpdate = true;
    if (d.uv && d.st.U) { (d.uv.array as Float32Array).set(d.st.U.subarray(s0 * 2, (s0 + n) * 2), at * 2); d.uv.addUpdateRange(at * 2, n * 2); d.uv.needsUpdate = true; }
    if (d.uv1 && d.st.U1) { (d.uv1.array as Float32Array).set(d.st.U1.subarray(s0 * 2, (s0 + n) * 2), at * 2); d.uv1.addUpdateRange(at * 2, n * 2); d.uv1.needsUpdate = true; }
    p.ranges.push({ d, start: at, count: n });
    d.cur += n; d.mesh.geometry.setDrawRange(0, d.cur);
  }
}

/** [한 판 더]: 붙인 두께를 떼고 둘레 상자를 처음으로 */
export function resetDebris(debris: Debris[], pieces: Piece[]) {
  for (const p of pieces) p.ranges.length = p.nFront;
  for (const d of debris) {
    d.cur = d.front; d.mesh.geometry.setDrawRange(0, d.front);
    d.bb.copy(d.bb0); d.bbDirty = true;
  }
}

/** 둘레 상자가 넓어진 덩어리: 화면 밖 판정 구를 다시 */
export function refreshBounds(debris: Debris[]) {
  for (const d of debris) {
    if (!d.bbDirty) continue;
    d.bbDirty = false;
    const g = d.mesh.geometry;
    g.boundingBox!.copy(d.bb);
    d.bb.getBoundingSphere(g.boundingSphere!);
  }
}

/** 조각 손 물리: walls = 가게 덩어리(막힘) · onLand = 세게 떨어짐(먼지·소리) */
export function createStepper(walls: () => Solid[], onLand: (at: THREE.Vector3, v: number, size: number) => void) {
  const g = RULES.house.props.g, m4 = new THREE.Matrix4(), tv = new THREE.Vector3(), tq = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  let clock = 0, landT = 0;
  /** 가게 덩어리·바깥 벽에 막힘(조각 가운데로만) */
  function wallPush(p: Piece) {
    for (const s of walls()) {
      if (p.c.y < s.y0 || p.c.x < s.x0 || p.c.x > s.x1 || p.c.z < s.z0 || p.c.z > s.z1) continue;
      const a = p.c.x - s.x0, b = s.x1 - p.c.x, c = p.c.z - s.z0, d = s.z1 - p.c.z, m = Math.min(a, b, c, d);
      if (m === a) { p.c.x = s.x0; p.v.x = -Math.abs(p.v.x) * 0.3; } else if (m === b) { p.c.x = s.x1; p.v.x = Math.abs(p.v.x) * 0.3; }
      else if (m === c) { p.c.z = s.z0; p.v.z = -Math.abs(p.v.z) * 0.3; } else { p.c.z = s.z1; p.v.z = Math.abs(p.v.z) * 0.3; }
    }
    if (p.c.x < 0.4) { p.c.x = 0.4; p.v.x = Math.abs(p.v.x) * 0.3; } else if (p.c.x > 33.6) { p.c.x = 33.6; p.v.x = -Math.abs(p.v.x) * 0.3; }
    if (p.c.z < -29.6) { p.c.z = -29.6; p.v.z = Math.abs(p.v.z) * 0.3; } else if (p.c.z > -0.4) { p.c.z = -0.4; p.v.z = -Math.abs(p.v.z) * 0.3; }
  }
  function step(p: Piece, dt: number) {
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
        if (p.v.y < -3 && clock - landT > 0.05) { landT = clock; onLand(p.c, -p.v.y, p.size); }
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
  return { step, tick(dt: number) { clock += dt; } };
}

/** 진열 장식 고르기(빅캣 동안 — 원래 marketProps.cullDeco 대신): 카메라에서 far m 안 것 + 날아가는(눕는) 조각만 앞쪽 칸에 모아 count 를 줄임.
 *  cone 이 있으면 화면 밖 것도 뺌(11-27 그리기 90 — 다 빠진 종류는 그리기 호출 없음) · 카메라가 0.5 m 넘게 움직였거나 돌았거나 조각이 새로 움직이기 시작했을 때(touch)만 다시 고름 */
export function createDecoCull(far: number, cone: ViewCone | null = null) {
  const kinds = new Map<Deco, (Piece | null)[]>();
  const last = new THREE.Vector3(1e9, 0, 0), m4 = new THREE.Matrix4(), mo = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  let dirty = true, on = false;
  /** 진열 하나를 칸 n 에(제자리면 원래 행렬, 움직였으면 조각 자리로) */
  function put(d: Deco, i: number, n: number, p: Piece | null) {
    const M = d.im.instanceMatrix.array as Float32Array;
    if (!p || p.state === 0) M.set(d.mats.subarray(i * 16, i * 16 + 16), n * 16);
    else { const o = p.deco!.off; m4.compose(p.c, p.q, one).multiply(mo.makeTranslation(o.x, o.y, o.z)); m4.toArray(M, n * 16); }
    if (d.cols && d.im.instanceColor) (d.im.instanceColor.array as Float32Array).set(d.cols.subarray(i * 3, i * 3 + 3), n * 3);
    if (p) p.deco!.slot = n;
  }
  function lay(cam: THREE.Vector3 | null) {
    const f2 = far * far;
    for (const [d, list] of kinds) {
      let n = 0;
      d.pos.forEach((at, i) => {
        const p = list[i];
        const w = p ? p.c : at;
        if (cam && !(p && (p.state === 1 || p.state === 2)) && (w.distanceToSquared(cam) > f2 || (cone && !cone.sees(w, 0.4)))) { if (p) p.deco!.slot = -1; return; } // 멀거나 화면 밖(11-27)
        put(d, i, n++, p);
      });
      d.im.count = n; d.im.visible = n > 0; // 하나도 없으면 그리기 호출도 뺌
      d.im.instanceMatrix.needsUpdate = true; if (d.im.instanceColor) d.im.instanceColor.needsUpdate = true;
    }
  }
  const kind = (d: Deco) => { let l = kinds.get(d); if (!l) { l = new Array<Piece | null>(d.pos.length).fill(null); kinds.set(d, l); } return l; };
  return {
    /** 진열 종류 하나 등록(조각이 없는 종류도 — 먼 것을 빼려고) */
    kind(d: Deco) { kind(d); },
    /** 진열 i 가 조각 p */
    add(d: Deco, i: number, p: Piece) { kind(d)[i] = p; },
    /** 모두 원래 차례로 그림(빅캣 시작 · 카메라를 안 줄 때) */
    all() { on = false; lay(null); },
    cull(cam: THREE.Vector3 | null) {
      if (!cam) { if (on) { on = false; lay(null); } return; }
      const mv = cone ? cone.moved(0.5) : cam.distanceToSquared(last) >= 0.25; // 0.5 m 넘게 움직였거나 (화면 고르기면) 돌았을 때만
      if (on && !dirty && !mv) return;
      on = true; dirty = false; last.copy(cam);
      lay(cam);
    },
    touch() { dirty = true; },
    /** [한 판 더]: 칸을 원래 차례로 · 보이게(원래 marketProps.cullDeco 가 다시 고름) */
    reset() { on = false; dirty = true; last.set(1e9, 0, 0); for (const [d, list] of kinds) { list.forEach((p, i) => { if (p) p.deco!.slot = i; }); d.im.visible = true; } },
  };
}

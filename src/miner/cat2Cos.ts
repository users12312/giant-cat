// 광부 고양이(cat2) 꾸미기 보상 입히기: 꼬리(줄무늬·솜털 끝·리본·별빛 끝) · 귀(꽃·리본·왕관·개척자 깃발). 배지는 3D 가 아니라 이름 옆(src/ui/rewardArt.ts).
// 모델: public/models/cosmetics.glb(블렌더 스크립트 tools/blender/build_cosmetics.sh 로 만듦 — 점토 같은 둥근 모양 + 꼭짓점 색·빛 가림 굽기, 물건마다 700~1,500 삼각형).
//  줄무늬만 모델이 아니라 꼬리 겉면에 그리는 셰이더(cat2CosStripe.ts).
// cat2 파일은 건드리지 않는다: 뼈 있는 몸(cat.body)의 뼈대에서 뼈를 이름으로 찾아 자식으로 붙임 → 꼬리 용수철·귀 흔들림을 그대로 따라가고,
//  꼬리를 뺏기면(첫 마디 크기 0) 꼬리 꾸미기도 같이 접힌다. 멀리 단계(showFull(false))에선 몸과 같이 숨김(인스턴스의 showFull 을 감쌈).
// 자리·크기는 모델에서 잰다: 묶기 자세(bind) 꼭짓점을 뼈마다 모아 꼬리 굵기·귀 크기·정수리 높이를 구함(모델이 바뀌어도 맞음).
// 모델은 처음 dressCat2 때 받기 시작(약 50KB) → 받기 전에 set 한 것은 받은 뒤 저절로 입혀짐. 입을 때 '뿅' 하고 튀어나옴(크기 용수철).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { soften } from '../world/soft';
import { createStripeShell, type TailLine } from './cat2CosStripe';
import type { Cat2Miner } from './cat2';
import { WEAR_SLOTS, type ItemId } from '../../shared/reward';

/** 입은 것(칸마다). neck·back 은 없어도 됨(예전 호출 그대로 됨) */
export interface CosLook { tail: ItemId | null; ear: ItemId | null; neck?: ItemId | null; back?: ItemId | null }

// ── 모델 재기(묶기 자세 = 모델 단위, 꼬리 뿌리 → 끝)
export interface CosMeasure {
  tail: { p: THREE.Vector3[]; r: number[]; tip: THREE.Vector3; rAt(c: THREE.Vector3, dir: THREE.Vector3, span: number): number };
  ear: Record<'L' | 'R', { base: THREE.Vector3; tip: THREE.Vector3; out: number; w: number; front: THREE.Vector3 }>;
  head: { top: THREE.Vector3; w: number };
  inv: Map<string, THREE.Matrix4>; // 뼈 이름 → 묶기 자세 역행렬(묶기 공간 → 뼈 안 좌표)
  line: TailLine;
  /** 몸 단면(높이 y 에서): 가운데 · 각도별 바깥 반지름(0 = 앞 +z, 시계 반대 48칸) · 평균 반지름 */
  ring(y: number): { c: THREE.Vector3; r: number[]; mean: number; at(th: number): number };
  neckY: number;
}
const cache = new WeakMap<THREE.BufferGeometry, CosMeasure>();

export function measureCat2(mesh: THREE.SkinnedMesh): CosMeasure {
  const hit = cache.get(mesh.geometry); if (hit) return hit;
  const sk = mesh.skeleton, g = mesh.geometry;
  const pos = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
  const idx = (n: string) => sk.bones.findIndex((b) => b.name === n);
  const inv = new Map<string, THREE.Matrix4>();
  sk.bones.forEach((b, i) => inv.set(b.name, sk.boneInverses[i]));
  const bp = (n: string) => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[idx(n)].clone().invert());
  const groups = new Map<number, THREE.Vector3[]>();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    let bj = 0, bw = 0;
    for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bj = si.getComponent(i, k); } }
    if (bw < 0.45) continue;
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix);
    let a = groups.get(bj); if (!a) groups.set(bj, a = []); a.push(v.clone());
  }
  const vs = (...ns: string[]) => ns.flatMap((n) => groups.get(idx(n)) ?? []);
  const p = [1, 2, 3, 4, 5].map((i) => bp('tail_' + i));
  const tv = vs('tail_1', 'tail_2', 'tail_3', 'tail_4', 'tail_5');
  const d5 = p[4].clone().sub(p[3]).normalize();
  const tip = p[4].clone().addScaledVector(d5, Math.max(0.02, ...vs('tail_5').map((q) => q.clone().sub(p[4]).dot(d5))));
  const ends = [...p, tip];
  const _a = new THREE.Vector3(), _d = new THREE.Vector3();
  const radiusAt = (c: THREE.Vector3, dir: THREE.Vector3, span: number) => {
    const ds: number[] = [];
    for (const q of tv) { _a.copy(q).sub(c); const t = _a.dot(dir); if (Math.abs(t) > span) continue; ds.push(_d.copy(_a).addScaledVector(dir, -t).length()); }
    ds.sort((x, y) => x - y);
    return ds.length ? ds[Math.floor(ds.length * 0.8)] : 0.05;
  };
  const r = [0, 1, 2, 3, 4].map((i) => {
    const dir = ends[i + 1].clone().sub(ends[i]), L = dir.length(); dir.normalize();
    return radiusAt(ends[i].clone().addScaledVector(dir, L / 2), dir, Math.max(0.015, L * 0.18));
  });
  const ear = (s: 'L' | 'R') => {
    const a = vs('ear_' + s, 'ear_' + s + '2');
    const box = new THREE.Box3().setFromPoints(a), c = box.getCenter(new THREE.Vector3());
    const top = a.reduce((m, q) => (q.y > m.y ? q : m), a[0]);
    const by = box.min.y + (box.max.y - box.min.y) * 0.3, low = a.filter((q) => q.y < box.min.y + (box.max.y - box.min.y) * 0.5);
    const f = low.reduce((m, q) => (q.z > m.z ? q : m), low[0] ?? c);
    return { base: new THREE.Vector3(c.x, by, c.z), tip: top.clone(), out: Math.sign(c.x) || 1, w: box.max.x - box.min.x, front: new THREE.Vector3(c.x, by, f.z) };
  };
  const eL = ear('L'), eR = ear('R');
  const hv = vs('body_top').filter((q) => Math.abs(q.x) < Math.abs(eL.base.x - eR.base.x) * 0.25);
  const top = hv.reduce((m, q) => (q.y > m.y ? q : m), hv[0] ?? eL.base.clone());
  // 몸 단면: 팔·꼬리·귀 점은 빼고(몸통만) 높이 y 근처 점을 각도별로 모아 가장 바깥 반지름
  const torso = [...groups.entries()].filter(([b]) => /^(root|body_)/.test(sk.bones[b]?.name ?? '')).flatMap(([, a]) => a);
  const ringCache = new Map<number, ReturnType<CosMeasure['ring']>>();
  const ring = (y: number) => {
    const key = Math.round(y * 1000); const hit = ringCache.get(key); if (hit) return hit;
    const sl = torso.filter((q) => Math.abs(q.y - y) < 0.035);
    const bx = new THREE.Box3().setFromPoints(sl), c = bx.getCenter(new THREE.Vector3()); c.y = y;
    const N = 48, rr = new Array<number>(N).fill(0);
    for (const q of sl) { const th = Math.atan2(q.x - c.x, q.z - c.z), i = ((Math.round(th / (Math.PI * 2) * N) % N) + N) % N; rr[i] = Math.max(rr[i], Math.hypot(q.x - c.x, q.z - c.z)); }
    for (let k = 0; k < 3; k++) for (let i = 0; i < N; i++) if (!rr[i]) rr[i] = Math.max(rr[(i + N - 1) % N], rr[(i + 1) % N]); // 빈 칸 메우기
    const sm = rr.map((_, i) => (rr[(i + N - 1) % N] + 2 * rr[i] + rr[(i + 1) % N]) / 4);
    const mean = sm.reduce((a, b) => a + b, 0) / N;
    const at = (th: number) => { const f = ((th / (Math.PI * 2)) * N % N + N) % N, i = Math.floor(f), t = f - i; return sm[i] * (1 - t) + sm[(i + 1) % N] * t; };
    const o = { c, r: sm, mean, at }; ringCache.set(key, o); return o;
  };
  const yMid = bp('body_mid').y, yTop = bp('body_top').y;
  const m: CosMeasure = {
    ring, neckY: yMid + (yTop - yMid) * 0.6,
    tail: { p: ends, r, tip, rAt: radiusAt },
    ear: { L: eL, R: eR }, head: { top: top.clone(), w: Math.abs(eL.base.x - eR.base.x) }, inv,
    line: { p: ends, up: new THREE.Vector3(0, 1, 0) },
  };
  cache.set(mesh.geometry, m);
  return m;
}

// ── 모델 받기(한 번)
const NODE: Partial<Record<ItemId, string>> = {
  ear_flower: 'cos_flower', ear_bow: 'cos_bow', ear_crown: 'cos_crown', ear_pioneer: 'cos_flag',
  tail_ribbon: 'cos_tailbow', tail_fluff: 'cos_fluff', tail_star: 'cos_star',
  neck_bowtie: 'cos_bowtie', neck_bell: 'cos_collar', back_pack: 'cos_pack',
};
/** 몸에 두르는 물건(고리 반지름 1 = 몸 반지름): 각도마다 몸 단면에 맞게 바깥으로 밀어 둔 도형(모두 같이 씀) */
const RING_ITEMS: Partial<Record<ItemId, { pad: number }>> = { neck_bell: { pad: 0.02 } };
const warped = new WeakMap<CosMeasure, Map<ItemId, CosGeo>>();
function ringGeo(id: ItemId, M: CosMeasure): CosGeo | null {
  const c = cosGeo(id), w = RING_ITEMS[id]; if (!c || !w) return c;
  let mm = warped.get(M); if (!mm) warped.set(M, mm = new Map());
  const hit = mm.get(id); if (hit) return hit;
  const R = M.ring(M.neckY), g = c.geo.clone(), src = c.geo.getAttribute('position'), n = src.count;
  const out = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(src, i).applyMatrix4(c.node); // 압축 풀기 → 물건 좌표
    const rad = Math.hypot(v.x, v.z), th = Math.atan2(v.x, v.z), k = R.at(th) / R.mean;
    const nr = rad + (k - 1) + w.pad;
    if (rad > 1e-5) { v.x *= nr / rad; v.z *= nr / rad; }
    v.toArray(out, i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  const nm = c.geo.getAttribute('normal'); if (nm) g.setAttribute('normal', nm); // 법선은 그대로(밀기만 해서 거의 같음)
  g.computeBoundingBox(); g.computeBoundingSphere(); // 복제가 들고 온 옛(압축 단위) 상자는 버림
  const o = { geo: g, node: new THREE.Matrix4() }; mm.set(id, o); return o;
}
/** 도형 + 노드 행렬(압축 때 생긴 양자화 풀기 크기 — 도형에 굽지 않고 붙일 때 곱함) */
export interface CosGeo { geo: THREE.BufferGeometry; node: THREE.Matrix4 }
let geos: Map<string, CosGeo> | null = null;
let loading: Promise<Map<string, CosGeo>> | null = null;
/** 꾸미기 모델을 받아 둠(두 번 불러도 한 번만) */
export function loadCosmetics(base = '/models/'): Promise<Map<string, CosGeo>> {
  return (loading ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base + 'cosmetics.glb').then((gl) => {
    const m = new Map<string, CosGeo>();
    gl.scene.updateMatrixWorld(true);
    gl.scene.traverse((o) => {
      const me = o as THREE.Mesh; if (!me.isMesh) return;
      const name = me.name.startsWith('cos_') || !me.parent ? me.name : me.parent.name;
      me.geometry.computeBoundingSphere();
      m.set(name, { geo: me.geometry, node: me.matrixWorld.clone() });
    });
    return (geos = m);
  }));
}
export const cosGeo = (id: ItemId) => { const n = NODE[id]; return (n && geos?.get(n)) || null; };
export const cosmeticsReady = () => geos !== null;

// ── 붙이는 자리: 물건 좌표(cosmetics_build.py 머리말) → 묶기 공간. 돌려줌: 뼈 이름 · 행렬 · 별처럼 도는 축(물건 좌표)
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** 물건의 앞(+z) → F, 위(+y) → 대략 U */
function faceTo(at: THREE.Vector3, F: THREE.Vector3, U: THREE.Vector3, s: number) {
  const Z = F.clone().normalize(), X = U.clone().cross(Z).normalize(), Y = Z.clone().cross(X);
  return new THREE.Matrix4().makeBasis(X.multiplyScalar(s), Y.multiplyScalar(s), Z.multiplyScalar(s)).setPosition(at);
}
/** 물건의 +y → A(축), +z → 대략 U */
function alongTo(at: THREE.Vector3, A: THREE.Vector3, U: THREE.Vector3, s: number) {
  const Y = A.clone().normalize(), Z = U.clone().addScaledVector(Y, -U.dot(Y)).normalize(), X = Y.clone().cross(Z);
  return new THREE.Matrix4().makeBasis(X.multiplyScalar(s), Y.multiplyScalar(s), Z.multiplyScalar(s)).setPosition(at);
}
export interface Place { bone: string; m: THREE.Matrix4; spin?: boolean; glow?: boolean }
export function placeOf(id: ItemId, M: CosMeasure): Place | null {
  const T = M.tail, dirOf = (i: number) => T.p[i + 1].clone().sub(T.p[i]).normalize();
  const up = V(0, 1, 0);
  switch (id) {
    case 'tail_fluff': { const d = dirOf(4), r = T.r[4]; return { bone: 'tail_5', m: alongTo(T.tip.clone().addScaledVector(d, -r * 0.55), d, up, r * 1.05) }; }
    case 'tail_star': { const d = dirOf(4), r = T.r[4], s = r * 3.7; return { bone: 'tail_5', m: alongTo(T.tip.clone().addScaledVector(d, s * 0.3), d, V(1, 0, 0), s), spin: true, glow: true }; }
    case 'tail_ribbon': {
      const i = 1, d = dirOf(i), c = T.p[i].clone().lerp(T.p[i + 1], 0.4), r = T.rAt(c, d, T.p[i].distanceTo(T.p[i + 1]) * 0.25);
      return { bone: 'tail_2', m: alongTo(c, d, up, r * 0.95) };
    }
    case 'ear_flower': {
      const e = M.ear.L, at = e.front.clone().add(V(e.out * e.w * 0.32, -e.w * 0.02, e.w * 0.02));
      return { bone: 'ear_L', m: faceTo(at, V(e.out * 0.5, 0.25, 1), V(-e.out * 0.35, 1, 0), e.w * 2.0) };
    }
    case 'ear_bow': {
      const e = M.ear.R, at = e.front.clone().add(V(e.out * e.w * 0.28, 0, e.w * 0.02));
      return { bone: 'ear_R', m: faceTo(at, V(e.out * 0.45, 0.2, 1), V(-e.out * 0.55, 1, 0), e.w * 2.2) };
    }
    case 'ear_crown': {
      const s = M.head.w * 1.15, at = V(0, M.head.top.y - s * 0.08, M.head.top.z - s * 0.04);
      return { bone: 'body_top', m: alongTo(at, V(0.07, 1, -0.1), V(0, 0, 1), s) };
    }
    case 'ear_pioneer': {
      const e = M.ear.L, s = e.w * 3.3, at = e.base.clone().add(V(-e.out * e.w * 0.5, -e.w * 0.4, -e.w * 0.5));
      const A = V(e.out * 0.28, 1, -0.2).normalize(), X = V(e.out, 0, -0.3).normalize();
      const Z = X.clone().cross(A).normalize(), Xo = A.clone().cross(Z);
      return { bone: 'body_top', m: new THREE.Matrix4().makeBasis(Xo.multiplyScalar(s), A.clone().multiplyScalar(s), Z.multiplyScalar(s)).setPosition(at) };
    }
    case 'neck_bell': { // 고리: 몸 단면 가운데, 평균 반지름 크기(모양은 ringGeo 가 각도마다 맞춤)
      const R = M.ring(M.neckY);
      return { bone: 'body_top', m: new THREE.Matrix4().makeScale(R.mean, R.mean, R.mean).setPosition(R.c) };
    }
    case 'neck_bowtie': {
      const R = M.ring(M.neckY), at = R.c.clone().add(V(0, -R.mean * 0.04, R.at(0) + R.mean * 0.02));
      return { bone: 'body_top', m: faceTo(at, V(0, 0.2, 1), up, R.mean * 0.95) };
    }
    case 'back_pack': {
      const y = M.neckY - (M.neckY - M.tail.p[0].y) * 0.42, R = M.ring(y), at = R.c.clone().add(V(0, 0, -R.at(Math.PI) + R.mean * 0.06));
      return { bone: 'body_mid', m: faceTo(at, V(0, 0.12, -1), up, R.mean * 1.25) };
    }
    default: return null;
  }
}

// ── 재질(모두 같이 씀): cat2 와 같은 부드러운 램버트 + 꼭짓점 색
let matCache: { base: THREE.MeshLambertMaterial; glow: THREE.MeshLambertMaterial } | null = null;
export function cosMats() {
  return (matCache ??= {
    base: soften(new THREE.MeshLambertMaterial({ vertexColors: true }), { wrap: 0.6, rim: 0.28, pastel: 0 }),
    glow: soften(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffb024, emissiveIntensity: 0.32 }), { wrap: 0.8, rim: 0.35, pastel: 0 }),
  });
}

// ── 입었을 때 움직임: 뿅(크기 용수철) · 별은 꼬리 축으로 천천히 돎. 그릴 때(onBeforeRender) 행렬을 바꿈 → 따로 update 를 부를 필요 없음
const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _s = new THREE.Matrix4();
interface WornData { base: THREE.Matrix4; node: THREE.Matrix4; t0: number; spin: boolean }
/** 꾸미기 한 개의 지금 행렬(뼈 안 좌표): 자리 × (돎) × (뿅) × 노드 */
export function cosAnimMatrix(u: WornData, out: THREE.Matrix4) {
  const now = performance.now() / 1000, t = now - u.t0;
  const k = t < 0 ? 0 : t > 1.2 ? 1 : 1 - Math.exp(-7 * t) * Math.cos(t * 17) * (1 - Math.min(1, t * 0.4)); // 0 → 1.1 → 1 튕김
  out.copy(u.base);
  if (u.spin) out.multiply(_r.makeRotationY(now * 1.4));
  if (k !== 1) out.multiply(_s.makeScale(k, k, k));
  return out.multiply(u.node);
}
/** 꾸미기 메시 하나(뼈에 붙이기 전). base = 물건 좌표 → 붙일 곳 좌표 */
export function cosMesh(id: ItemId, base: THREE.Matrix4, pop: boolean, glow = false, spin = false, M?: CosMeasure): THREE.Mesh | null {
  const c = M ? ringGeo(id, M) : cosGeo(id); if (!c) return null;
  const m = new THREE.Mesh(c.geo, glow ? cosMats().glow : cosMats().base);
  const u: WornData = { base, node: c.node, t0: pop ? performance.now() / 1000 : -9, spin };
  m.matrixAutoUpdate = false; m.matrix.copy(base).multiply(c.node);
  m.onBeforeRender = () => { if (m.parent) m.matrixWorld.multiplyMatrices(m.parent.matrixWorld, cosAnimMatrix(u, _m)); };
  return m;
}

/** cat2 한 마리에 꾸미기를 입힘. set 으로 바꿔 입기(입을 때 뿅), 멀리 단계에선 저절로 숨음 */
export function dressCat2(cat: Cat2Miner, look: CosLook = { tail: null, ear: null }) {
  const M = measureCat2(cat.body);
  const bones = new Map(cat.body.skeleton.bones.map((b) => [b.name, b]));
  let worn: THREE.Object3D[] = [], shown = true, shadow = false, cur: ItemId[] = [], want = look;
  const ids = (l: CosLook) => WEAR_SLOTS.map((k) => l[k] ?? null).filter((x): x is ItemId => !!x);
  const orig = cat.showFull.bind(cat);
  cat.showFull = (v: boolean) => { shown = v; orig(v); for (const m of worn) m.visible = v; };
  function put(id: ItemId, pop: boolean) {
    if (id === 'tail_stripe') { const sh = createStripeShell(cat.body, M.line); cat.body.add(sh); worn.push(sh); return; }
    const pl = placeOf(id, M), b = pl && bones.get(pl.bone);
    const m = pl && b && cosMesh(id, new THREE.Matrix4().multiplyMatrices(M.inv.get(pl.bone)!, pl.m), pop, pl.glow, pl.spin, M);
    if (!m || !b) return;
    m.castShadow = shadow; m.visible = shown; m.name = 'cos:' + id;
    b.add(m); worn.push(m);
  }
  function apply(l: CosLook) {
    const prev = cur;
    for (const m of worn) m.removeFromParent();
    worn = [];
    cur = ids(l);
    for (const id of cur) put(id, !prev.includes(id));
    for (const m of worn) m.visible = shown;
  }
  function set(l: CosLook) {
    want = { ...l };
    if (geos) apply(want);
    else void loadCosmetics().then(() => apply(want));
  }
  if (geos) { cur = ids(look); apply(look); } else set(look);
  return {
    set,
    castShadow(v: boolean) { shadow = v; for (const m of worn) if (m.name !== 'cos:tail_stripe') m.castShadow = v; },
  };
}
export type Cat2Dress = ReturnType<typeof dressCat2>;

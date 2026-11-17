// 광부 고양이(cat2) 꾸미기 보상 입히기: 꼬리(줄무늬·솜털 끝·리본·별빛 끝) · 귀(꽃·리본·왕관·개척자 깃발). 배지는 3D 가 아니라 이름 옆(src/ui/rewardArt.ts).
// cat2 파일은 건드리지 않는다: 뼈 있는 몸(cat.body)의 뼈대에서 뼈를 이름으로 찾아 작은 도형을 자식으로 붙임 → 뼈 따라 같이 움직이고,
//  꼬리를 뺏기면(첫 마디 크기 0) 꼬리 꾸미기도 같이 접힌다. 멀리 단계(showFull(false))에선 몸과 같이 숨김(인스턴스의 showFull 을 감쌈).
// 자리·굵기는 모델에서 잰다: 묶기 자세(bind) 꼭짓점을 뼈마다 모아 꼬리 둘레·귀 크기·정수리 높이를 구함(모델이 바뀌어도 맞음). 처음 한 번만 재고 모두 같이 씀.
// 모양: 저폴리 둥근 도형 + 꼭짓점 색 + cat2 와 같은 부드러운 램버트(soften). 꾸미기 하나 = 그리기 1번(뼈 하나에 몰아 붙임, 줄무늬만 3번).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { soften } from '../world/soft';
import type { Cat2Miner } from './cat2';
import type { ItemId } from '../../shared/reward';

export interface CosLook { tail: ItemId | null; ear: ItemId | null }
type Part = { bone: string; geo: THREE.BufferGeometry; glow?: boolean };

// ── 모델 재기(묶기 자세 = 모델 단위, 꼬리 뿌리 → 끝)
interface Measure {
  tail: { p: THREE.Vector3[]; r: number[]; tip: THREE.Vector3; rAt(c: THREE.Vector3, dir: THREE.Vector3, span: number): number }; // 마디 뿌리 5 + 끝 · 마디 가운데 굵기(반지름) · 아무 데나 굵기
  ear: Record<'L' | 'R', { base: THREE.Vector3; tip: THREE.Vector3; out: number; w: number; front: THREE.Vector3 }>;
  head: { top: THREE.Vector3; w: number };
  inv: Map<string, THREE.Matrix4>; // 뼈 이름 → 묶기 자세 역행렬(묶기 공간 → 뼈 안 좌표)
}
const cache = new WeakMap<THREE.BufferGeometry, Measure>();

function measure(mesh: THREE.SkinnedMesh): Measure {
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
  // 꼬리: 마디 뿌리 5 + 끝(마지막 마디 꼭짓점 중 가장 먼 것)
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
  // 귀: 뿌리(가장 낮은 쪽 가운데) · 끝(가장 높은 점) · 바깥쪽 부호 · 폭
  const ear = (s: 'L' | 'R') => {
    const a = vs('ear_' + s, 'ear_' + s + '2');
    const box = new THREE.Box3().setFromPoints(a), c = box.getCenter(new THREE.Vector3());
    const top = a.reduce((m, q) => (q.y > m.y ? q : m), a[0]);
    const by = box.min.y + (box.max.y - box.min.y) * 0.3, low = a.filter((q) => q.y < box.min.y + (box.max.y - box.min.y) * 0.5);
    const f = low.reduce((m, q) => (q.z > m.z ? q : m), low[0] ?? c); // 귀 아래쪽 앞면(가장 앞으로 나온 점)
    return { base: new THREE.Vector3(c.x, by, c.z), tip: top.clone(), out: Math.sign(c.x) || 1, w: box.max.x - box.min.x, front: new THREE.Vector3(c.x, by, f.z) };
  };
  const eL = ear('L'), eR = ear('R');
  const hv = vs('body_top').filter((q) => Math.abs(q.x) < Math.abs(eL.base.x - eR.base.x) * 0.25);
  const top = hv.reduce((m, q) => (q.y > m.y ? q : m), hv[0] ?? eL.base.clone());
  const m: Measure = {
    tail: { p: ends, r, tip, rAt: radiusAt },
    ear: { L: eL, R: eR }, head: { top: top.clone(), w: Math.abs(eL.base.x - eR.base.x) }, inv,
  };
  cache.set(mesh.geometry, m);
  return m;
}

// ── 도형 도우미(꼭짓점 색 + 위치 놓기 → 하나로 합침)
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
function paint(g: THREE.BufferGeometry, hex: number) {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute('uv');
  const c = new THREE.Color(hex), a = new Float32Array(n.getAttribute('position').count * 3);
  for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  n.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return n;
}
/** g 를 크기 s(숫자 또는 xyz) → y 축을 dir 로 → at 으로 옮김 */
function put(g: THREE.BufferGeometry, at: THREE.Vector3, dir: THREE.Vector3 = Y, s: number | [number, number, number] = 1, spin = 0) {
  if (spin) g.rotateY(spin);
  _s.set(...(typeof s === 'number' ? [s, s, s] as [number, number, number] : s));
  _q.setFromUnitVectors(Y, dir.clone().normalize());
  return g.applyMatrix4(_m.compose(at, _q, _s));
}
const ball = (r: number, hex: number, w = 10, h = 7) => paint(new THREE.SphereGeometry(r, w, h), hex);
const merge = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs)!;

const COL = { stripe: 0x9a4a1c, cream: 0xfff1d8, pink: 0xff9cbc, pinkDeep: 0xe86f96, gold: 0xffc94a, goldDeep: 0xe0a21c, red: 0xec6474, petal: 0xfff6f0, leaf: 0x6cbf63, pole: 0x8a5a34 };

/** 리본 매듭(가운데 + 고리 둘 + 꼬리 둘). 크기 k, 앞 = +z, 위 = +y */
function bow(k: number, hex: number, deep: number) {
  const gs: THREE.BufferGeometry[] = [ball(k * 0.32, deep)];
  for (const sx of [-1, 1]) {
    gs.push(put(paint(new THREE.SphereGeometry(k * 0.5, 10, 7), hex), new THREE.Vector3(sx * k * 0.52, k * 0.08, 0), new THREE.Vector3(sx, 0.25, 0), [0.62, 1, 0.42]));
    gs.push(put(paint(new THREE.ConeGeometry(k * 0.2, k * 0.75, 6), hex), new THREE.Vector3(sx * k * 0.25, -k * 0.45, 0), new THREE.Vector3(-sx * 0.35, 1, 0)));
  }
  return merge(gs);
}
/** 별(통통한 쿠키 모양). 지름 k, 앞 = +z */
function star(k: number, hex: number) {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, rr = (i % 2 ? 0.45 : 1) * k / 2; i ? sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  const g = new THREE.ExtrudeGeometry(sh, { depth: k * 0.16, bevelEnabled: true, bevelThickness: k * 0.08, bevelSize: k * 0.07, bevelSegments: 2 });
  g.translate(0, 0, -k * 0.08);
  return paint(g, hex);
}

function build(id: ItemId, M: Measure): Part[] {
  const T = M.tail, seg = (i: number, f: number) => T.p[i].clone().lerp(T.p[i + 1], f), dirOf = (i: number) => T.p[i + 1].clone().sub(T.p[i]).normalize();
  const rTip = T.r[4];
  switch (id) {
    case 'tail_stripe': { // 꼬리 길이의 30·52·74% 자리에 납작한 띠(꼬리 둘레에 딱 붙게, 그 자리 굵기로)
      const lens = [0, 1, 2, 3, 4].map((i) => T.p[i + 1].distanceTo(T.p[i])), all = lens.reduce((a, b) => a + b, 0);
      return [0.3, 0.52, 0.74].map((f) => {
        let d = f * all, i = 0; while (i < 4 && d > lens[i]) d -= lens[i++];
        const dir = dirOf(i), c = seg(i, d / lens[i]), r = T.rAt(c, dir, lens[i] * 0.2);
        return { bone: 'tail_' + (i + 1), geo: put(paint(new THREE.TorusGeometry(r * 0.97, r * 0.12, 5, 20).rotateX(Math.PI / 2), COL.stripe), c, dir, [1, 2.6, 1]) };
      });
    }
    case 'tail_fluff': { // 끝에 크림색 솜뭉치(큰 공 + 작은 공 넷)
      const d = dirOf(4), c = T.tip.clone().addScaledVector(d, -rTip * 0.4), gs = [ball(rTip * 1.4, COL.cream, 12, 9)];
      const side = new THREE.Vector3().crossVectors(d, Y).normalize(), up = new THREE.Vector3().crossVectors(side, d);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; gs.push(put(ball(rTip * 0.95, COL.cream, 9, 6), c.clone().addScaledVector(side, Math.cos(a) * rTip * 1.2).addScaledVector(up, Math.sin(a) * rTip * 1.2).addScaledVector(d, -rTip * 0.5))); }
      gs.forEach((g, k) => { if (!k) put(g, c); });
      return [{ bone: 'tail_5', geo: merge(gs) }];
    }
    case 'tail_ribbon': { // 첫 마디 끝쪽: 분홍 띠 + 위에 리본
      const i = 1, c = seg(i, 0.35), d = dirOf(i), r = T.r[i];
      const band = put(paint(new THREE.TorusGeometry(r * 1.0, r * 0.2, 6, 18).rotateX(Math.PI / 2), COL.pink), c, d, [1, 1.6, 1]);
      const side = new THREE.Vector3().crossVectors(d, Y).normalize(), up = new THREE.Vector3().crossVectors(side, d).normalize();
      const b = bow(r * 2.1, COL.pink, COL.pinkDeep);
      b.applyMatrix4(_m.makeBasis(new THREE.Vector3().crossVectors(up, d), up, d)); // 리본 앞면이 꼬리 끝 쪽(뒤에서 보임)
      b.translate(...c.clone().addScaledVector(up, r * 1.05).toArray());
      return [{ bone: 'tail_2', geo: merge([band, b]) }];
    }
    case 'tail_star': { // 끝에 금별(은은히 빛남)
      const d = dirOf(4), side = new THREE.Vector3().crossVectors(d, Y);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0); else side.normalize();
      const g = merge([star(rTip * 3.4, COL.gold), star(rTip * 3.4, COL.gold).rotateY(Math.PI / 2)]); // 십자로 두 장 → 어느 쪽에서 봐도 별
      g.applyMatrix4(_m.makeBasis(new THREE.Vector3().crossVectors(Y, side).normalize(), Y, side));
      g.translate(...T.tip.clone().addScaledVector(d, rTip * 0.6).toArray());
      return [{ bone: 'tail_5', geo: g, glow: true }];
    }
    case 'ear_flower': { // 왼쪽 귀 바깥 아래: 꽃잎 다섯 + 금빛 가운데, 앞을 봄
      const e = M.ear.L, k = e.w * 0.75, c = e.front.clone().add(new THREE.Vector3(e.out * e.w * 0.3, -e.w * 0.05, k * 0.25));
      const gs = [put(ball(k * 0.42, COL.gold, 8, 6), new THREE.Vector3(0, 0, k * 0.2), Y, [1, 1, 0.7])];
      for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; gs.push(put(ball(k * 0.48, COL.pink, 8, 6), new THREE.Vector3(Math.cos(a) * k * 0.62, Math.sin(a) * k * 0.62, 0), Y, [1, 1, 0.45])); }
      const g = merge(gs); g.rotateY(e.out * 0.35); g.rotateZ(e.out * -0.3); g.translate(c.x, c.y, c.z);
      return [{ bone: 'ear_L', geo: g }];
    }
    case 'ear_bow': { // 오른쪽 귀 뿌리 바깥
      const e = M.ear.R, c = e.front.clone().add(new THREE.Vector3(e.out * e.w * 0.25, 0, e.w * 0.15));
      const g = bow(e.w * 0.8, COL.red, 0xc84a5c); g.rotateZ(e.out * -0.45); g.rotateY(e.out * 0.35); g.translate(c.x, c.y, c.z);
      return [{ bone: 'ear_R', geo: g }];
    }
    case 'ear_crown': { // 정수리 가운데: 금 띠 + 뾰족 다섯 + 끝 구슬, 살짝 기울임
      const W = M.head.w * 0.85, h = W * 0.42, rr = W * 0.5, gs: THREE.BufferGeometry[] = [];
      gs.push(paint(new THREE.CylinderGeometry(rr, rr * 0.92, h, 14, 1, true), COL.gold));
      gs.push(paint(new THREE.CylinderGeometry(rr * 0.92, rr * 0.92, h * 0.2, 14).translate(0, -h * 0.4, 0), COL.goldDeep));
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 2 / 5, x = Math.sin(a) * rr * 0.92, z = Math.cos(a) * rr * 0.92;
        gs.push(put(paint(new THREE.ConeGeometry(rr * 0.3, h * 0.8, 5), COL.gold), new THREE.Vector3(x, h * 0.85, z)));
        gs.push(put(ball(rr * 0.13, i === 0 ? COL.red : 0xfff6e3, 6, 4), new THREE.Vector3(x * 1.04, h * 1.3, z * 1.04)));
      }
      const g = merge(gs); g.rotateZ(0.12); g.rotateX(-0.1);
      g.translate(M.head.top.x, M.head.top.y + h * 0.3, M.head.top.z - W * 0.05);
      return [{ bone: 'body_top', geo: g }];
    }
    case 'ear_pioneer': { // 왼쪽 귀 옆 머리에 꽂은 작은 깃발: 나무 막대 + 초록 삼각 깃 + 금 구슬
      const e = M.ear.L, H = e.w * 2.1, gs: THREE.BufferGeometry[] = [];
      gs.push(put(paint(new THREE.CylinderGeometry(e.w * 0.04, e.w * 0.05, H, 6), COL.pole), new THREE.Vector3(0, H / 2, 0)));
      const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(H * 0.55, -H * 0.17); sh.lineTo(0, -H * 0.36); sh.lineTo(0, 0);
      gs.push(paint(new THREE.ExtrudeGeometry(sh, { depth: e.w * 0.05, bevelEnabled: true, bevelThickness: e.w * 0.03, bevelSize: e.w * 0.03, bevelSegments: 1 }).translate(e.w * 0.03, H * 0.98, -e.w * 0.025), COL.leaf));
      gs.push(put(ball(e.w * 0.1, COL.gold, 8, 6), new THREE.Vector3(0, H * 1.02, 0)));
      const g = merge(gs); g.rotateZ(e.out * -0.35); g.rotateY(e.out > 0 ? Math.PI : 0);
      g.translate(e.base.x - e.out * e.w * 0.55, e.base.y - e.w * 0.25, e.base.z - e.w * 0.15);
      return [{ bone: 'body_top', geo: g }];
    }
    default: return [];
  }
}

// 같은 물건 도형은 모두가 같이 씀(뼈 안 좌표로 바꿔 둠)
const geoCache = new WeakMap<Measure, Map<ItemId, { bone: string; geo: THREE.BufferGeometry; glow?: boolean }[]>>();
function partsOf(id: ItemId, M: Measure) {
  let c = geoCache.get(M); if (!c) geoCache.set(M, c = new Map());
  let p = c.get(id);
  if (!p) { p = build(id, M).map((x) => ({ ...x, geo: x.geo.applyMatrix4(M.inv.get(x.bone)!) })); p.forEach((x) => x.geo.computeBoundingSphere()); c.set(id, p); }
  return p;
}
let matCache: { base: THREE.Material; glow: THREE.Material } | null = null;
function mats() {
  return (matCache ??= {
    base: soften(new THREE.MeshLambertMaterial({ vertexColors: true }), { wrap: 0.65, rim: 0.2, pastel: 0 }),
    glow: soften(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffb830, emissiveIntensity: 0.45 }), { wrap: 0.8, rim: 0.3, pastel: 0 }),
  });
}

/** cat2 한 마리에 꾸미기를 입힘. set 으로 바꿔 입기, 멀리 단계에선 저절로 숨음 */
export function dressCat2(cat: Cat2Miner, look: CosLook = { tail: null, ear: null }) {
  const M = measure(cat.body);
  const bones = new Map(cat.body.skeleton.bones.map((b) => [b.name, b]));
  let worn: THREE.Mesh[] = [], shown = true;
  const orig = cat.showFull.bind(cat);
  cat.showFull = (v: boolean) => { shown = v; orig(v); for (const m of worn) m.visible = v; };
  function set(l: CosLook) {
    for (const m of worn) m.removeFromParent();
    worn = [];
    for (const id of [l.tail, l.ear]) {
      if (!id) continue;
      for (const p of partsOf(id, M)) {
        const b = bones.get(p.bone); if (!b) continue;
        const m = new THREE.Mesh(p.geo, p.glow ? mats().glow : mats().base);
        m.visible = shown; m.name = 'cos:' + id; b.add(m); worn.push(m);
      }
    }
  }
  set(look);
  return { set, castShadow(v: boolean) { for (const m of worn) m.castShadow = v; } };
}
export type Cat2Dress = ReturnType<typeof dressCat2>;

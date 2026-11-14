// 새 광부 '말랑이'(blob) 모양: 크림색 젤리빈 몸 + 점 눈 둘 + 짧은 팔다리 + 머리 뒤 팀 색 두건(참고그림/캐릭터-후보-덮개.png).
// 모두 코드로 만든 매끈한 도형(부드러운 법선)이고, 뼈 있는 도형 하나로 합쳐 한 명 = 그리기 1번.
// 단위: 몸 키 1(발바닥 y=0, 앞 +z). blob.ts 가 0.35 배로 줄여 옛 광부(키 0.35)와 같은 크기로 쓴다.
// 옷: 광부복 = 팀 색 둥근 안전모 + 곡괭이 / 정장 = 나비넥타이 + 하얀 깃. 두건은 두 옷 모두 팀 색.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** 칠 종류: 0 보통(꼭짓점 색) · 1 팀 색을 곱함 · 2 안전모 등(밤에 빛남) · 5 곡괭이 머리(등급 색을 곱함) */
export const BK = { body: 0, team: 1, lamp: 2, pick: 5 } as const;

/** 뼈 번호와 묶을 때 자세의 관절 자리(몸 키 1 기준) */
export const BB = { root: 0, foot0: 1, foot1: 2, body: 3, top: 4, eyes: 5, hood: 6, arm0: 7, arm1: 8, grip: 9 } as const;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const JOINT = [
  V(0, 0, 0), V(0.125, 0.05, 0.03), V(-0.125, 0.05, 0.03), V(0, 0.12, 0), V(0, 0.55, 0),
  V(0, 0.745, 0.2), V(0, 0.9, -0.12), V(0.27, 0.5, 0), V(-0.27, 0.5, 0), V(-0.3, 0.3, 0.02),
];
export const PARENT = [-1, 0, 0, 0, 3, 4, 4, 3, 3, 8];

export const COL = { cream: 0xfdf3e3, creamD: 0xf0dfc4, eye: 0x4a3b3a, wood: 0xa8754a, collar: 0xfffbf3, tie: 0x2e2a35, lamp: 0xfff1b8, white: 0xffffff };

// ── 몸 옆모습(반지름 r, 높이 y): 아래는 살짝 평평, 위는 둥근 머리
const BODY: [number, number][] = [
  [0, 0.055], [0.16, 0.062], [0.245, 0.1], [0.284, 0.17], [0.297, 0.33],
  [0.29, 0.56], [0.28, 0.69], [0.26, 0.795], [0.228, 0.872], [0.172, 0.938], [0.092, 0.982], [0, 0.997],
];
const BODY_Z = 0.88; // 앞뒤로 조금 납작
/** 몸 반지름(높이 y에서, 옆모습 선을 따라) */
export function bodyR(y: number) {
  for (let i = 1; i < BODY.length; i++) if (y <= BODY[i][1]) {
    const [r0, y0] = BODY[i - 1], [r1, y1] = BODY[i];
    return r0 + (r1 - r0) * (y - y0) / (y1 - y0);
  }
  return 0;
}

/** 돌림 도형(위·아래 끝은 한 점으로 모임, 이음매 없음 → 법선이 매끈) */
function lathe(prof: [number, number][], radial: number, sz = 1): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  const n = prof.length;
  pos.push(0, prof[0][1], 0); // 아래 끝 = 0
  for (let i = 1; i < n - 1; i++) for (let j = 0; j < radial; j++) {
    const a = (j / radial) * Math.PI * 2, [r, y] = prof[i];
    pos.push(Math.sin(a) * r, y, Math.cos(a) * r * sz);
  }
  const top = pos.length / 3; pos.push(0, prof[n - 1][1], 0);
  const ring = (i: number, j: number) => 1 + (i - 1) * radial + (j % radial);
  for (let j = 0; j < radial; j++) idx.push(0, ring(1, j + 1), ring(1, j));
  for (let i = 1; i < n - 2; i++) for (let j = 0; j < radial; j++) {
    const a = ring(i, j), b = ring(i, j + 1), c = ring(i + 1, j), d = ring(i + 1, j + 1);
    idx.push(a, b, c, b, d, c);
  }
  for (let j = 0; j < radial; j++) idx.push(top, ring(n - 2, j), ring(n - 2, j + 1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** 고리(단면이 닫힌 도넛 모양, 끝 점 없음): 안전모 챙 */
function ringTube(prof: [number, number][], radial: number) {
  const pos: number[] = [], idx: number[] = [], n = prof.length;
  for (const [r, y] of prof) for (let j = 0; j < radial; j++) { const a = (j / radial) * Math.PI * 2; pos.push(Math.sin(a) * r, y, Math.cos(a) * r); }
  const v = (i: number, j: number) => (i % n) * radial + (j % radial);
  for (let i = 0; i < n; i++) for (let j = 0; j < radial; j++) idx.push(v(i, j), v(i, j + 1), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1), v(i + 1, j));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** 공(위·아래 끝 한 점, 이음매 없음) */
function ball(w: number, h: number) {
  const prof: [number, number][] = [];
  for (let i = 0; i <= h; i++) { const t = (i / h) * Math.PI; prof.push([Math.sin(t), -Math.cos(t)]); }
  return lathe(prof, w);
}

type Paint = number | ((p: THREE.Vector3) => number);
const _c = new THREE.Color(), _p = new THREE.Vector3();
/** 색·종류·뼈(두 뼈를 w 로 섞을 수 있음)를 붙이고 법선을 매끈하게 계산 */
function finish(g: THREE.BufferGeometry, paint: Paint, kind: number, bone: number | ((p: THREE.Vector3) => [number, number, number])) {
  g.computeVertexNormals();
  const n = g.attributes.position.count, col = new Float32Array(n * 3), kd = new Float32Array(n).fill(kind);
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    _p.fromBufferAttribute(g.attributes.position, i);
    _c.set(typeof paint === 'number' ? paint : paint(_p));
    col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
    if (typeof bone === 'number') { si[i * 4] = bone; sw[i * 4] = 1; }
    else { const [a, b, w] = bone(_p); si[i * 4] = a; si[i * 4 + 1] = b; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aKind', new THREE.BufferAttribute(kd, 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return g;
}
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const M = (p: THREE.Vector3, r: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]) =>
  new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(...s));

/** 몸: 아래·옆을 아주 살짝 어둡게 구운 크림색, 배는 앞으로 조금 볼록. 아래 뼈(body) ↔ 위 뼈(top)를 높이로 섞어 휘게 */
function body() {
  const g = lathe(BODY, 13, BODY_Z), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), z = p.getZ(i);
    if (z > 0) p.setZ(i, z * (1 + 0.07 * Math.exp(-(((y - 0.33) / 0.2) ** 2))));
  }
  return finish(g, (q) => (_c.set(COL.cream).lerp(new THREE.Color(COL.creamD), 1 - sm(0.06, 0.32, q.y)), _c.getHex()), BK.body,
    (q) => [BB.body, BB.top, sm(0.3, 0.75, q.y)]);
}

/** 몸 겉면까지 거리: 점 c 에서 방향 d 로 나가 몸 밖으로 나오는 곳(반으로 나눠 찾기) */
function toSurface(c: THREE.Vector3, d: THREE.Vector3) {
  const inside = (t: number) => { const y = c.y + d.y * t, r = bodyR(y), x = c.x + d.x * t, z = (c.z + d.z * t) / BODY_Z; return r > 0 && x * x + z * z < r * r; };
  let a = 0, b = 0.8;
  for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (inside(m)) a = m; else b = m; }
  return a;
}

/** 두건(팀 색) = 머리 뒤에 얹힌 도톰한 잎사귀(등 → 정수리, 가장자리는 두께 0 으로 몸에 매끈하게 붙음)
 *  + 뒤-위로 솟은 둥근 물방울 꼭지(아래 반은 잎·머리 속에 묻힘, 같은 색이라 이음매가 안 보임) */
export const HOOD = { a0: -30, a1: 94, w: 1.05, T: 0.065, tip: [0.012, 0.92, -0.17], tipS: [0.185, 0.23, 0.165], tipR: [-0.85, 0, 0.18] };
function hood() {
  const H = HOOD, C = V(0, 0.64, -0.02), NU = 6, NV = 9;
  const pos: number[] = [], idx: number[] = [];
  const d = new THREE.Vector3(), P = new THREE.Vector3();
  const pt = (u: number, v: number) => {
    const cu0 = Math.sqrt(Math.max(0, 1 - u * u));
    const al = THREE.MathUtils.degToRad(H.a0 + (H.a1 - H.a0) * v + 24 * (1 - cu0) * (1 - v)); // 등(아래, 양옆은 둥글게 올라감) → 정수리
    const sv = Math.sin(Math.PI * v);
    const be = u * H.w * (0.82 + 0.18 * sv) * (1 - 0.88 * v ** 2.5); // 아래는 넓은 달걀, 위로 갈수록 좁아짐
    d.set(Math.sin(be) * Math.cos(al), Math.sin(al), -Math.cos(be) * Math.cos(al)).normalize();
    const thick = H.T * Math.sqrt(Math.max(0, 1 - u * u)) * sv ** 0.45;
    P.copy(C).addScaledVector(d, toSurface(C, d) + thick);
    pos.push(P.x, P.y, P.z);
  };
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) pt(i / NU * 2 - 1, j / NV);
  const id = (i: number, j: number) => j * (NU + 1) + i;
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const a = id(i, j), b = id(i + 1, j), c = id(i, j + 1), e = id(i + 1, j + 1);
    idx.push(a, c, b, b, c, e);
  }
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  leaf.setIndex(idx);
  // 꼭지: 위로 갈수록 가늘어지는 물방울
  const tip = ball(7, 5), tp = tip.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i), k = 1 - 0.6 * ((y + 1) / 2) ** 2.4;
    tp.setXYZ(i, tp.getX(i) * k, y, tp.getZ(i) * k);
  }
  tip.applyMatrix4(M(V(...(H.tip as [number, number, number])), H.tipR as [number, number, number], H.tipS as [number, number, number]));
  const hj = JOINT[BB.hood];
  const paint = (q: THREE.Vector3) => (_c.set(COL.white).multiplyScalar(0.84 + 0.16 * sm(0.55, 1.05, q.y)), _c.getHex());
  const bone = (q: THREE.Vector3): [number, number, number] => [BB.top, BB.hood, sm(0.88, 1.06, q.y + (hj.z - q.z) * 0.5)];
  return [finish(leaf, paint, BK.team, bone), finish(tip, paint, BK.team, bone)];
}

/** 점 눈 둘(살짝 세로로 긴 동그라미) — 눈 뼈(깜빡임) */
function eyes() {
  const gs: THREE.BufferGeometry[] = [];
  const y = 0.745, r = bodyR(y), rz = r * BODY_Z;
  for (const sx of [-1, 1]) {
    const x = sx * 0.112, z = rz * Math.sqrt(1 - (x / r) ** 2) * 1.0;
    const nrm = V(x / (r * r), 0.18, z / (rz * rz)).normalize();
    const g = new THREE.CircleGeometry(1, 8);
    g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z).addScaledVector(nrm, 0.004),
      new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), nrm), V(0.0175, 0.026, 1)));
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    gs.push(g);
  }
  const g = mergeGeometries(gs)!;
  return finish(g, COL.eye, BK.body, BB.eyes);
}

/** 팔: 어깨에 매달린 짧은 콩. sx = +1 왼팔(빈손) / -1 오른팔(곡괭이) */
function arm(sx: number) {
  const g = ball(6, 4);
  g.applyMatrix4(M(V(sx * 0.272, 0.4, 0.0), [0, 0, sx * 0.22], [0.068, 0.125, 0.072]));
  return finish(g, (q) => (_c.set(COL.cream).lerp(new THREE.Color(COL.creamD), sm(0.45, 0.3, q.y) * 0.5), _c.getHex()), BK.body, sx > 0 ? BB.arm0 : BB.arm1);
}

/** 발: 바닥이 평평한 작은 콩 */
function foot(sx: number) {
  const g = ball(5, 4), p = g.attributes.position;
  g.applyMatrix4(M(V(sx * 0.125, 0.04, 0.035), [0, 0, 0], [0.085, 0.062, 0.1]));
  for (let i = 0; i < p.count; i++) p.setY(i, Math.max(0.004, p.getY(i)));
  return finish(g, COL.creamD, BK.body, sx > 0 ? BB.foot0 : BB.foot1);
}

/** 안전모(팀 색 둥근 반구 + 챙 + 앞 등) — 위 뼈에 */
function hardHat() {
  // 반구: 아래 끝 점(머리 속) → 테두리 → 30°·60° → 꼭대기
  const d = lathe([[0, 0.05], [1, 0], [0.87, 0.5], [0.5, 0.87], [0, 1]], 10);
  const brim = ringTube([[0.88, 0.03], [1.26, -0.03], [0.9, -0.07]], 10);
  const at = M(V(0, 0.915, 0.02), [0.1, 0, 0], [0.21, 0.19, 0.205]);
  d.applyMatrix4(at); brim.applyMatrix4(at);
  const lamp = new THREE.CylinderGeometry(0.032, 0.036, 0.03, 6, 1);
  lamp.deleteAttribute('uv'); lamp.deleteAttribute('normal');
  lamp.applyMatrix4(M(V(0, 1.0, 0.2), [Math.PI / 2 + 0.6, 0, 0]));
  return [finish(d, (q) => (_c.set(COL.white).multiplyScalar(0.9 + 0.1 * sm(0.9, 1.08, q.y)), _c.getHex()), BK.team, BB.top),
    finish(brim, 0xdedede, BK.team, BB.top), finish(lamp.toNonIndexed(), COL.lamp, BK.lamp, BB.top)];
}

/** 곡괭이: 손(grip 뼈)에서 위로 자루, 끝에 양쪽으로 뾰족한 머리(등급 색) */
function pickaxe() {
  const G = JOINT[BB.grip];
  const handle = new THREE.CylinderGeometry(0.019, 0.023, 0.5, 5, 1, true);
  handle.deleteAttribute('uv'); handle.deleteAttribute('normal');
  handle.translate(0, 0.17, 0);
  const head: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const c = new THREE.ConeGeometry(0.036, 0.17, 5, 1, true);
    c.deleteAttribute('uv'); c.deleteAttribute('normal');
    c.applyMatrix4(M(V(0, 0.4 - 0.025, s * 0.085), [s * (Math.PI / 2 + 0.28), 0, 0]));
    head.push(c);
  }
  const knot = ball(5, 3); knot.applyMatrix4(M(V(0, 0.41, 0), [0, 0, 0], [0.045, 0.045, 0.05]));
  const hg = mergeGeometries([...head.map((h) => h.toNonIndexed()), knot.toNonIndexed()])!;
  const out = [finish(handle, COL.wood, BK.body, BB.grip), finish(hg, 0xffffff, BK.pick, BB.grip)];
  for (const g of out) g.translate(G.x, G.y, G.z);
  return out;
}

/** 정장: 하얀 셔츠 앞판(가슴 위 둥근 판) + 검은 나비넥타이(세모 날개 둘 + 매듭) — 몸 뼈에 */
function bowTie() {
  const y = 0.45, z = bodyR(y) * BODY_Z * 1.04;
  const gs: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const w = new THREE.ConeGeometry(0.042, 0.075, 6, 1);
    w.deleteAttribute('uv'); w.deleteAttribute('normal');
    w.applyMatrix4(M(V(s * 0.045, y, z), [0, 0, s * Math.PI / 2], [1, 1, 0.45]));
    gs.push(w.toNonIndexed());
  }
  const knot = ball(6, 4); knot.applyMatrix4(M(V(0, y, z + 0.006), [0, 0, 0], [0.022, 0.026, 0.02]));
  gs.push(knot.toNonIndexed());
  // 하얀 깃 끝 둘: 넥타이 뒤에서 아래-바깥으로 접힌 작은 세모
  const cs: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const c = new THREE.ConeGeometry(0.04, 0.085, 4, 1);
    c.deleteAttribute('uv'); c.deleteAttribute('normal');
    c.applyMatrix4(M(V(s * 0.05, y + 0.012, z - 0.012), [0.15, 0, s * (Math.PI - 0.75)], [1, 1, 0.3]));
    cs.push(c.toNonIndexed());
  }
  return [finish(mergeGeometries(cs)!, COL.collar, BK.body, BB.body), finish(mergeGeometries(gs)!, COL.tie, BK.body, BB.body)];
}

function merge(gs: THREE.BufferGeometry[]) {
  const all = gs.map((g) => (g.index ? g.toNonIndexed() : g));
  const g = mergeGeometries(all)!;
  g.boundingSphere = new THREE.Sphere(V(0, 0.5, 0), 1.1);
  return g;
}

/** 옷 두 벌의 도형(같은 뼈대). 삼각형 수도 같이 돌려준다 */
export function buildBlobGeos() {
  const base = () => [body(), ...hood(), eyes(), arm(1), arm(-1), foot(1), foot(-1)];
  const miner = merge([...base(), ...hardHat(), ...pickaxe()]);
  const butler = merge([...base(), ...bowTie()]);
  const tris = (g: THREE.BufferGeometry) => g.attributes.position.count / 3;
  return { miner, butler, tris: { miner: tris(miner), butler: tris(butler) } };
}

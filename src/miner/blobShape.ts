// 새 광부 '말랑이'(blob) 모양: 크림색 조약돌 몸 + 점 눈 둘 + 짧은 팔·아주 작은 발 + 정수리에서 등으로 넘어가는 팀 색 물방울 덮개
// (참고그림/캐릭터-후보-덮개.png). 모두 코드로 만든 매끈한 도형(부드러운 법선)이고, 뼈 있는 도형 하나로 합쳐 한 명 = 그리기 1번.
// 단위: 몸 키 1(발바닥 y=0, 앞 +z). blob.ts 가 줄여서 옛 광부와 비슷한 크기로 쓴다.
// 옷: 광부복 = 곡괭이 / 정장 = 나비넥타이 + 하얀 깃. 안전모는 없다: 덮개 하나가 곧 팀 색 표시.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** 칠 종류: 0 보통(꼭짓점 색) · 1 팀 색을 곱함 · 2 밤에 빛남(지금은 안 씀) · 5 곡괭이 머리(등급 색을 곱함) */
export const BK = { body: 0, team: 1, lamp: 2, pick: 5 } as const;

/** 뼈 번호와 묶을 때 자세의 관절 자리(몸 키 1 기준) */
export const BB = { root: 0, foot0: 1, foot1: 2, body: 3, top: 4, eyes: 5, hood: 6, arm0: 7, arm1: 8, grip: 9 } as const;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const JOINT = [
  V(0, 0, 0), V(0.12, 0.05, 0.03), V(-0.12, 0.05, 0.03), V(0, 0.12, 0), V(0, 0.55, 0),
  V(0, 0.72, 0.19), V(0, 0.9, -0.16), V(0.285, 0.47, 0), V(-0.285, 0.47, 0), V(-0.33, 0.25, 0.03),
];
export const PARENT = [-1, 0, 0, 0, 3, 4, 4, 3, 3, 8];

export const COL = { cream: 0xfdf3e3, creamD: 0xf0dfc4, eye: 0x3b2722, wood: 0xa8754a, collar: 0xfffbf3, tie: 0x2e2a35, white: 0xffffff };

// ── 몸 옆모습(반지름 r, 높이 y): 아래가 넓고 위로 갈수록 좁아지는 조약돌, 바닥은 살짝 평평
const BODY: [number, number][] = [
  [0, 0.05], [0.17, 0.058], [0.262, 0.096], [0.306, 0.165], [0.318, 0.26], [0.311, 0.37],
  [0.295, 0.5], [0.273, 0.63], [0.249, 0.74], [0.219, 0.84], [0.176, 0.918], [0.105, 0.974], [0, 0.997],
];
const BODY_Z = 0.85; // 앞뒤로 조금 납작
const BELLY = 0.08; // 배가 앞으로 나온 정도
const belly = (y: number) => 1 + BELLY * Math.exp(-(((y - 0.34) / 0.2) ** 2));
/** 몸 반지름(높이 y에서, 옆모습 선을 따라) */
export function bodyR(y: number) {
  for (let i = 1; i < BODY.length; i++) if (y <= BODY[i][1]) {
    const [r0, y0] = BODY[i - 1], [r1, y1] = BODY[i];
    return r0 + (r1 - r0) * (y - y0) / (y1 - y0);
  }
  return 0;
}
/** 몸 앞면까지 깊이(배 볼록 포함) */
const bodyFront = (y: number) => bodyR(y) * BODY_Z * belly(y);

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

/** 몸: 아래를 아주 살짝 어둡게 구운 크림색, 배는 앞으로 볼록. 아래 뼈(body) ↔ 위 뼈(top)를 높이로 섞어 휘게 */
function body() {
  const g = lathe(BODY, 14, BODY_Z), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (z > 0) p.setZ(i, z * belly(p.getY(i))); }
  return finish(g, (q) => (_c.set(COL.cream).lerp(new THREE.Color(COL.creamD), 1 - sm(0.05, 0.3, q.y)), _c.getHex()), BK.body,
    (q) => [BB.body, BB.top, sm(0.3, 0.75, q.y)]);
}

/** 몸 겉면까지 거리: 점 c 에서 방향 d 로 나가 몸 밖으로 나오는 곳(반으로 나눠 찾기) */
function toSurface(c: THREE.Vector3, d: THREE.Vector3) {
  const inside = (t: number) => { const y = c.y + d.y * t, r = bodyR(y), x = c.x + d.x * t, z = (c.z + d.z * t) / BODY_Z; return r > 0 && x * x + z * z < r * r; };
  let a = 0, b = 0.8;
  for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (inside(m)) a = m; else b = m; }
  return a;
}

/** 덮개(팀 색): 머리 위에 엎어 놓은 물방울. 공 하나를 머리 겉면을 따라 휘게 감싼 닫힌 도형이라 이음매·모서리가 없다.
 *  길이 방향 v: 0 = 이마 위 뾰족한 끝 → 1 = 등 가운데 둥근 끝. 아래로 갈수록 넓고 두꺼워지며 끝이 등에서 살짝 들린다.
 *  a0·a1 = 시작·끝 각도(위에서 뒤로, 라디안) · W = 옆으로 감싸는 각 · T = 두께 · lift = 몸에서 뜬 정도 · flare = 끝이 뒤로 들리는 정도 */
export const HOOD = { a0: -0.3, a1: 1.95, W: 1.05, T: 0.1, lift: 0.03, flare: 0.05 };
const HOOD_C = V(0, 0.6, 0);
function hood() {
  const H = HOOD, g = ball(14, 10), p = g.attributes.position;
  const d = new THREE.Vector3(), P = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i), b = p.getY(i), c = p.getZ(i);
    const v = (1 - b) / 2;
    const k = 1 - 0.58 * (1 - v) ** 2; // 정수리 쪽이 좁은 물방울
    const al = H.a0 + (H.a1 - H.a0) * v, be = -a * H.W * k; // 옆(-a): 거울상이 되지 않게 해 면의 앞뒤(감기는 방향)를 지킨다
    d.set(Math.sin(be), Math.cos(be) * Math.cos(al), -Math.cos(be) * Math.sin(al));
    // 안쪽 면(c<0)은 몸 겉면에 거의 붙고, 바깥 면(c>0)은 볼록하게 솟음
    const th = c > 0 ? 1.85 * c : 0.4 * c;
    const off = H.lift + H.T * k * th + H.flare * v ** 3;
    P.copy(HOOD_C).addScaledVector(d, toSurface(HOOD_C, d) + off);
    p.setXYZ(i, P.x, P.y, P.z);
  }
  const vOf = (q: THREE.Vector3) => Math.min(1, Math.max(0, (Math.atan2(-(q.z - HOOD_C.z), q.y - HOOD_C.y) - H.a0) / (H.a1 - H.a0)));
  const paint = (q: THREE.Vector3) => (_c.set(COL.white).multiplyScalar(0.94 - 0.2 * sm(0.2, 1, vOf(q))), _c.getHex());
  const bone = (q: THREE.Vector3): [number, number, number] => [BB.top, BB.hood, sm(0.22, 0.7, vOf(q))];
  return finish(g, paint, BK.team, bone);
}

/** 점 눈 둘(세로로 살짝 긴 동그라미, 넓게 떨어짐) — 눈 뼈(깜빡임) */
function eyes() {
  const gs: THREE.BufferGeometry[] = [];
  const y = JOINT[BB.eyes].y, r = bodyR(y), rz = bodyFront(y);
  for (const sx of [-1, 1]) {
    const x = sx * 0.13, z = rz * Math.sqrt(1 - (x / r) ** 2);
    const nrm = V(x / (r * r), 0.15, z / (rz * rz)).normalize();
    const g = new THREE.CircleGeometry(1, 8);
    g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z).addScaledVector(nrm, 0.005),
      new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), nrm), V(0.02, 0.03, 1)));
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    gs.push(g);
  }
  return finish(mergeGeometries(gs)!, COL.eye, BK.body, BB.eyes);
}

/** 팔: 몸 옆에 붙은 짧은 덩어리. sx = +1 왼팔(빈손) / -1 오른팔(곡괭이) */
function arm(sx: number) {
  const g = ball(7, 5);
  g.applyMatrix4(M(V(sx * 0.3, 0.37, 0.01), [0, 0, sx * 0.2], [0.074, 0.125, 0.08]));
  return finish(g, (q) => (_c.set(COL.cream).lerp(new THREE.Color(COL.creamD), sm(0.42, 0.26, q.y) * 0.5), _c.getHex()), BK.body, sx > 0 ? BB.arm0 : BB.arm1);
}

/** 발: 바닥이 평평한 아주 작은 콩 */
function foot(sx: number) {
  const g = ball(5, 4), p = g.attributes.position;
  g.applyMatrix4(M(V(sx * 0.12, 0.04, 0.035), [0, 0, 0], [0.07, 0.056, 0.085]));
  for (let i = 0; i < p.count; i++) p.setY(i, Math.max(0.004, p.getY(i)));
  return finish(g, COL.creamD, BK.body, sx > 0 ? BB.foot0 : BB.foot1);
}

/** 곡괭이: 손(grip 뼈)에서 위로 자루, 끝에 양쪽으로 뾰족한 머리(등급 색). 몸에 비해 과하지 않게 0.8 배 */
function pickaxe() {
  const G = JOINT[BB.grip], S = 0.8;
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
  for (const g of out) { g.scale(S, S, S); g.translate(G.x, G.y, G.z); }
  return out;
}

/** 정장: 하얀 깃 끝 둘 + 검은 나비넥타이(세모 날개 둘 + 매듭) — 몸 뼈에 */
function bowTie() {
  const y = 0.5, z = bodyFront(y) + 0.008;
  const gs: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const w = new THREE.ConeGeometry(0.042, 0.075, 6, 1);
    w.deleteAttribute('uv'); w.deleteAttribute('normal');
    w.applyMatrix4(M(V(s * 0.045, y, z), [0, 0, s * Math.PI / 2], [1, 1, 0.45]));
    gs.push(w.toNonIndexed());
  }
  const knot = ball(6, 4); knot.applyMatrix4(M(V(0, y, z + 0.006), [0, 0, 0], [0.022, 0.026, 0.02]));
  gs.push(knot.toNonIndexed());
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
  g.boundingSphere = new THREE.Sphere(V(0, 0.5, -0.05), 1.1);
  return g;
}

/** 옷 두 벌의 도형(같은 뼈대). 삼각형 수도 같이 돌려준다 */
export function buildBlobGeos() {
  const base = () => [body(), hood(), eyes(), arm(1), arm(-1), foot(1), foot(-1)];
  const miner = merge([...base(), ...pickaxe()]);
  const butler = merge([...base(), ...bowTie()]);
  const tris = (g: THREE.BufferGeometry) => g.attributes.position.count / 3;
  return { miner, butler, tris: { miner: tris(miner), butler: tris(butler) } };
}

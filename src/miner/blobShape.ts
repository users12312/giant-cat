// 새 광부 '말랑이'(blob) 모양: 고양이 느낌 나는 둥근 생물(참고그림/캐릭터-후보-귀.png).
// 크림색 세로 조약돌 몸 + 머리 위 짧은 고양이 귀 둘 + 점 눈 둘 + 짧은 팔·아주 작은 발 + 위로 살짝 말린 통통한 줄무늬 꼬리.
// 팀 색은 털 얼룩: 머리 위(귀 포함)에서 뒤통수·등을 지나 엉덩이까지, 옆구리로 조금 넘어옴(뒤에서 보면 거의 팀 색 = 팀 표시).
// 얼룩·줄무늬는 텍스처 없이 꼭짓점 색(aTeam: 팀 색 섞는 양, 진하기)으로 칠한다. 모두 매끈한 법선, 뼈 있는 도형 하나 = 그리기 1번.
// 단위: 몸 키 1(발바닥 y=0, 앞 +z). blob.ts 가 줄여서 옛 광부와 비슷한 크기로 쓴다.
// 옷: 광부복 = 손에 든 작은 곡괭이 / 정장 = 나비넥타이. 안전모 없음.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** 칠 종류: 0 보통(꼭짓점 색, 팀 색은 aTeam 으로 섞음) · 2 밤에 빛남(지금은 안 씀) · 5 곡괭이 머리(등급 색을 곱함) */
export const BK = { body: 0, team: 1, lamp: 2, pick: 5 } as const;

/** 뼈 번호와 묶을 때 자세의 관절 자리(몸 키 1 기준) */
export const BB = { root: 0, foot0: 1, foot1: 2, body: 3, top: 4, eyes: 5, ear0: 6, ear1: 7, arm0: 8, arm1: 9, grip: 10, tail0: 11, tail1: 12 } as const;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// 꼬리 등뼈(몸 속에서 시작해 엉덩이 뒤로 나와 옆·위로 살짝 말림). u: 0 = 몸 속 뿌리 → 1 = 끝
const TAIL = new THREE.CatmullRomCurve3([
  V(0.0, 0.2, -0.1), V(0.03, 0.19, -0.26), V(0.075, 0.225, -0.38), V(0.11, 0.315, -0.46), V(0.12, 0.43, -0.47), V(0.1, 0.515, -0.42),
]); // 뒤에서 봐도 줄무늬가 보이게 시제품보다 조금 길고 굵게(11-15)
const EYE_Y = 0.765, EAR_X = 0.1, EAR_Y = 0.92, EAR_Z = -0.015;
export const JOINT = [
  V(0, 0, 0), V(0.085, 0.05, 0.04), V(-0.085, 0.05, 0.04), V(0, 0.12, 0), V(0, 0.55, 0),
  V(0, EYE_Y, 0.17), V(EAR_X, EAR_Y, EAR_Z), V(-EAR_X, EAR_Y, EAR_Z),
  V(0.235, 0.48, 0), V(-0.235, 0.48, 0), V(-0.27, 0.28, 0.035),
  TAIL.getPoint(0.24), TAIL.getPoint(0.6),
];
export const PARENT = [-1, 0, 0, 0, 3, 4, 4, 4, 3, 3, 9, 3, 11];

export const COL = { cream: 0xfcf3ea, creamD: 0xf0e0cf, eye: 0x3b2722, wood: 0xa8754a, tie: 0x2e2a35, white: 0xffffff };

// ── 몸 옆모습(반지름 r, 높이 y): 세로로 긴 조약돌. 아래가 조금 넓고 위로 둥글게 좁아짐, 바닥은 살짝 평평
export const BODY: [number, number][] = [
  [0, 0.045], [0.12, 0.052], [0.19, 0.08], [0.228, 0.14], [0.246, 0.23], [0.25, 0.34], [0.245, 0.46],
  [0.235, 0.58], [0.222, 0.69], [0.205, 0.79], [0.18, 0.87], [0.142, 0.935], [0.085, 0.978], [0, 0.995],
];
export const BODY_Z = 0.88; // 앞뒤로 조금 납작
const belly = (y: number) => 1 + 0.06 * Math.exp(-(((y - 0.34) / 0.2) ** 2)); // 배가 앞으로 살짝
/** 몸 반지름(높이 y에서, 옆모습 선을 따라) */
export function bodyR(y: number) {
  for (let i = 1; i < BODY.length; i++) if (y <= BODY[i][1]) {
    const [r0, y0] = BODY[i - 1], [r1, y1] = BODY[i];
    return r0 + (r1 - r0) * (y - y0) / (y1 - y0);
  }
  return 0;
}
/** 몸 앞면까지 깊이(배 볼록 포함) */
export const bodyFront = (y: number) => bodyR(y) * BODY_Z * belly(y);

/** 돌림 도형(위·아래 끝은 한 점으로 모임, 이음매 없음 → 법선이 매끈). j=0 이 앞(+z) */
export function lathe(prof: [number, number][], radial: number, sz = 1): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  const n = prof.length;
  pos.push(0, prof[0][1], 0);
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

type Fn<T> = (p: THREE.Vector3, n: THREE.Vector3, i: number) => T;
interface Paint {
  col: number | Fn<number>;
  /** [팀 색 섞는 양 0~1, 진하기(1 = 팀 색 그대로, 작을수록 진한 줄)] */
  team?: [number, number] | Fn<[number, number]>;
  kind?: number;
  /** 뼈 하나, 또는 [뼈 a, 뼈 b, b 의 무게] */
  bone: number | Fn<[number, number, number]>;
}
const _c = new THREE.Color(), _p = new THREE.Vector3(), _n = new THREE.Vector3();
/** 색·팀 얼룩·종류·뼈를 붙이고 법선을 매끈하게 계산 */
function finish(g: THREE.BufferGeometry, o: Paint) {
  g.computeVertexNormals();
  const n = g.attributes.position.count, col = new Float32Array(n * 3), kd = new Float32Array(n).fill(o.kind ?? BK.body);
  const tm = new Float32Array(n * 2), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    _p.fromBufferAttribute(g.attributes.position, i); _n.fromBufferAttribute(g.attributes.normal, i);
    _c.set(typeof o.col === 'number' ? o.col : o.col(_p, _n, i));
    col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
    const [ta, ts] = !o.team ? [0, 1] : typeof o.team === 'function' ? o.team(_p, _n, i) : o.team;
    tm[i * 2] = ta; tm[i * 2 + 1] = ts;
    if (typeof o.bone === 'number') { si[i * 4] = o.bone; sw[i * 4] = 1; }
    else { const [a, b, w] = o.bone(_p, _n, i); si[i * 4] = a; si[i * 4 + 1] = b; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aKind', new THREE.BufferAttribute(kd, 1));
  g.setAttribute('aTeam', new THREE.BufferAttribute(tm, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return g;
}
export const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const M = (p: THREE.Vector3, r: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]) =>
  new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(...s));
export const creamAt = (y: number) => (_c.set(COL.cream).lerp(new THREE.Color(COL.creamD), 1 - sm(0.05, 0.32, y)), _c.getHex());

/** 몸 얼룩: 뒤쪽(법선이 뒤를 볼수록) + 위로 갈수록 앞까지 넘어옴(정수리) + 왼쪽(+x) 옆구리로 조금 더. 경계는 한두 줄에 걸쳐 섞임 */
export function spot(p: THREE.Vector3, n: THREE.Vector3, bias = 0): [number, number] {
  const s = -n.z + 0.22 * sm(0.25, 0.55, p.y) + 0.27 * sm(0.72, 1.0, p.y) + 0.2 * n.x + bias; // bias: 먼 거리 모양은 얼룩을 넓혀 팀 색이 보이게
  return [sm(-0.13, 0.13, s) * sm(0.07, 0.17, p.y), 1 - 0.08 * (1 - sm(0.12, 0.5, p.y))];
}

/** 몸: 아래 뼈(body) ↔ 위 뼈(top)를 높이로 섞어 휘게 */
function body() {
  const g = lathe(BODY, 18, BODY_Z), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (z > 0) p.setZ(i, z * belly(p.getY(i))); }
  return finish(g, { col: (q) => creamAt(q.y), team: (q, n) => spot(q, n), bone: (q) => [BB.body, BB.top, sm(0.3, 0.75, q.y)] }); // spot 을 그대로 넘기면 셋째 값(꼭짓점 번호)이 bias 로 들어가 몸 전체가 팀 색이 된다
}

/** 귀: 끝이 둥근 세모(앞뒤로 조금 납작). 뿌리는 머리 속에 묻혀 몸에서 솟은 듯. 바깥으로 살짝 벌어지고 뒤로 조금 누움 */
export const EAR_P: [number, number][] = [[0, -0.5], [0.9, -0.35], [0.99, 0.02], [0.88, 0.38], [0.65, 0.68], [0.34, 0.9], [0, 1]];
function ear(sx: number, radial = 8, prof = EAR_P) {
  const g = lathe(prof, radial); // 8각: 가장 넓은 곳이 옆에 와서 앞에서 각지지 않음(시제품 6각은 모서리가 보였다)
  g.applyMatrix4(M(V(sx * EAR_X, EAR_Y, EAR_Z), [-0.1, 0, -sx * 0.26], [0.074, 0.14, 0.05]));
  return finish(g, { col: COL.cream, team: [1, 1], bone: sx > 0 ? BB.ear0 : BB.ear1 });
}

/** 꼬리: 등뼈를 따라 둥근 고리를 이은 관. 뿌리는 몸 속, 끝은 둥글게 막음. 팀 색 바탕에 조금 진한 줄 3개 */
const TAIL_U = [0, 0.15, 0.28, 0.375, 0.4375, 0.5, 0.5625, 0.625, 0.6875, 0.75, 0.8125, 0.875, 0.9375, 1];
const STRIPE = [0.5, 0.6875, 0.875];
function tail(R = 6, TU = TAIL_U) {
  const fr = TAIL.computeFrenetFrames(64, false);
  const rad = (u: number) => 0.056 + 0.022 * sm(0.2, 0.85, u);
  const rings: { c: THREE.Vector3; r: number; u: number; f: number }[] = TU.map((u) => ({ c: TAIL.getPointAt(u), r: rad(u), u, f: Math.min(64, Math.round(u * 64)) }));
  const end = rings[rings.length - 1], T = TAIL.getTangentAt(1);
  for (const a of [0.5, 1.05]) rings.push({ c: end.c.clone().addScaledVector(T, end.r * Math.sin(a)), r: end.r * Math.cos(a), u: 1, f: 64 });
  const pos: number[] = [], idx: number[] = [], us: number[] = [];
  pos.push(...rings[0].c.toArray()); us.push(0);
  const q = new THREE.Vector3();
  for (let i = 1; i < rings.length; i++) for (let j = 0; j < R; j++) {
    const a = (j / R) * Math.PI * 2, k = rings[i];
    q.copy(k.c).addScaledVector(fr.normals[k.f], Math.cos(a) * k.r).addScaledVector(fr.binormals[k.f], Math.sin(a) * k.r);
    pos.push(q.x, q.y, q.z); us.push(k.u);
  }
  const tip = pos.length / 3; pos.push(...end.c.clone().addScaledVector(T, end.r).toArray()); us.push(1);
  const ring = (i: number, j: number) => 1 + (i - 1) * R + (j % R), n = rings.length;
  // 감는 방향은 lathe 와 같게(N×B = 진행 방향 = lathe 의 위쪽)
  for (let j = 0; j < R; j++) idx.push(0, ring(1, j + 1), ring(1, j));
  for (let i = 1; i < n - 1; i++) for (let j = 0; j < R; j++) {
    const a = ring(i, j), b = ring(i, j + 1), c = ring(i + 1, j), d = ring(i + 1, j + 1);
    idx.push(a, b, c, b, d, c);
  }
  for (let j = 0; j < R; j++) idx.push(tip, ring(n - 1, j), ring(n - 1, j + 1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const shade = (u: number) => 1 - 0.46 * Math.max(...STRIPE.map((c) => Math.exp(-(((u - c) / 0.04) ** 2))));
  return finish(g, {
    col: COL.cream, team: (_q, _m, i) => [1, shade(us[i])],
    bone: (_q, _m, i) => (us[i] < 0.3 ? [BB.body, BB.tail0, sm(0.1, 0.3, us[i])] : [BB.tail0, BB.tail1, sm(0.45, 0.8, us[i])]),
  });
}

/** 점 눈 둘(세로로 살짝 긴 동그라미, 넓게 떨어져 얼굴 위쪽) — 눈 뼈(깜빡임) */
function eyes(segs = 8) {
  const gs: THREE.BufferGeometry[] = [];
  const y = EYE_Y, r = bodyR(y), rz = bodyFront(y);
  for (const sx of [-1, 1]) {
    const x = sx * 0.105, z = rz * Math.sqrt(1 - (x / r) ** 2);
    const nrm = V(x / (r * r), 0.12, z / (rz * rz)).normalize();
    const g = new THREE.CircleGeometry(1, segs);
    g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z).addScaledVector(nrm, 0.004),
      new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), nrm), V(0.018, 0.023, 1)));
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    gs.push(g);
  }
  return finish(mergeGeometries(gs)!, { col: COL.eye, bone: BB.eyes });
}

/** 팔: 몸 옆에 붙은 짧은 덩어리. sx = +1 왼팔(빈손) / -1 오른팔(곡괭이) */
function arm(sx: number) {
  const g = ball(6, 5);
  g.applyMatrix4(M(V(sx * 0.25, 0.385, 0.02), [0, 0, sx * 0.12], [0.06, 0.112, 0.068]));
  return finish(g, { col: (q) => (_c.set(COL.cream).lerp(new THREE.Color(COL.creamD), sm(0.44, 0.28, q.y) * 0.5), _c.getHex()), bone: sx > 0 ? BB.arm0 : BB.arm1 });
}

/** 발: 바닥이 평평한 아주 작은 콩(몸 아래에서 앞으로 빼꼼) */
function foot(sx: number) {
  const g = ball(5, 3), p = g.attributes.position;
  g.applyMatrix4(M(V(sx * 0.085, 0.035, 0.085), [0, 0, 0], [0.058, 0.048, 0.07]));
  for (let i = 0; i < p.count; i++) p.setY(i, Math.max(0.004, p.getY(i)));
  return finish(g, { col: COL.creamD, bone: sx > 0 ? BB.foot0 : BB.foot1 });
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
  const out = [finish(handle, { col: COL.wood, bone: BB.grip }), finish(hg, { col: COL.white, kind: BK.pick, bone: BB.grip })];
  for (const g of out) { g.scale(S, S, S); g.translate(G.x, G.y, G.z); }
  return out;
}

/** 정장: 검은 나비넥타이(세모 날개 둘 + 매듭)만 — 얼굴 아래 가슴에, 몸 뼈에 */
function bowTie() {
  const y = 0.6, z = bodyFront(y) + 0.006;
  const gs: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const w = new THREE.ConeGeometry(0.04, 0.072, 5, 1);
    w.deleteAttribute('uv'); w.deleteAttribute('normal');
    w.applyMatrix4(M(V(s * 0.043, y, z), [0, 0, s * Math.PI / 2], [1, 1, 0.45]));
    gs.push(w.toNonIndexed());
  }
  const knot = ball(5, 3); knot.applyMatrix4(M(V(0, y, z + 0.006), [0, 0, 0], [0.021, 0.025, 0.02]));
  gs.push(knot.toNonIndexed());
  return finish(mergeGeometries(gs)!, { col: COL.tie, bone: BB.body });
}

function merge(gs: THREE.BufferGeometry[]) {
  const all = gs.map((g) => (g.index ? g.toNonIndexed() : g));
  const g = mergeGeometries(all)!;
  g.boundingSphere = new THREE.Sphere(V(0, 0.55, -0.05), 0.9); // 곡괭이질·깡충까지 들어가는 만큼만(너무 크면 화면 밖에서도 그림)
  return g;
}

/** 옷 두 벌의 도형(같은 뼈대). 삼각형 수도 같이 돌려준다 */
export function buildBlobGeos() {
  const base = () => [body(), ear(1), ear(-1), tail(), eyes(), arm(1), arm(-1), foot(1), foot(-1)];
  const miner = merge([...base(), ...pickaxe()]);
  const butler = merge([...base(), bowTie()]);
  const tris = (g: THREE.BufferGeometry) => g.attributes.position.count / 3;
  return { miner, butler, tris: { miner: tris(miner), butler: tris(butler) } };
}

/** 중간·먼 거리 모양(뼈 없음, src/miner/blobLod.ts 가 인스턴싱으로 그림. 몸 키 1 단위).
 *  중간 ≈ 270 삼각형(몸 10각·귀 5각·꼬리·점 눈) / 멀리 ≈ 140(몸 8각·귀 4각·꼬리, 눈 없음). 멀수록 팀 얼룩을 넓힌다 */
export function buildBlobLod(far: boolean) {
  const rows = far ? [0, 3, 6, 9, 11, 13] : [0, 2, 4, 6, 8, 10, 11, 12, 13], bias = far ? 0.32 : 0.06;
  const g = lathe(rows.map((i) => BODY[i]), far ? 8 : 10, BODY_Z), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (z > 0) p.setZ(i, z * belly(p.getY(i))); }
  const parts = [
    finish(g, { col: (q) => creamAt(q.y), team: (q, n) => spot(q, n, bias), bone: 0 }),
    ear(1, far ? 4 : 5, far ? [EAR_P[0], EAR_P[2], EAR_P[4], EAR_P[6]] : [EAR_P[0], EAR_P[1], EAR_P[3], EAR_P[5], EAR_P[6]]),
    ear(-1, far ? 4 : 5, far ? [EAR_P[0], EAR_P[2], EAR_P[4], EAR_P[6]] : [EAR_P[0], EAR_P[1], EAR_P[3], EAR_P[5], EAR_P[6]]),
    tail(far ? 4 : 5, far ? [0, 0.4, 0.75, 1] : [0, 0.3, 0.55, 0.78, 1]),
    ...(far ? [] : [eyes(6)]),
  ];
  const m = merge(parts);
  for (const a of ['skinIndex', 'skinWeight', 'aKind']) m.deleteAttribute(a);
  return m;
}

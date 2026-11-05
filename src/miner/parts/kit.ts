// 광부 공용 부품: 모양(지오메트리)과 재질을 모든 광부가 함께 쓴다(광부 수십 명이어도 한 벌만 만든다).
// 부위마다 여러 도형을 한 덩어리로 합치고, 색은 꼭짓점 색으로 칠해서 재질 1개로 그린다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** 색(톤 맞춘 5색 + 보조). 노랑 모자는 사람마다 바뀐다 */
export const MC = {
  skin: 0xffdcb8,
  navy: 0x3c4772,
  navyDeep: 0x323b62,
  boot: 0xc0703f, // 장화·장갑(주황 갈색)
  belt: 0x7a4a2e,
  pink: 0xf29bb0, // 가방
  pinkDeep: 0xe07f98,
  cream: 0xfff3dc,
  blush: 0xffadb9,
  hair: 0x5b3a2c,
  eye: 0x2b2030,
  white: 0xffffff,
  metal: 0xd5dbe8,
  wood: 0xa57a52,
  lampBody: 0x3a3f58,
  gold: 0xffc94a,
} as const;

/** 뼈대 위치(광부 키 0.35 기준, 발바닥 y=0, 앞 +z) */
export const J = {
  hipY: 0.085, legX: 0.033,
  shoulder: new THREE.Vector3(0.066, 0.118, 0), // 몸통 기준
  neck: new THREE.Vector3(0, 0.172, 0.004), // 몸통 기준(머리 중심)
  hand: -0.064, // 팔 기준 손 위치(y)
  headR: 0.076,
  eyeY: -0.012, // 머리 기준
  lamp: new THREE.Vector3(0, 0.046, 0.082), // 머리 기준 랜턴 유리
};

type V3 = [number, number, number];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color();

/** 도형 하나를 옮기고·돌리고·늘인 뒤 한 색으로 칠한다 */
function part(g: THREE.BufferGeometry, color: number, p: V3 = [0, 0, 0], r: V3 | THREE.Quaternion = [0, 0, 0], s: V3 = [1, 1, 1]) {
  if (r instanceof THREE.Quaternion) _q.copy(r); else _q.setFromEuler(_e.set(r[0], r[1], r[2]));
  g.applyMatrix4(_m.compose(new THREE.Vector3(...p), _q, new THREE.Vector3(...s)));
  _c.setHex(color);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (g.index === null) throw new Error('index 없는 도형');
  return g;
}
const merge = (gs: THREE.BufferGeometry[]) => { const g = mergeGeometries(gs, false)!; gs.forEach((x) => x.dispose()); g.computeBoundingSphere(); return g; };
const Sph = (r: number, w: number, h: number) => new THREE.SphereGeometry(r, w, h);
const Cap = (r: number, l: number, cs: number, rs: number) => new THREE.CapsuleGeometry(r, l, cs, rs);
/** 머리 구 표면 위 한 점 + 그 점에서 바깥을 보는 회전 */
function onHead(dx: number, dy: number, dz: number, out = 0) {
  const d = new THREE.Vector3(dx, dy, dz).normalize();
  const p = d.clone().multiplyScalar(J.headR + out);
  return { p: [p.x, p.y, p.z] as V3, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d) };
}

function buildHead() {
  const gs: THREE.BufferGeometry[] = [part(Sph(J.headR, 12, 9), MC.skin, [0, 0, 0], [0, 0, 0], [1.04, 0.97, 1])];
  for (const sx of [-1, 1]) {
    gs.push(part(Sph(0.015, 5, 3), MC.skin, [sx * 0.077, -0.012, -0.004], [0, 0, 0], [0.6, 1, 0.9])); // 귀
    const b = onHead(sx * 0.55, -0.3, 0.78, 0.0012);
    gs.push(part(new THREE.CircleGeometry(0.0125, 8), MC.blush, b.p, b.q, [1.2, 0.72, 1])); // 볼터치
  }
  // 입: 작은 웃는 호
  const m = onHead(0, -0.36, 0.93, -0.001);
  const smile = new THREE.TorusGeometry(0.0085, 0.0024, 3, 6, Math.PI).rotateZ(Math.PI);
  gs.push(part(smile, MC.eye, m.p, m.q, [1, 0.8, 0.6]));
  // 뒷머리 + 짧은 꽁지머리(뒤에서 보이는 부분)
  gs.push(part(Sph(0.06, 8, 4), MC.hair, [0, 0.0, -0.03], [0, 0, 0], [1.22, 1.0, 1.0]));
  gs.push(part(Sph(0.02, 6, 4), MC.hair, [0, -0.02, -0.088], [0.5, 0, 0], [1, 1.25, 0.9]));
  gs.push(part(Sph(0.012, 5, 3), MC.pink, [0, -0.003, -0.083], [0, 0, 0], [1.4, 0.8, 1])); // 머리끈
  // 랜턴 몸통(모자 앞)
  gs.push(part(new THREE.CylinderGeometry(0.0155, 0.018, 0.012, 8), MC.lampBody, [J.lamp.x, J.lamp.y, J.lamp.z - 0.005], [Math.PI / 2 - 0.3, 0, 0]));
  return merge(gs);
}

function buildEyes() {
  const gs: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    const e = onHead(sx * 0.36, -0.16, 0.92, -0.003);
    const y0 = e.p[1] - J.eyeY;
    gs.push(part(Sph(0.0135, 6, 4), MC.eye, [e.p[0], y0, e.p[2]], e.q, [0.85, 1.25, 0.45]));
    gs.push(part(new THREE.CircleGeometry(0.0042, 5), MC.white, [e.p[0] + sx * 0.003, y0 + 0.006, e.p[2] + 0.0062], e.q));
  }
  return merge(gs);
}

/** 모자(꼭짓점 색은 흰색 계열 → 재질 색이 곧 모자 색) */
function buildHat() {
  const top = 0.012;
  const gs: THREE.BufferGeometry[] = [
    part(new THREE.SphereGeometry(0.084, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), MC.white, [0, top, -0.003], [0, 0, 0], [1.05, 0.9, 1.04]),
    part(new THREE.CylinderGeometry(0.093, 0.097, 0.009, 14), MC.white, [0, top, -0.01], [0.06, 0, 0], [1.03, 1, 1.1]), // 챙(뒤가 더 길다)
  ];
  return merge(gs);
}

function buildTorso() {
  const gs: THREE.BufferGeometry[] = [
    part(Cap(0.063, 0.042, 3, 10), MC.navy, [0, 0.056, 0], [0, 0, 0], [1, 1, 0.92]),
    part(new THREE.TorusGeometry(0.06, 0.009, 3, 10).rotateX(Math.PI / 2), MC.belt, [0, 0.024, 0], [0, 0, 0], [1.03, 1, 0.95]), // 허리띠
    part(new THREE.BoxGeometry(0.02, 0.016, 0.008), MC.gold, [0, 0.024, 0.059]), // 버클
    // 가방: 분홍 둥근 주머니 + 고양이 귀 덮개 + 생선 무늬
    part(Sph(0.05, 9, 6), MC.pink, [0, 0.068, -0.064], [0, 0, 0], [1.0, 1.08, 0.62]),
    part(Sph(0.013, 5, 4), MC.cream, [0.004, 0.056, -0.096], [0, 0, 0], [1.35, 0.75, 0.4]),
    part(new THREE.ConeGeometry(0.009, 0.013, 3), MC.cream, [-0.016, 0.056, -0.094], [0, 0, Math.PI / 2], [1, 1, 0.4]),
  ];
  for (const sx of [-1, 1]) {
    gs.push(part(new THREE.ConeGeometry(0.018, 0.024, 5), MC.pinkDeep, [sx * 0.028, 0.124, -0.066], [0, 0, -sx * 0.32], [1, 1, 0.6])); // 고양이 귀
    const strap = new THREE.TorusGeometry(0.048, 0.0085, 3, 5, Math.PI).rotateY(Math.PI / 2);
    gs.push(part(strap, MC.pinkDeep, [sx * 0.036, 0.082, -0.008], [0, 0, 0], [1, 1.08, 1.08])); // 어깨끈
  }
  return merge(gs);
}

function buildArm() {
  return merge([
    part(Cap(0.0195, 0.03, 2, 6), MC.navy, [0, -0.028, 0]),
    part(Sph(0.023, 6, 4), MC.boot, [0, J.hand, 0.002], [0, 0, 0], [1, 1, 1.05]),
  ]);
}

function buildLeg() {
  return merge([
    part(Cap(0.023, 0.03, 2, 5), MC.navyDeep, [0, -0.033, 0]),
    part(Sph(0.031, 7, 5), MC.boot, [0, -0.064, 0.012], [0, 0, 0], [1.02, 0.68, 1.38]),
  ]);
}

/** 곡괭이: 손(원점)에서 자루가 -y 로 뻗고 끝에 초승달 머리(날은 ±z) */
function buildPick() {
  const R = 0.062, half = 0.78, hy = -0.118;
  const head = new THREE.TorusGeometry(R, 0.0075, 3, 8, half * 2).rotateZ(-Math.PI / 2 - half).translate(0, R, 0).rotateY(Math.PI / 2);
  const gs = [
    part(new THREE.CylinderGeometry(0.0068, 0.0075, 0.16, 5), MC.wood, [0, -0.045, 0]),
    part(head, MC.metal, [0, hy, 0]),
    part(new THREE.BoxGeometry(0.018, 0.022, 0.02), MC.lampBody, [0, hy + 0.004, 0]),
  ];
  for (const s of [-1, 1]) {
    const a = -Math.PI / 2 + s * half; // 날 끝 각도
    const tip = new THREE.Vector3(0, R + R * Math.sin(a), R * Math.cos(a) * -1);
    const tan = new THREE.Vector3(0, Math.cos(a) * s, Math.sin(a) * s); tan.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
    gs.push(part(new THREE.ConeGeometry(0.0075, 0.02, 4), MC.metal, [0, hy + tip.y + tan.y * 0.009, tip.z + tan.z * 0.009], q));
  }
  return merge(gs);
}

function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.55, 'rgba(0,0,0,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,248,200,1)'); g.addColorStop(0.3, 'rgba(255,230,140,.55)'); g.addColorStop(1, 'rgba(255,220,120,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeKit() {
  const body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
  return {
    geo: {
      head: buildHead(), eyes: buildEyes(), hat: buildHat(), torso: buildTorso(),
      arm: buildArm(), leg: buildLeg(), pick: buildPick(),
      lens: new THREE.SphereGeometry(0.0135, 6, 3).scale(1, 1, 0.5),
      shadow: new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2),
    },
    mat: {
      body,
      lamp: new THREE.MeshBasicMaterial({ color: 0xfff6c8 }), // 밤 밝기는 setNight 가 바꾼다(모든 광부 공통)
      glow: new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }),
      shadow: new THREE.MeshBasicMaterial({ map: blobTexture(), color: 0x2c4a34, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    },
    hats: new Map<number, THREE.MeshStandardMaterial>(),
  };
}
export type Kit = ReturnType<typeof makeKit>;
let kit: Kit | null = null;
export function getKit(): Kit { return (kit ??= makeKit()); }

/** 모자 재질은 색마다 하나(같은 색 광부끼리 공유) */
export function hatMaterial(color: number) {
  const k = getKit();
  let m = k.hats.get(color);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.55, metalness: 0 }); k.hats.set(color, m); }
  return m;
}

/** 삼각형 수(확인용) */
export function triCount(o: THREE.Object3D) {
  let n = 0;
  o.traverse((x) => { const g = (x as THREE.Mesh).geometry; if ((x as THREE.Mesh).isMesh && g) n += (g.index ? g.index.count : g.attributes.position.count) / 3; });
  return n;
}

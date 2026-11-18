// 오르기 하늘(높이에 따라 천천히): 낮 → 노을 → 발밑 구름 → 보라 → 별. 하늘 돔(꼭짓점 색 셰이더, 그리기 1) · 별(점 1) · 구름 띠(인스턴싱 1, 천천히 돎) ·
// 발밑 작은 마을(땅·고리 길·집·나무, 그리기 4. 발치 풀밭은 climbGround) · 안개(하늘 지평선 색). 빛(해·하늘빛) 색·세기도 여기서 높이에 맞춰 섞는다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// 높이(m) → 하늘 위·지평선 색, 해 색·세기, 하늘빛 세기, 별
const KEYS: { h: number; top: number; hor: number; sun: number; sunI: number; hemiI: number; star: number }[] = [
  { h: 0, top: 0x4f9fe0, hor: 0xbfe3f2, sun: 0xffffff, sunI: 2.3, hemiI: 1.5, star: 0 },
  { h: 18, top: 0x5b9ce6, hor: 0xd6e6ee, sun: 0xfff3e0, sunI: 2.3, hemiI: 1.45, star: 0 },
  { h: 30, top: 0x6f8fe0, hor: 0xffc69a, sun: 0xffd9b0, sunI: 2.2, hemiI: 1.35, star: 0 },
  { h: 41, top: 0x5a63c8, hor: 0xf3a6b8, sun: 0xffc9b8, sunI: 2.0, hemiI: 1.3, star: 0.15 },
  { h: 50, top: 0x2e2f78, hor: 0xb48ad8, sun: 0xe9d4ff, sunI: 1.9, hemiI: 1.25, star: 0.6 },
  { h: 58, top: 0x121338, hor: 0x5d4fa8, sun: 0xe6e0ff, sunI: 1.85, hemiI: 1.2, star: 1 },
];

export interface ClimbSky {
  /** 매 프레임: 카메라 자리 · 지금 높이(부드럽게 바뀐 값) · 시각 */
  update(cam: THREE.Vector3, height: number, t: number): void;
  /** 구름 띠 보이기(먹이는 장면의 낮은 카메라에서는 끔 — 가까운 구름 바닥이 화면을 가림) */
  setClouds(on: boolean): void;
  readonly tris: number;
}

const c1 = new THREE.Color(), c2 = new THREE.Color();
function mixKey(h: number) {
  let i = 0; while (i < KEYS.length - 2 && h > KEYS[i + 1].h) i++;
  const a = KEYS[i], b = KEYS[i + 1], k = THREE.MathUtils.clamp((h - a.h) / (b.h - a.h), 0, 1), s = k * k * (3 - 2 * k);
  return { a, b, s };
}

export function createClimbSky(scene: THREE.Scene, hemi: THREE.HemisphereLight, sun: THREE.DirectionalLight, phone: boolean): ClimbSky {
  let tris = 0;
  // ── 하늘 돔
  const domeU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uLow: { value: new THREE.Color(0xdfe9d6) } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: domeU,
    vertexShader: 'varying float vY; void main(){ vY = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uLow; varying float vY; void main(){ float k = smoothstep(-0.02, 0.55, vY); vec3 c = mix(uHor, uTop, k); c = mix(c, uLow, smoothstep(0.0, -0.25, vY)); gl_FragColor = vec4(c, 1.0); }',
  }));
  dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome); tris += 24 * 12 * 2;

  // ── 별(높을수록 보임)
  const N = phone ? 380 : 700, sp = new Float32Array(N * 3), rnd = mulberry(7);
  for (let i = 0; i < N; i++) { const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, y = Math.abs(u) * 0.95 + 0.05, r = Math.sqrt(1 - y * y); sp.set([Math.cos(a) * r * 800, y * 800, Math.sin(a) * r * 800], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xfff8e6, size: phone ? 2.2 : 2.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const stars = new THREE.Points(sg, starMat); stars.frustumCulled = false; stars.renderOrder = -9; scene.add(stars);

  // ── 구름 띠(높이 약 31m, 3층에서 발밑으로 지나감, 시작에서 고양이 얼굴을 안 가리게 58m 밖): 둥근 덩이 넷을 합친 모양 하나를 인스턴싱
  const puffs: THREE.BufferGeometry[] = [];
  for (const [x, y, z, r] of [[0, 0, 0, 1], [1.1, -0.15, 0.2, 0.75], [-1.05, -0.2, -0.1, 0.7], [0.3, 0.35, -0.3, 0.7]]) puffs.push(new THREE.SphereGeometry(r, 9, 5).translate(x, y, z));
  const cloudGeo = mergeGeometries(puffs)!; cloudGeo.scale(1, 0.62, 1);
  const NC = phone ? 10 : 16;
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x9aa6c8, emissiveIntensity: 0.35, transparent: true, opacity: 0.94 });
  const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, NC); clouds.frustumCulled = false; scene.add(clouds);
  tris += NC * cloudGeo.index!.count / 3;
  const cl = Array.from({ length: NC }, (_, i) => ({ a: (i / NC) * Math.PI * 2 + rnd() * 0.3, r: 58 + rnd() * 70, y: 27 + rnd() * 9, s: 5 + rnd() * 6, w: 0.004 + rnd() * 0.006 }));

  // ── 발밑 작은 마을: 바깥 풀밭(안쪽 130m 는 climbGround 풀 무늬) + 고리 길 + 집·나무
  const ground = new THREE.Mesh(new THREE.RingGeometry(129.5, 700, 48, 1).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x9cc06a }));
  ground.receiveShadow = !phone; scene.add(ground);
  const road = new THREE.Mesh(new THREE.RingGeometry(94, 100, 56).rotateX(-Math.PI / 2).translate(0, 0.04, 0), new THREE.MeshLambertMaterial({ color: 0xd8c6a0 }));
  scene.add(road); tris += 48 + 112; // 고양이 발치 풀밭·돌길·소품은 climbGround
  const house = mergeGeometries([paintG(new THREE.BoxGeometry(1, 0.8, 1).translate(0, 0.4, 0), 0xfff2dc), paintG(new THREE.ConeGeometry(0.82, 0.6, 4).rotateY(Math.PI / 4).translate(0, 1.1, 0), 0xe0745a)])!;
  const tree = mergeGeometries([paintG(new THREE.CylinderGeometry(0.12, 0.16, 0.6, 5).translate(0, 0.3, 0), 0x8a5a33), paintG(new THREE.SphereGeometry(0.6, 7, 4).translate(0, 1.0, 0), 0x6fae4f)])!;
  const NH = 34, NT = phone ? 34 : 80;
  const houses = new THREE.InstancedMesh(house, new THREE.MeshLambertMaterial({ vertexColors: true }), NH);
  const trees = new THREE.InstancedMesh(tree, new THREE.MeshLambertMaterial({ vertexColors: true }), NT);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  let nh = 0;
  for (let i = 0; i < NH; i++) {
    const a = (i / NH) * Math.PI * 2 + rnd() * 0.08, r = i % 2 ? 112 + rnd() * 10 : 82 + rnd() * 6, k = 3.5 + rnd() * 2;
    if (Math.abs(Math.sin(a)) < 0.14 && Math.cos(a) > 0) continue; // 시작 자리 앞은 비움
    houses.setMatrixAt(nh++, m4.compose(p.set(Math.sin(a) * r, 0, Math.cos(a) * r), q.setFromAxisAngle(Y, a), s.set(k, k, k)));
  }
  houses.count = nh;
  for (let i = 0; i < NT; i++) {
    const a = rnd() * Math.PI * 2, r = 128 + rnd() * 170, k = 4 + rnd() * 4;
    trees.setMatrixAt(i, m4.compose(p.set(Math.sin(a) * r, 0, Math.cos(a) * r), q.identity(), s.set(k, k * (0.9 + rnd() * 0.4), k)));
  }
  scene.add(houses, trees);
  tris += nh * (house.index ? house.index.count : house.attributes.position.count) / 3 + NT * (tree.index ? tree.index.count : tree.attributes.position.count) / 3;

  // ── 안개(지평선 색, 먼 마을이 하늘에 녹게)
  const fog = new THREE.Fog(0xbfe3f2, 160, 760); scene.fog = fog;
  scene.background = null;

  return {
    get tris() { return tris; },
    setClouds(on) { clouds.visible = on; },
    update(cam, height, t) {
      const { a, b, s: k } = mixKey(height);
      domeU.uTop.value.copy(c1.setHex(a.top)).lerp(c2.setHex(b.top), k);
      domeU.uHor.value.copy(c1.setHex(a.hor)).lerp(c2.setHex(b.hor), k);
      fog.color.copy(domeU.uHor.value);
      fog.near = 160 + height * 2; fog.far = 760 + height * 6;
      dome.position.copy(cam); stars.position.copy(cam);
      starMat.opacity = THREE.MathUtils.lerp(a.star, b.star, k);
      stars.visible = starMat.opacity > 0.02;
      sun.color.copy(c1.setHex(a.sun)).lerp(c2.setHex(b.sun), k);
      sun.intensity = THREE.MathUtils.lerp(a.sunI, b.sunI, k);
      hemi.intensity = THREE.MathUtils.lerp(a.hemiI, b.hemiI, k);
      hemi.color.copy(domeU.uTop.value).lerp(c1.setHex(0xfff6e8), 0.7);
      cl.forEach((c, i) => {
        const a2 = c.a + t * c.w;
        clouds.setMatrixAt(i, m4.compose(p.set(Math.sin(a2) * c.r, c.y + Math.sin(t * 0.3 + i) * 0.4, Math.cos(a2) * c.r), q.setFromAxisAngle(Y, a2), s.set(c.s, c.s, c.s)));
      });
      clouds.instanceMatrix.needsUpdate = true;
      cloudMat.emissive.copy(domeU.uHor.value).multiplyScalar(0.55);
    },
  };
}

function paintG(g: THREE.BufferGeometry, hex: number) {
  const n = g.attributes.position.count, c = new THREE.Color(hex), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g.index ? g.toNonIndexed() : g;
}
function mulberry(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

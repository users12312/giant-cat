// 광장의 작은 생기(값싸게): 기둥 깃발·줄 깃발이 바람에 살랑(꼭짓점 셰이더, 그리기 1번) · 나비와 고양이 머리 위를 도는 새(인스턴싱 1번, 날갯짓은 셰이더) ·
// 호수 반짝임(물 재질에 덧칠) · 1층 놀이 문 안쪽 빛(그리기 1번). 모두 연출 숫자라 이 파일 안에 둔다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, M, box, rng } from '../../src/world/shops/kit';
import { bunting } from '../../src/world/town/altarProps';
import type { BannerSpec, BuntSpec } from './hubBuild';
import { CAT_C, PLAZA } from './hubPlace';

const uT = { value: 0 };

/** 세로 깃발 하나(제비꼬리 천 2칸×4줄 + 금 막대 + 크림 고양이 얼굴) → 세상 좌표 지오메트리 */
function bannerGeo(b: BannerSpec): THREE.BufferGeometry {
  const k = new Kit(rng(3), 0.02), w = b.w, h = b.h;
  k.push(M(b.top, 1, [0, b.yaw, 0]));
  const pos: number[] = [], col: number[] = [], c = new THREE.Color(b.col), cd = new THREE.Color(b.col).offsetHSL(0, 0, -0.08);
  const P = (i: number, j: number): [number, number] => { const x = (i - 1) * w / 2, t = j / 4; return [x, -(t * h) * (j === 4 && i === 1 ? 0.78 : 1)]; };
  for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) {
    const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
    for (const [a, bb, cc] of [[0, 3, 1], [1, 3, 2]]) for (const v of [q[a], q[bb], q[cc]]) { pos.push(v[0], v[1], 0); const cc2 = j === 3 ? cd : c; col.push(cc2.r, cc2.g, cc2.b); }
  }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  k.add(cloth, b.col, undefined, 0);
  k.add(new THREE.CircleGeometry(w * 0.3, 10), 0xf7ecd6, M([0, -h * 0.42, 0.012]), 0); // 고양이 얼굴
  for (const sx of [-1, 1]) k.add(new THREE.CircleGeometry(w * 0.13, 3), 0xf7ecd6, M([sx * w * 0.19, -h * 0.42 + w * 0.26, 0.012], 1, [0, 0, sx * 0.4 + Math.PI / 2]), 0);
  k.add(box(w + 0.16, 0.07, 0.07), b.trim, M([0, 0.02, 0]), 0);
  k.pop();
  const g = k.build(), p = g.attributes.position, n = p.count;
  const sw = new Float32Array(n), dir = new Float32Array(n * 2), fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
  for (let i = 0; i < n; i++) { const t = Math.max(0, Math.min(1, (b.top[1] - p.getY(i)) / h)); sw[i] = t * t * h * 0.5; dir[i * 2] = fx; dir[i * 2 + 1] = fz; }
  g.setAttribute('aSway', new THREE.BufferAttribute(sw, 1)); g.setAttribute('aDir', new THREE.BufferAttribute(dir, 2));
  return g;
}

/** 줄 깃발 하나: 가운데가 많이, 깃발 끝이 더 많이 흔들림 */
function buntGeo(b: BuntSpec): THREE.BufferGeometry {
  const k = new Kit(rng(5), 0.03);
  bunting(k, b.a, b.b, b.sag, b.cols, 0.46, 0.62);
  const g = k.build(), p = g.attributes.position, n = p.count;
  const ax = b.a[0], az = b.a[2], dx = b.b[0] - ax, dz = b.b[2] - az, L2 = dx * dx + dz * dz || 1, L = Math.sqrt(L2);
  const sw = new Float32Array(n), dir = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const t = Math.max(0, Math.min(1, ((p.getX(i) - ax) * dx + (p.getZ(i) - az) * dz) / L2));
    const sy = b.a[1] + (b.b[1] - b.a[1]) * t - b.sag * 4 * t * (1 - t);
    sw[i] = 4 * t * (1 - t) * 0.35 + Math.max(0, sy - p.getY(i)) * 0.9;
    dir[i * 2] = -dz / L; dir[i * 2 + 1] = dx / L;
  }
  g.setAttribute('aSway', new THREE.BufferAttribute(sw, 1)); g.setAttribute('aDir', new THREE.BufferAttribute(dir, 2));
  return g;
}

function clothMesh(banners: BannerSpec[], bunts: BuntSpec[]) {
  const geo = mergeGeometries([...banners.map(bannerGeo), ...bunts.map(buntGeo)], false)!;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSway; attribute vec2 aDir; uniform float uT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float ph = position.x * 0.31 + position.z * 0.23;
float s = sin(uT * 1.7 + ph) * 0.65 + sin(uT * 2.9 + ph * 1.9) * 0.3;
transformed.xz += aDir * aSway * s;
transformed.y += aSway * abs(s) * 0.12;`);
  };
  const m = new THREE.Mesh(geo, mat); m.name = 'hub-cloth'; m.frustumCulled = false;
  return m;
}

/** 나비(작고 빠른 날갯짓) + 새(크고 느린 날갯짓, 고양이 머리 위를 빙빙): 날개 둘(삼각형 4개) 인스턴싱 1번 */
function flyers(scene: THREE.Scene) {
  const NB = 12, NBIRD = 4, N = NB + NBIRD;
  const pos = [-0.5, 0, -0.32, 0, 0, -0.1, -0.42, 0, 0.3, -0.42, 0, 0.3, 0, 0, -0.1, 0, 0, 0.18,
    0.5, 0, -0.32, 0.42, 0, 0.3, 0, 0, -0.1, 0.42, 0, 0.3, 0, 0, 0.18, 0, 0, -0.1];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float big = step(0.9, length(instanceMatrix[0].xyz));
float fq = mix(15.0, 4.2, big), ph = float(gl_InstanceID) * 1.37;
float a = (sin(uT * fq + ph) * 0.5 + 0.35) * mix(1.25, 0.8, big);
float sx = sign(transformed.x), ax = abs(transformed.x);
transformed.x = sx * ax * cos(a); transformed.y += ax * sin(a);`);
  };
  const im = new THREE.InstancedMesh(g, mat, N); im.name = 'hub-flyers'; im.frustumCulled = false;
  const cols = [0xffe28a, 0xf8b8c8, 0xffffff, 0xc8e6ff, 0xffc27a];
  const c = new THREE.Color();
  for (let i = 0; i < N; i++) im.setColorAt(i, c.set(i < NB ? cols[i % cols.length] : 0xfdfaf2));
  scene.add(im);
  const rand = rng(77);
  const bf = Array.from({ length: NB }, (_, i) => { const a = (i / NB) * Math.PI * 2 + rand(), r = PLAZA.r + 1.5 + rand() * 6; return { hx: Math.sin(a) * r, hz: Math.cos(a) * r, x: 0, y: 0, z: 0, p: rand() * 10, s: 0.75 + rand() * 0.35 }; });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  return (t: number, catTop: number) => {
    bf.forEach((b, i) => { // 집 자리 둘레를 팔랑팔랑(8자 + 오르내림)
      const u = t * 0.35 + b.p;
      const x = b.hx + Math.sin(u) * 2.2 + Math.sin(u * 2.3) * 0.6, z = b.hz + Math.sin(u * 2) * 1.4, y = 0.9 + Math.sin(u * 3.1) * 0.35 + Math.sin(t * 6 + i) * 0.06;
      const yaw = Math.atan2(x - b.x, z - b.z); b.x = x; b.y = y; b.z = z;
      im.setMatrixAt(i, m.compose(v.set(x, y, z), q.setFromEuler(e.set(0, yaw, 0)), sc.setScalar(0.32 * b.s)));
    });
    for (let j = 0; j < NBIRD; j++) { // 고양이 머리 위 높이에서 천천히 원(둘씩 엇갈려)
      const a = t * (0.16 + j * 0.02) + j * 1.7, r = 12 + j * 2.5;
      const x = CAT_C.x + Math.cos(a) * r, z = CAT_C.z + Math.sin(a) * r, y = catTop + 2 + j * 1.2 + Math.sin(t * 0.7 + j) * 0.6;
      im.setMatrixAt(NB + j, m.compose(v.set(x, y, z), q.setFromEuler(e.set(0.1, -a + Math.PI, Math.sin(t * 0.5 + j) * 0.2)), sc.set(1.2, 1.2, 1.2)));
    }
    im.instanceMatrix.needsUpdate = true;
  };
}

/** 호수 반짝임: 물 재질(Standard)에 시간 따라 움직이는 반짝 무늬를 더함(삼각형 0) */
function shimmer(water: THREE.Mesh | null) {
  if (!water) return;
  const mat = water.material as THREE.MeshStandardMaterial;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWp; uniform float uT;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
float w1 = sin(vWp.x * 1.25 + uT * 1.1) * sin(vWp.y * 1.9 - uT * 0.8);
float w2 = sin((vWp.x + vWp.y) * 0.62 + uT * 0.55);
float sp = pow(max(0.0, w1 * w2), 7.0);
gl_FragColor.rgb += vec3(1.0, 0.97, 0.86) * sp * 0.38 + vec3(0.03, 0.05, 0.06) * w2;`);
  };
  mat.needsUpdate = true;
}

/** 1층 문 안쪽 빛: 문 모양(네모 + 위 반원) 판에 금빛·분홍 소용돌이. 가까이 오면 더 밝게(near 0~1) */
function portalMesh(p: { x: number; z: number; y: number; r: number; yaw: number }) {
  const s = new THREE.Shape(), r = p.r, base = p.y - 4.4; // 아치 가운데 높이 p.y, 아래 끝 = 땅 조금 위
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, p.y - base); s.absarc(0, p.y - base, r, 0, Math.PI, false); s.lineTo(-r, 0);
  const g = new THREE.ShapeGeometry(s, 10);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uT, uNear: { value: 0 }, uH: { value: p.y - base + r } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vP; uniform float uT, uNear, uH;
void main(){
  vec2 c = vec2(0.0, uH * 0.55); vec2 d = vP - c; float rr = length(d) / uH; float a = atan(d.y, d.x);
  float sw = sin(a * 3.0 + rr * 9.0 - uT * 2.2) * 0.5 + 0.5;
  vec3 gold = vec3(1.0, 0.84, 0.42), pink = vec3(1.0, 0.68, 0.72), cream = vec3(1.0, 0.97, 0.88);
  vec3 col = mix(mix(gold, pink, sw * 0.6), cream, smoothstep(0.35, 0.0, rr));
  float edge = smoothstep(0.0, 0.08, vP.y / uH);
  gl_FragColor = vec4(col * (1.0 + uNear * 0.35), (0.72 + 0.2 * sw + uNear * 0.08) * edge);
}`,
  });
  const m = new THREE.Mesh(g, mat); m.name = 'hub-portal';
  m.position.set(p.x, base, p.z); m.rotation.y = p.yaw; m.translateZ(0.05);
  return m;
}

export function createHubLife(scene: THREE.Scene, o: { banners: BannerSpec[]; bunts: BuntSpec[]; water: THREE.Mesh | null; portal: { x: number; z: number; y: number; r: number; yaw: number } }) {
  scene.add(clothMesh(o.banners, o.bunts));
  const fly = flyers(scene);
  shimmer(o.water);
  const portal = portalMesh(o.portal); scene.add(portal);
  const pu = (portal.material as THREE.ShaderMaterial).uniforms.uNear;
  return {
    /** t = 초, catTop = 고양이 머리 꼭대기 높이(새가 그 위를 돎), near = 1층 문에 가까운 정도 0~1 */
    update(dt: number, catTop: number, near: number) {
      uT.value += dt; fly(uT.value, catTop);
      pu.value += (near - pu.value) * Math.min(1, dt * 4);
    },
  };
}

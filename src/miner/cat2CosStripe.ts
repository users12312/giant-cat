// 꼬리 줄무늬(꾸미기 tail_stripe): 따로 띠를 붙이지 않고 꼬리 겉면 자체에 줄을 그린다.
// 방법: 몸 메시(cat.body)와 같은 점·같은 뼈 가중치를 그대로 쓰는 '꼬리 껍질'(꼬리 삼각형만 고른 index)을 같은 뼈대에 묶어 한 번 더 그리되,
//  색을 칠하지 않고 아래 털 색에 곱한다(곱하기 섞기) → 줄이 꼬리 곡선·흔들림·접힘(뺏김 = 첫 마디 크기 0)을 그대로 따라가고, 팀 색(주황·회색)이나 빛과도 저절로 맞는다.
// 줄 자리: 점마다 꼬리 따라 잰 길이(aT 0 뿌리 ~ 1 끝)와 꼬리 위쪽 정도(aU)를 미리 재 둠 → 셰이더가 고양이 줄무늬처럼 등 쪽이 끝으로 살짝 휜 띠 + 진한 꼬리 끝.
// cat2 파일은 건드리지 않는다(cat2Mat 셰이더 그대로). 그리기 +1(캐릭터마다), 삼각형 = 꼬리 몫(약 300).
import * as THREE from 'three';

/** 줄무늬 모양(셰이더·썸네일 공용). 돌려줌: 0 맨털 ~ 1 줄 */
export const STRIPE_GLSL = `
float cosStripe(float t, float u) {
  if (t < 0.0) return 0.0;
  float x = t * 4.2 - 0.55 + u * 0.16;          // 줄 4개 남짓, 등 쪽(u=1)이 끝 쪽으로 휨
  float f = abs(fract(x) - 0.5);                 // 0 줄 가운데 ~ 0.5 줄 사이
  float w = mix(0.13, 0.2, smoothstep(0.2, 0.9, t)); // 끝으로 갈수록 굵게
  float aa = max(fwidth(x), 1e-3) * 0.9;
  float band = 1.0 - smoothstep(w - aa, w + aa, f);
  band *= smoothstep(0.1, 0.22, t);               // 뿌리 쪽은 줄 없이
  float tip = smoothstep(0.88, 0.93, t);          // 꼬리 끝은 통째로 진하게
  return max(band, tip);
}`;

/** 줄 색에 곱할 값(선형): 주황 털 → 진한 적갈색, 크림 → 옅은 갈색, 회색 → 짙은 회갈색 */
export const STRIPE_MUL = new THREE.Color(0.5, 0.36, 0.3);

export interface TailLine { p: THREE.Vector3[]; up: THREE.Vector3 }

/** 점 q 를 꼬리 꺾은선에 투영: 길이 비율(0~1)과 투영점 */
export function tailParam(line: TailLine, q: THREE.Vector3, out = new THREE.Vector3()): number {
  const P = line.p;
  let total = 0; for (let i = 0; i < P.length - 1; i++) total += P[i].distanceTo(P[i + 1]);
  let best = Infinity, bestS = 0, acc = 0;
  const ab = new THREE.Vector3(), aq = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < P.length - 1; i++) {
    ab.subVectors(P[i + 1], P[i]); const L = ab.length();
    const t = Math.min(1, Math.max(i === 0 ? -0.5 : 0, aq.subVectors(q, P[i]).dot(ab) / (L * L)));
    c.copy(P[i]).addScaledVector(ab, t);
    const d = c.distanceToSquared(q);
    if (d < best) { best = d; bestS = acc + t * L; out.copy(c); }
    acc += L;
  }
  return bestS / total;
}

const cache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/** 몸 도형에 꼬리 줄 자리(aT 꼬리 따라 잰 길이 0~1, 꼬리 아닌 점 -1 · aU 꼬리 위쪽 정도)를 한 번 재 둔다.
 *  기본 꼬리 옅은 띠(cat2Mat 의 cat2Band)와 꾸미기 줄무늬(아래 껍질)가 같은 값을 써서 줄 자리가 겹친다(꾸미기 = 같은 자리를 진하고 또렷하게) */
export function tailAttrs(body: THREE.SkinnedMesh, line: TailLine) {
  const g = body.geometry;
  if (g.getAttribute('aT')) return;
  const pos = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
  const set = new Set(body.skeleton.bones.map((b, i) => (/^tail_\d$/.test(b.name) ? i : -1)).filter((i) => i >= 0));
  const n = pos.count, tw = new Float32Array(n), aT = new Float32Array(n), aU = new Float32Array(n);
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) if (set.has(si.getComponent(i, k))) tw[i] += sw.getComponent(i, k);
    if (tw[i] < 0.05) { aT[i] = -1; continue; }
    v.fromBufferAttribute(pos, i).applyMatrix4(body.bindMatrix);
    aT[i] = tailParam(line, v, c);
    aU[i] = v.sub(c).normalize().dot(line.up);
  }
  g.setAttribute('aT', new THREE.BufferAttribute(aT, 1));
  g.setAttribute('aU', new THREE.BufferAttribute(aU, 1));
  g.userData.tailW = tw;
}

/** 꼬리 껍질 도형(몸 도형과 점을 같이 씀) */
function shellGeo(body: THREE.SkinnedMesh, line: TailLine) {
  const hit = cache.get(body.geometry); if (hit) return hit;
  tailAttrs(body, line);
  const g = body.geometry, tw = g.userData.tailW as Float32Array, n = tw.length;
  const src = g.index, idx: number[] = [];
  const tri = src ? src.count / 3 : n / 3;
  for (let t = 0; t < tri; t++) {
    const a = src ? src.getX(t * 3) : t * 3, b = src ? src.getX(t * 3 + 1) : t * 3 + 1, d = src ? src.getX(t * 3 + 2) : t * 3 + 2;
    if (tw[a] + tw[b] + tw[d] > 1.2) idx.push(a, b, d);
  }
  const s = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'skinIndex', 'skinWeight', 'aT', 'aU']) s.setAttribute(k, g.getAttribute(k));
  s.setIndex(idx);
  s.boundingSphere = g.boundingSphere?.clone() ?? null;
  cache.set(body.geometry, s);
  return s;
}

let mat: THREE.MeshBasicMaterial | null = null;
/** 곱하기 섞기 재질(아래 색 × 줄 색). 모두 같이 씀 */
function stripeMat() {
  if (mat) return mat;
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false, depthWrite: false, transparent: true });
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.DstColorFactor; m.blendDst = THREE.ZeroFactor;
  m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uMul = { value: STRIPE_MUL };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aT; attribute float aU; varying float vT; varying float vU;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = aT; vU = aU;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uMul; varying float vT; varying float vU;${STRIPE_GLSL}`)
      .replace('#include <opaque_fragment>', 'float sk = cosStripe(vT, vU);\nif (sk < 0.01) discard;\ngl_FragColor = vec4(mix(vec3(1.0), uMul, sk), 1.0);')
      .replace('#include <colorspace_fragment>', '');
  };
  m.customProgramCacheKey = () => 'cos-stripe-v1';
  return (mat = m);
}

/** 꼬리 껍질 하나 만들기(몸의 자식으로 붙이면 몸과 같이 숨고 같이 움직임) */
export function createStripeShell(body: THREE.SkinnedMesh, line: TailLine): THREE.SkinnedMesh {
  const sh = new THREE.SkinnedMesh(shellGeo(body, line), stripeMat());
  sh.bind(body.skeleton, body.bindMatrix);
  sh.frustumCulled = false; sh.renderOrder = 2; sh.name = 'cos:tail_stripe';
  return sh;
}

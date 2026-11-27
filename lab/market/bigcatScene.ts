// 빅캣 20초 — 장면 손질(lab/market/bigcat.ts 가 부름). 숫자 shared/rules/bigCat.ts scene.
//  · 머리 위 철골 보·트러스 녹이기: 큰 고양이 카메라(높이 약 3 m)가 4 m 철골 보 바로 밑을 지나면 보가 화면 위를 검은 띠로 가림 →
//    날뛰는 곳 위 구운 면 가운데 꼭짓점이 모두 y0~y1 인 삼각형을 같은 재질 복사본(카메라 가까이는 점점 성기게 지움 = 녹듯 사라짐)으로 바꿔치기.
//    천창 틀(6 m)은 끝 장면(marketEnd)이 숨기므로 손대지 않음(y1 아래만)
//  · 바닥 자국 덮개: 좌판·상자·자루를 치우면 그 밑 구운 그늘(새까만 네모)이 구멍처럼 보임 → 그 자리에 먼지 낀 바닥빛 판(가장자리 흐림·얼룩)을 깔아 밝힘(인스턴싱 1번)
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import type { Solid } from '../../shared/houseWorld';
import type { Market } from './marketWorld';

const SC = RULES.bigCat.scene;

/** 접어 둔(꼭짓점이 셋 다 같은) 삼각형을 뺀 새 색인으로 바꿔 끼움 — 그리는 삼각형 수를 정말 줄임. 되돌릴 땐 원래 색인(orig)을 다시 끼움.
 *  다 빠진 덩어리는 안 그림. 돌려줌: 되돌리기 */
export function compactIndex(mesh: THREE.Mesh) {
  const g = mesh.geometry, orig = g.index!, keep: number[] = [];
  for (let t = 0; t < orig.count; t += 3) { const a = orig.getX(t), b = orig.getX(t + 1), c = orig.getX(t + 2); if (a !== b || b !== c) keep.push(a, b, c); }
  const vis = mesh.visible;
  g.setIndex(keep.length ? new THREE.BufferAttribute(orig.count > 65535 || g.getAttribute('position').count > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1) : null);
  if (!keep.length) mesh.visible = false;
  const fit = fitBounds(g, keep);
  return () => { g.setIndex(orig); fit(); mesh.visible = vis; };
}

/** 남은 삼각형(keep 색인)만 감싸는 둘레 구·상자로(11-27): 반쪽 시장 크기 둘레가 그대로면 몇 개 안 남은 덩어리도 화면 밖에서 안 빠져 그리기 호출을 씀.
 *  되돌리는 함수(원래 둘레) */
export function fitBounds(g: THREE.BufferGeometry, keep: number[]) {
  if (!g.boundingSphere) g.computeBoundingSphere();
  if (!g.boundingBox) g.computeBoundingBox();
  const s0 = g.boundingSphere!.clone(), b0 = g.boundingBox!.clone();
  if (keep.length) {
    const pa = g.getAttribute('position'), box = new THREE.Box3(), v = new THREE.Vector3();
    for (const i of keep) box.expandByPoint(v.fromBufferAttribute(pa, i));
    g.boundingBox!.copy(box);
    box.getBoundingSphere(g.boundingSphere!);
  }
  return () => { g.boundingSphere!.copy(s0); g.boundingBox!.copy(b0); };
}

/** 머리 위 철골: build(쉴 때 미리) · arm(빅캣 시작 — 부서짐 arm 보다 먼저: 접은 삼각형 빼기는 그쪽이 한 번에) · reset([한 판 더]) */
export function createOverhead(scene: THREE.Scene, market: Market) {
  const parts: { mesh: THREE.Mesh; src: THREE.Mesh; idx: THREE.BufferAttribute; tris: { t: number; b: number; c: number }[] }[] = [];
  let built = false, armed = false;
  const mats = new Map<THREE.Material, THREE.Material>();
  const melt = (src: THREE.Material) => {
    let m = mats.get(src);
    if (m) return m;
    m = src.clone();
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = 'varying float vOhD;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vOhD = -mvPosition.z;');
      sh.fragmentShader = 'varying float vOhD;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  { float k = clamp((vOhD - ${SC.melt[0].toFixed(2)}) / ${(SC.melt[1] - SC.melt[0]).toFixed(2)}, 0.0, 1.0);
    if (k < 1.0 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) > k) discard; }`);
    };
    m.customProgramCacheKey = () => 'bcmelt';
    mats.set(src, m);
    return m;
  };
  function build() {
    if (built) return;
    built = true;
    const v = new THREE.Vector3();
    market.group.updateMatrixWorld(true);
    market.group.traverse((ob) => {
      const m = ob as THREE.Mesh;
      if (!m.isMesh || !m.geometry.index || !m.userData.lm || !SC.mats.includes((m.material as THREE.Material).name)) return; // 구운 철골(팔레트 재질)만
      const pa = m.geometry.getAttribute('position'), idx = m.geometry.index, uv = m.geometry.getAttribute('uv'), uv1 = m.geometry.getAttribute('uv1');
      const ok = (i: number) => { v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld); return v.y >= SC.y[0] && v.y <= SC.y[1] && SC.zone.some(([x0, x1, z0, z1]) => v.x >= x0 && v.x <= x1 && v.z >= z0 && v.z <= z1); };
      const tris: { t: number; b: number; c: number }[] = [];
      for (let t = 0; t < idx.count; t += 3) {
        const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
        if (a !== b && ok(a) && ok(b) && ok(c)) tris.push({ t, b, c });
      }
      if (!tris.length) return;
      const n = tris.length * 3, P = new Float32Array(n * 3), U = uv ? new Float32Array(n * 2) : null, U1 = uv1 ? new Float32Array(n * 2) : null;
      let k = 0;
      for (const { t } of tris) for (let j = 0; j < 3; j++) {
        const i = idx.getX(t + j);
        v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld); P.set([v.x, v.y, v.z], k * 3);
        if (U && uv) U.set([uv.getX(i), uv.getY(i)], k * 2);
        if (U1 && uv1) U1.set([uv1.getX(i), uv1.getY(i)], k * 2);
        k++;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      if (U) g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      if (U1) g.setAttribute('uv1', new THREE.BufferAttribute(U1, 2));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, melt(m.material as THREE.Material));
      mesh.name = 'bigcat_overhead'; mesh.matrixAutoUpdate = false; mesh.visible = false;
      scene.add(mesh);
      parts.push({ mesh, src: m, idx, tris });
    });
    // 셰이더 미리: 바닥 밑에서 두 화면
    for (const p of parts) { p.mesh.position.y = -60; p.mesh.updateMatrix(); p.mesh.visible = true; p.mesh.frustumCulled = false; }
    requestAnimationFrame(() => requestAnimationFrame(() => { for (const p of parts) { p.mesh.position.y = 0; p.mesh.updateMatrix(); p.mesh.visible = armed; p.mesh.frustumCulled = true; } }));
  }
  function swap(on: boolean) {
    for (const p of parts) {
      for (const { t, b, c } of p.tris) { const a = p.idx.getX(t); p.idx.setX(t + 1, on ? a : b); p.idx.setX(t + 2, on ? a : c); }
      p.idx.needsUpdate = true; p.mesh.visible = on;
    }
  }
  return {
    build,
    arm() { build(); if (armed) return; armed = true; swap(true); },
    reset() { if (!armed) return; armed = false; swap(false); },
    count: () => parts.reduce((a, p) => a + p.tris.length, 0),
  };
}

/** 바닥 자국 덮개: show(치운 붙박이 상자들) → 그 바닥 자리에 먼지빛 판이 천천히 나타남 */
export function createFloorPatches(scene: THREE.Scene) {
  const N = SC.patches;
  const base = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index; g.setAttribute('position', base.getAttribute('position')); g.setAttribute('uv', base.getAttribute('uv'));
  const R = new Float32Array(N * 4), A = new Float32Array(N);
  const aR = new THREE.InstancedBufferAttribute(R, 4), aA = new THREE.InstancedBufferAttribute(A, 1);
  aR.setUsage(THREE.DynamicDrawUsage); aA.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iRect', aR); g.setAttribute('iA', aA);
  g.instanceCount = 1; // 늘 한 장(처음엔 투명) — 셰이더 미리
  const mat = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(SC.patchColor) }, soft: { value: SC.patchSoft } },
    vertexShader: `attribute vec4 iRect; attribute float iA; varying vec2 vUv; varying vec2 vSize; varying float vA; varying vec2 vW;
      void main(){ vUv = uv; vA = iA; vSize = iRect.zw - iRect.xy;
        vec3 p = vec3(mix(iRect.x, iRect.z, position.x), 0.006, mix(iRect.y, iRect.w, position.z)); vW = p.xz;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform vec3 color; uniform float soft; varying vec2 vUv; varying vec2 vSize; varying float vA; varying vec2 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec2 d = min(vUv, 1.0 - vUv) * vSize; // 가장자리까지 거리(m)
        float e = smoothstep(0.0, soft, min(d.x, d.y));
        float w = n(vW * 3.0) * 0.6 + n(vW * 9.0) * 0.4; // 얼룩
        float a = vA * e * (0.55 + 0.45 * w);
        if (a < 0.004) discard;
        gl_FragColor = vec4(color * (0.82 + 0.3 * w), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.name = 'bigcat_floor';
  scene.add(mesh);
  const live: { s: Solid; t: number }[] = [];
  const seen = new Set<Solid>();
  requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => { mesh.visible = live.length > 0; }))); // 셰이더만 미리 만들고 숨김
  return {
    show(foot: Solid[]) {
      for (const s of foot) { if (seen.has(s) || live.length >= N) continue; seen.add(s); live.push({ s, t: 0 }); }
      mesh.visible = live.length > 0;
    },
    update(dt: number) {
      if (!live.length) return;
      const M = SC.patchMargin;
      live.forEach((l, i) => {
        l.t += dt;
        R.set([l.s.x0 - M, l.s.z0 - M, l.s.x1 + M, l.s.z1 + M], i * 4);
        A[i] = SC.patchAlpha * Math.min(1, l.t / SC.patchIn);
      });
      g.instanceCount = live.length; aR.needsUpdate = true; aA.needsUpdate = true;
    },
    reset() { live.length = 0; seen.clear(); A[0] = 0; aA.needsUpdate = true; g.instanceCount = 1; mesh.visible = false; },
    count: () => live.length,
  };
}

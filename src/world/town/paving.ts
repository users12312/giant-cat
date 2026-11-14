// 포장길: 땅 덮개 재질에 길 그림을 셰이더로 직접 그린다(삼각형·그리기 호출 추가 0).
// 길 = 선분들의 '부드러운 합집합' 거리장 → 갈림길이 둥글게 이어지고 겹침·이음선이 없다.
// 돌 무늬는 세상 좌표 벽돌 격자(어느 거리에서도 또렷, 멀면 자동으로 뭉개 흔들림 방지).
import * as THREE from 'three';
import type { Seg } from './ground';
import { SOFT } from '../soft';

// ?soft=1: 돌 색을 덜 진한 모래·살구빛으로, 줄눈은 밝고 흐리게(점토 판 느낌). 기본은 예전 값
const P = SOFT
  ? { a: '0.80, 0.50, 0.27', b: '0.91, 0.64, 0.38', joint: '0.55, 0.35, 0.22', ra: '0.85, 0.55, 0.32', rb: '0.94, 0.68, 0.42', jw: '0.06', pil: '0.78, 1.0, smoothstep(0.02, 0.22' }
  : { a: '0.72, 0.44, 0.19', b: '0.88, 0.58, 0.29', joint: '0.40, 0.22, 0.10', ra: '0.82, 0.52, 0.24', rb: '0.93, 0.64, 0.34', jw: '0.0', pil: '0.9, 1.0, smoothstep(0.03, 0.14' };
// pil = 돌 가장자리 어둡게(soft 는 더 넓고 진하게 → 볼록한 점토 벽돌)

export interface PlazaDisc { x: number; z: number; r: number; fountainR: number }

/** 재질에 길 셰이더를 붙인다. segs.w = 길 너비(m) */
export function applyPathShader(mat: THREE.MeshStandardMaterial, segs: Seg[], pz: PlazaDisc) {
  const n = segs.length;
  const seg = segs.map((s) => new THREE.Vector4(s.x1, s.z1, s.x2, s.z2));
  const half = segs.map((s) => s.w / 2);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSeg = { value: seg };
    sh.uniforms.uHalf = { value: half };
    sh.uniforms.uPz = { value: new THREE.Vector4(pz.x, pz.z, pz.r, pz.fountainR) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vW; varying float vH;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xz; vH = position.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vW; varying float vH;
#define NSEG ${n}
uniform vec4 uSeg[NSEG]; uniform float uHalf[NSEG]; uniform vec4 uPz;
float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float pathD(vec2 p){
  float d = 1e5;
  for (int i = 0; i < NSEG; i++) {
    vec2 a = uSeg[i].xy, b = uSeg[i].zw, pa = p - a, ba = b - a;
    float t = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    d = smin(d, length(pa - ba * t) - uHalf[i], 0.9);
  }
  return smin(d, length(p - uPz.xy) - uPz.z, 1.6);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if (vH < 0.04) {
  vec2 p = vW;
  float px = max(fwidth(p.x), fwidth(p.y)) * 1.2;
  float d = pathD(p);
  float m = 1.0 - smoothstep(-px, px, d);
  float fade = smoothstep(0.07, 0.22, px);
  // 풀: 길 바깥 가장자리에 아주 옅은 그림자 선
  vec3 grass = diffuseColor.rgb * (1.0 - 0.16 * (1.0 - smoothstep(0.0, 0.4, d)));
  // d >= px 면 m = 0 이라 돌 무늬가 안 쓰인다 → 길에서 먼 화소는 계산을 건너뜀(결과 같음, 여유 0.05)
  if (d >= px + 0.05) { diffuseColor.rgb = grass; } else {
  // 돌: 어긋나게 쌓은 직사각 돌(1.1 x 0.55 m)
  float row = floor(p.y / 0.55), fv = fract(p.y / 0.55);
  float u = p.x / 1.1 + mod(row, 2.0) * 0.5, col = floor(u), fu = fract(u);
  float j = min(min(fu, 1.0 - fu) * 1.1, min(fv, 1.0 - fv) * 0.55);
  float h1 = hsh(vec2(col, row)), h2 = hsh(vec2(row, col) + 7.0);
  vec3 stone = mix(vec3(${P.a}), vec3(${P.b}), h1) * (0.92 + 0.12 * h2);
  stone *= mix(${P.pil}, j)); // 돌 가장자리 살짝 둥글게
  vec3 joint = vec3(${P.joint});
  vec3 pave = mix(joint, stone, mix(smoothstep(0.025, 0.025 + ${P.jw} + px, j), 0.86, fade));
  // 길가 연석 띠: 조금 어둡게 + 안쪽 가는 선
  float cb = smoothstep(-0.34 - px, -0.34, d);
  pave = mix(pave, pave * vec3(0.84, 0.82, 0.78), cb);
  pave = mix(pave, joint, (1.0 - smoothstep(0.0, px + 0.02, abs(d + 0.34))) * (1.0 - fade * 0.6));
  // 분수 둘레: 둥근 돌 고리(방사 이음) + 바깥 가는 띠
  vec2 q = p - uPz.xy; float r = length(q);
  float ra = uPz.w + 0.1, rb = uPz.w + 0.85;
  if (r < rb + 0.2) {
    float a = atan(q.y, q.x) / 6.2831853 * 22.0, fa = fract(a);
    float jj = min(min(fa, 1.0 - fa) * r * 6.2831853 / 22.0, min(r - ra, rb - r));
    vec3 rs = mix(vec3(${P.ra}), vec3(${P.rb}), hsh(vec2(floor(a), 3.0)));
    vec3 rc = mix(joint, rs, mix(smoothstep(0.025, 0.025 + px, jj), 0.9, fade));
    float inRing = smoothstep(ra - px, ra + px, r) * (1.0 - smoothstep(rb - px, rb + px, r));
    float band = smoothstep(rb - px, rb + px, r) * (1.0 - smoothstep(rb + 0.16 - px, rb + 0.16 + px, r));
    pave = mix(pave, joint * 1.2, band);
    pave = mix(pave, rc, inRing);
    pave = mix(pave, stone, 1.0 - smoothstep(ra - px, ra + px, r)); // 분수 안쪽은 어차피 가려짐
  }
  if (r > rb + 0.2 && r < uPz.z + 0.3) { // 광장 동심원 돌 고리(참고 그림)
    float f = fract((r - rb) / 1.15), lj = min(f, 1.0 - f) * 1.15;
    pave = mix(pave, joint, (1.0 - smoothstep(0.03, 0.03 + px * 1.3, lj)) * (1.0 - fade * 0.4));
    pave *= 1.0 + 0.04 * sin(floor((r - rb) / 1.15) * 2.0);
  }
  diffuseColor.rgb = mix(grass, pave, m);
  }
}`);
  };
  mat.customProgramCacheKey = () => 'path' + n + (SOFT ? 's' : '');
}

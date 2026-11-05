// 고양이 재질에 색조·채도·명도를 바꿔 코트 디자인을 입힌다.
import * as THREE from 'three';
import type { CoatDesign } from '../../shared/coat';

/** RGB → HSV 변환 GLSL */
const RGB_TO_HSV = `
vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0/3.0, 2.0/3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  float e = 1.0e-10;
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}
`;

/** HSV → RGB 변환 GLSL */
const HSV_TO_RGB = `
vec3 hsv2rgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0/3.0, 1.0/3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}
`;

/** 코트 색상 변환 GLSL(색조 시프트, 채도·명도 곱셈) */
const COAT_TRANSFORM = `
uniform float uHueShift;
uniform float uSat;
uniform float uVal;

vec3 applyCoatTransform(vec3 rgb) {
  vec3 hsv = rgb2hsv(rgb);
  hsv.x = fract(hsv.x + uHueShift); // 색조 시프트(0..1, wrap)
  hsv.y *= uSat; // 채도 곱셈
  hsv.z *= uVal; // 명도 곱셈
  return hsv2rgb(hsv);
}
`;

/** 재질에 코트 셰이더를 적용(onBeforeCompile). 유니폼·함수는 main() 바깥(common 뒤)에 선언한다. */
export function applyCoat(material: THREE.MeshStandardMaterial, design: CoatDesign): void {
  material.userData.coatDesign = design;
  material.onBeforeCompile = (shader) => {
    const d: CoatDesign = material.userData.coatDesign;
    shader.uniforms.uHueShift = { value: d.hueShiftDeg / 360 };
    shader.uniforms.uSat = { value: d.saturation };
    shader.uniforms.uVal = { value: d.brightness };
    // updateCoat 에서 컴파일 없이 값만 바꿀 수 있도록 참조를 보관
    material.userData.coatUniforms = {
      uHueShift: shader.uniforms.uHueShift,
      uSat: shader.uniforms.uSat,
      uVal: shader.uniforms.uVal,
    };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
${RGB_TO_HSV}
${HSV_TO_RGB}
${COAT_TRANSFORM}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  diffuseColor.rgb = applyCoatTransform(diffuseColor.rgb);`);
  };
  material.customProgramCacheKey = () => 'coat-v2';
  material.needsUpdate = true;

  // TODO: 무늬 오버레이는 나중에 텍스처로 구현(tabby, mackerel, calico 등)
}

/** 코트 디자인을 바꿔 유니폼 갱신(셰이더 재컴파일 없이). 첫 렌더 전이면 디자인만 저장해 둔다. */
export function updateCoat(material: THREE.MeshStandardMaterial, design: CoatDesign): void {
  material.userData.coatDesign = design;
  const u = material.userData.coatUniforms;
  if (!u) return;
  u.uHueShift.value = design.hueShiftDeg / 360;
  u.uSat.value = design.saturation;
  u.uVal.value = design.brightness;
}

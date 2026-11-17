// 새 광부 고양이(cat2) 재질: 가까이(텍스처 + 뼈) / 중간·멀리(꼭짓점 색 + 인스턴싱) / 든 꼬리(꼭짓점 색 + 인스턴싱). 음영은 말랑이와 같은 부드러운 램버트(src/world/soft.ts).
// 팀 색: 텍스처를 두 장 만들지 않고, 셰이더가 주황 털(채도 높은 주황 색조)만 골라 회색으로 바꾼다(파랑 팀). 크림색은 채도가 낮아 그대로.
//   냥님 회색 팀 규칙(rules.duel.rivalCoat*: 채도 0.35)을 그대로 쓰면 작은 몸에선 갈색으로 보여, 더 차가운 회색(rules.cat2Anim.graySat·grayVal)을 쓴다.
// 눈: 텍스처의 작은 점(1024 에선 계단짐)은 살색으로 지우고 셰이더가 또렷한 동그라미로 다시 그린다. 가까이는 눈꺼풀(위에서 덮음 → 다 감으면 가는 선, 기쁠 땐 ^)·
//  시선(점이 옮겨 감)·크기·눈꺼풀 기울기(화·슬픔)·모양(><, 빙글)까지. 보호 중엔 하얗게 깜빡(uFlash).
// 중간·멀리: 꼬리 점(aTail = 뿌리에서 잰 길이 0~1)을 셰이더가 접거나(뭉툭) 옆으로 휘고 들어 올린다(인스턴스 값).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { soften } from '../world/soft';
import { getKit } from './parts/kit';
import { CAVE_LIFT } from './blob';
import type { Cat2Assets } from './cat2Load';

const EYE_COL = new THREE.Color().setRGB(0.2, 0.13, 0.11, THREE.SRGBColorSpace);

/** 주황 털만 회색으로(c = 선형 색). k = 0 이면 그대로. 크림색(채도 ≈0.2)은 안 건드리고 진한 눈(밝기 낮음)도 뺀다 */
const TEAM_GLSL = `
float cat2OrK = 0.0; // 이 화소가 회색으로 바뀐 정도(cat2Team 이 채움 → 따뜻한 속빛·띠 색이 회색 털에선 중립으로)
vec3 cat2Team(vec3 c, float k, float gs, float gv) {
  vec3 s = pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
  float mx = max(s.r, max(s.g, s.b)), mn = min(s.r, min(s.g, s.b));
  float sat = (mx - mn) / max(mx, 1e-3);
  float orange = smoothstep(0.33, 0.52, sat) * smoothstep(0.3, 0.5, mx) * step(s.b, s.g + 0.02) * step(s.g, s.r + 0.02);
  float l = dot(s, vec3(0.3, 0.59, 0.11));
  vec3 g = mix(vec3(l), s, gs) * gv;
  cat2OrK = orange * k;
  return pow(mix(s, g, orange * k), vec3(2.2)) * 1.12; // 텍스처에 구워진 그늘 위에 게임 빛이 또 얹혀 칙칙해지는 만큼 살짝 밝힘
}
// 기본 꼬리 옅은 띠(기준 그림처럼 부드러운 주황 띠). t = 꼬리 따라 잰 길이(0 뿌리 ~ 1 끝, 음수 = 꼬리 아님), u = 꼬리 위쪽 정도.
// 자리는 꾸미기 줄무늬(cat2CosStripe 의 cosStripe)와 같음 → 꾸미기를 입으면 같은 자리가 진하고 또렷한 적갈색 띠로 바뀜
vec3 cat2Band(vec3 c, float t, float u) {
  if (t < 0.0) return c;
  float x = t * 4.2 - 0.55 + u * 0.16;
  float b = 1.0 - smoothstep(0.13, 0.34, abs(fract(x) - 0.5)); // 넓고 부드러운 띠(꾸미기는 좁고 또렷)
  b *= smoothstep(0.1, 0.24, t) * (1.0 - smoothstep(0.84, 0.94, t));
  return c * mix(vec3(1.0), mix(vec3(0.84, 0.69, 0.6), vec3(0.8), cat2OrK), b * 0.85);
}
// 따뜻한 속빛(피부 밑 빛 흉내): 빛을 덜 받은 곳일수록 털 색 × 따뜻한 색을 조금 더함 → 크림이 그늘에서 회색으로 죽지 않음.
// 밝게 받은 곳은 거의 그대로(밝은 장면에서 하얗게 날아가지 않게). o = 빛 계산 끝난 색, d = 털 색
vec3 cat2Warm(vec3 o, vec3 d) {
  vec3 lw = vec3(0.2126, 0.7152, 0.0722);
  float lit = dot(o, lw) / max(dot(d, lw), 1e-3);
  float shade = 1.0 - smoothstep(0.3, 1.0, lit);
  return o + d * mix(vec3(1.0, 0.6, 0.4), vec3(0.8), cat2OrK) * (0.03 + 0.2 * shade);
}
// 눈 하나(e = 가운데 xyz, 반지름 w). 돌려줌: x = 눈 둘레 안(0~1, 앞쪽만, 시선이 옮겨 갈 자리까지), y = 눈 좌표 d.y(반지름 1 기준), z = d.x
vec3 cat2Eye(vec3 p, vec4 e) {
  vec2 d = (p.xy - e.xy) / e.w;
  float front = step(e.z - 0.07, p.z);
  return vec3(front * (1.0 - step(2.4, length(d))), d.y, d.x);
}`;

const EYE_DRAW = `
void cat2EyeDraw(inout vec3 c, vec4 e) {
  vec3 q = cat2Eye(vBind, e);
  if (q.x < 0.5) return;
  c = mix(c, uSkin, 1.0 - smoothstep(1.15, 1.45, length(q.zy))); // 텍스처의 눈(작아서 계단진 점)은 지우고
  vec2 p = (vec2(q.z, q.y) - uEyeO.xy) / uEyeO.z; // 시선만큼 옮기고 크기만큼 키움
  float r = length(p), aa = fwidth(r) * 1.2 + 1e-4;
  float inw = -sign(e.x) * p.x; // 코 쪽(+)
  if (uShape > 1.5) { // 빙글(어지러움): 돌아가는 소용돌이
    float ang = fract((atan(p.y, p.x) + uTime * 7.0) / 6.2832);
    float f = r / 0.3 - ang, dd = abs(f - floor(f + 0.5)) * 0.3;
    c = mix(c, uEyeCol, (1.0 - smoothstep(0.075 - aa, 0.075 + aa, dd)) * (1.0 - smoothstep(0.95, 1.05, r)) * step(0.08, r));
    return;
  }
  if (uShape > 0.5) { // >< : 코 쪽이 뾰족
    float d = abs(abs(p.y) - 0.62 * (0.7 - inw));
    c = mix(c, uEyeCol, (1.0 - smoothstep(0.16 - aa, 0.16 + aa, d)) * step(-0.85, inw) * step(inw, 0.78));
    return;
  }
  float yl = 1.05 - 2.25 * uBlink - uEyeO.w * 0.9 * inw; // 눈꺼풀: 위에서 덮음, 기울기(화 = 코 쪽이 낮음, 슬픔 = 코 쪽이 높음)
  float open = (1.0 - smoothstep(0.9 - aa, 0.9 + aa, r)) * (1.0 - smoothstep(yl - aa, yl + aa, p.y));
  c = mix(c, uEyeCol, open);
  // 다 감으면 가는 선: 보통은 살짝 ‿, 기쁠 땐 ^
  float y0 = mix(-0.12 + 0.22 * p.x * p.x, 0.12 - 0.7 * abs(p.x), uSmile);
  float line = smoothstep(0.75, 0.95, uBlink) * (1.0 - smoothstep(0.17 - aa, 0.17 + aa, abs(p.y - y0))) * (1.0 - smoothstep(1.1, 1.25, abs(p.x)));
  c = mix(c, uEyeCol, line);
}`;

const teamU = () => ({ value: 0 });
const graySat = () => ({ value: RULES.cat2Anim.graySat as number });
const grayVal = () => ({ value: RULES.cat2Anim.grayVal as number });

export interface Cat2NearMat {
  mat: THREE.Material;
  /** 0 뜬 눈 ~ 1 감은 눈 */
  blink: { value: number };
  /** 0 보통 감은 눈(가는 선) ~ 1 기쁜 눈(^ 모양) */
  smile: { value: number };
  /** 0 주황 팀(그대로) / 1 파랑 팀(주황 털 → 회색) */
  rival: { value: number };
  /** 눈: x·y 시선(눈 반지름 비율), z 크기 배율, w 눈꺼풀 기울기(+ 화 / - 슬픔) */
  eye: { value: THREE.Vector4 };
  /** 눈 모양 0 점 · 1 >< · 2 빙글(어지러움) */
  shape: { value: number };
  time: { value: number };
  /** 0~1 하얗게(보호 깜빡임) */
  flash: { value: number };
}

/** 가까이 단계 재질(사람마다 하나: 눈 값이 따로라서. 셰이더 프로그램은 모두 같음) */
export function cat2NearMaterial(a: Cat2Assets): Cat2NearMat {
  const blink = { value: 0 }, smile = { value: 0 }, rival = teamU(), eye = { value: new THREE.Vector4(0, 0, 1, 0) };
  const shape = { value: 0 }, time = { value: 0 }, flash = { value: 0 };
  const u = {
    uBlink: blink, uSmile: smile, uRival: rival, uEyeO: eye, uShape: shape, uTime: time, uFlash: flash,
    uGS: graySat(), uGV: grayVal(), uAmb: getKit().amb,
    uEyeL: { value: a.eyes[0] }, uEyeR: { value: a.eyes[1] }, uSkin: { value: a.skin }, uEyeCol: { value: EYE_COL },
  };
  const lm = new THREE.MeshLambertMaterial({ map: a.map });
  lm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBind; attribute float aT; attribute float aU; varying float vT; varying float vU;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position; vT = aT; vU = aU;'); // 뼈 움직이기 전 자리(눈 자리 재기) · 꼬리 띠 자리(cat2CosStripe.tailAttrs)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uBlink, uSmile, uRival, uGS, uGV, uAmb, uShape, uTime, uFlash; uniform vec4 uEyeL, uEyeR, uEyeO; uniform vec3 uSkin, uEyeCol;
varying vec3 vBind; varying float vT; varying float vU;${TEAM_GLSL}${EYE_DRAW}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
diffuseColor.rgb = cat2Team(diffuseColor.rgb, uRival, uGS, uGV);
diffuseColor.rgb = cat2Band(diffuseColor.rgb, vT, vU);
cat2EyeDraw(diffuseColor.rgb, uEyeL); cat2EyeDraw(diffuseColor.rgb, uEyeR);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.98, 0.92), uFlash);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${CAVE_LIFT}\ntotalEmissiveRadiance += diffuseColor.rgb * uFlash * 0.6;`)
      .replace('#include <opaque_fragment>', 'outgoingLight = cat2Warm(outgoingLight, diffuseColor.rgb);\n#include <opaque_fragment>');
  };
  lm.customProgramCacheKey = () => 'cat2-near-v4';
  return { mat: soften(lm, { wrap: 0.65, rim: 0.2, pastel: 0 }), blink, smile, rival, eye, shape, time, flash };
}

/** 중간·멀리 단계 재질(인스턴싱, lod.ts 의 iA·iB·iHat 을 읽음).
 *  cat2 의 lodPose 뜻: leg = 좌우 기울기(뒤뚱), a0 = 꼬리 크기(0.18 뭉툭 ~ 1, 넘으면 부풂), a1 = 꼬리 옆 휨, y = 뜬 높이(m, 모델 배율 U 포함)
 *   / gx = 앞으로 기울기, gy = 찌그러짐(키 배율 - 1), z0 = 하얗게(보호 깜빡임), z1 = 꼬리 들림
 *  iHat = tint() 가 바꾼 팀 값: (회색 채도, 회색 밝기, 파랑 팀이면 1) */
export function cat2LodMaterial(a: Cat2Assets, scale: number) {
  const u = {
    uAmb: getKit().amb, uEyeCol: { value: EYE_COL },
    uEyeL: { value: a.eyes[0].clone().multiplyScalar(scale) }, uEyeR: { value: a.eyes[1].clone().multiplyScalar(scale) },
    uTailRoot: { value: a.tailRoot.clone().multiplyScalar(scale) },
  };
  const lm = new THREE.MeshLambertMaterial({ vertexColors: true });
  lm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 iA; attribute vec4 iB; attribute vec3 iHat; attribute float aTail; uniform vec3 uTailRoot;\nvarying vec3 vHatC; varying vec3 vBind; varying float vFlash; varying float vTailP;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvHatC = iHat; vFlash = iB.z; vTailP = aTail;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
float cl = cos(iB.x), sl = sin(iB.x), cr = cos(iA.x), sr = sin(iA.x);
mat3 RL = mat3(1., 0., 0., 0., cl, sl, 0., -sl, cl); // 앞으로 기울기(x 축)
mat3 RR = mat3(cr, sr, 0., -sr, cr, 0., 0., 0., 1.); // 좌우 기울기(z 축)
float ta = aTail * iA.z, tc = cos(ta), ts = sin(ta);
objectNormal = RR * RL * objectNormal;`)
      .replace('#include <begin_vertex>', `float sy = max(0.55, 1.0 + iB.y), sx = inversesqrt(sy);
vBind = position;
vec3 pp = position;
if (aTail > 0.0) { // 꼬리: 뿌리 기준으로 접기(뭉툭)·옆 휨·들림
  vec3 d = pp - uTailRoot;
  d = vec3(tc * d.x + ts * d.z, d.y + iB.w * aTail * length(d.xz), -ts * d.x + tc * d.z);
  pp = uTailRoot + d * mix(1.0, iA.y, smoothstep(0.0, 0.2, aTail));
}
vec3 transformed = RR * RL * (pp * vec3(sx, sy, sx)); transformed.y += iA.w;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uAmb; uniform vec4 uEyeL, uEyeR; uniform vec3 uEyeCol;
varying vec3 vHatC; varying vec3 vBind; varying float vFlash; varying float vTailP;${TEAM_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb = cat2Team(diffuseColor.rgb, vHatC.z, vHatC.x, vHatC.y);
diffuseColor.rgb = cat2Band(diffuseColor.rgb, vTailP > 0.0 ? vTailP : -1.0, 0.0);
float eye = max(step(0.5, cat2Eye(vBind, uEyeL).x) * step(length((vBind.xy - uEyeL.xy) / uEyeL.w), 1.0),
                step(0.5, cat2Eye(vBind, uEyeR).x) * step(length((vBind.xy - uEyeR.xy) / uEyeR.w), 1.0));
diffuseColor.rgb = mix(diffuseColor.rgb, uEyeCol, eye);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.98, 0.92), vFlash);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${CAVE_LIFT}`)
      .replace('#include <opaque_fragment>', 'outgoingLight = cat2Warm(outgoingLight, diffuseColor.rgb);\n#include <opaque_fragment>');
  };
  lm.customProgramCacheKey = () => 'cat2-lod-v3';
  return soften(lm, { wrap: 0.65, rim: 0.2, pastel: 0 });
}

/** 황금 꼬리 반짝임 시계(초). cat2Tails 가 매 프레임 올린다 */
export const tailClock = { value: 0 };
/**
 * 황금 꼬리(iKind 2) 겉: 뿌리 짙은 호박색 → 끝 옅은 금(꼬리 길이 = 모델 로컬 -z, 0.41) · 금속처럼 어두운 바탕 + 가짜 하늘 반사(반사 방향 위쪽이 밝음)
 * · 가장자리 빛(프레넬) · 꼬리를 따라 지나가는 반짝 띠(꼬리마다 때가 다름). 텍스처·환경 지도 없이 셰이더 몇 줄(싸다)
 */
const GOLD_GLSL = `
vec3 goldBase(float t) {
  vec3 g = mix(vec3(0.5, 0.14, 0.0), vec3(1.0, 0.46, 0.02), smoothstep(0.0, 0.5, t));
  return mix(g, vec3(1.0, 0.74, 0.2), smoothstep(0.65, 1.0, t));
}
vec3 goldShine(vec3 n, vec3 v, float t, float ph, float time) {
  float ndv = clamp(dot(n, v), 0.0, 1.0), fres = pow(1.0 - ndv, 2.5);
  vec3 r = reflect(-v, n);
  float sky = smoothstep(-0.2, 0.9, r.y);
  float hot = pow(max(dot(r, normalize(vec3(-0.35, 0.75, 0.55))), 0.0), 10.0) + 0.6 * pow(max(dot(r, normalize(vec3(0.6, 0.2, 0.75))), 0.0), 16.0); // 하늘 쪽 큰 반사 + 옆 작은 반사
  float sweep = fract(time * 0.45 + ph) * 1.6 - 0.3;
  float glint = exp(-pow((t - sweep) * 9.0, 2.0));
  return goldBase(t) * (0.3 + 0.6 * sky) + hot * vec3(1.0, 0.93, 0.72) * 1.5 + fres * vec3(1.0, 0.66, 0.16) * 0.55 + glint * vec3(1.0, 0.9, 0.6) * (0.8 + fres);
}`;

/** 떼어 낸 꼬리 재질(cat2Tails.ts 인스턴싱): iKind 0 주황 · 1 회색(파랑 팀 꼬리) · 2 황금(금속 빛·반짝 띠, GOLD_GLSL) */
export function cat2TailMaterial() {
  const u = { uAmb: getKit().amb, uGS: graySat(), uGV: grayVal(), uTime: tailClock };
  const lm = new THREE.MeshLambertMaterial({ vertexColors: true });
  lm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float iKind; varying float vKind; varying float vTailT; varying float vPh;')
      .replace('#include <color_vertex>', `#include <color_vertex>
vKind = iKind; vTailT = clamp(-position.z / 0.41, 0.0, 1.0);
#ifdef USE_INSTANCING
vPh = fract(instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.17);
#else
vPh = 0.0;
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uAmb, uGS, uGV, uTime; varying float vKind; varying float vTailT; varying float vPh;${TEAM_GLSL}${GOLD_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float gold = step(1.5, vKind);
diffuseColor.rgb = cat2Team(diffuseColor.rgb, step(0.5, vKind) * (1.0 - gold), uGS, uGV);
diffuseColor.rgb = cat2Band(diffuseColor.rgb, vTailT - gold * 2.0, 0.0);
diffuseColor.rgb = mix(diffuseColor.rgb, goldBase(vTailT) * 0.7, gold); // 금속: 바탕은 어둡게(짙은 호박 → 금), 빛은 아래 반사로
float band = smoothstep(0.04, 0.07, vTailT) * (1.0 - smoothstep(0.2, 0.23, vTailT)) * (1.0 - gold); // 뿌리 쪽 팀 색 띠(누구 꼬리인지 한눈에: 주황 · 파랑, 화면 꼬리 그림과 같은 색)
diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.871, 0.254, 0.045), vec3(0.144, 0.266, 0.497), step(0.5, vKind)), band);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
${CAVE_LIFT}
if (gold > 0.5) totalEmissiveRadiance += goldShine(normal, normalize(vViewPosition), vTailT, vPh, uTime);`)
      .replace('#include <opaque_fragment>', 'if (gold < 0.5) outgoingLight = cat2Warm(outgoingLight, diffuseColor.rgb);\n#include <opaque_fragment>');
  };
  lm.customProgramCacheKey = () => 'cat2-tail-v3';
  return soften(lm, { wrap: 0.65, rim: 0.25, pastel: 0 });
}

/** 팀 색(16진) → 인스턴스 값 (회색 채도, 회색 밝기, 파랑 팀이면 1) */
export function cat2TeamTint(c: THREE.Color) {
  const rival = c.getHex() === RULES.duel.teamHat[1] ? 1 : 0;
  c.setRGB(RULES.cat2Anim.graySat, RULES.cat2Anim.grayVal, rival, THREE.LinearSRGBColorSpace);
}

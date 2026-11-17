// 새 광부 고양이(cat2) 재질: 가까이(텍스처 + 뼈) / 중간·멀리(꼭짓점 색 + 인스턴싱). 음영은 말랑이와 같은 부드러운 램버트(src/world/soft.ts).
// 팀 색: 텍스처를 두 장 만들지 않고, 셰이더가 주황 털(채도 높은 주황 색조)만 골라 회색으로 바꾼다(파랑 팀). 크림색은 채도가 낮아 그대로.
//   냥님 회색 팀 규칙(rules.duel.rivalCoat*: 채도 0.35)을 그대로 쓰면 작은 몸에선 갈색으로 보여, 더 차가운 회색(rules.cat2Anim.graySat·grayVal)을 쓴다.
// 눈: 텍스처의 작은 점(1024 에선 계단짐)은 살색으로 지우고 셰이더가 또렷한 동그라미로 다시 그린다. 가까이는 눈꺼풀(위에서 덮음 → 다 감으면 가는 선, 기쁠 땐 ^)까지.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { soften } from '../world/soft';
import { getKit } from './parts/kit';
import { CAVE_LIFT } from './blob';
import type { Cat2Assets } from './cat2Load';

const EYE_COL = new THREE.Color().setRGB(0.2, 0.13, 0.11, THREE.SRGBColorSpace);

/** 주황 털만 회색으로(c = 선형 색). k = 0 이면 그대로. 크림색(채도 ≈0.25)은 안 건드리고 진한 눈(밝기 낮음)도 뺀다 */
const TEAM_GLSL = `
vec3 cat2Team(vec3 c, float k, float gs, float gv) {
  vec3 s = pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
  float mx = max(s.r, max(s.g, s.b)), mn = min(s.r, min(s.g, s.b));
  float sat = (mx - mn) / max(mx, 1e-3);
  float orange = smoothstep(0.33, 0.52, sat) * smoothstep(0.3, 0.5, mx) * step(s.b, s.g + 0.02) * step(s.g, s.r + 0.02);
  float l = dot(s, vec3(0.3, 0.59, 0.11));
  vec3 g = mix(vec3(l), s, gs) * gv;
  return pow(mix(s, g, orange * k), vec3(2.2)) * 1.12; // 텍스처에 구워진 그늘 위에 게임 빛이 또 얹혀 칙칙해지는 만큼 살짝 밝힘
}
// 눈 하나(e = 가운데 xyz, 반지름 w). 돌려줌: x = 눈 안(0~1, 앞쪽만), y = 눈 좌표 d.y(반지름 1 기준), z = d.x
vec3 cat2Eye(vec3 p, vec4 e) {
  vec2 d = (p.xy - e.xy) / e.w;
  float front = step(e.z - 0.07, p.z);
  return vec3(front * (1.0 - step(1.45, length(d))), d.y, d.x);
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
}

/** 가까이 단계 재질(사람마다 하나: 깜빡임 값이 따로라서. 셰이더 프로그램은 모두 같음) */
export function cat2NearMaterial(a: Cat2Assets): Cat2NearMat {
  const blink = { value: 0 }, smile = { value: 0 }, rival = teamU();
  const u = {
    uBlink: blink, uSmile: smile, uRival: rival, uGS: graySat(), uGV: grayVal(), uAmb: getKit().amb,
    uEyeL: { value: a.eyes[0] }, uEyeR: { value: a.eyes[1] }, uSkin: { value: a.skin }, uEyeCol: { value: EYE_COL },
  };
  const lm = new THREE.MeshLambertMaterial({ map: a.map });
  lm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;'); // 뼈 움직이기 전 자리(눈 자리 재기)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uBlink, uSmile, uRival, uGS, uGV, uAmb; uniform vec4 uEyeL, uEyeR; uniform vec3 uSkin, uEyeCol;
varying vec3 vBind;${TEAM_GLSL}
void cat2EyeDraw(inout vec3 c, vec4 e) {
  vec3 q = cat2Eye(vBind, e);
  if (q.x < 0.5) return;
  float r = length(q.zy), aa = fwidth(r) * 1.2 + 1e-4;
  c = mix(c, uSkin, 1.0 - smoothstep(1.15, 1.45, r)); // 텍스처의 눈(작아서 계단진 점)은 지우고
  float yl = 1.05 - 2.25 * uBlink; // 눈꺼풀: 위에서 아래로 덮음
  float open = (1.0 - smoothstep(0.9 - aa, 0.9 + aa, r)) * (1.0 - smoothstep(yl - aa, yl + aa, q.y));
  c = mix(c, uEyeCol, open); // 또렷한 동그라미로 다시 그림
  // 다 감으면 가는 선: 보통은 살짝 ‿, 기쁠 땐 ^
  float y0 = mix(-0.12 + 0.22 * q.z * q.z, 0.12 - 0.7 * abs(q.z), uSmile);
  float line = smoothstep(0.75, 0.95, uBlink) * (1.0 - smoothstep(0.17 - aa, 0.17 + aa, abs(q.y - y0))) * (1.0 - smoothstep(1.1, 1.25, abs(q.z)));
  c = mix(c, uEyeCol, line);
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
diffuseColor.rgb = cat2Team(diffuseColor.rgb, uRival, uGS, uGV);
cat2EyeDraw(diffuseColor.rgb, uEyeL); cat2EyeDraw(diffuseColor.rgb, uEyeR);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${CAVE_LIFT}`);
  };
  lm.customProgramCacheKey = () => 'cat2-near-v2';
  return { mat: soften(lm, { wrap: 0.65, rim: 0.2, pastel: 0 }), blink, smile, rival };
}

/** 중간·멀리 단계 재질(인스턴싱, lod.ts 의 iA·iB·iHat 을 읽음).
 *  cat2 의 lodPose 뜻: leg = 좌우 기울기(뒤뚱), y = 뜬 높이(m, 모델 배율 U 포함), gx = 앞으로 기울기, gy = 찌그러짐(키 배율 - 1)
 *  iHat = tint() 가 바꾼 팀 값: (회색 채도, 회색 밝기, 파랑 팀이면 1) */
export function cat2LodMaterial(a: Cat2Assets, scale: number) {
  const u = {
    uAmb: getKit().amb, uEyeCol: { value: EYE_COL },
    uEyeL: { value: a.eyes[0].clone().multiplyScalar(scale) }, uEyeR: { value: a.eyes[1].clone().multiplyScalar(scale) },
  };
  const lm = new THREE.MeshLambertMaterial({ vertexColors: true });
  lm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 iA; attribute vec4 iB; attribute vec3 iHat;\nvarying vec3 vHatC; varying vec3 vBind;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvHatC = iHat;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
float cl = cos(iB.x), sl = sin(iB.x), cr = cos(iA.x), sr = sin(iA.x);
mat3 RL = mat3(1., 0., 0., 0., cl, sl, 0., -sl, cl); // 앞으로 기울기(x 축)
mat3 RR = mat3(cr, sr, 0., -sr, cr, 0., 0., 0., 1.); // 좌우 기울기(z 축)
objectNormal = RR * RL * objectNormal;`)
      .replace('#include <begin_vertex>', `float sy = max(0.6, 1.0 + iB.y), sx = inversesqrt(sy);
vBind = position;
vec3 transformed = RR * RL * (position * vec3(sx, sy, sx)); transformed.y += iA.w;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uAmb; uniform vec4 uEyeL, uEyeR; uniform vec3 uEyeCol;
varying vec3 vHatC; varying vec3 vBind;${TEAM_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb = cat2Team(diffuseColor.rgb, vHatC.z, vHatC.x, vHatC.y);
float eye = max(step(0.5, cat2Eye(vBind, uEyeL).x) * step(length((vBind.xy - uEyeL.xy) / uEyeL.w), 1.0),
                step(0.5, cat2Eye(vBind, uEyeR).x) * step(length((vBind.xy - uEyeR.xy) / uEyeR.w), 1.0));
diffuseColor.rgb = mix(diffuseColor.rgb, uEyeCol, eye);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${CAVE_LIFT}`);
  };
  lm.customProgramCacheKey = () => 'cat2-lod-v1';
  return soften(lm, { wrap: 0.65, rim: 0.2, pastel: 0 });
}

/** 팀 색(16진) → 인스턴스 값 (회색 채도, 회색 밝기, 파랑 팀이면 1) */
export function cat2TeamTint(c: THREE.Color) {
  const rival = c.getHex() === RULES.duel.teamHat[1] ? 1 : 0;
  c.setRGB(RULES.cat2Anim.graySat, RULES.cat2Anim.grayVal, rival, THREE.LinearSRGBColorSpace);
}

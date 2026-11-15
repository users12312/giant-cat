// 옛 꼬마 광부(사람)의 중간·먼 거리 모양(lod.ts 의 LodLook): 단순 광부 도형 + 다리·팔·곡괭이를 흔드는 인스턴싱 재질.
// ?miner=old 일 때만 내려받는다(src/miner/avatar.ts). 기본 말랑이는 src/miner/blobLod.ts.
import * as THREE from 'three';
import { getKit, MC, PICK_HEAD, bindPos, B } from './kit';
import { buildMinerMid, buildMinerFar } from './lodShape';
import type { LodLook } from '../lod';

/** 단순 광부 재질: 진짜 광부 재질과 같은 색 규칙 + 다리·팔·곡괭이 흔들기(꼭짓점 부위 번호 aPart) */
function lodMaterial() {
  const k = getKit(), P = bindPos();
  const u = {
    uLeg0: { value: P[B.leg0] }, uLeg1: { value: P[B.leg1] }, uArm0: { value: P[B.arm0] }, uArm1: { value: P[B.arm1] }, uGrip: { value: P[B.grip] },
    uPick: { value: new THREE.Color(PICK_HEAD[0]) }, uHair: { value: new THREE.Color(MC.hair) }, uLamp: k.lamp, uAmb: k.amb,
  };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aKind; attribute float aPart; attribute vec4 iA; attribute vec4 iB; attribute vec3 iHat;
uniform vec3 uLeg0; uniform vec3 uLeg1; uniform vec3 uArm0; uniform vec3 uArm1; uniform vec3 uGrip;
varying float vKind; varying vec3 vHatC;
mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0., 0.,c,s, 0.,-s,c);}
mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s, 0.,1.,0., s,0.,c);}
mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0., -s,c,0., 0.,0.,1.);}`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvKind = aKind; vHatC = iHat;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
vec3 lp = position;
if (aPart > 0.5) {
  if (aPart < 2.5) { vec3 pv = aPart < 1.5 ? uLeg0 : uLeg1; mat3 R = rx(aPart < 1.5 ? iA.x : -iA.x); lp = R * (lp - pv) + pv; objectNormal = R * objectNormal; }
  else if (aPart < 3.5) { mat3 R = rx(iA.y) * rz(iB.z); lp = R * (lp - uArm0) + uArm0; objectNormal = R * objectNormal; }
  else {
    if (aPart > 4.5) { mat3 G = rx(iB.x) * ry(iB.y); lp = G * (lp - uGrip) + uGrip; objectNormal = G * objectNormal; }
    mat3 R = rx(iA.z) * rz(iB.w); lp = R * (lp - uArm1) + uArm1; objectNormal = R * objectNormal;
  }
}
lp.y += iA.w;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = lp;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uPick;\nuniform vec3 uHair;\nuniform vec3 uLamp;\nuniform float uAmb;\nvarying float vKind;\nvarying vec3 vHatC;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vKind > 0.5 && vKind < 1.5) diffuseColor.rgb *= vHatC;\nelse if (vKind > 2.5 && vKind < 3.5) diffuseColor.rgb *= uHair;\nelse if (vKind > 4.5) diffuseColor.rgb *= uPick;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uAmb;\nif (vKind > 1.5 && vKind < 2.5) totalEmissiveRadiance += uLamp;');
  };
  m.customProgramCacheKey = () => 'miner-lod-v1';
  return m;
}

export function oldLodLook(): LodLook {
  const k = getKit();
  return {
    mid: buildMinerMid(), far: buildMinerFar(), mat: lodMaterial(),
    shadowGeo: k.geo.shadow, shadowMat: k.mat.shadow,
    // 진짜 광부 안의 그림자와 같은 크기(광부 root 기준, lodPose.y = 통통 높이)
    shadow: (y, s) => { s[0] = 0.105 * (1 - y * 3); s[1] = 0.09 * (1 - y * 3); },
  };
}

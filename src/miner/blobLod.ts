// 말랑이 중간·먼 거리 모양(lod.ts 의 LodLook): 뼈 없는 단순 말랑이(중간 ≈ 270 · 멀리 ≈ 140 삼각형, blobShape buildBlobLod)를 인스턴싱으로 한꺼번에 그린다.
// 팀 색은 사람마다 인스턴스 속성 iHat 으로(가까운 말랑이와 같은 털빛 furColor). 멀수록 얼룩을 넓혀 몇 픽셀이어도 팀 색이 보인다.
// 동작은 lodPose 의 y(통통 뜀)와 발 각도(좌우 뒤뚱)만 따라 한다. 그림자는 가까운 말랑이 안의 동그라미와 같은 재질·크기.
import * as THREE from 'three';
import { buildBlobLod } from './blobShape';
import { U, CAVE_LIFT, shadowMaterial, furColor } from './blob';
import { getKit } from './parts/kit';
import { soften } from '../world/soft';
import type { LodLook } from './lod';

function lodMaterial() {
  const uAmb = getKit().amb;
  const lm = new THREE.MeshLambertMaterial({ vertexColors: true });
  lm.onBeforeCompile = (sh) => {
    sh.uniforms.uAmb = uAmb;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 aTeam; attribute vec4 iA; attribute vec3 iHat;
varying vec2 vTeam; varying vec3 vHatC;`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvTeam = aTeam; vHatC = iHat;')
      // 뒤뚱: 발 각도만큼 몸을 좌우로 살짝 기울임(발바닥 기준) + 통통 뜀
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
float rl = iA.x * 0.25, cr = cos(rl), sr = sin(rl);
mat3 R = mat3(cr, sr, 0., -sr, cr, 0., 0., 0., 1.);
objectNormal = R * objectNormal;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = R * position; transformed.y += iA.w;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uAmb;\nvarying vec2 vTeam;\nvarying vec3 vHatC;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vHatC * vTeam.y, vTeam.x);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${CAVE_LIFT}`);
  };
  lm.customProgramCacheKey = () => 'blob-lod-v1';
  return soften(lm, { wrap: 0.65, rim: 0.2, pastel: 0 }); // 가까운 말랑이와 같은 음영(결은 멀어서 뺌)
}

export function blobLodLook(): LodLook {
  const mid = buildBlobLod(false).scale(U, U, U), far = buildBlobLod(true).scale(U, U, U);
  mid.computeBoundingSphere(); far.computeBoundingSphere();
  return {
    mid, far, mat: lodMaterial(),
    shadowGeo: new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), shadowMat: shadowMaterial(),
    // blob.ts update 의 그림자와 같은 식(y = lodPose.y = 뜬 높이 × U)
    shadow: (y, s) => { const k = 1 - (y / U) * 0.9; s[0] = 0.33 * U * k; s[1] = 0.29 * U * k; },
    tint: (c) => { c.copy(furColor(c.getHex())); },
  };
}

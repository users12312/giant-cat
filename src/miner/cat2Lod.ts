// 새 광부 고양이(cat2) 중간·먼 거리 모양(lod.ts 의 LodLook): 뼈 없는 한 덩어리(중간 500 · 멀리 150 삼각형, 꼭짓점 색)를 인스턴싱으로 한꺼번에 그린다.
// 동작은 lodPose 의 뜀·기울기·뒤뚱·찌그러짐 + 꼬리(크기·옆 휨·들림)·보호 깜빡임을 따라 한다(cat2Mat.ts cat2LodMaterial). 팀 색은 인스턴스마다 iHat.
// 든 꼬리는 단계와 상관없이 cat2Tails.ts 가 한 번에(extra). 그림자는 가까운 고양이 안의 동그라미와 같은 재질·크기.
import * as THREE from 'three';
import { U, shadowMaterial } from './blob';
import type { LodLook } from './lod';
import { cat2Assets } from './cat2Load';
import { cat2LodMaterial, cat2TeamTint } from './cat2Mat';
import { createCat2Tails } from './cat2Tails';

/** loadCat2() 가 끝난 뒤에만 */
export function cat2LodLook(): LodLook {
  const a = cat2Assets();
  const mid = a.mid.clone().scale(U, U, U), far = a.far.clone().scale(U, U, U);
  mid.computeBoundingSphere(); far.computeBoundingSphere();
  return {
    mid, far, mat: cat2LodMaterial(a, U),
    shadowGeo: new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), shadowMat: shadowMaterial(),
    // cat2.ts update 의 그림자와 같은 식(y = lodPose.y = 뜬 높이 × U)
    shadow: (y, s) => { const k = 1 - Math.max(0, y / U) * 0.9; s[0] = 0.33 * U * k; s[1] = 0.3 * U * k; },
    tint: cat2TeamTint,
    extra: createCat2Tails,
  };
}

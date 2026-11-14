// 마을 몸체의 '굽기' 효과: 정점 색에 가짜 그늘(AO)과 채도를 미리 넣는다. 그리기 비용 0.
import * as THREE from 'three';
import { SOFT } from '../soft';

const _c = new THREE.Color(), _h = { h: 0, s: 0, l: 0 };

/** 바닥에 닿는 아랫부분 어둡게 · 아래를 보는 면(처마 밑) 어둡게 · 채도 조금 올림 */
export function bakeLook(geo: THREE.BufferGeometry, sat = 1.18) {
  if (SOFT) sat = 1 + (sat - 1) * 0.3; // ?soft=1: 채도는 거의 그대로(셰이더가 파스텔로), 그늘도 옅게
  const pos = geo.attributes.position, nor = geo.attributes.normal, col = geo.attributes.color;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), ny = nor.getY(i);
    // 키 0~0.55m 에서 점점 밝아짐(벽 밑동·소품 밑 그늘). 윗면(ny>0.7)은 덜 어둡게
    const low = THREE.MathUtils.smoothstep(y, 0.0, 0.55);
    let f = (SOFT ? 0.8 : 0.68) + (SOFT ? 0.2 : 0.32) * low;
    if (ny > 0.7) f = 1 - (1 - f) * 0.3;
    if (ny < -0.5) f *= SOFT ? 0.82 : 0.72; // 처마·차양 밑
    _c.setRGB(col.getX(i), col.getY(i), col.getZ(i), THREE.LinearSRGBColorSpace);
    _c.getHSL(_h, THREE.LinearSRGBColorSpace);
    _c.setHSL(_h.h, Math.min(1, _h.s * sat), _h.l * f, THREE.LinearSRGBColorSpace);
    col.setXYZ(i, _c.r, _c.g, _c.b);
  }
  col.needsUpdate = true;
}

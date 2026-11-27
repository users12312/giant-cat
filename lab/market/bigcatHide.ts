// 빅캣 동안 볼 수 없는 구운 면 빼기(lab/market/bigcat.ts 가 부름): 빅캣 카메라는 시장 안·철골 밑(높이 상한 camera.maxY)에만 있음 →
//  카메라가 머무는 상자(rules bigCat.cull.box) 어느 점에서 봐도 뒷면인 삼각형(지붕 윗면·보 윗면·점포 덩어리 윗면 등)은 한쪽 면만 그리는 재질이라 원래도 안 보임.
//  그 삼각형을 뺀 색인으로 바꿔 끼워 그리는 삼각형 수를 줄임(보이는 모습은 그대로) · 끝 장면(지붕 위로 오름) 전에 되돌림.
//  판정: 면의 평면에서 상자 꼭짓점 8개가 모두 뒤쪽(법선과 반대)이면 상자 안 어디서도 앞면이 아님.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import type { Market } from './marketWorld';
import { fitBounds } from './bigcatScene';

const C = RULES.bigCat.cull;

export function createBackHide(market: Market) {
  const undo: (() => void)[] = [];
  let cut = 0;
  const [x0, x1, y0, y1, z0, z1] = C.box;
  const corners = [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => new THREE.Vector3(x, y, z))));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();

  /** 상자 어디서도 앞면이 아닌가(법선 n, 면 위 점 p) */
  const hidden = (p: THREE.Vector3) => { for (const k of corners) if (e.subVectors(k, p).dot(n) > 1e-6) return false; return true; };

  return {
    /** 빅캣이 자리 잡은 뒤(카메라가 상자 안) 한 번 */
    arm() {
      if (undo.length) return;
      cut = 0;
      market.group.updateMatrixWorld(true);
      market.group.traverse((ob) => {
        const m = ob as THREE.Mesh;
        if (!m.isMesh || !m.visible || !m.geometry.index || m.renderOrder !== 0 || m.name === 'sky') return;
        const mat = m.material as THREE.Material;
        if (Array.isArray(mat) || mat.side !== THREE.FrontSide || mat.transparent) return; // 양면·반투명은 그대로
        const g = m.geometry, idx = g.index!, pa = g.getAttribute('position'), M = m.matrixWorld, flip = M.determinant() < 0;
        const keep: number[] = [];
        let k = 0;
        for (let t = 0; t < idx.count; t += 3) {
          const ia = idx.getX(t), ib = idx.getX(t + 1), ic = idx.getX(t + 2);
          if (ia === ib && ib === ic) { k++; continue; } // 이미 접힌 것(부서짐·철골 녹이기가 옮겨 감)
          a.fromBufferAttribute(pa, ia).applyMatrix4(M); b.fromBufferAttribute(pa, ib).applyMatrix4(M); c.fromBufferAttribute(pa, ic).applyMatrix4(M);
          n.subVectors(b, a).cross(e.subVectors(c, a));
          if (flip) n.negate();
          if (hidden(a)) { k++; continue; }
          keep.push(ia, ib, ic);
        }
        if (!k) return;
        const vis = m.visible, big = idx.count > 65535 || pa.count > 65535;
        g.setIndex(keep.length ? new THREE.BufferAttribute(big ? new Uint32Array(keep) : new Uint16Array(keep), 1) : null);
        if (!keep.length) m.visible = false;
        cut += idx.count / 3 - keep.length / 3;
        const fit = fitBounds(g, keep); // 남은 면만 감싸는 둘레(화면 밖이면 그리기 호출도 빠짐)
        undo.push(() => { g.setIndex(idx); fit(); m.visible = vis; });
      });
    },
    /** 되돌림(끝 장면 시작 전 · [한 판 더]) — 바꿔 끼운 차례 거꾸로 */
    reset() { for (const u of undo.splice(0).reverse()) u(); },
    get on() { return undo.length > 0; },
    /** 시험용: 뺀 삼각형 수(접혀 있던 것 포함) */
    count: () => Math.round(cut),
  };
}

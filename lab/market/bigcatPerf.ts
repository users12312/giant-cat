// 빅캣 성능 재기(시험 손잡이 window.__bigcat.perf() — tools/bigcat-test.mjs 가 끝에 찍음): 그린 뒤 화면마다(marketBoot 가 measure 를 부름)
//  단계(grow·rage·run = 빅캣 · end = 천창 솟기 · win = 이김 엔딩 폴짝부터 꿈·카드까지)마다 가장 많은 삼각형·그리기 ·
//  world = 그 화면 삼각형 − 그 화면에 그려진 고양이 삼각형(예산: 세상 5만, 고양이는 따로 최대 5.2만) · cat = 고양이 삼각형.
//  세상이 가장 많았던 화면의 덩어리별 삼각형·그린 물체 수(worst.parts)도 남김 — 무엇이 많은지 보려고.
import * as THREE from 'three';

type Rec = { tris: number; calls: number; world: number; cat: number; frames: number; worst: Record<string, string> | null; wp: number };

export function createBigPerf(cat: THREE.Object3D, camera: THREE.Camera) {
  let rec: Record<string, Rec> = {};
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4();

  function frustum() { pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm); }
  /** 물체 하나가 그린 삼각형(보이고 화면 안일 때) */
  function trisOf(m: THREE.Mesh) {
    if (m.frustumCulled && !fr.intersectsObject(m)) return 0;
    const g = m.geometry, all = g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0);
    const n = Math.min(all, g.drawRange.count) / 3;
    const im = m as THREE.InstancedMesh;
    return im.isInstancedMesh ? n * im.count : n;
  }
  /** 그린 장면 안이고 보이면: 고양이 삼각형 */
  function catTris(scene: THREE.Object3D) {
    let top: THREE.Object3D = cat;
    for (let o: THREE.Object3D | null = cat; o; o = o.parent) { if (!o.visible) return 0; top = o; }
    if (top !== scene) return 0;
    let n = 0;
    cat.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh) n += trisOf(o as THREE.Mesh); });
    return n;
  }
  /** 장면 맨 위 덩어리별(시장 구운 면은 반쪽 s·n·o 따로): '삼각형/그린 물체 수' */
  function parts(scene: THREE.Object3D) {
    const sum = new Map<string, [number, number]>();
    for (const top of scene.children) {
      if (!top.visible) continue;
      top.traverseVisible((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || ((m as THREE.InstancedMesh).isInstancedMesh && (m as THREE.InstancedMesh).count === 0)) return;
        const t = trisOf(m);
        if (!t && m.frustumCulled) return;
        const key = (top.name || top.type) + (m.userData.lm ? ':' + m.userData.lm : '');
        const s = sum.get(key) ?? [0, 0]; s[0] += t; s[1]++; sum.set(key, s);
      });
    }
    return Object.fromEntries([...sum].sort((p, q) => q[1][0] - p[1][0]).map(([k, [t, c]]) => [k, `${Math.round(t)}/${c}`]));
  }

  return {
    /** 그린 직후(key = 단계, null = 안 잼 · scene = 방금 그린 장면) */
    measure(key: string | null, info: { render: { triangles: number; calls: number } }, scene: THREE.Object3D) {
      if (!key) return;
      frustum();
      const r = info.render, c = catTris(scene), w = r.triangles - c;
      const m = rec[key] ??= { tris: 0, calls: 0, world: 0, cat: 0, frames: 0, worst: null, wp: 0 };
      m.tris = Math.max(m.tris, r.triangles); m.calls = Math.max(m.calls, r.calls); m.cat = Math.max(m.cat, c); m.frames++;
      if (w > m.world) { if (!m.worst || w > m.wp + 300) { m.worst = parts(scene); m.wp = w; } m.world = w; } // 덩어리별은 300 넘게 늘 때만 다시(매 화면 훑지 않게)
    },
    reset() { rec = {}; },
    info() {
      const out: Record<string, Rec> = {};
      for (const [k, v] of Object.entries(rec)) out[k] = { ...v, world: Math.round(v.world), cat: Math.round(v.cat) };
      return out;
    },
  };
}

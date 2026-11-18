// 오르기 발판·풀밭 소품 모델(public/models/climb-props.glb, 블렌더 스크립트 tools/blender/build_climb_props.sh 로 만듦 — 꾸미기와 같은 점토 결:
// 메타볼 → 윗면 눌러 평평하게 → 꼭짓점 색 + 빛 가림 굽기). 이름: cp_* = 발판(크기 1 = 발판 반지름, 윗면 y 0, 바깥 +z) · cv_* = 풀밭 소품(m 단위, 바닥 y 0).
// 압축(meshopt 양자화)으로 생긴 노드 크기는 도형에 구워 넣어 둔다 → 인스턴싱 행렬을 그대로 쓸 수 있음.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { soften } from '../../src/world/soft';

export type PropName =
  | 'cp_tuft' | 'cp_bell' | 'cp_ribbon' | 'cp_yarn' | 'cp_gift' | 'cp_paw' | 'cp_cloud' | 'cp_collar' | 'cp_whisker' | 'cp_rest' | 'cp_flagpole' | 'cp_flagcloth' | 'cp_star'
  | 'cv_bush' | 'cv_flowers' | 'cv_fence' | 'cv_lamp' | 'cv_sign' | 'cv_rock' | 'cv_grass';

const loading = new Map<string, Promise<Map<string, THREE.BufferGeometry>>>();
/** 모델을 받아 이름 → 도형(노드 크기·자리 구움). 두 번 불러도 한 번만 */
export function loadClimbProps(base = '/models/'): Promise<Map<string, THREE.BufferGeometry>> { return loadParts(base + 'climb-props.glb'); }
/** 간식 배달 모델(public/models/snacks.glb, tools/blender/build_snacks.sh): sn_basic·sn_fish·sn_gold(+_lo) · sn_mouth(벌린 입) */
export function loadSnackModels(base = '/models/'): Promise<Map<string, THREE.BufferGeometry>> { return loadParts(base + 'snacks.glb'); }
function loadParts(url: string): Promise<Map<string, THREE.BufferGeometry>> {
  const had = loading.get(url); if (had) return had;
  const p = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url).then((gl) => {
    const m = new Map<string, THREE.BufferGeometry>();
    gl.scene.updateMatrixWorld(true);
    gl.scene.traverse((o) => {
      const me = o as THREE.Mesh; if (!me.isMesh) return;
      const name = /^(c[pv]|sn)_/.test(me.name) || !me.parent ? me.name : me.parent.name;
      const g = me.geometry.clone();
      // 양자화된 정수 속성을 보통 실수로(행렬을 굽기 위해)
      for (const k of ['position', 'normal'] as const) {
        const a = g.getAttribute(k) as THREE.BufferAttribute | undefined;
        if (a && !(a.array instanceof Float32Array)) {
          const f = new Float32Array(a.count * 3);
          for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); }
          g.setAttribute(k, new THREE.BufferAttribute(f, 3));
        }
      }
      const c = g.getAttribute('color') as THREE.BufferAttribute | undefined;
      if (c && (!(c.array instanceof Float32Array) || c.itemSize !== 3)) {
        const f = new Float32Array(c.count * 3);
        for (let i = 0; i < c.count; i++) { f[i * 3] = c.getX(i); f[i * 3 + 1] = c.getY(i); f[i * 3 + 2] = c.getZ(i); }
        g.setAttribute('color', new THREE.BufferAttribute(f, 3));
      }
      g.applyMatrix4(me.matrixWorld);
      g.computeBoundingSphere();
      m.set(name, g);
    });
    return m;
  });
  loading.set(url, p);
  return p;
}

/** 발판 재질: 꾸미기와 같은 부드러운 램버트(감싸는 빛 + 솜털빛). 그늘에서도 칙칙하지 않게 아주 조금 스스로 밝게 */
export function propMat(glow = 0) {
  return soften(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: glow ? 0xffb024 : 0x2a2018, emissiveIntensity: glow || 1 }), { wrap: 0.6, rim: 0.3, pastel: 0 });
}

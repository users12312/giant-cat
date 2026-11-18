// 거대 고양이 '벌린 입': 고양이 모델에는 입안이 없어(하품 동작은 턱만 조금 내림 — 사진으로 확인) 블렌더로 만든 입안 덮개(public/models/snacks.glb 'sn_mouth':
// 진한 입술 테 · 짙은 장밋빛 입안 · 분홍 혀 · 작은 송곳니)를 주둥이 앞에 머리 뼈로 붙이고, 벌린 만큼 아래로 늘린다. 아래턱 뼈도 같이 내림(climbCat.setJaw).
// 자리 숫자(m, 46배 서 있는 자세): 윗입술 가운데 LIP · 다 벌렸을 때 폭 W·높이 H · 오목한 깊이 D · 아래쪽을 뒤로 젖힌 각 TILT. 고양이 모델·크기가 바뀌면 다시 맞춘다.
import * as THREE from 'three';
import type { ClimbCat } from './climbCat';
import { loadSnackModels, propMat } from './climbProps';

const LIP = new THREE.Vector3(3.2, 38.0, 40.0), W = 4.0, H = 3.0, D = 1, TILT = 0.5, JAW = 8, PULL = 1.4;

export interface ClimbMouth {
  /** 벌림 0~1(0 = 숨김). 아래턱도 같이 내림 */
  setOpen(k: number): void;
  /** 입 안 가운데(간식이 들어가는 곳) 세상 자리 */
  center(out: THREE.Vector3): THREE.Vector3;
  readonly tris: number;
}

export async function createClimbMouth(cc: ClimbCat): Promise<ClimbMouth> {
  const geo = (await loadSnackModels()).get('sn_mouth');
  if (!geo) throw new Error('입 모델 없음 sn_mouth');
  const mat = propMat(); mat.side = THREE.DoubleSide; (mat as THREE.Material & { fog?: boolean }).fog = false;
  // 털 겉면에 딱 붙여 놓고(옆에서 봐도 판처럼 뜨지 않게), 그리기만 카메라 쪽으로 PULL m 당겨 털에 묻히지 않게 함(입 둘레 굴곡을 다 못 따라가도 됨)
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      mvPosition.xyz -= normalize(mvPosition.xyz) * ${PULL.toFixed(2)}; gl_Position = projectionMatrix * mvPosition;`);
  };
  mat.customProgramCacheKey = () => 'mouth-pull';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.visible = false;
  // 지금(쉬는 자세) 세상 자리로 놓은 뒤 머리 뼈에 붙임 → 하품·먹기로 머리가 움직이면 같이
  const pivot = new THREE.Group();
  pivot.position.copy(LIP); pivot.rotation.x = TILT;
  pivot.add(mesh);
  cc.cat.root.parent?.add(pivot);
  cc.attachHead(pivot);
  const tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
  const inner = new THREE.Vector3();
  let open = 0;
  return {
    get tris() { return open > 0.01 ? tris : 0; },
    setOpen(k) {
      open = Math.max(0, k);
      mesh.visible = open > 0.01;
      mesh.scale.set(W * (0.86 + 0.14 * Math.min(1, open)), H * Math.max(0.02, open), D);
      cc.setJaw(JAW * open);
    },
    center(out) {
      inner.set(0, -0.5 * H * Math.max(0.3, open), -0.15 * D);
      return out.copy(inner).applyMatrix4(pivot.matrixWorld);
    },
  };
}

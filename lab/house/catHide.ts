// 숨을 곳 소품 그리기(11-26 ⑤): 뜯어 둔 택배 상자(거실장 옆) · 창가 벽 선반 — 모델 house-props.glb 의 p_box·p_perch(tools/blender/house_props_hide.py).
// 움직이지 않는 장식: 막힘 상자는 catHouseWorld.hideProps(고양이·집사 길 같이), 숨음 판정은 catHouseWorld.HIDES·hideAt.
import * as THREE from 'three';
import { BOX, PERCH } from './catHouseWorld';
import { applyEnv, contactShadow } from './houseLight';

export function buildHide(scene: THREE.Scene, props: THREE.Object3D, envAt: (x: number, z: number) => THREE.Texture | null) {
  const place = (name: string, x: number, y: number, z: number) => {
    const n = props.getObjectByName(name);
    if (!n) { console.warn('[house] 숨을 곳 모델 없음', name); return null; }
    const g = new THREE.Group();
    g.add(n.clone(true)); // 마디 자체 변환(양자화 풀기)은 그대로 두고 감싼 묶음을 옮김
    g.position.set(x, y, z);
    g.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = false; m.receiveShadow = true; } });
    const env = envAt(x, z);
    if (env) applyEnv(g, env);
    scene.add(g);
    return g;
  };
  place('p_box', BOX.x, BOX.t / 2, BOX.z); // 원점 = 바닥판 가운데
  place('p_perch', (PERCH.x0 + PERCH.x1) / 2, PERCH.y0 + 0.014, (PERCH.z0 + PERCH.z1) / 2); // 원점 = 판 가운데
  const sh = contactShadow(BOX.L * 1.35, BOX.D * 1.35, 0.45);
  sh.position.set(BOX.x, 0.003, BOX.z);
  scene.add(sh);
}

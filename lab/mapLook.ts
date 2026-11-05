// 마을 분위기(황금빛 오후): 톤매핑·햇빛·하늘빛·안개를 한 곳에서 정한다. mapLab 은 이 함수만 부른다.
import * as THREE from 'three';

/** 햇빛 방향(고양이를 따라가는 오프셋): 낮고 비스듬한 오후 해 */
export const SUN_OFFSET = new THREE.Vector3(26, 30, 20);
/** 햇빛 세기 기준값(실내·굴에서는 hemi 비율로 줄인다) */
export const SUN_BASE = 2.6, HEMI_BASE = 1.25;

export function applyLook(renderer: THREE.WebGLRenderer, scene: THREE.Scene, hemi: THREE.HemisphereLight, sun: THREE.DirectionalLight, clean: boolean) {
  // 뉴트럴 톤매핑: ACES 처럼 색을 허옇게 날리지 않아 채도·고양이 본래 색이 산다
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.92;
  sun.color.set(0xffd49a); sun.intensity = SUN_BASE;
  hemi.color.set(0xcfe2ff); hemi.groundColor.set(0x9c8a5c); hemi.intensity = HEMI_BASE; // 위: 시원한 하늘빛, 아래: 따뜻한 땅 반사
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  // 먼 곳은 연한 금빛 안개(clean=참고 도안 모드는 안개 없음)
  scene.fog = clean ? null : new THREE.Fog(0xdfe6d0, 90, 250);
}

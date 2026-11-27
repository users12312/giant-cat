// 빠른 판이 그리기 고리를 잠깐 쥘 때(거실 houseMain · 시장 marketBoot 의 매 화면이 읽음):
//  tick = 매 화면 먼저 부름(시작 화면 카메라 · 정산 숫자) · pause = 놀이 걸음 멈춤(정산·강화소 동안 장면은 그대로 멈춰 보임) ·
//  scene·camera = 있으면 놀이 장면 대신 이것을 그림(강화소 받침대 장면)
import type * as THREE from 'three';
export const quickView = {
  tick: null as ((dt: number) => void) | null,
  pause: false,
  scene: null as THREE.Scene | null,
  camera: null as THREE.Camera | null,
};

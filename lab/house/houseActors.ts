// 거실 품질 견본: 주인공 고양이(우리 청년냥 cat-adult.glb, 실제 고양이 크기) + 얼굴 없는 집사(house-person.glb).
// 고양이는 src/cat/cat.ts 의 createCat 으로 불러서 쓰기만 한다(식빵 자세 loaf, 시선은 카메라 쪽으로 가끔).
// 집사: Quaternius 몸·동작(CC0)을 tools/blender/house_person.py 가 얼굴을 지우고 옷 색을 입혀 내보낸 것. 소파에 앉아 쉼.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { createCat, Cat, CatAction } from '../../src/cat/cat';
import type { HouseMeta } from './houseRoom';
import { HOUSE_HUMAN } from '../../shared/rules/house';

export interface Butler { root: THREE.Object3D; update(dt: number): void }

const yawOf = (f: number[]) => Math.atan2(f[0], f[1]); // three 앞(+z) 를 f(dx, dz) 쪽으로

/** 폰(손가락 화면)은 중간 모델(약 1.5만 삼각형), PC 는 고화질(약 5.2만). 주소 ?catq=full|lite 로 고정 */
export function catUrl(q: URLSearchParams) {
  const want = q.get('catq') ?? (matchMedia('(pointer: coarse)').matches ? 'lite' : 'full');
  return want === 'lite' ? '/models/cat-adult-lod1.glb' : '/models/cat-adult.glb';
}

export async function loadCat(meta: HouseMeta, url: string, pose: CatAction = 'loaf'): Promise<Cat> {
  const cat = await createCat({ url, length: meta.cat.length });
  cat.root.position.set(meta.cat.pos[0], meta.cat.pos[1], meta.cat.pos[2]);
  cat.root.rotation.y = yawOf(meta.cat.face);
  cat.play(pose, 0);
  cat.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return cat;
}

export async function loadButler(meta: HouseMeta, clipName = 'Sitting_Idle_Loop'): Promise<Butler> {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/house-person.glb');
  const root = gltf.scene;
  // 집사 모델 뿌리 = 서 있을 때 발바닥(11-20 바뀜). 앉은 자세는 몸을 소파 면까지 내리고 앉는 자리(집사 일과와 같은 1.52)로
  root.position.set(meta.butler.pos[0], meta.butler.pos[1] + HOUSE_HUMAN.clip.seatDrop, meta.butler.pos[2] - 0.18);
  root.rotation.y = yawOf(meta.butler.face);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    // 집사는 늘 그늘(소파)이라 해 그림자를 드리울 일이 없음 → 그림자 판에 안 그림(삼각형 아낌). 창 둘레 그림자는 받음
    if (m.isMesh) { m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; }
  });
  const mixer = new THREE.AnimationMixer(root);
  const clip = gltf.animations.find((c) => c.name === clipName) ?? gltf.animations[0];
  if (clip) mixer.clipAction(clip).play();
  mixer.update(0.3);
  return { root, update: (dt) => mixer.update(dt) };
}

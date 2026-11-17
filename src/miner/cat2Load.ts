// 새 광부 고양이(cat2) 모델 내려받기: public/models/miner-cat.glb(가까이, 뼈대·텍스처 1024) · -lod1(중간 500) · -lod2(멀리 150) · -tail(떼어 낸 꼬리 120, 셋 다 꼭짓점 색).
// 만드는 곳: tools/blender/build_miner_cat.sh. 네 파일 합쳐 약 90KB(meshopt 압축·양자화 없음 + webp). 게임 시작 전에 loadCat2() 를 한 번 기다린다.
// 모델 단위: 귀 끝까지 키 1.06, 발바닥 y=0, 앞 = +z(말랑이와 같음 → 화면에서는 U 배율).
// extras: eyes = 눈 둘 [x,y,z,반지름], skin = 눈 둘레 살색(sRGB), tailRoot = 꼬리 뿌리 [x,y,z]. 중간·멀리 UV.x = 꼬리 따라 잰 길이 → aTail.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface Cat2Assets {
  /** 가까이 단계 원본(사람마다 SkeletonUtils.clone 으로 복제) */
  scene: THREE.Object3D;
  map: THREE.Texture;
  /** 눈 둘(왼눈 +x 먼저): 가운데 x,y,z 와 반지름(모델 단위) */
  eyes: THREE.Vector4[];
  /** 눈 둘레 살색(선형 색) — 눈꺼풀·먼 단계 눈 지우기 */
  skin: THREE.Color;
  /** 꼬리 뿌리(모델 단위) */
  tailRoot: THREE.Vector3;
  mid: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
  /** 떼어 낸 꼬리(뿌리 = 원점, 모델 단위, 몸에 붙어 있던 방향 그대로) */
  tail: THREE.BufferGeometry;
}

let assets: Cat2Assets | null = null;
let loading: Promise<Cat2Assets> | null = null;

function firstMesh(o: THREE.Object3D) {
  let m: THREE.Mesh | null = null;
  o.traverse((c) => { if (!m && (c as THREE.Mesh).isMesh) m = c as THREE.Mesh; });
  if (!m) throw new Error('cat2: 모델에 메시가 없음');
  return m as THREE.Mesh;
}

/** 네 파일을 한꺼번에 받아 둔다(두 번 불러도 한 번만) */
export function loadCat2(base = '/models/'): Promise<Cat2Assets> {
  if (assets) return Promise.resolve(assets);
  return (loading ??= (async () => {
    const ld = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const [near, l1, l2, tl] = await Promise.all(['miner-cat', 'miner-cat-lod1', 'miner-cat-lod2', 'miner-cat-tail'].map((n) => ld.loadAsync(`${base}${n}.glb`)));
    const body = firstMesh(near.scene);
    const map = (body.material as THREE.MeshStandardMaterial).map!;
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const ex = body.userData as { eyes: number[][]; skin: number[]; tailRoot: number[] };
    const lodGeo = (g: THREE.Group) => {
      const m = firstMesh(g); m.updateWorldMatrix(true, false); // 노드 변환이 있으면 도형에 구워 넣음(보통 없음)
      const geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
      const uv = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
      if (uv) { // 꼬리 길이 → aTail(UV 는 버림)
        const t = new Float32Array(uv.count);
        for (let i = 0; i < uv.count; i++) t[i] = uv.getX(i);
        geo.setAttribute('aTail', new THREE.BufferAttribute(t, 1)); geo.deleteAttribute('uv');
      }
      return geo;
    };
    assets = {
      scene: near.scene, map,
      eyes: ex.eyes.map((e) => new THREE.Vector4(e[0], e[1], e[2], e[3])),
      skin: new THREE.Color().setRGB(ex.skin[0], ex.skin[1], ex.skin[2], THREE.SRGBColorSpace),
      tailRoot: new THREE.Vector3(...(ex.tailRoot as [number, number, number])),
      mid: lodGeo(l1.scene), far: lodGeo(l2.scene), tail: lodGeo(tl.scene),
    };
    return assets;
  })());
}

/** loadCat2() 가 끝난 뒤에만 */
export function cat2Assets(): Cat2Assets {
  if (!assets) throw new Error('cat2: loadCat2() 를 먼저 기다려야 함');
  return assets;
}

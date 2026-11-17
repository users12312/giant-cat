// 든 꼬리·떨어진 꼬리·황금 꼬리를 한꺼번에(InstancedMesh 1개 = 그리기 1번) 그린다. 모양은 떼어 낸 꼬리(약 120 삼각형, miner-cat-tail.glb).
// 캐릭터(cat2.ts)는 update 마다 여기 이름을 올리고(cat2Register), 그리기는 lod.ts 의 LodLook.extra 로 매 프레임 불린다(가까이·중간·멀리 모두 같은 줄).
// 땅에 떨어진 꼬리·황금 꼬리는 놀이 쪽이 setLooseTails 로 넘긴다.
import * as THREE from 'three';
import type { Miner } from './miner';
import { cat2Assets } from './cat2Load';
import { cat2TailMaterial, tailClock } from './cat2Mat';

interface TailOwner extends Miner { tailMats(out: THREE.Matrix4[], kinds: number[]): number }
const owners = new Set<TailOwner>();
/** 캐릭터가 update 마다 부름(장면에서 빠지면 저절로 지워짐) */
export function cat2Register(m: TailOwner) { owners.add(m); }

const CAP = 200;
let loose: { m: THREE.Matrix4; kind: number }[] = [];
/** 땅에 떨어진 꼬리·황금 꼬리(세상 변환, kind 0 주황 · 1 회색 · 2 황금). 놀이 쪽이 바뀔 때마다 넘김 */
export function setLooseTails(list: { m: THREE.Matrix4; kind: number }[]) { loose = list; }
/** 땅에 놓인 꼬리 변환 만들기(scale = 캐릭터 화면 배율: U × 광부 배율). tilt = 꼬리 끝을 드는 각(라디안, 떠 있는 황금 꼬리) */
export function looseTailMatrix(out: THREE.Matrix4, x: number, y: number, z: number, yaw: number, scale: number, tilt = 0) {
  _q.setFromAxisAngle(_up, yaw); if (tilt) _q.multiply(_qt.setFromAxisAngle(_ax, tilt));
  return out.compose(_p.set(x, y + 0.03 * scale, z), _q, _s.setScalar(scale));
}
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _qt = new THREE.Quaternion(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _ax = new THREE.Vector3(1, 0, 0);

/** lod.ts 가 장면 하나에 한 번 만든다. 돌려준 함수를 매 프레임(캐릭터 update 뒤) 부른다 */
export function createCat2Tails(scene: THREE.Scene) {
  const geo = cat2Assets().tail.clone();
  const kind = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iKind', kind);
  const im = new THREE.InstancedMesh(geo, cat2TailMaterial(), CAP);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.count = 0; im.frustumCulled = false; im.name = 'cat2-tails';
  scene.add(im);
  const mats: THREE.Matrix4[] = [], kinds: number[] = [];
  return () => {
    tailClock.value = performance.now() / 1000; // 황금 꼬리 반짝 띠
    let n = 0;
    for (const m of owners) {
      if (!m.root.parent) { owners.delete(m); continue; }
      if (!m.root.visible || n >= CAP) continue;
      m.root.updateWorldMatrix(true, false);
      const c = m.tailMats(mats, kinds);
      for (let i = 0; i < c && n < CAP; i++, n++) { im.setMatrixAt(n, mats[i]); kind.setX(n, kinds[i]); }
    }
    for (const l of loose) { if (n >= CAP) break; im.setMatrixAt(n, l.m); kind.setX(n, l.kind); n++; }
    if (n !== im.count || n > 0) {
      im.count = n;
      if (n > 0) { im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, n * 16); im.instanceMatrix.needsUpdate = true;
        kind.clearUpdateRanges(); kind.addUpdateRange(0, n); kind.needsUpdate = true; }
    }
    im.visible = n > 0;
  };
}

// 세상(배경) 전체. 계약: createWorld(scene, renderer): World
import * as THREE from 'three';
import { Builder, stdMat } from './build';
import { R } from '../core/sphere';
import { NightLights } from './nightLights';
import { buildBenches, buildHouses, buildLamps, buildMountain, BlobSpot } from './buildings';
import { buildBlobShadows, buildFlowers, buildTrees } from './props';
import { createMine } from './mine';
import { createShop } from './shop';
import { createSky } from './sky';
import { buildPaths, createPathMesh, createPlanet, makeFrames, MOUNTAIN, PLAZA } from './terrain';

export type PickKind = 'ground' | 'rock' | 'shop' | 'cat';
export interface Pickable { object: THREE.Object3D; kind: PickKind; id?: string }

export interface World {
  /** 손가락으로 누를 수 있는 것들 (바위는 'rock-0'~, 교환소 'shop', 땅 'ground') */
  pickables: Pickable[];
  /** 매 프레임. now = 현재 시각(한국 시각 계산은 world 안에서) */
  update(dt: number, now: Date): void;
  /** 바위를 쳤을 때 찌그러지는 반응 */
  hitRock(i: number): void;
  /** 바위 월드 좌표(광부가 서는 자리 계산용) */
  rockWorldPos(i: number, out?: THREE.Vector3): THREE.Vector3;
  /** 장소 좌표계(로컬 +y 위, +z 앞) */
  frames: { mine: THREE.Group; shop: THREE.Group };
  /** 광부가 못 지나가는 원형 장애물(월드 좌표): 바위·교환소·절벽·집·벤치·나무·산 */
  colliders: { center: THREE.Vector3; radius: number }[];
  /** 교환소 카운터 앞 '교환 자리'(월드 좌표) */
  shopCounter: THREE.Vector3;
  /** 고양이가 커질 때 그림자 범위 키우기(기본 16) */
  setShadowExtent(e: number): void;
}

export function createWorld(scene: THREE.Scene, renderer: THREE.WebGLRenderer): World {
  const frames = makeFrames();
  buildPaths(frames);
  const planet = createPlanet();
  scene.add(planet, createPathMesh());

  const lights = new NightLights();
  const blobs: BlobSpot[] = [];
  const stat = new Builder();
  buildHouses(stat, lights, blobs);
  buildMountain(stat, blobs);
  buildLamps(stat, lights, blobs);
  buildBenches(stat, blobs);
  scene.add(stat.mesh(stdMat()));
  buildTrees(scene, blobs, []);
  buildFlowers(scene);

  const mine = createMine(scene, frames.mine, lights);
  const shop = createShop(scene, frames.shop, lights);
  buildBlobShadows(scene, blobs);
  lights.build(scene);
  const sky = createSky(scene, renderer);

  const colliders = [...mine.colliders, ...shop.colliders, { center: MOUNTAIN.clone().multiplyScalar(R), radius: 5.5 }];
  for (const b of blobs) if (b.solid) colliders.push({ center: b.dir.clone().multiplyScalar(R), radius: b.solid });
  const pickables: Pickable[] = [{ object: planet, kind: 'ground' }, ...mine.pickables, shop.pickable];
  let time = 0;
  const camQ = new URLSearchParams(location.search).get('cam');

  function debugCam() {
    const cam = (window as any).__bigcat?.gfx.camera as THREE.PerspectiveCamera | undefined;
    if (!camQ || !cam) return;
    const at = (f: THREE.Group, x: number, y: number, z: number) => f.localToWorld(new THREE.Vector3(x, y, z));
    const T = (p: THREE.Vector3, l: THREE.Vector3) => { cam.position.copy(p); cam.up.copy(p).normalize(); if (camQ === "top") cam.up.set(0, 0, -1); cam.lookAt(l); };
    if (camQ === 'mine') T(at(frames.mine, 0, 6.5, 13), at(frames.mine, 0, 2.5, 0));
    else if (camQ === 'mine2') T(at(frames.mine, 3, 2.2, 6.5), at(frames.mine, 0, 1, 0));
    else if (camQ === 'shop') T(at(frames.shop, 1.5, 4.5, 8.5), at(frames.shop, 0, 1.3, 0));
    else if (camQ === 'far') T(new THREE.Vector3(30, 55, 100), new THREE.Vector3(0, 12, 0));
    else if (camQ === 'plaza') T(PLAZA.clone().multiplyScalar(44), PLAZA.clone().multiplyScalar(30));
    else if (camQ === 'mtn') T(MOUNTAIN.clone().multiplyScalar(52).add(new THREE.Vector3(0, 0, 24)), MOUNTAIN.clone().multiplyScalar(31));
    else if (camQ === 'top') T(new THREE.Vector3(0, 120, 8), new THREE.Vector3(0, 30, 0));
    cam.updateMatrixWorld();
  }

  if (camQ) scene.onBeforeRender = () => debugCam();

  return {
    pickables, frames, colliders, shopCounter: shop.counter,
    update(dt, now) {
      time += dt;
      const st = sky.update(now);
      lights.update(st.night, time);
      mine.update(dt, time, st.night);
    },
    hitRock: (i) => mine.hit(i),
    rockWorldPos: (i, out = new THREE.Vector3()) => mine.rocks[i].getWorldPosition(out),
    setShadowExtent(e) {
      const c = sky.sun.shadow.camera; c.left = -e; c.right = e; c.top = e; c.bottom = -e; c.updateProjectionMatrix();
    },
  };
}

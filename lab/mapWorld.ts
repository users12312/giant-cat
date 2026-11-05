// 맵 틀(블록아웃): 단순 도형으로 '냥님을 모시는 탄광 마을' 배치를 잡는다.
// 좌표: +x 동쪽(오른쪽), -z 북쪽(화면 위쪽). 카메라는 남쪽 위에서 비스듬히 내려다본다.
// 동선: 남쪽 입구 → 서쪽 광산(캐기) → 동쪽 진상품 가게(사기) → 북쪽 냥님 앞마당(조공).
import * as THREE from 'three';
import { createSnackShop } from '../src/world/shops/snackShop';
import { createPickaxeShop } from '../src/world/shops/pickaxeShop';
import type { ShopBuild } from '../src/world/shops/kit';

/** 맵 배율: 아래 숫자(기본 배치)를 통째로 키운다. 광부 키는 mapLab 의 MINER_H */
export const K = 2.2;
const B = {
  halfW: 14, // 좌우 경계(±x)
  north: -34, // 위쪽 경계(z)
  south: 30, // 아래쪽 경계(z)
  spawn: new THREE.Vector3(0, 0, -10.5), // 냥님 바로 앞(단 위)에서 시작
  catPos: new THREE.Vector3(0, 1.2, -16), // 앞마당 단 위
  daisR: 9,
  daisH: 1.2,
  mine: { x: -16.6, z1: 4.6, z2: 11.4 }, // 갱도 안으로 들어갈 수 있는 범위
};
/** 실제 크기(배율 적용) */
export const MAP = {
  halfW: B.halfW * K, north: B.north * K, south: B.south * K,
  spawn: B.spawn.clone().multiplyScalar(K), catPos: B.catPos.clone().multiplyScalar(K),
  daisR: B.daisR * K, daisH: B.daisH * K,
  mine: { x: B.mine.x * K, z1: B.mine.z1 * K, z2: B.mine.z2 * K },
};

export type ZoneKind = 'ore' | 'pickaxe' | 'snack' | 'cat';
export interface Zone { kind: ZoneKind; pos: THREE.Vector3; r: number; label: string; ore?: OreNode }
export interface OreNode { mesh: THREE.Mesh; type: OreType; hp: number; respawn: number }
export type OreType = 'stone' | 'copper' | 'gold' | 'diamond';
export const ORE_COLOR: Record<OreType, number> = { stone: 0x8d8a85, copper: 0xc8743a, gold: 0xf2c230, diamond: 0x6fe3f0 };
export const ORE_VALUE: Record<OreType, number> = { stone: 1, copper: 3, gold: 10, diamond: 40 };
/** 원 모양 막힘(건물·바위) */
export interface Blocker { x: number; z: number; r: number }

const C = {
  grass: 0x9cc46a, path: 0xd9c49a, dirt: 0xa98a63, rock: 0x8a8178, wood: 0x8a5a34,
  roof: 0x5d6b7a, plaster: 0xf0e6d2, red: 0xc4554a, gold: 0xe8b84a, cushion: 0xb8434f,
};
const mat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });

export function buildWorld(scene: THREE.Scene) {
  const zones: Zone[] = [];
  const blockers: Blocker[] = [];
  const world = new THREE.Group(); world.scale.setScalar(K); scene.add(world);
  const add = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, shadow = true) => {
    const m = new THREE.Mesh(geo, mat(color)); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; world.add(m); return m;
  };
  const W = B.halfW * 2, D = B.south - B.north;

  // 땅·길
  const ground = add(new THREE.PlaneGeometry(W + 60, D + 60), C.grass, 0, 0, (B.south + B.north) / 2, false);
  ground.rotation.x = -Math.PI / 2;
  const path = (x1: number, z1: number, x2: number, z2: number, w = 3) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const p = add(new THREE.PlaneGeometry(w, len), C.path, (x1 + x2) / 2, 0.02, (z1 + z2) / 2, false);
    p.rotation.x = -Math.PI / 2; p.rotation.z = Math.atan2(x2 - x1, z2 - z1) + Math.PI;
  };
  path(0, 28, 0, -8, 4); // 가운데 큰길
  path(0, 14, -9, 8); // 광산 쪽
  path(0, 10, 9, 6); // 가게 쪽
  path(-9, 8, 9, 6); // 가로질러

  // 경계: 서쪽 바위산(광산이 파고든 곳), 동쪽 낮은 담, 북쪽 큰 산(고양이가 커지면 이쪽으로)
  // 서쪽 바위산: 광산 자리(z 4~12)는 비워 두고 위·아래·뒤로 나눠 쌓는다
  add(new THREE.BoxGeometry(10, 9, 30), C.rock, -B.halfW - 3, 4.5, -11);
  add(new THREE.BoxGeometry(10, 2.5, 7), C.rock, -B.halfW - 3, 1.25, 15.5); // 남쪽은 낮게: 카메라에서 갱도 안이 보이게
  add(new THREE.BoxGeometry(5, 9, 8), C.rock, -B.halfW - 5.5, 4.5, 8);
  blockers.push({ x: -B.halfW - 0.5, z: 3, r: 0.8 }, { x: -B.halfW - 0.5, z: 13, r: 0.8 });
  for (let z = B.north + 2; z < B.south; z += 3) {
    add(new THREE.BoxGeometry(0.5, 1.2, 2.6), C.wood, B.halfW + 0.5, 0.6, z); // 동쪽 울타리
    add(new THREE.BoxGeometry(0.5, 1.2, 2.6), C.wood, -B.halfW - 0.5, 0.6, z).visible = z > 19 || z < -11;
  }
  for (let x = -B.halfW; x <= B.halfW; x += 3) add(new THREE.BoxGeometry(2.6, 1.2, 0.5), C.wood, x, 0.6, B.south + 0.5);
  const mtn = add(new THREE.ConeGeometry(34, 30, 7), 0x7c8f6a, 0, 15, B.north - 22, false);
  mtn.scale.z = 0.5;
  add(new THREE.ConeGeometry(20, 22, 6), 0x6d8060, -26, 11, B.north - 12, false);
  add(new THREE.ConeGeometry(18, 18, 6), 0x6d8060, 26, 9, B.north - 10, false);

  // ── 광산: 서쪽 바위산에 얕게 파인 갱도. 나무 틀이 3겹, 안쪽 벽에 광석.
  const mineX = -B.halfW + 1.5, mineZ = 8;
  const cave = add(new THREE.BoxGeometry(6, 5, 8), 0x4a4038, mineX - 1.5, 2.5, mineZ); // 파인 공간(어두운 벽)
  (cave.material as THREE.MeshStandardMaterial).side = THREE.BackSide;
  for (let i = 0; i < 3; i++) {
    const fx = mineX + 1.4 - i * 2.2;
    add(new THREE.BoxGeometry(0.5, 4.2, 0.5), C.wood, fx, 2.1, mineZ - 3.4);
    add(new THREE.BoxGeometry(0.5, 4.2, 0.5), C.wood, fx, 2.1, mineZ + 3.4);
    add(new THREE.BoxGeometry(0.7, 0.5, 7.4), C.wood, fx, 4.3, mineZ);
  }
  add(new THREE.BoxGeometry(0.2, 0.2, 9), 0x666666, mineX, 0.1, mineZ, false).position.x = mineX - 0.5; // 수레 선로
  // 광석(각자 따로 보이는 개인 광석이라는 가정)
  const oreSpots: [number, number, OreType][] = [
    [-0.8, -2.4, 'stone'], [-2.2, -2.6, 'copper'], [-3.4, -1.2, 'stone'], [-3.6, 0.6, 'gold'],
    [-3.3, 2.2, 'stone'], [-2.1, 2.6, 'copper'], [-0.9, 2.5, 'stone'], [-3.8, -2.6, 'diamond'],
  ];
  for (const [dx, dz, type] of oreSpots) {
    const m = add(new THREE.IcosahedronGeometry(type === 'diamond' ? 0.55 : 0.75, 0), ORE_COLOR[type], mineX + dx, 0.6, mineZ + dz);
    if (type === 'diamond' || type === 'gold') (m.material as THREE.MeshStandardMaterial).emissive = new THREE.Color(ORE_COLOR[type]).multiplyScalar(0.25);
    const node: OreNode = { mesh: m, type, hp: type === 'stone' ? 2 : 3, respawn: 0 };
    zones.push({ kind: 'ore', pos: m.position.clone().setY(0), r: 1.6, label: '캐기', ore: node });
    blockers.push({ x: m.position.x, z: m.position.z, r: 0.7 });
  }
  sign(world, '광산', mineX + 2, 5.6, mineZ);

  // ── 곡괭이 상점(고양이 귀 공방): 광산 바로 남쪽 옆, 앞(계산대)이 광장 쪽 길을 봄. 배율 적용 뒤에 실제 크기(m)로 놓는다
  const PICK = { x: -8.5, z: 17, rot: Math.atan2(8.5, -6) };
  sign(world, '곡괭이 상점', PICK.x, 4.6, PICK.z);
  // ── 진상품 가게(통조림 깡통): 동쪽, 계산대가 서쪽 광장을 봄
  const SNACK = { x: 9.5, z: 5, rot: -Math.PI / 2 };
  sign(world, '진상품 가게', SNACK.x, 4.3, SNACK.z);

  // ── 냥님 앞마당: 북쪽 둥근 단 + 방석 + 깃발
  add(new THREE.CylinderGeometry(B.daisR, B.daisR + 0.6, 1.2, 40), 0xcfc2a8, B.catPos.x, 0.6, B.catPos.z);
  for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(4, 0.3, 0.8), 0xbfb296, 0, 0.15 + i * 0.3, B.catPos.z + B.daisR + 1.6 - i * 0.6); // 계단
  const cushion = add(new THREE.CylinderGeometry(1.6, 1.7, 0.5, 32), C.cushion, B.catPos.x, 1.45, B.catPos.z);
  cushion.scale.z = 0.8; cushion.name = 'cushion';
  for (let a = 0; a < 8; a++) {
    const ang = Math.PI * 0.15 + (a / 7) * Math.PI * 0.7; // 뒤쪽 반원에 깃발
    const x = B.catPos.x + Math.cos(ang) * (B.daisR + 1.5), z = B.catPos.z - Math.sin(ang) * (B.daisR + 1.5);
    add(new THREE.CylinderGeometry(0.12, 0.12, 6, 6), C.wood, x, 3, z);
    add(new THREE.BoxGeometry(1.6, 1.1, 0.06), a % 2 ? C.gold : C.red, x + 0.8, 5.3, z);
  }
  zones.push({ kind: 'cat', pos: new THREE.Vector3(B.catPos.x, 0, B.catPos.z + B.daisR + 2.5), r: 4.5, label: '조공' }); // 위치·크기는 mapLab 이 냥님 크기에 맞춰 매 프레임 옮김
  sign(world, '냥님 앞마당', 0, 1.6, B.catPos.z + B.daisR + 3.6, 0.8);

  // 마을 장식: 남쪽 집 몇 채
  for (const [x, z] of [[-9, 26], [9, 24], [10, 16]] as const) { house(scene, add, x, z, 3.5, 3, C.plaster, C.roof, 0); blockers.push({ x, z, r: 2.4 }); }

  // 배율 적용
  for (const z of zones) { z.pos.multiplyScalar(K); z.r *= K; }
  for (const b of blockers) { b.x *= K; b.z *= K; b.r *= K; }

  // 상점(코드로 만든 모델, 단위 m): 배율이 이미 들어간 실제 좌표에 둔다
  placeShop(scene, createPickaxeShop(), PICK.x * K, PICK.z * K, PICK.rot, 'pickaxe', '곡괭이', 4.4, zones, blockers);
  placeShop(scene, createSnackShop(), SNACK.x * K, SNACK.z * K, SNACK.rot, 'snack', '진상품', 4.8, zones, blockers);
  return { zones, blockers };
}

/** 상점을 놓고 계산대 앞 자리(행동 구역)와 막힘 원을 세상 좌표로 옮겨 넣는다 */
function placeShop(scene: THREE.Scene, shop: ShopBuild, x: number, z: number, rotY: number,
  kind: ZoneKind, label: string, r: number, zones: Zone[], blockers: Blocker[]) {
  shop.group.position.set(x, 0, z); shop.group.rotation.y = rotY; scene.add(shop.group);
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const toWorld = (lx: number, lz: number) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c });
  const p = toWorld(shop.counter.x, shop.counter.z);
  zones.push({ kind, pos: new THREE.Vector3(p.x, 0, p.z), r, label });
  for (const b of shop.blockers) { const w = toWorld(b.x, b.z); blockers.push({ x: w.x, z: w.z, r: b.r }); }
}

type Adder = (g: THREE.BufferGeometry, c: number, x: number, y: number, z: number, s?: boolean) => THREE.Mesh;
function house(_s: THREE.Scene, add: Adder, x: number, z: number, w: number, d: number, wall: number, roof: number, rotY: number) {
  const b = add(new THREE.BoxGeometry(w, 3, d), wall, x, 1.5, z); b.rotation.y = rotY;
  const r = add(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2, 4), roof, x, 4, z); r.rotation.y = rotY + Math.PI / 4;
}

/** 떠 있는 글자판(항상 카메라를 봄) */
export function sign(scene: THREE.Object3D, text: string, x: number, y: number, z: number, scale = 1) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
  const g = cv.getContext('2d')!;
  g.fillStyle = 'rgba(42,47,69,0.85)'; g.beginPath(); g.roundRect(4, 14, 504, 100, 50); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 60px system-ui, "Malgun Gothic"'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 66);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false }));
  sp.scale.set(4 * scale, 1 * scale, 1); sp.position.set(x, y, z); sp.renderOrder = 10; scene.add(sp);
  return sp;
}

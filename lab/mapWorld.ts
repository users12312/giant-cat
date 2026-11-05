// 맵 틀(블록아웃): 단순 도형으로 '냥님을 모시는 탄광 마을' 배치를 잡는다.
// 좌표: +x 동쪽(오른쪽), -z 북쪽(화면 위쪽). 카메라는 남쪽 위에서 비스듬히 내려다본다.
// 동선: 남쪽 입구 → 서쪽 광산(캐기) → 동쪽 진상품 가게(사기) → 북쪽 냥님 앞마당(조공).
// 광산은 src/world/mine 의 진짜 광산을 lab/mapMine.ts 로 놓는다(서쪽 경계선에 입구, 굴은 서쪽으로).
import * as THREE from 'three';
import { createSnackShop } from '../src/world/shops/snackShop';
import { createPickaxeShop } from '../src/world/shops/pickaxeShop';
import type { ShopBuild } from '../src/world/shops/kit';
import type { OreType } from '../src/world/mine/index';
import { RULES } from '../shared/rules';
import { createMineArea, buildWestRidge } from './mapMine';

export type { OreType };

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
  mine: { z: 8 }, // 광산 입구의 z (x 는 서쪽 경계선)
};
/** 실제 크기(배율 적용) */
export const MAP = {
  halfW: B.halfW * K, north: B.north * K, south: B.south * K,
  spawn: B.spawn.clone().multiplyScalar(K), catPos: B.catPos.clone().multiplyScalar(K),
  daisR: B.daisR * K, daisH: B.daisH * K,
  mine: { x: -B.halfW * K, z: B.mine.z * K }, // 광산 입구의 세계 자리
};

export type ZoneKind = 'ore' | 'pickaxe' | 'snack' | 'cat';
export interface Zone { kind: ZoneKind; pos: THREE.Vector3; r: number; label: string; ore?: OreNode }
/** 광석 하나: index = mine.oreSpots / mine.ores 의 번호 */
export interface OreNode { index: number; type: OreType; hp: number; respawn: number }
export const oreHp = (t: OreType): number => RULES.town.ore.hp[t]; // 광석 숫자는 shared/rules.ts town
export const ORE_VALUE: Record<OreType, number> = RULES.town.ore.value;
/** 앞마당 뒤쪽 깃발: obj = 배율(K) 그룹 안의 묶음, ang = 냥님 자리 기준 각도(라디안) */
export interface Flag { obj: THREE.Group; ang: number }
/** 원 모양 막힘(건물·바위) */
export interface Blocker { x: number; z: number; r: number }

const C = {
  grass: 0x9cc46a, path: 0xd9c49a, dirt: 0xa98a63, wood: 0x8a5a34,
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

  // 광산: 실제 m 단위라 world(배율 K) 그룹이 아니라 scene 에 바로 넣는다
  const area = createMineArea(scene, MAP.mine.x, MAP.mine.z);

  // 땅: 광산 산 둘레만큼 구멍을 내야 내리막 갱도가 땅에 가려지지 않는다(모양 y = -z)
  const gs = new THREE.Shape([new THREE.Vector2(-160, -135), new THREE.Vector2(100, -135), new THREE.Vector2(100, 140), new THREE.Vector2(-160, 140)]);
  gs.holes.push(new THREE.Path(area.footprint.map(([x, z]) => new THREE.Vector2(x, -z))));
  const ground = new THREE.Mesh(new THREE.ShapeGeometry(gs).rotateX(-Math.PI / 2), mat(C.grass));
  ground.receiveShadow = true; scene.add(ground);

  const path = (x1: number, z1: number, x2: number, z2: number, w = 3) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const p = add(new THREE.PlaneGeometry(w, len), C.path, (x1 + x2) / 2, 0.02, (z1 + z2) / 2, false);
    p.rotation.x = -Math.PI / 2; p.rotation.z = Math.atan2(x2 - x1, z2 - z1) + Math.PI;
  };
  path(0, 28, 0, -8, 4); // 가운데 큰길
  path(0, 14, -9, 8); // 광산 쪽
  path(-9, 8, -13, 8, 3.5); // 광산 앞마당까지 이어짐
  path(0, 10, 9, 6); // 가게 쪽
  path(-9, 8, 9, 6); // 가로질러

  // 경계: 서쪽은 광산 산 + 바위 능선(울타리 없음), 동쪽 낮은 담, 북쪽 큰 산(고양이가 커지면 이쪽으로)
  // 능선 안쪽 밑단 = 걷는 땅의 서쪽 끝(x = -halfW). 플레이어는 mapLab 의 x 제한(-halfW+0.5)에서 막힘. 바깥으로 약 32m 두께
  buildWestRidge(scene, { xIn: -MAP.halfW, zFrom: MAP.north - 30, zTo: MAP.south + 26, ox: MAP.mine.x, oz: MAP.mine.z });
  for (let z = B.north + 2; z < B.south; z += 3) {
    add(new THREE.BoxGeometry(0.5, 1.2, 2.6), C.wood, B.halfW + 0.5, 0.6, z); // 동쪽 울타리
  }
  for (let x = -B.halfW; x <= B.halfW; x += 3) add(new THREE.BoxGeometry(2.6, 1.2, 0.5), C.wood, x, 0.6, B.south + 0.5);
  const mtn = add(new THREE.ConeGeometry(34, 30, 7), 0x7c8f6a, 0, 15, B.north - 22, false);
  mtn.scale.z = 0.5;
  add(new THREE.ConeGeometry(20, 22, 6), 0x6d8060, -26, 11, B.north - 12, false);
  add(new THREE.ConeGeometry(18, 18, 6), 0x6d8060, 26, 9, B.north - 10, false);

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
  // 깃발: 하나씩 묶음(Group)으로 만든다. 냥님이 커지면 mapFlags.ts 가 바깥으로 밀어낸다(처음 자리는 단 둘레)
  const flags: Flag[] = [];
  for (let a = 0; a < 8; a++) {
    const ang = Math.PI * 0.15 + (a / 7) * Math.PI * 0.7; // 뒤쪽 반원에 깃발
    const g = new THREE.Group();
    g.position.set(B.catPos.x + Math.cos(ang) * (B.daisR + 1.5), 0, B.catPos.z - Math.sin(ang) * (B.daisR + 1.5));
    for (const [geo, color, x, y] of [
      [new THREE.CylinderGeometry(0.12, 0.12, 6, 6), C.wood, 0, 3],
      [new THREE.BoxGeometry(1.6, 1.1, 0.06), a % 2 ? C.gold : C.red, 0.8, 5.3],
    ] as const) {
      const m = new THREE.Mesh(geo, mat(color)); m.position.set(x, y, 0); m.castShadow = true; m.receiveShadow = true; g.add(m);
    }
    world.add(g); flags.push({ obj: g, ang });
  }
  zones.push({ kind: 'cat', pos: new THREE.Vector3(B.catPos.x, 0, B.catPos.z + B.daisR + 2.5), r: 4.5, label: '조공' }); // 위치·크기는 mapLab 이 냥님 크기에 맞춰 매 프레임 옮김
  sign(world, '냥님 앞마당', 0, 1.6, B.catPos.z + B.daisR + 3.6, 0.8);

  // 마을 장식: 남쪽 집 몇 채
  for (const [x, z] of [[-9, 26], [9, 24], [10, 16]] as const) { house(scene, add, x, z, 3.5, 3, C.plaster, C.roof, 0); blockers.push({ x, z, r: 2.4 }); }

  // 배율 적용
  for (const z of zones) { z.pos.multiplyScalar(K); z.r *= K; }
  for (const b of blockers) { b.x *= K; b.z *= K; b.r *= K; }

  // ── 광산 광석: 이미 실제 좌표(m)라 배율 적용 뒤에 넣는다. 광석 막힘 원은 광산 로컬 막기(area.constrain)가 따로 쓴다
  area.mine.oreSpots.forEach((s, i) => {
    const w = area.toWorld(s.pos.x, s.pos.z);
    const node: OreNode = { index: i, type: s.type, hp: oreHp(s.type), respawn: 0 };
    zones.push({ kind: 'ore', pos: new THREE.Vector3(w.x, 0, w.z), r: RULES.town.ore.reach, label: '캐기', ore: node });
  });
  const sg = area.toWorld(0, 4);
  sign(scene, '광산', sg.x, 9.6, sg.z, 1.8);

  // 상점(코드로 만든 모델, 단위 m): 배율이 이미 들어간 실제 좌표에 둔다
  placeShop(scene, createPickaxeShop(), PICK.x * K, PICK.z * K, PICK.rot, 'pickaxe', '곡괭이', 4.4, zones, blockers);
  placeShop(scene, createSnackShop(), SNACK.x * K, SNACK.z * K, SNACK.rot, 'snack', '진상품', 4.8, zones, blockers);
  return { zones, blockers, area, flags };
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

const signs: THREE.Sprite[] = []; // 만든 글자판 모음(fadeSigns 가 매 프레임 훑음)
const signPos = new THREE.Vector3();

/**
 * 카메라가 가까운 글자판을 부드럽게 투명하게(깊이 검사를 꺼 둔 글자판이라 가까우면 화면을 다 가림).
 * 거리 hideM 이하면 안 보이고, hideM+fadeM 이상이면 완전히 보임. 매 프레임, 카메라 자리가 정해진 뒤에 부른다.
 */
export function fadeSigns(camera: THREE.Camera) {
  const S = RULES.sign;
  for (const sp of signs) {
    const d = sp.getWorldPosition(signPos).distanceTo(camera.position);
    const a = THREE.MathUtils.smoothstep(d, S.hideM, S.hideM + S.fadeM);
    sp.material.opacity = a;
    sp.visible = a > 0.01;
  }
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
  signs.push(sp);
  return sp;
}

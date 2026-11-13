// 맵 틀(블록아웃): 단순 도형으로 '냥님을 모시는 탄광 마을' 배치를 잡는다.
// 좌표: +x 동쪽(오른쪽), -z 북쪽(화면 위쪽). 카메라는 남쪽 위에서 비스듬히 내려다본다.
// 동선: 남쪽 입구 → 서쪽 광산(캐기) → 동쪽 진상품 가게(사기) → 북쪽 냥님 앞마당(조공).
// 광산은 src/world/mine 의 진짜 광산을 lab/mapMine.ts 로 놓는다(서쪽 경계선에 입구, 굴은 서쪽으로).
import * as THREE from 'three';
import { createSnackShop } from '../src/world/shops/snackShop';
import { createPickaxeShop } from '../src/world/shops/pickaxeShop';
import { createWardrobe } from '../src/world/shops/wardrobe';
import { MAP_POINTS } from '../shared/mapPoints';
import { createAltar } from '../src/world/town/altar';
import { buildTown } from '../src/world/town/village';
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

export type ZoneKind = 'ore' | 'pickaxe' | 'snack' | 'cat' | 'wardrobe';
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
  const gs = new THREE.Shape([new THREE.Vector2(-260, -270), new THREE.Vector2(260, -270), new THREE.Vector2(260, 260), new THREE.Vector2(-260, 260)]);
  gs.holes.push(new THREE.Path(area.footprint.map(([x, z]) => new THREE.Vector2(x, -z))));
  const ground = new THREE.Mesh(new THREE.ShapeGeometry(gs).rotateX(-Math.PI / 2), mat(C.grass));
  ground.receiveShadow = true; scene.add(ground);
  // 길·땅 무늬·오두막·울타리·소품·나무·먼 산은 src/world/town/village.ts (경계 안 걷는 땅 위에 덮는다)
  const town = buildTown(scene, { K, halfW: MAP.halfW, north: MAP.north, south: MAP.south });

  // 경계: 서쪽은 광산 산 + 바위 능선(울타리 없음), 동쪽 낮은 담, 북쪽 큰 산(고양이가 커지면 이쪽으로)
  // 능선 안쪽 밑단 = 걷는 땅의 서쪽 끝(x = -halfW). 플레이어는 mapLab 의 x 제한(-halfW+0.5)에서 막힘. 바깥으로 약 32m 두께
  buildWestRidge(scene, { xIn: -MAP.halfW, zFrom: MAP.north - 30, zTo: MAP.south + 26, ox: MAP.mine.x, oz: MAP.mine.z });

  // ── 곡괭이 상점(고양이 귀 공방): 광산 바로 남쪽 옆, 앞(계산대)이 광장 쪽 길을 봄. 배율 적용 뒤에 실제 크기(m)로 놓는다
  const PICK = { x: -8.5, z: 17, rot: Math.atan2(8.5, -6) };
  sign(world, '곡괭이 상점', PICK.x, 4.6, PICK.z);
  // ── 진상품 가게(통조림 깡통): 동쪽, 계산대가 서쪽 광장을 봄
  const SNACK = { x: 9.5, z: 5, rot: -Math.PI / 2 };
  sign(world, '진상품 가게', SNACK.x, 4.3, SNACK.z);

  // ── 냥님 앞마당: 북쪽 둥근 단 + 방석 + 깃발
  // 단·계단·방석('cushion')·깃발은 src/world/town/altar.ts 가 만든다. 깃발은 mapFlags.ts 가 냥님이 커지면 바깥으로 민다
  const altar = createAltar({
    x: B.catPos.x, z: B.catPos.z, daisR: B.daisR, daisH: B.daisH, flagR: B.daisR + 1.5,
    flagAngs: Array.from({ length: 8 }, (_, a) => Math.PI * 0.15 + (a / 7) * Math.PI * 0.7), // 뒤쪽 반원
  });
  world.add(altar.root);
  const flags: Flag[] = altar.flagObjs.map((obj, a) => ({ obj, ang: Math.PI * 0.15 + (a / 7) * Math.PI * 0.7 }));
  zones.push({ kind: 'cat', pos: new THREE.Vector3(B.catPos.x, 0, B.catPos.z + B.daisR + 2.5), r: 4.5, label: '바치기' }); // 위치·크기는 mapLab 이 냥님 크기에 맞춰 매 프레임 옮김
  sign(world, '냥님 앞마당', 0, 3.4, B.catPos.z + B.daisR + 3.6, 0.8); // 높이 3.4: 남쪽(광장)에서 볼 때 분수 고양이 석상 머리 위로 비켜 뜨게

  // 배율 적용
  for (const z of zones) { z.pos.multiplyScalar(K); z.r *= K; }
  for (const b of blockers) { b.x *= K; b.z *= K; b.r *= K; }
  blockers.push(...town.blockers); // 오두막·우물·나무 막힘 원(이미 m)

  // ── 광산 광석: 이미 실제 좌표(m)라 배율 적용 뒤에 넣는다. 광석 막힘 원은 광산 로컬 막기(area.constrain)가 따로 쓴다
  area.mine.oreSpots.forEach((s, i) => {
    const w = area.toWorld(s.pos.x, s.pos.z);
    const node: OreNode = { index: i, type: s.type, hp: oreHp(s.type), respawn: 0 };
    zones.push({ kind: 'ore', pos: new THREE.Vector3(w.x, 0, w.z), r: RULES.town.ore.reach, label: '캐기', ore: node });
  });
  const sg = area.toWorld(0, 4);
  sign(scene, '광산', sg.x, 9.6, sg.z, 1.8);

  // 상점(코드로 만든 모델, 단위 m): 배율이 이미 들어간 실제 좌표에 둔다
  // label = 폰 큰 행동 단추 글자(누르면 하는 행동). 구역 label 은 그 단추에만 쓰인다
  placeShop(scene, createPickaxeShop(), PICK.x * K, PICK.z * K, PICK.rot, 'pickaxe', '올리기', 4.4, zones, blockers);
  placeShop(scene, createSnackShop(), SNACK.x * K, SNACK.z * K, SNACK.rot, 'snack', '사기', 4.8, zones, blockers);
  // 집사 옷장(앞마당 계단 앞 동쪽 옆): 자리는 서버와 같이 쓰는 shared/mapPoints.ts wardrobe(이미 m)
  const WD = MAP_POINTS.wardrobe;
  placeShop(scene, createWardrobe(), WD.x, WD.z, WD.rot, 'wardrobe', '정장', RULES.outfit.reach, zones, blockers);
  sign(scene, '집사 옷장', WD.x, 4.4, WD.z, 0.8);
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

// 글자판 모양: 화면 UI 와 같은 크림 알약 + 나무 갈색 테두리 + 금색 안쪽 선 + Jua 글자(docs/UI-디자인-방향.md)
const SIGN_H = 128, SIGN_FONT = `60px Jua, "Malgun Gothic", sans-serif`;

/** 글자 길이에 맞춘 알약을 그린다. 돌려주는 값 = 가로/세로 비율 */
function drawSign(cv: HTMLCanvasElement, text: string): number {
  let g = cv.getContext('2d')!;
  g.font = SIGN_FONT;
  const w = Math.ceil(g.measureText(text).width) + 104;
  cv.width = w; cv.height = SIGN_H; // 크기를 바꾸면 그리기 설정이 지워지므로 다시 정한다
  g = cv.getContext('2d')!;
  const pill = (inset: number) => { g.beginPath(); g.roundRect(inset, 14 + inset, w - inset * 2, 100 - inset * 2, 50 - inset); };
  g.fillStyle = '#5c3a1f'; g.beginPath(); g.roundRect(4, 22, w - 8, 100, 48); g.fill(); // 아래 두께(나무판 그림자)
  g.fillStyle = '#8A5A33'; pill(4); g.fill();
  g.fillStyle = '#FFF4DE'; pill(11); g.fill();
  g.strokeStyle = '#F2B544'; g.lineWidth = 3; pill(15); g.stroke();
  g.fillStyle = '#8A5A33'; g.font = SIGN_FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, 66);
  return w / SIGN_H;
}

/** 떠 있는 글자판(항상 카메라를 봄). 세로 크기 = scale(m), 가로는 글자 길이에 맞춤. Jua 글꼴이 늦게 오면 받은 뒤 다시 그린다 */
export function sign(scene: THREE.Object3D, text: string, x: number, y: number, z: number, scale = 1) {
  const cv = document.createElement('canvas');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, toneMapped: false }));
  const paint = () => {
    sp.scale.set(drawSign(cv, text) * scale, scale, 1);
    tex.dispose(); tex.needsUpdate = true; // 캔버스 크기가 바뀌었을 수 있어 새로 올린다
  };
  paint();
  document.fonts?.load(SIGN_FONT, text).then((f) => { if (f.length) paint(); }).catch(() => { /* 기본 글꼴로 둔다 */ });
  sp.position.set(x, y, z); sp.renderOrder = 10; scene.add(sp);
  signs.push(sp);
  return sp;
}

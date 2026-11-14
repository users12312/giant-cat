// 맵 배치(한 맵 대결, docs/한맵-계획.md): 자리는 shared/mapPoints.ts 한 곳(WALK·MINE·SHOPS·PLAZA·TEAM_POINTS)에서 읽는다.
// 좌표: +x 동쪽, -z 북쪽. 서쪽 끝 = 주황 팀 돌 단(동쪽을 봄), 동쪽 끝 = 파랑 팀 단(= 거울), 북쪽 가운데 = 광산 입구(남쪽을 봄, 굴은 북쪽),
// 가운데 = 가게 한 줄(옷장 · 진상품 · 옷장) + 분수 광장, 남쪽 = 호수. 단 뒤(x ±40 너머)는 냥님이 뒤로 자라 들어가는 빈 언덕 풀밭.
// 마을 꾸미기는 src/world/town/village.ts, 단은 altar.ts, 광산은 mapMine.ts. 여기서는 놓고·구역(zone)·막힘(blocker)·글자판만.
import * as THREE from 'three';
import { createSnackShop } from '../src/world/shops/snackShop';
import { createPickaxeShop } from '../src/world/shops/pickaxeShop';
import { createWardrobe } from '../src/world/shops/wardrobe';
import { SHOPS, WALK, MINE, TEAM_POINTS, type Shop } from '../shared/mapPoints';
import { createAltar, STEPS } from '../src/world/town/altar';
import { buildTown } from '../src/world/town/village';
import type { ShopBuild } from '../src/world/shops/kit';
import { MINE as MINE_SHAPE, type OreType } from '../src/world/mine/index';
import { RULES } from '../shared/rules';
import { createMineArea } from './mapMine';
import { SOFT, soften } from '../src/world/soft';

export type { OreType };

/** 맵 배율: 단·방석·깃발(altar.ts)은 이 값으로 키운 묶음 안에 있다(mapCats·mapFlags 가 K 로 나눠 씀). 광부 키는 mapLab 의 MINER_H */
export const K = 2.2;
const DAIS_H = 1.2 * K; // 돌 단 높이(m). 냥님 자리 높이(mapCats CAT_Y = 단 + 방석)와 맞물린다
/** 실제 크기(m). 옛 이름 그대로 두고 값은 mapPoints 에서 */
export const MAP = {
  halfW: WALK.maxX, north: WALK.minZ, south: WALK.maxZ, // 걷는 땅(x ±halfW, z north~south)
  spawn: new THREE.Vector3(TEAM_POINTS[0].spawn.x, 0, TEAM_POINTS[0].spawn.z), // 혼자 모드 시작(주황 팀)
  catPos: new THREE.Vector3(TEAM_POINTS[0].dais.x, DAIS_H, TEAM_POINTS[0].dais.z), // 주황 단 가운데(옛 이름). 두 단은 TEAM_POINTS[팀].dais
  daisR: RULES.duel.daisR, daisH: DAIS_H,
  mine: { x: MINE.door.x, z: MINE.door.z }, // 광산 입구의 세계 자리
};

/** 돌 단·둘레 계단 위 바닥 높이(m, 두 단 모두). 단 밖이면 0. 계단 칸은 altar.ts STEPS 와 같다 */
export function daisGroundY(x: number, z: number): number {
  const sd = STEPS.depth * K;
  for (const p of TEAM_POINTS) {
    const r = Math.hypot(x - p.dais.x, z - p.dais.z);
    if (r < MAP.daisR) return DAIS_H;
    const k = Math.floor((r - MAP.daisR) / sd);
    if (k < STEPS.n) return DAIS_H * (STEPS.n - k) / (STEPS.n + 1);
  }
  return 0;
}

export type ZoneKind = 'ore' | 'pickaxe' | 'snack' | 'cat' | 'wardrobe';
export interface Zone { kind: ZoneKind; pos: THREE.Vector3; r: number; label: string; ore?: OreNode }
/** 광석 하나: index = mine.oreSpots / mine.ores 의 번호 */
export interface OreNode { index: number; type: OreType; hp: number; respawn: number }
export const oreHp = (t: OreType): number => RULES.town.ore.hp[t]; // 광석 숫자는 shared/rules.ts town
export const ORE_VALUE: Record<OreType, number> = RULES.town.ore.value;
/** 단 옆 깃발: obj = 배율(K) 그룹 안의 묶음(세계 좌표 / K), ang = 단 가운데 기준 각도(라디안, mapFlags 약속) */
export interface Flag { obj: THREE.Group; ang: number }
/** 원 모양 막힘(건물·바위) */
export interface Blocker { x: number; z: number; r: number }
/** 팀 하나의 단 묶음: 방석('cushion' / 'cushion1') · 깃발 */
export interface TeamAltar { cushion: THREE.Group; flags: Flag[] }

export function buildWorld(scene: THREE.Scene) {
  const zones: Zone[] = [];
  const blockers: Blocker[] = [];
  const world = new THREE.Group(); world.scale.setScalar(K); scene.add(world); // 단·방석·깃발(K 전 값)

  // 광산: 실제 m 단위라 scene 에 바로. 입구 (0,-34) 남쪽을 봄, 굴은 북쪽(mapMineXf.ts)
  const area = createMineArea(scene, MAP.mine.x, MAP.mine.z);

  // 땅: 광산 산 둘레만큼 구멍을 내야 내리막 갱도가 땅에 가려지지 않는다(모양 y = -z)
  const gs = new THREE.Shape([new THREE.Vector2(-260, -270), new THREE.Vector2(260, -270), new THREE.Vector2(260, 260), new THREE.Vector2(-260, 260)]);
  gs.holes.push(new THREE.Path(area.footprint.map(([x, z]) => new THREE.Vector2(x, -z))));
  const gm = new THREE.MeshStandardMaterial({ color: 0x9cc46a, roughness: 0.9 });
  const ground = new THREE.Mesh(new THREE.ShapeGeometry(gs).rotateX(-Math.PI / 2), SOFT ? soften(gm, { rim: 0, pastel: 0.15 }) : gm); // ?soft=1 시험
  ground.receiveShadow = true; scene.add(ground);

  // 마을(길·광장·집·소품·나무·호수·뒷마당 언덕·숲·먼 산). 광산 산 위에는 숲을 두지 않는다
  const H = MINE_SHAPE.HILL;
  const inHill = (x: number, z: number, m: number) => ((x - MAP.mine.x) / (H.rx + m)) ** 2 + ((z - MAP.mine.z - H.cz) / (H.rz + m)) ** 2 < 1;
  const town = buildTown(scene, { daisH: DAIS_H, daisFoot: MAP.daisR + STEPS.n * STEPS.depth * K, inHill });
  blockers.push(...town.blockers);

  // ── 냥님 돌 단 둘(팀 0 서 · 팀 1 동): 언덕 앞면(x ±40) 밖으로 튀어나온 앞 반원 + 계단. 깃발은 단 양옆(걷는 땅 쪽)에
  const teams: TeamAltar[] = TEAM_POINTS.map((p) => {
    const cut = (Math.abs(p.dais.x) - WALK.maxX) / K; // 언덕 앞면의 로컬 z
    const flagSpots: [number, number][] = [[-7.4, cut + 0.5], [7.4, cut + 0.5], [-9.8, cut + 0.5], [9.8, cut + 0.5]];
    const altar = createAltar({
      x: p.dais.x / K, z: p.dais.z / K, yaw: p.yaw, daisR: MAP.daisR / K, daisH: DAIS_H / K, cut, team: p.team,
      cushion: { x: p.body1.x / K, z: p.body1.z / K }, flagSpots,
    });
    world.add(altar.root);
    const flags = altar.flagObjs.map((obj) => {
      blockers.push({ x: obj.position.x * K, z: obj.position.z * K, r: 0.8 });
      return { obj, ang: Math.atan2(-(obj.position.z - p.dais.z / K), obj.position.x - p.dais.x / K) };
    });
    return { cushion: altar.cushion, flags };
  });
  // 조공 자리: 처음엔 주황 냥님 얼굴 앞. 위치·크기는 mapLab(냥님 슬롯)이 매 프레임 내 팀 냥님에 맞춰 옮긴다
  const face = TEAM_POINTS[0].face;
  zones.push({ kind: 'cat', pos: new THREE.Vector3(face.x, 0, face.z), r: 4.5, label: '바치기' });

  // ── 광산 광석: 이미 실제 좌표(m). 광석 막힘 원은 광산 로컬 막기(area.constrain)가 따로 쓴다
  area.mine.oreSpots.forEach((s, i) => {
    const w = area.toWorld(s.pos.x, s.pos.z);
    const node: OreNode = { index: i, type: s.type, hp: oreHp(s.type), respawn: 0 };
    zones.push({ kind: 'ore', pos: new THREE.Vector3(w.x, 0, w.z), r: RULES.town.ore.reach, label: '캐기', ore: node });
  });
  const sg = area.toWorld(0, 4);
  sign(scene, '광산', sg.x, 9.6, sg.z, 1.8);

  // ── 가게(코드로 만든 모델, m). 자리·방향·계산대는 SHOPS. label = 폰 큰 행동 단추 글자(누르면 하는 행동)
  placeShop(scene, createPickaxeShop(), SHOPS.pickaxe, 'pickaxe', '올리기', 4.4, zones, blockers);
  sign(scene, '곡괭이 상점', SHOPS.pickaxe.at.x, 9.4, SHOPS.pickaxe.at.z, 2.0);
  placeShop(scene, createSnackShop(), SHOPS.snack, 'snack', '사기', 4.8, zones, blockers);
  sign(scene, '진상품 가게', SHOPS.snack.at.x, 9.4, SHOPS.snack.at.z, 2.0);
  // 집사 옷장 둘(같은 모델을 두 번, 모양은 한 벌을 나눠 씀). 어느 팀이든 가까운 쪽을 쓴다
  const wd = createWardrobe();
  SHOPS.wardrobes.forEach((w, i) => {
    placeShop(scene, i ? { ...wd, group: wd.group.clone() } : wd, w, 'wardrobe', '정장', RULES.outfit.reach, zones, blockers);
    sign(scene, '집사 옷장', w.at.x, 5.6, w.at.z, 1.3);
  });
  return { zones, blockers, area, flags: teams[0].flags, teams, terrainY: town.terrainY };
}

/** 가게 모델을 SHOPS 자리에 놓고, 계산대 앞 행동 구역(SHOPS.counter)과 막힘 원을 세계 좌표로 넣는다 */
function placeShop(scene: THREE.Scene, shop: ShopBuild, at: Shop, kind: ZoneKind, label: string, r: number, zones: Zone[], blockers: Blocker[]) {
  const { x, z } = at.at, rotY = at.rot;
  shop.group.position.set(x, 0, z); shop.group.rotation.y = rotY; scene.add(shop.group);
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const toWorld = (lx: number, lz: number) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c });
  zones.push({ kind, pos: new THREE.Vector3(at.counter.x, 0, at.counter.z), r, label });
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

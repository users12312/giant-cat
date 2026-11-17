// 광장 짓기(docs/광장-설계.md): 둥근 돌 광장(길 셰이더) · 가운데 고양이 돌 단·방석 · 북 놀이 문 다섯(1층 열림, 2~5층 잠김) · 남 호수·나루 둘 ·
// 동 옷장 가게 · 서 기록판 · 둘레 가로등·꽃·벤치·울타리 · 바깥 고리 집 넷과 나무 · 가장자리 숲 · 먼 산(그림 띠). 마을 부품(src/world/**)을 다시 씀.
// 몸체는 3×3 칸으로 나눠 합침(화면 밖 칸은 안 그림) + 불빛 1번. 흔들리는 천·나비·물 반짝임·문 빛은 hubLife.ts.
import * as THREE from 'three';
import { Kit, M, rng, solidMat, glowMat, dropGroundFaces } from '../../src/world/shops/kit';
import { buildGround, buildGrass, makePathField, type Seg } from '../../src/world/town/ground';
import { bakeLook } from '../../src/world/town/look';
import { buildPond } from '../../src/world/town/pond';
import { buildForest } from '../../src/world/town/forest';
import { buildBackdrop } from '../../src/world/town/backdrop';
import { createBackdrop2d } from '../../src/world/town/backdrop2d';
import { cushionMesh } from '../../src/world/town/altar';
import { cottage } from '../../src/world/town/houses';
import { lampPost, bench, fenceRun, rocks } from '../../src/world/town/props';
import { planter } from '../../src/world/town/plaza';
import { flowerBush, flowerBarrel } from '../../src/world/town/dense';
import { roundTree, pine, bush } from '../../src/world/town/trees';
import { RULES } from '../../shared/rules';
import { PLAZA, CAT_C, DAIS_R, GATES, POND, CLOSET, BOARD, BLOCKERS, CLIMB_DOOR, inWater } from './hubPlace';
import { catDais, gateArch, closetShop, recordBoard, LAYER_COL, type Deco } from './hubBuild';

const H = RULES.hub;
/** 방석 색(아래·가운데·위): 따뜻한 빨강(참고그림 앞마당) */
const CUSH = [0x9a3434, 0xc4473f, 0xd9604f] as const;
const CUSH_TOP = 0.52; // 방석 모델 윗면 높이(altar.ts 단면 가운데 둘레)

export interface HubWorld {
  /** 고양이가 앉는 높이(방석 윗면) */
  seatY: number;
  deco: Deco;
  /** 1층 문 빛(문 안쪽 반원) 자리 */
  portal: { x: number; z: number; y: number; r: number; yaw: number };
  /** 옷장 가게 받침 위(꾸미기 입은 고양이 자리) */
  mannequin: { x: number; z: number };
  water: THREE.Mesh | null;
  tris: number; draws: number;
}

/** 길: 광장에서 북서(꼬리 뺏기 문)·남(나루 둘)·동(옷장)·서(기록판). 광장 가장자리 → 문·가게 앞 */
const edge = (x: number, z: number, k = PLAZA.r - 1) => { const L = Math.hypot(x, z) || 1; return [(x / L) * k, (z / L) * k] as const; };
function paths(): Seg[] {
  const S: Seg[] = [], seg = (x1: number, z1: number, x2: number, z2: number, w: number) => S.push({ x1, z1, x2, z2, w });
  const tg = GATES[0], te = edge(tg.x, tg.z);
  seg(te[0], te[1], tg.x - Math.sin(tg.yaw) * 0.5, tg.z - Math.cos(tg.yaw) * 0.5, 4.6);
  for (const [px, pz] of POND.piers) seg(px * 0.4, PLAZA.r - 1, px, pz + 0.3, 3.2);
  for (const b of [CLOSET, BOARD]) { const e = edge(b.front.x, b.front.z); seg(e[0], e[1], b.front.x + (b.front.x - b.at.x) * -0.25, b.front.z + (b.front.z - b.at.z) * -0.25, 4.4); }
  for (const gt of GATES.slice(1)) { const k = 0.82; seg(gt.x * k, gt.z * k + 0.5, gt.x * 0.96, gt.z * 0.96, 2.6); } // 잠긴 문 앞 짧은 샛길
  return S;
}

export function buildHubWorld(scene: THREE.Scene): HubWorld {
  const rand = rng(1118), g = new Kit(rand, 0);
  const deco: Deco = { banners: [], bunts: [], blockers: [] };
  // 3×3 칸 Kit(경계 x·z = ±12)
  const E = [-12, 12], cell = (v: number) => E.filter((c) => v >= c).length;
  const kits = Array.from({ length: 9 }, () => new Kit(rand, 0.04));
  const R = (x: number, z: number) => kits[cell(x) + cell(z) * 3];
  const tag = (t: string) => { for (const k of kits) k.tag = t; g.tag = t; }; // 삼각형을 부분별로 세기(콘솔 [hub] parts)

  // ── 가운데 돌 단(고양이 몸 가운데) + 방석
  tag('dais');
  const daisH = catDais(R(0, 0), g, deco, CAT_C.x, CAT_C.z, DAIS_R);
  const cs = (DAIS_R - 0.5) / 1.74, ch = 1.45; // 통통한 방석(납작한 원판처럼 안 보이게)
  const cush = new THREE.Mesh(cushionMesh(CUSH), solidMat());
  cush.name = 'hub-cushion'; cush.receiveShadow = true;
  cush.position.set(CAT_C.x, daisH, CAT_C.z); cush.scale.set(cs, ch, cs);
  scene.add(cush);
  const seatY = daisH + CUSH_TOP * ch;

  // ── 놀이 문 다섯
  tag('gates');
  let portal = { x: 0, z: 0, y: 0, r: 1, yaw: 0 };
  for (const gt of GATES) {
    const open = gt.layer === 1;
    const p = gateArch(R(gt.x, gt.z), g, deco, { x: gt.x, z: gt.z, yaw: gt.yaw, lift: gt.lift, s: gt.s, col: LAYER_COL[gt.layer - 1], open });
    if (open) portal = { x: gt.x, z: gt.z, y: p.portalY, r: p.portalR, yaw: gt.yaw };
  }

  // 오르기 문(주 놀이: 고양이 앞발 바로 앞, 분홍·금 아치. 문 안은 비워 앞발이 보이게 — 빛 발자국·바닥 빛은 hubLife)
  const climbArch = gateArch(R(CLIMB_DOOR.x, CLIMB_DOOR.z), g, deco, { x: CLIMB_DOOR.x, z: CLIMB_DOOR.z, yaw: CLIMB_DOOR.yaw, lift: 0, s: CLIMB_DOOR.s, col: 0xff8fb1, open: true });
  { // 아치 안쪽 테두리 빛(금빛 줄) + 기둥 안쪽 빛 줄: 주 놀이 문이 멀리서도 또렷하게
    const k = CLIMB_DOOR.s, half = 2.5 * k, pr = 0.5 * k, ph = 4.0 * k, rr = half - 0.42 * k * 0.95;
    g.push(M([CLIMB_DOOR.x, 0, CLIMB_DOOR.z], 1, [0, CLIMB_DOOR.yaw, 0]));
    g.add(new THREE.TorusGeometry(rr, 0.075, 4, 18, Math.PI), 0xffe08a, M([0, climbArch.portalY, 0.22]), 0);
    for (const sx of [-1, 1]) g.add(new THREE.BoxGeometry(0.1, ph * 0.9, 0.1), 0xffe08a, M([sx * (half - pr - 0.04), 0.5 * k + ph * 0.5, 0.22]), 0);
    g.pop();
  }

  // ── 옷장 가게(동) · 기록판(서)
  tag('shops');
  const mannequin = closetShop(R(CLOSET.at.x, CLOSET.at.z), g, deco, CLOSET.at.x, CLOSET.at.z, CLOSET.yaw);
  recordBoard(R(BOARD.at.x, BOARD.at.z), g, deco, BOARD.at.x, BOARD.at.z, BOARD.yaw);

  tag('ring');
  // ── 광장 둘레: 가로등 여덟(길 입구 사이) + 가로등 사이 줄 깃발(남쪽 호수 쪽 둘은 비움: 고양이를 볼 때 앞을 가리지 않게)
  const lamps: [number, number, number][] = [];
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2, x = Math.sin(a) * (PLAZA.r - 0.8), z = Math.cos(a) * (PLAZA.r - 0.8);
    lampPost(R(x, z), g, x, z); lamps.push([x, 3.0, z]); deco.blockers.push({ x, z, r: 0.35 });
  }
  for (let i = 0; i < 8; i++) {
    const a = lamps[i], b = lamps[(i + 1) % 8], mz = (a[2] + b[2]) / 2;
    if (mz > -4 || i === 3 || i === 4) continue; // 북쪽 호만(놀이 문 길 위 한 줄도 비움),(옆·남쪽은 고양이를 볼 때 줄이 어지럽게 겹쳐 보여 비움)
    deco.bunts.push({ a: [a[0], 2.85, a[2]], b: [b[0], 2.85, b[2]], sag: 0.8, cols: i % 2 ? [0xe8803a, 0xffd36a, 0xf7ecd6] : [0x7cc0e8, 0xffd36a, 0xf7ecd6] });
  }
  // 꽃 화분·벤치·꽃 덤불: 광장 가장자리 바깥(길 입구는 비움)
  const ang = (x: number, z: number) => Math.atan2(x, z), gaps = [0, ang(GATES[0].x, GATES[0].z), ang(CLOSET.at.x, CLOSET.at.z), ang(BOARD.at.x, BOARD.at.z)];
  const open = (a: number) => gaps.some((o) => Math.abs(Math.atan2(Math.sin(a - o), Math.cos(a - o))) < 0.32) || Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.55;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + 0.05;
    if (open(a)) continue;
    const r = PLAZA.r + 1.0, x = Math.sin(a) * r, z = Math.cos(a) * r, yaw = a + Math.PI;
    if (i % 3 === 0) bench(R(x, z), x, z, yaw);
    else if (i % 3 === 1) planter(R(x, z), x, z, yaw + Math.PI / 2, [0xf4a3b5, 0xfff1a8, 0xffffff, 0xffc27a], 1.6);
    else flowerBush(R(x, z), rand, x, z, 1.1);
    deco.blockers.push({ x, z, r: 0.8 });
  }
  // 광장 안 쉼터 넷(대각선): 고양이를 보는 벤치 + 양옆 꽃 통 — 넓은 돌바닥이 휑하지 않게
  for (const a of [0.8, -0.8, Math.PI - 0.75, Math.PI + 0.42]) { // 북서 하나는 꼬리 뺏기 문 길을 비켜 안쪽으로
    const r = 12.2, x = CAT_C.x + Math.sin(a) * r, z = CAT_C.z + Math.cos(a) * r, yaw = Math.atan2(CAT_C.x - x, CAT_C.z - z);
    bench(R(x, z), x, z, yaw);
    for (const sd of [-1, 1]) { const bx = x + Math.cos(yaw) * sd * 1.45, bz = z - Math.sin(yaw) * sd * 1.45; flowerBarrel(R(bx, bz), bx, bz, (sd + 2) % 3); }
    deco.blockers.push({ x, z, r: 1.3 });
  }
  // 바깥 낮은 나무 울타리(호수 쪽은 트임)
  tag('fence');
  for (let i = 0; i < 20; i++) {
    const a0 = (i / 20) * Math.PI * 2, a1 = ((i + 1) / 20) * Math.PI * 2, rr = H.walkR + 0.4;
    const mz = Math.cos((a0 + a1) / 2) * rr;
    if (mz > 14 || mz < -rr * 0.45) continue; // 호수 쪽 트임 · 북쪽은 문·집이 가려서 생략
    fenceRun(R(Math.sin(a0) * rr, mz), rand, Math.sin(a0) * rr, Math.cos(a0) * rr, Math.sin(a1) * rr, Math.cos(a1) * rr, 3.0);
  }

  // ── 바깥 고리 집 넷(고양이 쪽을 봄) + 사이 나무
  tag('homes');
  const face = (x: number, z: number) => Math.atan2(-x, -z);
  const homes: [number, number][] = [[-25.5, 15], [25.5, 15]]; // 북쪽은 잠긴 문이 집 자리를 대신함(폰 삼각형)
  homes.forEach(([x, z], i) => cottage(R(x, z), g, { x, z, rot: face(x, z), w: 5.6, d: 4.6, h: 2.8, rh: 1.9, wall: i ? 0xf6ebd2 : 0xf5e9cf, roof: i ? 0xbf5a3a : 0xc9633f, accent: 0x8a5a34, ears: true, lamp: true }));

  tag('trees');
  const trees: [number, number, number][] = [[-30, -6, 1.2], [30, -6, 1.25], [-11, -30, 1.1], [11, -30, 1.1], [-29, 5, 1.0], [29, 6, 1.0], [-28, -15, 1.0], [28, -15, 1.05], [-21, 25, 1.1], [21, 25, 1.1], [-3.5, -31, 0.9], [4, -32, 1.0]];
  for (const [x, z, s] of trees) (Math.abs(x) > 25 && z < 0 && rand() < 0.5 ? pine : roundTree)(R(x, z), rand, x, z, s);
  for (let i = 0; i < 14; i++) { const a = rand() * Math.PI * 2, r = 26.5 + rand() * 3; const x = Math.sin(a) * r, z = Math.cos(a) * r; if (!inWater(x, z, 1.15)) bush(R(x, z), rand, x, z, 0.8 + rand() * 0.5); }
  for (const [x, z] of [[-13, 21.5], [13, 21.5], [-17.5, 18], [17.5, 18]]) flowerBarrel(R(x, z), x, z, Math.round(rand() * 3));
  rocks(R(-15, 24), rand, -15, 24, 0.9); rocks(R(15, 24.5), rand, 15, 24.5, 0.8);

  // ── 호수(물 1번) + 나루 둘 + 나루 등불
  tag('pond');
  buildPond(scene, R(0, POND.z), rand, POND, (x, z) => lampPost(R(x, z), g, x, z));
  const water = scene.getObjectByName('pond-water') as THREE.Mesh | null;

  // ── 합치기(칸마다 1번 + 불빛 1번)
  const parts: Record<string, number> = {};
  for (const k of [...kits, g]) for (const [t, n] of Object.entries(k.stats)) parts[t] = (parts[t] ?? 0) + Math.round(n);
  console.info('[hub] parts', JSON.stringify(parts));
  let tris = 0, draws = 0;
  kits.forEach((k, i) => {
    if (!k.count) return;
    const geo = dropGroundFaces(k.build()); bakeLook(geo);
    const m = new THREE.Mesh(geo, solidMat()); m.receiveShadow = true; m.name = 'hub-body' + i;
    scene.add(m); tris += geo.attributes.position.count / 3; draws++;
  });
  const glow = new THREE.Mesh(g.build(), glowMat()); glow.name = 'hub-glow'; scene.add(glow); draws++;
  tris += glow.geometry.attributes.position.count / 3;

  // ── 땅(길 셰이더) · 풀포기·꽃
  const segs = paths(), field = makePathField(segs, [{ x: PLAZA.x, z: PLAZA.z, rx: PLAZA.r, rz: PLAZA.r }]);
  const G = { x0: -44, x1: 44, z0: -44, z1: 46 };
  const paws: [number, number, number][] = []; // 바닥 발자국 무늬는 없음: 오르기 문까지 빛 발자국(hubGlow)이 대신
  const ground = buildGround({ ...G, field, paws, base: 0x8fbc62, segs, disc: { x: PLAZA.x, z: PLAZA.z, r: PLAZA.r, fountainR: DAIS_R + 1.1 } });
  const grass = buildGrass({ x0: -30, x1: 30, z0: -30, z1: 28, tufts: 60, flowerPatches: 14,
    bedOk: (x, z) => field(x, z) > 0.8 && field(x, z) < 3.5 && !inWater(x, z, 1.2) && Math.hypot(x, z) < 27,
    ok: (x, z) => field(x, z) > 1.0 && !inWater(x, z, 1.15) && Math.hypot(x, z) < 30 });
  scene.add(ground.mesh, grass.group); draws += 3;
  tris += ground.tris + grass.tris;

  // ── 가장자리 숲(둥근 땅·집 고리 바깥, 호수 뒤는 조금 멀리) + 먼 산·그림 띠
  const dist = (x: number, z: number) => (inWater(x, z, 1.25) ? -1 : Math.hypot(x, z) - 31);
  const forest = buildForest(scene, { area: { x0: -80, x1: 80, z0: -80, z1: 80 }, dist, center: { x: 0, z: 0 },
    start: (x, z) => (z > 20 ? 6 : 1.5), y: () => 0, floorSkip: (x, z) => x > G.x0 && x < G.x1 && z > G.z0 && z < G.z1 });
  tris += forest.tris; draws += forest.draws;
  const back = buildBackdrop(), back3d = new THREE.Group(); back3d.add(back.mesh); scene.add(back3d);
  createBackdrop2d(scene, () => { back.mesh.visible = false; });
  draws += 1;

  BLOCKERS.length = 0; BLOCKERS.push(...deco.blockers);
  for (const [x, z] of homes) BLOCKERS.push({ x, z, r: 3.4 });
  console.info('[hub] world tris', Math.round(tris), 'draws', draws, 'forest', forest.tris);
  return { seatY, deco, portal, mannequin, water, tris: Math.round(tris), draws };
}

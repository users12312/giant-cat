// 마을 꾸미기(한 맵 대결, 냥님·상점·광산 빼고): 땅 무늬·벽돌길, 광장, 집·소품·나무(좌우 거울, townDeco.ts), 호수(pond.ts),
// 냥님 뒷마당 언덕(terrace.ts), 가장자리 숲(forest.ts), 먼 산. 좌표는 모두 세상 m, 자리는 shared/mapPoints.ts.
// 마을 몸체는 4×5 칸으로 나눠 그린다 → 화면 밖 칸은 통째로 안 그림. 불빛은 한 덩어리.
import * as THREE from 'three';
import { Kit, rng, solidMat, glowMat, dropGroundFaces } from '../shops/kit';
import { buildGround, buildGrass, makePathField, type Seg, type Plaza } from './ground';
import { buildBackdrop } from './backdrop';
import { buildForest } from './forest';
import { createBackdrop2d } from './backdrop2d';
import { bakeLook } from './look';
import { buildPond } from './pond';
import { buildTerraces, type TerraceOpt } from './terrace';
import { placeDeco } from './townDeco';
import { lampPost } from './props';
import { WALK, PLAZA, TEAM_POINTS, MINE, POND } from '../../../shared/mapPoints';

export interface TownOpt {
  daisH: number; // 돌 단·뒷마당 언덕 높이(m)
  daisFoot: number; // 단 가운데에서 계단 바깥 끝까지(m). 풀포기·발자국을 여기 안에 두지 않는다
  inHill: (x: number, z: number, margin: number) => boolean; // 광산 산 위인가(나무·숲 바닥 금지)
}
export interface TownBlocker { x: number; z: number; r: number }

/** 호수 자리(임시: 화면 상수. 3단계 낚시 때 shared/mapPoints.ts 로 옮긴다). 계획서 1장 호수 (0,46) · 나루 (±10, 35.5) */
export { POND };

/** 벽돌길(선분 + 너비). 광장에서 네 방향: 북(가게 사이 샛길 → 광산), 서·동(큰길 → 단), 남(호수). AI 길목(shared/aiBrain.ts)과 같은 선 */
export function roadSegs(): Seg[] {
  const S: Seg[] = [];
  const seg = (x1: number, z1: number, x2: number, z2: number, w: number) => S.push({ x1, z1, x2, z2, w });
  seg(MINE.door.x, MINE.door.z + 0.6, MINE.door.x, -25, 9); // 광산 앞마당
  seg(0, 3, 0, -1.5, 7); // 진상품 가게 앞
  seg(-22, 2.5, 22, 2.5, 5); // 큰길(가게 줄 앞, 두 단 사이)
  seg(0, PLAZA.z + 8, 0, POND.z - POND.rz - 1.5, 4.6); // 남쪽 호수 길
  seg(-11.5, 34, 11.5, 34, 3.6); // 호숫가 길(나루 둘)
  for (const s of [1, -1]) {
    const X = (x: number) => s * x;
    seg(0, -29, X(-12), -22, 4); // 광산 앞 → 가게 줄 북쪽 마당
    seg(X(-12), -22, X(-7.5), -14, 3.6);
    seg(X(-7.5), -14, X(-7.5), 2, 3.6); // 가게 사이 샛길(x ±7.5)
    seg(X(-22), 2.5, X(-31), -7.5, 5); // 큰길 → 단 앞
    seg(X(-15), -4, X(-15), 2.5, 4); // 옷장 앞
    seg(X(-30.5), -12.5, X(-26), -22, 3.4); // 단 북쪽 → 광산 쪽 마당
    seg(X(-26), -22, X(-12), -22, 3.4);
  }
  return S;
}

/** Plaza fountain (cat statue + basin) as its own mesh: lab/mapCamera.ts fades it when it stands between me and the camera. */
export const plazaStatue: { mesh: THREE.Mesh | null } = { mesh: null };

export function buildTown(scene: THREE.Scene, o: TownOpt) {
  const rand = rng(2026), g = new Kit(rand, 0);
  const blockers: TownBlocker[] = [];
  const segs = roadSegs();
  const plazas: Plaza[] = [{ x: PLAZA.x, z: PLAZA.z, rx: PLAZA.r, rz: PLAZA.r }];
  const field = makePathField(segs, plazas);

  // 구역 Kit: 가로 4칸(x 경계 -20·0·20) × 세로 5칸(z 경계 -20·0·20·40). 폰 세로 화면은 옆 시야가 좁아(약 30°) 칸이 작을수록 화면 밖 칸을 많이 안 그림
  const XS = [-20, 0, 20], ZS = [-20, 0, 20, 40], cell = (v: number, e: number[]) => e.filter((c) => v >= c).length;
  const kits = Array.from({ length: (XS.length + 1) * (ZS.length + 1) }, () => new Kit(rand, 0.04));
  const R = (x: number, z: number) => kits[cell(x, XS) + cell(z, ZS) * (XS.length + 1)];
  const statueKit = new Kit(rand, 0.04);
  placeDeco({ R, g, rand, blockers, statue: statueKit });
  blockers.push(...buildPond(scene, R(-1, POND.z), rand, POND, (x, z) => lampPost(R(x, z), g, x, z)));

  // ── 합쳐서 메시로(구역마다 1번 + 불빛 1번)
  let bodyTris = 0, bodyDraws = 0;
  kits.forEach((k, i) => {
    if (!k.count) return;
    bodyDraws++;
    const geo = dropGroundFaces(k.build()); bakeLook(geo); // 땅에 붙은 밑면 빼기 · 가짜 그늘·채도 굽기
    const body = new THREE.Mesh(geo, solidMat()); body.receiveShadow = true; body.name = 'town-body' + i;
    scene.add(body); bodyTris += geo.attributes.position.count / 3;
  });
  const glow = new THREE.Mesh(g.build(), glowMat()); glow.name = 'town-glow';
  if (statueKit.count) {
    const sg = dropGroundFaces(statueKit.build()); bakeLook(sg);
    const st = new THREE.Mesh(sg, solidMat()); st.receiveShadow = true; st.name = 'plaza-statue';
    scene.add(st); plazaStatue.mesh = st; bodyTris += sg.attributes.position.count / 3; bodyDraws++;
  }

  // ── 땅: 걷는 땅 덮개(길 셰이더) — 북쪽 끝은 광산 입구 선까지만(그 너머는 산 밑 갱도라 덮으면 안 됨)
  const paws: [number, number, number][] = [];
  for (const s of [1, -1]) for (let i = 0; i < 5; i++) { // 큰길에서 단으로 가는 발자국 줄(냥님 쪽을 봄)
    const t = 0.25 + i * 0.16, x = -22 - 9 * t, z = 2.5 - 10 * t, off = i % 2 ? 0.55 : -0.55;
    paws.push([s * (x + off * 0.743), z - off * 0.669, s * 0.733]);
  }
  const G = { x0: WALK.minX - 6, x1: WALK.maxX + 6, z0: MINE.door.z + 0.4, z1: WALK.maxZ + 6 };
  const ground = buildGround({ ...G, field, paws, base: 0x9cc46a, segs, disc: { x: PLAZA.x, z: PLAZA.z, r: PLAZA.r, fountainR: 2.7 } });
  const nearDais = (x: number, z: number) => TEAM_POINTS.some((p) => Math.hypot(x - p.dais.x, z - p.dais.z) < o.daisFoot + 1);
  const inPond = (x: number, z: number, k: number) => ((x - POND.x) / (POND.rx * k)) ** 2 + ((z - POND.z) / (POND.rz * k)) ** 2 < 1;
  const grass = buildGrass({
    x0: WALK.minX, x1: WALK.maxX, z0: WALK.minZ, z1: WALK.maxZ, tufts: 70, flowerPatches: 12,
    bedOk: (x, z) => field(x, z) > 0.9 && field(x, z) < 1.9 && !nearDais(x, z) && !inPond(x, z, 1.2),
    ok: (x, z) => field(x, z) > 1.2 && !nearDais(x, z) && !inPond(x, z, 1.15) && z > MINE.door.z + 1,
  });

  // ── 냥님 뒷마당 언덕(단 높이, 앞면 x ±40 옹벽) — 뒷마당(TEAM_POINTS.backyard)보다 3m 넉넉히 평평
  const yard = TEAM_POINTS[0].backyard;
  const TO: TerraceOpt = { h: o.daisH, front: -yard.maxX, back: -yard.minX + 3, z0: yard.minZ - 3, z1: yard.maxZ + 3, slope: 10 };
  const terr = buildTerraces(scene, TO);

  // ── 숲: 걷는 땅·언덕 윗면 바깥, 광산 산 위는 빼고. 남쪽은 카메라를 가리지 않게 조금 멀리서(호수 뒤는 가까이)
  const rectD = (b: { minX: number; maxX: number; minZ: number; maxZ: number }, x: number, z: number) =>
    Math.hypot(Math.max(0, b.minX - x, x - b.maxX), Math.max(0, b.minZ - z, z - b.maxZ));
  const top = { minX: TO.front, maxX: TO.back, minZ: TO.z0, maxZ: TO.z1 };
  const topW = { ...top, minX: -TO.back, maxX: -TO.front };
  const dist = (x: number, z: number) => (o.inHill(x, z, 3) ? -1 : Math.min(rectD(WALK, x, z), rectD(top, x, z), rectD(topW, x, z)));
  const forest = buildForest(scene, {
    area: { x0: -165, x1: 165, z0: -140, z1: 140 }, dist, center: { x: 0, z: 8 },
    start: (x, z) => (z > WALK.maxZ ? (Math.abs(x) < POND.rx + 4 ? 2.5 : 9) : 4.5),
    y: (x, z) => terr.height(x, z),
    floorSkip: (x, z) => (x > G.x0 && x < G.x1 && z > G.z0 && z < G.z1) || o.inHill(x, z, 0) || terr.height(x, z) > 0.4,
  });

  const back = buildBackdrop();
  // 3D 먼 산은 묶음 안에 둔다: mapLab 이 마을 묶음의 visible 을 매 프레임 다시 쓰므로, 숨길 때는 안쪽 mesh 를 숨긴다
  const back3d = new THREE.Group(); back3d.name = 'town-backdrop3d'; back3d.add(back.mesh);
  scene.add(ground.mesh, grass.group, glow, back3d);
  // 먼 풍경 2D 그림 띠(public/backdrop): 첫 화면 뒤에 받고, 다 받으면 3D 먼 산을 숨김. ?bd=3d 면 3D 그대로
  createBackdrop2d(scene, () => { back.mesh.visible = false; });
  const tri = (m: THREE.Mesh) => m.geometry.attributes.position.count / 3;
  const stats = { ground: ground.tris, grass: Math.round(grass.tris), body: Math.round(bodyTris), glow: tri(glow), backdrop: Math.round(back.tris), forest: forest.tris, terrace: terr.tris };
  const tris = Object.values(stats).reduce((a, c) => a + c, 0);
  const draws = bodyDraws + 1 + 3 + 1 + terr.draws + forest.draws + 1; // 몸체(칸마다) · 불빛 · 땅·풀 2 · 먼 산 · 언덕 · 숲 · 호수 물
  if (typeof location !== 'undefined') console.info('[town] tris', tris, JSON.stringify(stats), 'trees', forest.trees, 'bushes', forest.bushes, 'draws', draws);
  return { blockers, tris, draws, stats, terrainY: terr.height };
}

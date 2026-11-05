// 마을 꾸미기(냥님·상점·광산 빼고): 땅 무늬·길, 오두막, 울타리, 소품, 나무, 먼 산.
// 좌표는 모두 세상 m. 그리기 호출 약 9번(땅 1, 풀 2, 몸체 1, 불빛 1, 먼 산 1). 먼 풍경 그림 띠(backdrop2d)가 뜨면 3D 먼 산 1번이 빠지고 그림 5번이 들어감.
import * as THREE from 'three';
import { Kit, rng, solidMat, glowMat } from '../shops/kit';
import { buildGround, buildGrass, makePathField, type Seg, type Plaza } from './ground';
import { cottage, roundCottage } from './houses';
import { fenceRun, lampPost, crate, cart, well, rocks, bench, logs, signpost, gatePillar } from './props';
import { roundTree, pine, bush } from './trees';
import { buildBackdrop } from './backdrop';
import { createBackdrop2d } from './backdrop2d';
import { bunkhouse, toolShed, bakeryStall, watchtower } from './houses2';
import { railStub, pickRack, orePile, mineLamp } from './mining';
import { fountain, plazaCurb, planter, noticeBoard } from './plaza';
import { bakeLook } from './look';
import { wallSeg, flowerBox, flowerBarrel, flowerBush } from './dense';

export interface TownOpt { K: number; halfW: number; north: number; south: number }
export interface TownBlocker { x: number; z: number; r: number }

export function buildTown(scene: THREE.Scene, o: TownOpt) {
  const { K, halfW, north, south } = o;
  const rand = rng(2026), s = new Kit(rand, 0.04), g = new Kit(rand, 0);
  const blockers: TownBlocker[] = [];
  const b = (x: number, z: number) => [x * K, z * K] as const; // 기본 배치 좌표(B) → m

  // ── 길: 큰길·광산길·가게길·광장 + 집 앞 샛길
  const segs: Seg[] = ([[0, 64 / K, 0, -12.5 / K, 4.6], [0, 14, -9, 8, 3.4], [-9, 8, -13, 8, 3.4], [0, 10, 9, 6, 3.4], [-9, 8, 9, 6, 3.4], [0, 19.5, -6.2, 17.2, 2.4]] as const)
    .map(([a, c, d, e, w]) => ({ x1: a * K, z1: c * K, x2: d * K, z2: e * K, w }));
  const plazas: Plaza[] = [{ x: 0, z: 5 * K, rx: 7.9, rz: 7.9 }];

  s.tag = '집';
  // ── 오두막(막힘 원은 기존 자리·크기 그대로): 앞(문)이 큰길을 봄
  const face = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);
  const H = {
    a: { x: -14.6, z: 57 }, c: { x: 14.8, z: 52.5 }, d: { x: 17.6, z: 34.5 }, e: { x: 11 * K, z: -2 * K },
  };
  cottage(s, g, { ...H.a, rot: face(H.a.x, H.a.z, 0, H.a.z - 5), w: 6.8, d: 5.4, h: 3.0, rh: 2.0, wall: 0xf5e9cf, roof: 0xc9633f, accent: 0x8a5a34, ears: true, lamp: true });
  roundCottage(s, g, { ...H.c, rot: face(H.c.x, H.c.z, 0, H.c.z - 6), r: 3.1, h: 2.9, wall: 0xf3dfba, roof: 0xd0704a, accent: 0x8a5a34 });
  cottage(s, g, { ...H.d, rot: face(H.d.x, H.d.z, 0, H.d.z + 2), w: 6.6, d: 5.2, h: 2.9, rh: 1.9, wall: 0xf6ebd2, roof: 0xbf5a3a, accent: 0x8a5a34, ears: true, lamp: true, flowers: [0xffc27a, 0xfff1a8, 0xf4a3b5] });
  cottage(s, g, { ...H.e, rot: face(H.e.x, H.e.z, 0, H.e.z + 4), w: 5.0, d: 4.2, h: 2.5, rh: 1.3, wall: 0xefd9b0, roof: 0xcf6b45, accent: 0x8a5a34, ears: true });
  for (const [h, r] of [[H.a, 2.4], [H.c, 2.4], [H.d, 2.4], [H.e, 1.8]] as const) blockers.push({ x: h.x, z: h.z, r: r * K });
  // 집 앞 샛길
  for (const h of Object.values(H)) segs.push({ x1: h.x + (h.x < 0 ? 4 : -4), z1: h.z, x2: 0, z2: h.z, w: 2.0 });
  const field = makePathField(segs, plazas);

  // ── 큰길 둘레 새 건물 4채: 길을 둘러싸고 막힘 원 추가(길·가게·광산길·계단 자리는 피함)
  s.tag = '새건물';
  const PZ = { x: 0, z: 5 * K }; // 광장 가운데
  bunkhouse(s, g, { x: -11, z: 48, rot: Math.PI / 2, w: 8 });
  for (const z of [45.4, 48, 50.6]) blockers.push({ x: -11, z, r: 2.4 });
  toolShed(s, g, { x: 11.8, z: 29.5, rot: -Math.PI / 2 });
  blockers.push({ x: 11.8, z: 29.5, r: 2.2 });
  bakeryStall(s, g, { x: -8.4, z: 5, rot: face(-8.4, 5, 0, 14) });
  blockers.push({ x: -8.4, z: 5, r: 2.2 });
  watchtower(s, g, { x: -13.5, z: -2, rot: face(-13.5, -2, 0, 6) });
  blockers.push({ x: -13.5, z: -2, r: 1.9 });

  s.tag = '광장';
  // ── 광장: 고양이 석상 분수, 돌 테두리, 꽃 화분, 게시판
  fountain(s, g, PZ.x, PZ.z); blockers.push({ x: PZ.x, z: PZ.z, r: 2.9 });
  plazaCurb(s, PZ.x, PZ.z, 7.7, (x, z) => Math.abs(x - PZ.x) < 2.9 || (Math.abs(z - 15) < 3 && Math.abs(x) > 5));
  for (const [x, z] of [[-6.4, 3], [6.4, 3], [-5.8, -4.5], [5.8, -4.5]] as const) {
    planter(s, x, z, 0, x < 0 ? [0xf4a3b5, 0xfff1a8] : [0xffc27a, 0xd7b6f0]); blockers.push({ x, z, r: 0.9 });
  }
  noticeBoard(s, 6.9, 26, 0); blockers.push({ x: 6.9, z: 26, r: 1.3 });

  s.tag = '꾸밈';
  // ── 빽빽하게: 큰길 양옆 낮은 돌담+꽃 상자(집 샛길·우물 자리는 비움), 광장 둘레 꽃 덤불·꽃 통, 집 앞 꽃 통
  const gaps = [57, 52.5, 48, 46, 34.5, 29.5];
  for (let z = 62, i = 0; z > 22; z -= 3.4, i++) {
    if (gaps.some((q) => Math.abs(z - q) < 1.9)) continue;
    for (const sx of [-1, 1]) {
      wallSeg(s, sx * 3.7, z, Math.PI / 2, 3.3);
      if ((i + (sx > 0 ? 1 : 0)) % 2 === 0) flowerBox(s, sx * 3.7, 0.62, z, Math.PI / 2, i);
      else if (i % 4 === 1) flowerBush(s, rand, sx * 4.8, z, 0.8);
    }
  }
  for (let i = 0; i < 7; i++) { // 광장 바깥 둘레 꽃 덤불
    const t = Math.PI * (0.62 + i * 0.095) + (i > 4 ? 0.3 : 0), r = 9.4;
    flowerBush(s, rand, PZ.x + Math.sin(t) * r, PZ.z + Math.cos(t) * r * 0.95, 0.85);
    flowerBush(s, rand, PZ.x - Math.sin(t) * r, PZ.z + Math.cos(t) * r * 0.95, 0.85);
  }
  for (const h of [H.a, H.c, H.d]) { const sg = h.x < 0 ? 1 : -1; flowerBarrel(s, h.x + sg * 3.9, h.z - 1.9, 1); flowerBarrel(s, h.x + sg * 3.9, h.z + 1.9, 3); }
  for (const [x, z, y] of [[-9.6, 2.2, 0], [9.6, 2.2, 0], [-7.6, 9.8, 0.4], [7.6, 9.8, 0.4]] as const) flowerBarrel(s, x, z, Math.round(x + z));
  bench(s, -5.2, 12, 0); bench(s, 5.2, 12, 0);

  s.tag = '울타리';
  // ── 울타리: 동쪽(남쪽 끝에서 광장 높이까지), 남쪽(대문 자리 비움)
  const fx = halfW + 0.5 * K, fz = south + 0.5 * K, gate = 6.2;
  fenceRun(s, rand, fx, fz, fx, -3 * K, 5.4);
  fenceRun(s, rand, fx, fz, gate + 0.8, fz, 5.4);
  fenceRun(s, rand, -gate - 0.8, fz, -halfW, fz, 5.4);
  gatePillar(s, g, gate, fz); gatePillar(s, g, -gate, fz);

  s.tag = '소품';
  // ── 소품
  for (const [x, z] of [[5.4, 58], [-5.4, 58], [5.4, 40], [-5.4, 40], [5.4, 24], [-5.4, 24], [7, -9], [-7, -9]]) lampPost(s, g, x, z);
  const hAd = (h: { x: number; z: number }, dx: number, dz: number) => [h.x + dx, h.z + dz] as const;
  const cr = (h: { x: number; z: number }, dx: number, dz: number, y: number, sz: number, yaw: number) => crate(s, h.x + dx, y, h.z + dz, sz, yaw);
  cr(H.a, 4.2, 2.6, 0, 0.85, 0.3); cr(H.a, 4.5, 3.6, 0, 0.7, -0.2); cr(H.a, 4.3, 2.8, 0.85, 0.6, 0.5);
  logs(s, ...hAd(H.a, -3.8, -2.4), 0.3);
  cr(H.d, -4.4, 2.0, 0, 0.8, 0.2);
  cart(s, rand, ...hAd(H.d, -4.8, -1.2), 1.4, g); railStub(s, H.d.x - 4.8, H.d.z - 1.2, 1.4 + Math.PI / 2, 3.2);
  logs(s, ...hAd(H.c, 4.0, 2.5), -0.4);
  cart(s, rand, -24, 22.5, 0.5, g); cart(s, rand, -26.5, 14, -0.4, g);
  // 광산 느낌: 광산 길가 레일 토막·곡괭이 걸이·버팀 광석 더미·광산 등
  railStub(s, -24, 22.5, 0.5 + Math.PI / 2, 3.6); railStub(s, -26.5, 14, -0.4 + Math.PI / 2, 3);
  pickRack(s, -15.5, 22.8, -0.55); blockers.push({ x: -15.5, z: 22.8, r: 1.0 });
  orePile(s, g, -21.5, 11.2, 0.2, rand); blockers.push({ x: -21.5, z: 11.2, r: 1.2 });
  mineLamp(s, g, -21.5, 19.2, 0); mineLamp(s, g, -21.5, 12.8, Math.PI); mineLamp(s, g, 4.2, 34, Math.PI);
  orePile(s, g, 21.5, 40, -1.3, rand); blockers.push({ x: 21.5, z: 40, r: 1.2 });
  pickRack(s, 10, 36.5, 0.2);
  well(s, 11, 46); blockers.push({ x: 11, z: 46, r: 1.4 });
  bench(s, -9, -14, Math.PI); bench(s, 9, -14, Math.PI); bench(s, -12, 8, Math.PI / 2); bench(s, 12, 8, -Math.PI / 2);
  signpost(s, 5.2, 31, 0.15);
  for (const [x, z, k] of [[-28, 52, 1], [-27, 5, 1.2], [30, -20, 1.3], [-28, -40, 1.4]] as const) rocks(s, rand, x, z, k);

  s.tag = '나무';
  // ── 나무·덤불: 울타리 바깥은 숲, 안쪽은 덤불 줄 + 집 곁 나무 몇 그루
  for (let z = south + 4; z > north; z -= 13) {
    const sk = 1 + rand() * 0.5;
    if (rand() < 0.5) pine(s, rand, fx + 3 + rand() * 3, z + rand() * 3, sk * 1.5, true); else roundTree(s, rand, fx + 3 + rand() * 3, z + rand() * 3, sk * 1.25);
    if (rand() < 0.15) pine(s, rand, fx + 9 + rand() * 4, z + rand() * 3, sk * 1.7, true);
  }
  for (let x = -halfW + 4; x < halfW + 14; x += 14) { // 남쪽 바깥은 멀리 두어 카메라를 가리지 않게
    if (rand() < 0.5) roundTree(s, rand, x + rand() * 3, south + 20 + rand() * 6, 1.3 + rand() * 0.5);
    else pine(s, rand, x + rand() * 3, south + 18 + rand() * 6, 1.8 + rand() * 0.5, true);
  }
  for (let x = -halfW - 5; x < halfW + 30; x += 12) pine(s, rand, x + rand() * 2, north - 4 - rand() * 4, 1.8 + rand() * 0.8, true); // 북쪽 숲
  for (let x = -halfW + 6; x < halfW - 4; x += 10) { // 북쪽 안쪽 가장자리
    if (Math.abs(x) < 8) continue;
    pine(s, rand, x + rand() * 3, north + 1.5 + rand() * 3, 1.3 + rand() * 0.5, true);
  }
  for (const [x, z] of [[-24, 62], [26, -30], [-27, -22], [-26, 28]] as const) { roundTree(s, rand, x, z, 1.1, 7); blockers.push({ x, z, r: 0.9 }); }
  for (let z = south - 1.5; z > -3 * K; z -= 13) bush(s, rand, halfW - 0.2 - rand() * 0.6, z + rand(), 0.9 + rand() * 0.4); // 동쪽 울타리 안쪽 덤불
  for (let x = -halfW + 2; x < halfW; x += 13) if (Math.abs(x) > gate + 1) bush(s, rand, x + rand(), south - 0.4 - rand() * 0.5, 0.9 + rand() * 0.4);
  for (const h of [H.a, H.c, H.d]) for (let i = 0; i < 2; i++) bush(s, rand, h.x + (rand() - 0.5) * 9, h.z + (h.z > 20 * K ? 3.6 : -3.6) + rand(), 0.8 + rand() * 0.4);

  // ── 합쳐서 메시로
  const bodyGeo = s.build(); bakeLook(bodyGeo); // 가짜 그늘·채도 굽기
  const body = new THREE.Mesh(bodyGeo, solidMat()); body.receiveShadow = true; body.name = 'town-body';
  const glow = new THREE.Mesh(g.build(), glowMat()); glow.name = 'town-glow';
  const paws: [number, number, number][] = [];
  for (let z = -1.5, i = 0; z > -12; z -= 2.1, i++) paws.push([i % 2 ? 0.7 : -0.7, z, 0]); // 제단 앞길에만 가지런한 발자국 줄
  const ground = buildGround({ x0: -halfW - 3, x1: halfW + 16, z0: north - 6, z1: south + 18, field, paws, base: 0x9cc46a, segs, disc: { x: PZ.x, z: PZ.z, r: 7.9, fountainR: 2.7 } });
  const grass = buildGrass({
    x0: -halfW, x1: halfW + 14, z0: north, z1: south + 14, tufts: 56, flowerPatches: 10,
    bedOk: (x, z) => field(x, z) > 0.9 && field(x, z) < 1.9 && Math.hypot(x, z - PZ.z) > 9.5,
    ok: (x, z) => field(x, z) > 1.2 && !(Math.hypot(x, z + 16 * K) < 10 * K && z < -8 * K),
  });
  const back = buildBackdrop();
  // 3D 먼 산은 묶음 안에 둔다: mapLab 이 마을 묶음의 visible 을 매 프레임 다시 쓰므로, 숨길 때는 안쪽 mesh 를 숨긴다
  const back3d = new THREE.Group(); back3d.name = 'town-backdrop3d'; back3d.add(back.mesh);
  scene.add(ground.mesh, grass.group, body, glow, back3d);
  // 먼 풍경 2D 그림 띠(public/backdrop): 첫 화면 뒤에 받고, 다 받으면 3D 먼 산을 숨김. ?bd=3d 면 3D 그대로
  createBackdrop2d(scene, () => { back.mesh.visible = false; });
  const tri = (m: THREE.Mesh) => m.geometry.attributes.position.count / 3;
  const stats = { ground: ground.tris, grass: Math.round(grass.tris), body: tri(body), glow: tri(glow), backdrop: Math.round(back.tris) };
  const tris = Object.values(stats).reduce((a, c) => a + c, 0);
  if (typeof location !== 'undefined') console.info('[town] tris', tris, JSON.stringify(s.stats), JSON.stringify(stats), 'draws 9');
  return { blockers, tris, draws: 9, stats };
}

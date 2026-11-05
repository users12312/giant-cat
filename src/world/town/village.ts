// 마을 꾸미기(냥님·상점·광산 빼고): 땅 무늬·길, 오두막, 울타리, 소품, 나무, 먼 산.
// 좌표는 모두 세상 m. 그리기 호출 약 9번(땅 1, 풀 2, 몸체 1, 불빛 1, 먼 산 1).
import * as THREE from 'three';
import { Kit, rng, solidMat, glowMat } from '../shops/kit';
import { buildGround, buildGrass, makePathField, type Seg, type Plaza } from './ground';
import { cottage, roundCottage } from './houses';
import { fenceRun, lampPost, crate, cart, well, rocks, bench, logs, signpost, gatePillar } from './props';
import { roundTree, pine, bush } from './trees';
import { buildBackdrop } from './backdrop';

export interface TownOpt { K: number; halfW: number; north: number; south: number }
export interface TownBlocker { x: number; z: number; r: number }

export function buildTown(scene: THREE.Scene, o: TownOpt) {
  const { K, halfW, north, south } = o;
  const rand = rng(2026), s = new Kit(rand, 0.04), g = new Kit(rand, 0);
  const blockers: TownBlocker[] = [];
  const b = (x: number, z: number) => [x * K, z * K] as const; // 기본 배치 좌표(B) → m

  // ── 길: 큰길·광산길·가게길·광장 + 집 앞 샛길
  const segs: Seg[] = ([[0, 28, 0, -8, 4], [0, 14, -9, 8, 3], [-9, 8, -13, 8, 3.5], [0, 10, 9, 6, 3], [-9, 8, 9, 6, 3], [0, 19.5, -6.2, 17.2, 2.6]] as const)
    .map(([a, c, d, e, w]) => ({ x1: a * K, z1: c * K, x2: d * K, z2: e * K, w: w * K }));
  const plazas: Plaza[] = [{ x: 0, z: 5 * K, rx: 8.6 * K, rz: 5.0 * K }];

  s.tag = '집';
  // ── 오두막(막힘 원은 기존 자리·크기 그대로): 앞(문)이 큰길을 봄
  const face = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);
  const H = {
    a: { x: -14.6, z: 57 }, c: { x: 14.8, z: 52.5 }, d: { x: 17.6, z: 34.5 }, e: { x: 11 * K, z: -2 * K },
  };
  cottage(s, g, { ...H.a, rot: face(H.a.x, H.a.z, 0, H.a.z - 5), w: 6.8, d: 5.4, h: 3.0, rh: 2.0, wall: 0xf1e3c6, roof: 0x5e6a84, accent: 0xc86a4a, ears: true, lamp: true });
  roundCottage(s, g, { ...H.c, rot: face(H.c.x, H.c.z, 0, H.c.z - 6), r: 3.1, h: 2.9, wall: 0xf0d2ae, roof: 0x6d5470, accent: 0x4c8a8a });
  cottage(s, g, { ...H.d, rot: face(H.d.x, H.d.z, 0, H.d.z + 2), w: 6.6, d: 5.2, h: 2.9, rh: 1.9, wall: 0xdfe6c8, roof: 0x4f6f78, accent: 0x7a5fa0, lamp: true, flowers: [0xffc27a, 0xfff1a8, 0xf4a3b5] });
  cottage(s, g, { ...H.e, rot: face(H.e.x, H.e.z, 0, H.e.z + 4), w: 5.0, d: 4.2, h: 2.5, rh: 1.3, wall: 0xd9b98a, roof: 0x7a5348, accent: 0x4c8a8a, ears: true });
  for (const [h, r] of [[H.a, 2.4], [H.c, 2.4], [H.d, 2.4], [H.e, 1.8]] as const) blockers.push({ x: h.x, z: h.z, r: r * K });
  // 집 앞 샛길
  for (const h of Object.values(H)) segs.push({ x1: h.x + (h.x < 0 ? 4 : -4), z1: h.z, x2: 0, z2: h.z, w: 2.2 });
  const field = makePathField(segs, plazas);

  s.tag = '울타리';
  // ── 울타리: 동쪽(남쪽 끝에서 광장 높이까지), 남쪽(대문 자리 비움)
  const fx = halfW + 0.5 * K, fz = south + 0.5 * K, gate = 6.2;
  fenceRun(s, rand, fx, fz, fx, -3 * K, 4.2);
  fenceRun(s, rand, fx, fz, gate + 0.8, fz, 4.2);
  fenceRun(s, rand, -gate - 0.8, fz, -halfW, fz, 4.2);
  gatePillar(s, g, gate, fz); gatePillar(s, g, -gate, fz);

  s.tag = '소품';
  // ── 소품
  for (const [x, z] of [[5.4, 58], [-5.4, 58], [5.4, 40], [-5.4, 40], [5.4, 24], [-5.4, 24], [7, -9], [-7, -9]]) lampPost(s, g, x, z);
  const hAd = (h: { x: number; z: number }, dx: number, dz: number) => [h.x + dx, h.z + dz] as const;
  const cr = (h: { x: number; z: number }, dx: number, dz: number, y: number, sz: number, yaw: number) => crate(s, h.x + dx, y, h.z + dz, sz, yaw);
  cr(H.a, 4.2, 2.6, 0, 0.85, 0.3); cr(H.a, 4.5, 3.6, 0, 0.7, -0.2); cr(H.a, 4.3, 2.8, 0.85, 0.6, 0.5);
  logs(s, ...hAd(H.a, -3.8, -2.4), 0.3);
  cr(H.d, -4.4, 2.0, 0, 0.8, 0.2);
  cart(s, rand, ...hAd(H.d, -4.8, -1.2), 1.4);
  logs(s, ...hAd(H.c, 4.0, 2.5), -0.4);
  cart(s, rand, -24, 22.5, 0.5); cart(s, rand, -26.5, 14, -0.4);
  well(s, 11, 46); blockers.push({ x: 11, z: 46, r: 1.4 });
  bench(s, -9, -14, Math.PI); bench(s, 9, -14, Math.PI); bench(s, -12, 8, Math.PI / 2); bench(s, 12, 8, -Math.PI / 2);
  signpost(s, 5.2, 31, 0.15);
  for (const [x, z, k] of [[-28, 52, 1], [-27, 5, 1.2], [29, 20, 1.1], [30, -20, 1.3], [-28, -40, 1.4], [29, -52, 1.2], [26, 62, 1]] as const) rocks(s, rand, x, z, k);

  s.tag = '나무';
  // ── 나무·덤불: 울타리 바깥은 숲, 안쪽은 덤불 줄 + 집 곁 나무 몇 그루
  for (let z = south + 4; z > north; z -= 8) {
    const sk = 1 + rand() * 0.5;
    if (rand() < 0.5) pine(s, rand, fx + 3 + rand() * 3, z + rand() * 3, sk * 1.5, true); else roundTree(s, rand, fx + 3 + rand() * 3, z + rand() * 3, sk * 1.25);
    if (rand() < 0.35) pine(s, rand, fx + 9 + rand() * 4, z + rand() * 3, sk * 1.7, true);
  }
  for (let x = -halfW + 4; x < halfW + 14; x += 11) { // 남쪽 바깥은 멀리 두어 카메라를 가리지 않게
    if (rand() < 0.5) roundTree(s, rand, x + rand() * 3, south + 20 + rand() * 6, 1.3 + rand() * 0.5);
    else pine(s, rand, x + rand() * 3, south + 18 + rand() * 6, 1.8 + rand() * 0.5, true);
  }
  for (let x = -halfW - 5; x < halfW + 30; x += 6) pine(s, rand, x + rand() * 2, north - 4 - rand() * 4, 1.8 + rand() * 0.8, true); // 북쪽 숲
  for (let x = -halfW + 6; x < halfW - 4; x += 7) { // 북쪽 안쪽 가장자리
    if (Math.abs(x) < 8) continue;
    pine(s, rand, x + rand() * 3, north + 1.5 + rand() * 3, 1.3 + rand() * 0.5, true);
  }
  for (const [x, z] of [[-24, 62], [26, -30], [-27, -22], [27, -46], [-26, 28]] as const) { roundTree(s, rand, x, z, 1.1); blockers.push({ x, z, r: 0.9 }); }
  for (let z = south - 1.5; z > -3 * K; z -= 6) bush(s, rand, halfW - 0.2 - rand() * 0.6, z + rand(), 0.9 + rand() * 0.4); // 동쪽 울타리 안쪽 덤불
  for (let x = -halfW + 2; x < halfW; x += 5) if (Math.abs(x) > gate + 1) bush(s, rand, x + rand(), south - 0.4 - rand() * 0.5, 0.9 + rand() * 0.4);
  for (const h of [H.a, H.c, H.d]) for (let i = 0; i < 3; i++) bush(s, rand, h.x + (rand() - 0.5) * 9, h.z + (h.z > 20 * K ? 3.6 : -3.6) + rand(), 0.8 + rand() * 0.4);

  // ── 합쳐서 메시로
  const body = new THREE.Mesh(s.build(), solidMat()); body.castShadow = true; body.receiveShadow = true; body.name = 'town-body';
  const glow = new THREE.Mesh(g.build(), glowMat()); glow.name = 'town-glow';
  const paws: [number, number, number][] = [];
  for (let z = 58, i = 0; z > -14; z -= 3.3, i++) paws.push([(i % 2 ? 1 : -1) * 0.9 + Math.sin(z * 0.2) * 0.3, z, (i % 2 ? 0.1 : -0.1)]);
  for (let i = 0; i < 5; i++) { const a = rand() * 6.28, r = rand() * 14; paws.push([Math.cos(a) * r * 1.3, 5 * K + Math.sin(a) * r * 0.6, rand() * 6.28]); }
  const ground = buildGround({ x0: -halfW - 3, x1: halfW + 16, z0: north - 6, z1: south + 18, field, paws, base: 0x9cc46a });
  const grass = buildGrass({
    x0: -halfW, x1: halfW + 14, z0: north, z1: south + 14, tufts: 80, flowerPatches: 10,
    ok: (x, z) => field(x, z) > 2.2 && !(Math.hypot(x, z + 16 * K) < 10 * K && z < -8 * K),
  });
  const back = buildBackdrop();
  scene.add(ground.mesh, grass.group, body, glow, back.mesh);
  const tri = (m: THREE.Mesh) => m.geometry.attributes.position.count / 3;
  const stats = { ground: ground.tris, grass: Math.round(grass.tris), body: tri(body), glow: tri(glow), backdrop: Math.round(back.tris) };
  const tris = Object.values(stats).reduce((a, c) => a + c, 0);
  if (typeof location !== 'undefined') console.info('[town] tris', tris, JSON.stringify(s.stats), JSON.stringify(stats), 'draws 6+');
  return { blockers, tris, draws: 7, stats };
}

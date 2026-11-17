// 광장 건물·소품 모양(Kit 에 쌓기만, 합치기는 hubWorld): 고양이 돌 단 · 놀이 문(열림·잠김) · 옷장 가게 · 기록판.
// 흔들리는 천(깃발·줄 깃발)은 여기서 자리만 모아 hubLife 가 따로 그린다(BannerSpec·BuntSpec). 화풍은 마을과 같은 크림 돌·주황 기와·금·나무색.
import * as THREE from 'three';
import { Kit, M, box, cyl, ball, lantern, stripeBall, barrel } from '../../src/world/shops/kit';
import { AC, lanternPost, foodBowl, waterBowl, fishTray, flatPaw } from '../../src/world/town/altarProps';
import { cottage } from '../../src/world/town/houses';
import { noticeBoard } from '../../src/world/town/plaza';
import { STONE, STONE_D, WOOD_D, pawAt } from '../../src/world/town/props';
import { flowerBarrel } from '../../src/world/town/dense';

type V3 = [number, number, number];
/** 기둥에 매단 세로 깃발: 윗변 가운데(top)·방향(yaw = 앞면이 보는 쪽)·폭·길이·색 */
export interface BannerSpec { top: V3; yaw: number; w: number; h: number; col: number; trim: number }
/** 두 점 사이 줄 깃발 */
export interface BuntSpec { a: V3; b: V3; sag: number; cols: number[] }
export interface Deco { banners: BannerSpec[]; bunts: BuntSpec[]; blockers: { x: number; z: number; r: number }[] }

/** 층마다 문 색(기둥 띠·깃발): 1 마을(주황) · 2 지붕(기와 빨강) · 3 구름(하양) · 4 하늘(하늘색) · 5 우주(보라) */
export const LAYER_COL = [0xe8803a, 0xc9563f, 0xf4f1ea, 0x7cc0e8, 0x7a5aa8] as const;

/** 고양이 돌 단: 두 칸 둥근 단 + 금테 + 앞 계단 + 둘레 등불 기둥 넷 + 밥그릇·물그릇·생선 쟁반. 높이 h 를 돌려줌(방석은 따로) */
export function catDais(s: Kit, g: Kit, d: Deco, x: number, z: number, R: number) {
  const h1 = 0.34, h2 = 0.28;
  s.push(M([x, 0, z]));
  s.add(cyl(R + 0.9, R + 1.05, h1, 40), STONE_D, M([0, h1 / 2, 0]), 0.02);
  s.add(cyl(R + 0.2, R + 0.3, h2, 40), STONE, M([0, h1 + h2 / 2, 0]), 0.02);
  s.add(new THREE.TorusGeometry(R + 0.22, 0.07, 4, 48).rotateX(Math.PI / 2), AC.gold, M([0, h1 + h2, 0]), 0);
  for (let i = 0; i < 24; i++) { // 아래 칸 돌 마디(줄눈 느낌)
    const a = (i / 24) * Math.PI * 2;
    s.add(box(0.06, h1 * 0.8, 0.5), 0xbba684, M([Math.sin(a) * (R + 1.0), h1 * 0.45, Math.cos(a) * (R + 1.0)], 1, [0, a, 0]), 0);
  }
  s.pop();
  // 둘레 등불 기둥 넷(대각선) + 기둥 깃발 + 기둥 사이 줄 깃발(앞쪽 둘은 비움: 고양이 얼굴을 가리지 않게)
  const posts: V3[] = [];
  for (const a of [Math.PI * 0.75, Math.PI * 1.25, Math.PI * 0.25, Math.PI * 1.75]) {
    const px = x + Math.sin(a) * (R + 1.6), pz = z + Math.cos(a) * (R + 1.6);
    const top = lanternPost(s, g, px, 0, pz, 3.6);
    posts.push(top);
    d.banners.push({ top: [px, 2.75, pz], yaw: Math.atan2(px - x, pz - z), w: 0.62, h: 1.25, col: AC.red, trim: AC.gold });
    d.blockers.push({ x: px, z: pz, r: 0.45 });
  }
  d.bunts.push({ a: posts[0], b: posts[1], sag: 0.9, cols: [AC.red, AC.gold, AC.cream] });
  d.bunts.push({ a: posts[0], b: posts[2], sag: 1.4, cols: [AC.gold, AC.red, AC.cream] }); // 옆(동·서)만: 앞(남)은 고양이 얼굴을 가리지 않게 비움
  d.bunts.push({ a: posts[1], b: posts[3], sag: 1.4, cols: [AC.gold, AC.red, AC.cream] });
  // 앞(남쪽) 좌우에 밥그릇·물그릇·생선 쟁반(낮은 소품, 고양이 얼굴 앞은 비움)
  const fy = h1 + h2;
  foodBowl(s, x - R * 0.72, fy, z + R * 0.55, 0.42);
  waterBowl(s, x + R * 0.72, fy, z + R * 0.55, 0.38);
  fishTray(s, x + R * 0.86, fy, z + R * 0.15, -0.6);
  flatPaw(s, AC.goldPale, x, 0.04, z + R + 2.0, 0.8, 0, -Math.PI / 2);
  // 단 둘레 꽃밭 고리(앞 가운데는 비움): 돌 바닥이 휑하지 않게
  const fc = [0xf4a3b5, 0xfff1a8, 0xffffff, 0xffc27a, 0xd7b6f0];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2, rr = R + 1.45;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.32) continue;
    const fx = x + Math.sin(a) * rr, fz = z + Math.cos(a) * rr;
    s.add(ball(0.42, 6, 4), i % 2 ? 0x6aa84f : 0x5f9a46, M([fx, 0.22, fz], [1.2, 0.6, 1.2]), 0.04);
    for (let j = 0; j < 2; j++) s.add(new THREE.OctahedronGeometry(0.13, 0), fc[(i + j) % fc.length], M([fx + Math.sin(a + j * 2.1) * 0.3, 0.5, fz + Math.cos(a + j * 2.1) * 0.3]), 0.03);
  }
  return h1 + h2;
}

/** 놀이 문 하나(앞 = +z 로컬, yaw 로 돌림). open = 1층(빛나는 문 안쪽은 hubLife 가 그림) · 잠김 = 나무 문짝 + 금 자물쇠 */
export function gateArch(s: Kit, g: Kit, d: Deco, o: { x: number; z: number; yaw: number; lift: number; s: number; col: number; open: boolean }) {
  const k = o.s, half = 2.5 * k, pr = 0.5 * k, ph = 4.0 * k, ar = half, tube = 0.42 * k;
  s.push(M([o.x, 0, o.z], 1, [0, o.yaw, 0])); g.push(M([o.x, 0, o.z], 1, [0, o.yaw, 0]));
  if (o.lift > 0.01) { // 받침(위 층일수록 높음) + 앞 계단
    const n = Math.max(1, Math.round(o.lift / 0.3)), st = o.lift / n;
    s.add(box(half * 2 + 2.2 * k, o.lift, 3.0 * k), STONE_D, M([0, o.lift / 2, -0.2]), 0.02);
    for (let i = 0; i < n; i++) s.add(box(half * 2 + 0.6, st * (i + 1), 0.45), STONE, M([0, st * (i + 1) / 2, 1.3 * k + (n - i) * 0.45]), 0.02);
  } else s.add(box(half * 2 + 1.6, 0.18, 2.4), STONE, M([0, 0.09, 0]), 0.02);
  s.push(M([0, o.lift, 0]));
  for (const sx of [-1, 1]) {
    s.add(box(pr * 2.4, 0.5 * k, pr * 2.4), STONE_D, M([sx * half, 0.25 * k, 0]));
    s.add(cyl(pr, pr * 1.08, ph, 8), STONE, M([sx * half, 0.5 * k + ph / 2, 0]), 0.03);
    for (const t of [0.22, 0.78]) s.add(cyl(pr * 1.12, pr * 1.12, 0.22 * k, 8, true), o.col, M([sx * half, 0.5 * k + ph * t, 0]), 0);
    s.add(cyl(pr * 1.25, pr * 1.1, 0.26 * k, 8), STONE_D, M([sx * half, 0.5 * k + ph, 0]), 0);
    d.blockers.push({ x: o.x + Math.cos(o.yaw) * sx * half, z: o.z - Math.sin(o.yaw) * sx * half, r: pr + 0.35 });
  }
  const ay = 0.5 * k + ph + 0.1;
  s.add(new THREE.TorusGeometry(ar, tube, 5, 12, Math.PI), STONE, M([0, ay, 0]), 0.02);
  s.add(new THREE.TorusGeometry(ar, tube * 0.42, 3, 12, Math.PI), o.col, M([0, ay, tube * 0.75]), 0);
  s.add(box(0.7 * k, 0.8 * k, 0.9 * k), AC.gold, M([0, ay + ar, 0]), 0); // 이맛돌
  pawAt(s, 0x8a5a2c, M([0, ay + ar, 0.47 * k]), 0.24 * k);
  for (const sx of [-1, 1]) { // 고양이 귀(아치 위)
    s.add(cyl(0, 0.62 * k, 1.1 * k, 4).rotateY(Math.PI / 4), 0xd4673f, M([sx * 1.15 * k, ay + ar + 0.35 * k, 0], [1, 1, 0.45], [0, 0, -sx * 0.3]), 0);
    s.add(cyl(0, 0.36 * k, 0.72 * k, 4).rotateY(Math.PI / 4), 0xf6cfae, M([sx * 1.15 * k, ay + ar + 0.3 * k, 0.14 * k], [1, 1, 0.4], [0, 0, -sx * 0.3]), 0);
  }
  if (o.open) for (const sx of [-1, 1]) lantern(s, g, sx * (half + pr + 0.15), 0.5 * k + ph * 0.62, 0.35, 0.8 * k, 0); // 등불은 열린 문만(잠긴 문은 어둡게 → 삼각형도 아낌)
  if (!o.open) { // 나무 문짝 두 짝 + 쇠띠 + 금 자물쇠
    const W = half - pr * 0.6, H = ph + 0.5 * k;
    for (const sx of [-1, 1]) {
      s.add(box(W, H, 0.16), sx < 0 ? 0x8a5a34 : 0x946238, M([sx * W / 2, H / 2, 0]), 0.04);
      for (const t of [0.25, 0.7]) s.add(box(W * 0.94, 0.12 * k, 0.2), 0x4a4452, M([sx * W / 2, H * t, 0.02]), 0);
    }
    s.add(new THREE.TorusGeometry(ar - pr * 0.6, 0.1, 3, 14, Math.PI).scale(1, 1, 1), 0x8a5a34, M([0, ay, 0]), 0);
    s.add(new THREE.CircleGeometry(ar - pr * 0.6, 14, 0, Math.PI), 0x7a4f2c, M([0, ay, 0.02]), 0);
    s.add(box(0.62 * k, 0.55 * k, 0.24), AC.gold, M([0, H * 0.48, 0.18]), 0);
    s.add(new THREE.TorusGeometry(0.2 * k, 0.06 * k, 4, 10, Math.PI), 0xc99a3a, M([0, H * 0.48 + 0.27 * k, 0.18]), 0);
    s.add(cyl(0.05 * k, 0.05 * k, 0.05, 6).rotateX(Math.PI / 2), 0x4a3020, M([0, H * 0.46, 0.31]), 0);
  }
  s.pop(); s.pop(); g.pop();
  // 기둥 앞 깃발(바깥쪽을 봄)
  for (const sx of [-1, 1]) {
    const lx = sx * (half + pr + 0.05), lz = 0.62, c = Math.cos(o.yaw), sn = Math.sin(o.yaw);
    d.banners.push({ top: [o.x + c * lx + sn * lz, o.lift + 0.5 * k + ph * 0.92, o.z - sn * lx + c * lz], yaw: o.yaw, w: 0.66 * k, h: 1.7 * k, col: o.col, trim: AC.gold });
  }
  return { portalY: o.lift + ay, portalR: ar - pr * 0.4, portalH: ay };
}

/** 옷장 가게: 크림 벽 고양이 귀 집 + 줄무늬 차양 + 앞 진열대(털실 바구니 둘·둥근 받침 — 받침 위 진짜 꾸미기 입은 고양이는 hubShops 가 세움) */
export function closetShop(s: Kit, g: Kit, d: Deco, x: number, z: number, yaw: number) {
  cottage(s, g, { x, z, rot: yaw, w: 5.6, d: 4.6, h: 2.8, rh: 1.9, wall: 0xf6e8d0, roof: 0xd4673f, accent: 0xe58fa6, ears: true, lamp: true, flowers: [0xf4a3b5, 0xffc27a, 0xffffff] });
  s.push(M([x, 0, z], 1, [0, yaw, 0]));
  const zf = 2.3 + 0.1;
  for (let i = 0; i < 7; i++) { // 줄무늬 차양(분홍·크림)
    s.add(box(0.8, 0.07, 1.5), i % 2 ? 0xfff3e0 : 0xe8879f, M([-2.4 + i * 0.8, 2.75, zf + 0.62], 1, [0.32, 0, 0]), 0);
    s.add(cyl(0.4, 0.4, 0.8, 8, false).rotateZ(Math.PI / 2), i % 2 ? 0xfff3e0 : 0xe8879f, M([-2.4 + i * 0.8, 2.5, zf + 1.36], [1, 0.4, 0.5]), 0);
  }
  for (const sx of [-1, 1]) s.add(cyl(0.05, 0.05, 2.4, 5), WOOD_D, M([sx * 2.6, 1.2, zf + 1.3]), 0);
  // 털실 바구니 둘(실 공 넷씩)
  const yarnCols = [[0xe8879f, 0xfff3e0], [0x7cc0e8, 0xfff3e0], [0xffc94a, 0xfff3e0], [0x9ccf6a, 0xfff3e0]];
  for (const sx of [-1, 1]) {
    const bx = sx * 2.0, bz = zf + 1.0;
    barrel(s, bx, 0, bz, 0.5, 0.5, 0xb07c48);
    for (let i = 0; i < 4; i++) stripeBall(s, bx + (i % 2 - 0.5) * 0.36, 0.62 + Math.floor(i / 2) * 0.22, bz + (i < 2 ? -0.12 : 0.14), 0.24, yarnCols[(i + (sx > 0 ? 2 : 0)) % 4], [i, i * 2, 0], 8);
  }
  // 받침(고양이 마네킹 자리)
  s.add(cyl(0.75, 0.85, 0.36, 16), STONE, M([0, 0.18, zf + 1.4]), 0.02);
  s.add(new THREE.TorusGeometry(0.78, 0.05, 3, 20).rotateX(Math.PI / 2), AC.gold, M([0, 0.36, zf + 1.4]), 0);
  s.pop();
  const c = Math.cos(yaw), sn = Math.sin(yaw), at = (lx: number, lz: number) => ({ x: x + c * lx + sn * lz, z: z - sn * lx + c * lz });
  d.blockers.push({ ...at(0, 0), r: 3.3 }, { ...at(-2, zf + 1), r: 0.6 }, { ...at(2, zf + 1), r: 0.6 }, { ...at(0, zf + 1.4), r: 0.9 });
  d.banners.push({ top: [at(-2.6, zf + 1.3).x, 2.3, at(-2.6, zf + 1.3).z], yaw, w: 0.5, h: 1.0, col: 0xe8879f, trim: AC.gold });
  d.banners.push({ top: [at(2.6, zf + 1.3).x, 2.3, at(2.6, zf + 1.3).z], yaw, w: 0.5, h: 1.0, col: 0xe8879f, trim: AC.gold });
  return at(0, zf + 1.4); // 마네킹 자리
}

/** 기록판: 큰 게시판(1.5배) + 양옆 깃대 + 금 트로피 받침 + 꽃 통 */
export function recordBoard(s: Kit, g: Kit, d: Deco, x: number, z: number, yaw: number) {
  s.push(M([x, 0, z], 1, [0, yaw, 0]));
  s.add(box(5.2, 0.2, 2.2), STONE, M([0, 0.1, 0]), 0.02);
  s.push(M([0, 0.2, 0], 1.5)); noticeBoard(s, 0, 0, 0); s.pop();
  // 트로피 받침 + 금잔
  const tz = 1.25;
  s.add(box(0.8, 0.9, 0.8), STONE_D, M([0, 0.45, tz]), 0.02);
  const cup = new THREE.LatheGeometry([[0, 0], [0.28, 0], [0.3, 0.06], [0.1, 0.14], [0.08, 0.32], [0.2, 0.42], [0.34, 0.62], [0.36, 0.82], [0.3, 0.84], [0, 0.6]].map(([a, b]) => new THREE.Vector2(a, b)), 12);
  s.add(cup, AC.gold, M([0, 0.9, tz]), 0);
  for (const sx of [-1, 1]) s.add(new THREE.TorusGeometry(0.13, 0.035, 4, 8), AC.gold, M([sx * 0.36, 1.52, tz], 1, [0, 0, 0]), 0);
  g.add(new THREE.SphereGeometry(0.1, 6, 4), 0xfff2b0, M([0, 1.78, tz]), 0); // 잔 위 반짝(빛 덩어리)
  for (const sx of [-1, 1]) {
    s.add(cyl(0.06, 0.07, 3.6, 5), WOOD_D, M([sx * 2.3, 1.8, 0.1]), 0);
    s.add(ball(0.12, 6, 4), AC.gold, M([sx * 2.3, 3.65, 0.1]), 0);
  }
  s.pop();
  flowerBarrel(s, x + Math.cos(yaw) * 2.9 + Math.sin(yaw) * 0.9, z - Math.sin(yaw) * 2.9 + Math.cos(yaw) * 0.9, 0);
  flowerBarrel(s, x - Math.cos(yaw) * 2.9 + Math.sin(yaw) * 0.9, z + Math.sin(yaw) * 2.9 + Math.cos(yaw) * 0.9, 1);
  const c = Math.cos(yaw), sn = Math.sin(yaw), at = (lx: number, lz: number): V3 => [x + c * lx + sn * lz, 0, z - sn * lx + c * lz];
  for (const sx of [-1, 1]) { const p = at(sx * 2.3, 0.18); d.banners.push({ top: [p[0], 3.45, p[2]], yaw, w: 0.6, h: 1.4, col: 0x4f8fa0, trim: AC.gold }); }
  d.blockers.push({ x, z, r: 2.4 }, { x: at(0, tz)[0], z: at(0, tz)[2], r: 0.7 });
}

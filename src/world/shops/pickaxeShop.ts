// 곡괭이 상점: 앞이 트인 나무 공방. 고양이 귀 지붕, 박공에 큰 발바닥 간판, 안쪽 벽에 곡괭이 3자루·작업대·선반,
// 앞에는 주황 털 뭉치가 넘치는 나무 통. 앞 = +z, 바닥 = y 0, 단위 m. 그리기 호출 2번.
import * as THREE from 'three';
import { Kit, M, ShopBuild, finish, rng, box, cyl, paw, lantern } from './kit';
import { roof, frontProps, pickaxe } from './pickaxeParts';

export const PK = { W: 3.3, ZB: -2.45, ZF: 2.45, BASE: 0.4, WALL: 3.55, PITCH: 0.68 };
export const PCOL = {
  stone: 0xffe4b8, stone2: 0xf0cf9e, stoneBase: 0xb4a796, stoneBase2: 0x9d9282,
  wood: 0xa86e3e, woodLight: 0xc98c52, woodDark: 0x6f4428, plank: 0xb57a45,
  cream: 0xfff0d2, orange: 0xee8a3a, pink: 0xf2876f, pinkLight: 0xffc7a6, iron: 0x8e9096, ironDark: 0x5d5f66,
};

export function createPickaxeShop(): ShopBuild {
  const rand = rng(11);
  const k = new Kit(rand, 0.06), glow = new Kit(rand, 0);
  const { W, ZB, ZF, BASE, WALL } = PK, C = PCOL;
  const yW = (BASE + WALL) / 2, hW = WALL - BASE;

  k.tag = 'base';
  // ── 돌 받침 + 바닥 판자
  k.add(box(2 * W + 0.4, BASE, ZF - ZB + 0.4), C.stoneBase, M([0, BASE / 2, (ZF + ZB) / 2]), 0);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    const z = ZB + 0.45 + i * ((ZF - ZB - 0.9) / 4);
    k.add(box(0.12, BASE * 0.8, 0.8), rand() > 0.5 ? C.stoneBase : C.stoneBase2, M([s * (W + 0.22), BASE * 0.45, z]), 0.05);
  }
  for (let i = 0; i < 6; i++) k.add(box((2 * W) / 6 - 0.03, 0.06, ZF - ZB), i % 2 ? C.plank : C.woodLight, M([-W + (i + 0.5) * (2 * W) / 6, BASE + 0.03, (ZF + ZB) / 2]), 0.06);
  // 앞 계단 두 단
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++)
    k.add(box(2.6, 0.18, 0.5), (i + j) % 2 ? C.plank : C.woodLight, M([-1.95 + j * 2.64 + 1.32, BASE - 0.11 - i * 0.18, ZF + 0.25 + i * 0.5]), 0.07);

  k.tag = 'walls';
  // ── 벽: 뒤·좌·우 크림 돌벽 + 돌 블록 무늬
  k.add(box(2 * W, hW, 0.22), C.stone, M([0, yW, ZB]), 0);
  for (const s of [-1, 1]) k.add(box(0.22, hW, ZF - ZB), C.stone, M([s * W, yW, (ZF + ZB) / 2]), 0);
  const brick = (x: number, y: number, z: number, ry: number) =>
    k.add(box(0.55 + rand() * 0.25, 0.3, 0.05), rand() > 0.5 ? C.stone2 : 0xf0e0c2, M([x, y, z], 1, [0, ry, 0]), 0.03);
  for (let r = 0; r < 7; r++) for (let c = 0; c < 6; c++) {
    if (rand() < 0.72) continue;
    const y = BASE + 0.3 + r * 0.44, off = (r % 2) * 0.4;
    brick(-W + 0.6 + c * 1.1 + off, y, ZB + 0.12, 0); // 뒷벽 안쪽
    if (c < 4) { brick(-W - 0.12, y, ZB + 0.6 + c * 1.2 + off, Math.PI / 2); brick(W + 0.12, y, ZB + 0.6 + c * 1.2 + off, Math.PI / 2); }
  }
  // ── 나무 뼈대: 네 귀퉁이 기둥, 옆벽 가운데 기둥, 앞 들보 2겹, 무릎 버팀대, 옆벽 가로대
  for (const s of [-1, 1]) {
    for (const z of [ZB, ZF]) k.add(box(0.4, hW + 0.1, 0.4), C.wood, M([s * W, yW, z]));
    k.add(box(0.3, hW, 0.3), C.woodDark, M([s * (W + 0.05), yW, (ZF + ZB) / 2]));
    k.add(box(0.28, 0.24, ZF - ZB), C.wood, M([s * (W + 0.08), 2.1, (ZF + ZB) / 2]));
    k.add(box(0.26, 1.3, 0.26), C.wood, M([s * (W - 0.5), WALL - 0.55, ZF], 1, [0, 0, s * 0.75])); // 버팀대
  }
  k.add(box(2 * W + 0.6, 0.42, 0.45), C.wood, M([0, WALL, ZF]));
  k.add(box(2 * W + 0.9, 0.3, 0.4), C.woodDark, M([0, WALL + 0.38, ZF + 0.05]));
  k.add(box(2 * W + 0.4, 0.35, 0.35), C.wood, M([0, WALL, ZB]));
  for (const s of [-1, 1]) k.add(box(0.35, 0.35, ZF - ZB), C.wood, M([s * W, WALL, (ZF + ZB) / 2]));
  // 천장 들보(안쪽에서 올려다볼 때)
  for (let i = 0; i < 3; i++) k.add(box(2 * W, 0.22, 0.22), C.woodDark, M([0, WALL + 0.15, ZB + 1.2 + i * 1.3]), 0);

  k.tag = 'roof';
  roof(k, rand);
  k.tag = 'gable';
  gable(k);
  k.tag = 'inside';
  inside(k, glow, rand);
  k.tag = 'front';
  frontProps(k, glow, rand);

  k.tag = 'lanterns';
  // 등불: 왼쪽 앞 귀퉁이, 오른쪽 앞 귀퉁이(벽 고리), 가운데(천장에 매달림)
  for (const s of [-1, 1]) {
    k.add(box(0.7, 0.1, 0.1), C.ironDark, M([s * (W + 0.45), WALL - 0.35, ZF + 0.05]), 0);
    k.add(cyl(0.05, 0.05, 0.5, 6), C.ironDark, M([s * (W + 0.75), WALL - 0.55, ZF + 0.05]), 0);
    lantern(k, glow, s * (W + 0.75), WALL - 1.65, ZF + 0.05, 1.05);
  }
  lantern(k, glow, -0.6, 2.35, 0.5, 0.9, WALL - 2.35 - 0.7);

  const counter = new THREE.Vector3(0.5, 0, ZF + 1.6);
  const blockers = [
    { x: 0, z: -0.3, r: W + 0.2 },
    { x: -W, z: ZF - 0.2, r: 0.7 }, { x: W, z: ZF - 0.2, r: 0.7 }, { x: -W, z: ZB, r: 0.8 }, { x: W, z: ZB, r: 0.8 },
    { x: -2.35, z: 3.05, r: 0.95 }, { x: 2.95, z: 2.95, r: 0.9 }, { x: -4.2, z: 1.5, r: 1.0 }, { x: 4.1, z: 3.7, r: 0.55 },
  ];
  return finish(k, glow, counter, blockers);
}

/** 앞 박공(크림 벽 + 나무 X 무늬) + 큰 발바닥 간판 */
function gable(k: Kit) {
  const { W, ZF, WALL, PITCH } = PK, C = PCOL;
  const y0 = WALL + 0.5, hr = W * Math.tan(PITCH);
  const tri = new THREE.Shape([new THREE.Vector2(-W, 0), new THREE.Vector2(W, 0), new THREE.Vector2(0, hr)]);
  k.add(new THREE.ExtrudeGeometry(tri, { depth: 0.2, bevelEnabled: false }), C.stone, M([0, y0, ZF + 0.4]), 0);
  k.add(new THREE.ExtrudeGeometry(tri, { depth: 0.2, bevelEnabled: false }), C.stone, M([0, y0, PK.ZB - 0.1]), 0);
  for (const s of [-1, 1]) k.add(box(0.22, 1.9, 0.12), C.woodDark, M([s * 1.6, y0 + 0.75, ZF + 0.63], 1, [0, 0, s * 0.85]), 0);
  // 발바닥 간판: 크림 테두리(크게) 위에 주황 발바닥
  paw(k, 0xd9b98c, 0, y0 + 0.85, ZF + 0.7, 2.15, 0.12, 0, 8); // 테두리 그림자 쪽(살짝 진한 크림)
  paw(k, C.cream, 0, y0 + 0.87, ZF + 0.79, 2.0, 0.14, 0, 12);
  paw(k, C.orange, 0, y0 + 0.87, ZF + 0.9, 1.5, 0.1, 0, 12);
}

/** 안쪽: 뒷벽 곡괭이 3자루, 작업대, 왼쪽 선반 */
function inside(k: Kit, glow: Kit, rand: () => number) {
  const { W, ZB, BASE } = PK, C = PCOL;
  // 곡괭이 걸이 판 + 곡괭이
  k.add(box(2.7, 0.14, 0.1), C.woodDark, M([1.25, 2.6, ZB + 0.2]), 0);
  for (let i = 0; i < 3; i++) {
    const x = 0.35 + i * 0.95;
    k.add(cyl(0.05, 0.05, 0.22, 5).rotateX(Math.PI / 2), C.woodDark, M([x, 2.45, ZB + 0.25]), 0);
    pickaxe(k, M([x, 1.85, ZB + 0.32], 1.15, [0, 0, (i - 1) * 0.12]));
  }
  // 작업대: 두꺼운 윗판, 다리 4개, 아래 가로대, 위에 모루 돌·망치
  const bx = 1.3, bz = -0.9, top = BASE + 0.95;
  k.add(box(2.4, 0.16, 1.0), C.woodLight, M([bx, top, bz]));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(box(0.18, 0.95, 0.18), C.wood, M([bx + sx * 1.0, BASE + 0.45, bz + sz * 0.35]));
  k.add(box(2.1, 0.1, 0.8), C.woodDark, M([bx, BASE + 0.3, bz]));
  k.add(box(0.7, 0.32, 0.45), C.iron, M([bx - 0.5, top + 0.24, bz]), 0);
  k.add(box(0.95, 0.12, 0.35), C.ironDark, M([bx - 0.5, top + 0.44, bz]), 0);
  k.add(cyl(0.05, 0.05, 0.6, 5).rotateZ(Math.PI / 2), C.wood, M([bx + 0.5, top + 0.12, bz + 0.15], 1, [0, 0.4, 0]), 0);
  k.add(box(0.14, 0.14, 0.26), C.ironDark, M([bx + 0.82, top + 0.12, bz + 0.03], 1, [0, 0.4, 0]), 0);
  k.add(cyl(0.12, 0.14, 0.2, 7), 0xc9733a, M([bx + 0.95, top + 0.18, bz - 0.25]), 0); // 털 담은 작은 그릇
  // 왼쪽 선반(뒷벽에 붙음) 3단: 병·작은 상자·털 뭉치
  const sx0 = -2.1;
  for (const s of [-1, 1]) k.add(box(0.1, 2.5, 0.5), C.woodDark, M([sx0 + s * 0.95, BASE + 1.25, ZB + 0.38]));
  for (let r = 0; r < 3; r++) {
    const y = BASE + 0.75 + r * 0.72;
    k.add(box(2.0, 0.08, 0.5), C.woodLight, M([sx0, y, ZB + 0.38]));
    for (let i = 0; i < 3; i++) {
      const x = sx0 - 0.6 + i * 0.6;
      if ((i + r) % 3 === 0) k.add(box(0.36, 0.26, 0.3), C.wood, M([x, y + 0.17, ZB + 0.38], 1, [0, rand() * 0.3, 0]));
      else if ((i + r) % 3 === 1) { k.add(cyl(0.12, 0.13, 0.3, 5), 0x9cc7c9, M([x, y + 0.19, ZB + 0.38]), 0.05); k.add(cyl(0.09, 0.09, 0.06, 5, true), C.woodDark, M([x, y + 0.37, ZB + 0.38]), 0); }
      else k.add(new THREE.IcosahedronGeometry(0.2, 0), C.orange, M([x, y + 0.18, ZB + 0.38], [1.2, 0.8, 1]), 0.08);
    }
  }
  // 작업대 옆 작은 상자 + 돌 받침
  k.add(box(0.7, 0.55, 0.6), C.wood, M([-0.55, BASE + 0.28, -1.3], 1, [0, 0.2, 0]));
  k.add(box(0.74, 0.08, 0.64), C.woodDark, M([-0.55, BASE + 0.56, -1.3], 1, [0, 0.2, 0]), 0);
  // 안쪽 벽에 따뜻한 빛 번짐(작업대 위)
  glow.add(cyl(0.12, 0.12, 0.08, 8), 0xffb35a, M([bx + 0.9, BASE + 1.1, bz - 0.3]), 0);
  void W;
}

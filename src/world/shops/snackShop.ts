// 진상품 가게: 거대한 고양이 통조림 깡통. 앞쪽을 파내 나무 가게를 넣고, 위는 장난감·간식이 넘친다.
// 앞 = +z, 바닥 = y 0, 단위 m (광부 키 1.4 m 기준). 그리기 호출 2번(색 덩어리 + 빛 덩어리).
import * as THREE from 'three';
import { Kit, M, ShopBuild, finish, rng, box, cyl, ball, paw, lantern, barrel, stripeBall, bone, roundPlate, fishGeo } from './kit';
import { canTop, inward } from './snackToys';

export const CAN = { R0: 4.2, R1: 4.0, BASE: 0.5, H: 5.4, GAP: 0.62, RECESS: 3.6 };
const TOP = CAN.BASE + CAN.H;
/** 높이 y 에서 깡통 반지름(위로 갈수록 살짝 좁아짐) */
export const rAt = (y: number) => CAN.R0 + (CAN.R1 - CAN.R0) * (y - CAN.BASE) / CAN.H;

const COL = {
  cream: 0xf7ecd6, orange: 0xec8a32, orangeDeep: 0xd96f22, silver: 0xd9d6cf, silverDark: 0xa9a49b,
  wood: 0x9b6236, woodLight: 0xc78e55, woodDark: 0x6e4226, red: 0xd9443c, white: 0xfbf5ea,
  stone: 0xbdb2a2, stoneDark: 0x9c9183, brown: 0x8a5230, pawCream: 0xfbeccd,
};

export function createSnackShop(): ShopBuild {
  const rand = rng(7);
  const k = new Kit(rand, 0.05), glow = new Kit(rand, 0);
  const A = CAN.GAP, full = Math.PI * 2;

  // ── 받침돌
  k.tag = 'base';
  k.add(cyl(CAN.R0 + 0.35, CAN.R0 + 0.45, CAN.BASE, 24, true), COL.stone, M([0, CAN.BASE / 2, 0]), 0);
  k.add(new THREE.RingGeometry(CAN.R0 - 0.1, CAN.R0 + 0.35, 24, 1).rotateX(-Math.PI / 2), COL.stone, M([0, CAN.BASE, 0]), 0);
  for (let i = 0; i < 16; i++) {
    const t = (i / 16) * full + 0.1, r = CAN.R0 + 0.4;
    if (Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) < A + 0.25) continue; // 앞 나무 바닥 자리
    k.add(box(1.25, 0.42, 0.45), rand() > 0.5 ? COL.stone : COL.stoneDark, M([Math.sin(t) * r, 0.22, Math.cos(t) * r], [1, 1 + rand() * 0.3, 1], [0, t, 0]), 0.06);
  }

  // ── 깡통 몸통(앞이 파인 원통) + 파인 자리 위쪽 띠
  k.tag = 'body';
  k.add(new THREE.CylinderGeometry(CAN.R1, CAN.R0, CAN.H, 32, 1, true, A, full - 2 * A).translate(0, CAN.BASE + CAN.H / 2, 0), COL.cream, undefined, 0);
  const hTop = TOP - CAN.RECESS;
  k.add(new THREE.CylinderGeometry(CAN.R1, rAt(CAN.RECESS), hTop, 6, 1, true, -A, 2 * A).translate(0, CAN.RECESS + hTop / 2, 0), COL.cream, undefined, 0);
  // 안쪽 벽(위에서 들여다볼 때 뚫려 보이지 않게)
  k.add(inward(new THREE.CylinderGeometry(CAN.R1 - 0.05, CAN.R1 - 0.05, 0.9, 24, 1, true)), COL.silverDark, M([0, TOP - 0.45, 0]), 0);
  // 띠: 아래 주황 굵은 띠(파인 곳 빼고) + 위 주황 두 줄 + 은색 홈
  const band = (y0: number, y1: number, color: number, gap: boolean) =>
    k.add(new THREE.CylinderGeometry(rAt(y1) + 0.02, rAt(y0) + 0.02, y1 - y0, 32, 1, true, gap ? A : 0, gap ? full - 2 * A : full)
      .translate(0, (y0 + y1) / 2, 0), color, undefined, 0);
  band(CAN.BASE + 0.2, CAN.BASE + 0.8, COL.orange, true);
  band(CAN.BASE + 0.8, CAN.BASE + 1.05, COL.white, true);
  band(CAN.BASE + 1.05, CAN.BASE + 1.7, COL.orange, true);
  band(CAN.BASE + 1.7, CAN.BASE + 1.82, COL.orangeDeep, true);
  band(CAN.BASE, CAN.BASE + 0.2, COL.silver, true);
  band(TOP - 0.75, TOP - 0.62, COL.silverDark, false);
  k.add(new THREE.TorusGeometry(CAN.R1 + 0.02, 0.2, 4, 30).rotateX(Math.PI / 2), COL.silver, M([0, TOP, 0]), 0);
  // 주황 물감 튄 자국(얇은 판): 띠 위로 솟은 방울 + 점 + 큰 얼룩
  k.tag = 'paint';
  const dot = (n: number) => new THREE.CircleGeometry(1, n);
  const onCan = (t: number, y: number, g: THREE.BufferGeometry, s: [number, number, number], c: number, tilt = 0) =>
    k.add(g, c, M([Math.sin(t) * (rAt(y) + 0.03), y, Math.cos(t) * (rAt(y) + 0.03)], s, [0, t, tilt]), 0);
  for (let i = 0; i < 18; i++) {
    const t = A + 0.12 + (i / 18) * (full - 2 * A - 0.24) + (rand() - 0.5) * 0.12;
    const len = 0.25 + rand() * 0.75;
    onCan(t, CAN.BASE + 1.75, dot(8), [0.14 + rand() * 0.16, len, 1], COL.orange);
    if (rand() > 0.75) onCan(t + 0.07, CAN.BASE + 1.9 + len + rand() * 0.5, dot(6), [0.08, 0.08, 1], COL.orange);
  }
  for (const [t, y, s] of [[1.25, 4.6, 0.8], [-1.6, 3.6, 0.7], [2.6, 3.4, 0.8], [-2.6, 4.3, 0.6]] as const) {
    onCan(t, y, dot(12), [s, s * 0.7, 1], COL.orange, 0.4);
    for (let j = 0; j < 3; j++) { const a = rand() * 6.28; onCan(t + Math.cos(a) * s * 0.3, y + Math.sin(a) * s * 0.8, dot(7), [s * 0.35, s * 0.25, 1], COL.orange, a); }
    for (let j = 0; j < 2; j++) onCan(t + (rand() - 0.5) * 0.5, y + (rand() - 0.5) * 1.4, dot(6), [0.13, 0.11, 1], COL.orange);
  }

  stall(k, glow, rand);
  canTop(k, rand, TOP, CAN.R1);
  sideProps(k, glow, rand);

  const counter = new THREE.Vector3(0, 0, CAN.R0 + 2.0);
  const blockers = [
    { x: 0, z: 0, r: CAN.R0 + 0.4 },
    { x: -2.75, z: 5.2, r: 0.3 }, { x: 2.75, z: 5.2, r: 0.3 },
    { x: 4.3, z: 4.4, r: 0.8 }, { x: -4.2, z: 4.6, r: 0.75 }, { x: -4.9, z: 3.5, r: 0.6 },
  ];
  return finish(k, glow, counter, blockers);
}

/** 앞 가게: 파낸 자리(뒷벽·선반·계산대) + 빨강·하양 차양 + 기둥 + 나무 바닥 */
function stall(k: Kit, glow: Kit, rand: () => number) {
  const ZB = 1.7, ZF = Math.cos(CAN.GAP) * CAN.R0, XW = Math.sin(CAN.GAP) * CAN.R0 + 0.1, B = CAN.BASE, YR = CAN.RECESS;
  // 파낸 공간: 바닥·뒷벽(세로 판자)·옆벽·천장
  k.tag = 'recess';
  k.add(box(2 * XW, 0.06, ZF - ZB + 0.3), COL.woodLight, M([0, B + 0.03, (ZB + ZF) / 2]));
  k.add(box(2 * XW, YR - B, 0.12), 0xb07a48, M([0, (YR + B) / 2, ZB]));
  for (let i = 0; i < 7; i++) glow.add(box(0.09, 0.09, 0.09), 0xffd27a, M([-XW + 0.4 + i * (2 * XW - 0.8) / 6, YR - 0.2 - (i % 2) * 0.06, ZF - 0.25]), 0); // 천장 꼬마전구
  for (let i = 0; i < 5; i++) k.add(box(0.05, YR - B, 0.04), COL.woodDark, M([-XW + (i + 0.5) * (2 * XW) / 5, (YR + B) / 2, ZB + 0.07]), 0);
  for (const s of [-1, 1]) k.add(box(0.2, YR - B, ZF - ZB + 0.2), COL.woodDark, M([s * XW, (YR + B) / 2, (ZB + ZF) / 2]));
  k.add(box(2 * XW + 0.2, 0.2, ZF - ZB + 0.3), COL.woodDark, M([0, YR, (ZB + ZF) / 2]));
  // 앞 테두리 나무틀(자른 자리 이음매 가림)
  for (const s of [-1, 1]) k.add(box(0.28, YR - B + 0.1, 0.3), COL.wood, M([s * (XW - 0.02), (YR + B) / 2, ZF - 0.02]));
  k.add(box(2 * XW + 0.3, 0.3, 0.3), COL.wood, M([0, YR, ZF + 0.02]));

  // 선반 3단 + 병·작은 깡통
  k.tag = 'shelves';
  const jarCols = [0xf2a541, 0x7cc47a, 0xef6f6c, 0x8fb8e8, 0xf6d55c, 0xc792e0, 0xf08f5a];
  for (let s = 0; s < 2; s++) {
    const y = B + 1.3 + s * 0.8;
    k.add(box(2 * XW - 0.3, 0.07, 0.42), COL.woodLight, M([0, y, ZB + 0.25]));
    for (let i = 0; i < 5; i++) {
      const x = -XW + 0.6 + i * ((2 * XW - 1.2) / 4) + (rand() - 0.5) * 0.1;
      if (s === 0 && (i === 1 || i === 3)) { // 작은 깡통 탑
        for (let j = 0; j < 2; j++) {
          k.add(cyl(0.12, 0.12, 0.16, 6), (p) => (Math.abs(p.y) < 0.04 ? COL.orange : COL.silver), M([x, y + 0.12 + j * 0.17, ZB + 0.27]), 0);
        }
        continue;
      }
      const c = jarCols[(i + s * 3) % jarCols.length], h = 0.3 + rand() * 0.08;
      k.add(cyl(0.14, 0.14, h, 5), c, M([x, y + 0.035 + h / 2, ZB + 0.26]), 0.06);
      k.add(cyl(0.11, 0.11, 0.07, 5, true), s % 2 ? COL.red : COL.woodLight, M([x, y + 0.07 + h, ZB + 0.26]), 0);
    }
  }

  // 계산대: 앞판 세로 판자 + 윗판 + 바구니 3개
  k.tag = 'counter';
  const CZ = ZF - 0.1, CH = 1.02;
  k.add(box(2 * XW - 0.3, CH - B, 0.6), COL.woodDark, M([0, (CH + B) / 2, CZ]));
  for (let i = 0; i < 8; i++) k.add(box((2 * XW - 0.3) / 8 - 0.03, CH - B - 0.08, 0.06), i % 2 ? COL.wood : COL.woodLight, M([-XW + 0.15 + (i + 0.5) * (2 * XW - 0.3) / 8, (CH + B) / 2 - 0.02, CZ + 0.32]), 0.06);
  k.add(box(2 * XW + 0.1, 0.1, 0.85), COL.woodLight, M([0, CH + 0.05, CZ + 0.05]));
  paw(k, COL.pawCream, 0, (CH + B) / 2, CZ + 0.37, 0.36, 0.04, 0, 6);
  const treats = [0xf0a640, 0xe35d4f, 0x7cc47a, 0xf6d55c, 0xb87a4b];
  for (const [bx, n] of [[-1.5, 0], [-0.1, 1], [1.35, 2]] as const) {
    k.add(cyl(0.38, 0.3, 0.2, 8), 0xc89a5e, M([bx, CH + 0.2, CZ + 0.05]), 0.05);
    k.add(cyl(0.4, 0.4, 0.06, 8, true), 0x9d7140, M([bx, CH + 0.29, CZ + 0.05]), 0);
    for (let j = 0; j < 4; j++) {
      const a = (j / 4) * 6.28 + n;
      const px = bx + Math.cos(a) * 0.17, pz = CZ + 0.05 + Math.sin(a) * 0.17;
      k.add(new THREE.IcosahedronGeometry(0.14, 0), treats[(j + n) % treats.length], M([px, CH + 0.35, pz], [1, 0.8, 1]), 0.05);
    }
  }

  // 바깥 나무 바닥(계단 한 단)
  k.tag = 'deck';
  for (let i = 0; i < 6; i++) {
    const z = ZF + 0.05 + i * 0.4;
    k.add(box(5.8 - (i > 3 ? 0.4 : 0), 0.16, 0.37), i % 2 ? COL.woodLight : 0xb47d48, M([0, i < 4 ? 0.2 : 0.09, z + 0.2]), 0.08);
  }
  k.add(box(5.9, 0.12, 2.0), COL.woodDark, M([0, 0.06, ZF + 0.95]), 0);

  // 차양: 빨강·하양 줄, 앞 끝 물결 무늬. 뒤(깡통 쪽) 높고 앞 낮게
  k.tag = 'awning';
  const yb = YR + 0.55, yf = YR - 0.45, zb = ZF - 0.6, zf = ZF + 2.35, AW = 2.95, n = 8;
  const len = Math.hypot(zf - zb, yb - yf), ang = Math.atan2(yb - yf, zf - zb);
  for (let i = 0; i < n; i++) {
    const x = -AW + (i + 0.5) * (2 * AW) / n, c = i % 2 ? COL.white : COL.red;
    k.add(box((2 * AW) / n + 0.005, 0.09, len), c, M([x, (yb + yf) / 2 + (i % 2 ? 0.0 : 0.012), (zb + zf) / 2], 1, [ang, 0, 0]), 0.03);
    k.add(new THREE.CylinderGeometry((AW / n) * 0.98, (AW / n) * 0.98, 0.09, 5, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), c, M([x, yf + 0.02, zf - 0.02], 1, [ang, 0, 0]), 0.03);
  }
  k.add(box(2 * AW + 0.1, 0.12, 0.14), COL.woodDark, M([0, yb - 0.02, zb]), 0); // 차양 뒤 가로대
  // 기둥 + 받침대 + 버팀대 + 등불
  for (const s of [-1, 1]) {
    k.add(box(0.2, yf, 0.2), COL.wood, M([s * 2.75, yf / 2, zf - 0.25]));
    k.add(box(0.26, 0.12, 0.26), COL.woodDark, M([s * 2.75, 0.06, zf - 0.25]), 0);
    k.add(box(0.12, 0.12, 1.6), COL.woodDark, M([s * 2.75, yf - 0.35, zf - 1.0], 1, [-0.35, 0, 0]), 0);
    k.add(box(0.5, 0.07, 0.07), COL.woodDark, M([s * 3.0, yf - 0.5, zf - 0.25]), 0);
    lantern(k, glow, s * 3.2, yf - 1.45, zf - 0.25, 1, 0.2);
  }
}

/** 오른쪽 발바닥 간판, 왼쪽 동그란 창, 입간판, 통·상자, 등불 기둥 */
function sideProps(k: Kit, glow: Kit, rand: () => number) {
  // 큰 나무 발바닥 간판(오른쪽 옆)
  k.tag = 'pawSign';
  const t = 0.92, y = 3.15, r = rAt(y) + 0.2;
  k.push(M([Math.sin(t) * r, y, Math.cos(t) * r], 1, [0, t, 0]));
  paw(k, 0xa8682f, 0, 0, -0.04, 1.95, 0.22, 0, 10); // 발바닥 모양 나무판
  paw(k, COL.pawCream, 0, 0.0, 0.1, 1.2, 0.1, 0, 12);
  k.add(new THREE.TorusGeometry(1.25, 0.09, 4, 10, Math.PI * 0.75).rotateZ(Math.PI * 0.12), 0xd9963e, M([0, 0.25, -0.05]), 0); // 위 고리 장식
  k.pop();
  // 간판 아래 작은 네모 창(불빛)
  const tq = 1.05, yq = 1.45, rq = rAt(yq) + 0.03;
  k.push(M([Math.sin(tq) * rq, yq, Math.cos(tq) * rq], 1, [0, tq, 0]));
  k.add(box(0.95, 0.85, 0.1), COL.wood, undefined, 0);
  k.add(box(1.1, 0.12, 0.25), COL.woodLight, M([0, 0.5, 0.06]), 0);
  k.add(box(0.06, 0.7, 0.14), COL.woodDark, M([0, 0, 0.05]), 0);
  k.add(box(0.8, 0.06, 0.14), COL.woodDark, M([0, 0, 0.05]), 0);
  k.pop();
  glow.add(new THREE.PlaneGeometry(0.75, 0.68), 0xffc56e, M([Math.sin(tq) * (rq + 0.06), yq, Math.cos(tq) * (rq + 0.06)], 1, [0, tq, 0]), 0);
  // 동그란 창(왼쪽 위)
  k.tag = 'aframe+window';

  // 입간판(A자)
  k.push(M([-3.7, 0, 6.6], 1, [0, 0.45, 0]));
  for (const s of [-1, 1]) k.add(box(0.8, 1.15, 0.07), COL.wood, M([0, 0.55, s * 0.2], 1, [s * -0.2, 0, 0]));
  k.add(roundPlate(0.66, 0.7, 0.04, 0.12, 2), 0x5a3d2a, M([0, 0.66, 0.34], 1, [-0.2, 0, 0]), 0);
  paw(k, COL.pawCream, 0, 0.64, 0.37, 0.4, 0.03, 0, 6);
  k.pop();

  // 통·상자: 오른쪽엔 공·물고기 장난감, 왼쪽엔 뼈다귀
  k.tag = 'barrels';
  barrel(k, 4.3, 0, 4.6, 0.5, 0.95);
  stripeBall(k, 4.15, 1.02, 4.7, 0.24, [0x7cc47a, 0xe35d4f, 0xf6d55c], [0, 0, 0], 7);
  stripeBall(k, 4.5, 1.0, 4.45, 0.22, [0xf6d55c, 0x6fa9e0, 0xe35d4f], [0, 0, 0], 7);
  k.add(fishGeo(0.7, 0.32, 0.1, false), 0x5b8fd6, M([4.35, 1.1, 4.95], 1, [0, 0.3, 1.1]), 0);
  barrel(k, -4.25, 0, 4.7, 0.48, 0.9);
  for (let i = 0; i < 0; i++) bone(k, M([-4.25 + (rand() - 0.5) * 0.4, 0.95 + i * 0.08, 4.7 + (rand() - 0.5) * 0.4], 0.4, [0, rand() * 3, 0.5 - rand()]));
  k.add(fishGeo(0.7, 0.32, 0.1, false), 0x5b8fd6, M([-4.2, 1.0, 4.75], 1, [0, -0.3, -1.0]), 0);
  k.add(box(0.8, 0.6, 0.8), COL.woodLight, M([-4.9, 0.3, 3.5], 1, [0, 0.3, 0]));
  k.add(box(0.84, 0.08, 0.84), COL.woodDark, M([-4.9, 0.56, 3.5], 1, [0, 0.3, 0]), 0);
  stripeBall(k, -4.9, 0.85, 3.5, 0.25, [0xf6d55c, 0x7cc47a, 0xf6d55c], [0, 0, 0], 7);
  // 등불 기둥(오른쪽 앞)
  k.tag = 'lanterns';
  k.add(box(0.16, 2.3, 0.16), COL.woodDark, M([5.4, 1.15, 5.4]));
  k.add(box(0.6, 0.1, 0.1), COL.woodDark, M([5.15, 2.25, 5.4]));
  lantern(k, glow, 4.95, 1.35, 5.4, 0.9, 0.2);
}

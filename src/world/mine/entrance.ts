// 광산 바깥: 바위산(반타원체) + 입구를 둘러싼 둥근 바위 더미 + 굵은 나무 문틀 + 랜턴 + 상자·통·광차·울타리 + 흙마당.
// 바깥은 장면 조명(해·밤)을 받는 일반 재질, 랜턴 유리·빛무리만 굴 안 주머니(g·h)로 간다.
import * as THREE from 'three';
import { Bag, mat, hash, rough } from './kit';
import { MINE } from './layout';
import { Bags, WOOD, WOOD_D, WOOD_L, IRON, box, rbox, boulder, wallLantern, crate, barrel, cart, geo } from './props';
import type { Blocker } from './interior';
import { SOFT, mixHex } from '../soft';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const HW = MINE.HW, W = HW - 3; // 입구 반폭(예전 3 → 4.5). W = 넓어진 만큼 옆으로 민다
const PINK = [0xc9a497, 0xbe988a, 0xd2b0a2, 0xb48f82, 0xc7a08f];
const MOSS = [0x93b04e, 0x7fa243, 0xa5bd5a];
const GRASS = 0x8fbf63, GRASS_D = 0x79ad57;
const TREE_BALL = new THREE.SphereGeometry(1, 5, 3); // ?soft=1 산 위 나무 잎(삼각형 20개 = 예전 각진 공과 같음)

/** 큰 바위산: 굴 위를 덮는다. 입구 앞쪽은 구멍(바위 더미가 가림).
 *  ?soft=1: 울퉁불퉁을 줄이고 법선·색을 꼭짓점마다 매끈하게(둥근 풀 언덕 + 옆면 분홍 흙, 삼각형 수 같음) */
function hill(b: Bag) {
  const { cz, rx, rz, h } = MINE.HILL;
  const g = new THREE.SphereGeometry(1, 34, 11, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes.position;
  const bump = SOFT ? 0.035 : 0.12, wave = SOFT ? 0.035 : 0.05;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = y < 0.02 ? 1.04 : 1 + (hash(Math.round(x * 40), Math.round(y * 40), Math.round(z * 40)) - 0.5) * bump + Math.sin(x * 7) * Math.cos(z * 6) * wave;
    p.setXYZ(i, x * k * rx, y < 0.02 ? -0.6 : y * k * h * (1 + 0.12 * Math.sin(x * 4 + 1)), cz + z * k * rz);
  }
  if (SOFT) g.computeVertexNormals(); // 꼭짓점을 나눠 쓰는 상태에서 계산 → 매끈
  const ng = g.toNonIndexed(), q = ng.attributes.position, qn = ng.attributes.normal, keep: number[] = [], kn: number[] = [];
  for (let t = 0; t < q.count; t += 3) {
    let cx = 0, cy = 0, cz2 = 0;
    for (let v = 0; v < 3; v++) { cx += q.getX(t + v) / 3; cy += q.getY(t + v) / 3; cz2 += q.getZ(t + v) / 3; }
    if (Math.abs(cx) < HW + 1.2 && cy < 7.6 && cz2 > -9) continue;
    for (let v = 0; v < 3; v++) { keep.push(q.getX(t + v), q.getY(t + v), q.getZ(t + v)); kn.push(qn.getX(t + v), qn.getY(t + v), qn.getZ(t + v)); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
  if (SOFT) {
    out.setAttribute('normal', new THREE.Float32BufferAttribute(kn, 3));
    const sm = (a: number, c: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (c - a))); return t * t * (3 - 2 * t); };
    b.add(out, (c, n) => {
      const w = 0.5 + 0.5 * Math.sin(c.x * 0.21 + c.z * 0.17) * Math.cos(c.z * 0.13 - c.x * 0.05); // 넓고 느린 얼룩
      const side = mixHex(0xcfae9f, 0xbf9a8b, w), moss = mixHex(0x9fbb5e, 0x8fb257, w), grass = mixHex(0x9bc96e, 0x8cbd63, w);
      const t1 = sm(0.55, 0.78, n.y), t2 = sm(0.78, 0.92, n.y);
      return mixHex(mixHex(side, moss, t1), grass, t2);
    }, undefined, { smooth: true, vcol: true });
  } else b.add(out, (c, n) => {
    const r = hash(Math.round(c.x), Math.round(c.z), 4);
    if (n.y > 0.9 - r * 0.08) return r > 0.5 ? GRASS : GRASS_D;
    if (n.y > 0.8) return MOSS[Math.floor(r * 3)];
    return PINK[Math.floor(r * PINK.length)];
  });
  // 산 위 둥근 나무 몇 그루
  for (const [x, z, s] of [[-9, -24, 1.2], [7, -30, 1.4], [-3, -44, 1.3], [12, -48, 1.1], [-13, -50, 1.2], [3, -58, 1.0], [-8, -68, 1.3], [10, -76, 1.2], [-2, -86, 1.4], [-12, -94, 1.1], [7, -100, 1.2]]) {
    const top = h * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2 - ((z - cz) / rz) ** 2)) - 0.4;
    b.add(new THREE.CylinderGeometry(0.25, 0.35, 1.6, 6), 0x8a5d3a, mat([x, top + 0.8 * s, z], s));
    if (SOFT) { // 매끈한 잎 공 둘(아래 진하고 위 밝게)
      b.add(TREE_BALL, (_, n) => mixHex(0x5f9e50, 0x86c06a, 0.5 + n.y * 0.5), mat([x, top + 2.5 * s, z], [1.5 * s, 1.35 * s, 1.5 * s]), { vcol: true });
      b.add(TREE_BALL, (_, n) => mixHex(0x76b25e, 0x9ccf78, 0.5 + n.y * 0.5), mat([x + 0.5 * s, top + 3.3 * s, z - 0.3], 0.95 * s), { vcol: true });
      continue;
    }
    b.add(rough(geo.ICO0, 0.08, x * 3), 0x6fae5c, mat([x, top + 2.5 * s, z], [1.5 * s, 1.35 * s, 1.5 * s]));
    b.add(rough(geo.ICO0, 0.08, z * 3), 0x86c06a, mat([x + 0.5 * s, top + 3.3 * s, z - 0.3], 0.95 * s));
  }
}

/** 입구 둘레 바위 더미(분홍빛 황갈색, 위에 이끼) */
function pile(b: Bag) {
  let n = 0;
  for (let row = 0; row < 5; row++) {
    const y = 0.6 + row * 1.55;
    const half = 12.5 + W - row * 1.6;
    for (let x = -half; x <= half + 0.01; x += 2.35) {
      const jx = x + (hash(row, x, 1) - 0.5) * 0.9, jy = y + (hash(row, x, 2) - 0.5) * 0.5;
      const r = 1.35 + hash(row, x, 3) * 0.6;
      if (Math.abs(jx) - r * 0.75 < HW + 0.6 && jy - r * 0.7 < 6.6) continue; // 문틀 자리 비움
      const z = 0.4 - row * 0.85 - 0.028 * Math.max(0, Math.abs(jx) - W) ** 2 - (Math.abs(jx) < 5 + W ? 0.6 : 0);
      const c = PINK[n++ % PINK.length];
      boulder(b, c, V(jx, jy, z), r, row * 31 + Math.round(x * 3), [1.05, 0.85, 0.9], row < 2 || Math.abs(jx) < 6 ? 1 : 0, hash(row, x) * 2);
      if (hash(row, x, 5) > 0.45 && row > 0) {
        b.add(rough(geo.ICO0, 0.1, n), MOSS[n % 3], mat([jx + (hash(n) - 0.5) * 0.5, jy + r * 0.72, z + 0.1], [r * 0.55, r * 0.14, r * 0.5], [0, n, 0]));
      }
    }
  }
  // 문틀 바로 옆 기둥 뒤(하늘이 비치지 않게)
  for (const s of [-1, 1]) for (const [y, r] of [[0.9, 1.4], [3.0, 1.35], [5.1, 1.3], [7.0, 1.2]]) {
    boulder(b, PINK[n++ % 5], V(s * (HW + 1.55 + (y > 6 ? 0 : 0.2)), y, -0.9), r, n * 11, [0.9, 0.85, 1.1], 0);
  }
  // 문틀 바로 위 큰 바위(가로보 위에 얹힌 느낌)
  for (const [x, y, z, r] of [[-3.3, 7.6, -0.9, 1.6], [0.6, 7.9, -1.2, 1.7], [4.3, 7.5, -0.8, 1.5], [-6.2, 6.9, -0.6, 1.3], [6.8, 6.6, -0.4, 1.3], [-1.4, 8.3, -1.6, 1.2]]) {
    boulder(b, PINK[n++ % 5], V(x, y, z), r, n * 7, [1.1, 0.8, 0.9]);
    b.add(rough(geo.ICO0, 0.1, n), MOSS[n % 3], mat([x, y + r * 0.66, z + 0.2], [r * 0.5, r * 0.13, r * 0.45], [0, n, 0]));
  }
  // 발치 잔돌
  for (let i = 0; i < 12; i++) {
    const s = i % 2 ? 1 : -1, x = s * (4 + hash(i) * 9), z = 1.4 + hash(i, 2) * 3 - Math.abs(x) * 0.2;
    boulder(b, PINK[i % 5], V(x, 0.1, z), 0.3 + hash(i, 3) * 0.35, 500 + i, [1, 0.6, 1], 0);
  }
}

/** 굵은 나무 문틀(기둥 = 판자 두 장, 큰 가로보 + 철판, 비스듬 받침) */
function portal(b: Bag) {
  for (const s of [-1, 1]) {
    const px = HW + 0.17;
    for (const k of [-1, 1]) rbox(b, k > 0 ? WOOD : WOOD_L, [s * px + k * 0.21, 2.75, 0], [0.42, 5.5, 0.86]);
    box(b, WOOD_D, [s * px, 0.4, 0.02], [1.08, 0.8, 1.02]);
    box(b, IRON, [s * px, 0.45, 0.54], [0.42, 0.42, 0.06]);
    box(b, IRON_D(), [s * px, 0.45, 0.58], [0.12, 0.12, 0.04]);
    // 받침: 기둥 → 가로보
    b.add(geo.RBOX, WOOD_D, mat([s * (HW - 0.85), 4.75, 0.05], [0.5, 2.3, 0.5], [0, 0, s * 0.85]));
  }
  rbox(b, WOOD, [0, 5.95, 0.08], [8.9 + 2 * W, 0.58, 1.05]);
  rbox(b, WOOD_L, [0, 6.5, 0.0], [8.5 + 2 * W, 0.55, 1.0]);
  rbox(b, WOOD_D, [0, 7.0, -0.35], [9.4 + 2 * W, 0.5, 0.9]);
  for (const s of [-1, 1]) {
    box(b, IRON, [s * (HW + 0.55), 6.22, 0.62], [0.55, 0.55, 0.06]);
    box(b, IRON_D(), [s * (HW + 0.55), 6.22, 0.66], [0.15, 0.15, 0.04]);
    box(b, IRON, [s * (HW + 0.17), 5.3, 0.45], [0.5, 0.5, 0.06]);
  }
}
const IRON_D = () => 0x3d383f;

export function buildEntrance(out: Bag, B: Bags, blockers: Blocker[]) {
  hill(out);
  pile(out);
  portal(out);
  // 문틀 랜턴(앞쪽)
  for (const s of [-1, 1]) wallLantern({ ...B, s: out }, V(s * (HW + 0.17), 4.3, 0.43), V(0, 0, 1), false);
  // 흙마당
  out.add(new THREE.CircleGeometry(1, 22).rotateX(-Math.PI / 2), 0xc49a6c, mat([0, 0.03, 4.2], [8.5 + W, 1, 5.5]));
  out.add(new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2), 0xb68c60, mat([-1.5, 0.045, 3.2], [3.2, 1, 3.6]));
  for (let i = 0; i < 10; i++) boulder(out, 0x9b968f, V((hash(i, 8) - 0.5) * 11, 0.08, 2 + hash(i, 9) * 6), 0.12 + hash(i) * 0.12, 700 + i, [1, 0.6, 1], 0);
  // 왼쪽: 상자 더미·통, 오른쪽: 통(울타리는 한 맵 대결에서 곡괭이 상점 자리라 뺌)
  const ob: Bags = { ...B, s: out };
  crate(ob, V(-5.0 - W, 0, 1.3), 1.15, 0.1, 'gray', 21);
  crate(ob, V(-5.2 - W, 1.15, 1.1), 0.95, -0.2, 'gray', 22);
  crate(ob, V(-6.6 - W, 0, 2.4), 1.0, 0.5, 'mix', 23);
  barrel(ob, V(-4.0 - W, 0, 2.9), 1.05, 'gray', 24);
  barrel(ob, V(4.4 + W, 0, 1.6), 1.0, 'gray', 25);
  barrel(ob, V(5.3 + W, 0, 2.6), 0.95, false, 26);
  blockers.push({ x: -5.3 - W, z: 1.4, r: 1.0 }, { x: -6.6 - W, z: 2.4, r: 0.8 }, { x: -4.0 - W, z: 2.9, r: 0.55 }, { x: 4.4 + W, z: 1.6, r: 0.55 }, { x: 5.3 + W, z: 2.6, r: 0.55 });
  // 입구 바로 안 레일 위 광차
  cart({ ...B, s: out }, V(MINE.RAIL_X, 0, -0.6), 0, 'mix', 27);
  blockers.push({ x: MINE.RAIL_X, z: -0.6, r: 1.0 });
  // 풀 포기
  for (let i = 0; i < 9; i++) {
    const s = i % 2 ? 1 : -1, x = s * (3.8 + W + hash(i, 1) * 8), z = 2.2 + hash(i, 2) * 3.5 - Math.abs(x) * 0.15;
    for (let k = 0; k < 3; k++) out.add(new THREE.ConeGeometry(0.08, 0.5, 3), k % 2 ? GRASS : 0x6fa04c, mat([x + (k - 1) * 0.1, 0.22, z], 1, [(k - 1) * 0.35, k, 0]));
  }
}

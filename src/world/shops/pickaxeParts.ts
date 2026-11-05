// 곡괭이 상점 부품: 두툼한 판자 지붕 + 고양이 귀, 앞 소품(털 통·상자·나무통·깃발·울타리), 곡괭이 한 자루
import * as THREE from 'three';
import { Kit, M, box, cyl, paw, barrel, tuft } from './kit';
import { PK, PCOL } from './pickaxeShop';

/** 곡괭이(손잡이 세로, 머리 위). m = 손잡이 가운데 */
export function pickaxe(k: Kit, m: THREE.Matrix4) {
  const C = PCOL;
  k.push(m);
  k.add(cyl(0.045, 0.055, 1.25, 6), C.wood, M([0, 0, 0]), 0);
  k.add(box(0.13, 0.16, 0.13), C.ironDark, M([0, 0.6, 0]), 0);
  const arc = 2.3;
  k.add(new THREE.TorusGeometry(0.5, 0.065, 4, 8, arc).rotateZ(Math.PI / 2 - arc / 2), C.iron, M([0, 0.18, 0], [1, 1, 1.3]), 0);
  for (const s of [-1, 1]) {
    const a = Math.PI / 2 + s * arc / 2;
    k.add(new THREE.ConeGeometry(0.065, 0.2, 5), C.iron, M([Math.cos(a) * 0.5, 0.18 + Math.sin(a) * 0.5, 0], [1, 1, 1.3], [0, 0, a - Math.PI + (s > 0 ? 0 : Math.PI)]), 0);
  }
  k.pop();
}

function earShape(sc: number, flip: number) {
  const s = new THREE.Shape(), f = (x: number) => x * flip * sc;
  s.moveTo(f(-0.95), 0);
  s.quadraticCurveTo(f(-0.8), 1.25 * sc, f(0.05), 1.95 * sc);
  s.quadraticCurveTo(f(0.3), 2.12 * sc, f(0.42), 1.85 * sc);
  s.quadraticCurveTo(f(0.9), 1.05 * sc, f(0.95), 0);
  s.lineTo(f(-0.95), 0);
  return s;
}

/** 지붕: 줄마다 판자 여러 장(길이·기울기 제각각), 용마루 덩어리, 앞뒤 두꺼운 박공널, 고양이 귀 */
export function roof(k: Kit, rand: () => number) {
  const { W, ZB, ZF, WALL, PITCH } = PK, C = PCOL;
  const Yr = WALL + 0.5 + W * Math.tan(PITCH) + 0.15, over = 0.75;
  const L = (W + over) / Math.cos(PITCH), rows = 4, z0 = ZB - 0.55, z1 = ZF + 0.6;
  const roofCols = [0x9a6640, 0x8a5634, 0xa8744a, 0x7c4c2e];
  for (const s of [-1, 1]) {
    for (let r = 0; r < rows; r++) {
      const d = (r + 0.55) * (L / rows);
      let z = z0;
      while (z < z1 - 0.05) {
        const len = Math.min(0.75 + rand() * 0.7, z1 - z);
        k.add(box(L / rows + 0.22, 0.2, len - 0.04), roofCols[Math.floor(rand() * roofCols.length)],
          M([s * d * Math.cos(PITCH), Yr - d * Math.sin(PITCH) + 0.02 * r, z + len / 2], 1, [(rand() - 0.5) * 0.05, 0, -s * (PITCH - 0.07 + (rand() - 0.5) * 0.05)]), 0.05);
        z += len;
      }
    }
    // 박공널(앞·뒤), 앞쪽은 두 겹으로 두툼하게
    for (const [z, th] of [[z1 + 0.05, 0.36], [z0 - 0.05, 0.28]] as const) {
      k.add(box(L + 0.1, th, 0.32), C.wood, M([s * (L / 2) * Math.cos(PITCH), Yr - (L / 2) * Math.sin(PITCH) + 0.12, z], 1, [0, 0, -s * PITCH]));
    }
    for (let i = 0; i < 3; i++) { // 박공널 위 덩어리 판자(계단처럼 삐죽)
      const d = 0.6 + i * 1.35;
      k.add(box(0.95, 0.24, 0.42), roofCols[i % 4], M([s * d * Math.cos(PITCH), Yr - d * Math.sin(PITCH) + 0.36, z1 + 0.02], 1, [0, 0, -s * PITCH + s * 0.08]), 0.05);
    }
  }
  // 용마루: 비스듬히 얹은 각목 덩어리
  for (let z = z0 - 0.05; z < z1; z += 0.9) k.add(box(0.5, 0.5, 0.86), roofCols[Math.floor(rand() * 4)], M([0, Yr + 0.18, z + 0.43], 1, [0, 0, Math.PI / 4 + (rand() - 0.5) * 0.1]), 0.05);

  k.tag = 'ears';
  // 고양이 귀 두 개(갈색 테 + 분홍 속 + 연분홍 털결)
  for (const s of [-1, 1]) {
    const ex = s * 2.25, ey = Yr - 2.25 * Math.tan(PITCH) - 0.4;
    k.push(M([ex, ey, 1.7], 1.25, [-0.08, -s * 0.18, -s * 0.2]));
    k.add(new THREE.ExtrudeGeometry(earShape(1.05, s), { depth: 0.5, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 1, curveSegments: 5 }), 0x7a4a30, M([0, 0, -0.25]), 0);
    k.add(new THREE.ExtrudeGeometry(earShape(0.7, s), { depth: 0.1, bevelEnabled: false, curveSegments: 4 }), C.pink, M([s * 0.05, 0.28, 0.27]), 0);
    for (let i = 0; i < 5; i++) {
      const x = s * (-0.35 + i * 0.17), h = 0.55 + (2 - Math.abs(i - 2)) * 0.18;
      k.add(new THREE.ConeGeometry(0.06, h, 4), C.pinkLight, M([x, 0.38 + h / 2, 0.42], [1, 1, 0.4], [0, 0, -x * 0.35]), 0);
    }
    k.pop();
  }
}

/** 털 통(손잡이 + 발바닥 무늬) */
function tub(k: Kit, rand: () => number, x: number, y: number, z: number, r: number, h: number, nTuft: number) {
  const C = PCOL;
  k.push(M([x, y, z]));
  k.add(new THREE.CylinderGeometry(r, r * 0.86, h, 12).translate(0, h / 2, 0), C.plank, undefined, 0.04);
  for (let i = 0; i < 5; i++) { // 세로 판자 이음새(앞쪽만)
    const a = -0.95 + i * 0.475;
    k.add(box(0.04, h * 0.95, 0.03), C.woodDark, M([Math.sin(a) * r * 0.93, h / 2, Math.cos(a) * r * 0.93], 1, [-0.08 * Math.cos(a), a, 0]), 0);
  }
  for (const t of [0.15, 0.85]) k.add(cyl(r * (0.88 + t * 0.13), r * (0.88 + t * 0.13), 0.08, 12, true), C.ironDark, M([0, h * t, 0]), 0);
  for (const s of [-1, 1]) k.add(box(0.14, 0.32, 0.36), C.wood, M([s * (r + 0.02), h + 0.08, 0]), 0);
  paw(k, C.cream, 0, h * 0.5, r * 0.93 + 0.03, 0.42, 0.06, 0, 7);
  for (let i = 0; i < nTuft; i++) {
    const a = (i / nTuft) * 6.28 + rand(), rr = i === 0 ? 0 : r * 0.5;
    tuft(k, rand, Math.cos(a) * rr, h + 0.12 + (i === 0 ? 0.3 : 0), Math.sin(a) * rr, r * (i === 0 ? 0.72 : 0.58));
  }
  k.pop();
}

function crate(k: Kit, x: number, y: number, z: number, s: number, ry = 0, xBrace = true) {
  const C = PCOL;
  k.push(M([x, y, z], s, [0, ry, 0]));
  k.add(box(1, 1, 1), C.wood, M([0, 0.5, 0]));
  for (const sy of [0.04, 0.96]) k.add(box(1.04, 0.1, 1.04), C.woodDark, M([0, sy, 0]), 0);
  for (const sx of [-1, 1]) k.add(box(0.1, 1.0, 1.04), C.woodDark, M([sx * 0.47, 0.5, 0]), 0);
  if (xBrace) for (const t of [-1, 1]) k.add(box(0.1, 1.2, 0.04), C.woodDark, M([0, 0.5, 0.52], 1, [0, 0, t * 0.78]), 0);
  k.pop();
}

/** 앞 소품 */
export function frontProps(k: Kit, glow: Kit, rand: () => number) {
  const { W, ZF } = PK, C = PCOL;
  void glow;
  // 왼쪽 큰 털 통(돌 받침 위), 오른쪽 털 통(돌 위), 오른쪽 앞 작은 상자
  for (const [x, z, h] of [[-2.35, 3.05, 0.5], [2.95, 2.95, 0.4]] as const) {
    k.add(box(1.7, h, 1.5), C.stoneBase, M([x, h / 2, z]), 0.05);
    for (let i = 0; i < 4; i++) k.add(box(0.6, h * 0.6, 0.12), i % 2 ? C.stoneBase2 : C.stoneBase, M([x - 0.6 + i * 0.4, h * 0.35, z + 0.78]), 0.05);
  }
  tub(k, rand, -2.35, 0.5, 3.05, 0.78, 0.85, 4);
  tub(k, rand, 2.95, 0.4, 2.95, 0.72, 0.75, 3);
  crate(k, 4.05, 0, 3.75, 0.75, -0.2, true);
  tuft(k, rand, 4.05, 0.82, 3.75, 0.4);
  // 왼쪽: 쌓은 상자 + 나무통(털 담김)
  crate(k, -4.15, 0, 1.0, 0.85, 0.1, false);
  crate(k, -4.2, 0, 2.0, 0.85, -0.1, true);
  barrel(k, -3.95, 0, 3.55, 0.48, 0.85, 0x9a6438);
  tuft(k, rand, -3.95, 0.9, 3.55, 0.42);
  // 왼쪽 벽 깃발(발바닥)
  k.push(M([-W - 0.2, 2.45, 0.6], 1, [0, -Math.PI / 2, 0]));
  k.add(cyl(0.04, 0.04, 1.1, 5).rotateZ(Math.PI / 2), C.ironDark, M([0, 0.72, 0.06]), 0);
  k.add(box(0.94, 1.3, 0.05), C.orange, M([0, 0.05, 0]), 0);
  k.add(box(0.8, 1.2, 0.06), C.cream, M([0, 0.07, 0.01]), 0);
  for (const s of [-1, 1]) k.add(new THREE.ConeGeometry(0.24, 0.32, 3), C.cream, M([s * 0.24, -0.68, 0.01], [1, 1, 0.15], [0, 0, Math.PI]), 0);
  paw(k, 0x7a4a30, 0, 0.1, 0.05, 0.45, 0.03, 0, 6);
  k.pop();
  // 오른쪽 낮은 울타리
  for (const z of [0.9, 2.2]) k.add(box(0.16, 1.0, 0.16), C.wood, M([W + 0.95, 0.5, z]));
  for (const y of [0.4, 0.8]) k.add(box(0.08, 0.12, 1.6), C.woodLight, M([W + 0.95, y, 1.55]), 0);
  void ZF;
}

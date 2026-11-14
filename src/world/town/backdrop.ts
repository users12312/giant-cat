// 먼 산: 겹겹이 옅어지는 저폴리 산봉우리 + 산자락 소나무 숲. 한 덩어리(그리기 1번).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, rng } from '../shops/kit';
import { pine } from './trees';

const SKY = new THREE.Color(0xa9d0ee); // 먼 산은 푸른 안개빛으로

/** 봉우리 하나: 링 4겹을 삐뚤게 쌓은 원뿔. 높이 따라 숲 초록 → 연초록 → 바위색. haze = 하늘색에 섞는 정도 */
function peak(pos: number[], col: number[], cx: number, cz: number, r: number, h: number, rzK: number, seed: number, haze: number) {
  const rand = rng(seed), N = 9, fr = [0.36, 0.68, 1.0, 1.3], hy = [0.72, 0.4, 0.1, -0.15];
  const rot = rand() * 6;
  const ring: THREE.Vector3[][] = fr.map((f, k) => Array.from({ length: N }, (_, i) => {
    const a = rot + (i / N) * Math.PI * 2 + (rand() - 0.5) * 0.35, rr = r * f * (1 + (rand() - 0.5) * 0.3);
    return new THREE.Vector3(cx + Math.cos(a) * rr, h * hy[k] * (1 + (rand() - 0.5) * 0.12), cz + Math.sin(a) * rr * rzK);
  }));
  const apex = new THREE.Vector3(cx + (rand() - 0.5) * r * 0.1, h, cz);
  const c = new THREE.Color(), cen = new THREE.Vector3(cx, 0, cz);
  const push = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3) => {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a));
    const mid = new THREE.Vector3().add(a).add(b).add(d).multiplyScalar(1 / 3);
    if (n.dot(mid.clone().sub(cen).setY(0.5 * r)) < 0) [b, d] = [d, b]; // 바깥을 보게
    const t = mid.y / h, v = rand();
    c.set(t > 0.78 ? 0xd2bd92 : t > 0.5 ? (v > 0.5 ? 0x93b85a : 0x86ad52) : t > 0.22 ? (v > 0.5 ? 0x5f9c4a : 0x528f44) : 0x417f3e);
    c.offsetHSL(0, 0, (v - 0.5) * 0.05).lerp(SKY, haze);
    for (const p of [a, b, d]) { pos.push(p.x, p.y, p.z); col.push(c.r, c.g, c.b); }
  };
  for (let i = 0; i < N; i++) push(apex, ring[0][i], ring[0][(i + 1) % N]);
  for (let k = 0; k < 3; k++) for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    push(ring[k][i], ring[k + 1][i], ring[k + 1][j]); push(ring[k][i], ring[k + 1][j], ring[k][j]);
  }
}

export interface Backdrop { mesh: THREE.Mesh; tris: number }

/** 한 맵 대결: 걷는 땅 x ±40 · z -40~56, 냥님 뒷마당 언덕 x ±40~±98, 숲은 그 바깥 약 30m. 먼 산·언덕은 그보다 바깥에만 */
export function buildBackdrop(): Backdrop {
  const pos: number[] = [], col: number[] = [];
  // 북쪽 3겹: 가까운 산(진하게) → 먼 산(하늘색으로 옅게)
  [[-120, -140, 56, 40, 0], [-62, -146, 62, 46, 0], [8, -150, 66, 44, 0], [72, -144, 60, 42, 0], [128, -138, 56, 38, 0]]
    .forEach(([x, z, r, h], i) => peak(pos, col, x, z, r, h, 0.55, 10 + i, 0.05));
  [[-150, -192, 85, 78], [-60, -200, 90, 92], [30, -196, 92, 86], [120, -190, 86, 80], [190, -186, 80, 72]]
    .forEach(([x, z, r, h], i) => peak(pos, col, x, z, r, h, 0.6, 30 + i, 0.4));
  [[-100, -255, 120, 120], [40, -260, 130, 130], [160, -250, 110, 110]].forEach(([x, z, r, h], i) => peak(pos, col, x, z, r, h, 0.6, 50 + i, 0.62));
  // 동·서·남쪽 낮은 언덕(뒷마당 언덕·숲 바깥)
  [[178, -40, 46, 17], [184, 25, 50, 20], [170, 88, 44, 16], [70, 160, 50, 18], [-10, 172, 56, 20], [-80, 160, 50, 17], [-178, -40, 46, 17], [-184, 25, 50, 20], [-170, 88, 44, 16]]
    .forEach(([x, z, r, h], i) => peak(pos, col, x, z, r, h, 0.8, 70 + i, 0.12));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  // 산자락 소나무 숲(걷는 땅 바깥 띠)
  const rand = rng(99), k = new Kit(rand, 0.05);
  const put = (x0: number, x1: number, z0: number, z1: number, n: number, s0: number) => {
    for (let i = 0; i < n; i++) pine(k, rand, x0 + rand() * (x1 - x0), z0 + rand() * (z1 - z0), s0 * (0.8 + rand() * 0.7), true);
  };
  put(-150, -35, -128, -100, 14, 1.8); put(35, 150, -128, -100, 14, 1.8); // 북쪽(광산 산 뒤는 비움)
  put(128, 168, -100, 100, 16, 1.6); put(-168, -128, -100, 100, 16, 1.6); // 동·서
  put(-120, 120, 104, 136, 16, 1.6); // 남쪽
  const tris = (pos.length / 9) + k.stats['기타'] ;
  const merged = mergeGeometries([g.toNonIndexed(), k.build()], false)!;
  const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  mesh.name = 'town-backdrop';
  return { mesh, tris: Math.round(tris) };
}

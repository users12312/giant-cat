// 냥님 뒷마당 언덕(한 맵 대결): 걷는 땅 서·동쪽 끝(x ±front) 너머를 돌 단 높이만큼 올린 넓은 풀밭.
// 냥님이 커지면 몸·방석이 이 위로 뒤로 자라 들어간다(앞발 고정, 뒤로 자람). 그래서 이 위에는 나무·바위·깃발을 두지 않는다.
// 마을 쪽 앞면은 돌 옹벽(걷는 땅 끝), 나머지 세 쪽은 숲 쪽으로 완만하게 내려간다(숲은 forest.ts 가 둘레 바깥에).
// 한쪽마다 그리기 2번(풀 땅 1 + 옹벽 1), 삼각형 약 1.5천. 화면 밖 쪽은 통째로 안 그린다.
import * as THREE from 'three';
import { SOFT, soften } from '../soft';
import { Kit, M, rng, box, solidMat } from '../shops/kit';
import { bakeLook } from './look';

export interface TerraceOpt {
  h: number; // 높이(m) = 돌 단 높이
  front: number; // 앞면(옹벽)의 |x|
  back: number; // 평평한 윗면이 끝나는 |x|
  z0: number; z1: number; // 평평한 윗면 z 범위
  slope: number; // 윗면 가장자리에서 땅까지 내려가는 거리(m)
}

const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };

/** (x, z) 의 언덕 높이. 걷는 땅(|x| < front)은 0 */
export function terraceHeight(o: TerraceOpt, x: number, z: number) {
  const u = Math.abs(x);
  if (u < o.front) return 0;
  const d = Math.hypot(Math.max(0, u - o.back), Math.max(0, o.z0 - z, z - o.z1));
  return o.h * (1 - sm(0, o.slope, d));
}

const STONE = [0xd2c6ab, 0xc4b89c], CAP = 0xe6dcc6, BASE = 0xa89b82;

/** 한쪽(side -1 서 · +1 동) 언덕: 풀 땅 높이 격자 + 앞 옹벽 */
function oneSide(o: TerraceOpt, side: -1 | 1) {
  const cell = 3.6, u0 = o.front, u1 = o.back + o.slope + 1;
  const za = o.z0 - o.slope - 1, zb = o.z1 + o.slope + 1;
  const nu = Math.ceil((u1 - u0) / cell), nz = Math.ceil((zb - za) / cell);
  const pos: number[] = [], col: number[] = [];
  const LAWN = new THREE.Color(0x9cc46a), LAWN2 = new THREE.Color(0xa9cf72), SLOPE = new THREE.Color(0x7fae55), c = new THREE.Color();
  const P = (i: number, j: number): [number, number, number] => {
    const u = Math.min(u1, u0 + i * cell), z = Math.min(zb, za + j * cell);
    const x = side * u, y = terraceHeight(o, x + side * 1e-3, z);
    return [x, y, z];
  };
  const tint = (p: [number, number, number]) => {
    const n = hash(Math.round(p[0] * 0.4), Math.round(p[2] * 0.4));
    c.copy(LAWN).lerp(LAWN2, n * 0.8).lerp(SLOPE, 1 - p[1] / o.h);
    return c;
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nu; i++) {
    const a = P(i, j), b = P(i + 1, j), d = P(i + 1, j + 1), e = P(i, j + 1);
    if (Math.max(a[1], b[1], d[1], e[1]) < 0.02) continue; // 땅과 같은 높이는 숲 바닥이 맡는다
    const quad = (i + j) % 2 ? [a, e, d, a, d, b] : [a, e, b, b, e, d];
    for (let t = 0; t < 6; t += 3) {
      const tri = quad.slice(t, t + 3);
      const mid: [number, number, number] = [(tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][1] + tri[1][1] + tri[2][1]) / 3, (tri[0][2] + tri[1][2] + tri[2][2]) / 3];
      const tc = tint(mid);
      // 서쪽(side -1)은 x 가 뒤집혀 감기는 방향이 바뀐다 → 위를 보게 맞춘다
      const [p0, p1, p2] = side < 0 ? [tri[0], tri[2], tri[1]] : tri;
      for (const p of [p0, p1, p2]) { pos.push(p[0], p[1] + 0.005, p[2]); col.push(tc.r, tc.g, tc.b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const tgm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const ground = new THREE.Mesh(g, SOFT ? soften(tgm, { rim: 0, pastel: 0.15 }) : tgm);
  ground.receiveShadow = true; ground.name = 'terrace-ground' + side;

  // 앞 옹벽: 큰 돌덩이 줄 + 윗돌 + 아래 어두운 받침. 높이는 언덕 높이를 따라 계단처럼 낮아짐
  const k = new Kit(rng(77 + side), 0.05), seg = 2.5;
  for (let z = za; z < zb - 0.1; z += seg) {
    const zc = z + seg / 2, h = terraceHeight(o, side * (o.front + 0.01), zc);
    if (h < 0.2) continue;
    const ux = side * (o.front + 0.42), i = Math.round((z - za) / seg);
    k.add(box(0.85, h, seg - 0.07), STONE[i % 2], M([ux, h / 2, zc]));
    k.add(box(1.0, 0.16, seg + 0.02), CAP, M([side * (o.front + 0.45), h + 0.06, zc]), 0.03);
    k.add(box(0.95, 0.22, seg), BASE, M([side * (o.front + 0.45), 0.11, zc]), 0.02);
  }
  const wg = k.build(); bakeLook(wg, 1.05);
  const wall = new THREE.Mesh(wg, solidMat()); wall.receiveShadow = true; wall.name = 'terrace-wall' + side;
  return { ground, wall, tris: (pos.length + wg.attributes.position.count * 3) / 9 };
}

/** 양쪽 언덕을 scene 에 넣는다. height(x, z) = 언덕 높이(숲 나무 놓을 때 씀) */
export function buildTerraces(scene: THREE.Scene, o: TerraceOpt) {
  let tris = 0;
  for (const side of [-1, 1] as const) { const t = oneSide(o, side); scene.add(t.ground, t.wall); tris += t.tris; }
  return { tris: Math.round(tris), draws: 4, height: (x: number, z: number) => terraceHeight(o, x, z) };
}

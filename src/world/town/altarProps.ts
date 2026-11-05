// 냥님 앞마당 소품: 납작 발바닥, 등불 기둥, 깃발 줄(펜넌트), 공양물(밥그릇·물그릇·생선 쟁반·광석 결정)
import * as THREE from 'three';
import { Kit, M, box, cyl, ball, lantern, fishGeo } from '../shops/kit';

type V3 = [number, number, number];
export const AC = {
  stone: 0xd2c6ab, stoneDark: 0xa89b82, stoneLight: 0xe6dcc6, wood: 0x9b6236, woodDark: 0x6e4226, woodLight: 0xc78e55,
  red: 0xb8434f, redDark: 0x8f3040, gold: 0xe8b84a, goldPale: 0xe9cf86, cream: 0xf7ecd6, teal: 0x4f8fa0, kibble: 0x8a5230,
};

/** 양면 삼각형 한 장(펜넌트·줄) */
function tri2(k: Kit, color: number, a: V3, b: V3, c: V3) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...b], 3));
  k.add(g, color, undefined, 0);
}

/** 납작 발바닥(바닥에 눕히면 pitch=-π/2, 벽에 붙이면 0). yaw: 발가락이 향하는 쪽 회전 */
export function flatPaw(k: Kit, color: number, x: number, y: number, z: number, s: number, yaw: number, pitch: number) {
  k.push(M([x, y, z], 1, [0, yaw, 0])).push(M([0, 0, 0], 1, [pitch, 0, 0]));
  const c = (r: number, px: number, py: number, sx = 1, sy = 1) =>
    k.add(new THREE.CircleGeometry(r * s, 6), color, M([px * s, py * s, 0], [sx, sy, 1]), 0);
  c(0.42, 0, -0.12, 1.15, 0.92); c(0.17, -0.5, 0.32, 1, 1.15); c(0.17, 0.5, 0.32, 1, 1.15);
  c(0.18, -0.19, 0.55, 1, 1.15); c(0.18, 0.19, 0.55, 1, 1.15);
  k.pop().pop();
}

/** 등불 기둥: 돌 받침 + 나무 기둥 + 등불. 줄을 걸 끝 높이(y0+h)를 돌려준다 */
export function lanternPost(solid: Kit, glow: Kit, x: number, y0: number, z: number, h: number): V3 {
  solid.add(box(0.55, 0.3, 0.55), AC.stone, M([x, y0 + 0.15, z]));
  solid.add(cyl(0.07, 0.1, h, 6), AC.wood, M([x, y0 + h / 2, z]));
  lantern(solid, glow, x, y0 + h, z, 1.3);
  return [x, y0 + h - 0.1, z];
}

/** 두 점 사이에 늘어진 줄 + 삼각 깃발 */
export function bunting(k: Kit, a: V3, b: V3, sag: number, cols: number[], pw = 0.42, pl = 0.58) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(3, Math.round(L / 0.75));
  const dx = (b[0] - a[0]) / L, dz = (b[2] - a[2]) / L;
  const P = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  const segs = 5;
  for (let i = 0; i < segs; i++) {
    const p = P(i / segs), q = P((i + 1) / segs);
    tri2(k, AC.woodDark, p, q, [p[0], p[1] - 0.05, p[2]]); tri2(k, AC.woodDark, q, [q[0], q[1] - 0.05, q[2]], [p[0], p[1] - 0.05, p[2]]);
  }
  for (let i = 0; i < n; i++) {
    const c = P((i + 0.5) / n), h = pw / 2;
    tri2(k, cols[i % cols.length], [c[0] - dx * h, c[1], c[2] - dz * h], [c[0] + dx * h, c[1], c[2] + dz * h], [c[0], c[1] - pl, c[2]]);
  }
}

/** 밥그릇: 오븐색 그릇 + 사료 봉긋 */
export function foodBowl(k: Kit, x: number, y: number, z: number, r: number) {
  const h = r * 0.55;
  k.add(cyl(r, r * 0.62, h, 10), AC.red, M([x, y + h / 2, z]));
  k.add(ball(1, 7, 4), AC.kibble, M([x, y + h, z], [r * 0.85, r * 0.42, r * 0.85]));
  for (const [a, rr] of [[0.5, 0.45], [2.2, 0.5]]) k.add(new THREE.IcosahedronGeometry(0.08, 0), 0xa8683c, M([x + Math.cos(a) * rr * r, y + h + r * 0.3, z + Math.sin(a) * rr * r]), 0.05);
}
/** 물그릇 */
export function waterBowl(k: Kit, x: number, y: number, z: number, r: number) {
  const h = r * 0.5;
  k.add(cyl(r, r * 0.62, h, 10), AC.stoneDark, M([x, y + h / 2, z]));
  k.add(cyl(r * 0.9, r * 0.9, 0.02, 10), 0x7fc4dc, M([x, y + h - 0.02, z]), 0);
}
/** 생선 쟁반 */
export function fishTray(k: Kit, x: number, y: number, z: number, yaw: number) {
  k.push(M([x, y, z], 1, [0, yaw, 0]));
  k.add(box(1.7, 0.1, 1.0), AC.woodLight, M([0, 0.05, 0]));
  for (const sz of [-1, 1]) k.add(box(1.7, 0.1, 0.08), AC.wood, M([0, 0.14, sz * 0.46]), 0);
  for (const sx of [-1, 1]) k.add(box(0.08, 0.1, 0.84), AC.wood, M([sx * 0.81, 0.14, 0]), 0);
  const fish = (px: number, pz: number, yw: number, c: number) =>
    k.add(fishGeo(0.85, 0.38, 0.12, false), (p) => (p.y > 0.04 ? c : 0xe3eaec), M([px, 0.2, pz], 1, [-Math.PI / 2, 0, yw]), 0.03);
  fish(-0.05, -0.2, 0.15, AC.teal); fish(0.05, 0.22, -0.2, 0x6aa0b8);
  k.pop();
}
/** 광석 결정 무더기: 돌 받침은 solid, 반짝이는 결정은 glow */
export function crystals(solid: Kit, glow: Kit, x: number, y: number, z: number, s: number) {
  solid.add(ball(1, 6, 3), 0x6f6a62, M([x, y + 0.08 * s, z], [0.55 * s, 0.2 * s, 0.5 * s]));
  
  for (const [dx, dz, h, tx, tz] of [[0, 0, 1, 0, 0], [-0.3, 0.1, 0.65, 0.3, -0.1], [0.28, -0.1, 0.75, -0.25, 0.1], [0.05, 0.28, 0.5, 0.1, -0.35]] as const)
    glow.add(new THREE.ConeGeometry(0.17 * s, 0.8 * s * h, 5).translate(0, 0.4 * s * h, 0), (p) => (p.y > 0.4 * s * h ? 0xcff6ff : 0x6cc8e8), M([x + dx * s, y + 0.15 * s, z + dz * s], 1, [tz, 0, tx]), 0);
}

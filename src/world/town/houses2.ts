// 광부 마을 작은 건물 4종: 광부 숙소(긴 집), 연장 창고, 생선빵 가판, 작은 망루. 앞 = +z. 불 켜진 창은 glow.
import * as THREE from 'three';
import { Kit, M, box, cyl, ball, lantern, barrel } from '../shops/kit';
import { pawAt, STONE, STONE_D, WOOD_D } from './props';

const TIM = 0x6e4a2e, WARM = 0xffd27a;
interface Base { x: number; z: number; rot: number }

/** 박공지붕(능선 = z 방향). 가로 w · 세로 d, 벽 위 yt 에서 시작 */
function gable(s: Kit, w: number, d: number, yt: number, rh: number, roof: number) {
  const ov = 0.45, hw = w / 2 + ov, drop = ov * rh / (w / 2), L = Math.hypot(hw, rh + drop), ang = Math.atan2(rh + drop, hw), D = d + 0.7;
  const dark = new THREE.Color(roof).offsetHSL(0, 0, -0.07).getHex(), light = new THREE.Color(roof).offsetHSL(0.01, 0, 0.06).getHex();
  for (const sx of [-1, 1]) {
    s.push(M([sx * hw / 2, yt + rh - (rh + drop) / 2 + 0.1, 0], 1, [0, 0, -sx * ang]));
    s.add(box(L, 0.2, D), roof, undefined, 0.03);
    for (let i = 0; i < 4; i++) s.add(box(L / 4 - 0.04, 0.13, D + 0.02), i % 2 ? dark : light, M([(i - 1.5) * L / 4, 0.1, 0]), 0.02); // 기와 줄
    s.pop();
  }
  s.add(box(0.3, 0.16, D + 0.05), dark, M([0, yt + rh + 0.12, 0]), 0);
}

/** 앞 박공 삼각 벽(앞뒤 두 장) */
function gables(s: Kit, w: number, d: number, yt: number, rh: number, wall: number) {
  const sh = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, rh)]);
  for (const sz of [-1, 1]) s.add(new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: false }), wall, M([0, yt, sz * d / 2 - 0.08]), 0.02);
}

const win = (s: Kit, g: Kit, x: number, y: number, z: number, w = 0.8, h = 0.7) => {
  s.add(box(w + 0.2, h + 0.2, 0.1), TIM, M([x, y, z + 0.02]), 0);
  g.add(box(w, h, 0.06), WARM, M([x, y, z + 0.06]), 0);
  s.add(box(0.05, h, 0.04), TIM, M([x, y, z + 0.1]), 0);
};
const smoke = (s: Kit, x: number, y: number, z: number) => {
  s.add(ball(0.2, 5, 4), 0xf5f0ea, M([x + 0.1, y + 0.5, z]), 0.02);
  s.add(ball(0.28, 5, 4), 0xf5f0ea, M([x + 0.32, y + 0.98, z]), 0.02);
};

/** 광부 숙소: 긴 목조집. 문 하나 + 창 셋 + 처마 밑 곡괭이 걸이 + 장화·통. 가로 w(긴 쪽) */
export function bunkhouse(s: Kit, g: Kit, o: Base & { w: number }) {
  const w = o.w, d = 4.4, h = 2.3, rh = 1.35, y0 = 0.4, yt = y0 + h, wall = 0xe3cda2;
  s.push(M([o.x, 0, o.z], 1, [0, o.rot, 0])); g.push(M([o.x, 0, o.z], 1, [0, o.rot, 0]));
  s.add(box(w + 0.3, y0, d + 0.3), STONE_D, M([0, y0 / 2, 0]));
  s.add(box(w, h, d), wall, M([0, y0 + h / 2, 0]), 0.02);
  for (let i = 0; i < Math.floor(w / 0.7); i++) s.add(box(0.05, h, 0.04), 0x9c7048, M([-w / 2 + 0.35 + i * 0.7, y0 + h / 2, d / 2 + 0.02]), 0); // 널빤지 줄
  for (const sx of [-1, 1]) s.add(box(0.22, h + 0.05, d + 0.1), TIM, M([sx * w / 2, y0 + h / 2, 0]), 0.02);
  s.add(box(w + 0.1, 0.16, d + 0.1), TIM, M([0, yt - 0.08, 0]), 0);
  s.push(M([0, 0, 0], 1, [0, Math.PI / 2, 0])); // 능선이 가로(x) 방향
  gable(s, d, w, yt, rh, 0xc4603e); gables(s, d, w, yt, rh, wall);
  s.pop();
  // 문(가운데) + 창 둘씩
  s.add(box(1.0, 1.65, 0.12), TIM, M([0, y0 + 0.83, d / 2 + 0.02]), 0);
  s.add(box(0.8, 1.5, 0.14), 0x9a6438, M([0, y0 + 0.75, d / 2 + 0.04]), 0);
  s.add(ball(0.06, 5, 4), 0xe8b84a, M([0.25, y0 + 0.8, d / 2 + 0.14]), 0);
  s.add(box(1.4, 0.16, 0.6), STONE, M([0, y0 - 0.08, d / 2 + 0.35]));
  pawAt(s, 0xf6d8a8, M([0, y0 + 1.95, d / 2 + 0.1]), 0.2);
  for (const sx of [-1, 1]) for (const k of [1.55, 3.0]) win(s, g, sx * Math.min(k, w / 2 - 0.9), y0 + 1.35, d / 2);
  // 처마 밑 곡괭이 걸이
  s.add(box(1.5, 0.08, 0.1), TIM, M([-w * 0.3, y0 + 1.95, d / 2 + 0.1]), 0);
  for (let i = 0; i < 3; i++) {
    const px = -w * 0.3 - 0.45 + i * 0.45;
    s.add(box(0.05, 0.9, 0.05), 0xa57b4a, M([px, y0 + 1.5, d / 2 + 0.16]), 0);
    s.add(box(0.46, 0.07, 0.06), 0x77808a, M([px, y0 + 1.98, d / 2 + 0.16]), 0);
  }
  // 굴뚝·연기, 등불, 통·장작
  s.add(box(0.6, 1.4, 0.6), 0xb59c86, M([w * 0.3, yt + rh * 0.6, -d * 0.15]));
  s.add(box(0.78, 0.14, 0.78), 0x5a4a44, M([w * 0.3, yt + rh * 0.6 + 0.7, -d * 0.15]), 0);
  smoke(s, w * 0.3, yt + rh * 0.6 + 0.7, -d * 0.15);
  lantern(s, g, w * 0.5 - 0.5, y0 + 1.2, d / 2 + 0.25, 0.75, 0);
  barrel(s, w * 0.5 + 0.6, 0, d / 2 + 0.3, 0.4, 0.8);
  for (let i = 0; i < 3; i++) s.add(cyl(0.16, 0.16, 1.1, 6).rotateZ(Math.PI / 2), 0x9a6a3e, M([w / 2 + 0.7, 0.16 + (i === 2 ? 0.26 : 0), -d * 0.1 + (i % 2) * 0.34 - 0.17]));
  s.pop(); g.pop();
}

/** 연장 창고: 작은 외쪽지붕 헛간. 곡괭이 기대어 놓고 광석 상자. 가로 3.4 */
export function toolShed(s: Kit, g: Kit, o: Base) {
  const w = 3.4, d = 2.8, h = 1.9, y0 = 0.3, yt = y0 + h, wall = 0xc9b48c;
  s.push(M([o.x, 0, o.z], 1, [0, o.rot, 0])); g.push(M([o.x, 0, o.z], 1, [0, o.rot, 0]));
  s.add(box(w + 0.25, y0, d + 0.25), STONE_D, M([0, y0 / 2, 0]));
  s.add(box(w, h, d), wall, M([0, y0 + h / 2, 0]), 0.02);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.add(box(0.2, h + 0.05, 0.2), TIM, M([sx * w / 2, y0 + h / 2, sz * d / 2]), 0.02);
  // 외쪽지붕: 앞이 낮고 뒤가 높음
  s.add(box(w + 0.8, 0.18, d + 0.9), 0xc9633f, M([0, yt + 0.28, 0.0], 1, [0.2, 0, 0]), 0.03);
  s.add(box(w + 0.8, 0.12, 0.2), 0xa8502f, M([0, yt + 0.14, d / 2 + 0.43]), 0);
  for (const sx of [-1, 1]) s.add(box(0.1, 0.5, d + 0.1), wall, M([sx * (w / 2 - 0.05), yt + 0.2, 0], 1, [0.2, 0, 0]), 0);
  // 큰 두 짝 문(X 버팀)
  s.add(box(1.7, 1.55, 0.1), TIM, M([-0.2, y0 + 0.78, d / 2 + 0.03]), 0);
  for (const sx of [-1, 1]) {
    s.add(box(0.8, 1.45, 0.12), 0x9a6438, M([-0.2 + sx * 0.41, y0 + 0.73, d / 2 + 0.05]), 0);
    s.add(box(0.8, 0.08, 0.04), TIM, M([-0.2 + sx * 0.41, y0 + 0.73, d / 2 + 0.12], 1, [0, 0, 0.8 * sx]), 0);
  }
  win(s, g, 1.1, y0 + 1.3, d / 2, 0.5, 0.5);
  // 곡괭이·삽 기대기, 광석 상자
  for (const [px, ang, c] of [[-1.35, 0.14, 0x9c9ea8], [-1.0, -0.05, 0xa57b4a]] as const) {
    s.add(box(0.07, 1.8, 0.07), 0xa57b4a, M([px, 0.95, d / 2 + 0.3], 1, [0, 0, ang]), 0);
    s.add(box(0.7, 0.1, 0.08), c, M([px - ang * 0.9, 1.8, d / 2 + 0.3], 1, [0, 0, ang]), 0);
  }
  s.add(box(0.8, 0.55, 0.6), 0xc08c55, M([1.4, 0.3, d / 2 + 0.55], 1, [0, 0.3, 0]));
  for (let i = 0; i < 3; i++) s.add(new THREE.IcosahedronGeometry(0.2, 0), [0xd2b0a2, 0xf2c14e, 0xa9c6d8][i], M([1.25 + i * 0.16, 0.7, d / 2 + 0.5 + (i % 2) * 0.1]), 0.05);
  lantern(s, g, 1.4, y0 + 1.4, d / 2 + 0.2, 0.6, 0);
  s.pop(); g.pop();
}

/** 생선빵 가판: 줄무늬 천막 + 계산대 + 빵 진열 + 뒤쪽 작은 화덕. 가로 3.6 */
export function bakeryStall(s: Kit, g: Kit, o: Base) {
  const w = 3.6, d = 2.6;
  s.push(M([o.x, 0, o.z], 1, [0, o.rot, 0])); g.push(M([o.x, 0, o.z], 1, [0, o.rot, 0]));
  s.add(box(w + 0.3, 0.18, d + 0.3), STONE, M([0, 0.09, 0]));
  for (const sx of [-1, 1]) {
    s.add(box(0.14, 2.5, 0.14), WOOD_D, M([sx * w / 2, 1.43, d / 2]));
    s.add(box(0.14, 2.9, 0.14), WOOD_D, M([sx * w / 2, 1.63, -d / 2]));
  }
  // 줄무늬 천막(앞 낮고 뒤 높음)
  const n = 8, a = Math.atan2(0.4, d);
  for (let i = 0; i < n; i++) s.add(box(w / n + 0.02, 0.07, d + 0.7), i % 2 ? 0xf7ecd6 : 0x4f8fa0, M([-w / 2 + (i + 0.5) * w / n, 2.78, 0.0], 1, [a, 0, 0]), 0);
  for (let i = 0; i < n; i++) s.add(box(w / n, 0.3, 0.05), i % 2 ? 0xf7ecd6 : 0x4f8fa0, M([-w / 2 + (i + 0.5) * w / n, 2.55, d / 2 + 0.3]), 0);
  // 계산대 + 진열대(빵 줄)
  s.add(box(w - 0.1, 0.8, 0.8), 0xc08c55, M([0, 0.58, d / 2 - 0.4]));
  s.add(box(w + 0.1, 0.1, 1.0), 0xd9b27a, M([0, 1.02, d / 2 - 0.4]), 0.02);
  for (let i = 0; i < 6; i++) { // 물고기 모양 빵
    const bx = -1.2 + i * 0.48;
    s.add(ball(0.2, 5, 3), i % 2 ? 0xe0a050 : 0xc98a42, M([bx, 1.17, d / 2 - 0.4], [1.2, 0.55, 0.7], [0, 0.4 * (i % 3 - 1), 0]), 0.05);
    s.add(new THREE.ConeGeometry(0.1, 0.18, 4).rotateZ(Math.PI / 2), 0xc98a42, M([bx + 0.27, 1.17, d / 2 - 0.4]), 0);
  }
  // 뒤쪽 화덕(벽돌색) + 굴뚝
  s.add(box(1.5, 1.2, 0.8), 0xb0705a, M([-0.7, 0.78, -d / 2 + 0.1]));
  s.add(cyl(0.22, 0.28, 1.4, 6), 0xb59c86, M([-0.7, 2.0, -d / 2 + 0.1]));
  g.add(box(0.5, 0.35, 0.05), 0xffa24a, M([-0.7, 0.55, -d / 2 + 0.52]), 0);
  smoke(s, -0.7, 2.7, -d / 2 + 0.1);
  // 간판(물고기 + 발바닥), 장작 통
  s.add(box(1.5, 0.5, 0.08), 0xd9b27a, M([0.9, 2.2, d / 2 + 0.12]), 0.02);
  pawAt(s, 0x7a4f2c, M([0.9, 2.1, d / 2 + 0.17]), 0.2);
  lantern(s, g, w / 2 - 0.1, 2.3, d / 2 + 0.05, 0.6, 0.2);
  barrel(s, w / 2 + 0.6, 0, 0.5, 0.38, 0.8);
  s.add(box(0.6, 0.5, 0.6), 0xc08c55, M([-w / 2 - 0.5, 0.25, d / 2 - 0.2], 1, [0, 0.3, 0]));
  s.pop(); g.pop();
}

/** 작은 망루: 돌 기단 + 나무 기둥 4개 위 전망대 + 피라미드 지붕 + 고양이 귀 + 사다리 */
export function watchtower(s: Kit, g: Kit, o: Base) {
  const bw = 2.6, ph = 4.0, hh = 1.7;
  s.push(M([o.x, 0, o.z], 1, [0, o.rot, 0])); g.push(M([o.x, 0, o.z], 1, [0, o.rot, 0]));
  s.add(box(bw + 0.6, 0.7, bw + 0.6), STONE, M([0, 0.35, 0]));
  s.add(box(bw + 0.9, 0.12, bw + 0.9), STONE_D, M([0, 0.72, 0]), 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    s.add(box(0.22, ph, 0.22), 0x8a5a34, M([sx * bw / 2, 0.7 + ph / 2, sz * bw / 2], 1, [-sz * 0.03, 0, sx * 0.03]));
  }
  for (const y of [1.6, 2.7]) for (const k of [0, 1, 2, 3]) { // 가로·X 버팀대
    const r = k * Math.PI / 2;
    s.add(box(bw, 0.1, 0.1), WOOD_D, M([Math.sin(r) * bw / 2 * (k % 2 ? 1 : 0), y, Math.cos(r) * bw / 2 * (k % 2 ? 0 : 1)], 1, [0, (k % 2) * Math.PI / 2, 0]), 0);
  }
  const py = 0.7 + ph;
  s.add(box(bw + 0.9, 0.2, bw + 0.9), 0xa57b4a, M([0, py, 0]));
  for (const sz of [-1, 1]) s.add(box(bw + 0.9, 0.5, 0.08), 0x9a6438, M([0, py + 0.35, sz * (bw / 2 + 0.4)]), 0);
  for (const sx of [-1, 1]) s.add(box(0.08, 0.5, bw + 0.9), 0x9a6438, M([sx * (bw / 2 + 0.4), py + 0.35, 0]), 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.add(box(0.14, hh, 0.14), WOOD_D, M([sx * (bw / 2 + 0.35), py + 0.1 + hh / 2, sz * (bw / 2 + 0.35)]), 0);
  s.add(cyl(0, (bw + 1.9) / Math.SQRT2, 1.3, 4).rotateY(Math.PI / 4), 0xb85a3a, M([0, py + 0.1 + hh + 0.65, 0]), 0.03);
  s.add(ball(0.16, 5, 4), 0xe8b84a, M([0, py + hh + 1.5, 0]), 0);
  for (const sx of [-1, 1]) { // 지붕 위 고양이 귀
    s.add(cyl(0, 0.3, 0.7, 4).rotateY(Math.PI / 4), 0xc9633f, M([sx * 0.55, py + hh + 1.35, 0.5], [1, 1, 0.45], [0, 0, -sx * 0.22]), 0);
  }
  // 사다리 + 걸린 등불 + 발바닥 판
  for (const sx of [-0.28, 0.28]) s.add(box(0.07, ph + 0.2, 0.07), 0xc08c55, M([sx, 0.7 + (ph + 0.2) / 2, bw / 2 + 0.3], 1, [-0.08, 0, 0]), 0);
  for (let i = 0; i < 8; i++) s.add(box(0.56, 0.05, 0.05), 0xc08c55, M([0, 1.1 + i * 0.45, bw / 2 + 0.3 - (i * 0.45) * 0.08]), 0);
  lantern(s, g, 0, py + hh - 0.1, 0, 1.0, 0.2);
  s.add(box(1.2, 0.5, 0.08), 0xd9b27a, M([0, py + 0.4, bw / 2 + 0.46]), 0);
  pawAt(s, 0x7a4f2c, M([0, py + 0.33, bw / 2 + 0.52]), 0.17);
  s.pop(); g.pop();
}


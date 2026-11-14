// 광부 오두막: 박공지붕 목조집(cottage) 과 둥근 집(roundCottage). 앞 = +z. 불 켜진 창은 glow.
import * as THREE from 'three';
import { Kit, M, box, cyl, ball, lantern } from '../shops/kit';
import { pawAt, STONE, STONE_D, WOOD_D } from './props';

const TIM = 0x6e4a2e, DOOR = 0x9a6438, WARM = 0xffd27a;

export interface Cottage {
  x: number; z: number; rot: number; w: number; d: number; h: number; rh: number;
  wall: number; roof: number; accent: number; ears?: boolean; lamp?: boolean; flowers?: number[];
}

const tri = (w: number, rh: number, depth: number) => {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, rh)]);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
};

/** 고양이 귀 한 쌍(바깥 주황 + 안쪽 분홍). 가운데 (x,y,z), 간격 gap */
function ears(s: Kit, x: number, y: number, z: number, gap: number, sc = 1, col = 0xd4673f) {
  for (const sx of [-1, 1]) {
    s.add(cyl(0, 0.4 * sc, 0.85 * sc, 4).rotateY(Math.PI / 4), col, M([x + sx * gap, y + 0.3 * sc, z], [1, 1, 0.45], [0, 0, -sx * 0.22]), 0);
    s.add(cyl(0, 0.24 * sc, 0.56 * sc, 4).rotateY(Math.PI / 4), 0xf6cfae, M([x + sx * gap, y + 0.22 * sc, z + 0.1 * sc], [1, 1, 0.4], [0, 0, -sx * 0.22]), 0);
  }
}

/** 문(둥근 윗부분) + 발바닥 + 계단. z = 벽 앞면 */
function door(s: Kit, x: number, y0: number, z: number) {
  s.add(box(1.1, 1.55, 0.12), TIM, M([x, y0 + 0.78, z + 0.02]), 0);
  s.add(cyl(0.55, 0.55, 0.12, 8).rotateX(Math.PI / 2), TIM, M([x, y0 + 1.55, z + 0.02]), 0);
  s.add(box(0.86, 1.45, 0.14), DOOR, M([x, y0 + 0.73, z + 0.03]), 0);
  s.add(cyl(0.43, 0.43, 0.14, 8).rotateX(Math.PI / 2), DOOR, M([x, y0 + 1.45, z + 0.03]), 0);
  s.add(ball(0.06, 5, 4), 0xe8b84a, M([x + 0.28, y0 + 0.8, z + 0.13]), 0);
  pawAt(s, 0xf6d8a8, M([x, y0 + 1.1, z + 0.11]), 0.2);
  s.add(box(1.4, 0.16, 0.55), STONE, M([x, y0 - 0.37, z + 0.3]));
}

/** 앞 창: 불 켜진 유리 + 덧문 + 꽃 상자 */
function frontWindow(s: Kit, g: Kit, x: number, y: number, z: number, accent: number, fl: number[]) {
  s.add(box(0.95, 0.8, 0.1), TIM, M([x, y, z + 0.02]), 0);
  g.add(box(0.75, 0.6, 0.06), WARM, M([x, y, z + 0.06]), 0);
  s.add(box(0.06, 0.62, 0.04), TIM, M([x, y, z + 0.1]), 0);
  s.add(box(0.77, 0.06, 0.04), TIM, M([x, y, z + 0.1]), 0);
  for (const sx of [-1, 1]) s.add(box(0.22, 0.82, 0.06), accent, M([x + sx * 0.58, y, z + 0.04]), 0);
  s.add(box(1.0, 0.2, 0.28), WOOD_D, M([x, y - 0.52, z + 0.14]), 0);
  for (let i = 0; i < 4; i++) s.add(ball(0.12, 5, 4), fl[i % fl.length], M([x - 0.36 + i * 0.24, y - 0.37, z + 0.14]), 0.03);
}

/** 옆 창(벽 x 방향) */
function sideWindow(s: Kit, g: Kit, sx: number, y: number, z: number) {
  s.add(box(0.1, 0.8, 0.9), TIM, M([sx, y, z]), 0);
  g.add(box(0.06, 0.6, 0.7), WARM, M([sx + (sx > 0 ? 0.04 : -0.04), y, z]), 0);
}

function chimney(s: Kit, cx: number, cz: number, base: number, top: number) {
  const H = top - base;
  s.add(box(0.6, H, 0.6), 0xb59c86, M([cx, base + H / 2, cz]));
  s.add(box(0.78, 0.14, 0.78), 0x5a4a44, M([cx, top, cz]), 0);
  s.add(ball(0.2, 5, 4), 0xf5f0ea, M([cx + 0.1, top + 0.5, cz]), 0.02);
  s.add(ball(0.28, 5, 4), 0xf5f0ea, M([cx + 0.32, top + 0.98, cz]), 0.02);
}

/** 박공지붕 목조 오두막. 지붕 능선은 앞뒤(z) 방향, 앞 박공에 문 */
export function cottage(s: Kit, g: Kit, o: Cottage) {
  const { w, d, h, rh } = o, y0 = 0.45, yt = y0 + h, fl = o.flowers ?? [0xf4a3b5, 0xfff1a8, 0xffffff];
  s.push(M([o.x, 0, o.z], 1, [0, o.rot, 0])); g.push(M([o.x, 0, o.z], 1, [0, o.rot, 0]));
  s.add(box(w + 0.35, y0, d + 0.35), STONE, M([0, y0 / 2, 0]));
  s.add(box(w, h, d), o.wall, M([0, y0 + h / 2, 0]), 0.02);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.add(box(0.22, h + 0.05, 0.22), TIM, M([sx * w / 2, y0 + h / 2, sz * d / 2]), 0.02);
  for (const sz of [-1, 1]) s.add(box(w + 0.1, 0.16, 0.08), TIM, M([0, yt - 0.1, sz * d / 2]), 0);
  for (const sx of [-1, 1]) s.add(box(0.08, h * 0.9, 0.1), TIM, M([sx * (w / 2 + 0.02), y0 + h / 2, d * 0.2], 1, [0.8, 0, 0]), 0);
  // 지붕: 양쪽 판 + 기와 줄무늬 + 처마 + 용마루
  const ov = 0.5, hw = w / 2 + ov, drop = ov * rh / (w / 2), L = Math.hypot(hw, rh + drop), ang = Math.atan2(rh + drop, hw), D = d + 0.8;
  const dark = new THREE.Color(o.roof).offsetHSL(0, 0, -0.07).getHex(), light = new THREE.Color(o.roof).offsetHSL(0.01, 0, 0.06).getHex();
  for (const sx of [-1, 1]) {
    s.push(M([sx * hw / 2, yt + rh - (rh + drop) / 2 + 0.1, 0], 1, [0, 0, -sx * ang]));
    s.add(box(L, 0.2, D), o.roof, undefined, 0.03);
    for (let i = 0; i < 4; i++) s.add(box(L / 4 - 0.04, 0.13, D + 0.02), i % 2 ? dark : light, M([(i - 1.5) * L / 4, 0.1, 0]), 0.02); // 기와 줄(번갈아 밝고 어둡게)
    s.add(box(0.16, 0.3, D + 0.04), dark, M([L / 2, 0, 0]), 0);
    s.pop();
  }
  s.add(box(0.34, 0.16, D + 0.05), dark, M([0, yt + rh + 0.12, 0]), 0);
  for (const sz of [-1, 1]) s.add(tri(w, rh, 0.16), o.wall, M([0, yt, sz * d / 2 - (sz > 0 ? 0.08 : 0.08)]), 0.02);
  s.add(box(0.12, rh, 0.08), TIM, M([0, yt + rh / 2, d / 2 + 0.09]), 0);
  s.add(box(w * 0.55, 0.1, 0.08), TIM, M([0, yt + rh * 0.22, d / 2 + 0.09]), 0);
  s.add(cyl(0.42, 0.42, 0.06, 10).rotateX(Math.PI / 2), 0xb4703c, M([0, yt + rh * 0.5, d / 2 + 0.09]), 0);
  s.add(cyl(0.34, 0.34, 0.06, 10).rotateX(Math.PI / 2), 0xf8e2b8, M([0, yt + rh * 0.5, d / 2 + 0.12]), 0);
  pawAt(s, 0xe08a4c, M([0, yt + rh * 0.5 - 0.02, d / 2 + 0.16]), 0.3); // 발바닥 간판
  for (const sx of [-1, 1]) s.add(box(0.1, h * 0.92, 0.07), TIM, M([sx * w * 0.16, y0 + h * 0.5, d / 2 + 0.03]), 0); // 문 옆 반목조 기둥
  s.add(box(w, 0.1, 0.07), TIM, M([0, y0 + h * 0.12, d / 2 + 0.03]), 0);
  door(s, 0, y0, d / 2);
  for (const sx of [-1, 1]) frontWindow(s, g, sx * w * 0.3, y0 + h * 0.58, d / 2, o.accent, fl);
  for (const sx of [-1, 1]) sideWindow(s, g, sx * (w / 2 + 0.02), y0 + h * 0.58, -d * 0.12);
  chimney(s, w * 0.2, -d * 0.2, yt - 0.5, yt + rh + 0.4);
  if (o.ears) ears(s, 0, yt + rh, d / 2 + 0.3, Math.min(0.9, w * 0.13));
  planterBarrels(s, w / 2 + 0.7, d / 2 - 0.2, fl);
  if (o.lamp) lantern(s, g, 1.0, y0 + 1.2, d / 2 + 0.25, 0.75, 0);
  s.pop(); g.pop();
}

/** 집 옆 통 화분 둘(꽃 덤불) */
function planterBarrels(s: Kit, x: number, z: number, fl: number[]) {
  for (const sx of [-1, 1]) {
    s.add(cyl(0.34, 0.3, 0.55, 7), 0x9a6438, M([sx * x, 0.27, z]));
    s.add(ball(0.42, 5, 3), 0x5f9a46, M([sx * x, 0.7, z], [1, 0.7, 1]), 0.04);
    for (let i = 0; i < 4; i++) s.add(ball(0.1, 4, 3), fl[(i + (sx > 0 ? 1 : 0)) % fl.length], M([sx * x + Math.sin(i * 1.6) * 0.3, 0.88 + (i % 2) * 0.06, z + Math.cos(i * 1.6) * 0.3]), 0);
  }
}

export interface Round { x: number; z: number; rot: number; r: number; h: number; wall: number; roof: number; accent: number }

/** 둥근 집: 원통 벽 + 원뿔 지붕 + 지붕 위 고양이 귀 */
export function roundCottage(s: Kit, g: Kit, o: Round) {
  const { r, h } = o, y0 = 0.45, yt = y0 + h, ch = 2.5;
  s.push(M([o.x, 0, o.z], 1, [0, o.rot, 0])); g.push(M([o.x, 0, o.z], 1, [0, o.rot, 0]));
  s.add(cyl(r + 0.2, r + 0.28, y0, 10), STONE, M([0, y0 / 2, 0]));
  s.add(cyl(r, r, h, 10), o.wall, M([0, y0 + h / 2, 0]), 0.02);
  for (const t of [0.04, 0.9]) s.add(cyl(r + 0.04, r + 0.04, 0.16, 10, true), TIM, M([0, y0 + h * t + 0.04, 0]), 0);
  const dark = new THREE.Color(o.roof).offsetHSL(0, 0, -0.07).getHex();
  s.add(new THREE.CylinderGeometry(0.1, r + 0.7, ch, 10).translate(0, ch / 2, 0), o.roof, M([0, yt, 0]), 0.03);
  for (const t of [0.22, 0.52, 0.8]) {
    const rr = (r + 0.7) * (1 - t) + 0.1 * t + 0.04;
    s.add(cyl(rr, rr + (r + 0.6) * 0.3 / 2.5 * 0.5, 0.14, 10, true), dark, M([0, yt + ch * t, 0]), 0);
  }
  s.add(ball(0.2, 5, 4), 0xe8b84a, M([0, yt + ch + 0.05, 0]), 0);
  ears(s, 0, yt + ch * 0.4, r * 0.7, 0.95, 1.15);
  planterBarrels(s, r + 0.6, r * 0.7, [0xf4a3b5, 0xfff1a8, 0xffffff]);
  door(s, 0, y0, r - 0.05);
  s.push(M([0, 0, 0], 1, [0, 0.95, 0])); g.push(M([0, 0, 0], 1, [0, 0.95, 0]));
  frontWindow(s, g, 0, y0 + h * 0.58, r - 0.05, o.accent, [0xf4a3b5, 0xfff1a8]);
  s.pop(); g.pop(); s.push(M([0, 0, 0], 1, [0, -0.95, 0])); g.push(M([0, 0, 0], 1, [0, -0.95, 0]));
  frontWindow(s, g, 0, y0 + h * 0.58, r - 0.05, o.accent, [0xfff1a8, 0xffffff]);
  s.pop(); g.pop();
  chimney(s, -r * 0.45, -r * 0.2, yt + 0.2, yt + 2.0);
  lantern(s, g, 1.0, y0 + 1.2, r + 0.1, 0.75, 0);
  s.pop(); g.pop();
}

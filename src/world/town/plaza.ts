// 광장 꾸미기: 고양이 석상 분수, 둥근 돌 테두리, 꽃 화분, 게시판. Kit 에 쌓아 마을 몸체에 합친다.
import * as THREE from 'three';
import { Kit, M, box, cyl, ball } from '../shops/kit';
import { pawAt, STONE, STONE_D, WOOD_D } from './props';

const CREAM = 0xdcd0b6;

/** 고양이 석상(앉은 모습): 몸·머리·귀·꼬리·금 목걸이 */
function catStatue(k: Kit, y: number, s = 1) {
  k.push(M([0, y, 0], s));
  k.add(ball(1, 7, 5), CREAM, M([0, 0.62, 0], [0.62, 0.8, 0.58]));
  k.add(ball(0.42, 7, 5), CREAM, M([0, 1.5, 0.08]));
  for (const sx of [-1, 1]) {
    k.add(cyl(0, 0.17, 0.36, 4).rotateY(Math.PI / 4), CREAM, M([sx * 0.25, 1.9, 0.05], 1, [0, 0, -sx * 0.2]), 0);
    k.add(cyl(0, 0.09, 0.22, 4).rotateY(Math.PI / 4), 0xe9b8b0, M([sx * 0.25, 1.86, 0.1], 1, [0, 0, -sx * 0.2]), 0);
    k.add(ball(0.06, 4, 3), 0x4a4452, M([sx * 0.16, 1.55, 0.44]), 0);
  }
  k.add(new THREE.TorusGeometry(0.34, 0.05, 3, 10).rotateX(Math.PI / 2), 0xe8b84a, M([0, 1.2, 0.05]), 0);
  k.add(ball(0.08, 4, 3), 0xe8b84a, M([0, 1.14, 0.38]), 0);
  k.add(new THREE.TorusGeometry(0.5, 0.11, 4, 8, Math.PI * 1.2).rotateX(Math.PI / 2), CREAM, M([0.3, 0.12, -0.25], 1, [0, 0.5, 0]), 0); // 꼬리
  for (const sx of [-1, 1]) k.add(ball(0.17, 5, 4), CREAM, M([sx * 0.2, 0.2, 0.42], [1, 1.4, 1]), 0);
  k.pop();
}

/** 분수: 팔각 수반 + 물 + 가운데 기둥 위 고양이 석상 + 물받이 */
export function fountain(k: Kit, g: Kit, x: number, z: number) {
  k.push(M([x, 0, z]));
  k.add(cyl(2.55, 2.7, 0.2, 8), STONE_D, M([0, 0.1, 0]), 0);
  k.add(cyl(2.3, 2.4, 0.62, 8, true), STONE, M([0, 0.5, 0]));
  k.add(new THREE.RingGeometry(2.0, 2.45, 8, 1).rotateX(-Math.PI / 2), 0xe6dcc6, M([0, 0.81, 0]), 0);
  k.add(cyl(2.05, 2.05, 0.04, 8), 0x7fc4dc, M([0, 0.68, 0]), 0);
  k.add(cyl(0.5, 0.7, 0.75, 8), STONE, M([0, 0.95, 0]));
  k.add(cyl(0.85, 0.5, 0.2, 8), STONE_D, M([0, 1.4, 0]), 0);
  catStatue(k, 1.5, 0.95);
  for (let i = 0; i < 4; i++) { // 가장자리 발바닥 무늬
    const t = i * Math.PI / 2 + Math.PI / 4;
    pawAt(k, 0xd4a954, M([Math.sin(t) * 2.38, 0.64, Math.cos(t) * 2.38], 1, [0, t, 0]), 0.2);
  }
  for (let i = 0; i < 6; i++) { // 물 위 반짝임
    const t = i * 1.05;
    g.add(new THREE.CircleGeometry(0.12, 5).rotateX(-Math.PI / 2), 0xcff6ff, M([x + Math.sin(t) * 1.45, 0.71, z + Math.cos(t) * 1.45]), 0);
  }
  k.pop();
}

/** 광장 둘레 낮은 돌 테두리. 길(x≈0 남북, 가로 길) 쪽은 비워 걸어 들어가게 */
export function plazaCurb(k: Kit, cx: number, cz: number, r: number, skip: (x: number, z: number) => boolean) {
  const n = 26;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, x = cx + Math.sin(t) * r, z = cz + Math.cos(t) * r;
    if (skip(x, z)) continue;
    k.add(box(1.3, 0.2, 0.55), i % 2 ? STONE : 0xc4baa6, M([x, 0.1, z], 1, [0, t, 0]), 0.05);
  }
}

/** 꽃 화분 상자(나무 + 흙 + 꽃 봉오리) — 가로 길이 len */
export function planter(k: Kit, x: number, z: number, yaw: number, cols: number[], len = 1.8) {
  k.push(M([x, 0, z], 1, [0, yaw, 0]));
  k.add(box(len, 0.55, 0.7), 0xa8703f, M([0, 0.28, 0]));
  k.add(box(len + 0.08, 0.1, 0.78), WOOD_D, M([0, 0.58, 0]), 0);
  k.add(box(len - 0.1, 0.06, 0.6), 0x5b4030, M([0, 0.62, 0]), 0);
  for (let i = 0; i < 5; i++) {
    const px = -len / 2 + 0.2 + i * (len - 0.4) / 4, pz = (i % 2 - 0.5) * 0.25;
    k.add(ball(0.2, 4, 3), 0x62a850, M([px, 0.78, pz], [1, 0.8, 1]), 0.05);
    k.add(new THREE.OctahedronGeometry(0.14, 0), cols[i % cols.length], M([px, 0.98, pz]), 0.03);
  }
  k.pop();
}

/** 게시판: 나무 기둥 둘 + 판 + 종이 쪽지들 + 작은 지붕 */
export function noticeBoard(k: Kit, x: number, z: number, yaw: number) {
  k.push(M([x, 0, z], 1, [0, yaw, 0]));
  for (const sx of [-1, 1]) k.add(box(0.16, 2.5, 0.16), WOOD_D, M([sx * 1.05, 1.25, 0]));
  k.add(box(2.4, 1.3, 0.1), 0xa8703f, M([0, 1.5, 0.03]));
  k.add(box(2.6, 0.1, 0.16), WOOD_D, M([0, 2.2, 0.03]), 0);
  k.add(box(2.6, 0.1, 0.16), WOOD_D, M([0, 0.83, 0.03]), 0);
  for (const sx of [-1, 1]) k.add(box(1.5, 0.08, 0.7), 0x7a5348, M([sx * 0.6, 2.5, 0], 1, [0, 0, -sx * 0.3])); // 작은 지붕
  const paper = [0xf7ecd6, 0xffe4a8, 0xf4c4c4, 0xdcecf0, 0xf7ecd6];
  for (let i = 0; i < 5; i++) {
    const px = -0.85 + (i % 3) * 0.85, py = 1.2 + Math.floor(i / 3) * 0.55 + (i === 4 ? 0.15 : 0);
    k.add(box(0.55, 0.42, 0.02), paper[i], M([px + (i > 2 ? 0.4 : 0), py + 0.15, 0.1], 1, [0, 0, (i - 2) * 0.05]), 0);
    k.add(ball(0.035, 4, 3), 0xc4554a, M([px + (i > 2 ? 0.4 : 0), py + 0.33, 0.13]), 0);
  }
  pawAt(k, 0x7a4f2c, M([0, 1.95, 0.1]), 0.16);
  k.pop();
}

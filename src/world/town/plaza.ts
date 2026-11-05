// 광장 꾸미기: 고양이 석상 분수, 둥근 돌 테두리, 꽃 화분, 게시판. Kit 에 쌓아 마을 몸체에 합친다.
import * as THREE from 'three';
import { Kit, M, box, cyl, ball } from '../shops/kit';
import { pawAt, STONE, STONE_D, WOOD_D } from './props';


/** 통통한 주황 줄무늬 고양이 석상(앉은 모습, 눈 감고 웃음): 둥근 몸·넓은 머리·귀·꼬리·빨간 목줄+방울·수염 */
function catStatue(k: Kit, y: number, s = 1) {
  const OR = 0xf2a24a, OD = 0xd07a2c, CR = 0xfde8c6, DK = 0x4a3428;
  k.push(M([0, y, 0], s));
  k.add(ball(1, 10, 7), (p) => (p.z > 0.4 && p.y < 0.55 ? CR : OR), M([0, 0.72, 0], [0.92, 0.86, 0.8])); // 뚱뚱한 몸(배는 크림)
  for (const sx of [-1, 1]) k.add(ball(0.34, 6, 4), OR, M([sx * 0.62, 0.38, 0.25], [1, 1.1, 1.1])); // 허벅지
  k.add(ball(0.75, 10, 8), OR, M([0, 1.78, 0.05], [1.18, 0.96, 1.02])); // 몸보다 넓은 큰 둥근 머리
  for (const sx of [-1, 1]) {
    k.add(cyl(0.02, 0.27, 0.46, 6), OR, M([sx * 0.62, 2.45, -0.02], [1, 1, 0.65], [0.1, 0, -sx * 0.4]), 0); // 귀
    k.add(cyl(0.02, 0.15, 0.3, 6), 0xf4b0a4, M([sx * 0.6, 2.42, 0.05], [1, 1, 0.6], [0.1, 0, -sx * 0.4]), 0);
    k.add(new THREE.TorusGeometry(0.14, 0.04, 4, 8, Math.PI).rotateZ(Math.PI), DK, M([sx * 0.34, 1.88, 0.8]), 0); // 웃는 눈(^ ^)
    k.add(ball(0.24, 6, 4), CR, M([sx * 0.3, 1.58, 0.62], [1.25, 0.85, 0.8]), 0.02); // 볼
    k.add(ball(0.2, 6, 4), CR, M([sx * 0.36, 0.18, 0.72], [1, 0.8, 1.35]), 0); // 앞발
    for (let i = 0; i < 3; i++) k.add(box(0.5, 0.012, 0.012), DK, M([sx * 0.66, 1.64 - i * 0.07, 0.86], 1, [0, sx * 0.25, (i - 1) * 0.12 * sx]), 0); // 수염
    for (let i = 0; i < 2; i++) k.add(box(0.06, 0.26, 0.05), OD, M([sx * (0.92 + i * 0.05), 0.98 + i * 0.28, 0.3], 1, [0, 0, sx * 0.4]), 0); // 몸 줄무늬
  }
  k.add(ball(0.26, 6, 4), CR, M([0, 1.58, 0.72], [1.3, 0.8, 0.8]), 0.02); // 주둥이
  for (let i = -1; i <= 1; i++) k.add(box(0.08, 0.24, 0.04), OD, M([i * 0.18, 2.3, 0.45 + (i ? 0 : 0.04)], 1, [-0.35, 0, i * 0.2]), 0); // 이마 줄무늬
  k.add(ball(0.07, 4, 3), 0xe88a8a, M([0, 1.7, 0.92], [1.3, 0.9, 1]), 0); // 코
  for (const sx of [-1, 1]) k.add(new THREE.TorusGeometry(0.07, 0.022, 3, 6, Math.PI).rotateZ(Math.PI), DK, M([sx * 0.07, 1.62, 0.9]), 0); // 입
  k.add(new THREE.TorusGeometry(0.58, 0.09, 4, 12).rotateX(Math.PI / 2), 0xd8321f, M([0, 1.18, 0.1], [1.2, 1, 1.0]), 0); // 빨간 목줄
  k.add(ball(0.15, 6, 4), 0xf8cc4a, M([0, 1.04, 0.74]), 0); // 방울
  k.add(new THREE.TorusGeometry(0.62, 0.17, 4, 8, Math.PI * 1.3).rotateX(Math.PI / 2), OR, M([0.55, 0.2, -0.3], 1, [0, 0.5, 0]), 0); // 꼬리
  k.pop();
}

/** 분수: 올린 둥근 단(꽃 고리) + 계단 4개 + 둥근 수반 + 물 + 돌 기둥 위 고양이 석상 + 폭포 둘 */
export function fountain(k: Kit, g: Kit, x: number, z: number) {
  k.push(M([x, 0, z]));
  k.add(cyl(2.7, 2.78, 0.28, 12), STONE_D, M([0, 0.14, 0]), 0);
  k.add(cyl(2.52, 2.6, 0.2, 12), STONE, M([0, 0.38, 0]), 0.03);
  k.add(cyl(2.08, 2.5, 0.04, 12), 0x6f9a48, M([0, 0.49, 0]), 0); // 꽃밭 흙·풀
  k.add(cyl(2.12, 2.2, 0.7, 12), STONE, M([0, 0.8, 0]));
  k.add(cyl(2.2, 2.2, 0.12, 12), 0xe2d0aa, M([0, 1.2, 0]), 0); // 수반 테두리 윗면
  k.add(cyl(1.78, 1.78, 0.04, 12), 0x6fc0dc, M([0, 1.14, 0]), 0);
  k.add(cyl(0.95, 1.1, 0.3, 10), STONE, M([0, 1.3, 0]));
  k.add(cyl(1.2, 1.0, 0.2, 10), STONE_D, M([0, 1.55, 0]), 0);
  catStatue(k, 1.62, 1.25);
  for (let i = 0; i < 4; i++) { // 계단(동서남북) + 모서리 돌기둥
    const t = i * Math.PI / 2;
    k.push(M([Math.sin(t) * 2.5, 0, Math.cos(t) * 2.5], 1, [0, t, 0]));
    k.add(box(1.5, 0.3, 0.5), 0xdcc9a2, M([0, 0.15, 0.12]), 0.03); k.add(box(1.2, 0.5, 0.4), 0xe2d0aa, M([0, 0.32, -0.12]), 0.03);
    k.pop();
    const u = t + Math.PI / 4;
    k.add(box(0.32, 0.9, 0.32), STONE, M([Math.sin(u) * 2.55, 0.8, Math.cos(u) * 2.55], 1, [0, u, 0]));
    pawAt(k, 0xd4a954, M([Math.sin(u) * 2.2, 1.25, Math.cos(u) * 2.2], 1, [0, u, 0]), 0.2);
    k.add(box(0.34, 1.0, 0.1), 0x9fdcf0, M([Math.sin(t + 0.5) * 0.92, 1.62, Math.cos(t + 0.5) * 0.92], 1, [0, t + 0.5, 0]), 0); // 기둥을 타고 내리는 폭포
  }
  const FC = [0xf4a3b5, 0xffffff, 0xfff1a8, 0xffc27a, 0xf4a3b5];
  for (let i = 0; i < 16; i++) { // 꽃 고리(수반을 둘러싼 꽃밭)
    const t = i * Math.PI / 8 + 0.2, rr = 2.3;
    if (i % 4 === 0) continue; // 계단 자리 비움
    const fx = Math.sin(t) * rr, fz = Math.cos(t) * rr;
    k.add(ball(0.26, 5, 3), 0x5f9a46, M([fx, 0.62, fz], [1, 0.8, 1]), 0.04);
    for (let j = 0; j < 3; j++) k.add(new THREE.OctahedronGeometry(0.1, 0), FC[(i + j) % 5], M([fx + Math.sin(j * 2.1) * 0.2, 0.84 + (j % 2) * 0.05, fz + Math.cos(j * 2.1) * 0.2]), 0);
  }
  for (let i = 0; i < 6; i++) { // 물 위 반짝임
    const t = i * 1.05;
    g.add(new THREE.CircleGeometry(0.12, 5).rotateX(-Math.PI / 2), 0xcff6ff, M([x + Math.sin(t) * 1.3, 1.16, z + Math.cos(t) * 1.3]), 0);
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

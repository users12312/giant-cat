// 집사 옷장: 앞마당 계단 앞의 작은 줄무늬 천막. 안에 옷걸이(연미복 3벌) · 광부 안전모 상자 · 서 있는 거울 · 등불.
// 앞 = +z, 바닥 = y 0, 단위 m (광부 키 1.4 m 기준). 그리기 호출 2번(색 덩어리 + 빛 덩어리), 삼각형 약 800개.
// 화풍은 진상품 가게(snackShop)와 같은 크림·빨강·나무색. 자리는 shared/mapPoints.ts wardrobe(lab/mapWorld.ts 가 놓음).
import * as THREE from 'three';
import { Kit, M, ShopBuild, finish, rng, box, cyl, ball, lantern, roundPlate } from './kit';

const C = {
  cream: 0xf7ecd6, red: 0xd9443c, wood: 0x9b6236, woodLight: 0xc78e55, woodDark: 0x6e4226, gold: 0xe8b84a,
  coat: 0x2c2c3a, shirt: 0xfbf5ea, tie: 0xd9443c, hat: 0xf0b030, overall: 0x4f78b8, glass: 0xcfe9f5,
};

export function createWardrobe(): ShopBuild {
  const rand = rng(23);
  const k = new Kit(rand, 0.04), glow = new Kit(rand, 0);
  const W = 1.25, D = 0.85, PH = 2.25; // 기둥 반 폭(x) · 반 깊이(z) · 높이

  // ── 바닥 나무판 + 빨간 깔개
  k.tag = 'floor';
  k.add(box(2.9, 0.14, 2.1), C.wood, M([0, 0.07, 0]));
  k.add(box(1.7, 0.03, 1.1), C.red, M([0, 0.155, 0.25]), 0);

  // ── 기둥 4개
  k.tag = 'poles';
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(cyl(0.06, 0.07, PH, 6, true), C.woodDark, M([sx * W, PH / 2, sz * D]));

  // ── 지붕: 크림·빨강 줄무늬 원뿔 8조각 + 둘레 반달 술 16개 + 꼭대기 금구슬
  k.tag = 'roof';
  const RR = 1.75, RH = 1.05, slice = Math.PI / 4;
  for (let i = 0; i < 8; i++) {
    k.add(new THREE.CylinderGeometry(0, RR, RH, 2, 1, true, i * slice, slice), i % 2 ? C.cream : C.red, M([0, PH + RH / 2, 0]), 0);
  }
  for (let j = 0; j < 16; j++) {
    const t = ((j + 0.5) / 16) * Math.PI * 2;
    const col = Math.floor(j / 2) % 2 ? C.red : C.cream; // 위 줄무늬와 엇갈린 색
    k.add(new THREE.CircleGeometry(0.2, 4, Math.PI, Math.PI), col, M([Math.sin(t) * (RR + 0.01), PH, Math.cos(t) * (RR + 0.01)], 1, [0, t, 0]), 0);
  }
  k.add(ball(0.12, 6, 4), C.gold, M([0, PH + RH + 0.08, 0]), 0);

  // ── 뒤 천막 벽 + 금색 나비넥타이 무늬
  k.tag = 'back';
  k.add(box(2.5, 2.0, 0.05), C.cream, M([0, 1.15, -D]), 0);
  for (const sx of [-1, 1]) k.add(new THREE.ConeGeometry(0.16, 0.26, 4).rotateZ(sx * Math.PI / 2), C.gold, M([sx * 0.13, 1.95, -D + 0.06], [1, 1, 0.4]), 0);
  k.add(ball(0.06, 5, 3), C.gold, M([0, 1.95, -D + 0.07]), 0);

  // ── 옷걸이 봉(왼쪽 뒤) + 연미복 3벌
  k.tag = 'rack';
  const RX0 = -1.0, RX1 = 0.45, RZ = -0.4, RY = 1.78;
  k.add(cyl(0.025, 0.025, RX1 - RX0, 5, true).rotateZ(Math.PI / 2), C.woodLight, M([(RX0 + RX1) / 2, RY, RZ]), 0);
  for (const x of [RX0, RX1]) {
    k.add(cyl(0.03, 0.03, RY, 5, true), C.woodDark, M([x, RY / 2 + 0.14, RZ]), 0);
    k.add(box(0.06, 0.04, 0.5), C.woodDark, M([x, 0.16, RZ]), 0);
  }
  k.tag = 'suits';
  for (const x of [-0.72, -0.27, 0.18]) {
    k.push(M([x, 0, RZ + 0.02]));
    k.add(box(0.34, 0.03, 0.03), C.woodLight, M([0, RY - 0.08, 0]), 0); // 옷걸이
    k.add(new THREE.CylinderGeometry(0.15, 0.2, 0.62, 6), C.coat, M([0, RY - 0.42, 0], [1, 1, 0.45])); // 연미복 몸
    k.add(box(0.22, 0.26, 0.04), C.coat, M([0, RY - 0.85, -0.03]), 0); // 연미복 꼬리
    k.add(box(0.08, 0.36, 0.02), C.shirt, M([0, RY - 0.36, 0.095]), 0); // 흰 셔츠 앞
    for (const sx of [-1, 1]) k.add(new THREE.ConeGeometry(0.04, 0.07, 3).rotateZ(sx * Math.PI / 2), C.tie, M([sx * 0.03, RY - 0.2, 0.11]), 0); // 나비넥타이
    k.pop();
  }

  // ── 오른쪽: 광부 옷 상자(개켜 둔 멜빵바지 + 노란 안전모) + 서 있는 거울
  k.tag = 'miner';
  k.add(box(0.5, 0.36, 0.42), C.woodLight, M([0.85, 0.32, -0.45]));
  k.add(box(0.4, 0.08, 0.32), C.overall, M([0.85, 0.54, -0.45]), 0);
  k.add(new THREE.SphereGeometry(0.17, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2), C.hat, M([0.85, 0.58, -0.45]), 0);
  k.tag = 'mirror';
  k.push(M([0.95, 0.2, 0.35], 1, [0, -0.5, 0]));
  k.add(roundPlate(0.5, 1.0, 0.05, 0.2, 2), C.woodDark, M([0, 0.75, 0]), 0);
  k.add(roundPlate(0.4, 0.88, 0.02, 0.16, 2), C.glass, M([0, 0.75, 0.03]), 0);
  for (const sx of [-1, 1]) k.add(box(0.05, 0.3, 0.05), C.woodDark, M([sx * 0.18, 0.1, 0]), 0);
  k.pop();

  // ── 앞 왼쪽 기둥에 매단 등불
  k.tag = 'lamp';
  lantern(k, glow, -W, 1.45, D + 0.12, 0.55, 0.2);

  const counter = new THREE.Vector3(0, 0, 2.0); // 앞에 서는 자리
  const blockers = [{ x: 0, z: -0.1, r: 1.45 }];
  return finish(k, glow, counter, blockers);
}

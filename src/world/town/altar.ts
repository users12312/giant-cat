// 냥님 앞마당(제단): 꼬마 광부들이 냥님을 모시려고 쌓은 돌 단 + 빨간 양탄자 + 푹신한 둥근 방석 + 등불 기둥·깃발 줄 + 공양물.
// 단위는 맵 배율(K) 전 값. 그리기 호출: 돌·나무 / 불빛 / 방석 / 방석 술 / 깃발 2벌.
// 방석 Group 의 이름은 'cushion' — lab/mapLab.ts 가 냥님 크기에 맞춰 x·z 만 키운다(술은 그 배율을 따라 자리만 옮김).
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, M, rng, box, cyl, ball, solidMat, glowMat } from '../shops/kit';
import { AC, flatPaw, lanternPost, bunting, foodBowl, waterBowl, fishTray, crystals } from './altarProps';
import { createFlagMeshes } from './altarFlag';

export interface Altar { root: THREE.Group; cushion: THREE.Group; flagObjs: THREE.Group[]; tris: number; draws: number }
export interface AltarOpts { x: number; z: number; daisR: number; daisH: number; flagAngs: number[]; flagR: number }

const tris = (g: THREE.BufferGeometry) => g.attributes.position.count / 3;
// 그림자는 고양이만 드리운다(받기만 함)
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, name: string, shadow = true) => {
  const o = new THREE.Mesh(g, m); o.name = name; o.castShadow = false; o.receiveShadow = true; return o;
};

/** 방석: 8갈래 호박 모양 + 가운데 단추 + 둘레 금테 */
function cushionMesh() {
  const k = new Kit(rng(11), 0.03);
  const prof = [[0, 0], [1.5, 0], [1.68, 0.1], [1.74, 0.25], [1.66, 0.4], [1.4, 0.5], [1.0, 0.54], [0.5, 0.5], [0, 0.44]];
  let lathe: THREE.BufferGeometry = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 32);
  lathe.deleteAttribute("uv"); lathe.deleteAttribute("normal"); lathe = mergeVertices(lathe); // 이음매 면 갈라짐 방지
  const p = lathe.attributes.position;
  for (let i = 0; i < p.count; i++) { // 8갈래 오목 볼록
    const x = p.getX(i), z = p.getZ(i), f = 1 + 0.025 * Math.cos(8 * Math.atan2(z, x));
    p.setXYZ(i, x * f, p.getY(i), z * f);
  }
  lathe.computeVertexNormals();
  k.add(lathe, (q) => (q.y < 0.07 ? AC.redDark : q.y > 0.45 ? 0xc9505c : AC.red));
  k.add(new THREE.TorusGeometry(1.73, 0.055, 3, 32).rotateX(Math.PI / 2), AC.gold, M([0, 0.25, 0]), 0);
  k.add(cyl(0.13, 0.13, 0.06, 6), AC.gold, M([0, 0.45, 0]), 0);
  for (let i = 0; i < 6; i++) { // 단추 6개
    const t = ((i + 0.5) / 6) * Math.PI * 2;
    k.add(cyl(0.09, 0.09, 0.05, 5), AC.goldPale, M([Math.cos(t) * 0.78, 0.52, Math.sin(t) * 0.78]), 0);
  }
  return k.build();
}

/** 방석 둘레 술 4개: 방석 배율을 읽어 자리만 따라간다(크기는 거의 그대로) */
function tasselMesh(cushion: THREE.Object3D) {
  const k = new Kit(rng(2), 0);
  k.add(ball(0.09, 5, 3), AC.gold, M([0, -0.04, 0]), 0);
  k.add(cyl(0.025, 0.025, 0.1, 4), AC.gold, M([0, 0.05, 0]), 0);
  k.add(new THREE.ConeGeometry(0.15, 0.3, 6, 1, true).rotateX(Math.PI), AC.red, M([0, -0.22, 0]), 0);
  k.add(new THREE.ConeGeometry(0.15, 0.04, 6, 1, true).rotateX(Math.PI), AC.gold, M([0, -0.07, 0]), 0);
  const geo = k.build();
  const im = new THREE.InstancedMesh(geo, solidMat(), 4);
  im.name = 'cushionTassels'; im.frustumCulled = false;
  let lx = -1, lz = -1, ly = -1; const m4 = new THREE.Matrix4();
  const sync = () => {
    const sx = cushion.scale.x, sz = cushion.scale.z;
    if (sx === lx && sz === lz && cushion.scale.y === ly) return;
    lx = sx; lz = sz; ly = cushion.scale.y;
    const s = 1 + (sx - 1) * 0.35;
    for (let i = 0; i < 4; i++) {
      const t = Math.PI / 4 + (i * Math.PI) / 2;
      im.setMatrixAt(i, m4.compose(new THREE.Vector3(Math.sin(t) * 1.8 * sx, 0.3 * cushion.scale.y, Math.cos(t) * 1.8 * sz), new THREE.Quaternion(), new THREE.Vector3(s, s, s)));
    }
    im.instanceMatrix.needsUpdate = true;
  };
  im.onBeforeRender = sync; sync();
  return im;
}

export function createAltar(o: AltarOpts): Altar {
  const R = o.daisR, H = o.daisH, full = Math.PI * 2;
  const rand = rng(41), k = new Kit(rand, 0.04), glow = new Kit(rand, 0);
  const wallR = (y: number) => R + 0.6 * (1 - y / H); // 높이 y 에서 벽 반지름
  const gap = (t: number, w: number) => Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) < w; // 앞(계단) 틈

  // ── 바닥 돌판 둘레
  for (let i = 0; i < 18; i++) {
    const t = (i / 18) * full + 0.05;
    if (gap(t, 0.33)) continue;
    k.add(box(1.5, 0.1, 0.9), i % 2 ? AC.stone : AC.stoneDark, M([Math.sin(t) * (R + 1.15), 0.05, Math.cos(t) * (R + 1.15)], [1, 1, 1], [0, t, 0]), 0.06);
  }
  // ── 단 몸통(아래가 넓음) + 돌 결 이음매 + 위 테두리
  k.add(new THREE.CylinderGeometry(R, R + 0.6, H, 40, 1, true).translate(0, H / 2, 0), (p) => (p.y < -H * 0.3 ? AC.stoneDark : AC.stone), undefined, 0);
  const phi = Math.atan(0.6 / H);
  for (let row = 0; row < 2; row++) for (let i = 0; i < 18; i++) {
    const t = ((i + row * 0.5) / 18) * full;
    if (gap(t, 0.3)) continue;
    const y = 0.3 + row * 0.6, r = wallR(y) + 0.015;
    k.push(M([Math.sin(t) * r, y, Math.cos(t) * r], 1, [0, t, 0]));
    k.add(new THREE.PlaneGeometry(0.07, 0.5), AC.stoneDark, M([0, 0, 0], 1, [-phi, 0, 0]), 0);
    k.pop();
  }
  k.add(cyl(R + 0.22, R + 0.2, 0.18, 40, true), AC.stoneLight, M([0, H - 0.09, 0]), 0);
  k.add(new THREE.RingGeometry(R - 0.5, R + 0.22, 40, 1).rotateX(-Math.PI / 2), AC.stoneLight, M([0, H + 0.002, 0]), 0);
  k.add(new THREE.CircleGeometry(R - 0.5, 40).rotateX(-Math.PI / 2), 0xdcd0b6, M([0, H + 0.002, 0]), 0);
  k.add(new THREE.RingGeometry(R - 0.95, R - 0.8, 40, 1).rotateX(-Math.PI / 2), AC.gold, M([0, H + 0.02, 0]), 0);
  k.add(new THREE.RingGeometry(R - 2.1, R - 2.0, 40, 1).rotateX(-Math.PI / 2), AC.goldPale, M([0, H + 0.02, 0]), 0);
  // 윗면 발바닥 둘레(양탄자 자리는 비움) + 벽 발바닥
  for (let i = 0; i < 8; i++) {
    const t = ((i + 0.5) / 8) * full;
    if (gap(t, 0.5)) continue;
    flatPaw(k, 0xd4a954, Math.sin(t) * (R - 1.55), H + 0.03, Math.cos(t) * (R - 1.55), 0.7, t, -Math.PI / 2);
  }
  for (const t of [0.8, 1.5]) for (const sg of [-1, 1]) {
    const y = 0.55, r = wallR(y) + 0.03;
    flatPaw(k, AC.gold, Math.sin(t * sg) * r, y, Math.cos(t * sg) * r, 0.42, t * sg, -phi);
  }

  // ── 계단(처음 자리 그대로: 4단, 폭 4.4) + 양탄자 + 옆 돌벽
  for (let i = 0; i < 4; i++) {
    const top = 0.3 * (i + 1), zc = R + 1.6 - 0.6 * i;
    k.add(box(4.4, top, 0.8), (p) => (p.y > top / 2 - 0.01 ? AC.stoneLight : AC.stone), M([0, top / 2, zc]));
    for (const sx of [-1, 1]) k.add(box(0.5, top + 0.2, 0.8), AC.stoneDark, M([sx * 2.45, (top + 0.2) / 2, zc]), 0.05);
    k.add(box(2.0, 0.04, 0.8), AC.red, M([0, top + 0.02, zc]), 0);
    for (const sx of [-1, 1]) k.add(box(0.12, 0.05, 0.8), AC.gold, M([sx * 0.94, top + 0.025, zc]), 0);
    k.add(box(2.0, 0.3, 0.04), AC.redDark, M([0, top - 0.15, zc + 0.41]), 0);
  }
  k.add(box(2.0, 0.04, 6.9), AC.red, M([0, H + 0.02, R - 3.55]), 0);
  for (const sx of [-1, 1]) k.add(box(0.14, 0.05, 6.9), AC.gold, M([sx * 0.93, H + 0.025, R - 3.55]), 0);
  for (let i = 0; i < 3; i++) flatPaw(k, AC.gold, (i % 2 ? 0.38 : -0.38), H + 0.05, R - 1.8 - i * 1.7, 0.42, 0, -Math.PI / 2); // 양탄자 위 발자국

  // ── 등불 기둥 8개(계단 양옆 + 뒤쪽 반원)와 사이사이 깃발 줄
  const angs = [0.355, 1.35, 2.5]; // 앞에서 잰 각도(양쪽 대칭)
  const posts: { t: number; p: [number, number, number] }[] = [];
  for (const a of angs) for (const sg of [1, -1]) {
    const t = a * sg, r = R - 0.55;
    posts.push({ t, p: lanternPost(k, glow, Math.sin(t) * r, H, Math.cos(t) * r, 1.5) });
  }
  posts.sort((a, b) => a.t - b.t);
  const cols = [AC.red, AC.gold, AC.cream, AC.teal];
  for (let i = 0; i < posts.length - 1; i++) {
    if (posts[i].t < 0 && posts[i + 1].t > 0 && Math.abs(posts[i].t) < 0.4) continue; // 계단 앞은 비움
    bunting(k, posts[i].p, posts[i + 1].p, 0.5, cols);
  }
  bunting(k, posts[posts.length - 1].p, posts[0].p, 0.6, cols); // 뒤쪽을 한 바퀴 이음

  // ── 공양물: 양탄자 양옆 앞쪽
  const fy = H + 0.01;
  // 방석이 가장 크게 커져도(타원 반지름 약 x 7.6 · z 5.7) 덮이지 않게 앞쪽(+z)으로 바짝 둔다
  foodBowl(k, -3.9, fy, R - 1.7, 0.62); foodBowl(k, -5.4, fy, R - 2.9, 0.5);
  waterBowl(k, -2.9, fy, R - 2.6, 0.5);
  fishTray(k, 3.9, fy, R - 1.8, -0.25);
  crystals(k, glow, 5.4, fy, R - 2.9, 1.0); crystals(k, glow, 2.8, fy, R - 2.7, 0.6);

  // ── 합치기
  const root = new THREE.Group(); root.name = 'altar';
  const dais = new THREE.Group(); dais.position.set(o.x, 0, o.z); root.add(dais);
  const gS = k.build(), gG = glow.build();
  dais.add(mesh(gS, solidMat(), 'altarBody'));
  dais.add(mesh(gG, glowMat(), 'altarGlow', false));
  // 방석(Group, 이름 'cushion'): 단 윗면에서 시작
  const cushion = new THREE.Group(); cushion.name = 'cushion'; cushion.position.set(o.x, H, o.z);
  const cg = cushionMesh();
  cushion.add(mesh(cg, solidMat(), 'cushionBody')); root.add(cushion);
  const tas = tasselMesh(cushion); tas.position.set(o.x, H, o.z); root.add(tas);
  // 깃발: 빈 묶음이 자리를 잡고(mapFlags 가 옮김), 인스턴스 메시가 그 자리를 따라 그림
  const flagObjs = o.flagAngs.map((ang) => {
    const g = new THREE.Group(); g.position.set(o.x + Math.cos(ang) * o.flagR, 0, o.z - Math.sin(ang) * o.flagR); root.add(g); return g;
  });
  const fl = createFlagMeshes(flagObjs); fl.meshes.forEach((m) => root.add(m));
  const total = Math.round(tris(gS) + tris(gG) + tris(cg) + tris(tas.geometry) * 4 + fl.tris);
  return { root, cushion, flagObjs, tris: total, draws: 4 + fl.meshes.length };
}

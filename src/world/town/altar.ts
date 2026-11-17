// 냥님 돌 단(한 맵 대결): 뒷마당 언덕(terrace.ts) 앞에 튀어나온 둥근 돌 무대 + 둘레 계단 3칸 + 팀 색 융단 + 방석 + 등불 기둥·깃발 줄 + 공양물.
// 단위는 맵 배율(K) 전 값(mapWorld 의 K 그룹 안). 로컬 앞 = +z(냥님이 보는 쪽), yaw 로 돌려 놓는다(주황 +π/2 = 동쪽).
// 언덕 앞면(로컬 z = cut) 뒤쪽은 언덕 속이라 만들지 않는다. 윗면은 앞 반원(z ≥ 0)만 돌, 그 뒤는 언덕 풀밭.
// 방석 Group 이름은 'cushion'(팀 1 은 'cushion1') — lab/mapCats.ts 가 냥님 크기에 맞춰 자리·배율을 바꾼다(술은 따라감).
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, M, rng, box, cyl, ball, solidMat, glowMat } from '../shops/kit';
import { AC, flatPaw, lanternPost, bunting, foodBowl, waterBowl, fishTray, crystals } from './altarProps';
import { createFlagMeshes } from './altarFlag';

/** 계단: 칸 수 · 한 칸 깊이(K 전 값). lab/mapWorld.ts daisGroundY 가 같은 값으로 걷는 높이를 낸다 */
export const STEPS = { n: 3, depth: 0.41 };

/** 팀 색(0 주황 · 1 파랑): 융단 · 융단 어두운 쪽 · 방석 3단 · 깃발 천 · 깃발 줄 */
export const TEAM_LOOK = [
  { rug: 0xd9653b, rugDark: 0xa64a2c, cush: [0xb85a2e, 0xe57a3f, 0xf09858], flag: 0xe5793a, bunt: [0xe57a3f, AC.gold, AC.cream, 0xc4554a] },
  { rug: 0x3d74c4, rugDark: 0x2b5590, cush: [0x335f99, 0x4a86d0, 0x6ea2e0], flag: 0x3f7cc8, bunt: [0x4a86d0, AC.gold, AC.cream, 0x7fc4ff] },
] as const;

export interface Altar { root: THREE.Group; cushion: THREE.Group; flagObjs: THREE.Group[]; tris: number; draws: number }
export interface AltarOpts {
  x: number; z: number; yaw: number; // 단 가운데(K 전) · 돌림
  daisR: number; daisH: number;
  cut: number; // 언덕 앞면의 로컬 z(이 뒤는 언덕 속)
  team: 0 | 1;
  cushion: { x: number; z: number }; // 1배 방석 자리(K 전, 세계)
  flagSpots: [number, number][]; // 깃발 자리(로컬 x, z)
}

const tris = (g: THREE.BufferGeometry) => g.attributes.position.count / 3;
// 그림자는 고양이만 드리운다(받기만 함)
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, name: string) => {
  const o = new THREE.Mesh(g, m); o.name = name; o.castShadow = false; o.receiveShadow = true; return o;
};

/** 방석: 8갈래 호박 모양 + 가운데 단추 + 둘레 금테. 색은 팀 색 */
export function cushionMesh(col: readonly number[]) {
  const k = new Kit(rng(11), 0.03);
  const prof = [[0, 0], [1.5, 0], [1.68, 0.1], [1.74, 0.25], [1.66, 0.4], [1.4, 0.5], [1.0, 0.54], [0.5, 0.5], [0, 0.44]];
  let lathe: THREE.BufferGeometry = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 32);
  lathe.deleteAttribute('uv'); lathe.deleteAttribute('normal'); lathe = mergeVertices(lathe); // 이음매 면 갈라짐 방지
  const p = lathe.attributes.position;
  for (let i = 0; i < p.count; i++) { // 8갈래 오목 볼록
    const x = p.getX(i), z = p.getZ(i), f = 1 + 0.025 * Math.cos(8 * Math.atan2(z, x));
    p.setXYZ(i, x * f, p.getY(i), z * f);
  }
  lathe.computeVertexNormals();
  k.add(lathe, (q) => (q.y < 0.07 ? col[0] : q.y > 0.45 ? col[2] : col[1]));
  k.add(new THREE.TorusGeometry(1.73, 0.055, 3, 32).rotateX(Math.PI / 2), AC.gold, M([0, 0.25, 0]), 0);
  k.add(cyl(0.13, 0.13, 0.06, 6), AC.gold, M([0, 0.45, 0]), 0);
  for (let i = 0; i < 6; i++) { // 단추 6개
    const t = ((i + 0.5) / 6) * Math.PI * 2;
    k.add(cyl(0.09, 0.09, 0.05, 5), AC.goldPale, M([Math.cos(t) * 0.78, 0.52, Math.sin(t) * 0.78]), 0);
  }
  return k.build();
}

/** 방석 둘레 술 4개: 방석의 자리·돌림·배율을 읽어 따라간다(크기는 거의 그대로) */
function tasselMesh(cushion: THREE.Object3D, rug: number) {
  const k = new Kit(rng(2), 0);
  k.add(ball(0.09, 5, 3), AC.gold, M([0, -0.04, 0]), 0);
  k.add(cyl(0.025, 0.025, 0.1, 4), AC.gold, M([0, 0.05, 0]), 0);
  k.add(new THREE.ConeGeometry(0.15, 0.3, 6, 1, true).rotateX(Math.PI), rug, M([0, -0.22, 0]), 0);
  k.add(new THREE.ConeGeometry(0.15, 0.04, 6, 1, true).rotateX(Math.PI), AC.gold, M([0, -0.07, 0]), 0);
  const geo = k.build();
  const im = new THREE.InstancedMesh(geo, solidMat(), 4);
  im.name = 'cushionTassels';
  const last = [NaN, NaN, NaN, NaN, NaN, NaN];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), one = new THREE.Vector3();
  const sync = () => {
    const c = cushion.position, sc = cushion.scale, now = [c.x, c.z, cushion.rotation.y, sc.x, sc.y, sc.z];
    if (now.every((n, i) => n === last[i])) return;
    now.forEach((n, i) => { last[i] = n; });
    const s = 1 + (sc.x - 1) * 0.35;
    q.setFromAxisAngle(up, cushion.rotation.y); one.setScalar(s);
    for (let i = 0; i < 4; i++) {
      const t = Math.PI / 4 + (i * Math.PI) / 2;
      v.set(Math.sin(t) * 1.8 * sc.x, 0.3 * sc.y, Math.cos(t) * 1.8 * sc.z).applyQuaternion(q).add(c);
      im.setMatrixAt(i, m4.compose(v, q, one));
    }
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); // 화면 밖이면 안 그리게(시야 검사용 공을 새 자리로)
  };
  // 매 프레임 따라가기: 시야 검사 전에 모든 물체가 지나는 updateMatrixWorld 에서(화면 밖이라 안 그려질 때도 자리를 맞춤)
  const umw = im.updateMatrixWorld.bind(im);
  im.updateMatrixWorld = (force?: boolean) => { sync(); umw(force); };
  sync();
  return im;
}

/** 부채꼴 각도 한계: 반지름 r 의 원이 언덕 앞면(z = cut)보다 앞에 있는 각도(+z 에서 잰 값). 조금 더 넓혀 언덕 속으로 묻는다 */
const arcT = (r: number, cut: number) => Math.acos(THREE.MathUtils.clamp((cut - 0.35) / r, -1, 1));

export function createAltar(o: AltarOpts): Altar {
  const R = o.daisR, H = o.daisH, { n, depth: SD } = STEPS, look = TEAM_LOOK[o.team];
  const rand = rng(41 + o.team), k = new Kit(rand, 0.04), glow = new Kit(rand, 0);
  const rise = H / (n + 1);

  // ── 웨딩 케이크처럼 쌓은 층: 맨 아래 계단(가장 넓음) → 위 무대. 옆벽은 열린 원통 부채꼴, 디딤판은 고리 부채꼴
  for (let j = n; j >= 0; j--) {
    const r = R + j * SD, h = H - j * rise, T = arcT(r, o.cut);
    k.add(new THREE.CylinderGeometry(r, r + 0.06, h, 44, 1, true, -T, 2 * T).translate(0, h / 2, 0), (p) => (p.y < -h * 0.25 ? AC.stoneDark : AC.stone), undefined, 0.03);
    if (j > 0) { // 디딤판 + 앞 모서리 밝은 띠
      const ri = r - SD;
      k.add(new THREE.RingGeometry(ri - 0.05, r, 44, 1, -T - Math.PI / 2, 2 * T).rotateX(-Math.PI / 2), j % 2 ? AC.stoneLight : 0xdcd0b6, M([0, h + 0.002, 0]), 0);
    }
  }
  // 무대 윗면: 앞 반원 돌판(뒤쪽은 언덕 풀밭) + 테두리 띠 + 금 고리 + 뒤 가장자리 연석
  const half = (r0: number, r1: number) => new THREE.RingGeometry(r0, r1, 44, 1, -Math.PI, Math.PI).rotateX(-Math.PI / 2);
  k.add(new THREE.CircleGeometry(R - 0.5, 44, -Math.PI, Math.PI).rotateX(-Math.PI / 2), 0xdcd0b6, M([0, H + 0.012, 0]), 0);
  k.add(half(R - 0.5, R + 0.04), AC.stoneLight, M([0, H + 0.014, 0]), 0);
  k.add(half(R - 0.95, R - 0.8), AC.gold, M([0, H + 0.03, 0]), 0);
  k.add(half(R - 2.1, R - 2.0), AC.goldPale, M([0, H + 0.03, 0]), 0);
  k.add(box(2 * R, 0.1, 0.28), AC.stoneLight, M([0, H + 0.05, 0.1]), 0.03);
  // 무대 옆벽 이음매(앞쪽 튀어나온 부분만)
  const Tw = arcT(R, o.cut), phi = Math.atan(0.06 / H);
  for (let i = -6; i <= 6; i++) {
    const t = (i / 6.5) * Tw;
    if (Math.abs(t) < 0.22) continue; // 융단 자리
    k.push(M([Math.sin(t) * (R + 0.04), H - rise / 2, Math.cos(t) * (R + 0.04)], 1, [0, t, 0]));
    k.add(new THREE.PlaneGeometry(0.06, rise * 0.8), AC.stoneDark, M([0, 0, 0], 1, [-phi, 0, 0]), 0);
    k.pop();
  }
  // 윗면 발바닥(융단 자리는 비움)
  for (const t of [-1.25, -0.8, 0.8, 1.25]) flatPaw(k, 0xd4a954, Math.sin(t) * (R - 1.55), H + 0.04, Math.cos(t) * (R - 1.55), 0.7, t, -Math.PI / 2);

  // ── 융단: 방석 앞에서 무대 끝까지, 계단을 타고 땅까지(팀 색)
  const cl = new THREE.Vector3(o.cushion.x - o.x, 0, o.cushion.z - o.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), -o.yaw); // 방석 로컬 자리
  const z0 = cl.z + 1.2, len = R - z0;
  k.add(box(2.0, 0.04, len), look.rug, M([0, H + 0.04, z0 + len / 2]), 0);
  for (const sx of [-1, 1]) k.add(box(0.14, 0.05, len), AC.gold, M([sx * 0.93, H + 0.045, z0 + len / 2]), 0);
  for (let j = 1; j <= n; j++) {
    const top = H - j * rise, zc = R + (j - 0.5) * SD;
    k.add(box(2.0, 0.04, SD), look.rug, M([0, top + 0.02, zc]), 0);
    for (const sx of [-1, 1]) k.add(box(0.12, 0.05, SD), AC.gold, M([sx * 0.94, top + 0.025, zc]), 0);
    k.add(box(2.0, rise, 0.04), look.rugDark, M([0, top + rise / 2, R + (j - 1) * SD + 0.06]), 0);
  }
  for (let i = 0; i < 3; i++) flatPaw(k, AC.gold, (i % 2 ? 0.38 : -0.38), H + 0.07, R - 0.9 - i * 1.6, 0.42, 0, -Math.PI / 2); // 융단 위 발자국

  // ── 등불 기둥 4개(융단 양옆 + 옆쪽)와 사이 깃발 줄. 계단 아래는 비운다(팀 시작 자리가 바로 앞)
  const posts = [-1.05, -0.42, 0.42, 1.05].map((t) => lanternPost(k, glow, Math.sin(t) * (R - 0.55), H, Math.cos(t) * (R - 0.55), 1.5));
  bunting(k, posts[0], posts[1], 0.5, [...look.bunt]);
  bunting(k, posts[2], posts[3], 0.5, [...look.bunt]);

  // ── 공양물: 융단 양옆 앞쪽(털이 떨어지는 자리와 겹쳐도 됨, 막힘 없음)
  const fy = H + 0.01;
  foodBowl(k, -2.6, fy, R - 1.5, 0.55); waterBowl(k, -3.6, fy, R - 2.3, 0.45);
  fishTray(k, 2.9, fy, R - 1.7, -0.25);
  crystals(k, glow, 4.1, fy, R - 2.6, 0.8);

  // ── 합치기
  const root = new THREE.Group(); root.name = 'altar' + o.team;
  const dais = new THREE.Group(); dais.position.set(o.x, 0, o.z); dais.rotation.y = o.yaw; root.add(dais);
  const gS = k.build(), gG = glow.build();
  dais.add(mesh(gS, solidMat(), 'altarBody'));
  dais.add(mesh(gG, glowMat(), 'altarGlow'));
  // 방석(Group): 단 윗면, 1배 냥님 자리. 냥님과 같은 쪽을 봄
  const cushion = new THREE.Group(); cushion.name = o.team ? 'cushion1' : 'cushion';
  cushion.position.set(o.cushion.x, H, o.cushion.z); cushion.rotation.y = o.yaw;
  const cg = cushionMesh(look.cush);
  cushion.add(mesh(cg, solidMat(), 'cushionBody')); root.add(cushion);
  const tas = tasselMesh(cushion, look.rug); root.add(tas);
  // 깃발: 빈 묶음이 자리를 잡고(세계 K 전 좌표), 인스턴스 메시가 그 자리를 따라 그림
  const c = Math.cos(o.yaw), s = Math.sin(o.yaw);
  const flagObjs = o.flagSpots.map(([lx, lz]) => {
    const g = new THREE.Group(); g.position.set(o.x + lx * c + lz * s, 0, o.z - lx * s + lz * c); root.add(g); return g;
  });
  const fl = createFlagMeshes(flagObjs, [[look.flag, AC.gold, AC.cream]], o.yaw); fl.meshes.forEach((m) => root.add(m));
  const total = Math.round(tris(gS) + tris(gG) + tris(cg) + tris(tas.geometry) * 4 + fl.tris);
  return { root, cushion, flagObjs, tris: total, draws: 4 + fl.meshes.length };
}

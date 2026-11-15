// 남쪽 호수: 타원 물 + 물가 모래 띠·돌 + 갈대·연잎 + 나무 나루 2개(끝에서 낚시, lab/mapFish.ts).
// 물·나루 걷는 범위는 shared/mapPoints.ts(inWater·onPier) 한 곳 — 화면은 lab/mapNpc.ts pushOut 이 pondPush 로, 서버는 zoneOf 로 같은 식을 쓴다.
// 그래서 여기서는 막힘 원을 돌려주지 않는다(예전 원 3개는 나루 끝을 막았다).
// 돌·갈대·나루는 마을 몸체 Kit(s)에 쌓고, 물(+모래 띠·연잎)만 따로 메시 1개(그리기 1번).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, M, box, cyl } from '../shops/kit';
import { WOOD, WOOD_D } from './props';

export interface PondOpt { x: number; z: number; rx: number; rz: number; piers: [number, number][]; pierLen: number }
export interface PondBlocker { x: number; z: number; r: number }

const ROCK = [0xc9b8a0, 0xb8a78f, 0xd6c8b2, 0xa89a86];
/** 나루 판자 윗면 높이(m). 그 위에 선 캐릭터 발 높이(lab/mapNpc.ts groundY) */
export const PIER_DECK_Y = 0.48;

/** 물 한 장(+ 물가 모래 띠·연잎): 가장자리는 얕은 청록, 가운데로 갈수록 짙은 파랑(꼭짓점 색). 원판을 타원으로 늘림.
 *  걷는 땅 덮개(polygonOffset)보다 앞에 그려지게 더 강한 polygonOffset 을 준다 → 모래 띠·연잎도 같은 메시에 넣어 순서가 꼬이지 않게 */
function water(o: PondOpt, rand: () => number) {
  const seg = 40, ring = [1, 0.82, 0.55, 0], Y = 0.1;
  const pos: number[] = [], col: number[] = [];
  const C = [new THREE.Color(0x8fd3df), new THREE.Color(0x5fb8d2), new THREE.Color(0x3f93bf), new THREE.Color(0x357fb0)];
  const P = (r: number, a: number) => [o.x + Math.sin(a) * o.rx * r * (1 + 0.03 * Math.sin(a * 3)), Y, o.z + Math.cos(a) * o.rz * r * (1 + 0.03 * Math.cos(a * 5))];
  const put = (kk: number, a: number) => { pos.push(...P(ring[kk], a)); const c = C[kk]; col.push(c.r, c.g, c.b); };
  for (let k = 0; k < ring.length - 1; k++) for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
    put(k, a0); put(k, a1); put(k + 1, a0); // 바깥 둘 + 안 하나(위를 보는 감기)
    if (k + 1 < ring.length - 1) { put(k, a1); put(k + 1, a1); put(k + 1, a0); } // 가운데 점 고리는 삼각형 하나
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const k = new Kit(rand, 0.04);
  k.add(new THREE.RingGeometry(0.97, 1.13, 40, 1).rotateX(-Math.PI / 2), 0xe2cf9f, M([o.x, Y - 0.01, o.z], [o.rx, 1, o.rz]), 0); // 물가 모래 띠
  for (let i = 0; i < 9; i++) { // 연잎(가끔 분홍 꽃)
    const a = rand() * Math.PI * 2, r = 0.35 + rand() * 0.5;
    const x = o.x + Math.sin(a) * o.rx * r, z = o.z + Math.cos(a) * o.rz * r;
    if (o.piers.some(([px, pz]) => Math.abs(x - px) < 2.2 && z < pz + o.pierLen + 1)) continue;
    k.add(new THREE.CircleGeometry(0.55 + rand() * 0.3, 7).rotateX(-Math.PI / 2), 0x5f9f48, M([x, Y + 0.03, z]), 0.05);
    if (i % 3 === 0) k.add(new THREE.OctahedronGeometry(0.16, 0), 0xf4a3b5, M([x + 0.15, Y + 0.14, z]), 0);
  }
  const merged = mergeGeometries([g, k.build()], false)!;
  const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  mesh.name = 'pond-water'; mesh.receiveShadow = true;
  return mesh;
}

/** 나무 나루 하나: (x, z) = 뭍 쪽 끝, 남쪽(+z)으로 len 만큼 물 위로 뻗음. 판자 + 다리 기둥 + 끝 말뚝 둘 + 등불 */
function pier(s: Kit, x: number, z: number, len: number, lantern: (x: number, z: number) => void) {
  const W = 2.4, Y = PIER_DECK_Y - 0.06, n = Math.round(len / 0.55);
  for (let i = 0; i < n; i++) s.add(box(W, 0.12, 0.5), i % 3 ? WOOD : 0xb07c48, M([x, Y, z + 0.28 + i * (len / n)], 1, [0, (i % 2 - 0.5) * 0.02, 0]), 0.05);
  for (const sx of [-1, 1]) {
    s.add(box(0.14, 0.14, len), WOOD_D, M([x + sx * (W / 2 - 0.1), Y - 0.12, z + len / 2]), 0);
    for (let t = 0.2; t <= 1.001; t += 0.4) s.add(cyl(0.12, 0.14, 1.3, 6), WOOD_D, M([x + sx * (W / 2 - 0.05), Y - 0.45, z + len * t]), 0.03);
    s.add(cyl(0.14, 0.15, 1.2, 6), WOOD_D, M([x + sx * (W / 2 - 0.05), Y + 0.4, z + len - 0.1]), 0.03); // 끝 말뚝
  }
  lantern(x - W / 2 + 0.05, z + len - 0.1);
}

/** 호수: 물 메시를 scene 에 넣고, 물가·나루를 s 에 쌓는다(등불은 lantern 으로 마을 쪽이 그림). 막힘은 shared/mapPoints.ts inWater 라 빈 목록 */
export function buildPond(scene: THREE.Scene, s: Kit, rand: () => number, o: PondOpt, lantern: (x: number, z: number) => void): PondBlocker[] {
  scene.add(water(o, rand));
  // 물가 돌: 둘레를 따라 띄엄띄엄(나루 자리는 비움)
  const nearPier = (x: number, z: number) => o.piers.some(([px, pz]) => Math.abs(x - px) < 2.2 && z < pz + o.pierLen + 1 && z > pz - 1);
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + rand() * 0.08, r = 1.02 + rand() * 0.06;
    const x = o.x + Math.sin(a) * o.rx * r, z = o.z + Math.cos(a) * o.rz * r;
    if (nearPier(x, z) || rand() < 0.25) continue;
    const sz = 0.35 + rand() * 0.45;
    s.add(new THREE.IcosahedronGeometry(1, 0), ROCK[i % 4], M([x, sz * 0.3, z], [sz * 1.25, sz * 0.7, sz], [0, rand() * 3, 0]), 0.05);
  }
  // 갈대 무리: 물가 안쪽 몇 곳
  for (const a of [0.9, 1.6, 2.5, 3.4, 4.3, 5.1]) {
    const x = o.x + Math.sin(a) * o.rx * 0.93, z = o.z + Math.cos(a) * o.rz * 0.93;
    if (nearPier(x, z)) continue;
    for (let j = 0; j < 5; j++) {
      const h = 0.9 + rand() * 0.6, dx = (rand() - 0.5) * 1.2, dz = (rand() - 0.5) * 0.8;
      s.add(new THREE.ConeGeometry(0.06, h, 3), j % 2 ? 0x6f9a48 : 0x86b257, M([x + dx, h / 2, z + dz], 1, [(rand() - 0.5) * 0.3, 0, (rand() - 0.5) * 0.3]), 0);
      if (j < 2) s.add(new THREE.CapsuleGeometry(0.07, 0.22, 2, 5), 0x8a5a34, M([x + dx, h + 0.05, z + dz]), 0);
    }
  }
  for (const [px, pz] of o.piers) pier(s, px, pz, o.pierLen, lantern);
  return [];
}

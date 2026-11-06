// 철길·건널목·터널 입구(정지 모양, 그리기 1번): 자갈 바닥 + 침목 + 레일 + 큰길 건널목 판자 + 차단기 기둥 + 양끝 돌 터널 입구.
// 차단기 팔과 경보등은 움직이므로 lab/mapTrain.ts 가 따로 만든다.
import * as THREE from 'three';
import { Kit, M, rng, cyl, box } from '../shops/kit';
import { bakeLook } from '../town/look';
import { RULES } from '../../../shared/rules';

const R = RULES.train;
const STONE = 0xa89f92, STONE_D = 0x7d766b, WOOD = 0x8a5a34;

export function buildTrack(): THREE.BufferGeometry {
  const k = new Kit(rng(41), 0.04), z = R.z;
  const x0 = R.xMin - 0.6, x1 = R.xMax + 0.6, len = x1 - x0, cx = (x0 + x1) / 2;
  k.add(box(len, 0.12, 3.5), 0x9a8f80, M([cx, 0.06, z]), 0.02); // 자갈 바닥
  for (let x = x0 + 0.3; x < x1; x += 0.85) k.add(box(0.3, 0.1, 2.7), 0x6e4a2c, M([x, 0.17, z]), 0.05); // 침목
  for (const s of [-1, 1]) k.add(box(len, 0.13, 0.12), 0x55565f, M([cx, 0.3, z + s * 0.72]), 0); // 레일
  // 건널목 판자(큰길 폭)
  k.add(box(R.roadHalfW * 2 + 0.4, 0.14, 3.0), 0xb08a5a, M([0, 0.22, z]), 0.03);
  for (let i = -3; i <= 3; i++) k.add(box(0.05, 0.02, 3.0), 0x7a5a38, M([i * 0.7, 0.3, z]), 0);
  // 차단기 기둥(남쪽은 동쪽 길가, 북쪽은 서쪽 길가) + 십자 표지(발바닥 자리는 붉은 원)
  for (const s of [1, -1]) {
    const px = s * (R.roadHalfW + 0.5), pz = z + s * R.barrierDz;
    k.add(cyl(0.14, 0.18, 1.0, 6), 0xf1ede2, M([px, 0.5, pz]), 0);
    k.add(box(0.5, 0.5, 0.5), 0x4a3a30, M([px, 0.28, pz]), 0);
    // 십자 표지
    const sx = s * (R.roadHalfW + 0.5), sz = z + s * (R.barrierDz + 1.0);
    k.add(cyl(0.07, 0.07, 2.4, 5), 0xf1ede2, M([sx, 1.2, sz]), 0);
    for (const a of [Math.PI / 4, -Math.PI / 4]) k.add(box(1.5, 0.22, 0.06), 0xf8f4ea, M([sx, 2.35, sz], 1, [0, 0, a]), 0);
    k.add(cyl(0.16, 0.16, 0.08, 8), 0xc4554a, M([sx, 2.35, sz + 0.04], 1, [Math.PI / 2, 0, 0]), 0);
  }
  // 터널 입구 둘(서쪽 끝·동쪽 끝): 돌 기둥 둘 + 돌 보 + 안쪽 어두운 면. 기차는 여기서 나타나고 사라진다
  for (const side of [-1, 1]) {
    const px = side < 0 ? R.xMin - 0.1 : R.xMax + 0.1, out = -side; // out: 마을 쪽이 아닌 바깥 방향 = side
    for (const s of [-1, 1]) k.add(box(1.0, 4.4, 1.0), STONE, M([px + side * 0.5, 2.2, z + s * 2.3]));
    k.add(box(1.3, 1.1, 5.6), STONE, M([px + side * 0.5, 4.5, z]));
    k.add(box(0.8, 0.5, 5.9), STONE_D, M([px + side * 0.5, 5.2, z]), 0);
    k.add(box(0.3, 4.0, 3.7), 0x1d1a1c, M([px + side * 1.4, 2.0, z]), 0);
    for (const s of [-1, 1]) k.add(box(1.1, 0.3, 1.1), WOOD, M([px + side * 0.5, 4.5 + 0.1, z + s * 2.5]), 0);
    void out;
  }
  const g = k.build(); bakeLook(g, 1.1);
  return g;
}

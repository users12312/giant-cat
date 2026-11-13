// 꼬마 기차 모델(코드로 만든 저폴리, 상점과 같은 방식): 증기기관차(굴뚝에 고양이 귀·앞에 발바닥) + 탄수차 + 객차 3칸.
// 앞(머리) = +x, 몸은 -x 쪽으로 약 26m(shared/rules.ts train.len). 몸체 solid 1번 + 창문 불빛 glow 1번 = 그리기 2번, 삼각형 약 3천.
// 칸마다 뼈 하나(skinIndex)를 넣어 두어 lab/mapTrain.ts 가 고리 선로의 곡선을 따라 칸을 하나씩 꺾는다.
import * as THREE from 'three';
import { Kit, M, rng, cyl, box, ball } from '../shops/kit';
import { bakeLook } from '../town/look';

const CREAM = 0xf6e6c4, ORANGE = 0xf08a3c, RED = 0xc4554a, DARK = 0x4a3a30, WOOD = 0x7a4a2a, GOLD = 0xf2b544, STEEL = 0x6a4228, BROWN = 0x5a3a24, FRAME = 0xe0742a;
const R90: [number, number, number] = [0, 0, Math.PI / 2];
const AXLE: [number, number, number] = [Math.PI / 2, 0, 0];

function wheel(k: Kit, x: number, z: number, r: number) {
  k.add(cyl(r, r, 0.22, 12), STEEL, M([x, r, z], 1, AXLE), 0); // 갈색 바퀴
  k.add(cyl(r * 0.78, r * 0.78, 0.26, 12), BROWN, M([x, r, z], 1, AXLE), 0); // 안쪽 짙은 테
  k.add(cyl(r * 0.36, r * 0.36, 0.3, 8), GOLD, M([x, r, z], 1, AXLE), 0); // 금빛 허브
}

function catEars(k: Kit, x: number, y: number, z: number, s: number, color: number, inner: number) {
  for (const sz of [-1, 1]) {
    k.add(cyl(0, 0.2 * s, 0.42 * s, 3), color, M([x, y, z + sz * 0.2 * s], 1, [0, 0, 0]), 0);
    k.add(cyl(0, 0.11 * s, 0.26 * s, 3), inner, M([x + 0.07 * s, y - 0.04 * s, z + sz * 0.2 * s], 1, [0, 0, 0]), 0);
  }
}

/** 창 속 작은 고양이 실루엣(어두운 머리 + 귀 둘). 창 바깥 면(z = 면 위치) 앞에 얇게 붙임 */
function catInWindow(k: Kit, x: number, y: number, z: number, side: number) {
  k.add(ball(0.26, 6, 4), DARK, M([x, y - 0.12, z + side * 0.03], [1, 0.95, 0.35]), 0);
  for (const sx of [-1, 1]) k.add(cyl(0, 0.1, 0.22, 3), DARK, M([x + sx * 0.16, y + 0.14, z + side * 0.03], [1, 1, 0.4]), 0);
}

export function buildTrain(): { solid: THREE.BufferGeometry; glow: THREE.BufferGeometry; chimneyX: number; chimneyY: number } {
  const k = new Kit(rng(31), 0.03), g = new Kit(rng(32), 0);

  // ── 기관차(머리 x=0 ~ 뒤 x=-8.2)
  k.add(box(8.2, 0.5, 2.5), ORANGE, M([-4.1, 0.78, 0]), 0);
  k.add(cyl(1.08, 1.08, 5.4, 10), CREAM, M([-3.5, 1.95, 0], 1, R90)); // 보일러
  for (const x of [-1.6, -3.5, -5.4]) k.add(cyl(1.12, 1.12, 0.34, 10), ORANGE, M([x, 1.95, 0], 1, R90), 0);
  k.add(cyl(1.12, 1.12, 0.7, 10), ORANGE, M([-0.35, 1.95, 0], 1, R90)); // 앞 연기통
  // 앞 얼굴: 금빛 원판 + 갈색 발바닥(발가락 넷 + 큰 패드)
  k.add(cyl(0.78, 0.78, 0.1, 12), GOLD, M([0.05, 1.95, 0], 1, R90), 0);
  const padC = 0x8a4a22;
  k.add(cyl(0.3, 0.3, 0.07, 8), padC, M([0.12, 1.82, 0], [1, 1, 1.15], R90), 0);
  for (const [dy, dz] of [[0.3, -0.34], [0.46, -0.12], [0.46, 0.12], [0.3, 0.34]] as const) k.add(cyl(0.11, 0.11, 0.07, 6), padC, M([0.12, 1.82 + dy, dz], 1, R90), 0);
  // 굴뚝(고양이 귀 모양 뚜껑)
  const chX = -1.5, chY = 3.35;
  k.add(cyl(0.5, 0.3, 1.0, 8), CREAM, M([chX, chY - 0.4, 0]), 0); // 위가 넓은 크림색 굴뚝
  k.add(cyl(0.44, 0.44, 0.12, 8), GOLD, M([chX, chY + 0.1, 0]), 0);
  k.add(ball(0.42, 7, 5), ORANGE, M([chX, chY + 0.3, 0], [1, 0.85, 1.1]), 0); // 굴뚝 위 둥근 머리
  catEars(k, chX, chY + 0.78, 0, 1.7, ORANGE, 0xf4a3b5); // 큼직한 고양이 귀 둘
  k.add(ball(0.42, 6, 4), GOLD, M([-3.4, 3.0, 0], [1, 0.8, 1]), 0); // 증기 돔(종)
  // 앞 코(소 쫓이): 붉은 쐐기
  k.add(box(1.0, 0.5, 2.2), RED, M([0.5, 0.62, 0], 1, [0, 0, -0.55]), 0);
  for (const dz of [-0.8, -0.27, 0.27, 0.8]) k.add(box(0.5, 0.06, 0.12), DARK, M([0.62, 0.55, dz], 1, [0, 0, -0.55]), 0);
  for (const sz of [-1, 1]) g.add(ball(0.2, 6, 4), 0xffe39a, M([0.22, 1.2, sz * 0.95]), 0); // 헤드라이트
  // 운전실
  k.add(box(2.4, 2.5, 2.5), CREAM, M([-7.0, 2.15, 0]));
  k.add(cyl(1.5, 1.5, 3.0, 10), RED, M([-7.0, 3.45, 0], [1, 1, 0.22], [Math.PI / 2, 0, 0]), 0); // 둥근 지붕
  for (const s of [-1, 1]) {
    k.add(box(1.14, 0.99, 0.05), FRAME, M([-7.0, 2.45, s * 1.26]), 0);
    g.add(box(0.98, 0.83, 0.06), 0xffe39a, M([-7.0, 2.45, s * 1.29]), 0);
  }
  // 바퀴·연결 막대
  for (const s of [-1, 1]) {
    for (const x of [-2.6, -4.3, -6.0]) wheel(k, x, s * 1.3, 0.62);
    wheel(k, -0.9, s * 1.2, 0.38);
    k.add(box(3.6, 0.12, 0.1), RED, M([-4.3, 0.66, s * 1.42]), 0);
  }

  // ── 탄수차(x -8.5 ~ -11.5)
  k.add(box(0.5, 0.2, 0.3), DARK, M([-8.35, 0.8, 0]), 0);
  k.add(box(3.0, 1.5, 2.3), WOOD, M([-10.0, 1.4, 0]));
  k.add(ball(0.9, 7, 5), 0x2b2b30, M([-10.0, 2.25, 0], [1.4, 0.55, 1.0]), 0);
  for (const s of [-1, 1]) { wheel(k, -9.2, s * 1.2, 0.4); wheel(k, -10.8, s * 1.2, 0.4); }

  // ── 객차 3칸(각 4.6m, 사이 0.4)
  const cars = [-11.9, -16.9, -21.9];
  cars.forEach((cx0, i) => {
    const cx = cx0 - 2.3, body = CREAM, stripe = ORANGE;
    k.add(box(0.45, 0.2, 0.3), DARK, M([cx0 + 0.1, 0.8, 0]), 0); // 연결 고리
    k.add(box(4.6, 0.3, 2.5), BROWN, M([cx, 0.72, 0]), 0);
    k.add(box(4.4, 2.2, 2.5), body, M([cx, 1.95, 0]));
    k.add(box(4.42, 0.9, 2.52), stripe, M([cx, 1.2, 0]), 0); // 아래 절반은 주황
    k.add(cyl(1.55, 1.55, 4.8, 10), RED, M([cx, 3.12, 0], [0.3, 1, 1], [0, 0, Math.PI / 2]), 0); // 둥근 빨간 지붕
    k.add(box(0.9, 0.16, 0.5), CREAM, M([cx, 3.58, 0]), 0);
    for (const s of [-1, 1]) {
      for (const wx of [-1.4, 0, 1.4]) {
        k.add(box(1.04, 1.04, 0.05), FRAME, M([cx + wx, 2.35, s * 1.26]), 0);
        g.add(box(0.88, 0.88, 0.06), 0xffe39a, M([cx + wx, 2.35, s * 1.29]), 0);
        if ((wx === 0 && i !== 1) || (wx === 1.4 && i === 1)) catInWindow(k, cx + wx, 2.35, s * 1.3, s); // 창 속 고양이(칸마다 한두 마리)
      }
    }
    for (const s of [-1, 1]) for (const wx of [-1.5, 1.5]) wheel(k, cx + wx, s * 1.2, 0.4);
  });
  // 맨 뒤 발바닥 깃발
  const endX = cars[2] - 4.6;
  k.add(cyl(0.05, 0.05, 1.6, 5), DARK, M([endX - 0.1, 3.9, 0]), 0);
  k.add(box(0.05, 0.6, 0.9), RED, M([endX - 0.1, 4.45, 0.5]), 0);
  k.add(cyl(0.16, 0.16, 0.06, 8), 0xffe39a, M([endX - 0.14, 4.45, 0.5], 1, R90), 0);

  const solid = k.build(); bakeLook(solid, 1.4);
  const glow = g.build();
  skinByCar(solid); skinByCar(glow);
  return { solid, glow, chimneyX: chX, chimneyY: chY + 0.6 };
}

/**
 * 칸 5개(기관차·탄수차·객차 3)가 곡선을 따라 따로 꺾이도록 칸마다 뼈 하나(뼈대 그림 1번 그대로).
 * a·b = 앞·뒤 바퀴 자리(기차 x). 칸은 선로 위 두 점을 잇는 방향을 보고, 두 점 가운데에 놓인다
 */
export const CARS = [
  { a: -0.9, b: -6.0 }, { a: -9.2, b: -10.8 }, { a: -12.7, b: -15.7 }, { a: -17.7, b: -20.7 }, { a: -22.7, b: -25.7 },
] as const;
const CAR_EDGE = [-8.42, -11.75, -16.75, -21.75]; // 칸 사이 경계(연결 고리는 뒤 칸에)

/** 삼각형 가운데 x 로 어느 칸인지 정해 뼈 번호·무게를 넣는다(합친 도형은 꼭짓점이 삼각형마다 따로라 칸 경계가 깔끔) */
function skinByCar(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position, n = pos.count;
  const idx = new Uint16Array(n * 4), wt = new Float32Array(n * 4);
  for (let i = 0; i < n; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    let car = 0;
    while (car < CAR_EDGE.length && cx <= CAR_EDGE[car]) car++;
    for (let v = i; v < i + 3; v++) { idx[v * 4] = car; wt[v * 4] = 1; }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4));
}

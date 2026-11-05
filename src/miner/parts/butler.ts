// 집사 옷: 광부와 같은 몸·뼈대·동작에 입히는 두 번째 옷(한국에선 고양이 주인을 '집사'라고 부른다).
// 모자 없이 옆 가르마 웨이브 머리, 흰 셔츠 깃 + 나비넥타이(머리색에 맞춤), 회색 조끼(금단추 3개), 검은 연미복(앞이 트이고 뒤에 꼬리 2개),
// 흰 장갑(살짝 먼지), 검은 바지(밑단에 먼지 얼룩), 반짝이는 검은 구두, 갈색 허리띠 + 오른쪽 엉덩이에 작은 등불. 곡괭이는 없다.
// 좌표는 광부 부품과 같다: 몸통 = 가슴 관절, 머리 = 목 관절, 팔 = 어깨, 다리 = 엉덩이, 꼬리 = 꼬리 관절 기준.
import * as THREE from 'three';
import { part, strip, onEllipsoid, V3, K_HAIR, K_TIE, K_LAMP } from './shape';
import { MC, BC } from './colors';
import { HC, HR, buildFace } from './head';
import { ZS, SR, PR } from './body';

const Sph = (r: number, w: number, h: number) => new THREE.SphereGeometry(r, w, h);
const Cyl = (a: number, b: number, h: number, n: number, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** 연미복: 몸통 반지름(위), 몸통 위·아래 높이, 어깨 덮개 높이, 앞 트임 반각(0 = 정면) */
const COAT_R = 0.0365, COAT_TOP = 0.085, COAT_BOT = 0.03, DOME_H = 0.0185, OPEN = 0.6;
const VEST_R = 0.0345, BELT_Y = 0.026, BELT_R = PR + 0.0014;
/** 등불 유리 가운데(가슴 관절 기준, 오른쪽 엉덩이 = -x). 밤 빛 번짐 스프라이트 자리 */
export const LANTERN = new THREE.Vector3(-0.0416, 0, 0.0143);
/** 꼬리 길이(꼬리 관절에서 무릎 뒤까지) */
const TAIL_LEN = 0.076;

/** 연미복 겉면 위의 점: 각도 a(0 = 앞, + 는 +x 쪽), 높이 y, 바깥으로 out */
function onCoat(a: number, y: number, out = 0): V3 {
  const r = (y > COAT_TOP
    ? COAT_R * Math.sqrt(Math.max(0, 1 - ((y - COAT_TOP) / DOME_H) ** 2))
    : COAT_R + ((COAT_TOP - y) / (COAT_TOP - COAT_BOT)) * 0.0013) + out;
  return [Math.sin(a) * r, y, Math.cos(a) * r * ZS];
}

/** 몸통(가슴 관절 기준): 셔츠·바지 허리는 광부와 같은 모양, 그 위에 조끼·연미복·깃·나비넥타이·허리띠·등불 */
export function buildButlerTorso() {
  const TW = Math.PI * 2 - OPEN * 2; // 연미복이 덮는 각도(앞 트임 뺀 나머지)
  const gs: THREE.BufferGeometry[] = [
    part(Cyl(SR + 0.001, SR - 0.002, 0.046, 12, true), BC.shirt, [0, 0.062, 0], [0, 0, 0], [1, 1, ZS]),
    part(new THREE.SphereGeometry(1, 12, 3, 0, Math.PI * 2, 0, Math.PI / 2), BC.shirt, [0, 0.085, 0], [0, 0, 0], [SR + 0.001, 0.017, (SR + 0.001) * ZS]),
    part(Cyl(PR - 0.002, PR + 0.002, 0.05, 12, true), BC.trousers, [0, 0.019, 0], [0, 0, 0], [1, 1, ZS]),
    part(new THREE.SphereGeometry(1, 12, 3, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), BC.trousers, [0, -0.006, 0], [0, 0, 0], [PR + 0.002, 0.01, (PR + 0.002) * ZS]),
    // 조끼(앞판만: 옆·뒤는 연미복이 가린다)
    part(new THREE.CylinderGeometry(VEST_R, VEST_R + 0.0007, 0.05, 6, 1, true, -0.8, 1.6), BC.vest, [0, 0.055, 0], [0, 0, 0], [1, 1, ZS]),
    // 연미복 몸판(앞이 트임) + 어깨 덮개(트임이 목까지 좁아져 V 모양 셔츠가 보인다)
    part(new THREE.CylinderGeometry(COAT_R, COAT_R + 0.0013, COAT_TOP - COAT_BOT, 12, 1, true, OPEN, TW), BC.coat, [0, (COAT_TOP + COAT_BOT) / 2, 0], [0, 0, 0], [1, 1, ZS]),
    part(new THREE.SphereGeometry(1, 12, 4, Math.PI / 2 + OPEN, TW, 0, Math.PI / 2), BC.coat, [0, COAT_TOP, 0], [0, 0, 0], [COAT_R, DOME_H, COAT_R * ZS]),
  ];
  // 옷깃(라펠): 트임 가장자리를 따라 두 토막
  for (const sx of [-1, 1]) {
    const a = onCoat(sx * 0.3, 0.097, 0.0012), b = onCoat(sx * 0.45, 0.086, 0.0012), c = onCoat(sx * OPEN, 0.052, 0.0012);
    gs.push(strip(a, b, 0.0072, 0.0024, BC.lapel, [sx * 0.4, 0.3, 1]));
    gs.push(strip(b, c, 0.0068, 0.0024, BC.lapel, [sx * 0.55, 0, 1]));
  }
  // 흰 셔츠 깃: 목둘레 + 앞 두 뾰족
  gs.push(part(Cyl(0.0168, 0.0188, 0.008, 10, true), BC.collar, [0, 0.099, 0.001], [0, 0, 0], [1, 1, 0.92]));
  for (const sx of [-1, 1]) {
    gs.push(part(new THREE.ConeGeometry(0.0072, 0.013, 3).scale(1, 1, 0.3), BC.collar, [sx * 0.0105, 0.095, 0.021], [0.45, 0, sx * 2.5]));
  }
  // 나비넥타이(흰색 자리 = 머리색에 맞춘 넥타이 색): 날개 두 개(끝이 가운데를 향한 납작한 뿔) + 매듭
  const BY = 0.0935, BZ = 0.0262;
  for (const sx of [-1, 1]) {
    gs.push(part(new THREE.ConeGeometry(0.0062, 0.0105, 4), MC.white, [sx * 0.0058, BY, BZ], [0, 0, sx * Math.PI / 2], [1, 1, 0.55], K_TIE));
  }
  gs.push(part(Sph(1, 5, 3), BC.hairShade, [0, BY, BZ + 0.0012], [0, 0, 0], [0.0028, 0.0032, 0.0022], K_TIE));
  // 조끼 금단추 3개
  for (const y of [0.069, 0.057, 0.045]) {
    const vz = (VEST_R + ((0.08 - y) / 0.05) * 0.0007) * ZS;
    gs.push(part(Sph(0.0026, 5, 3), BC.gold, [0, y, vz + 0.0006], [0, 0, 0], [1, 1, 0.6]));
  }
  // 갈색 허리띠 + 작은 금 버클
  gs.push(part(Cyl(BELT_R, BELT_R, 0.0085, 14, true), BC.belt, [0, BELT_Y, 0], [0, 0, 0], [1, 1, ZS]));
  gs.push(part(new THREE.BoxGeometry(0.008, 0.0075, 0.0018), BC.gold, [0, BELT_Y, BELT_R * ZS + 0.0008]));
  // 등불(오른쪽 엉덩이): 걸이 끈 + 뚜껑·손잡이 + 빛나는 유리 + 받침
  const L: V3 = [LANTERN.x, LANTERN.y, LANTERN.z];
  const ba = -1.2; // 허리띠에서 걸리는 각도
  gs.push(strip([Math.sin(ba) * BELT_R, BELT_Y - 0.0035, Math.cos(ba) * BELT_R * ZS], add(L, [0, 0.0135, 0]), 0.0022, 0.0012, BC.lanternMetal, [-1, 0, 0.4]));
  gs.push(part(new THREE.ConeGeometry(0.0068, 0.005, 6), BC.lanternMetal, add(L, [0, 0.008, 0])));
  gs.push(part(new THREE.TorusGeometry(0.003, 0.001, 3, 6, Math.PI), BC.lanternMetal, add(L, [0, 0.0105, 0]), [0, 0.6, 0]));
  gs.push(part(Cyl(0.0052, 0.0052, 0.011, 6), MC.lens, L, [0, 0, 0], [1, 1, 1], K_LAMP));
  gs.push(part(Cyl(0.0065, 0.0065, 0.0025, 6), BC.lanternMetal, add(L, [0, -0.00675, 0])));
  return gs;
}

/** 연미복 꼬리 두 개(꼬리 관절 기준, 엉덩이 뒤에서 무릎 뒤까지 늘어진 납작한 판) */
export function buildTails() {
  return [-1, 1].map((sx) => part(Cyl(1, 0.7, TAIL_LEN, 6), BC.coat, [sx * 0.0125, -TAIL_LEN / 2 + 0.003, -0.003], [0.12, 0, sx * 0.07], [0.0145, 1, 0.0032]));
}

/** 팔 하나(어깨 관절 기준): 연미복 소매 + 흰 셔츠 소맷부리 + 흰 장갑(손끝에 먼지 빛) */
export function buildButlerArm(hand: number) {
  return [
    part(Sph(0.0128, 7, 5), BC.coat, [0, -0.002, 0]),
    part(Cyl(0.0122, 0.0098, 0.058, 7, true), BC.coat, [0, -0.031, 0]),
    part(Cyl(0.0088, 0.0088, 0.005, 7), BC.shirt, [0, -0.0625, 0]),
    part(Cyl(0.0068, 0.0074, 0.008, 6, true), BC.glove, [0, -0.067, 0]),
    part(Sph(1, 7, 5), BC.glove, [0, hand + 0.002, 0.001], [0, 0, 0], [0.0088, 0.0118, 0.0058]),
    part(Sph(1, 5, 3), BC.gloveDust, [0, hand - 0.007, 0.001], [0, 0, 0], [0.0078, 0.0045, 0.0055]),
  ];
}

/** 다리 하나(엉덩이 관절 기준). sx = -1 / 1. 검은 바지(밑단 먼지 얼룩) + 반짝이는 검은 구두 */
export function buildButlerLeg(sx: number) {
  const gs: THREE.BufferGeometry[] = [
    part(Cyl(0.0182, 0.0198, 0.078, 8, true), BC.trousers, [0, -0.034, 0]),
    part(Cyl(0.0135, 0.0152, 0.018, 8), BC.shoe, [0, -0.08, -0.002]),
    part(Sph(1, 7, 5), BC.shoe, [0, -0.084, 0.009], [0, 0, 0], [0.0152, 0.0105, 0.021]), // 구두 앞코
    part(Cyl(1, 1, 0.004, 10), BC.sole, [0, -0.093, 0.0055], [0, 0, 0], [0.0165, 1, 0.026]), // 밑창
  ];
  // 앞코 위 반짝임
  const n = new THREE.Vector3(0, 0.55 / 0.0105, 0.835 / 0.021).normalize();
  const sp: V3 = [0, -0.084 + 0.0105 * 0.55 + n.y * 0.0005, 0.009 + 0.021 * 0.835 + n.z * 0.0005];
  gs.push(part(new THREE.CircleGeometry(1, 6), BC.shoeShine, sp, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n), [0.0045, 0.0028, 1]));
  // 밑단 근처 먼지 얼룩(바깥 앞·안쪽 앞)
  const r = 0.0203;
  for (const [a, y, w, h] of [[sx * 0.6, -0.063, 0.0065, 0.0042], [-sx * 0.3, -0.068, 0.005, 0.0032]]) {
    gs.push(part(new THREE.CircleGeometry(1, 5), BC.trouserDust, [Math.sin(a) * r, y, Math.cos(a) * r], [0, a, 0], [w, h, 1]));
  }
  return gs;
}

/** 앞머리 덩어리: 얼굴 위 (x, y), 가로·세로 반지름, 기울기(- 면 +x 끝이 내려간다 = 가르마 반대쪽으로 쓸어 넘김) */
const FRINGE: [number, number, number, number, number][] = [
  [0.012, 0.03, 0.034, 0.016, -0.35],
  [0.042, 0.016, 0.022, 0.018, -0.75],
  [-0.022, 0.036, 0.026, 0.013, -0.15],
];

/** 집사 머리(목 관절 기준): 광부와 같은 얼굴 + 벌린 웃는 입 + 모자 없는 풍성한 옆 가르마 웨이브 머리 */
export function buildButlerHead() {
  const gs = buildFace();
  // 작게 벌린 웃는 입(아래 반원) + 혀
  const m = onEllipsoid(HC, HR, 0, -0.042, 0.0005);
  gs.push(part(new THREE.CircleGeometry(1, 8, Math.PI, Math.PI), MC.mouth, m.p, m.q, [0.0056, 0.0044, 1]));
  const tg = onEllipsoid(HC, HR, 0, -0.0448, 0.0009);
  gs.push(part(new THREE.CircleGeometry(1, 6, Math.PI, Math.PI), BC.tongue, tg.p, tg.q, [0.003, 0.0016, 1]));

  // ── 머리카락(흰색 자리 = 사람마다 고른 머리색) ──
  // 큰 덩어리: 위·뒤로 치우친 타원체라 이마 윗부분에서 얼굴과 만나 머리선이 생긴다
  gs.push(part(Sph(1, 12, 8), MC.white, add(HC, [0, 0.016, -0.012]), [0, 0, 0], [0.077, 0.066, 0.072], K_HAIR));
  // 둥근 뒷머리(짧고 단정한 목덜미: 셔츠 깃 바로 위에서 끝난다)
  gs.push(part(Sph(1, 10, 6), BC.hairShade, add(HC, [0, -0.014, -0.024]), [0, 0, 0], [0.064, 0.05, 0.052], K_HAIR));
  // 윗머리 웨이브 두 덩어리: 쓸어 넘긴 쪽(+x)이 크고, 가르마 쪽(-x)이 작다. 사이 골이 가르마
  gs.push(part(Sph(1, 8, 5), MC.white, add(HC, [0.016, 0.052, 0.006]), [-0.15, 0, -0.22], [0.05, 0.03, 0.054], K_HAIR));
  gs.push(part(Sph(1, 8, 5), BC.hairShade, add(HC, [-0.042, 0.04, 0]), [-0.1, 0, 0.35], [0.034, 0.03, 0.05], K_HAIR));
  // 앞머리: 이마 윗부분을 덮고 한쪽으로 흐른다
  const Z = new THREE.Vector3(0, 0, 1);
  for (const [x, y, sa, sb, tilt] of FRINGE) {
    const f = onEllipsoid(HC, HR, x, y, 0.004);
    gs.push(part(Sph(1, 7, 4), MC.white, f.p, f.q.multiply(new THREE.Quaternion().setFromAxisAngle(Z, tilt)), [sa, sb, 0.008], K_HAIR));
  }
  // 옆머리: 귀 윗부분을 덮는다
  for (const sx of [-1, 1]) {
    gs.push(part(Sph(1, 6, 4), BC.hairShade, add(HC, [sx * 0.068, -0.002, -0.006]), [0, 0, sx * 0.15], [0.017, 0.022, 0.03], K_HAIR));
  }
  return gs;
}

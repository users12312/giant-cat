// 광부 몸: 베이지 셔츠 + 파란 멜빵바지(가슴판·주머니·멜빵·금단추·허리띠) + 엉덩이 천가방, 팔·다리(접은 소매·접은 바짓단·덧댄 천·갈색 부츠), 곡괭이.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { part, strip, V3, K_PICK } from './shape';
import { MC } from './colors';

const Sph = (r: number, w: number, h: number) => new THREE.SphereGeometry(r, w, h);
const Cyl = (a: number, b: number, h: number, n: number, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
const RBox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 1, r);
/** 몸통 단면은 앞뒤로 납작(ZS). 셔츠 반지름 SR, 바지 허리 반지름 PR — 몸통 관절(엉덩이 높이) 기준. 집사 옷도 같은 몸을 쓴다 */
export const ZS = 0.8, SR = 0.032, PR = 0.035;
const BIB_R = SR + 0.0022, BIB_TOP = 0.088, BELT_Y = 0.028;
/** 가슴판 앞면 위의 점(x, y)과 바깥을 보는 회전 */
function onBib(x: number, y: number, out = 0.0012) {
  const a = Math.asin(Math.min(1, x / BIB_R));
  const p: V3 = [Math.sin(a) * (BIB_R + out), y, Math.cos(a) * (BIB_R + out) * ZS];
  return { p, r: [0, a * 0.8, 0] as V3 };
}

/** 몸통(가슴 관절 기준) */
export function buildTorso() {
  const gs: THREE.BufferGeometry[] = [
    // 셔츠(어깨는 둥글게) + 바지 허리·엉덩이(아래는 둥글게)
    part(Cyl(SR + 0.001, SR - 0.002, 0.046, 12, true), MC.shirt, [0, 0.062, 0], [0, 0, 0], [1, 1, ZS]),
    part(new THREE.SphereGeometry(1, 12, 3, 0, Math.PI * 2, 0, Math.PI / 2), MC.shirt, [0, 0.085, 0], [0, 0, 0], [SR + 0.001, 0.017, (SR + 0.001) * ZS]),
    part(Cyl(PR - 0.002, PR + 0.002, 0.05, 12, true), MC.denim, [0, 0.019, 0], [0, 0, 0], [1, 1, ZS]),
    part(new THREE.SphereGeometry(1, 12, 3, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), MC.denim, [0, -0.006, 0], [0, 0, 0], [PR + 0.002, 0.01, (PR + 0.002) * ZS]),
    // 가슴판(앞)·등판(뒤)
    part(new THREE.CylinderGeometry(BIB_R, BIB_R + 0.001, BIB_TOP - 0.035, 6, 1, true, -0.58, 1.16), MC.denim, [0, (BIB_TOP + 0.035) / 2, 0], [0, 0, 0], [1, 1, ZS]),
    part(new THREE.CylinderGeometry(BIB_R, BIB_R + 0.001, 0.034, 5, 1, true, Math.PI - 0.55, 1.1), MC.denim, [0, 0.053, 0], [0, 0, 0], [1, 1, ZS]),
  ];
  // 셔츠 깃(목 앞 두 뾰족)
  for (const sx of [-1, 1]) {
    gs.push(part(new THREE.ConeGeometry(0.0078, 0.014, 3).scale(1, 1, 0.3), MC.shirtLight, [sx * 0.008, 0.096, 0.016], [0.45, 0, sx * 2.5]));
  }
  // 가슴 주머니
  const pk = onBib(0, 0.058);
  gs.push(part(new THREE.BoxGeometry(0.021, 0.017, 0.0025), MC.denimDeep, pk.p, pk.r));
  // 멜빵 + 금단추
  for (const sx of [-1, 1]) {
    const f = onBib(sx * 0.0165, BIB_TOP - 0.003);
    const top: V3 = [sx * 0.021, 0.1, -0.002];
    const bk: V3 = [sx * 0.01, 0.07, -SR * ZS - 0.003];
    gs.push(strip(f.p, top, 0.0085, 0.003, MC.denim, [sx * 0.2, 0.3, 1]));
    gs.push(strip(top, bk, 0.0085, 0.003, MC.denim, [sx * 0.2, 0.3, -1]));
    gs.push(part(Sph(0.0042, 5, 3), MC.gold, f.p, f.r, [1, 1, 0.6]));
  }
  // 허리띠 + 버클
  gs.push(part(Cyl(PR + 0.0012, PR + 0.0012, 0.009, 14, true), MC.belt, [0, BELT_Y, 0], [0, 0, 0], [1, 1, ZS]));
  const bz = (PR + 0.0012) * ZS + 0.0008;
  gs.push(part(new THREE.BoxGeometry(0.012, 0.0105, 0.002), MC.buckle, [0, BELT_Y, bz]));
  gs.push(part(new THREE.BoxGeometry(0.007, 0.005, 0.002), MC.belt, [0.0005, BELT_Y, bz + 0.0008]));
  // 엉덩이 천가방(오른쪽 = -x, 참고그림 정면에서 화면 왼쪽): 허리띠에 걸린 둥근 상자 + 덮개
  const pq: V3 = [0, -0.95, 0.06];
  gs.push(part(RBox(0.029, 0.035, 0.016, 0.005), MC.pouch, [-0.046, 0.006, 0.006], pq));
  gs.push(part(new THREE.BoxGeometry(0.03, 0.013, 0.0175), MC.pouchDeep, [-0.0465, 0.0175, 0.0062], pq));
  gs.push(part(new THREE.BoxGeometry(0.007, 0.014, 0.004), MC.belt, [-0.0385, BELT_Y - 0.003, 0.014], pq)); // 걸이 끈
  return gs;
}

/** 다리 하나(엉덩이 관절 기준). sx = -1 / 1 */
export function buildLeg(sx: number) {
  const gs: THREE.BufferGeometry[] = [
    part(Cyl(0.0182, 0.019, 0.05, 8, true), MC.denim, [0, -0.018, 0]),
    part(Cyl(0.0214, 0.0208, 0.015, 9), MC.denimLight, [0, -0.047, 0]), // 접은 바짓단
    part(Cyl(0.0088, 0.0098, 0.014, 6, true), MC.sock, [0, -0.059, 0]),
    part(Cyl(0.0145, 0.0162, 0.022, 8), MC.boot, [0, -0.071, -0.002]),
    part(Sph(1, 7, 5), MC.boot, [0, -0.081, 0.009], [0, 0, 0], [0.0165, 0.013, 0.0225]), // 부츠 앞코
    part(new THREE.BoxGeometry(0.009, 0.0025, 0.012), MC.bootDeep, [0, -0.07, 0.014], [0.5, 0, 0]), // 끈 자리
    part(Cyl(1, 1, 0.0075, 10), MC.sole, [0, -0.0912, 0.0055], [0, 0, 0], [0.018, 1, 0.027]), // 두꺼운 밑창
  ];
  // 덧댄 갈색 천(두 다리 모두 바깥 앞쪽)
  const a = sx < 0 ? -0.45 : 0.9, r = 0.0192;
  gs.push(part(new THREE.BoxGeometry(0.016, 0.017, 0.002), MC.patch, [Math.sin(a) * r, -0.024, Math.cos(a) * r], [0.03, a, sx * 0.12]));
  return gs;
}

/** 팔 하나(어깨 관절 기준, 아래로 늘어뜨린 자세). 조금 가는 팔 */
export function buildArm(hand: number) {
  return [
    part(Sph(0.0122, 7, 5), MC.shirt, [0, -0.002, 0]),
    part(Cyl(0.0118, 0.011, 0.022, 7, true), MC.shirt, [0, -0.013, 0]),
    part(Cyl(0.0126, 0.0124, 0.008, 7), MC.shirtLight, [0, -0.027, 0]), // 접은 소매
    part(Cyl(0.0058, 0.0052, 0.042, 6, true), MC.skin, [0, -0.05, 0]),
    part(Sph(1, 7, 5), MC.skin, [0, hand + 0.002, 0.001], [0, 0, 0], [0.0082, 0.0112, 0.005]),
  ];
}

/** 곡괭이: 손(원점)에서 자루가 -y 로 뻗고 끝에 초승달 머리(날은 ±z) */
export function buildPick() {
  const R = 0.064, half = 0.8, hy = -0.12;
  const head = new THREE.TorusGeometry(R, 0.0078, 4, 8, half * 2).rotateZ(-Math.PI / 2 - half).translate(0, R, 0).rotateY(Math.PI / 2);
  const gs = [
    part(Cyl(0.0068, 0.0078, 0.165, 6), MC.wood, [0, -0.045, 0]),
    part(head, MC.white, [0, hy, 0], [0, 0, 0], [1.25, 1, 1], K_PICK), // 흰색 × 등급 색(기본은 쇠색)
    part(new THREE.BoxGeometry(0.02, 0.022, 0.022), MC.metalDark, [0, hy + 0.004, 0]),
  ];
  for (const s of [-1, 1]) {
    const a = -Math.PI / 2 + s * half; // 날 끝 각도
    const tip = new THREE.Vector3(0, R + R * Math.sin(a), R * Math.cos(a) * -1);
    const tan = new THREE.Vector3(0, Math.cos(a) * s, Math.sin(a) * s).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
    gs.push(part(new THREE.ConeGeometry(0.0078, 0.022, 4), MC.white, [0, hy + tip.y + tan.y * 0.01, tip.z + tan.z * 0.01], q, [1.25, 1, 1], K_PICK));
  }
  return gs;
}

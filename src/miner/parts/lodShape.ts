// 광부 멀리서 보이는 단순 도형(뼈 없음): 같은 비율·색, 부위 번호(aPart)만 붙여 두고 셰이더가 다리·팔·곡괭이를 흔든다.
// 중간(약 500 삼각형): 모자·얼굴·몸·팔다리·곡괭이 / 멀리(약 150): 머리·모자·몸·다리 덩어리.
// 좌표는 kit.ts 의 묶을 때 자세(광부 키 0.35, 발바닥 y=0, 앞 +z)와 같다.
import * as THREE from 'three';
import { part, facet, merge, V3, K_HAT, K_PICK, K_LAMP } from './shape';
import { MC } from './colors';
import { J, bindPos, B } from './kit';
import { HC, HR, HAT_C, HAT_R } from './head';
import { ZS, SR, PR } from './body';

/** 부위 번호: 0 몸 · 1·2 다리 · 3 빈손 팔 · 4 곡괭이 팔 · 5 곡괭이 */
export const PT = { body: 0, leg0: 1, leg1: 2, arm0: 3, arm1: 4, pick: 5 } as const;

const Cyl = (a: number, b: number, h: number, n: number, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
const Sph = (w: number, h: number) => new THREE.SphereGeometry(1, w, h);

/** 도형들을 합치고 부위 번호를 붙인다 */
function tag(gs: THREE.BufferGeometry[], id: number) {
  const g = merge(gs);
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(id), 1));
  return g;
}

/** 모자·머리(위치는 목 관절 기준을 몸 기준으로 옮김). 중간용은 눈·코·앞머리까지 */
function head(detail: boolean) {
  const P = bindPos()[B.head], at = (p: V3): V3 => [p[0] + P.x, p[1] + P.y, p[2] + P.z];
  const tilt: V3 = [-0.06, 0, 0];
  const gs = [
    part(Sph(detail ? 8 : 7, detail ? 6 : 5), MC.skin, at(HC), [0, 0, 0], HR),
    part(facet(new THREE.SphereGeometry(HAT_R, detail ? 8 : 7, 3, 0, Math.PI * 2, 0, Math.PI / 2)), MC.white, at(HAT_C), tilt, [1, 1, 1.05], K_HAT),
    part(Cyl(0.093, 0.096, 0.0075, detail ? 10 : 7), MC.white, at([HAT_C[0], HAT_C[1] - 0.002, HAT_C[2] + 0.003]), tilt, [1, 1, 1.07], K_HAT),
  ];
  if (detail) {
    gs.push(part(Cyl(HAT_R * 1.015, HAT_R * 1.04, 0.017, 10, true), MC.band, at([HAT_C[0], HAT_C[1] + 0.013, HAT_C[2]]), tilt, [1, 1, 1.05]));
    gs.push(part(Sph(6, 3), MC.hair, at([HC[0], HC[1] - 0.008, HC[2] - 0.02]), [0, 0, 0], [0.062, 0.056, 0.05]));
    gs.push(part(Cyl(0.0235, 0.025, 0.016, 6), MC.lens, at([0, HAT_C[1] + 0.017, HAT_C[2] + HAT_R + 0.002]), [1.45, 0, 0], [1, 1, 1], K_LAMP));
    for (const sx of [-1, 1]) gs.push(part(Sph(4, 3), MC.eye, at([sx * 0.028, HC[1] - 0.024, HC[2] + 0.06]), [0, 0, 0], [0.0078, 0.0108, 0.004]));
  }
  return gs;
}

/** 중간 거리 광부(약 500 삼각형) */
export function buildMinerMid() {
  const P = bindPos(), hip = J.hipY, sh = P[B.arm0];
  const out: THREE.BufferGeometry[] = [];
  // 몸: 셔츠 + 바지 + 가슴판 + 허리띠 + 가방
  out.push(tag([
    part(Cyl(SR + 0.001, SR - 0.002, 0.046, 6), MC.shirt, [0, hip + 0.062, 0], [0, 0, 0], [1, 1, ZS]),
    part(Cyl(PR - 0.002, PR + 0.002, 0.05, 6), MC.denim, [0, hip + 0.019, 0], [0, 0, 0], [1, 1, ZS]),
    part(new THREE.CylinderGeometry(SR + 0.0022, SR + 0.0032, 0.053, 4, 1, true, -0.58, 1.16), MC.denim, [0, hip + 0.0615, 0], [0, 0, 0], [1, 1, ZS]),
    part(Cyl(PR + 0.0012, PR + 0.0012, 0.009, 6, true), MC.belt, [0, hip + 0.028, 0], [0, 0, 0], [1, 1, ZS]),
    part(new THREE.BoxGeometry(0.029, 0.04, 0.016), MC.pouch, [-0.046, hip + 0.008, 0.006], [0, 0, 0]),
    ...head(true),
  ], PT.body));
  for (const [i, sx] of [[PT.leg0, -1], [PT.leg1, 1]] as const) {
    out.push(tag([
      part(Cyl(0.0195, 0.0205, 0.052, 5, true), MC.denim, [sx * J.legX, hip - 0.02, 0]),
      part(Cyl(0.0148, 0.0162, 0.04, 5), MC.boot, [sx * J.legX, 0.03, -0.002]),
    ], i));
  }
  for (const [i, sx] of [[PT.arm0, 1], [PT.arm1, -1]] as const) {
    const x = sx * J.shoulder.x, y = sh.y;
    out.push(tag([
      part(Cyl(0.0122, 0.0112, 0.034, 5, true), MC.shirt, [x, y - 0.019, 0]),
      part(Cyl(0.0058, 0.0052, 0.042, 4, true), MC.skin, [x, y - 0.05, 0]),
      part(Sph(4, 3), MC.skin, [x, y + J.hand + 0.002, 0.001], [0, 0, 0], [0.0082, 0.0112, 0.005]),
    ], i));
  }
  // 곡괭이(손 자리 기준 → 몸 기준으로 옮김)
  const g = P[B.grip], R = 0.064, half = 0.8, hy = -0.12;
  const pickHead = new THREE.TorusGeometry(R, 0.0078, 3, 5, half * 2).rotateZ(-Math.PI / 2 - half).translate(0, R, 0).rotateY(Math.PI / 2);
  out.push(tag([
    part(Cyl(0.0072, 0.0078, 0.165, 4), MC.wood, [g.x, g.y - 0.045, g.z]),
    part(pickHead, MC.white, [g.x, g.y + hy, g.z], [0, 0, 0], [1.25, 1, 1], K_PICK),
  ], PT.pick));
  return merge(out);
}

/** 먼 거리 광부(약 150 삼각형): 머리·모자·몸·다리 두 개만 */
export function buildMinerFar() {
  const hip = J.hipY, out: THREE.BufferGeometry[] = [];
  out.push(tag([
    part(Cyl(0.034, 0.036, 0.1, 6), MC.shirt, [0, hip + 0.04, 0], [0, 0, 0], [1, 1, ZS]),
    part(Cyl(0.0355, 0.037, 0.05, 6), MC.denim, [0, hip + 0.005, 0], [0, 0, 0], [1, 1, ZS]),
    ...head(false),
  ], PT.body));
  for (const [i, sx] of [[PT.leg0, -1], [PT.leg1, 1]] as const) {
    out.push(tag([part(Cyl(0.0185, 0.0165, 0.095, 5), MC.boot, [sx * J.legX, 0.0475, 0])], i));
  }
  return merge(out);
}

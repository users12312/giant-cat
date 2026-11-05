// 광부 머리: 큰 둥근 얼굴 + 짧은 머리(앞머리·옆머리) + 귀 + 노란 안전모(밴드·랜턴). 좌표는 목 관절 기준.
// 얼굴(buildFace)은 집사 옷 머리와 함께 쓴다. 머리카락은 흰색으로 칠하고 사람마다 고른 머리색을 곱한다(K_HAIR).
import * as THREE from 'three';
import { part, facet, onEllipsoid, V3, K_HAT, K_LAMP, K_HAIR } from './shape';
import { MC } from './colors';

/** 머리(피부) 타원체 중심·반지름, 모자 돔 중심·반지름 (목 관절 기준) */
export const HC: V3 = [0, 0.07, 0];
export const HR: V3 = [0.071, 0.062, 0.062];
export const HAT_C: V3 = [0, 0.083, -0.003];
export const HAT_R = 0.082;
const HAT_TILT = -0.06; // 모자를 살짝 뒤로 젖혀 쓴다(앞챙이 올라감)
/** 랜턴: 모자 밴드 위 앞쪽(올려다보는 각도 a) */
const LAMP_A = 0.2;
const LAMP_DIR = new THREE.Vector3(0, Math.sin(0.12), Math.cos(0.12));
const LAMP_AT = new THREE.Vector3(HAT_C[0], HAT_C[1] + Math.sin(LAMP_A) * HAT_R, HAT_C[2] + Math.cos(LAMP_A) * HAT_R + 0.002);
/** 랜턴 유리 위치(빛 번짐 스프라이트 자리) */
export const LAMP_LENS = LAMP_AT.clone().addScaledVector(LAMP_DIR, 0.012);

const Sph = (r: number, w: number, h: number) => new THREE.SphereGeometry(r, w, h);
const Q = (v: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** 머리카락 한 가닥(납작한 뿔): 뿌리 p 에서 dir 쪽으로 */
function tuft(p: V3, dir: V3, len: number, w: number, flat = 0.45) {
  const d = new THREE.Vector3(...dir).normalize();
  const g = new THREE.ConeGeometry(w, len, 4, 1).rotateY(Math.PI / 4).scale(1, 1, flat).rotateX(Math.PI); // 끝이 -y
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d);
  // 앞뒤 납작한 면이 머리 표면을 보게: 머리 중심에서 바깥 방향 기준으로 돌림
  const out = new THREE.Vector3(p[0] - HC[0], 0, p[2] - HC[2]).normalize();
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q).projectOnPlane(d).normalize();
  const twist = new THREE.Quaternion().setFromUnitVectors(fwd, out.projectOnPlane(d).normalize());
  return part(g, MC.white, add(p, [d.x * len * 0.5, d.y * len * 0.5, d.z * len * 0.5]), twist.multiply(q), [1, 1, 1], K_HAIR);
}

/** 얼굴(광부·집사 공용): 얼굴·머리 피부, 목, 귀, 볼터치, 코. 입·머리카락·모자는 옷마다 따로 */
export function buildFace() {
  const gs: THREE.BufferGeometry[] = [];
  gs.push(part(Sph(1, 13, 9), MC.skin, HC, [0, 0, 0], HR)); // 얼굴·머리
  gs.push(part(new THREE.CylinderGeometry(0.014, 0.016, 0.03, 6, 1, true), MC.skin, [0, 0.008, 0])); // 목
  for (const sx of [-1, 1]) {
    gs.push(part(Sph(1, 6, 4), MC.skin, add(HC, [sx * 0.069, -0.022, -0.004]), [0, sx * 0.4, 0], [0.009, 0.016, 0.0125])); // 귀
    gs.push(part(new THREE.CircleGeometry(1, 6), MC.skinDeep, add(HC, [sx * 0.0765, -0.022, -0.0005]), [0, sx * 1.15, 0], [0.0055, 0.0095, 1])); // 귓속
    const b = onEllipsoid(HC, HR, sx * 0.044, -0.034, 0.0006);
    gs.push(part(new THREE.CircleGeometry(0.0115, 9), MC.blush, b.p, b.q, [1.3, 0.75, 1])); // 볼터치
  }
  const n = onEllipsoid(HC, HR, 0, -0.028, 0.0004);
  gs.push(part(Sph(0.0042, 5, 3), MC.nose, n.p, n.q, [1.1, 0.85, 0.7])); // 코
  return gs;
}

export function buildHead() {
  const gs = buildFace();
  const m = onEllipsoid(HC, HR, 0, -0.045, 0.0002);
  gs.push(part(new THREE.CircleGeometry(1, 6), MC.mouth, m.p, m.q, [0.0038, 0.0016, 1])); // 입

  // ── 머리카락: 모자 아래 덮개 + 뒷머리 + 앞머리·옆머리 가닥 ──
  gs.push(part(Sph(1, 10, 5), MC.white, add(HC, [0, 0.006, -0.004]), [0, 0, 0], [HR[0] * 1.04, HR[1] * 1.0, HR[2] * 1.05], K_HAIR)); // 윗머리(모자 속)
  gs.push(part(Sph(1, 8, 5), MC.white, add(HC, [0, -0.008, -0.02]), [0, 0, 0], [0.062, 0.056, 0.05], K_HAIR)); // 뒷머리(목덜미까지)
  // 앞머리: 이마를 가로질러 아래로 뻗는 짧은 뾰족 가닥(사이로 이마가 보인다)
  const fr: [number, number, number][] = [[-0.052, 0.021, 0.012], [-0.034, 0.02, 0.012], [-0.015, 0.018, 0.011], [0.004, 0.02, 0.012], [0.024, 0.017, 0.011], [0.042, 0.021, 0.012]];
  fr.forEach(([x, len, w], i) => {
    const s = onEllipsoid(HC, HR, x, 0.016, 0.0015);
    gs.push(tuft(s.p, [x * 2.2 + (i % 2 ? 0.12 : -0.08), -1, 0.25], len, w, 0.35));
  });
  // 옆머리(귀 위) · 뒤 가닥
  for (const sx of [-1, 1]) {
    for (const [z, len, w] of [[0.028, 0.02, 0.011], [0.01, 0.022, 0.012], [-0.012, 0.018, 0.012]] as const) {
      gs.push(tuft(add(HC, [sx * 0.064, 0.012, z]), [sx * 0.3, -1, z * 3], len, w));
    }
  }
  for (const x of [-0.042, -0.014, 0.014, 0.042]) gs.push(tuft(add(HC, [x, -0.03, -0.052]), [x * 3, -1, -0.5], 0.02, 0.016));

  // ── 모자 밴드(진회색)와 랜턴 몸통: 모자 색과 상관없이 늘 같은 색 ──
  const tilt: V3 = [HAT_TILT, 0, 0];
  gs.push(part(new THREE.CylinderGeometry(HAT_R * 1.015, HAT_R * 1.04, 0.017, 16, 1, true), MC.band, add(HAT_C, [0, 0.013, 0]), tilt, [1, 1, 1.05]));
  const q = Q(LAMP_DIR);
  gs.push(part(new THREE.CylinderGeometry(0.0235, 0.025, 0.014, 10), MC.band, [LAMP_AT.x, LAMP_AT.y, LAMP_AT.z], q));
  gs.push(part(new THREE.TorusGeometry(0.0205, 0.005, 3, 10).rotateX(Math.PI / 2), MC.lampRim, LAMP_AT.clone().addScaledVector(LAMP_DIR, 0.0075).toArray() as V3, q));
  gs.push(part(new THREE.SphereGeometry(0.0175, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2), MC.lens, LAMP_AT.clone().addScaledVector(LAMP_DIR, 0.0062).toArray() as V3, q, [1, 0.42, 1], K_LAMP)); // 유리(빛남)

  // ── 모자(노랑 자리: 사람마다 색이 바뀐다): 각진 반구 + 꼭대기 줄 + 평평한 챙 ──
  gs.push(part(facet(new THREE.SphereGeometry(HAT_R, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2)), MC.white, HAT_C, tilt, [1, 1.0, 1.05], K_HAT));
  const ridge = new THREE.TorusGeometry(HAT_R, 0.0035, 3, 8, Math.PI * 0.6).rotateZ(Math.PI * 0.3).rotateY(Math.PI / 2);
  gs.push(part(facet(ridge), MC.white, HAT_C, tilt, [3.4, 1.03, 1.065], K_HAT));
  gs.push(part(new THREE.CylinderGeometry(0.093, 0.096, 0.0075, 14), MC.white, add(HAT_C, [0, -0.002, 0.003]), tilt, [1, 1, 1.07], K_HAT));
  return gs;
}

/** 눈(깜빡이려고 따로 뼈에 묶는다). 좌표는 눈 뼈 기준(눈 높이가 원점) */
export function buildEyes(eyeY: number) {
  const gs: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    const e = onEllipsoid(HC, HR, sx * 0.028, eyeY - HC[1], -0.001);
    gs.push(part(Sph(1, 6, 4), MC.eye, [e.p[0], e.p[1] - eyeY, e.p[2]], e.q, [0.0078, 0.0108, 0.0034]));
    const h = onEllipsoid(HC, HR, sx * 0.028 + 0.0028, eyeY - HC[1] + 0.004, 0.0024);
    gs.push(part(new THREE.CircleGeometry(0.0024, 6), MC.white, [h.p[0], h.p[1] - eyeY, h.p[2]], h.q));
  }
  return gs;
}

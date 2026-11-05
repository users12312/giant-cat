// 둥근 행성 위 위치·방향 계산 도우미. 모든 모듈이 같이 쓴다.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';

export const R = RULES.planet.radius;
const _q = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);

/** 단위 방향(dir) → 행성 표면 위 점(높이 h만큼 띄움) */
export function surfacePoint(dir: THREE.Vector3, h = 0, out = new THREE.Vector3()) {
  return out.copy(dir).normalize().multiplyScalar(R + h);
}

/** 위도·경도(도) → 단위 방향. 위도 90 = 북극(+Y, 고양이 공원 자리) */
export function dirFromLatLon(latDeg: number, lonDeg: number, out = new THREE.Vector3()) {
  const lat = THREE.MathUtils.degToRad(latDeg);
  const lon = THREE.MathUtils.degToRad(lonDeg);
  return out.set(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));
}

/** 물체를 표면에 세우기: 위쪽 = 표면 바깥, 앞쪽 = forward 쪽으로 최대한 */
export function placeOnSurface(obj: THREE.Object3D, dir: THREE.Vector3, h = 0, forward?: THREE.Vector3) {
  const n = dir.clone().normalize();
  surfacePoint(n, h, obj.position);
  _q.setFromUnitVectors(_up, n);
  obj.quaternion.copy(_q);
  if (forward) {
    const f = forward.clone().addScaledVector(n, -forward.dot(n));
    if (f.lengthSq() > 1e-8) {
      f.normalize();
      const localZ = new THREE.Vector3(0, 0, 1).applyQuaternion(_q);
      const angle = Math.atan2(localZ.clone().cross(f).dot(n), localZ.dot(f));
      obj.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(n, angle));
    }
  }
  return obj;
}

/** 두 방향 사이 대원(가장 짧은 길) 위 보간 */
export function slerpDir(a: THREE.Vector3, b: THREE.Vector3, t: number, out = new THREE.Vector3()) {
  const an = a.clone().normalize(), bn = b.clone().normalize();
  const d = THREE.MathUtils.clamp(an.dot(bn), -1, 1);
  const w = Math.acos(d);
  if (w < 1e-5) return out.copy(bn);
  const s = Math.sin(w);
  return out.copy(an).multiplyScalar(Math.sin((1 - t) * w) / s).addScaledVector(bn, Math.sin(t * w) / s);
}

/** 표면 위 두 방향 사이 거리(호 길이) */
export function arcDistance(a: THREE.Vector3, b: THREE.Vector3) {
  return R * Math.acos(THREE.MathUtils.clamp(a.clone().normalize().dot(b.clone().normalize()), -1, 1));
}

/** 장소 배치(모든 모듈 공통). 고양이 공원 = 북극 */
export const PLACES = {
  catPark: dirFromLatLon(90, 0),
  mine: dirFromLatLon(52, -40), // 광산 절벽
  shop: dirFromLatLon(52, 40), // 교환소
  spawn: dirFromLatLon(55, -25), // 처음 나타나는 곳(광산 옆)
};

/** 방향(dir)에서 접선 방향(tangent, 단위)으로 dist 만큼 대원을 따라 이동 */
export function moveAlong(dir: THREE.Vector3, tangent: THREE.Vector3, dist: number, out = dir) {
  const a = dist / R, c = Math.cos(a), s = Math.sin(a);
  return out.set(dir.x * c + tangent.x * s, dir.y * c + tangent.y * s, dir.z * c + tangent.z * s).normalize();
}

/** v 를 표면(법선 n)에 붙여 단위 길이로. 거의 0 이면 false */
export function flatten(v: THREE.Vector3, n: THREE.Vector3) {
  v.addScaledVector(n, -v.dot(n));
  if (v.lengthSq() < 1e-10) return false;
  v.normalize();
  return true;
}

// 거실 꿈 카메라(endDream 이 씀, 3차 11-27 · 4차 구도): 컷 1 = 고양이 옆 조금 위 · 컷 2 = 머리 쪽 3/4 가까이 내려다봄 · 컷 3 = 서서 내려다본 넓은 컷.
//  가로 화면(pc)·세로 화면(tall) 숫자 따로 = shared/rules/marketEnding.ts dream.cams.
//  컷 1·3 = 고양이 자리에서 pos·look, 시야 = 보는 점 거리에서 가로 span m 를 담게.
//  컷 2 = 고양이 가운데에서 dist m · 얼굴 높이 + up m · 머리 쪽에서 yaw 도(아빠에서 먼 쪽) · 시야 = 고양이 점들을 비춰 몸이 화면 가로 frac 이 되게(가운데로 맞춤).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import type { CatShape } from './endBlanket';

const CM = RULES.marketEnding.dream.cams, D2R = Math.PI / 180;
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const UP = new THREE.Vector3(0, 1, 0);
const PUSH = [CM.cut1.push, CM.cut2.push, CM.cut3.push];
interface Shot { pos: THREE.Vector3; look: THREE.Vector3; fov: number }
interface Fixed { pos: readonly number[]; look: readonly number[]; span: number }
interface Close { dist: number; up: number; yaw: number; frac: number; lift: number }

/** spot = 고양이 자리(D.cat) · dadTo = 아빠가 쭈그리는 자리(x, z) · seat = 소파 면 높이 */
export function createDreamCam(cam: THREE.PerspectiveCamera, shape: CatShape, spot: THREE.Vector3, dadTo: readonly number[], seat: number) {
  const pts = shape.pts, np = pts.length / 3;
  const f = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3(), d = new THREE.Vector3(), pv = new THREE.Vector3();
  /** pos 에서 look 을 볼 때 고양이 점들의 화면 탄젠트 범위(r·u 도 이 방향으로 맞춰 둠) */
  function spread(pos: THREE.Vector3, look: THREE.Vector3) {
    f.subVectors(look, pos).normalize(); r.crossVectors(f, UP).normalize(); u.crossVectors(r, f);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let p = 0; p < np; p++) {
      d.set(pts[p * 3], pts[p * 3 + 1], pts[p * 3 + 2]).sub(pos);
      const z = d.dot(f);
      if (z < 0.01) continue;
      const x = d.dot(r) / z, y = d.dot(u) / z;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    if (x0 > x1) { x0 = -0.1; x1 = 0.1; y0 = -0.1; y1 = 0.1; }
    return { x0, x1, y0, y1 };
  }
  /** 가로 반 시야 탄젠트 → 세로 시야(도) */
  const vfov = (tanH: number, aspect: number) => THREE.MathUtils.clamp(2 * Math.atan(tanH / aspect) / D2R, 14, 76);
  function fixed(p: Fixed, aspect: number): Shot {
    const pos = new THREE.Vector3(p.pos[0], p.pos[1], p.pos[2]).add(spot), look = new THREE.Vector3(p.look[0], p.look[1], p.look[2]).add(spot);
    return { pos, look, fov: vfov(p.span / 2 / Math.max(0.05, pos.distanceTo(look)), aspect) };
  }
  function close(p: Close, aspect: number): Shot {
    // 고양이 가운데 = 점들 바닥 상자 가운데, 높이는 소파 면 ~ 몸 꼭대기 가운데
    let ax = Infinity, bx = -Infinity, az = Infinity, bz = -Infinity;
    for (let q = 0; q < np; q++) { const x = pts[q * 3], z = pts[q * 3 + 2]; ax = Math.min(ax, x); bx = Math.max(bx, x); az = Math.min(az, z); bz = Math.max(bz, z); }
    if (ax > bx) { ax = bx = shape.c.x; az = bz = shape.c.z; }
    const mid = new THREE.Vector3((ax + bx) / 2, seat + (shape.c.y - seat) * 0.5 + p.lift, (az + bz) / 2);
    const head = shape.head ?? shape.c;
    const hd = new THREE.Vector3(head.x - mid.x, 0, head.z - mid.z);
    if (hd.lengthSq() < 1e-6) hd.set(0, 0, -1);
    hd.normalize().multiplyScalar(0.6).add(new THREE.Vector3(0, 0, -0.4)).normalize(); // 머리 쪽 + 소파 앞쪽(등받이 속엔 못 감)
    const camY = Math.max(head.y, mid.y) + p.up;
    const dy = camY - mid.y, h = Math.sqrt(Math.max(0.0025, p.dist * p.dist - dy * dy));
    const a = hd.clone().applyAxisAngle(UP, p.yaw * D2R), b = hd.clone().applyAxisAngle(UP, -p.yaw * D2R);
    const far = (v: THREE.Vector3) => Math.hypot(mid.x + v.x * h - dadTo[0], mid.z + v.z * h - dadTo[1]);
    const dir = far(a) >= far(b) ? a : b; // 쭈그린 아빠에서 먼 쪽 = 아빠 몸이 화면에 안 들어옴
    if (dir.z > -0.3) { dir.z = -0.3; dir.normalize(); }
    const pos = new THREE.Vector3(mid.x + dir.x * h, camY, mid.z + dir.z * h), look = mid.clone();
    for (let it = 0; it < 2; it++) { // 고양이 몸이 화면 가운데에 오게 보는 점을 옮김
      const s = spread(pos, look), dl = pos.distanceTo(look);
      look.addScaledVector(r, (s.x0 + s.x1) / 2 * dl).addScaledVector(u, (s.y0 + s.y1) / 2 * dl);
    }
    const s = spread(pos, look);
    return { pos, look, fov: vfov((s.x1 - s.x0) / 2 / Math.max(0.1, p.frac), aspect) };
  }

  let key = '', shot: Shot | null = null;
  /** 컷 k(0~2)의 카메라(화면 비율이 바뀌면 다시 셈) */
  function get(k: number, aspect: number): Shot {
    const kk = `${k}|${aspect.toFixed(3)}`;
    if (kk !== key || !shot) {
      key = kk;
      const tall = aspect < 1;
      shot = k === 0 ? fixed(tall ? CM.cut1.tall : CM.cut1.pc, aspect)
        : k === 1 ? close(tall ? CM.cut2.tall : CM.cut2.pc, aspect)
        : fixed(tall ? CM.cut3.tall : CM.cut3.pc, aspect);
    }
    return shot;
  }
  return {
    /** 컷 k 카메라(st = 컷 안 0~1, 아주 천천히 다가감 — 시야는 그대로) */
    aim(k: number, st: number) {
      const s = get(k, cam.aspect);
      d.subVectors(s.pos, s.look);
      cam.position.copy(s.look).addScaledVector(d, 1 - PUSH[k] * sm(st));
      cam.lookAt(s.look);
      if (Math.abs(cam.fov - s.fov) > 1e-3 || cam.near !== 0.03 || cam.far !== 40) { cam.fov = s.fov; cam.near = 0.03; cam.far = 40; cam.updateProjectionMatrix(); }
    },
    /** 시험용: 지금 화면에서 고양이 가운데 x(-1~1)·가로 몫(0~1) · others 중 화면 안에 든 것 수 · 지금 컷 자리 */
    framing(others: THREE.Vector3[]) {
      cam.updateMatrixWorld();
      let x0 = Infinity, x1 = -Infinity;
      for (let p = 0; p < np; p++) { pv.set(pts[p * 3], pts[p * 3 + 1], pts[p * 3 + 2]).project(cam); x0 = Math.min(x0, pv.x); x1 = Math.max(x1, pv.x); }
      let inView = 0;
      for (const o of others) { pv.copy(o).project(cam); if (Math.abs(pv.x) < 1 && Math.abs(pv.y) < 1 && pv.z < 1) inView++; }
      const r3 = (v: THREE.Vector3) => [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)];
      return { catX: +((x0 + x1) / 2).toFixed(3), catW: +((x1 - x0) / 2).toFixed(3), inView, pos: r3(cam.position), look: shot ? r3(shot.look) : null };
    },
  };
}

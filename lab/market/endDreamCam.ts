// 거실 꿈 카메라(endDream 이 씀): 고정 세 컷(12-03 이야기 '아빠, 나 좀 봐 줘'): 컷 1 = 고양이 옆 조금 위(아빠가 담요) · 컷 2 = 소파 앞 왼쪽 낮게(아빠가 털실 공을 꺼내 놓음) ·
//  컷 3 = 소파 면 가까이 낮게(12-04: 담요 속 고양이 · 털실 공 · 고양이 옆 아빠 손 — 아빠 얼굴은 화면 밖). 가로 화면(pc)·세로 화면(tall) 숫자 따로 = shared/rules/marketEnding.ts dream.cams.
//  고양이 자리에서 pos·look, 시야 = 보는 점 거리에서 가로 span m 를 담게. 컷 동안 아주 천천히 다가감(push).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import type { CatShape } from './endBlanket';

const CM = RULES.marketEnding.dream.cams, D2R = Math.PI / 180;
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const PUSH = [CM.cut1.push, CM.cut2.push, CM.cut3.push];
interface Shot { pos: THREE.Vector3; look: THREE.Vector3; fov: number }
interface Fixed { pos: readonly number[]; look: readonly number[]; span: number }

/** spot = 고양이 자리(D.cat) · shape = 잠든 고양이 몸 점(화면 맞춤 시험용) */
export function createDreamCam(cam: THREE.PerspectiveCamera, shape: CatShape, spot: THREE.Vector3) {
  const pts = shape.pts, np = pts.length / 3;
  const d = new THREE.Vector3(), pv = new THREE.Vector3();
  /** 가로 반 시야 탄젠트 → 세로 시야(도) */
  const vfov = (tanH: number, aspect: number) => THREE.MathUtils.clamp(2 * Math.atan(tanH / aspect) / D2R, 14, 76);
  function fixed(p: Fixed, aspect: number): Shot {
    const pos = new THREE.Vector3(p.pos[0], p.pos[1], p.pos[2]).add(spot), look = new THREE.Vector3(p.look[0], p.look[1], p.look[2]).add(spot);
    return { pos, look, fov: vfov(p.span / 2 / Math.max(0.05, pos.distanceTo(look)), aspect) };
  }

  let key = '', shot: Shot | null = null;
  /** 컷 k(0~2)의 카메라(화면 비율이 바뀌면 다시 셈) */
  function get(k: number, aspect: number): Shot {
    const kk = `${k}|${aspect.toFixed(3)}`;
    if (kk !== key || !shot) {
      key = kk;
      const tall = aspect < 1;
      const c = [CM.cut1, CM.cut2, CM.cut3][Math.min(2, Math.max(0, k))];
      shot = fixed(tall ? c.tall : c.pc, aspect);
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

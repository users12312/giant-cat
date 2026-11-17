// 오르기 카메라: 사용자가 돌린 방향(yaw·pitch)·거리 그대로, 스스로 돌지 않고 흔들림 0. 높이만 부드럽게 따라감.
// 고양이 몸(캡슐) 안으로 안 들어감(밀어냄, 얼굴 쪽은 더 멀리) · 나와 카메라 사이를 몸이 가리면 몸 앞으로 당김 · 4~5층은 기본 거리를 늘려 얼굴에서 멀리.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { pushOutPoint, type Cap } from '../../shared/climbMove';
import { CAPS } from '../../shared/climbCourse';

const CAM = RULES.climb.cam;
const FACE = CAPS.map((c) => !!c.face);

export interface ClimbCam {
  /** 매 프레임. me = 발 자리, far = 얼굴 근처 층(거리 늘림) */
  update(dt: number, me: THREE.Vector3, yaw: number, pitch: number, zoom: number, caps: readonly Cap[], far: boolean): void;
  /** 순간 이동(시작·깃발로 돌아감) */
  snap(me: THREE.Vector3): void;
}

export function createClimbCam(camera: THREE.PerspectiveCamera): ClimbCam {
  const target = new THREE.Vector3(), want = new THREE.Vector3(), pos = new THREE.Vector3(), p = { x: 0, y: 0, z: 0 };
  let dist = CAM.dist, first = true;
  const inside = (x: number, y: number, z: number, caps: readonly Cap[], pad: number) => {
    for (let i = 0; i < caps.length; i++) {
      const c = caps[i], dx = c.bx - c.ax, dy = c.by - c.ay, dz = c.bz - c.az, L = dx * dx + dy * dy + dz * dz;
      const t = L > 0 ? Math.max(0, Math.min(1, ((x - c.ax) * dx + (y - c.ay) * dy + (z - c.az) * dz) / L)) : 0;
      if (Math.hypot(x - c.ax - dx * t, y - c.ay - dy * t, z - c.az - dz * t) < c.r + (FACE[i] ? CAM.padFace * 0.5 : pad * 0.5)) return true;
    }
    return false;
  };
  return {
    snap(me) { target.set(me.x, me.y + 1.1, me.z); first = true; },
    update(dt, me, yaw, pitch, zoom, caps, far) {
      // 따라갈 곳: 가로는 바로, 높이는 부드럽게(점프마다 화면이 출렁이지 않게)
      const ty = me.y + 1.1;
      if (first) target.set(me.x, ty, me.z);
      target.x = me.x; target.z = me.z;
      target.y += (ty - target.y) * Math.min(1, dt * CAM.follow);
      if (Math.abs(ty - target.y) > 6) target.y = ty + Math.sign(target.y - ty) * 6; // 크게 떨어질 땐 너무 늦지 않게
      dist += ((far ? Math.max(zoom, CAM.distFar) : zoom) - dist) * Math.min(1, dt * 3);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      want.set(target.x + Math.sin(yaw) * cp * dist, target.y + sp * dist, target.z + Math.cos(yaw) * cp * dist);
      // 나 → 카메라 사이에 몸이 있으면 그 앞까지 당김(10칸 훑기)
      for (let k = 1; k <= 10; k++) {
        const f = k / 10, x = target.x + (want.x - target.x) * f, y = target.y + (want.y - target.y) * f, z = target.z + (want.z - target.z) * f;
        if (inside(x, y, z, caps, CAM.pad)) { const g = Math.max(0.25, (k - 1) / 10); want.set(target.x + (want.x - target.x) * g, target.y + (want.y - target.y) * g, target.z + (want.z - target.z) * g); break; }
      }
      p.x = want.x; p.y = want.y; p.z = want.z;
      pushOutPoint(p, caps, CAM.pad, CAM.padFace, FACE);
      want.set(p.x, Math.max(0.8, p.y), p.z);
      if (first) { pos.copy(want); first = false; } else pos.lerp(want, Math.min(1, dt * 14));
      camera.position.copy(pos);
      camera.lookAt(target.x, target.y + 0.4, target.z);
    },
  };
}

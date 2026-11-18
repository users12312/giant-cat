// 오르기 카메라: 사용자가 돌린 방향(yaw·pitch)·거리 그대로, 스스로 돌지 않고 흔들림 0. 높이만 부드럽게 따라감.
// 벽(목·등·귀) 가까이에서 뒤가 막히면: 앞으로 당겨 털로 화면을 채우는 대신, 옆이나 위로 비켜 선 자리를 찾는다(막힌 동안만 · 부드럽게 · 사용자 방향은 그대로).
// 그래도 막히면 몸 앞까지 당김 · 몸(캡슐) 안으로 안 들어감(얼굴 쪽은 더 멀리) · 귀는 카메라만 막는 캡슐(camCaps).
// 바라보는 곳: 나 + 다음 발판 쪽으로 조금(둘 다 화면에) · 땅 근처(시작)에서는 위를 조금 올려다봄(거대 고양이 얼굴이 보이게, 오를수록 0으로).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { pushOutPoint, type Cap } from '../../shared/climbMove';
import { CAPS } from '../../shared/climbCourse';

const CAM = RULES.climb.cam;
const FACE = CAPS.map((c) => !!c.face);
/** 비켜 설 후보(yaw 더함, pitch 더함): 옆 먼저, 그다음 위 */
const TRY: readonly (readonly [number, number])[] = [
  [0, 0], [0.35, 0], [-0.35, 0], [0, 0.3], [0.35, 0.25], [-0.35, 0.25], [0.7, 0], [-0.7, 0], [0.7, 0.3], [-0.7, 0.3], [0, 0.6], [1.05, 0.15], [-1.05, 0.15],
];

export interface ClimbCam {
  /** 매 프레임. me = 발 자리, far = 얼굴 근처 층(거리 늘림), next = 다음 발판 자리(없으면 null) */
  update(dt: number, me: THREE.Vector3, yaw: number, pitch: number, zoom: number, caps: readonly Cap[], camCaps: readonly Cap[], far: boolean, next: THREE.Vector3 | null): void;
  /** 순간 이동(시작·깃발로 돌아감) */
  snap(me: THREE.Vector3): void;
  /** 장면 카메라(먹이는 장면): 이 자리에서 이곳을 봄(null = 사용자 카메라로). snap = 바로 그 자리로(흰 번쩍임 뒤) */
  frame(pos: THREE.Vector3 | null, look?: THREE.Vector3, snap?: boolean): void;
  /** 지금 바라보는 점(여는 장면이 이어 받음) */
  readonly look: THREE.Vector3;
}

export function createClimbCam(camera: THREE.PerspectiveCamera): ClimbCam {
  const target = new THREE.Vector3(), want = new THREE.Vector3(), pos = new THREE.Vector3(), look = new THREE.Vector3(), lookW = new THREE.Vector3(), p = { x: 0, y: 0, z: 0 };
  let dist: number = CAM.dist, first = true, offYaw = 0, offPitch = 0, pick = 0;
  let fixed = false, fixSnap = false;
  const fixPos = new THREE.Vector3(), fixLook = new THREE.Vector3();
  const all: Cap[] = [];
  const isFace = (i: number) => i < FACE.length && FACE[i];
  /** 점이 몸(+귀) 캡슐 안인가(여유 pad 의 반) */
  const inside = (x: number, y: number, z: number, pad: number) => {
    for (let i = 0; i < all.length; i++) {
      const c = all[i], dx = c.bx - c.ax, dy = c.by - c.ay, dz = c.bz - c.az, L = dx * dx + dy * dy + dz * dz;
      const t = L > 0 ? Math.max(0, Math.min(1, ((x - c.ax) * dx + (y - c.ay) * dy + (z - c.az) * dz) / L)) : 0;
      if (Math.hypot(x - c.ax - dx * t, y - c.ay - dy * t, z - c.az - dz * t) < c.r + (isFace(i) ? CAM.padFace * 0.5 : pad * 0.5)) return true;
    }
    return false;
  };
  /** 나에서 (yaw, pitch) 쪽으로 몸에 안 막히고 갈 수 있는 거리(최대 d) */
  const clear = (yaw: number, pitch: number, d: number) => {
    const cp = Math.cos(pitch), sx = Math.sin(yaw) * cp, sy = Math.sin(pitch), sz = Math.cos(yaw) * cp;
    for (let k = 1; k <= 12; k++) {
      const f = (k / 12) * d;
      if (inside(target.x + sx * f, target.y + sy * f, target.z + sz * f, CAM.pad) || target.y + sy * f < 0.6) return ((k - 1) / 12) * d;
    }
    return d;
  };
  return {
    look,
    snap(me) { target.set(me.x, me.y + 1.1, me.z); first = true; offYaw = offPitch = 0; pick = 0; dist = -1; },
    frame(p0, l0, snap = false) {
      if (!p0) { if (fixed) { fixed = false; first = true; dist = -1; } return; }
      fixed = true; fixPos.copy(p0); if (l0) fixLook.copy(l0); if (snap) fixSnap = true;
    },
    update(dt, me, yaw, pitch, zoom, caps, camCaps, far, next) {
      if (fixed) { // 장면 카메라: 정한 자리로 부드럽게(돌지 않음)
        if (fixSnap) { pos.copy(fixPos); look.copy(fixLook); fixSnap = false; }
        else { pos.lerp(fixPos, Math.min(1, dt * 4)); look.lerp(fixLook, Math.min(1, dt * 4)); }
        camera.position.copy(pos); camera.lookAt(look);
        target.set(me.x, me.y + 1.1, me.z);
        return;
      }
      all.length = 0; for (const c of caps) all.push(c); for (const c of camCaps) all.push(c);
      // 따라갈 곳: 가로는 바로, 높이는 부드럽게(점프마다 화면이 출렁이지 않게)
      const ty = me.y + 1.1;
      if (first) target.set(me.x, ty, me.z);
      target.x = me.x; target.z = me.z;
      target.y += (ty - target.y) * Math.min(1, dt * CAM.follow);
      if (Math.abs(ty - target.y) > 6) target.y = ty + Math.sign(target.y - ty) * 6; // 크게 떨어질 땐 너무 늦지 않게
      const low = THREE.MathUtils.clamp(1 - me.y / CAM.lookUpTill, 0, 1); // 땅 근처 0~1
      const zw = zoom + CAM.zoomUp * low;
      const dw = far ? Math.max(zw, CAM.distFar) : zw;
      dist = dist < 0 ? dw : dist + (dw - dist) * Math.min(1, dt * 3);
      // 비켜 서기: 지금 고른 후보가 계속 괜찮으면 유지(덜컥거림 방지), 아니면 가장 좋은 후보
      const score = (k: number) => {
        const [a, b] = TRY[k], pc = Math.min(CAM.pitchMax, pitch + b), free = clear(yaw + a, pc, dist);
        return Math.min(1, free / (dist * 0.85)) - Math.abs(a) * 0.22 - b * 0.18;
      };
      let best = pick, bs = score(pick) + 0.08;
      if (pick !== 0 && score(0) >= 0.99) { best = 0; bs = 9; } // 뒤가 다시 트이면 사용자 방향으로 돌아감
      if (bs < 0.95) for (let k = 0; k < TRY.length; k++) { if (k === pick) continue; const s = score(k); if (s > bs) { bs = s; best = k; } }
      pick = best;
      const ay = TRY[pick][0], ap = TRY[pick][1], kf = first ? 1 : Math.min(1, dt * 2.6); // 비켜 서기는 천천히(약 0.4초)
      offYaw += (ay - offYaw) * kf; offPitch += (ap - offPitch) * kf;
      const cyaw = yaw + offYaw, cpit = Math.min(CAM.pitchMax, pitch + offPitch);
      const cp = Math.cos(cpit), sp = Math.sin(cpit);
      const d = Math.max(CAM.zoomMin * 0.7, clear(cyaw, cpit, dist)); // 그래도 막히면 그 앞까지
      want.set(target.x + Math.sin(cyaw) * cp * d, target.y + sp * d, target.z + Math.cos(cyaw) * cp * d);
      p.x = want.x; p.y = want.y; p.z = want.z;
      pushOutPoint(p, all, CAM.pad, CAM.padFace, FACE);
      want.set(p.x, Math.max(0.8, p.y), p.z);
      if (first) pos.copy(want); else pos.lerp(want, Math.min(1, dt * 10));
      camera.position.copy(pos);
      // 바라보는 곳: 나 + 다음 발판 쪽으로 조금(가로 3m·세로 2m 까지), 땅 근처는 위를 올려다봄
      lookW.set(target.x, target.y + 0.4, target.z);
      if (next) {
        const nx = (next.x - target.x) * CAM.lookNext, nz = (next.z - target.z) * CAM.lookNext, nl = Math.hypot(nx, nz), k = nl > 3 ? 3 / nl : 1;
        lookW.x += nx * k; lookW.z += nz * k; lookW.y += THREE.MathUtils.clamp((next.y - target.y) * CAM.lookNext, -1, 2);
      }
      const lift = CAM.lookUp * low; // 올려다보는 각(라디안)
      lookW.y += Math.tan(lift) * pos.distanceTo(lookW);
      if (first) look.copy(lookW); else look.lerp(lookW, Math.min(1, dt * 4));
      camera.lookAt(look);
      first = false;
    },
  };
}

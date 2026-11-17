// 광장 카메라: 사용자가 돌린 방향(yaw)·올려다봄(pitch)·거리(zoom) 그대로, 스스로 돌지 않고 흔들림 없음.
// 고양이 북쪽(뒤)에 있을 때 나 → 카메라 선이 고양이 몸(원기둥)에 막히면: 앞으로 당겨 나에게 붙는 대신 옆이나 위로 비켜 선 자리를 찾는다
// (오르기 카메라 lab/climb/climbCam.ts 와 같은 방식: 막힌 동안만 · 천천히 · 뒤가 트이면 사용자 방향으로 돌아감). 그래도 막히면 몸 앞까지 당김.
import * as THREE from 'three';

/** 비켜 설 후보(yaw 더함, pitch 더함): 옆 먼저, 그다음 위 */
const TRY: readonly (readonly [number, number])[] = [
  [0, 0], [0.4, 0], [-0.4, 0], [0, 0.3], [0.4, 0.25], [-0.4, 0.25], [0.8, 0], [-0.8, 0], [0.8, 0.3], [-0.8, 0.3], [0, 0.55], [1.2, 0.15], [-1.2, 0.15],
];
const P0 = Math.atan(0.32), LOOK_UP = 14, PITCH_MAX = 1.1;

export interface HubCamBody { x: number; z: number; r: number; top: number }

export function createHubCam(camera: THREE.PerspectiveCamera) {
  const head = new THREE.Vector3(), want = new THREE.Vector3(), pos = new THREE.Vector3();
  let offYaw = 0, offPitch = 0, pick = 0, first = true;
  /** (yaw, pitch) 쪽 카메라 자리(사용자 시점 식: 나 뒤 dist, 위로 up) */
  const place = (out: THREE.Vector3, yaw: number, pitch: number, dist: number) => {
    const back = dist * Math.cos(pitch) / Math.cos(P0), up = dist * Math.sin(pitch) / Math.cos(P0);
    return out.set(head.x + Math.sin(yaw) * back, Math.max(head.y - 0.7, head.y + 0.9 + up), head.z + Math.cos(yaw) * back);
  };
  /** 나 → p 선이 몸 원기둥(높이 top 아래)에 처음 닿는 비율(0~1, 안 닿으면 1) */
  const hit = (p: THREE.Vector3, b: HubCamBody) => {
    const hx = head.x - b.x, hz = head.z - b.z, vx = p.x - head.x, vz = p.z - head.z, r = Math.min(b.r, Math.hypot(hx, hz) - 0.3); // 내가 원 안쪽 가장자리에 서 있으면 원을 줄임
    const a = vx * vx + vz * vz, bb = 2 * (hx * vx + hz * vz), c = hx * hx + hz * hz - r * r, disc = bb * bb - 4 * a * c;
    if (a < 1e-6 || disc <= 0) return 1;
    const t0 = (-bb - Math.sqrt(disc)) / (2 * a);
    if (t0 <= 0 || t0 >= 1) return 1;
    const y = head.y + (p.y - head.y) * t0; // 닿는 곳 높이가 몸 위면 안 막힘(위로 비켜 선 경우)
    return y > b.top ? 1 : t0;
  };
  return {
    /** 매 프레임. me = 머리 높이 자리, yaw·pitch·dist = 사용자 입력 그대로, body = 고양이 몸 원기둥 */
    update(dt: number, me: THREE.Vector3, yaw: number, pitch: number, dist: number, body: HubCamBody, shake: THREE.Vector3 | null) {
      head.copy(me);
      const by = yaw; // place 는 나에서 (sin, cos)·back 쪽 = 사용자가 보는 방향의 뒤
      const score = (k: number) => {
        const [a, b] = TRY[k], free = hit(place(want, by + a, Math.min(PITCH_MAX, pitch + b), dist), body);
        return Math.min(1, free / 0.85) - Math.abs(a) * 0.22 - b * 0.18;
      };
      let best = pick, bs = score(pick) + 0.08;
      if (pick !== 0 && score(0) >= 0.99) { best = 0; bs = 9; } // 뒤가 다시 트이면 사용자 방향으로
      if (bs < 0.95) for (let k = 0; k < TRY.length; k++) { if (k === pick) continue; const s = score(k); if (s > bs) { bs = s; best = k; } }
      pick = best;
      const kf = first ? 1 : Math.min(1, dt * 2.6); // 천천히(약 0.4초)
      offYaw += (TRY[pick][0] - offYaw) * kf; offPitch += (TRY[pick][1] - offPitch) * kf;
      place(want, by + offYaw, Math.min(PITCH_MAX, pitch + offPitch), dist);
      const t = hit(want, body); // 그래도 막히면 몸 앞까지 당김(높이도 같은 비율)
      if (t < 1) { const k = Math.max(0.3, t - 0.05); want.set(head.x + (want.x - head.x) * k, head.y + (want.y - head.y) * Math.max(k, 0.55), head.z + (want.z - head.z) * k); }
      const L = Math.hypot(want.x, want.z); if (L > 33) { want.x *= 33 / L; want.z *= 33 / L; }
      if (first) pos.copy(want); else pos.lerp(want, Math.min(1, dt * 10));
      first = false;
      camera.position.copy(pos); if (shake) camera.position.add(shake);
      const ax = -Math.sin(yaw), az = -Math.cos(yaw); // 바라보는 곳은 늘 사용자 방향 앞(비켜 서도 화면이 돌지 않게)
      const lead = 4 * Math.max(0, 1 - Math.abs(offYaw) * 1.2); // 옆으로 비켜 선 만큼 앞을 덜 봄 → 나는 화면 가운데에 남음
      camera.lookAt(head.x + ax * lead, head.y + 0.6 + Math.max(0, P0 - pitch) * LOOK_UP, head.z + az * lead);
    },
  };
}

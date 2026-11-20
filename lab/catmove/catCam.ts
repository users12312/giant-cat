// 집고양이 놀이 카메라: 3인칭, 사용자만 돌린다(스스로 돌지 않음·흔들림 없음 — 사장님 멀미).
// 기본 = 고양이 뒤 낮은 곳(높이 약 0.5 m)에서 살짝 올려다봄 → 가구가 크게 보임. 높은 곳에 오르면 바라보는 점이 그 높이를 부드럽게 따라감.
// 벽·가구에 막히면 거리만 줄인다(회전은 안 함).
import * as THREE from 'three';
import { HR } from '../../shared/houseScale';
import { HouseWorld, segHit } from '../../shared/houseWorld';

const CM = HR.cam, D2R = Math.PI / 180;

export function createCatCam(camera: THREE.PerspectiveCamera, world: HouseWorld) {
  let yaw = 0, pitch: number = CM.pitch * D2R, dist: number = CM.dist, eff: number = CM.dist;
  const tgt = new THREE.Vector3(), focus = new THREE.Vector3(), want = new THREE.Vector3();
  let init = false;
  let lastTall = 1;
  const tall = () => (camera.aspect < 1 ? CM.tallDist : 1); // 세로 화면은 더 멀리(좁은 가로 때문에 고양이가 크게 보임)

  function blockedAt(f: THREE.Vector3, p: THREE.Vector3) {
    let t = 1;
    for (const s of world.solids) {
      const h = segHit(s, f.x, f.y, f.z, p.x, p.y, p.z, CM.pad, 0.02); // 위로는 조금만 띄움(낮은 소파 위로 카메라가 지나가게)
      if (h !== null && h < t) t = h;
    }
    // 방 벽·천장·바닥
    const lim = (a: number, b: number, lo: number, hi: number) => {
      if (b < lo) t = Math.min(t, (lo - a) / (b - a)); else if (b > hi) t = Math.min(t, (hi - a) / (b - a));
    };
    lim(f.x, p.x, world.x0 + CM.pad, world.x1 - CM.pad); lim(f.z, p.z, world.z0 + CM.pad, world.z1 - CM.pad);
    lim(f.y, p.y, 0.05, world.ceil - CM.pad);
    return Math.max(0, t);
  }

  return {
    /** 고양이 뒤로 시점 맞추기(처음·다시 시작 때만. 놀이 중에는 사용자만 돌림) */
    reset(catX: number, catY: number, catZ: number, catYaw: number) {
      yaw = catYaw; pitch = CM.pitch * D2R; dist = eff = CM.dist * tall(); lastTall = tall();
      tgt.set(catX, catY, catZ); init = true;
    },
    rotate(dx: number, dy: number) {
      yaw -= dx * 0.0055;
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.0045, CM.pitchMin * D2R, CM.pitchMax * D2R);
    },
    zoom(k: number) { dist = THREE.MathUtils.clamp(dist * k, CM.min, CM.max * tall()); },
    /** 카메라가 보는 수평 방향(이동 입력을 이 기준으로) */
    heading: () => yaw,
    /** catY = 따라갈 높이(점프 중에는 출발·착지 높이 사이를 곧게) */
    update(dt: number, catX: number, catY: number, catZ: number) {
      if (!init) { tgt.set(catX, catY, catZ); init = true; }
      const tf = tall(); if (tf !== lastTall) { dist *= tf / lastTall; lastTall = tf; } // 화면이 세로↔가로로 바뀌면 거리도
      const kx = 1 - Math.exp(-dt / CM.follow), ky = 1 - Math.exp(-dt / CM.followY);
      tgt.x += (catX - tgt.x) * kx; tgt.z += (catZ - tgt.z) * kx; tgt.y += (catY - tgt.y) * ky;
      // 벽에 막혀 가까이 붙으면 바라보는 점도 낮춰 고양이가 화면 아래로 잘리지 않게
      const H = CM.height * (camera.aspect < 1 ? CM.tallHeight : 1);
      focus.set(tgt.x, tgt.y + H * 0.35 + H * 0.65 * Math.min(1, eff / (CM.dist * tall())), tgt.z);
      const cp = Math.cos(pitch);
      want.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp).multiplyScalar(dist).add(focus);
      const t = blockedAt(focus, want);
      const d = Math.max(0.12, dist * t - 0.02);
      // 막히면 바로 당기고(벽 뚫고 보지 않게), 풀리면 천천히 물러남
      eff = d < eff ? d : eff + (d - eff) * (1 - Math.exp(-dt * 2.5));
      camera.position.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp).multiplyScalar(eff).add(focus);
      camera.lookAt(focus);
    },
    get dist() { return eff; },
  };
}

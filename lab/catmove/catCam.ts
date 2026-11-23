// 집고양이 놀이 카메라: 3인칭, 사용자만 돌린다(스스로 돌지 않음·흔들림 없음 — 사장님 멀미).
// 기본 = 고양이 뒤 낮은 곳(높이 약 0.5 m)에서 살짝 올려다봄 → 가구가 크게 보임. 높은 곳에 오르면 바라보는 점이 그 높이를 부드럽게 따라감.
// 벽·가구에 막히면 거리만 줄인다(회전은 안 함). 고양이가 커지면(판 도중 HR.cam 이 바뀜) 거리·높이·각·화면 각이 그 값으로 부드럽게 따라감:
//   거리는 '사용자 당김 배수 × 단계 거리'라 줌을 해 둔 채 커져도 비율이 그대로, 각은 단계 각이 바뀐 만큼만 더함. 보는 점은 천장 아래로.
//   벽에 막혀 당겨지면 화면 각을 단계 값 wide 만큼까지 천천히 넓힘(큰 고양이가 좁은 방에서 화면을 다 가리지 않게).
import * as THREE from 'three';
import { HR } from '../../shared/houseScale';
import { HouseWorld, segHit } from '../../shared/houseWorld';

const CM = HR.cam, D2R = Math.PI / 180;

export function createCatCam(camera: THREE.PerspectiveCamera, world: HouseWorld) {
  let yaw = 0, pitch: number = CM.pitch * D2R, zk = 1, eff: number = CM.dist, basePitch = CM.pitch;
  const tgt = new THREE.Vector3(), focus = new THREE.Vector3(), want = new THREE.Vector3();
  let init = false, wideNow = 0;
  const tall = () => (camera.aspect < 1 ? CM.tallDist : 1); // 세로 화면은 더 멀리(좁은 가로 때문에 고양이가 크게 보임)
  const dist = () => zk * CM.dist * tall();

  function blockedAt(f: THREE.Vector3, p: THREE.Vector3) {
    let t = 1;
    for (const s of world.solids) {
      if (s.name?.startsWith('item:')) continue; // 못 넘기는 작은 물건(막힘 상자)은 카메라를 안 막음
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

  /** 화면 각·가까운 면을 지금 크기 값으로(커지는 동안 매 화면) */
  function lens(dt: number) {
    const pulled = Math.min(1, Math.max(0, (1 - eff / dist()) / 0.6)); // 0 = 원하는 거리, 1 = 40% 이하로 당겨짐
    wideNow += (CM.wide * pulled - wideNow) * (1 - Math.exp(-dt * 3));
    const fov = (camera.aspect < 1 ? CM.fovTall : CM.fov) + wideNow;
    if (Math.abs(camera.fov - fov) > 1e-3 || Math.abs(camera.near - CM.near) > 1e-5) { camera.fov = fov; camera.near = CM.near; camera.updateProjectionMatrix(); }
  }

  return {
    /** 고양이 뒤로 시점 맞추기(처음·다시 시작 때만. 놀이 중에는 사용자만 돌림) */
    reset(catX: number, catY: number, catZ: number, catYaw: number) {
      yaw = catYaw; pitch = CM.pitch * D2R; basePitch = CM.pitch; zk = 1; eff = dist();
      tgt.set(catX, catY, catZ); init = true;
    },
    rotate(dx: number, dy: number) {
      yaw -= dx * 0.0055;
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.0045, CM.pitchMin * D2R, CM.pitchMax * D2R);
    },
    zoom(k: number) { zk = THREE.MathUtils.clamp(zk * k, CM.min / (CM.dist * tall()), CM.max / CM.dist); },
    /** 벽 타는 중: 카메라 방향을 고양이가 보는 쪽(면)으로 천천히 돌림 → 카메라가 방 쪽에서 몸을 봄 */
    face(catYaw: number, dt: number) { yaw += Math.atan2(Math.sin(catYaw - yaw), Math.cos(catYaw - yaw)) * (1 - Math.exp(-dt * 2)); },
    /** 카메라가 보는 수평 방향(이동 입력을 이 기준으로) */
    heading: () => yaw,
    /** catY = 따라갈 높이(점프 중에는 출발·착지 높이 사이를 곧게) */
    update(dt: number, catX: number, catY: number, catZ: number) {
      if (!init) { tgt.set(catX, catY, catZ); init = true; }
      if (CM.pitch !== basePitch) { // 커지는 중: 단계 각이 바뀐 만큼만 옮김(사용자가 돌려 둔 각은 그대로)
        pitch = THREE.MathUtils.clamp(pitch + (CM.pitch - basePitch) * D2R, CM.pitchMin * D2R, CM.pitchMax * D2R); basePitch = CM.pitch;
      }
      lens(dt);
      const kx = 1 - Math.exp(-dt / CM.follow), ky = 1 - Math.exp(-dt / CM.followY);
      tgt.x += (catX - tgt.x) * kx; tgt.z += (catZ - tgt.z) * kx; tgt.y += (catY - tgt.y) * ky;
      // 벽에 막혀 가까이 붙으면 바라보는 점도 낮춰 고양이가 화면 아래로 잘리지 않게
      const D = dist(), H = CM.height * (camera.aspect < 1 ? CM.tallHeight : 1);
      focus.set(tgt.x, Math.min(world.ceil - CM.pad - 0.04, tgt.y + H * 0.35 + H * 0.65 * Math.min(1, eff / D)), tgt.z);
      // 천장에 머리가 닿으면 당기지 않고 각을 눕힘(큰 고양이가 조리대 위에 있어도 카메라가 몸속으로 안 들어감)
      const sp = Math.min(Math.sin(pitch), Math.max(-0.95, (world.ceil - CM.pad - 0.01 - focus.y) / D)), cp = Math.sqrt(1 - sp * sp);
      want.set(-Math.sin(yaw) * cp, sp, -Math.cos(yaw) * cp).multiplyScalar(D).add(focus);
      const t = blockedAt(focus, want);
      const d = Math.max(0.12, D * t - 0.02);
      // 막히면 바로 당기고(벽 뚫고 보지 않게), 풀리면 천천히 물러남(커질 때도 이 빠르기로 살짝 뒤로)
      eff = d < eff ? d : eff + (d - eff) * (1 - Math.exp(-dt * 2.5));
      camera.position.set(-Math.sin(yaw) * cp, sp, -Math.cos(yaw) * cp).multiplyScalar(eff).add(focus);
      camera.lookAt(focus);
    },
    get dist() { return eff; },
  };
}

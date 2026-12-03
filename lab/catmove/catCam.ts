// 집고양이 놀이 카메라: 3인칭, 사용자만 돌린다(스스로 돌지 않음·흔들림 없음 — 사장님 멀미).
// 기본 = 고양이 뒤 낮은 곳(높이 약 0.5 m)에서 살짝 올려다봄 → 가구가 크게 보임. 높은 곳에 오르면 바라보는 점이 그 높이를 부드럽게 따라감.
// 벽·가구에 막히면 거리만 줄인다(회전은 안 함). 고양이가 커지면(판 도중 HR.cam 이 바뀜) 거리·높이·각·화면 각이 그 값으로 부드럽게 따라감:
//   거리는 '사용자 당김 배수 × 단계 거리'라 줌을 해 둔 채 커져도 비율이 그대로, 각은 단계 각이 바뀐 만큼만 더함. 보는 점은 천장 아래로.
//   벽에 막혀 당겨지면 화면 각을 단계 값 wide 만큼까지 천천히 넓힘(큰 고양이가 좁은 방에서 화면을 다 가리지 않게).
// 11-26 검토 3순위: 큰 몸(nearCam.from 배율 이상)이 벽에 붙어 많이 당겨지면 각을 위로 올려 내려다봄(벽에 덜 막히는 높이를 찾음, 도는 건 안 함).
//   몸이 카메라에 너무 가까우면 몸을 반투명하게 하는 건 catPlayer(catFade).
// 11-26 검토 1순위 — 안겨 가는 동안(carry): 아빠 몸을 막힘으로 안 보고, 아빠·고양이를 앞옆·조금 위에서 함께 담는 구도로 부드럽게 옮김
//   (벽·커튼에 덜 막히는 방향을 골라 그쪽으로 천천히, 한번 고르면 크게 막히거나 아빠가 많이 돌기 전엔 그대로 = 덜 돎). 끌어서 돌리면 그 뒤 hands 초는 손대지 않음.
//   내려놓으면 back 빠르기로 원래 카메라(고양이 뒤)로 돌아옴. 숫자 rules/houseSize.ts carryCam·nearCam.
import * as THREE from 'three';
import { HR, catScale } from '../../shared/houseScale';
import { HouseWorld, segHit } from '../../shared/houseWorld';
import { RULES } from '../../shared/rules';

const CM = HR.cam, D2R = Math.PI / 180, CC = RULES.houseSize.carryCam, NC = RULES.houseSize.nearCam;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** 안겨 가는 동안 알려 주는 것: 아빠 발 자리 · 아빠가 보는 쪽 · 고양이 머리 쪽(가로로 안김) */
export interface CarryView { dad: THREE.Vector3; dadYaw: number; catYaw: number }

export function createCatCam(camera: THREE.PerspectiveCamera, world: HouseWorld) {
  let yaw = 0, pitch: number = CM.pitch * D2R, zk = 1, eff: number = CM.dist, basePitch = CM.pitch;
  const tgt = new THREE.Vector3(), focus = new THREE.Vector3(), want = new THREE.Vector3(), dir = new THREE.Vector3(), dir2 = new THREE.Vector3(), probe = new THREE.Vector3();
  let init = false, wideNow = 0, lift = 0, dragT = -1e9, runFov = 0, runWant = 0; // runFov = 뛸 때 넓힌 화면 각(도, 갤럽 비율 × stride.fov · 11-26 뛰기 힘) // dragT = 사용자가 마지막으로 끌어 돌린 때(ms)
  // 안겨 가는 동안 카메라: cw = 그 구도의 몫(0~1) · cYaw·cPitch·cDist·cFocus = 그 구도 · aim = 고른 방향 · handT = 마지막으로 끌어 돌린 뒤 지난 시간
  let carrying = false, cw = 0, cYaw = 0, cPitch = 0, cDist = 0, aim = 0, aimOk = false, pickT = 0, handT = 99;
  const cFocus = new THREE.Vector3(), cWant = new THREE.Vector3();
  const tall = () => (camera.aspect < 1 ? CM.tallDist : 1); // 세로 화면은 더 멀리(좁은 가로 때문에 고양이가 크게 보임)
  const dist = () => zk * CM.dist * tall();
  const carryDist = () => CC.dist * (camera.aspect < 1 ? 1.3 : 1);
  const toDir = (y: number, p: number, out = dir) => out.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));

  const tmpC = new THREE.Vector3();
  /** 점이 막힘 상자(벽·가구) 속인가(작은 물건·사람 몸은 뺌) */
  const insideSolid = (q: THREE.Vector3) => world.solids.some((s) => !s.name?.startsWith('item:') && s.name !== 'human' && q.x > s.x0 && q.x < s.x1 && q.z > s.z0 && q.z < s.z1 && q.y > s.y0 && q.y < s.y1);
  /** f → p 사이 막힘(0~1). carry = 안겨 가는 중: 아빠 몸 상자는 빼고 창가 커튼은 막힘으로 봄(커튼 너머로 안 감) */
  function blockedAt(f: THREE.Vector3, p: THREE.Vector3, carry = false) {
    let t = 1;
    for (const s of world.camOnly ? world.solids.concat(world.camOnly) : world.solids) { // camOnly = 카메라만 막는 상자(시장 지붕)
      if (s.name?.startsWith('item:')) continue; // 못 넘기는 작은 물건(막힘 상자)은 카메라를 안 막음
      if (carry && s.name === 'human') continue; // 안고 있는 아빠 몸 = 보는 점이 그 안이라 늘 0 이 됨
      const h = segHit(s, f.x, f.y, f.z, p.x, p.y, p.z, CM.pad, 0.02); // 위로는 조금만 띄움(낮은 소파 위로 카메라가 지나가게)
      if (h !== null && h < t) t = h;
    }
    if (carry) for (const c of world.climbs ?? []) { // 커튼 = x 가 c.x 인 얇은 면
      const dx = p.x - f.x; if (Math.abs(dx) < 1e-6) continue;
      const u = (c.x - f.x) / dx; if (u <= 0 || u >= t) continue;
      const z = f.z + (p.z - f.z) * u, y = f.y + (p.y - f.y) * u;
      if (z > c.z0 - 0.15 && z < c.z1 + 0.15 && y < c.top + 0.1) t = Math.max(0, u - 0.08 / f.distanceTo(p));
    }
    // 방 벽·천장·바닥
    const lim = (a: number, b: number, lo: number, hi: number) => {
      if (b < lo) t = Math.min(t, (lo - a) / (b - a)); else if (b > hi) t = Math.min(t, (hi - a) / (b - a));
    };
    lim(f.x, p.x, world.x0 + CM.pad, world.x1 - CM.pad); lim(f.z, p.z, world.z0 + CM.pad, world.z1 - CM.pad);
    lim(f.y, p.y, 0.05, world.ceil - CM.pad);
    return Math.max(0, t);
  }
  const freeAt = (f: THREE.Vector3, y: number, p: number, d: number, carry = false) => blockedAt(f, probe.copy(f).addScaledVector(toDir(y, p, dir2), d), carry);

  /** 화면 각·가까운 면을 지금 크기 값으로(커지는 동안 매 화면). 안겨 가는 동안은 좁은 각(cw 만큼) */
  function lens(dt: number) {
    const pulled = Math.min(1, Math.max(0, (1 - eff / dist()) / 0.6)) * (1 - cw); // 0 = 원하는 거리, 1 = 40% 이하로 당겨짐
    wideNow += (CM.wide * pulled - wideNow) * (1 - Math.exp(-dt * 3));
    runFov += (runWant * RULES.houseSize.stride.fov * (1 - cw) - runFov) * (1 - Math.exp(-dt * (runWant * RULES.houseSize.stride.fov > runFov ? 2.2 : 3.5)));
    const base = (camera.aspect < 1 ? CM.fovTall : CM.fov) + wideNow + runFov, cf = CC.fov * (camera.aspect < 1 ? 1.2 : 1);
    const fov = base + (cf - base) * cw;
    if (Math.abs(camera.fov - fov) > 1e-3 || Math.abs(camera.near - CM.near) > 1e-5) { camera.fov = fov; camera.near = CM.near; camera.updateProjectionMatrix(); }
  }

  /** 안겨 가는 동안 방향 고르기: 12 방향 중 벽·커튼에 덜 막히고, 아빠 앞옆(고양이 머리 쪽)이고, 지금 방향에서 덜 도는 쪽 */
  function pickAim(v: CarryView) {
    const bx = Math.sin(v.dadYaw) + Math.sin(v.catYaw) * 0.8, bz = Math.cos(v.dadYaw) + Math.cos(v.catYaw) * 0.8, bl = Math.hypot(bx, bz) || 1; // 아빠 앞 + 고양이 머리 쪽 사이
    const score = (y: number) => {
      const free = freeAt(cFocus, y, CC.pitch * D2R, carryDist(), true);
      const cx = Math.sin(y + Math.PI), cz = Math.cos(y + Math.PI); // 보는 점에서 카메라 쪽(수평)
      return 3 * Math.min(free, 0.9) + 1.2 * (cx * bx + cz * bz) / bl - 0.5 * Math.abs(wrap(y - cYaw)) / Math.PI;
    };
    let best = aim, bestS = aimOk ? score(aim) + 0.35 : -1e9; // 지금 고른 쪽을 조금 더 쳐줌(자주 안 바뀌게)
    for (let i = 0; i < 12; i++) { const y = i * Math.PI / 6, sc = score(y); if (sc > bestS) { bestS = sc; best = y; } }
    aim = best; aimOk = true;
  }

  function carryStep(dt: number, catX: number, catY: number, catZ: number, v: CarryView) {
    if (!carrying) { // 시작: 지금 카메라 그대로에서 출발해 옮겨 감
      carrying = true;
      if (cw < 0.01) { cYaw = yaw; cPitch = pitch + lift; cDist = eff; cFocus.copy(focus); }
      cw = 1; aimOk = false; pickT = 0; handT = 99;
    }
    cWant.set(catX + (v.dad.x - catX) * CC.toDad, catY + CC.up, catZ + (v.dad.z - catZ) * CC.toDad);
    cFocus.lerp(cWant, 1 - Math.exp(-dt * CC.ease * 2));
    handT += dt; pickT -= dt;
    const k = 1 - Math.exp(-dt * CC.ease);
    if (handT > CC.hands) {
      if (pickT <= 0) { pickT = CC.every; pickAim(v); }
      cYaw += wrap(aim - cYaw) * k;
      cPitch += (CC.pitch * D2R - cPitch) * k;
    }
    cDist += (carryDist() - cDist) * k;
  }

  return {
    /** 고양이 뒤로 시점 맞추기(처음·다시 시작 때만. 놀이 중에는 사용자만 돌림) */
    reset(catX: number, catY: number, catZ: number, catYaw: number) {
      yaw = catYaw; pitch = CM.pitch * D2R; basePitch = CM.pitch; zk = 1; eff = dist(); lift = 0;
      tgt.set(catX, catY, catZ); init = true;
    },
    rotate(dx: number, dy: number) {
      dragT = performance.now();
      if (carrying) { // 안겨 가는 동안: 그 구도를 돌림(잠깐 스스로 고르기를 쉼)
        cYaw -= dx * 0.0055; cPitch = THREE.MathUtils.clamp(cPitch + dy * 0.0045, -10 * D2R, 70 * D2R); handT = 0; return;
      }
      yaw -= dx * 0.0055;
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.0045, CM.pitchMin * D2R, CM.pitchMax * D2R);
    },
    zoom(k: number) { zk = THREE.MathUtils.clamp(zk * k, CM.min / (CM.dist * tall()), CM.max / CM.dist); },
    /** 벽 타는 중: 카메라 방향을 고양이가 보는 쪽(면)으로 천천히 돌림 → 카메라가 방 쪽에서 몸을 봄 */
    /** 부드러운 따라 돌기(빅캣 lab/market/bigcat.ts): 사용자가 끌어 돌린 뒤 hold 초 동안은 쉼 · rate = 1/초 */
    follow(catYaw: number, dt: number, rate: number, hold = 1.5) {
      if (carrying || performance.now() - dragT < hold * 1000) return;
      yaw += Math.atan2(Math.sin(catYaw - yaw), Math.cos(catYaw - yaw)) * (1 - Math.exp(-dt * rate));
    },
    face(catYaw: number, dt: number) { yaw += Math.atan2(Math.sin(catYaw - yaw), Math.cos(catYaw - yaw)) * (1 - Math.exp(-dt * 2)); },
    /** 품에서 빠져나옴(뿌리치기): 원래 카메라 방향을 안겨 가던 구도 방향으로 바꿔 둠 → 돌아오는 동안 아빠 몸 뒤로 돌아가지 않고 옆으로 뛰어내리는 고양이를 그대로 봄 */
    release() { if (cw > 0.01) yaw = cYaw; },
    /** 뛰는 정도(0~1, 갤럽 비율): 화면 각을 조금 넓혀 속도감 */
    setRun(w: number) { runWant = w; },
    /** 카메라가 보는 수평 방향(이동 입력을 이 기준으로) */
    heading: () => yaw,
    /** catY = 따라갈 높이(점프 중에는 출발·착지 높이 사이를 곧게) · carry = 아빠 품에 안겨 가는 중이면 아빠 자리 */
    update(dt: number, catX: number, catY: number, catZ: number, carry: CarryView | null = null) {
      if (!init) { tgt.set(catX, catY, catZ); init = true; }
      if (CM.pitch !== basePitch) { // 커지는 중: 단계 각이 바뀐 만큼만 옮김(사용자가 돌려 둔 각은 그대로)
        pitch = THREE.MathUtils.clamp(pitch + (CM.pitch - basePitch) * D2R, CM.pitchMin * D2R, CM.pitchMax * D2R); basePitch = CM.pitch;
      }
      if (carry) carryStep(dt, catX, catY, catZ, carry);
      else if (carrying || cw > 0) { carrying = false; cw = cw < 0.01 ? 0 : cw * Math.exp(-dt * CC.back); } // 내려놓음: 원래 카메라로 천천히
      lens(dt);
      const kx = 1 - Math.exp(-dt / CM.follow), ky = 1 - Math.exp(-dt / CM.followY);
      tgt.x += (catX - tgt.x) * kx; tgt.z += (catZ - tgt.z) * kx; tgt.y += (catY - tgt.y) * ky;
      // 벽에 막혀 가까이 붙으면 바라보는 점도 낮춰 고양이가 화면 아래로 잘리지 않게
      const D0 = dist(), H = CM.height * (camera.aspect < 1 ? CM.tallHeight : 1);
      focus.set(tgt.x, Math.min(world.ceil - CM.pad - 0.04, tgt.y + H * 0.35 + H * 0.65 * Math.min(1, eff / D0)), tgt.z);
      // 천장에 머리가 닿으면 당기지 않고 각을 눕힘(큰 고양이가 조리대 위에 있어도 카메라가 몸속으로 안 들어감)
      const p0 = Math.asin(Math.min(Math.sin(pitch), Math.max(-0.95, (world.ceil - CM.pad - 0.01 - focus.y) / D0)));
      // 큰 몸: 이 각으로는 벽에 많이 막히면 위로 올려 내려다봄(덜 막히는 가장 낮은 각, 없으면 가장 덜 막히는 각)
      let liftWant = 0;
      if (catScale() >= NC.from && cw < 0.99) {
        const t0 = freeAt(focus, yaw, p0, D0);
        if (t0 < NC.lift) {
          let bestT = t0 + 0.12;
          for (let a = 12; a <= NC.liftMax; a += 12) {
            const pa = Math.min(80 * D2R, p0 + a * D2R), ta = freeAt(focus, yaw, pa, D0);
            if (ta > bestT) { bestT = ta; liftWant = pa - p0; if (ta >= NC.lift) break; }
          }
        }
      }
      lift += (liftWant - lift) * (1 - Math.exp(-dt * NC.liftEase));
      // 안겨 가는 구도와 섞기(cw): 보는 점·방향·각·거리
      const w = cw * cw * (3 - 2 * cw);
      if (w > 0) focus.lerp(cFocus, w);
      const Y = yaw + wrap(cYaw - yaw) * w, P = (p0 + lift) + (cPitch - (p0 + lift)) * w, D = D0 + (cDist - D0) * w;
      want.copy(focus).addScaledVector(toDir(Y, P), D);
      const t = blockedAt(focus, want, w > 0.02);
      let d = Math.max(0.12, D * t - 0.02);
      if (D * t - 0.02 < 0.12) for (const k of [Math.max(0.03, D * t - 0.02), 0.01]) { // 얇은 것(열린 문짝)이 바로 뒤면 최소 거리 대신 더 가까이(문짝 속에 안 들어가게)
        if (!insideSolid(tmpC.copy(focus).addScaledVector(toDir(Y, P), d))) break;
        d = k;
      }
      // 막히면 바로 당기고(벽 뚫고 보지 않게), 풀리면 천천히 물러남(커질 때도 이 빠르기로 살짝 뒤로)
      eff = d < eff ? d : eff + (d - eff) * (1 - Math.exp(-dt * 2.5));
      camera.position.copy(focus).addScaledVector(toDir(Y, P), eff);
      camera.lookAt(focus);
    },
    get dist() { return eff; },
    /** 안겨 가는 구도 몫(0~1, 시험용) */
    get carry() { return cw; },
  };
}

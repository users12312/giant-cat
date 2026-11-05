// 꼬마 광부: 머리·얼굴·몸통·두 팔·두 다리가 있는 둥근 장난감 비율 사람(약 1450 삼각형).
// 모양은 parts/kit.ts 에서 모든 광부가 함께 쓰고, 여기서는 관절을 엮고 코드로 움직인다.
// 동작: 걷기/달리기(팔다리 엇갈림·몸통 비틀기·머리 까딱), 착지 찌그러짐, 숨쉬기·눈 깜빡임·두리번,
//       곡괭이질(뒤로 젖히기 → 내려치기 → 튕김), 기쁨 깡충.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { getKit, hatMaterial, J } from './parts/kit';

export interface Miner {
  root: THREE.Group; // 표면에 세워지는 그룹: 위쪽 = 표면 바깥, 앞쪽 = +z, 발바닥 y=0
  setHatColor(c: number): void;
  /** 걷는 빠르기: 0 가만히, 1 걷기, 1 초과는 달리기(1.6 = Shift 달리기) */
  setWalk(v: number): void;
  /** 곡괭이 휘두르기. 내려치는 순간에 onImpact */
  swing(onImpact?: () => void): void;
  /** 깡충(돌 받을 때·밥 줄 때 등 작은 기쁨) */
  hop(): void;
  /** 0(낮)~1(밤): 이마 랜턴이 빛난다 */
  setNight(n: number): void;
  update(dt: number): void;
  /** 꾸미기 자리: head(모자 위, 고양이 귀 머리띠 등) / back(가방 위) — 여기에 물건을 add 하면 같이 움직인다 */
  slots: { head: THREE.Group; back: THREE.Group };
}

const S = RULES.miner.height / 0.35;
const { sin, cos, abs, min, max, exp, random } = Math;
const lerp = THREE.MathUtils.lerp;
const ease = (x: number) => x * x * (3 - 2 * x);

// 곡괭이질 자세 채널: 오른팔 앞뒤, 곡괭이 손목, 왼팔 앞뒤, 왼팔 안쪽, 몸 숙임, 몸 비틀기, 오른팔 바깥, 찌그러짐, 곡괭이 돌림(쉴 땐 날이 옆으로 누워 어깨에 걸침)
const CH = 9;
const REST = [-0.3, 2.65, 0, 0, 0, 0, 0, 0, Math.PI / 2];
// 키프레임(k, 자세). k=0 은 휘두르기 시작할 때의 현재 자세
const KEYS: [number, number[]][] = [
  [0.42, [-2.85, 0.45, -2.55, -0.55, -0.16, 0.18, -0.12, 0.06, 0]], // 뒤로 크게 젖히기(예비 동작)
  [0.6, [-0.62, 0.05, -0.7, -0.6, 0.34, -0.12, -0.05, -0.14, 0]], // 내려치기(이 순간 onImpact)
  [0.72, [-0.95, 0.2, -0.95, -0.5, 0.22, -0.06, -0.05, -0.05, 0]], // 튕김
  [1, REST],
];
const HIT_K = 0.6, SWING_SEC = 0.27;

export function createMiner(hatColor = 0xffd54a): Miner {
  const kit = getKit(), G = kit.geo, M = kit.mat;
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D) => { const o = new THREE.Mesh(g, m); parent.add(o); return o; };
  const grp = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

  const root = new THREE.Group();
  root.scale.setScalar(S);
  const shadow = mesh(G.shadow, M.shadow, root);
  shadow.position.y = 0.004; shadow.scale.set(0.105, 1, 0.09); shadow.renderOrder = -1;
  const bodyG = grp(root); // 찌그러짐·통통 튀기(발바닥 기준)

  // 다리(엉덩이 관절)
  const legs = [-1, 1].map((sx) => { const p = grp(bodyG, sx * J.legX, J.hipY, 0); mesh(G.leg, M.body, p); return p; });
  // 몸통(엉덩이 높이가 축)
  const torso = grp(bodyG, 0, J.hipY, 0);
  const chest = grp(torso); // 숨쉬기 늘임
  mesh(G.torso, M.body, chest);
  const back = grp(chest, 0, 0.13, -0.07);
  // 팔(어깨 관절). 0 = 왼팔(-x), 1 = 오른팔(+x, 곡괭이)
  const arms = [-1, 1].map((sx) => { const p = grp(chest, sx * J.shoulder.x, J.shoulder.y, J.shoulder.z); mesh(G.arm, M.body, p); return p; });
  const grip = grp(arms[1], 0, J.hand, 0.004);
  mesh(G.pick, M.body, grip);
  // 머리
  const head = grp(chest, J.neck.x, J.neck.y, J.neck.z);
  mesh(G.head, M.body, head);
  const eyes = mesh(G.eyes, M.body, head); eyes.position.y = J.eyeY;
  const hatM = mesh(G.hat, hatMaterial(hatColor), head);
  const lens = mesh(G.lens, M.lamp, head); lens.position.copy(J.lamp); lens.rotation.x = -0.35;
  const glow = new THREE.Sprite(M.glow);
  glow.position.copy(J.lamp).add(new THREE.Vector3(0, 0, 0.02)); glow.scale.setScalar(0.34); glow.visible = false;
  head.add(glow);
  const headSlot = grp(head, 0, 0.09, 0);

  // 상태
  let t = random() * 10, phase = 0, walk = 0, walkTarget = 0, landing = 0, hopT = 1, prevCos = 1;
  let swingT = 1, impact: (() => void) | undefined, impacted = true;
  const from = REST.slice(), pose = REST.slice();
  let blinkIn = 1 + random() * 3, blinkT = 1, idleT = 0, lookIn = 2 + random() * 3;
  let lookYaw = 0, lookYawT = 0, lookTilt = 0, lookTiltT = 0, lean = 0;

  function swingPose(k: number) {
    let a = 0, pa = from;
    for (const [kk, p] of KEYS) {
      if (k <= kk) { const u = ease((k - a) / (kk - a)); for (let i = 0; i < CH; i++) pose[i] = lerp(pa[i], p[i], u); return; }
      a = kk; pa = p;
    }
    for (let i = 0; i < CH; i++) pose[i] = REST[i];
  }

  return {
    root,
    slots: { head: headSlot, back },
    setHatColor: (c) => { hatM.material = hatMaterial(c); },
    setWalk: (v) => { walkTarget = max(0, v); },
    swing(onImpact) {
      // 이전 곡괭이질 중간이면 지금 자세에서 이어서 시작(튀지 않게)
      for (let i = 0; i < CH; i++) from[i] = pose[i];
      swingT = 0; impact = onImpact; impacted = false;
    },
    hop() { hopT = 0; },
    setNight(n) {
      M.lamp.color.setRGB(1 + n * 1.5, 0.92 + n * 1.25, 0.62 + n * 0.6); // 밤엔 더 밝게(톤매핑 위로)
      M.glow.opacity = n; glow.visible = n > 0.02;
    },
    update(dt) {
      dt = min(dt, 0.1);
      t += dt;
      walk += (walkTarget - walk) * (1 - exp(-12 * dt));
      const w = min(1, walk), run = THREE.MathUtils.clamp((walk - 1) / 0.6, 0, 1);
      phase += dt * (15 * w + 6 * run);
      const s = sin(phase), c = cos(phase);
      if (w > 0.3 && (c > 0) !== (prevCos > 0)) landing = max(landing, 0.6 + run * 0.4); // 발이 땅에 닿는 순간
      prevCos = c;
      landing = max(0, landing - dt * 7);

      // ── 몸 전체: 통통 튀기 + 찌그러짐 ──
      let y = abs(c) * (0.014 + run * 0.012) * w;
      let sy = 1 - landing * 0.1;
      const breathe = sin(t * 2.4) * (1 - w);
      if (hopT < 1) {
        hopT = min(1, hopT + dt * 2.8);
        const h = sin(hopT * Math.PI);
        y += h * 0.11; sy += h * 0.08 - (hopT < 0.12 ? 0.12 : 0);
        if (hopT >= 1) landing = 1;
      }
      let swinging = false;
      if (swingT < 1) {
        swingT = min(1, swingT + dt / SWING_SEC);
        swingPose(swingT); swinging = true;
        if (swingT >= HIT_K && !impacted) { impacted = true; landing = max(landing, 0.55); impact?.(); }
      } else for (let i = 0; i < CH; i++) pose[i] += (REST[i] - pose[i]) * (1 - exp(-10 * dt));
      sy += pose[7];
      bodyG.position.y = y;
      bodyG.scale.set(1 - (sy - 1) * 0.6, sy, 1 - (sy - 1) * 0.6);
      shadow.scale.set(0.105 * (1 - y * 3), 1, 0.09 * (1 - y * 3));

      // ── 다리 ──
      const legA = (0.75 + run * 0.35) * w;
      legs[0].rotation.x = s * legA;
      legs[1].rotation.x = -s * legA;
      legs[0].position.y = J.hipY + max(0, -s) * 0.012 * w; // 앞으로 나가는 다리를 살짝 든다
      legs[1].position.y = J.hipY + max(0, s) * 0.012 * w;

      // ── 몸통: 앞으로 숙임 + 걸음 비틀기 + 숨쉬기 ──
      lean += ((0.1 * w + 0.16 * run) - lean) * (1 - exp(-6 * dt));
      torso.rotation.x = lean + pose[4];
      torso.rotation.y = s * 0.16 * w + pose[5];
      torso.rotation.z = c * 0.05 * w;
      chest.scale.set(1 - breathe * 0.012, 1 + breathe * 0.022, 1 - breathe * 0.012);

      // ── 팔: 걸을 땐 다리와 엇갈려 흔들고, 곡괭이질은 자세 채널을 따른다 ──
      const armA = (0.7 + run * 0.5) * w;
      const sw = swinging ? 1 : 0;
      const hopArms = hopT < 1 ? sin(hopT * Math.PI) : 0;
      arms[0].rotation.x = (1 - sw) * (-s * armA) + pose[2] - hopArms * 1.4;
      arms[0].rotation.z = -(0.14 + hopArms * 0.5) - pose[3];
      arms[1].rotation.x = pose[0] + (1 - sw) * s * armA * 0.45 + breathe * 0.03;
      arms[1].rotation.z = 0.16 + pose[6];
      grip.rotation.x = pose[1]; grip.rotation.y = pose[8];

      // ── 머리: 걸음 반대로 비틀어 앞을 보고, 가만히 있으면 두리번 ──
      if (w < 0.05 && !swinging) {
        idleT += dt; lookIn -= dt;
        if (lookIn <= 0) {
          const r = random();
          lookYawT = r < 0.35 ? 0 : (random() - 0.5) * 1.3;
          lookTiltT = (random() - 0.5) * 0.35;
          lookIn = 1.5 + random() * 3;
        }
      } else { idleT = 0; lookYawT = 0; lookTiltT = 0; }
      const kl = 1 - exp(-5 * dt);
      lookYaw += (lookYawT - lookYaw) * kl; lookTilt += (lookTiltT - lookTilt) * kl;
      head.rotation.y = -torso.rotation.y * 0.8 + lookYaw;
      head.rotation.x = -lean * 0.6 - pose[4] * 0.4 + abs(c) * 0.06 * w - landing * 0.08 + breathe * 0.02;
      head.rotation.z = lookTilt - torso.rotation.z * 0.6;

      // ── 눈 깜빡임(가끔 두 번) ──
      blinkIn -= dt;
      if (blinkIn <= 0) { blinkT = 0; blinkIn = random() < 0.2 ? 0.22 : 2 + random() * 3.5; }
      if (blinkT < 1) blinkT = min(1, blinkT + dt / 0.13);
      eyes.scale.y = blinkT < 1 ? max(0.12, abs(blinkT * 2 - 1)) : 1;
    },
  };
}

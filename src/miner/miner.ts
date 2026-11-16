// 꼬마 광부: 큰 머리(키의 약 42%)·노란 안전모·멜빵바지의 장난감 비율 사람(약 2500 삼각형, 그리기 1번 + 그림자 1번).
// 모양은 parts/(kit·head·body·butler) 에서 모든 광부가 함께 쓰고(뼈 있는 도형 하나), 여기서는 뼈(관절)를 코드로 움직인다.
// 옷: 광부 옷(광산) / 집사 옷(냥님께 간식 드릴 때). 같은 몸·뼈대·동작이고 도형만 바꿔 끼운다(옷마다 그리기 1번 그대로).
// 동작: 걷기/달리기(팔다리 엇갈림·몸통 비틀기·머리 까딱), 착지 찌그러짐, 숨쉬기·눈 깜빡임·두리번,
//       곡괭이질(뒤로 젖히기 → 내려치기 → 튕김), 기쁨 깡충, 연미복 꼬리 흔들림(집사 옷).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { getKit, hatMaterial, hairIndex, J, B, bindPos } from './parts/kit';
import { minerGeos, LAMP_LENS, LANTERN } from './parts/kitGeo';

export type Outfit = 'miner' | 'butler';

export interface Miner {
  root: THREE.Group; // 표면에 세워지는 그룹: 위쪽 = 표면 바깥, 앞쪽 = +z, 발바닥 y=0
  setHatColor(c: number): void;
  /** 곡괭이 머리 색 등급 0~3 (돌·구리·금·다이아, parts/colors.ts PICK_HEAD). 범위 밖은 맞춰서 */
  setPickTier(tier: number): void;
  /** 곡괭이 단계 모양 1~10(?loop=2, src/miner/pickLook.ts). 0 = 원래 곡괭이. 말랑이만(옛 광부는 없음) */
  setPickLevel?(level: number): void;
  /** 옷 갈아입기: 'miner' 광부 옷(곡괭이 보임) / 'butler' 집사 옷(곡괭이 숨김) */
  setOutfit(o: Outfit): void;
  /** 지금 입은 옷 */
  outfit(): Outfit;
  /** 머리색 0~4(검정·갈색·금발·은발·분홍). 집사 옷은 나비넥타이 색도 같이 바뀌고, 광부 옷은 모자 아래 머리만 바뀐다 */
  setHairColor(index: number): void;
  /** 걷는 빠르기: 0 가만히, 1 걷기, 1 초과는 달리기(1.6 = 달리기 자세 다 됨, 그 위는 발만 더 빨리) */
  setWalk(v: number): void;
  /** 곡괭이 휘두르기. 내려치는 순간에 onImpact. rate = 동작 빠르기 배율(신바람 때 2) */
  swing(onImpact?: () => void, rate?: number): void;
  /** 깡충(돌 받을 때·밥 줄 때 등 작은 기쁨) */
  hop(): void;
  /** 던지기(조공): 손을 떠나는 순간 onRelease. 옛 광부는 깡충 + 바로 onRelease */
  toss(onRelease?: () => void, rate?: number): void;
  /** 0(낮)~1(밤): 이마 랜턴(집사 옷은 허리 등불)이 빛난다 */
  setNight(n: number): void;
  update(dt: number): void;
  /** 발이 땅에 닿는 순간마다 부름(run 0 걷기 ~ 1 달리기). 내 광부 발소리·먼지(lab/mapFootstep.ts) */
  onStep(cb: ((run: number) => void) | null): void;
  /** 꾸미기 자리: head(모자 위, 고양이 귀 머리띠 등) / back(가방 위) — 여기에 물건을 add 하면 같이 움직인다 */
  slots: { head: THREE.Group; back: THREE.Group; hand?: THREE.Object3D }; // hand = 낚싯대 쥐는 손(말랑이만, 낚싯대 그림은 lab/mapFish.ts)
  /** 낚싯대를 든 자세(두 손 앞으로, 곡괭이 숨김). 말랑이만, 옛 광부는 없음(낚싯대만 보임) */
  fishPose?(on: boolean): void;
  /** 멀리서 그릴 때(lod.ts) 몸·그림자를 끄고 켠다. root 는 그대로(말풍선 자리·위치용) */
  showFull(v: boolean): void;
  /** 바닥 그림자를 광부 안에서 그릴지(lod.ts 가 대신 한꺼번에 그릴 땐 끈다) */
  ownShadow(v: boolean): void;
  /** 멀리서 그리는 단순 광부가 따라 하는 지금 동작(다리·팔·곡괭이 각도, 몸 통통) */
  lodPose: { leg: number; a0: number; a1: number; gx: number; gy: number; z0: number; z1: number; y: number };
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
  [0.42, [-2.85, 0.45, -2.35, 0.25, -0.16, 0.18, 0.5, 0.06, 0]], // 뒤로 크게 젖히기(예비 동작, 큰 머리를 피해 팔을 살짝 벌림)
  [0.6, [-0.85, -0.35, -0.8, -0.6, 0.34, -0.12, -0.05, -0.14, 0]], // 내려치기(이 순간 onImpact)
  [0.72, [-1.1, -0.15, -1.0, -0.5, 0.22, -0.06, -0.05, -0.05, 0]], // 튕김
  [1, REST],
];
const HIT_K = 0.6, SWING_SEC = 0.27;

export function createMiner(hatColor = 0xf0b030): Miner {
  const kit = getKit(), G = { ...kit.geo, ...minerGeos() }, M = kit.mat;
  const grp = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

  const root = new THREE.Group();
  root.scale.setScalar(S);
  const shadow = new THREE.Mesh(G.shadow, M.shadow); root.add(shadow);
  shadow.position.y = 0.004; shadow.scale.set(0.105, 1, 0.09); shadow.renderOrder = -1;

  // 뼈(관절): 온몸이 도형 하나라서 그리기 1번. 뼈 위치는 kit 의 묶을 때 자세와 같다
  const P = bindPos();
  const bones = P.map(() => new THREE.Bone());
  const parent = [-1, B.body, B.body, B.body, B.torso, B.chest, B.chest, B.arm1, B.chest, B.head, B.chest];
  bones.forEach((b, i) => {
    if (parent[i] < 0) b.position.copy(P[i]);
    else { b.position.copy(P[i]).sub(P[parent[i]]); bones[parent[i]].add(b); }
  });
  const lodPose = { leg: 0, a0: 0, a1: -0.3, gx: 2.65, gy: Math.PI / 2, z0: 0.14, z1: -0.16, y: 0 };
  let full = true, night = 0;
  let hat = hatColor, hair = -1, pickTier = 0, wear: Outfit = 'miner';
  const body = new THREE.SkinnedMesh(G.miner, hatMaterial(hat, hair, pickTier));
  body.add(bones[B.body]);
  root.add(body);
  body.bind(new THREE.Skeleton(bones));
  body.boundingSphere = G.miner.boundingSphere!.clone();
  const bodyG = bones[B.body]; // 찌그러짐·통통 튀기(발바닥 기준)
  const legs = [bones[B.leg0], bones[B.leg1]];
  const torso = bones[B.torso], chest = bones[B.chest]; // chest = 숨쉬기 늘임
  const arms = [bones[B.arm0], bones[B.arm1]]; // 0 = 빈손(+x), 1 = 곡괭이 든 오른손(-x)
  const grip = bones[B.grip], head = bones[B.head], eyes = bones[B.eyes];
  const tails = bones[B.tails]; // 연미복 꼬리(집사 옷)
  const back = grp(chest, 0, 0.07, -0.035);
  const glow = new THREE.Sprite(M.glow);
  glow.visible = false;
  const headSlot = grp(head, 0, J.headTop, 0);
  /** 빛 번짐: 광부 옷은 이마 랜턴, 집사 옷은 허리 등불 */
  function placeGlow() {
    if (wear === 'butler') { chest.add(glow); glow.position.copy(LANTERN).add(new THREE.Vector3(0, 0, 0.008)); glow.scale.setScalar(0.16); }
    else { head.add(glow); glow.position.copy(LAMP_LENS).add(new THREE.Vector3(0, 0, 0.02)); glow.scale.setScalar(0.34); }
  }
  placeGlow();

  // 상태
  let t = random() * 10, phase = 0, walk = 0, walkTarget = 0, landing = 0, hopT = 1, prevCos = 1;
  let swingT = 1, swingRate = 1, impact: (() => void) | undefined, impacted = true;
  let stepCb: ((run: number) => void) | null = null;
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
    lodPose,
    showFull(v) { full = v; body.visible = v; glow.visible = v && night > 0.02; },
    ownShadow(v) { shadow.visible = v; },
    setHatColor: (c) => { hat = c; body.material = hatMaterial(hat, hair, pickTier); },
    setPickTier: (tier) => { pickTier = tier; body.material = hatMaterial(hat, hair, pickTier); },
    setOutfit(o) {
      wear = o === 'butler' ? 'butler' : 'miner';
      body.geometry = wear === 'butler' ? G.butler : G.miner;
      headSlot.position.y = wear === 'butler' ? J.hairTop : J.headTop;
      placeGlow();
    },
    outfit: () => wear,
    setHairColor(index) {
      const h = hairIndex(index);
      if (h < 0) return;
      hair = h; body.material = hatMaterial(hat, hair, pickTier);
    },
    setWalk: (v) => { walkTarget = max(0, v); },
    swing(onImpact, rate = 1) {
      // 이전 곡괭이질 중간이면 지금 자세에서 이어서 시작(튀지 않게)
      for (let i = 0; i < CH; i++) from[i] = pose[i];
      swingT = 0; swingRate = Math.max(0.1, rate); impact = onImpact; impacted = false;
    },
    hop() { hopT = 0; },
    toss(onRelease) { hopT = 0; onRelease?.(); },
    onStep(cb) { stepCb = cb; },
    setNight(n) {
      kit.lamp.value.setRGB(0.6 + n * 2, 0.5 + n * 1.7, 0.25 + n * 1);
      kit.amb.value = 0.22 * (1 - n * 0.6); // 랜턴은 밤에 더 밝게, 몸 스스로 밝기는 줄인다
      M.glow.opacity = n; night = n; glow.visible = full && n > 0.02;
    },
    update(dt) {
      dt = min(dt, 0.1);
      t += dt;
      walk += (walkTarget - walk) * (1 - exp(-12 * dt));
      const w = min(1, walk), run = THREE.MathUtils.clamp((walk - 1) / 0.6, 0, 1);
      phase += dt * (15 * w + 6 * run + 15 * max(0, walk - 1.6)); // 1.6 넘으면(빠른 달리기) 발을 더 빨리
      const s = sin(phase), c = cos(phase);
      if (w > 0.3 && (c > 0) !== (prevCos > 0)) { landing = max(landing, 0.6 + run * 0.4); stepCb?.(run); } // 발이 땅에 닿는 순간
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
        swingT = min(1, swingT + (dt * swingRate) / SWING_SEC);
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
      torso.rotation.y = s * 0.16 * w - pose[5];
      torso.rotation.z = c * 0.05 * w;
      chest.scale.set(1 - breathe * 0.012, 1 + breathe * 0.022, 1 - breathe * 0.012);

      // ── 팔: 걸을 땐 다리와 엇갈려 흔들고, 곡괭이질은 자세 채널을 따른다 ──
      const armA = (0.7 + run * 0.5) * w;
      const sw = swinging ? 1 : 0;
      const hopArms = hopT < 1 ? sin(hopT * Math.PI) : 0;
      arms[0].rotation.x = (1 - sw) * (-s * armA) + pose[2] - hopArms * 1.4;
      arms[0].rotation.z = 0.14 + hopArms * 0.5 + pose[3];
      arms[1].rotation.x = pose[0] + (1 - sw) * s * armA * 0.45 + breathe * 0.03;
      arms[1].rotation.z = -(0.16 + pose[6]);
      grip.rotation.x = pose[1]; grip.rotation.y = pose[8];

      // ── 연미복 꼬리: 걸으면 뒤로 살짝 들리고 걸음마다 흔들린다(광부 옷엔 도형이 없어 안 보인다) ──
      const tailT = w * (0.1 + run * 0.3) + abs(s) * 0.1 * w + hopArms * 0.4 + landing * 0.06;
      tails.rotation.x += (tailT - tails.rotation.x) * (1 - exp(-12 * dt));
      tails.rotation.z = c * 0.07 * w;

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
      lodPose.leg = legs[0].rotation.x; lodPose.a0 = arms[0].rotation.x; lodPose.a1 = arms[1].rotation.x;
      lodPose.gx = grip.rotation.x; lodPose.gy = grip.rotation.y; lodPose.z0 = arms[0].rotation.z; lodPose.z1 = arms[1].rotation.z; lodPose.y = y;
    },
  };
}

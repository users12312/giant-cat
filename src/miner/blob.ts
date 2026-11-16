// 게임 캐릭터 '말랑이'(blob): 옛 꼬마 광부(miner.ts)와 같은 약속(Miner)을 지킨다. 고르는 곳은 avatar.ts(?miner=old 면 옛 광부), 먼 거리 모양은 blobLod.ts.
// 모양 blobShape.ts(고양이 느낌 둥근 생물, 1000 삼각형 이하, 팀 색은 머리 위~등 털 얼룩, 그리기 1번 + 바닥 그림자 1번). 재질은 src/world/soft.ts 의 부드러운 음영.
// 동작은 모두 코드: 숨쉬기·깜빡임·두리번 / 뒤뚱 걷기(꼬리 살랑) / 달리기(앞으로 기울고 통통, 꼬리 크게·귀 뒤로) / 멈출 때 출렁 / 곡괭이질
// / 기쁨 깡충 / 던지기(조공) / 낚싯대 쥐기(fishPose: 던지기는 toss, 당기기는 swing 을 그대로 씀). 찌그러짐은 용수철이라 착지·타격 뒤에 젤리처럼 흔들리고, 귀·꼬리는 한 박자 늦게 통 튄다.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import type { Miner, Outfit } from './miner';
import { buildBlobGeos, BB, JOINT, PARENT, BK } from './blobShape';
import { soften } from '../world/soft';
import { PICK_HEAD } from './parts/colors';
import { getKit } from './parts/kit';
import { pickGeometry, pickMaterial, pickHalo, PICK_LOOKS, PICK_TILT } from './pickLook';

export type Blob = Miner;

export const U = RULES.miner.height * 0.85; // 몸 키 1 → 옛 광부 키의 85%(몸이 통통해서 같은 키면 화면을 너무 가림)
const { sin, cos, abs, min, max, exp, random, PI } = Math;
const lerp = THREE.MathUtils.lerp;
const ease = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

// ── 도형·재질(모든 말랑이가 함께 씀)
let geos: ReturnType<typeof buildBlobGeos> | null = null;
export const blobGeos = () => (geos ??= buildBlobGeos());
const lampU = { value: new THREE.Color(0.25, 0.22, 0.12) };
const mats = new Map<string, THREE.Material>();
/** 팀 색 × 곡괭이 등급마다 재질 하나(셰이더 프로그램은 하나) */
export function blobMaterial(team: number, pick = 0) {
  const pk = Math.min(PICK_HEAD.length - 1, Math.max(0, Math.floor(pick) || 0)), key = `${team}/${pk}`;
  let m = mats.get(key);
  if (m) return m;
  const uTeam = { value: furColor(team) }, uPick = { value: new THREE.Color(PICK_HEAD[pk]) }, uAmb = getKit().amb;
  const lm = new THREE.MeshLambertMaterial({ vertexColors: true });
  lm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTeam, uPick, uLamp: lampU, uAmb });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aKind;\nattribute vec2 aTeam;\nvarying float vKind;\nvarying vec2 vTeam;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvKind = aKind; vTeam = aTeam;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uTeam;\nuniform vec3 uPick;\nuniform vec3 uLamp;\nuniform float uAmb;\nvarying float vKind;\nvarying vec2 vTeam;')
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb = mix(diffuseColor.rgb, uTeam * vTeam.y, vTeam.x); // 팀 색 털 얼룩(경계는 꼭짓점 사이로 부드럽게 섞임)
if (vKind > 4.5) diffuseColor.rgb *= uPick;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${CAVE_LIFT}\nif (vKind > 1.5 && vKind < 2.5) totalEmissiveRadiance += uLamp;`);
  };
  lm.customProgramCacheKey = () => 'blob-v3';
  m = soften(lm, { wrap: 0.65, rim: 0.2, pastel: 0, grain: GRAIN, grainScale: 46 });
  mats.set(key, m);
  return m;
}
/** 굴 안 밝히기: 공용 kit.amb(기본 0.22)를 mapMine 이 굴 깊은 곳에서 올리면 그만큼 스스로 밝아짐(굴 점 조명을 끈 대신) */
export const CAVE_LIFT = 'totalEmissiveRadiance += diffuseColor.rgb * max(uAmb - 0.22, 0.0);';
/** 팀 색을 털빛으로: 아주 조금 가라앉힘(주황·파랑은 한눈에 구분되게 거의 그대로) */
export function furColor(team: number) {
  const c = new THREE.Color(team), hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return c.setHSL(hsl.h, hsl.s * 0.85, hsl.l * 0.95);
}
/** 결(섬유 잡음) 세기: 시험장 ?grain=0 으로 끄고 비교 */
const GRAIN = typeof location !== 'undefined' ? Number(new URLSearchParams(location.search).get('grain') ?? 0.07) : 0.07;

let shadowMat: THREE.MeshBasicMaterial | null = null;
export function shadowMaterial() {
  if (shadowMat) return shadowMat;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(0.55, 'rgba(0,0,0,0.26)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (shadowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x3a3a50, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
}

// ── 용수철: 목표로 가되 넘쳤다 돌아오며 멈춤(k 단단함, c 멈춤 힘)
interface Spring { x: number; v: number }
const sp = (): Spring => ({ x: 0, v: 0 });
function step(s: Spring, target: number, k: number, c: number, dt: number) {
  const n = dt > 0.034 ? 2 : 1, h = dt / n;
  for (let i = 0; i < n; i++) { s.v += (k * (target - s.x) - c * s.v) * h; s.x += s.v * h; }
}

// ── 손동작 자세 채널: 오른팔(곡괭이) 앞뒤 · 손목(곡괭이 각도) · 몸 기울기 · 늘어남(+)/찌그러짐(-) · 왼팔 앞뒤 · 몸 비틀기 · 오른팔 벌림 · 왼팔 벌림
const CH = 8;
const REST_MINER = [-0.35, 0.25, 0, 0, 0, 0, 0.05, 0];
const REST_BUTLER = [0, 0, 0, 0, 0, 0, 0, 0];
const REST_FISH = [-1.05, 0.3, 0.06, 0, -0.95, 0.12, -0.08, -0.22]; // 낚싯대: 두 손을 앞으로 모아 쥠(몸은 살짝 앞으로)
type Keys = [number, number[]][];
// 곡괭이질: 예비 동작(뒤로 젖히며 키가 늘어남) → 내려치기(앞으로 꾹 찌그러짐, 이 순간 타격) → 튕김
const SWING: Keys = [
  [0.45, [-3.0, 2.15, -0.22, 0.1, -2.6, 0.18, 0.12, -0.15]],
  [0.62, [-0.55, 2.45, 0.34, -0.16, -0.5, -0.12, 0, 0]],
  [0.76, [-0.85, 2.0, 0.2, -0.04, -0.7, -0.05, 0, 0]],
];
const SWING_SEC = 0.27, SWING_HIT = 0.62; // 옛 광부와 같은 빠르기(초)·타격 순간
// 던지기: 뒤로 젖힘 → 앞으로 휙(이 순간 손을 떠남) → 제자리
const TOSS: Keys = [
  [0.42, [0.95, 0, -0.2, 0.05, 0.4, 0.3, 0.1, 0]],
  [0.58, [-2.4, 0, 0.26, -0.08, -0.3, -0.25, 0, 0]],
  [0.75, [-1.9, 0, 0.12, 0, -0.1, -0.1, 0, 0]],
];
const TOSS_SEC = 0.55, TOSS_REL = 0.56;
const HOP_SEC = 0.62;
const HEAD_Y = 1.1; // 머리 위 자리(귀 끝 바로 위). 안전모가 없어 두 옷이 같다

export function createBlob(teamColor: number = RULES.duel.teamHat[0]): Blob {
  const G = blobGeos();
  const root = new THREE.Group();
  const inner = new THREE.Group(); inner.scale.setScalar(U); root.add(inner);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 16).rotateX(-PI / 2), shadowMaterial());
  shadow.position.y = 0.004; shadow.renderOrder = -1; root.add(shadow);

  const bones = JOINT.map(() => new THREE.Bone());
  bones.forEach((b, i) => {
    if (PARENT[i] < 0) b.position.copy(JOINT[i]);
    else { b.position.copy(JOINT[i]).sub(JOINT[PARENT[i]]); bones[PARENT[i]].add(b); }
  });
  let team = teamColor, pick = 0, wear: Outfit = 'miner';
  const mesh = new THREE.SkinnedMesh(G.miner, blobMaterial(team, pick));
  mesh.add(bones[BB.root]); inner.add(mesh);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.boundingSphere = G.miner.boundingSphere!.clone();
  const [rootB, foot0, foot1, bodyB, top, eyes, ear0, ear1, arm0, arm1, grip, tail0, tail1] = bones;
  const J = JOINT;
  const headSlot = new THREE.Group(); headSlot.position.set(0, HEAD_Y - J[BB.top].y, 0); top.add(headSlot);
  const back = new THREE.Group(); back.position.set(0, 0.36, -0.25); bodyB.add(back);
  const hand = new THREE.Group(); hand.position.copy(J[BB.grip]).sub(J[BB.arm1]); arm1.add(hand); // 낚싯대 쥐는 손(곡괭이 손잡이 자리)
  let fishing = false;
  // 단계별 곡괭이(?loop=2, pickLook.ts): 단계가 있으면 원래 곡괭이(grip 뼈에 묶인 것)는 숨기고, 손 자리에 단계 모양을 붙여 grip 각도를 따라가게 한다
  const pickSlot = new THREE.Group(); pickSlot.position.copy(hand.position); pickSlot.visible = false; arm1.add(pickSlot);
  let pickLv = 0, pickMesh: THREE.Mesh | null = null, halo: THREE.Sprite | null = null;
  const showPick = () => { pickSlot.visible = pickLv > 0 && !fishing && wear === 'miner'; grip.scale.setScalar(fishing || pickLv > 0 ? 0.001 : 1); };
  const lodPose = { leg: 0, a0: 0, a1: -0.3, gx: 0, gy: 0, z0: 0, z1: 0, y: 0 };

  // 상태
  let t = random() * 10, phase = 0, walk = 0, walkT = 0, prevSin = 0, prevY = 0, wasMoving = 0;
  const lean = sp(), squash = sp(), flop = sp(), rollS = sp(); // flop: 귀·꼬리가 한 박자 늦게 따라오는 용수철
  let rest = REST_MINER, act: Keys | null = null, actT = 1, actSec = 1, actK = 1, actCb: (() => void) | undefined, actDone = true;
  const from = rest.slice(), pose = rest.slice();
  let hopT = 1, hopLanded = true;
  let stepCb: ((run: number) => void) | null = null;
  let blinkIn = 1 + random() * 3, blinkT = 1, lookIn = 2 + random() * 3, lookYaw = 0, lookYawT = 0, lookTilt = 0, lookTiltT = 0;

  function keyPose(k: number) {
    let a = 0, pa = from;
    for (const [kk, p] of act!) {
      if (k <= kk) { const u = ease((k - a) / (kk - a)); for (let i = 0; i < CH; i++) pose[i] = lerp(pa[i], p[i], u); return; }
      a = kk; pa = p;
    }
    const u = ease((k - a) / (1 - a));
    for (let i = 0; i < CH; i++) pose[i] = lerp(pa[i], rest[i], u);
  }
  function start(keys: Keys, sec: number, hitK: number, cb?: () => void, rate = 1) {
    if (!actDone) { actDone = true; actCb?.(); } // 앞 동작이 타격·손 떠남 전에 끊기면 그 약속(광석 치기·츄르 날리기)은 지금 지킨다
    for (let i = 0; i < CH; i++) from[i] = pose[i];
    act = keys; actT = 0; actSec = sec / max(0.1, rate); actK = hitK; actCb = cb; actDone = false;
  }
  const setMat = () => { mesh.material = blobMaterial(team, pick); };

  return {
    root, lodPose,
    slots: { head: headSlot, back, hand },
    fishPose(on) {
      if (on === fishing) return;
      fishing = on;
      showPick(); // 낚시하는 동안 곡괭이는 손 속에 숨김
      rest = on ? REST_FISH : wear === 'butler' ? REST_BUTLER : REST_MINER;
    },
    showFull(v) { mesh.visible = v; },
    ownShadow(v) { shadow.visible = v; },
    setHatColor(c) { team = c; setMat(); },
    setPickTier(tier) { pick = tier; setMat(); },
    setPickLevel(lv) {
      lv = Math.min(10, Math.max(0, Math.round(lv) || 0));
      if (lv === pickLv) return;
      pickLv = lv;
      if (lv > 0) {
        const L = PICK_LOOKS[lv - 1];
        if (!pickMesh) { pickMesh = new THREE.Mesh(pickGeometry(lv), pickMaterial()); pickSlot.add(pickMesh); } else pickMesh.geometry = pickGeometry(lv);
        if (L.glow >= 0.4) { // 높은 단계: 머리 둘레 은은한 빛
          halo ??= pickHalo(); pickSlot.add(halo);
          halo.position.set(-Math.sin(PICK_TILT) * 0.35 * L.s - 0.03, Math.cos(PICK_TILT) * 0.35 * L.s, 0); halo.scale.setScalar(0.42 * L.s); (halo.material as THREE.SpriteMaterial).color.setHex(L.head);
        } else if (halo) pickSlot.remove(halo);
      }
      showPick();
    },
    setOutfit(o) {
      wear = o === 'butler' ? 'butler' : 'miner';
      mesh.geometry = wear === 'butler' ? G.butler : G.miner;
      rest = fishing ? REST_FISH : wear === 'butler' ? REST_BUTLER : REST_MINER;
      showPick();
    },
    outfit: () => wear,
    setHairColor() { /* 말랑이는 머리카락이 없다(약속만 지킴) */ },
    setWalk(v) { walkT = max(0, v); },
    swing(onImpact, rate = 1) { start(SWING, SWING_SEC, SWING_HIT, onImpact, rate); },
    toss(onRelease, rate = 1) { start(TOSS, TOSS_SEC, TOSS_REL, onRelease, rate); },
    hop() { hopT = 0; hopLanded = false; },
    onStep(cb) { stepCb = cb; },
    setNight(n) { lampU.value.setRGB(0.25 + n * 1.6, 0.22 + n * 1.4, 0.12 + n * 0.7); },
    update(dt) {
      dt = min(dt, 0.1); t += dt;
      walk += (walkT - walk) * (1 - exp(-10 * dt));
      const w = min(1, walk), run = clamp01((walk - 1) / 0.6);
      // 걸음: 짧은 다리라 빠른 종종걸음. 1.6 넘으면 발만 더 빨리
      phase += dt * (10.5 * w + 5 * run + 8 * max(0, walk - 1.6));
      const s = sin(phase), c = cos(phase);
      if (w > 0.25 && (s > 0) !== (prevSin > 0)) { squash.v -= (1.35 + run * 1.6) * w; flop.v -= 0.8 * w; stepCb?.(run); } // 발이 땅에 닿을 때 꾹(귀·꼬리도 톡)
      prevSin = s;
      // 멈출 때: 달리던 기울기가 용수철이라 앞으로 쏠렸다 돌아옴 + 한 번 출렁
      if (wasMoving > 0.6 && walkT < 0.05) { squash.v -= 1.6 * wasMoving; flop.v += 3 * wasMoving; }
      wasMoving = walkT < 0.05 ? 0 : max(wasMoving, w + run);

      // ── 손동작(곡괭이질·던지기)
      let acting = false;
      if (actT < 1 && act) {
        actT = min(1, actT + dt / actSec); keyPose(actT); acting = true;
        if (!actDone && actT >= actK) {
          actDone = true; actCb?.();
          if (act === SWING) { squash.v -= 3.2; flop.v -= 5; lean.v += 1.5; } else { flop.v += 4; }
        }
        if (actT >= 1) act = null;
      } else for (let i = 0; i < CH; i++) pose[i] += (rest[i] - pose[i]) * (1 - exp(-10 * dt));

      // ── 깡충: 웅크림 → 쭉 늘어나며 뜀 → 착지 찌그러짐(용수철)
      let hopY = 0, hopS = 0, hopArms = 0;
      if (hopT < 1) {
        hopT = min(1, hopT + dt / HOP_SEC);
        const crouch = 0.2, land = 0.82;
        if (hopT < crouch) hopS = -0.16 * ease(hopT / crouch);
        else if (hopT < land) {
          const u = (hopT - crouch) / (land - crouch);
          hopY = sin(u * PI) * 0.34; hopS = 0.13 * (1 - u) * (1 - u) + 0.04 * u * u; hopArms = sin(u * PI);
        } else if (!hopLanded) { hopLanded = true; squash.v -= 5; flop.v -= 4; }
      }

      // ── 용수철 갱신
      const breathe = sin(t * 2.3) * (1 - w);
      step(squash, 0.012 * breathe, 260, 9, dt);
      step(lean, 0.1 * w + 0.2 * run, 70, 7, dt);
      step(rollS, s * 0.1 * w * (1 - run * 0.4), 120, 14, dt);
      const bob = abs(s) * (0.035 + run * 0.05) * w;
      const y = bob + hopY, vy = (y - prevY) / max(dt, 1e-3); prevY = y;
      step(flop, -0.3 * run - 0.05 * w + vy * -0.08, 90, 6, dt);

      // ── 몸 전체: 찌그러짐·늘어남(부피 유지)
      const sy = max(0.6, 1 + squash.x + pose[3] + hopS);
      rootB.position.y = y;
      rootB.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
      const sh = 1 - y * 0.9;
      shadow.scale.set(0.33 * U * sh, 1, 0.29 * U * sh);

      // ── 발: 앞뒤로 종종, 앞으로 나갈 때 살짝 들기
      const stride = (0.07 + run * 0.06) * w, lift = (0.05 + run * 0.05) * w;
      foot0.position.z = J[BB.foot0].z + s * stride; foot0.position.y = J[BB.foot0].y + max(0, c) * lift;
      foot1.position.z = J[BB.foot1].z - s * stride; foot1.position.y = J[BB.foot1].y + max(0, -c) * lift;
      foot0.rotation.x = -c * 0.35 * w; foot1.rotation.x = c * 0.35 * w;

      // ── 몸: 앞으로 기울기(용수철) + 뒤뚱(좌우) + 비틀기
      bodyB.rotation.x = lean.x + pose[2] + (hopT < 1 ? -0.08 * hopArms : 0);
      bodyB.rotation.z = rollS.x + sin(t * 0.9) * 0.02 * (1 - w);
      bodyB.rotation.y = s * 0.08 * w + pose[5];

      // ── 팔: 걸을 땐 발과 엇갈려 흔들고, 달리면 뒤로 젖혀 파닥, 깡충엔 만세
      const armA = (0.55 + run * 0.4) * w, k = acting ? 1 : 0;
      const runBack = run * 0.5;
      arm0.rotation.x = (1 - k) * (-s * armA + runBack) + pose[4] - hopArms * 0.4;
      arm0.rotation.z = 0.12 + run * 0.25 + hopArms * 1.5 + pose[7] + breathe * 0.03;
      arm1.rotation.x = pose[0] + (1 - k) * (s * armA * (wear === 'miner' ? 0.4 : 1) + runBack * 0.6) - hopArms * 0.3;
      arm1.rotation.z = -(0.12 + run * 0.2 + hopArms * (wear === 'miner' ? 0.6 : 1.5) + pose[6]) - breathe * 0.03;
      grip.rotation.x = pose[1]; pickSlot.rotation.x = pose[1];

      // ── 머리 쪽(위 뼈): 살짝 더 휘고, 가만히 있으면 두리번
      if (w < 0.05 && !acting && hopT >= 1) {
        lookIn -= dt;
        if (lookIn <= 0) {
          lookYawT = random() < 0.35 ? 0 : (random() - 0.5) * 1.1;
          lookTiltT = (random() - 0.5) * 0.3;
          lookIn = 1.5 + random() * 3;
        }
      } else { lookYawT = 0; lookTiltT = 0; }
      const kl = 1 - exp(-5 * dt);
      lookYaw += (lookYawT - lookYaw) * kl; lookTilt += (lookTiltT - lookTilt) * kl;
      top.rotation.x = (lean.x + pose[2]) * 0.4 + abs(c) * 0.03 * w;
      top.rotation.y = lookYaw - bodyB.rotation.y * 0.6;
      top.rotation.z = lookTilt - rollS.x * 0.5;
      // 귀: 달리면 뒤로 눕고, 착지·타격 땐 한 박자 늦게 앞뒤로 통(뿌리가 머리 속이라 조금 움직여도 안 떨어져 보임)
      const fl = max(-0.45, min(0.35, flop.x * 0.75));
      ear0.rotation.x = fl; ear1.rotation.x = fl * 0.9;
      ear0.rotation.z = -0.06 * run + fl * 0.15; ear1.rotation.z = 0.06 * run - fl * 0.15;
      // 꼬리: 걸으면 걸음 반 박자로 좌우 살랑(달리면 크게), 가만히 있으면 천천히. 끝 마디는 늦게 따라옴. 착지 땐 아래로 통
      const wagA = (0.28 + 0.3 * run) * w, idleA = 0.14 * (1 - w), hp = phase * 0.5, it = t * 1.4;
      tail0.rotation.y = sin(hp) * wagA + sin(it) * idleA;
      tail1.rotation.y = sin(hp - 0.9) * wagA * 0.9 + sin(it - 0.8) * idleA * 1.2;
      tail0.rotation.x = max(-0.4, min(0.4, flop.x * 0.6)) + 0.12 * run;
      tail1.rotation.x = max(-0.4, min(0.4, flop.x * 0.4));

      // ── 눈 깜빡임(가끔 두 번)
      blinkIn -= dt;
      if (blinkIn <= 0) { blinkT = 0; blinkIn = random() < 0.2 ? 0.22 : 2 + random() * 3.5; }
      if (blinkT < 1) blinkT = min(1, blinkT + dt / 0.13);
      eyes.scale.y = blinkT < 1 ? max(0.1, abs(blinkT * 2 - 1)) : 1;

      lodPose.leg = foot0.rotation.x; lodPose.a0 = arm0.rotation.x; lodPose.a1 = arm1.rotation.x;
      lodPose.gx = grip.rotation.x; lodPose.z0 = arm0.rotation.z; lodPose.z1 = arm1.rotation.z; lodPose.y = y * U;
    },
  };
}

export { BK };

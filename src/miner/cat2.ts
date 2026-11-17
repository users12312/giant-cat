// 새 광부 고양이(cat2): Tripo 모델(public/models/miner-cat*.glb, 만드는 곳 tools/blender/build_miner_cat.sh)에 뼈대 14개를 넣고 동작은 모두 코드로.
// Miner 약속(miner.ts)을 지켜 말랑이(blob.ts)와 갈아 끼울 수 있다. 먼저 loadCat2() 를 기다린 뒤 createCat2Miner(팀 색).
// 그리기: 몸 1번(조각을 한 메시로 합친 뼈 있는 도형) + 곡괭이 1번 + 바닥 그림자 1번. 중간·멀리는 cat2Lod.ts(인스턴싱).
// 움직임(숫자는 rules.cat2Anim): 숨쉬기 출렁·귀 가끔 쫑긋·꼬리 살랑·깜빡임·두리번 / 걷기·달리기(앞으로 기울고 통통, 좌우 뒤뚱, 팔 휘적, 발 종종)
//  / 멈추면 앞으로 쏠렸다 출렁 / 깡충·점프(웅크림 → 쭉 늘어남 → 착지 납작) / 곡괭이질 / 던지기 / 기뻐하기(만세 통통, ^^ 눈) / 낚싯대 자세.
// 출렁임은 용수철: 찌그러짐·기울기·윗몸(한 박자 늦게 따라옴)·귀꼬리가 각각 넘쳤다 돌아오며 멈춘다.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RULES } from '../../shared/rules';
import type { Miner, Outfit } from './miner';
import { U, shadowMaterial } from './blob';
import { pickGeometry, pickMaterial, pickHalo, PICK_LOOKS, PICK_TILT } from './pickLook';
import { cat2Assets } from './cat2Load';
import { cat2NearMaterial } from './cat2Mat';
import { CH, REST_MINER, REST_BUTLER, REST_FISH, SWING, TOSS, type Keys, spring, stepSpring, keyPose, ease, clamp01 } from './cat2Pose';

export interface Cat2Miner extends Miner {
  /** 기뻐하기(먹이고 난 뒤): 만세하며 통통 세 번, 눈은 ^^ */
  cheer(): void;
  /** 큰 점프(hop 보다 높고 길다) */
  jump(): void;
  setPickLevel(level: number): void;
  /** 진짜 뼈 있는 몸(확인용: 삼각형 수 등) */
  body: THREE.SkinnedMesh;
}

const A = RULES.cat2Anim;
const { sin, cos, abs, min, max, exp, random, PI, sqrt } = Math;
const HEAD_Y = 1.1; // 머리 위 꾸미기 자리(귀 끝 바로 위, 모델 단위)
const rnd = (a: number, b: number) => a + random() * (b - a);

export function createCat2Miner(teamColor: number = RULES.duel.teamHat[0]): Cat2Miner {
  const a = cat2Assets();
  const root = new THREE.Group();
  const inner = new THREE.Group(); inner.scale.setScalar(U); root.add(inner);
  const model = cloneSkinned(a.scene); inner.add(model);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 16).rotateX(-PI / 2), shadowMaterial());
  shadow.position.y = 0.004; shadow.renderOrder = -1; root.add(shadow);

  let body: THREE.SkinnedMesh | null = null;
  model.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) body = o as THREE.SkinnedMesh; });
  const mesh = body as unknown as THREE.SkinnedMesh;
  const M = cat2NearMaterial(a);
  mesh.material = M.mat;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.55, -0.1), 0.85); // 움직여도 넉넉히(뼈 따라 다시 재지 않음)
  const bone = (n: string) => { const b = model.getObjectByName(n); if (!b) throw new Error('cat2: 뼈 없음 ' + n); return b; };
  const rootB = bone('root'), low = bone('body_low'), midB = bone('body_mid'), top = bone('body_top');
  const earL = bone('ear_L'), earR = bone('ear_R'), armL = bone('arm_L'), armR = bone('arm_R'), hand = bone('hand_R');
  const footL = bone('foot_L'), footR = bone('foot_R'), tail1 = bone('tail_1'), tail2 = bone('tail_2'), tail3 = bone('tail_3');
  const fL0 = footL.position.clone(), fR0 = footR.position.clone(), r0 = rootB.position.clone();

  // 꾸미기 자리: 머리 위(body_top 기준), 등(가방), 손(낚싯대·곡괭이)
  const headSlot = new THREE.Group(); top.add(headSlot);
  root.updateMatrixWorld(true);
  const topW = new THREE.Vector3(); top.getWorldPosition(topW); inner.worldToLocal(topW);
  headSlot.position.set(0, HEAD_Y - topW.y, 0);
  const back = new THREE.Group(); back.position.set(0, 0.04, -0.3); midB.add(back);
  const handSlot = new THREE.Group(); hand.add(handSlot);
  const pickSlot = new THREE.Group(); hand.add(pickSlot);

  // 곡괭이: 단계 모양(pickLook.ts). 0 단계(원래 곡괭이)는 등급에 맞는 단계 모양으로 대신
  let team = teamColor, tier = 0, pickLv = 0, wear: Outfit = 'miner', fishing = false, full = true;
  let pickMesh: THREE.Mesh | null = null, halo: THREE.Sprite | null = null;
  function showPick() {
    const lv = pickLv > 0 ? pickLv : [1, 4, 6, 8][min(3, max(0, tier))];
    const L = PICK_LOOKS[lv - 1];
    if (!pickMesh) { pickMesh = new THREE.Mesh(pickGeometry(lv), pickMaterial()); pickSlot.add(pickMesh); } else pickMesh.geometry = pickGeometry(lv);
    if (L.glow >= 0.4) {
      halo ??= pickHalo(); pickSlot.add(halo);
      halo.position.set(-sin(PICK_TILT) * 0.35 * L.s - 0.03, cos(PICK_TILT) * 0.35 * L.s, 0); halo.scale.setScalar(0.42 * L.s);
      (halo.material as THREE.SpriteMaterial).color.setHex(L.head);
    } else if (halo) pickSlot.remove(halo);
    pickSlot.visible = full && !fishing && wear === 'miner';
  }
  const setTeam = () => { M.rival.value = team === RULES.duel.teamHat[1] ? 1 : 0; };
  setTeam(); showPick();

  const lodPose = { leg: 0, a0: 0, a1: 0, gx: 0, gy: 0, z0: 0, z1: 0, y: 0 };

  // ── 상태
  let t = random() * 10, phase = 0, walk = 0, walkT = 0, prevSin = 0, prevY = 0, wasMoving = 0;
  const squash = spring(), lean = spring(), roll = spring(), flop = spring(), wobX = spring(), wobZ = spring();
  let rest = REST_MINER, act: Keys | null = null, actT = 1, actSec = 1, actK = 1, actCb: (() => void) | undefined, actDone = true;
  const from = rest.slice(), pose = rest.slice();
  let jumpT = 1, jumpSec: number = A.hopSec, jumpH: number = A.hopHeight, landed = true, cheerT = 1, cheerPrev = 0;
  let stepCb: ((run: number) => void) | null = null;
  let blinkIn = rnd(1, 3), blinkT = 1, lookIn = rnd(2, 5), lookYaw = 0, lookYawT = 0, lookTilt = 0, lookTiltT = 0;
  let twitchIn = rnd(A.earTwitchMin, A.earTwitchMax), twitchT = 1, twitchSide = 1;

  function start(keys: Keys, sec: number, hitK: number, cb?: () => void, rate = 1) {
    if (!actDone) { actDone = true; actCb?.(); } // 앞 동작이 타격·손 떠남 전에 끊기면 그 약속은 지금 지킨다
    for (let i = 0; i < CH; i++) from[i] = pose[i];
    act = keys; actT = 0; actSec = sec / max(0.1, rate); actK = hitK; actCb = cb; actDone = false;
  }
  function leap(sec: number, h: number) { jumpT = 0; jumpSec = sec; jumpH = h; landed = false; }

  return {
    root, lodPose, body: mesh,
    slots: { head: headSlot, back, hand: handSlot },
    fishPose(on) { if (on === fishing) return; fishing = on; rest = on ? REST_FISH : wear === 'butler' ? REST_BUTLER : REST_MINER; showPick(); },
    showFull(v) { full = v; mesh.visible = v; showPick(); },
    ownShadow(v) { shadow.visible = v; },
    setHatColor(c) { team = c; setTeam(); },
    setPickTier(x) { tier = Math.floor(x) || 0; showPick(); },
    setPickLevel(lv) { lv = min(10, max(0, Math.round(lv) || 0)); if (lv !== pickLv) { pickLv = lv; showPick(); } },
    setOutfit(o) { wear = o === 'butler' ? 'butler' : 'miner'; rest = fishing ? REST_FISH : wear === 'butler' ? REST_BUTLER : REST_MINER; showPick(); },
    outfit: () => wear,
    setHairColor() { /* 털 고양이라 머리카락이 없다(약속만 지킴) */ },
    setWalk(v) { walkT = max(0, v); },
    swing(onImpact, rate = 1) { start(SWING, A.swingSec, A.swingHit, onImpact, rate); },
    toss(onRelease, rate = 1) { start(TOSS, A.tossSec, A.tossRel, onRelease, rate); },
    hop() { leap(A.hopSec, A.hopHeight); },
    jump() { leap(A.jumpSec, A.jumpHeight); },
    cheer() { cheerT = 0; cheerPrev = 0; },
    onStep(cb) { stepCb = cb; },
    setNight() { /* 등불이 없다(굴 안 밝기는 재질의 kit.amb 가 따라감) */ },
    update(dt) {
      dt = min(dt, 0.1); t += dt;
      walk += (walkT - walk) * (1 - exp(-A.walkEase * dt));
      const w = min(1, walk), run = clamp01((walk - 1) / 0.6);
      phase += dt * (A.stepRate * w + A.stepRateRun * run + A.stepRateSprint * max(0, walk - 1.6));
      const s = sin(phase), c = cos(phase);
      if (w > 0.25 && (s > 0) !== (prevSin > 0)) { // 발이 땅에 닿음: 꾹 + 귀꼬리 톡 + 윗몸 살짝 흔들
        squash.v -= (A.stepSquash + run * A.stepSquashRun) * w; flop.v -= 0.8 * w; wobZ.v += (s > 0 ? 1 : -1) * 0.6 * w;
        stepCb?.(run);
      }
      prevSin = s;
      if (wasMoving > 0.6 && walkT < 0.05) { // 멈춤: 앞으로 쏠렸다(기울기 용수철이 넘쳐) 뒤로 출렁
        lean.v += A.stopLurch * wasMoving; squash.v -= A.stopSquash * wasMoving; flop.v += A.stopFlop * wasMoving;
      }
      wasMoving = walkT < 0.05 ? 0 : max(wasMoving, w + run);

      // ── 손동작(곡괭이질·던지기)
      let acting = false;
      if (actT < 1 && act) {
        actT = min(1, actT + dt / actSec); keyPose(act, actT, from, rest, pose); acting = true;
        if (!actDone && actT >= actK) {
          actDone = true; actCb?.();
          if (act === SWING) { squash.v -= 3.4; flop.v -= 5; lean.v += 1.6; wobX.v += 2.5; } else { flop.v += 4; wobX.v -= 1.5; }
        }
        if (actT >= 1) act = null;
      } else for (let i = 0; i < CH; i++) pose[i] += (rest[i] - pose[i]) * (1 - exp(-10 * dt));

      // ── 깡충·점프: 웅크림 → 쭉 늘어나며 뜀(팔 만세) → 착지 납작
      let hopY = 0, hopS = 0, up = 0;
      if (jumpT < 1) {
        jumpT = min(1, jumpT + dt / jumpSec);
        const crouch = 0.2, land = 0.82;
        if (jumpT < crouch) hopS = -A.crouch * ease(jumpT / crouch);
        else if (jumpT < land) {
          const u = (jumpT - crouch) / (land - crouch);
          hopY = sin(u * PI) * jumpH; hopS = 0.14 * (1 - u) * (1 - u) + 0.05 * u * u; up = sin(u * PI);
        } else if (!landed) { landed = true; squash.v -= A.landSquash * (0.6 + jumpH); flop.v -= 4; wobX.v -= 2; }
      }
      // ── 기뻐하기: 통통 세 번(바닥에 닿을 때마다 꾹) + 만세 흔들기
      let cheerY = 0, cheer = 0;
      if (cheerT < 1) {
        cheerT = min(1, cheerT + dt / A.cheerSec);
        cheer = min(1, cheerT * 8, (1 - cheerT) * 6);
        const b = (cheerT * A.cheerHops) % 1, k = Math.floor(cheerT * A.cheerHops);
        cheerY = sin(b * PI) * A.cheerHeight * (1 - cheerT * 0.4) * cheer;
        if (k !== cheerPrev) { cheerPrev = k; squash.v -= 3; flop.v += 3; }
      }

      // ── 용수철
      const breathe = sin(t * A.breatheHz) * (1 - w);
      stepSpring(squash, A.breathe * breathe, A.squashK, A.squashC, dt);
      stepSpring(lean, A.leanWalk * w + A.leanRun * run, A.leanK, A.leanC, dt);
      stepSpring(roll, s * A.waddle * w * (1 - run * 0.4), A.rollK, A.rollC, dt);
      stepSpring(wobX, lean.x, A.wobK, A.wobC, dt);
      stepSpring(wobZ, roll.x, A.wobK, A.wobC, dt);
      const y = abs(s) * (A.bob + run * A.bobRun) * w + hopY + cheerY, vy = (y - prevY) / max(dt, 1e-3); prevY = y;
      stepSpring(flop, -0.3 * run - 0.05 * w + vy * -0.08, 90, 6, dt);

      // ── 몸 전체: 찌그러짐·늘어남(부피 유지, 발바닥 기준)
      const sy = max(0.6, 1 + squash.x + pose[3] + hopS);
      rootB.position.set(r0.x, r0.y + y, r0.z);
      rootB.scale.set(1 / sqrt(sy), sy, 1 / sqrt(sy));
      const sh = 1 - y * 0.9;
      shadow.scale.set(0.33 * U * sh, 1, 0.3 * U * sh);

      // ── 발: 앞뒤 종종 + 앞으로 나갈 때 살짝 들기. 공중에선 대롱
      const stride = (A.stride + run * A.strideRun) * w, lift = (A.footLift + run * A.footLiftRun) * w;
      footL.position.set(fL0.x, fL0.y + max(0, c) * lift, fL0.z + s * stride);
      footR.position.set(fR0.x, fR0.y + max(0, -c) * lift, fR0.z - s * stride);
      footL.rotation.x = -c * 0.35 * w + up * 0.35; footR.rotation.x = c * 0.35 * w + up * 0.35;

      // ── 몸: 아래 등뼈가 앞으로 기울기·뒤뚱·비틀기, 가운데·위 등뼈는 한 박자 늦게(출렁)
      low.rotation.x = lean.x + pose[2] - 0.08 * up;
      low.rotation.z = roll.x + sin(t * 0.9) * 0.02 * (1 - w);
      low.rotation.y = s * 0.08 * w + pose[5] + sin(cheerT * PI * 2) * 0.25 * cheer;
      const jx = (wobX.x - lean.x) * A.wobGain, jz = (wobZ.x - roll.x) * A.wobGain;
      midB.rotation.x = jx * 0.5; midB.rotation.z = jz * 0.5;

      // ── 팔: 걸을 땐 발과 엇갈려 흔들고, 달리면 옆으로 들어 휘적, 뛰면 만세, 기쁘면 만세 흔들기
      const armA = (A.armSwing + run * A.armSwingRun) * w, k = acting ? 1 : 0;
      const flail = run * A.flailOut, wave = sin(phase * 2) * A.flailWave * run;
      const cheerArm = cheer * (2.3 + sin(t * 16) * 0.35);
      const miner = wear === 'miner' && !fishing;
      armL.rotation.x = (1 - k) * (-s * armA + run * 0.35) + pose[4] - up * 0.4 - cheer * 0.2;
      armL.rotation.z = A.armOut + flail + wave + up * 1.6 + pose[7] + breathe * 0.03 + cheerArm;
      armR.rotation.x = pose[0] + (1 - k) * (s * armA * (miner ? 0.45 : 1) + run * 0.25) - up * 0.3 - cheer * 0.2;
      armR.rotation.z = -(A.armOut + flail * (miner ? 0.55 : 1) - wave * (miner ? 0.5 : 1) + up * (miner ? 0.6 : 1.6) + pose[6] + cheerArm * (miner ? 0.7 : 1)) - breathe * 0.03;
      hand.rotation.x = pose[1];

      // ── 머리 쪽(위 등뼈): 출렁 + 가만히 있으면 두리번
      if (w < 0.05 && !acting && jumpT >= 1 && cheerT >= 1) {
        lookIn -= dt;
        if (lookIn <= 0) { lookYawT = random() < 0.35 ? 0 : (random() - 0.5) * 1.1; lookTiltT = (random() - 0.5) * 0.3; lookIn = rnd(1.5, 4.5); }
      } else { lookYawT = 0; lookTiltT = 0; }
      const kl = 1 - exp(-5 * dt);
      lookYaw += (lookYawT - lookYaw) * kl; lookTilt += (lookTiltT - lookTilt) * kl;
      top.rotation.x = (lean.x + pose[2]) * 0.3 + jx + abs(c) * 0.03 * w;
      top.rotation.y = lookYaw - low.rotation.y * 0.6;
      top.rotation.z = lookTilt - roll.x * 0.5 + jz;

      // ── 귀: 출렁 따라 앞뒤로 통(달리면 뒤로 눕힘), 가끔 한쪽만 쫑긋, 기쁘면 쫑긋 세움
      const fl = max(-0.5, min(0.4, flop.x * A.earFlop)) + cheer * 0.15;
      twitchIn -= dt;
      if (twitchIn <= 0 && w < 0.3) { twitchT = 0; twitchSide = random() < 0.5 ? 1 : -1; twitchIn = rnd(A.earTwitchMin, A.earTwitchMax); }
      let tw = 0;
      if (twitchT < 1) { twitchT = min(1, twitchT + dt / 0.28); tw = sin(twitchT * PI * 2) * (1 - twitchT) * A.earTwitch; }
      earL.rotation.x = fl; earR.rotation.x = fl * 0.9;
      earL.rotation.z = -0.08 * run + fl * 0.15 + (twitchSide > 0 ? tw : 0);
      earR.rotation.z = 0.08 * run - fl * 0.15 - (twitchSide < 0 ? tw : 0);

      // ── 꼬리: 걸음 반 박자로 좌우 살랑(달리면 크게), 가만히 있으면 천천히, 기쁘면 빨리·위로. 끝 마디는 늦게 따라옴
      const wagA = (A.tailWag + A.tailWagRun * run) * w, idleA = A.tailIdle * (1 - w), hp = phase * 0.5, it = t * 1.4, ct = t * 11;
      tail1.rotation.y = sin(hp) * wagA + sin(it) * idleA + sin(ct) * 0.3 * cheer;
      tail2.rotation.y = sin(hp - 0.9) * wagA * 0.9 + sin(it - 0.8) * idleA * 1.2 + sin(ct - 0.9) * 0.35 * cheer;
      tail3.rotation.y = sin(hp - 1.8) * wagA * 0.8 + sin(it - 1.6) * idleA * 1.3 + sin(ct - 1.8) * 0.4 * cheer;
      tail1.rotation.x = max(-0.4, min(0.4, flop.x * 0.6)) + 0.12 * run + 0.35 * cheer;
      tail2.rotation.x = max(-0.4, min(0.4, flop.x * 0.4)) + 0.1 * cheer;

      // ── 눈: 깜빡임(가끔 두 번), 기쁘면 ^^
      blinkIn -= dt;
      if (blinkIn <= 0) { blinkT = 0; blinkIn = random() < A.doubleBlink ? 0.24 : rnd(A.blinkMin, A.blinkMax); }
      if (blinkT < 1) blinkT = min(1, blinkT + dt / A.blinkSec);
      const bl = blinkT < 1 ? 1 - abs(blinkT * 2 - 1) : 0;
      M.blink.value = max(bl, cheer); M.smile.value = cheer;

      // 중간·먼 단계가 따라 할 자세(cat2Lod.ts)
      lodPose.leg = low.rotation.z; lodPose.gx = low.rotation.x; lodPose.gy = sy - 1; lodPose.y = y * U;
      lodPose.a0 = armL.rotation.x; lodPose.a1 = armR.rotation.x; lodPose.z0 = armL.rotation.z; lodPose.z1 = armR.rotation.z;
    },
  };
}

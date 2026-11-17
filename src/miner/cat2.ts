// 새 광부 고양이(cat2): Tripo 모델(public/models/miner-cat*.glb, 만드는 곳 tools/blender/build_miner_cat.sh)에 뼈대 21개, 동작은 모두 코드로.
// Miner 약속(miner.ts)을 지켜 말랑이(blob.ts)와 갈아 끼울 수 있다. 먼저 loadCat2() 를 기다린 뒤 createCat2Miner(팀 색).
// 그리기: 몸 1번(조각을 한 메시로 합친 뼈 있는 도형) + 곡괭이 1번. 바닥 그림자·든 꼬리·중간·멀리는 lod.ts + cat2Lod.ts + cat2Tails.ts 가 한꺼번에.
// 층(설계 docs/꼬리잡기-설계.md 3장, 숫자 rules.cat2Anim):
//  cat2Move 걷기·가속도 기울기·출발/정지·숨·무게·작은 짓 / cat2Tail 꼬리 5마디 사슬·꼬리 상태·든 꼬리 / cat2Face 눈·시선
//  / cat2Mood 감정 6가지·성격 / cat2Act 놀이 동작(덮치기·성공·빗나감·뺏김·구르기·기뻐하기·풀죽기·점프) / 여기서 뼈에 모아 넣음.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RULES } from '../../shared/rules';
import type { Miner, Outfit } from './miner';
import { U, shadowMaterial } from './blob';
import { pickGeometry, pickMaterial, pickHalo, PICK_LOOKS, PICK_TILT } from './pickLook';
import { cat2Assets } from './cat2Load';
import { cat2NearMaterial } from './cat2Mat';
import { measureCat2 } from './cat2Cos';
import { tailAttrs } from './cat2CosStripe';
import { CH, REST_MINER, REST_BUTLER, REST_FISH, SWING, TOSS, type Keys, spring, sp, keyPose, clamp, rnd } from './cat2Pose';
import { Move } from './cat2Move';
import { Face } from './cat2Face';
import { Tail, type TailState } from './cat2Tail';
import { MoodMix, makeTraits, type Cat2Mood, type Traits, type Kind } from './cat2Mood';
import { Acts } from './cat2Act';
import { cat2Register } from './cat2Tails';

export type { Cat2Mood, TailState };
export interface Cat2Miner extends Miner {
  /** 기뻐하기(먹이고 난 뒤·이김): 만세하며 통통 세 번, 눈은 ^^ */
  cheer(): void;
  /** 짐·실망: 한숨 쉬고 귀·꼬리 처짐(잠깐). 계속 처져 있게 하려면 setMood('sad') */
  sad(): void;
  /** 큰 점프(hop 보다 높고 길다): 웅크림 → 늘어남 → 착지 납작 + 귀 파닥 */
  jump(): void;
  setPickLevel(level: number): void;
  /** 꼬리: 'on' 있음 · 'stub' 뭉툭(뺏김) · 'grow' 다시 자람(0.4초 뒤 'on') */
  setTail(s: TailState): void;
  /** 든 꼬리 수(0~3, 엉덩이에 달려 출렁). gold = 마지막 하나가 황금 꼬리 */
  setCarried(n: number, gold?: boolean): void;
  /** 덮치기 시작(예비 0.12 → 돌진 0.25초). 돌진 중·끝에 grabHit/grabMiss 를 부르면 이어서, 안 부르면 그냥 착지 */
  lunge(): void;
  grabHit(): void;
  grabMiss(): void;
  /** 꼬리 뺏김: 펄쩍 + 뒤돌아봄 + 뭉툭 꼬리 부풂(꼬리 상태는 setTail 로 따로) */
  stolen(): void;
  /** 구르기(세상 기준 밀린 방향): 데굴 → 대자로 누움 → 오뚝이처럼 일어남(1.3초) */
  tumble(dx: number, dz: number): void;
  setMood(m: Cat2Mood): void;
  /** 볼 곳(세상 좌표) 또는 null(스스로 두리번) */
  lookAt(p: THREE.Vector3 | null): void;
  /** 보호 중 깜빡임 */
  setSafe(on: boolean): void;
  /** 가속도 기울기용 속도(m/초, 세상 기준)와 바라보는 각. 안 부르면 setWalk·root 회전으로 어림 */
  setMotion(m: { vx: number; vz: number; facing: number }): void;
  /** 든 꼬리를 세상 변환으로(cat2Tails.ts 가 부름). kinds: 0 주황 · 1 회색 · 2 황금 */
  tailMats(out: THREE.Matrix4[], kinds: number[]): number;
  traits: Traits;
  /** 진짜 뼈 있는 몸(확인용: 삼각형 수 등) */
  body: THREE.SkinnedMesh;
}

const A = RULES.cat2Anim;
const { sin, abs, min, max, PI, sqrt } = Math;
const HEAD_Y = 1.1; // 머리 위 꾸미기 자리(귀 끝 바로 위, 모델 단위)
const _up = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _m3 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const _e = new THREE.Euler(), _p2 = new THREE.Vector3(), _q2 = new THREE.Quaternion(), _s2 = new THREE.Vector3();
/** from(조상) 기준 obj 의 변환(가운데 부모들의 위치·회전·크기를 지금 값으로) */
function localTo(from: THREE.Object3D, obj: THREE.Object3D, out: THREE.Matrix4) {
  out.identity();
  for (let o: THREE.Object3D | null = obj; o && o !== from; o = o.parent) { o.updateMatrix(); out.premultiply(o.matrix); }
  return out;
}

export function createCat2Miner(teamColor: number = RULES.duel.teamHat[0], kind?: Kind): Cat2Miner {
  const a = cat2Assets();
  const tr = makeTraits(kind);
  const root = new THREE.Group();
  const inner = new THREE.Group(); inner.scale.setScalar(U * tr.size); root.add(inner);
  const model = cloneSkinned(a.scene); inner.add(model);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 16).rotateX(-PI / 2), shadowMaterial());
  shadow.position.y = 0.004; shadow.renderOrder = -1; root.add(shadow);

  let body: THREE.SkinnedMesh | null = null;
  model.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) body = o as THREE.SkinnedMesh; });
  const mesh = body as unknown as THREE.SkinnedMesh;
  tailAttrs(mesh, measureCat2(mesh).line); // 꼬리 옅은 띠 자리(도형마다 한 번)
  const M = cat2NearMaterial(a);
  mesh.material = M.mat;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, -0.15), 1.0); // 움직여도 넉넉히(뼈 따라 다시 재지 않음)
  const bone = (n: string) => { const b = model.getObjectByName(n); if (!b) throw new Error('cat2: 뼈 없음 ' + n); return b; };
  const rootB = bone('root'), low = bone('body_low'), midB = bone('body_mid'), top = bone('body_top');
  const earL = bone('ear_L'), earR = bone('ear_R'), earL2 = bone('ear_L2'), earR2 = bone('ear_R2');
  const armL = bone('arm_L'), armR = bone('arm_R'), hand = bone('hand_R'), handL = bone('hand_L');
  const footL = bone('foot_L'), footR = bone('foot_R');
  const tails = [1, 2, 3, 4, 5].map((i) => bone('tail_' + i)), stubB = bone('tail_stub');
  const fL0 = footL.position.clone(), fR0 = footR.position.clone(), r0 = rootB.position.clone();
  // 꼬리 방향(뿌리 → 끝 마디, 모델 단위): 꼬리 들기 축 · 든 꼬리 세우기
  root.updateMatrixWorld(true);
  const tipDir = new THREE.Vector3(), tmpA = new THREE.Vector3();
  tails[4].getWorldPosition(tipDir); tails[0].getWorldPosition(tmpA); inner.worldToLocal(tipDir); inner.worldToLocal(tmpA); tipDir.sub(tmpA).normalize();
  const holdQ = new THREE.Quaternion().setFromUnitVectors(tipDir, new THREE.Vector3(0.15, 1, 0.25).normalize());

  // 꾸미기 자리: 머리 위(body_top 기준), 등(가방), 손(낚싯대·곡괭이)
  const headSlot = new THREE.Group(); top.add(headSlot);
  const topW = new THREE.Vector3(); top.getWorldPosition(topW); inner.worldToLocal(topW);
  headSlot.position.set(0, HEAD_Y - topW.y, 0);
  const back = new THREE.Group(); back.position.set(0, 0.04, -0.3); midB.add(back);
  const handSlot = new THREE.Group(); hand.add(handSlot);
  const pickSlot = new THREE.Group(); pickSlot.scale.setScalar(A.pickScale); hand.add(pickSlot);

  // 곡괭이: 단계 모양(pickLook.ts)을 이 몸에 맞게 줄여 오른손에. 0 단계(원래 곡괭이)는 등급에 맞는 단계 모양으로 대신
  let team = teamColor, tier = 0, pickLv = 0, wear: Outfit = 'miner', fishing = false, full = true;
  let pickMesh: THREE.Mesh | null = null, halo: THREE.Sprite | null = null;
  function showPick() {
    const lv = pickLv > 0 ? pickLv : [1, 4, 6, 8][min(3, max(0, tier))];
    const L = PICK_LOOKS[lv - 1];
    if (!pickMesh) { pickMesh = new THREE.Mesh(pickGeometry(lv), pickMaterial()); pickSlot.add(pickMesh); } else pickMesh.geometry = pickGeometry(lv);
    if (L.glow >= 0.4) {
      halo ??= pickHalo(); pickSlot.add(halo);
      halo.position.set(-Math.sin(PICK_TILT) * 0.35 * L.s - 0.03, Math.cos(PICK_TILT) * 0.35 * L.s, 0); halo.scale.setScalar(0.42 * L.s);
      (halo.material as THREE.SpriteMaterial).color.setHex(L.head);
    } else if (halo) pickSlot.remove(halo);
    pickSlot.visible = full && !fishing && wear === 'miner';
  }
  const rival = () => (team === RULES.duel.teamHat[1] ? 1 : 0);
  const setTeam = () => { M.rival.value = rival(); };
  setTeam(); showPick();

  const lodPose = { leg: 0, a0: 1, a1: 0, gx: 0, gy: 0, z0: 0, z1: 0, y: 0 };

  // ── 층
  const mv = new Move(tr), face = new Face(tr), mood = new MoodMix(), acts = new Acts();
  const tail = new Tail(tails, stubB, tipDir, tr);
  let t = rnd(0, 10), moodHold = 0;
  let rest = REST_MINER, act: Keys | null = null, actT = 1, actSec = 1, actK = 1, actCb: (() => void) | undefined, actDone = true;
  const from = rest.slice(), pose = rest.slice();
  let stepCb: ((run: number) => void) | null = null;
  let twitchIn = rnd(A.earTwitchMin, A.earTwitchMax), twitchT = 1, twitchSide = 1;
  const eL = spring(), eR = spring(), eL2 = spring(), eR2 = spring();
  let look: THREE.Vector3 | null = null, safe = false;
  const lookAng: [number, number] = [0, 0];

  function start(keys: Keys, sec: number, hitK: number, cb?: () => void, rate = 1) {
    if (!actDone) { actDone = true; actCb?.(); } // 앞 동작이 타격·손 떠남 전에 끊기면 그 약속은 지금 지킨다
    for (let i = 0; i < CH; i++) from[i] = pose[i];
    act = keys; actT = 0; actSec = sec / max(0.1, rate); actK = hitK; actCb = cb; actDone = false;
  }
  const tipY = () => localTo(inner, tails[4], _m).elements[13] - 0.08;

  const self: Cat2Miner = {
    root, lodPose, body: mesh, traits: tr,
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
    setWalk(v) { mv.walkT = max(0, v); },
    setMotion(m) { mv.setMotion(m.vx, m.vz, m.facing); },
    swing(onImpact, rate = 1) { start(SWING, A.swingSec, A.swingHit, onImpact, rate); },
    toss(onRelease, rate = 1) { start(TOSS, A.tossSec, A.tossRel, onRelease, rate); },
    hop() { acts.jump(true); },
    jump() { acts.jump(false); },
    cheer() { acts.cheer(); },
    sad() { acts.sad(); },
    lunge() { acts.lunge(); },
    grabHit() { acts.resolve(true); tail.holdT = A.hitSec; },
    grabMiss() { acts.resolve(false); },
    stolen() { acts.stolen(); tail.fluff(1.4); moodHold = 1.1; },
    tumble(dx, dz) {
      const y = root.rotation.y, c = Math.cos(y), s = Math.sin(y);
      acts.tumble(dx * c - dz * s, dx * s + dz * c);
    },
    setTail(s) { tail.set(s); },
    setCarried(n, gold = false) { tail.carried = clamp(Math.round(n), 0, 3); tail.gold = gold; },
    setMood(m) { mood.name = m; },
    lookAt(p) { look = p ? (look ?? new THREE.Vector3()).copy(p) : null; },
    setSafe(on) { safe = on; },
    onStep(cb) { stepCb = cb; },
    setNight() { /* 등불이 없다(굴 안 밝기는 재질의 kit.amb 가 따라감) */ },
    tailMats(out, kinds) {
      const n = tail.carried;
      if (n === 0) return 0;
      const mine = rival(), other = 1 - mine;
      localTo(root, low, _m2);
      for (let i = 0; i < n; i++) {
        out[i] ??= new THREE.Matrix4();
        out[i].multiplyMatrices(_m2, tail.slotMatrix(i, _m));
        kinds[i] = tail.gold && i === n - 1 ? 2 : other;
      }
      if (tail.holdT > -0.2) { // 막 뺏은 꼬리: 왼손에 번쩍 → 엉덩이로
        const o = out[n - 1];
        // 머리 위로 번쩍(어느 쪽에서 봐도 머리 윤곽 위로 보이게): 자리 = 왼손을 머리 쪽으로 당겨 holdY 이상, 방향 = 위로 살짝 비스듬히 + 살랑
        const h = 1 - Math.max(0, tail.holdT) / A.hitSec, k = A.holdScale + (h < 0.3 ? sin(h / 0.3 * PI) * 0.5 : 0); // 크게 '뽁' 튀었다가 holdScale 로
        const us = U * tr.size; // 모델 단위 → root 단위
        localTo(root, handL, _m3); _v.setFromMatrixPosition(_m3);
        _v.set(_v.x * 0.4, max(_v.y, A.holdY * us), _v.z * 0.4);
        _q.setFromAxisAngle(_up, sin(t * 14) * 0.35).multiply(holdQ);
        _m.compose(_v, _q, _s.setScalar(k * us));
        if (tail.holdT > 0) o.copy(_m);
        else {
          const k = -tail.holdT / 0.2;
          _m.decompose(_v, _q, _s); o.decompose(_p2, _q2, _s2);
          o.compose(_v.lerp(_p2, k), _q.slerp(_q2, k), _s.lerp(_s2, k));
        }
      }
      for (let i = 0; i < n; i++) out[i].premultiply(root.matrixWorld);
      return n;
    },
    update(dt) {
      dt = min(dt, 0.1); t += dt;
      cat2Register(self);
      const o = acts.update(dt, t);
      moodHold = max(0, moodHold - dt);
      mood.update(dt, o.mood ?? (moodHold > 0 ? 'surprised' : null));
      const md = mood.cur;
      // ── 손동작(곡괭이질·던지기)
      let acting = false;
      if (actT < 1 && act) {
        actT = min(1, actT + dt / actSec); keyPose(act, actT, from, rest, pose); acting = true;
        if (!actDone && actT >= actK) {
          actDone = true; actCb?.();
          if (act === SWING) { mv.squash.v -= 3.4; mv.flop.v -= 5; mv.lean.v += 1.6; mv.wobX.v += 2.5; } else { mv.flop.v += 4; mv.wobX.v -= 1.5; }
        }
        if (actT >= 1) act = null;
      } else for (let i = 0; i < CH; i++) pose[i] += (rest[i] - pose[i]) * (1 - Math.exp(-10 * dt));
      const bounce = md.bounce > 0.05 && mv.w < 0.1 ? abs(sin(t * 7.5 * tr.speed)) * 0.045 * md.bounce : 0;
      const idle = mv.update(dt, t, root.rotation.y, md, acts.busy() || acting, o.y + bounce);
      if (o.squashKick) mv.squash.v += o.squashKick;
      if (mv.stepped) stepCb?.(mv.run);
      const w = mv.w, run = mv.run, s = mv.s, c = mv.c, big = acts.big() ? 1 : 0, calm = 1 - big;
      const fid = mv.fidget, fu = mv.fidT, fw = fid ? sin(min(1, fu) * PI) : 0;

      // ── 시선(목표가 있으면 몸 기준 각으로)
      let tgt: [number, number] | null = null;
      if (look) {
        const e = root.matrixWorld.elements, dx = look.x - e[12], dz = look.z - e[14];
        lookAng[0] = Math.atan2(Math.sin(Math.atan2(dx, dz) - root.rotation.y), Math.cos(Math.atan2(dx, dz) - root.rotation.y));
        lookAng[1] = clamp(Math.atan2(look.y - e[13] - 0.8 * U, Math.hypot(dx, dz)), -0.6, 0.6);
        tgt = lookAng;
      } else if (fid === 'look') tgt = [mv.fidSide * 1.1 * fw, 0.05];
      face.update(dt, tgt, idle, mv.yawRate, o.noBlink || md.big > 0.2);

      // ── 몸 전체: 찌그러짐·늘어남(부피 유지, 발바닥 기준) + 구르기
      const stretch = fid === 'stretch' ? sin(min(1, fu * 1.15) * PI) : 0;
      const sy = max(0.55, 1 + mv.squash.x + pose[3] + o.sy + stretch * 0.1), sc = 1 + md.scale;
      const y = big ? o.y : mv.y; // 큰 동작 땐 걸음 통통 대신 동작 높이(작은 동작 높이는 mv.y 에 이미 들어 있음)
      if (o.rot) {
        rootB.quaternion.copy(o.rot);
        _v.set(0, 0.45, 0).applyQuaternion(o.rot);
        rootB.position.set(r0.x, r0.y + o.center - _v.y + y, r0.z + o.fwd - _v.z);
        rootB.position.x -= _v.x;
      } else {
        rootB.quaternion.identity();
        rootB.position.set(r0.x + mv.weight.x * 0.012, r0.y + y, r0.z + o.fwd);
      }
      rootB.scale.set(sc / sqrt(sy), sc * sy, sc / sqrt(sy));
      const sh = 1 - Math.max(0, y) * 0.9;
      shadow.scale.set(0.33 * U * sh, 1, 0.3 * U * sh);

      // ── 발: 앞뒤 종종 + 앞으로 나갈 때 살짝 들기. 빗나감 버둥, 누우면 벌림, 발 구르기
      const stride = (A.stride + run * A.strideRun) * w * calm, lift = (A.footLift + run * A.footLiftRun) * w * calm;
      const kick = o.kick * sin(t * 30) * 0.5, tap = fid === 'tap' ? max(0, sin(fu * PI * 6)) * 0.035 : 0;
      footL.position.set(fL0.x + o.feetOut * 0.06, fL0.y + max(0, c) * lift + (mv.fidSide > 0 ? tap : 0), fL0.z + s * stride);
      footR.position.set(fR0.x - o.feetOut * 0.06, fR0.y + max(0, -c) * lift + (mv.fidSide < 0 ? tap : 0), fR0.z - s * stride);
      footL.rotation.set(-c * 0.35 * w * calm + kick, 0, o.feetOut * 0.5);
      footR.rotation.set(c * 0.35 * w * calm - kick, 0, -o.feetOut * 0.5);

      // ── 몸: 아래 등뼈 = 기울기(가속·쏠림)·뒤뚱·비틀기, 가운데 = 한 박자 늦은 출렁, 위 = 고개(시선)
      const pitch = (mv.lean.x + mv.lurch.x) * calm + pose[2] + o.pitch - stretch * 0.12;
      const roll = mv.roll() * calm + md.shiver * sin(t * 40) * 0.012 + o.roll;
      low.rotation.set(pitch, s * 0.08 * w * calm + pose[5] + o.twist + face.body.x, roll);
      const jx = (mv.wobX.x - mv.lean.x - mv.lurch.x) * A.wobGain * calm, jz = (mv.wobZ.x - mv.bank.x) * A.wobGain * calm;
      midB.rotation.set(jx * 0.5 - stretch * 0.1, 0, jz * 0.5);
      top.rotation.set(
        pitch * -0.25 + jx + abs(c) * 0.03 * w + md.headP + o.headP + face.headP.x * -1 + stretch * -0.25,
        face.head.x + o.headYaw - low.rotation.y * 0.5,
        -roll * 0.5 + jz + (fid === 'look' ? -mv.fidSide * 0.12 * fw : 0) + sin(t * 0.7 + tr.phase) * 0.025 * (1 - w));

      // ── 팔: 걸을 땐 발과 엇갈려 흔들고, 달리면 옆으로 들어 휘적. 동작(덮치기 등)은 덮어씀, 감정이 늘어뜨림·벌림
      const armA = (A.armSwing + run * A.armSwingRun) * w * calm, k = acting ? 1 : 0;
      const flail = run * A.flailOut * calm, wave = sin(mv.phase * 2) * A.flailWave * run * calm;
      const miner = wear === 'miner' && !fishing, br = mv.breathe;
      let aLx = (1 - k) * (-s * armA + run * 0.35 * calm) + pose[4] - stretch * 2.6;
      let aLz = A.armOut + flail + wave + pose[7] + br * 0.03 - md.arms * 0.2 + stretch * 0.5;
      let aRx = pose[0] + (1 - k) * (s * armA * (miner ? 0.45 : 1) + run * 0.25 * calm) - stretch * 2.2;
      let aRz = A.armOut + flail * (miner ? 0.55 : 1) - wave * (miner ? 0.5 : 1) + pose[6] + br * 0.03 - md.arms * 0.2 + stretch * 0.5;
      if (o.armW > 0) { const q = o.armW; aLx += (o.aLx - aLx) * q; aLz += (o.aLz - aLz) * q; aRx += (o.aRx - aRx) * q; aRz += (o.aRz - aRz) * q; }
      armL.rotation.set(aLx, 0, aLz); armR.rotation.set(aRx, 0, -aRz);
      hand.rotation.x = pose[1];

      // ── 귀(2마디 용수철): 감정 + 출렁 + 위아래 가속, 끝은 늦게 접힘. 가끔 한쪽 쫑긋, 귀 털기
      twitchIn -= dt;
      if (twitchIn <= 0 && w < 0.3) { twitchT = 0; twitchSide = Math.random() < 0.5 ? 1 : -1; twitchIn = rnd(A.earTwitchMin, A.earTwitchMax) / tr.ear; }
      let tw = 0;
      if (twitchT < 1) { twitchT = min(1, twitchT + dt / 0.28); tw = sin(twitchT * PI * 2) * (1 - twitchT) * A.earTwitch * tr.ear; }
      const flick = fid === 'earFlick' ? sin(fu * PI * 4) * 0.5 * (1 - fu) : 0;
      if (o.earFlap) { eL.v += o.earFlap * tr.ear; eR.v += o.earFlap * 0.9 * tr.ear; }
      const eBase = tr.earBase + md.earP + o.ear + o.earUp * 0.2 + clamp(mv.flop.x * 0.6, -0.5, 0.4) - mv.vy * A.earAcc * tr.ear - 0.15 * run;
      sp(eL, eBase + (twitchSide > 0 ? tw : 0) + (mv.fidSide > 0 ? flick : 0), A.earHz, A.earZ, dt);
      sp(eR, eBase * 0.95 + (twitchSide < 0 ? tw : 0) + (mv.fidSide < 0 ? flick : 0), A.earHz * 0.95, A.earZ, dt);
      sp(eL2, md.earTip * 0.6 - eL.v * 0.045 - o.earUp * 0.1, A.earTipHz, A.earTipZ, dt);
      sp(eR2, md.earTip * 0.6 - eR.v * 0.045 - o.earUp * 0.1, A.earTipHz, A.earTipZ, dt);
      const side = md.earS - o.earUp * 0.3 + 0.08 * run;
      earL.rotation.set(eL.x, 0, -side + eL.x * 0.1); earR.rotation.set(eR.x, 0, side - eR.x * 0.1);
      earL2.rotation.set(eL2.x, 0, -md.earTip * 0.4); earR2.rotation.set(eR2.x, 0, md.earTip * 0.4);

      // ── 꼬리
      tail.update(dt, {
        bodyYaw: mv.yaw + low.rotation.y, bodyLift: pitch, accS: mv.accS * calm, accF: mv.accF * calm, vy: mv.vy,
        wagPhase: mv.phase, w, run, t, mood: md, fast: o.tailFast, lift: o.tailLift + (fid === 'tailFlick' ? 0.15 * fw : 0),
        whip: o.tailWhip + (fid === 'tailFlick' ? sin(fu * PI * 5) * 1.5 * fw : 0), near: full && !o.rot,
      }, tipY);
      if (o.fluff) tail.fluff(o.fluff);

      // ── 눈(셰이더): 깜빡임·감정 감김·^^·크기·눈꺼풀 기울기·모양·시선
      const close = clamp(max(face.blink * (1 - md.smile), md.close, o.close, stretch * 0.95), 0, 1);
      M.blink.value = o.shape ? 0 : close; M.smile.value = max(md.smile, o.smile);
      M.eye.value.set(face.eyeX, face.eyeYv, 1 + md.big + o.big, md.lid);
      M.shape.value = o.shape; M.time.value = t;
      M.flash.value = safe ? (sin(t * PI * 2 * A.safeHz) > 0 ? 0.55 : 0.1) : 0;

      // ── 중간·먼 단계가 따라 할 자세(cat2Lod.ts): 뒤뚱·기울기·찌그러짐·뜸 + 꼬리(크기·옆 휨·들림)·깜빡임
      if (o.rot) {
        _v.set(0, 0.45, 0).applyQuaternion(o.rot);
        const e = _e.setFromQuaternion(o.rot, 'ZXY');
        lodPose.gx = e.x; lodPose.leg = e.z; lodPose.y = (o.center - _v.y + y) * U;
      } else { lodPose.leg = low.rotation.z; lodPose.gx = pitch; lodPose.y = y * U; }
      lodPose.gy = sy - 1;
      lodPose.a0 = tail.state === 'stub' ? 0.18 : max(0.18, tails[0].scale.x);
      lodPose.a1 = tail.bend; lodPose.z1 = tail.lift; lodPose.z0 = M.flash.value;
    },
  };
  return self;
}

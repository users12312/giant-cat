// 걸음 몸(절차적, 걷기·뛰기 동작 위에 · 11-26 걸음·뛰기 구분). 발 디딤은 catStride(실제 고양이 박자), 여기는 몸·꼬리·무게:
// ① 걷기: 드는 발 쪽으로 어깨·골반이 살짝 내려가고(roll) 골반이 비틀림(sway) · 머리는 거의 수평(steady) · 꼬리는 들고 천천히 살랑
// ② 갤럽: 등뼈를 크게 굽혔다(다리 모임) 폈다(뻗음) · 다리 모여 뜰 때 몸이 뜸(bound) · 앞뒤로 흔들림(rock) · 꼬리는 뒤로 쭉 뻗고 위아래 물결 · 머리는 몸보다 덜 흔들림
// ③ 무게: 착지·세게 멈춤 → 짧게 찌그러졌다 통 돌아옴(용수철, 뿌리 배율 · 부피 그대로)
// 숫자 RULES.houseSize.stride(body·tail) · gait(roll·sway·steady·squash). 동작(mixer)이 매 프레임 뼈를 다시 쓰므로 쌓이지 않음.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { HR, catScale } from '../../shared/houseScale';
import { runWeight } from '../../shared/houseMove';
import type { CatState } from '../../shared/houseMove';
import { rotateWorld } from './catIk';
import type { Stride } from './catStride';

const G = RULES.houseSize.gait, SB = RULES.houseSize.stride.body, ST = RULES.houseSize.stride.tail, D2R = Math.PI / 180, TAU = Math.PI * 2;

export function createGait(root: THREE.Object3D, bones: Map<string, THREE.Bone>) {
  const B = (n: string) => bones.get(n);
  const tails = [1, 2, 3, 4, 5].map((i) => B('tail' + i)).filter((b): b is THREE.Bone => !!b);
  const tailEnd = tails.length ? tails[tails.length - 1].children.find((c) => (c as THREE.Bone).isBone) as THREE.Bone | undefined : undefined;
  const f = new THREE.Vector3(), L = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), want = new THREE.Vector3();
  const q = new THREE.Quaternion(), pq = new THREE.Quaternion(), headQ = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  let tailT = 0, lift = 0, liftS = 0, walkS = 0;
  let sq = 0, sqv = 0, speed0 = 0, brakeFrom = 0;
  const follow = (cur: number, want: number, tau: number, dt: number) => cur + (want - cur) * (1 - Math.exp(-dt / tau));
  const turn = (bn: THREE.Bone | undefined, axis: THREE.Vector3, ang: number) => { if (bn && Math.abs(ang) > 1e-5) rotateWorld(bn, q.setFromAxisAngle(axis, ang)); };
  const Y = new THREE.Vector3(0, 1, 0), wq = new THREE.Quaternion();
  // 마디 방향(세상): 다음 마디가 있으면 그 자리로, 끝 마디는 뼈의 +Y(블렌더 뼈 방향)
  const dirOf = (bn: THREE.Bone, next: THREE.Object3D | undefined, out: THREE.Vector3) => {
    if (!next) return out.copy(Y).applyQuaternion(bn.getWorldQuaternion(wq)).normalize();
    bn.getWorldPosition(a); next.getWorldPosition(out); return out.sub(a).normalize();
  };

  return {
    reset() { sq = sqv = 0; lift = liftS = walkS = 0; },
    /** 몸을 올린 높이(m, 이번 걸음) — 발 고정이 디딘 발을 바닥에 붙잡는 데 씀 */
    get lift() { return lift; },
    /** 착지(닿는 순간 아래로 빠르기 m/s) → 찌그러짐: air.hard 높이에서 떨어진 빠르기의 몫만큼(톡 콩은 살짝, 꾹 점프는 크게) */
    land(vy: number) {
      const k = Math.abs(vy) / Math.sqrt(2 * 9.81 * Math.max(0.05, HR.air.hard));
      sqv += G.squash * Math.min(1.2, k * 0.7) * G.spring * 2 * Math.PI;
    },
    /** 동작·살아 있는 몸(catLean)·다리 모양(stride.pose)을 입힌 뒤, 발 자리(stride.place) 전에 */
    apply(s: CatState, dt: number, st: Stride) {
      lift = 0;
      if (dt <= 0) return;
      const k = catScale();
      // ---- 무게: 세게 멈춤 → 찌그러짐(용수철) ----
      const acc = (s.speed - speed0) / dt; speed0 = s.speed;
      if (s.mode === 'move' && acc < -1 && s.speed > HR.move.walk * 0.9) brakeFrom = Math.max(brakeFrom, s.speed);
      if (brakeFrom > 0 && (s.mode !== 'move' || s.speed < HR.move.walk * 0.7 || acc > 0)) {
        if (s.mode === 'move' || s.mode === 'stop') sqv += G.brake * Math.min(1.3, brakeFrom / HR.move.run) * G.spring * 2 * Math.PI;
        brakeFrom = 0;
      }
      const om = G.spring * 2 * Math.PI;
      sqv += (-om * om * sq - 2 * G.damp * om * sqv) * dt; sq = THREE.MathUtils.clamp(sq + sqv * dt, -0.12, 0.3);
      const w = st.on;
      if (w < 0.01) {
        liftS = follow(liftS, 0, 0.04, dt); root.position.y += liftS; lift = liftS; walkS = 0; // 뛰다 뜰 때 낮춘 몸이 툭 올라오지 않게
        if (Math.abs(liftS) > 1e-5) root.updateMatrixWorld(true);
        return;
      }
      const m = st.mix, gal = m.gallop * w, walkW = (m.walk + m.trot * 0.5) * w, ph = s.walkPhase;
      f.set(Math.sin(s.yaw), 0, Math.cos(s.yaw)); L.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
      const [HL, HR_, FL, FR] = st.legs;
      B('head')?.getWorldQuaternion(headQ); // 동작·시선 그대로의 머리 방향
      // ---- 걷기: 드는 발 쪽으로 어깨·골반 내려감 · 골반 비틀림 ----
      const rollF = G.roll * D2R * (FR.lift - FL.lift) * walkW, rollH = G.roll * D2R * (HR_.lift - HL.lift) * walkW;
      const sway = G.sway * D2R * (HL.dev - HR_.dev) * walkW;
      turn(B('hips'), f, rollH); turn(B('hips'), UP, sway);
      turn(B('spine1'), f, -rollH); turn(B('spine1'), UP, -sway * 0.7);
      turn(B('chest'), f, rollF);
      // ---- 갤럽: 등 굽힘(모임 +)·폄 · 앞뒤 흔들림(뒷발 디딜 때 앞이 들림) ----
      const cf = Math.cos(TAU * (ph - SB.flexAt)), flex = SB.flex * D2R * cf * (cf > 0 ? SB.gather : 1) * gal; // 모일 때 더 둥글게
      const rock = -SB.rock * D2R * Math.sin(TAU * (ph - SB.flexAt)) * gal;
      walkS = follow(walkS, m.walk * w, 0.12, dt); const walkOnly = walkS; // 걷기: 앞을 들어 등 수평(가슴이 엉덩이보다 낮던 것) · 걷기↔뛰기가 0.3초 안에 바뀌어도 몸·머리가 툭 바뀌지 않게 늦춤
      turn(B('hips'), L, -flex + rock - SB.walkPitch * D2R * walkOnly); turn(B('spine1'), L, flex * 0.75); turn(B('spine2'), L, flex * 0.75); turn(B('chest'), L, flex * 0.6); turn(B('neck'), L, -flex * 0.6 - rock * 0.5); // 목이 조금 받아 머리는 등과 한 줄(Muybridge 720)
      // 머리: 몸 흔들림이 머리까지 가지 않게 원래 세상 방향 쪽으로(뛸 때 더 꽉)
      const head = B('head');
      if (head) { head.getWorldQuaternion(q); q.slerp(headQ, Math.min(1, G.steady * w + 0.12 * gal)); head.parent!.getWorldQuaternion(pq); head.quaternion.copy(pq.invert().multiply(q)); head.updateMatrixWorld(true); }
      // 걷기: 머리를 어깨선쯤으로 들고 코는 살짝 아래(SB.headPitch) — 걷기 동작은 코가 20° 넘게 땅을 봄(웅크려 살금살금 같았음)
      const hEnd = B('head_end');
      if (head && hEnd && walkOnly > 0.01) {
        turn(B('neck'), L, SB.neckDown * D2R * walkOnly); // 목을 조금 앞으로 눕혀 머리를 어깨선 가까이(머리 방향은 아래에서 다시 맞춤)
        for (const [bn, share] of [[B('neck'), 0.15], [head, 1]] as const) {
          const cur = Math.asin(THREE.MathUtils.clamp(dirOf(head, hEnd, b).y, -1, 1));
          turn(bn, L, -(SB.headPitch * D2R - cur) * share * walkOnly);
        }
      }
      // ---- 꼬리 ----
      tailT += dt * Math.max(0.4, st.hz) * 0.5;
      const run = Math.min(1, gal * ST.stream / Math.max(1e-3, w)) * w;
      if (tails.length > 1 && run > 0.01) { // 뛸 때: 뿌리를 뒤로 뻗고(조금 위로) 나머지 마디를 곧게 → 위아래 물결
        want.copy(f).negate().applyAxisAngle(L, ST.streamUp * D2R); // L 축 + = 뒤로 뻗은 것이 위로
        dirOf(tails[0], tails[1], b); q.setFromUnitVectors(b, want); pq.identity().slerp(q, run); rotateWorld(tails[0], pq);
        for (let i = 1; i < tails.length; i++) {
          dirOf(tails[i - 1], tails[i], want); dirOf(tails[i], tails[i + 1] ?? tailEnd, b);
          q.setFromUnitVectors(b, want); pq.identity().slerp(q, run * 0.9); rotateWorld(tails[i], pq);
        }
      }
      for (let i = 0; i < tails.length; i++) {
        const tp = TAU * tailT - i * 0.55;
        turn(tails[i], UP, ST.walk * D2R * Math.sin(tp) * walkW * (0.4 + i * 0.18)); // 걸을 때 천천히 살랑
        if (i === 0) turn(tails[i], L, ST.up * D2R * walkW); // 걸을 때 꼬리 뿌리 조금 더 듦
        turn(tails[i], L, ST.wave * D2R * Math.sin(TAU * (ph - 0.1 - i * 0.12)) * gal * (0.5 + i * 0.12)); // 뛸 때 위아래 물결(뿌리부터 늦게)
      }
      // ---- 몸 높이: 다리 모여 뜰 때 뜨고, 뛸 때 조금 낮춤 ----
      const c = ph - SB.flexAt;
      const up = (SB.bound * (0.6 * Math.cos(TAU * c) + 0.4 * Math.cos(2 * TAU * c)) - SB.crouch) * k * gal + SB.walkRaise * k * walkOnly; // 걸을 때 몸을 올려 디딘 다리를 곧게(기둥처럼)
      liftS = follow(liftS, up, 0.025, dt);
      lift = liftS;
      root.position.y += lift;
      root.updateMatrixWorld(true);
    },
    /** 뿌리 배율(기본 b)에 찌그러짐을 얹음: 위아래 줄고 옆으로 퍼짐(부피 그대로) */
    scale(bs: number) {
      const sy = 1 - sq, sxz = 1 / Math.sqrt(Math.max(0.5, sy));
      root.scale.set(bs * sxz, bs * sy, bs * sxz);
    },
    get squash() { return sq; },
    /** 디딘 발을 더 오래 붙잡는 배수(발 고정 maxOff 에 곱함) — 발 디딤(catStride)이 끝나는 멈추기·섞기 동안 */
    hold: (s: CatState) => (s.mode === 'move' || s.mode === 'stop' ? 1 + G.holdWalk + (G.holdRun - G.holdWalk) * runWeight(s.speed) : 1),
  };
}
export type Gait = ReturnType<typeof createGait>;

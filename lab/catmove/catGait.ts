// 걸음 살리기(절차적, 걷기·뛰기 동작 위에 · 11-26 사장님 '걸음이 거의 안 보이고 뛰기가 가볍다'):
// ① 다리를 앞뒤로 더 뻗고(reach) 발을 더 높이 듦(lift) — 동작이 만든 발 자리를 한 바퀴 평균에서 벌어진 만큼 키움(두 뼈 IK).
//    한 바퀴 빠르기를 눈에 읽히게 낮춘 만큼(shared/houseMove gaitHz) 보폭이 길어야 발이 덜 미끄러짐
// ② 몸: 걸을 때 어깨·골반이 드는 발 쪽으로 살짝 내려가고(roll) 골반이 비틀림(sway) · 머리는 거의 수평 그대로(steady: 몸이 흔들려도 머리 방향은 되돌림, 진짜 고양이처럼) ·
//    뛸 때 다리가 모이면 등이 둥글게(flex)·몸이 뜨고(bound), 펴지면 쭉 · 뛸 때 몸 낮춤(crouch)
// ③ 꼬리: 걸음 반 박자로 좌우 흔들림, 뛰면 아래위 물결
// ④ 무게: 착지·세게 멈춤 → 짧게 찌그러졌다 통 돌아옴(용수철, 뿌리 배율 · 부피 그대로)
// 다리 박자는 동작에서 읽음(발 앞뒤 자리) → 걷기·뛰기·섞임 모두 맞음. 숫자 RULES.houseSize.gait. 동작(mixer)이 매 프레임 뼈를 다시 쓰므로 쌓이지 않음.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { HR, catScale } from '../../shared/houseScale';
import { runWeight, gaitHz } from '../../shared/houseMove';
import type { CatState } from '../../shared/houseMove';
import { createLegIk, rotateWorld } from './catIk';

const G = RULES.houseSize.gait, D2R = Math.PI / 180;
const LEGS = ['FL', 'FR', 'HL', 'HR'] as const;
const C = HR.clip;

export function createGait(root: THREE.Object3D, bones: Map<string, THREE.Bone>) {
  const legs = LEGS.map((k) => ({ k, ik: createLegIk(bones, k), hist: [] as number[], dev: 0, lift: 0, rest: k[0] === 'F' ? 0.019 : 0.039 }));
  const B = (n: string) => bones.get(n);
  const tails = [1, 2, 3, 4, 5].map((i) => B('tail' + i)).filter((b): b is THREE.Bone => !!b);
  const p = new THREE.Vector3(), f = new THREE.Vector3(), L = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), pq = new THREE.Quaternion(), headQ = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  let w = 0, tailT = 0, lift = 0, liftS = 0;
  let sq = 0, sqv = 0, speed0 = 0, brakeFrom = 0;
  const follow = (cur: number, want: number, tau: number, dt: number) => cur + (want - cur) * (1 - Math.exp(-dt / tau));
  const turn = (b: THREE.Bone | undefined, axis: THREE.Vector3, a: number) => { if (b && Math.abs(a) > 1e-5) rotateWorld(b, q.setFromAxisAngle(axis, a)); };

  return {
    reset() { w = 0; sq = sqv = 0; lift = liftS = 0; for (const l of legs) l.hist.length = 0; },
    /** 몸을 올린 높이(m, 이번 걸음) — 발 고정이 디딘 발을 바닥에 붙잡는 데 씀 */
    get lift() { return lift; },
    /** 착지(닿는 순간 아래로 빠르기 m/s) → 찌그러짐: air.hard 높이에서 떨어진 빠르기의 몫만큼(톡 콩은 살짝, 꾹 점프는 크게) */
    land(vy: number) {
      const k = Math.abs(vy) / Math.sqrt(2 * 9.81 * Math.max(0.05, HR.air.hard));
      sqv += G.squash * Math.min(1.2, k * 0.7) * G.spring * 2 * Math.PI;
    },
    /** 동작을 입힌 뒤, 살아 있는 몸(catLean)·발 고정 전에 */
    apply(s: CatState, dt: number) {
      lift = 0;
      if (dt <= 0) return;
      const ks = catScale(), unit = HR.unit;
      // ---- 무게: 세게 멈춤 → 찌그러짐(용수철) ----
      const acc = (s.speed - speed0) / dt; speed0 = s.speed;
      if (s.mode === 'move' && acc < -1 && s.speed > HR.move.walk * 0.9) brakeFrom = Math.max(brakeFrom, s.speed);
      if (brakeFrom > 0 && (s.mode !== 'move' || s.speed < HR.move.walk * 0.7 || acc > 0)) {
        if (s.mode === 'move' || s.mode === 'stop') sqv += G.brake * Math.min(1.3, brakeFrom / HR.move.run) * G.spring * 2 * Math.PI;
        brakeFrom = 0;
      }
      const om = G.spring * 2 * Math.PI;
      sqv += (-om * om * sq - 2 * G.damp * om * sqv) * dt; sq = THREE.MathUtils.clamp(sq + sqv * dt, -0.12, 0.3);
      // ---- 걸음 무게(움직이는 동안만) ----
      // 뛰기·공중·벽·앞발로 넘어가면 바로 끔(다른 동작 자세에 다리 늘리기가 섞이지 않게), 멈추기·돌기는 짧게 풂
      w = s.mode === 'move' || s.mode === 'stop' || s.mode === 'turn' ? follow(w, s.mode === 'move' ? THREE.MathUtils.smoothstep(s.speed, 0.04, HR.move.walk * 0.45) : 0, s.mode === 'move' ? 0.08 : 0.04, dt) : 0;
      if (w < 0.01) {
        for (const l of legs) l.hist.length = 0;
        liftS = follow(liftS, 0, 0.04, dt); root.position.y += liftS; lift = liftS; // 뛰다 뜰 때 낮춘 몸이 툭 올라오지 않게
        if (Math.abs(liftS) > 1e-5) root.updateMatrixWorld(true);
        return;
      }
      const rw = runWeight(s.speed), hz = Math.max(0.5, gaitHz(s.speed));
      f.set(Math.sin(s.yaw), 0, Math.cos(s.yaw)); L.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
      // 발 자리 읽기: 앞뒤(한 바퀴 평균에서 벌어진 만큼) · 든 높이
      const n = THREE.MathUtils.clamp(Math.round(1 / (hz * dt)), 4, 120);
      for (const l of legs) {
        if (!l.ik) continue;
        l.ik.ball(p);
        const x = (p.x - s.x) * f.x + (p.z - s.z) * f.z;
        l.hist.push(x); while (l.hist.length > n) l.hist.shift();
        const mean = l.hist.reduce((a, b) => a + b, 0) / l.hist.length;
        l.dev = l.hist.length >= Math.min(n, 4) ? x - mean : 0;
        l.lift = Math.max(0, p.y - s.ground - l.rest * unit - 0.002 * ks);
      }
      const [FL, FR, HL, HR_] = legs;
      B('head')?.getWorldQuaternion(headQ); // 동작·시선 그대로의 머리 방향
      const half = (C.walkStride * (1 - rw) + C.runStride * rw) * unit * 0.5; // 동작 그대로 발이 앞뒤로 가는 폭의 반쯤
      const liftN = Math.max(1e-4, 0.08 * unit);
      // ---- 몸 ----
      const gather = THREE.MathUtils.clamp(-((FL.dev + FR.dev) - (HL.dev + HR_.dev)) / (2 * half), -1, 1); // + = 다리 모임
      const flex = G.flex * D2R * gather * rw * w;
      turn(B('spine1'), L, -flex); turn(B('chest'), L, flex * 1.6); turn(B('neck'), L, -flex * 0.6); // 다리 모이면 등이 둥글게, 머리는 앞을 봄
      const walkW = w * (1 - rw * 0.7);
      const rollF = G.roll * D2R * THREE.MathUtils.clamp((FR.lift - FL.lift) / liftN, -1, 1) * walkW;
      const rollH = G.roll * D2R * THREE.MathUtils.clamp((HR_.lift - HL.lift) / liftN, -1, 1) * walkW;
      const sway = G.sway * D2R * THREE.MathUtils.clamp((HL.dev - HR_.dev) / (2 * half), -1, 1) * walkW;
      turn(B('hips'), f, rollH); turn(B('hips'), UP, sway);
      turn(B('spine1'), f, -rollH); turn(B('spine1'), UP, -sway * 0.7);
      turn(B('chest'), f, rollF);
      // 머리: 위에서 얹은 등 굽힘·어깨 흔들림이 머리까지 가지 않게 원래 세상 방향 쪽으로 되돌림
      const head = B('head');
      if (head) { head.getWorldQuaternion(q); q.slerp(headQ, G.steady * w); head.parent!.getWorldQuaternion(pq); head.quaternion.copy(pq.invert().multiply(q)); head.updateMatrixWorld(true); }
      // ---- 꼬리: 걸음 반 박자로 좌우, 뛰면 아래위 물결 ----
      tailT += dt * hz * 0.5;
      for (let i = 0; i < tails.length; i++) {
        const ph = 2 * Math.PI * tailT - i * 0.55;
        turn(tails[i], UP, G.tail * D2R * Math.sin(ph) * (1 - 0.5 * rw) * w * (0.5 + i * 0.15));
        turn(tails[i], L, G.tailUp * D2R * Math.sin(ph * 2 + 1) * rw * w * (0.4 + i * 0.15));
      }
      // ---- 몸 높이: 뛸 때 낮추고, 다리 모이는 순간 뜸 ----
      liftS = follow(liftS, (G.bound * Math.max(0, gather) - G.crouch) * unit * rw * w, 0.03, dt);
      lift = liftS;
      root.position.y += lift;
      root.updateMatrixWorld(true);
      // ---- 다리: 앞뒤로 더 뻗고 더 높이 ----
      for (const l of legs) {
        if (!l.ik) continue;
        d.copy(f).multiplyScalar(l.dev * (G.reach - 1) * w).addScaledVector(UP, l.lift * (G.lift - 1) * w);
        l.ik.solve(d);
      }
      root.updateMatrixWorld(true);
    },
    /** 뿌리 배율(기본 b)에 찌그러짐을 얹음: 위아래 줄고 옆으로 퍼짐(부피 그대로) */
    scale(b: number) {
      const sy = 1 - sq, sxz = 1 / Math.sqrt(Math.max(0.5, sy));
      root.scale.set(b * sxz, b * sy, b * sxz);
    },
    get squash() { return sq; },
    /** 걷기·뛰기 중 디딘 발을 더 오래 붙잡는 배수(발 고정 maxOff 에 곱함): 다리가 뒤로 쭉 뻗으며 밀어냄 → 덜 미끄러짐 */
    hold: (s: CatState) => (s.mode === 'move' ? 1 + (G.holdWalk + (G.holdRun - G.holdWalk) * runWeight(s.speed)) * w : 1),
  };
}
export type Gait = ReturnType<typeof createGait>;

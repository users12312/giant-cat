// 발 디딤(11-26 걸음·뛰기 구분): 실제 고양이 박자(shared/houseGait.ts)로 네 발을 하나씩 바닥에 놓고 든다.
// ① 다리 모양: 다리마다 자기 위상으로 GLB 동작(walk·run)의 같은 다리를 읽어 뼈에 넣음(어깨뼈·팔·앞발 접기는 동작 그대로, 박자만 실제 고양이)
// ② 디딘 발 = 디딘 세상 자리에 그대로(미끄러짐 0, 돌 때도) · 든 발 = 뗀 자리 → 다음 디딜 자리(몸 기준 자리 + 앞으로 반 걸음 + 남은 시간만큼 갈 거리)로 포물선
// ③ 두 뼈 IK 로 발볼을 그 자리에. 땅에서 움직일 때만(move), 멈추기·돌기는 디딘 발을 잠깐 더 붙잡고 동작으로 넘김.
// 몸(등 굽힘·뜸·꼬리)은 catGait 가 이 위상·다리 값으로 얹음. 순서: anim → lean → stride.pose → gait 몸 → stride.place → 발 고정.
import * as THREE from 'three';
import type { Cat } from '../../src/cat/cat';
import { HR, catScale } from '../../shared/houseScale';
import { HouseWorld, surfaceAt } from '../../shared/houseWorld';
import { gaitMix, strideLen, strideHz, dutyOf, legPhases, liftOf, clipPhase, LEGS, GaitMix } from '../../shared/houseGait';
import type { CatState } from '../../shared/houseMove';
import { RULES } from '../../shared/rules';
import { createLegIk, rotateWorld } from './catIk';

const ST = RULES.houseSize.stride;
const NAMES = { F: ['scap', 'armhalf', 'upperarm', 'forearm', 'paw', 'ftoe'], H: ['thigh', 'thighhalf', 'shin', 'foot', 'toe'] };
const frac = (x: number) => x - Math.floor(x);
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
type Interp = { evaluate(t: number): ArrayLike<number> };

export function createStride(cat: Cat, bones: Map<string, THREE.Bone>, world: HouseWorld) {
  // 동작에서 다리 뼈 회전 읽개(뼈 이름 → 보간기)
  const sampler = (name: 'walk' | 'run') => {
    const clip = cat.actionOf?.(name)?.getClip();
    const m = new Map<string, Interp>();
    if (clip) for (const t of clip.tracks) if (t.name.endsWith('.quaternion')) m.set(t.name.slice(0, -11), (t as unknown as { createInterpolant(): Interp }).createInterpolant());
    return { m, dur: clip?.duration ?? 1 };
  };
  const SW = sampler('walk'), SR = sampler('run');
  const legs = LEGS.map((k, i) => {
    const front = k[0] === 'F', side = k[1];
    const list = (front ? NAMES.F : NAMES.H).map((n) => bones.get(n + '_' + side)).filter((b): b is THREE.Bone => !!b);
    return {
      k, i, front, list, ik: createLegIk(bones, k), top: bones.get((front ? 'upperarm_' : 'thigh_') + side),
      rest: front ? 0.019 : 0.039, // 발가락 뼈의 서 있을 때 높이(모델 단위)
      a: new THREE.Vector2(), // 몸 기준 자리: 다리 윗관절에서 앞(x)·왼쪽(y)으로(모델 단위, 걷기 동작 한 바퀴 평균)
      planted: false, P: new THREE.Vector3(), S: new THREE.Vector3(), T: new THREE.Vector3(), N: new THREE.Vector3(),
      u: 0, w: 0, lift: 0, dev: 0, fresh: true, sT: -1, sDur: 0.2, far: false, strain: false, // sT = 멈춘 뒤 고쳐 딛는 진행(0~1, 아니면 −1) · far = 몸 기준 자리에서 멀리 벌어짐 // 위상 · 이 층 세기 · 든 높이(0~1) · 앞뒤(−0.5 뒤 ~ +0.5 앞, 디딘 걸음 몫)
    };
  });
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), p = new THREE.Vector3(), d = new THREE.Vector3(), f = new THREE.Vector3(), L = new THREE.Vector3();
  const hA = new THREE.Vector3(), hB = new THREE.Vector3(), hC = new THREE.Vector3(), hD = new THREE.Vector3(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), u0 = new THREE.Vector3(), hq = new THREE.Quaternion(), hqi = new THREE.Quaternion();
  /** 다리가 모자랄 때 발목(앞발 손목)을 세움: 발허리(발목 → 발볼)를 윗관절 쪽으로 돌려 두 뼈 IK 가 닿게 — 발뒤꿈치를 들고 곧게 디딘 고양이 다리(디지티그레이드).
   *  발가락은 반대로 돌려 바닥에 평평하게 둠 */
  function heel(l: typeof legs[number], T: THREE.Vector3) {
    const ank = l.list[l.front ? 4 : 3], toe = l.list[l.front ? 5 : 4], mid = l.list[l.front ? 3 : 2];
    if (!ank || !toe || !mid || !l.top) return;
    l.top.getWorldPosition(hA); mid.getWorldPosition(hB); ank.getWorldPosition(hC); toe.getWorldPosition(hD);
    const reach = (hA.distanceTo(hB) + hB.distanceTo(hC)) * 0.985, lf = hC.distanceTo(hD);
    v0.subVectors(hC, hD).normalize(); // 발볼 → 발목
    if (hA.distanceTo(p.copy(T).addScaledVector(v0, lf)) <= reach) return;
    u0.subVectors(hA, T).normalize(); // 발볼 → 윗관절(가장 세운 쪽)
    let lo = 0, hi = 1;
    for (let i = 0; i < 8; i++) { const t = (lo + hi) / 2; v1.copy(v0).lerp(u0, t).normalize(); if (hA.distanceTo(p.copy(T).addScaledVector(v1, lf)) <= reach) hi = t; else lo = t; }
    v1.copy(v0).lerp(u0, hi).normalize();
    hq.setFromUnitVectors(v0.negate(), v1.negate()); // 발목 → 발볼 방향을 돌림
    rotateWorld(ank, hq); rotateWorld(toe, hqi.copy(hq).invert());
  }
  const mix: GaitMix = { walk: 1, trot: 0, gallop: 0 }, offs = [0, 0, 0, 0];
  let measured = false, on = 0, beta = 0.66, hz = 0, len = 0.3, runShape = 0;
  const read = (S: typeof SW, bone: THREE.Bone, u: number, out: THREE.Quaternion) => {
    const it = S.m.get(bone.name); if (!it) return false;
    const r = it.evaluate(Math.min(u * S.dur, S.dur - 1e-4)); out.set(r[0], r[1], r[2], r[3]); return true;
  };
  /** 몸 기준 자리 재기: 걷기 동작 한 바퀴 동안 발볼이 다리 윗관절에서 어디쯤 있나(뼈만 잠깐 돌리고, 다음 화면에 동작이 다시 씀) */
  function measure(yaw: number) {
    measured = true;
    const unit = HR.unit;
    f.set(Math.sin(yaw), 0, Math.cos(yaw)); L.set(Math.cos(yaw), 0, -Math.sin(yaw));
    for (const l of legs) {
      if (!l.ik || !l.top) continue;
      const keep = l.list.map((b) => b.quaternion.clone());
      let ax = 0, ay = 0; const n = 24;
      for (let j = 0; j < n; j++) {
        for (const b of l.list) if (read(SW, b, j / n, qa)) b.quaternion.copy(qa);
        l.list[0].updateMatrixWorld(true);
        l.ik.ball(p); l.top.getWorldPosition(d); p.sub(d);
        ax += p.dot(f); ay += p.dot(L);
      }
      l.a.set(ax / n / unit, ay / n / unit);
      l.list.forEach((b, j) => b.quaternion.copy(keep[j]));
      l.list[0].updateMatrixWorld(true);
    }
  }
  const groundAt = (x: number, z: number, s: CatState) => { const g = surfaceAt(world, x, z, s.ground + HR.move.stepUp); return g >= 0 && Math.abs(g - s.ground) <= HR.move.stepUp ? g : s.ground; };

  const SETTLE = 0.2; // 멈춘 뒤 발 하나 고쳐 딛는 시간(초)
  let resting = false;
  return {
    reset() { on = 0; resting = false; for (const l of legs) { l.planted = false; l.w = 0; l.lift = 0; l.dev = 0; l.fresh = true; l.sT = -1; } },
    /** 지금 걸음 종류 비율·위상 등(몸·꼬리·카메라가 읽음) */
    get mix() { return mix; },
    get on() { return on; },
    get beta() { return beta; },
    get hz() { return hz; },
    legs,
    /** ① 다리 모양(동작 읽기) — 동작·살아 있는 몸을 입힌 뒤 */
    pose(s: CatState, dt: number) {
      if (!measured) measure(s.yaw);
      const ground = s.mode === 'move' && s.speed > 0.012 * catScale();
      // 멈춤(멈추기 동작·막 선 때): 든 발은 몸 밑에 내려놓고, 멀리 벌어진 발은 하나씩 고쳐 디딘 뒤 동작(서기)으로 넘김 → 멈출 때 발이 바닥에서 안 끌림
      resting = !ground && (s.mode === 'stop' || s.mode === 'move') && legs.some((l) => l.w > 1e-3);
      on = ground ? Math.min(1, on + dt / 0.1) : Math.max(0, on - dt / (resting ? 0.16 : 0.05));
      gaitMix(s.speed, mix);
      beta = dutyOf(mix); legPhases(mix, offs);
      hz = strideHz(s.speed); len = strideLen(s.speed);
      runShape = Math.min(1, mix.gallop + 0.35 * mix.trot);
      const busy = resting && legs.some((l) => l.sT >= 0 || !l.planted || l.far);
      for (const l of legs) {
        const want = ground ? on : resting && (busy || on > 0.03) ? 1 : 0; // 멈출 때: 몸(높이·기울기)이 서기 자세로 돌아온 뒤에 다리를 동작에 넘김
        l.w = want >= l.w ? Math.min(want, l.w + dt / 0.1) : Math.max(want, l.w - dt / (resting ? 0.15 : 0.06));
        if (l.w <= 1e-3 && !ground) { l.planted = false; l.lift = 0; l.dev = 0; l.fresh = true; l.sT = -1; continue; }
        if (ground) { l.u = frac(s.walkPhase - offs[l.i]); l.sT = -1; } else if (l.sT >= 0) l.u = beta + l.sT * (1 - beta); // 고쳐 딛는 발은 든 모양으로
        if (l.w <= 1e-3) continue;
        const u = l.u, wu = clipPhase('walk', l.i, u, beta), ru = clipPhase('run', l.i, u, beta);
        for (const b of l.list) {
          const okA = read(SW, b, wu, qa), okB = read(SR, b, ru, qb);
          if (!okA && !okB) continue;
          if (okA && okB) qa.slerp(qb, runShape); else if (okB) qa.copy(qb);
          b.quaternion.slerp(qa, l.w);
        }
        // 몸·꼬리가 읽는 값(위상으로 바로): 든 높이 · 앞뒤
        if (u < beta) { l.lift = 0; l.dev = 0.5 - u / beta; } else { const sw = (u - beta) / (1 - beta); l.lift = Math.sin(Math.PI * Math.min(1, Math.pow(sw, 0.8))); l.dev = ease(sw) - 0.5; }
      }
      legs[0].list[0]?.parent?.updateMatrixWorld(true);
    },
    /** ② 발 자리 + IK — 몸(등 굽힘·뜸)을 얹은 뒤 */
    place(s: CatState, dt: number) {
      if (legs.every((l) => l.w <= 1e-3)) return;
      const unit = HR.unit, k = catScale();
      f.set(Math.sin(s.yaw), 0, Math.cos(s.yaw)); L.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
      cat.root.updateMatrixWorld(true);
      const half = len * beta * 0.5; // 디딘 동안 몸이 가는 거리의 반
      const tol = 0.035 * k; // 멈춘 뒤 이보다 멀리 벌어진 발은 고쳐 디딤
      for (const l of legs) {
        if (!l.ik || !l.top) continue;
        l.top.getWorldPosition(l.N); l.N.addScaledVector(f, l.a.x * unit).addScaledVector(L, l.a.y * unit); // 몸 기준 자리(바닥)
        l.far = l.planted && Math.hypot(l.P.x - l.N.x, l.P.z - l.N.z) > tol;
      }
      if (resting) { // 든 발은 그대로 마저 내려놓고(몸 밑으로), 다 디뎠으면 가장 멀리 벌어진 발 하나를 고쳐 디딤
        for (const l of legs) if (l.w > 1e-3 && !l.planted && l.sT < 0) { l.sT = 0; l.sDur = Math.max(0.08, (1 - (l.u - beta) / (1 - beta)) * (1 - beta) / Math.max(1, hz)); l.S.copy(l.T); } // 남은 든 시간 동안 내려놓음
        const moving = legs.filter((l) => l.sT >= 0).length;
        if (moving < 3) { // 다리가 못 닿아 끌리는 발(strain)은 곧바로, 아니면 하나씩
          let best: typeof legs[number] | null = null, bd = 0;
          for (const l of legs) { const dd = Math.hypot(l.P.x - l.N.x, l.P.z - l.N.z) + (l.strain ? 1 : 0); if (l.w > 1e-3 && l.planted && (l.strain || l.far && moving === 0) && dd > bd && (l.strain || moving < 2)) { bd = dd; best = l; } }
          if (best) { best.sT = 0; best.sDur = SETTLE; best.planted = false; best.S.copy(best.P); }
        }
      }
      for (const l of legs) {
        if (!l.ik || !l.top || l.w <= 1e-3) continue;
        const restY = l.rest * unit;
        if (l.fresh) { // 막 켜짐: 지금 동작이 놓은 발 자리에서 시작
          l.fresh = false; l.ik.ball(l.T);
          l.planted = l.u < beta;
          if (l.planted) { l.P.copy(l.T); l.P.y = groundAt(l.P.x, l.P.z, s) + restY; } else l.S.copy(l.T);
        }
        if (resting && l.sT >= 0) { // 고쳐 딛기: 몸 밑 기준 자리로
          l.sT = Math.min(1, l.sT + dt / l.sDur);
          const e = ease(l.sT / 0.8), h = Math.sin(Math.PI * l.sT); // 앞으로는 먼저 다 가고 내려 디딤(내려앉으며 끌리지 않게)
          l.T.set(l.S.x + (l.N.x - l.S.x) * e, 0, l.S.z + (l.N.z - l.S.z) * e);
          l.T.y = groundAt(l.T.x, l.T.z, s) + restY + liftOf(mix, l.front) * 0.7 * h;
          if (l.sT >= 1) { l.sT = -1; l.planted = true; l.P.copy(l.T); l.P.y = groundAt(l.P.x, l.P.z, s) + restY; l.far = false; }
        } else if (on > 0 && !resting) {
          const stance = l.u < beta;
          if (stance && !l.planted) { // 디딤: 든 발이 가던 자리에 내려놓음
            l.planted = true; l.P.copy(l.T);
            l.P.y = groundAt(l.P.x, l.P.z, s) + restY;
          } else if (!stance && l.planted) { l.planted = false; l.S.copy(l.P); } // 뗌
          // 디딘 발이 너무 멀어짐(밀림·순간 이동) → 몸 기준 자리로
          if (l.planted && Math.hypot(l.P.x - l.N.x, l.P.z - l.N.z) > Math.max(len * ST.slipMax, 0.1 * k)) { l.P.copy(l.N).addScaledVector(f, (0.5 - l.u / beta) * half * 2); l.P.y = groundAt(l.P.x, l.P.z, s) + restY; }
          if (!l.planted) {
            const sw = (l.u - beta) / (1 - beta), left = (1 - sw) * (1 - beta) / Math.max(0.2, hz);
            p.copy(l.N).addScaledVector(f, half + s.speed * left); // 디딜 자리 = 몸 기준 + 반 걸음 + 남은 시간 동안 몸이 갈 거리
            // 갤럽 앞발: 일찍 앞으로 쭉 뻗었다가(조금 넘게) 디딤 자리로 당겨 내림 → 뻗음 자세가 길게(Muybridge 720)
            const g = l.front ? mix.gallop : 0, e = ease(sw) * (1 - g) + (1 - Math.pow(1 - sw, 2.5)) * g;
            if (g > 0) p.addScaledVector(f, ST.reach * len * g * Math.sin(Math.PI * Math.pow(sw, 1.4)));
            if (!l.front && mix.gallop > 0) p.addScaledVector(f, ST.body.hindReach * len * mix.gallop); // 갤럽 뒷발: 몸 밑 앞쪽에 디딤(모임)
            l.T.set(l.S.x + (p.x - l.S.x) * e, 0, l.S.z + (p.z - l.S.z) * e);
            l.T.y = groundAt(l.T.x, l.T.z, s) + restY + liftOf(mix, l.front) * l.lift;
          }
        }
        if (l.planted) l.T.copy(l.P);
        // 발볼을 T 로(세기 l.w 만큼)
        if (l.planted || l.lift < 0.3) heel(l, l.T); // 디딘(닿을) 발: 다리가 모자라면 발뒤꿈치를 듦
        l.ik.ball(p);
        d.subVectors(l.T, p).multiplyScalar(l.w);
        if (d.lengthSq() > 1e-10) l.ik.solve(d);
        l.strain = l.planted && l.w > 0.9 && l.ik.ball(p).distanceTo(l.T) > 0.012 * k; // 다리가 모자라 디딘 자리에 못 닿음
      }
      cat.root.updateMatrixWorld(true);
    },
  };
}
export type Stride = ReturnType<typeof createStride>;

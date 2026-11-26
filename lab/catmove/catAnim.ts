// 집고양이 놀이: 조작 상태(shared/houseMove.ts CatState) → 동작 고르기·시간·섞기.
// 동작 시간은 mixer 가 흘리지 않고 상태에서 바로 정한다(걷기 위상 = 간 거리, 멈추기·돌기 = 뿌리 이동과 같은 프레임) → 발이 안 미끄러짐.
// 상태가 바뀌면 바로 앞 섞인 자세를 얼려 두고 새 자세로 fade 초 동안 넘어간다.
import * as THREE from 'three';
import type { Cat, CatAction } from '../../src/cat/cat';
import { HR, quick } from '../../shared/houseScale';
import { gaitMix } from '../../shared/houseGait';
import type { CatState, Mode } from '../../shared/houseMove';
import { airPhase } from '../../shared/houseAir';
import { RULES } from '../../shared/rules';

const R = HR, C = R.clip, MV = R.move, J = R.jump, PW = R.paw;
interface Pose { a: CatAction; t: number; w: number }

const USED: CatAction[] = ['idle', 'walk', 'run', 'walk_stop_a', 'walk_stop_b', 'turn_l', 'turn_r', 'jump_takeoff', 'jump_air',
  'jump_land', 'paw_swipe', 'stand_to_sit', 'idle_sit', 'stand_to_lie', 'loaf', 'sit_to_stand', 'lie_to_stand'];
/** 이 상태로 들어갈 때 섞는 시간(초) */
const FADE: Record<Mode, number> = {
  move: 0.22, stop: 0.06, turn: 0.12, takeoff: 0.14, air: 0, land: 0, swipe: 0.18, sitDown: 0.25, sit: 0.05, lieDown: 0.2, loaf: 0.1, standUp: 0.15, climb: 0.15,
};
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

export function createCatAnim(cat: Cat) {
  const acts = new Map<CatAction, THREE.AnimationAction>();
  for (const a of USED) {
    const act = cat.actionOf?.(a);
    if (!act) { console.warn('[catPlay] 동작 없음', a); continue; }
    act.stopFading(); act.play(); act.paused = true; act.setEffectiveWeight(0);
    acts.set(a, act);
  }
  // 걷기 동작 그대로의 속도(m/s, 모델 단위 × 크기) → 재생 빠르기 = 실제 속도 / 이것
  const dur = (a: CatAction) => acts.get(a)?.getClip().duration ?? 1;
  // 커튼 동작이 모델에 있으면 씀(이름 climb_curtain·climb_hang). 없으면 대역
  const extra = (n: string) => { const a = cat.actionOf?.(n as CatAction); if (a) { a.stopFading(); a.play(); a.paused = true; a.setEffectiveWeight(0); acts.set(n as CatAction, a); return n as CatAction; } return null; };
  const climbUp = extra('climb_curtain'), climbHang = extra('climb_hang');
  let prev: Pose[] = [];
  let mode: Mode | null = null, blend = 1, fade = 0;

  function poseOf(s: CatState): Pose[] {
    const f = (frames: number) => frames / C.fps;
    switch (s.mode) {
      case 'move': {
        const v = s.speed;
        const gm = gaitMix(v), run = Math.min(1, gm.gallop + 0.35 * gm.trot); // 몸(등·머리·꼬리 뿌리)은 갤럽 비율만큼 뛰기 동작 · 다리는 catStride 가 다리마다 다시 읽음
        const go = smooth(v / 0.07);
        const out: Pose[] = [{ a: 'idle', t: s.restClock % dur('idle'), w: 1 - go }];
        if (go > 0) out.push({ a: 'walk', t: s.walkPhase * dur('walk'), w: go * (1 - run) }, { a: 'run', t: s.runPhase * dur('run'), w: go * run });
        return out;
      }
      case 'stop': return [{ a: s.stop!.side === 'a' ? 'walk_stop_a' : 'walk_stop_b', t: f(Math.min(s.t * C.fps * s.stop!.rate, C.stopLen)), w: 1 }];
      case 'turn': return [{ a: s.turn!.dir > 0 ? 'turn_l' : 'turn_r', t: f(Math.min(s.t * C.fps * MV.turnRate, C.turnLen)), w: 1 }];
      // 웅크림(0.05초)에 도약 동작 끝 5프레임(뒷다리를 펴며 밀어냄)을 몰아 재생 → 바로 공중
      case 'takeoff': return [{ a: 'jump_takeoff', t: f(Math.min(C.takeoffLen, C.takeoffLen - 5 + 5 * s.t / RULES.houseSize.air.crouch)), w: 1 }];
      // 공중: 위로 속도로 진행(막 뜸 → 꼭대기 → 착지 준비). 걸어서 떨어질 때는 중간부터
      case 'air': return [{ a: 'jump_air', t: f(airPhase(s.air!) * C.airLen), w: 1 }];
      // 착지: 높은 데서면 처음부터(웅크림), 낮으면 받는 자세를 건너뛰고 일어서는 쪽만
      case 'land': return [{ a: 'jump_land', t: f(Math.min((s.land?.hard ? 0 : 9) + s.t * C.fps * J.rate, C.landLen)), w: 1 }];
      case 'swipe': return [{ a: 'paw_swipe', t: f(Math.min(PW.from + s.t * C.fps * PW.rate, PW.to)), w: 1 }];
      case 'sitDown': return [{ a: 'stand_to_sit', t: f(Math.min(s.t * C.fps, C.sitDown)), w: 1 }];
      case 'sit': return [{ a: 'idle_sit', t: s.restClock % dur('idle_sit'), w: 1 }];
      case 'lieDown': return [{ a: 'stand_to_lie', t: f(Math.min(s.t * C.fps, C.lieDown)), w: 1 }];
      case 'loaf': return [{ a: 'loaf', t: s.restClock % dur('loaf'), w: 1 }];
      case 'climb': { // 커튼: 오르는 동작 climb_curtain·매달림 climb_hang(집사 담당이 만드는 중) — 없으면 걷기 동작을 세워서 대역
        const c = s.climb!;
        const up = climbUp ?? 'walk', hang = climbHang ?? 'idle';
        const go = Math.min(1, Math.hypot(c.v, c.side) / 0.15);
        return [{ a: up, t: c.phase * dur(up), w: go }, { a: hang, t: s.restClock % dur(hang), w: 1 - go }];
      }
      case 'standUp': return s.stand === 'loaf'
        ? [{ a: 'lie_to_stand', t: f(Math.min(s.t * C.fps, C.lieUp)), w: 1 }]
        : [{ a: 'sit_to_stand', t: f(Math.min(s.t * C.fps, C.sitUp)), w: 1 }];
    }
  }

  let last: Pose[] = [];
  return {
    /** 상태로 자세를 정하고 cat.update 까지 */
    apply(s: CatState, dt: number) {
      const cur = poseOf(s);
      if (s.mode !== mode) {
        // 바로 앞 섞인 자세를 얼려 둠(반복 동작도 그 순간 시간으로)
        prev = last.map((p) => ({ ...p }));
        // 빨리 재생되는 동작(작은 몸·멈추기)은 섞는 시간도 그만큼 짧게(얼린 앞 자세가 오래 남으면 발이 끌림)
        const rate = s.mode === 'stop' ? s.stop!.rate : s.mode === 'move' || s.mode === 'sit' || s.mode === 'loaf' ? 1 : quick();
        fade = mode === null ? 0 : FADE[s.mode] / Math.max(1, rate);
        // 착지 뒤·멈추기 끝·돌기 끝 → 서기는 발이 이미 서기 자리라 짧게
        if (s.mode === 'move' && (mode === 'stop' || mode === 'turn' || mode === 'land' || mode === 'air')) fade = 0.12; // 착지에서 바로 달리기로 짧게 섞기
        if (s.mode === 'air' && mode === 'move') fade = 0.08; // 달리다 바로 뜀·가장자리에서 떨어짐
        if (s.mode === 'land' && !s.land?.hard) fade = 0.08; // 낮은 착지는 받는 자세를 건너뛰므로 짧게 섞음
        blend = fade > 0 ? 0 : 1;
        mode = s.mode;
      }
      if (blend < 1) blend = Math.min(1, blend + dt / fade);
      const a = smooth(blend);
      const mix = new Map<CatAction, { t: number; w: number }>();
      for (const p of prev) if (a < 1) mix.set(p.a, { t: p.t, w: p.w * (1 - a) });
      for (const p of cur) {
        const m = mix.get(p.a);
        mix.set(p.a, { t: p.t, w: (m?.w ?? 0) + p.w * a });
      }
      for (const act of acts.values()) act.setEffectiveWeight(0);
      last = [];
      for (const [k, v] of mix) {
        const act = acts.get(k); if (!act || v.w < 1e-4) continue;
        act.time = Math.min(v.t, act.getClip().duration - 1e-4);
        act.setEffectiveWeight(v.w);
        last.push({ a: k, t: v.t, w: v.w });
      }
      cat.update(dt);
    },
    /** 처음부터(섞기 없이) */
    reset() { prev = []; last = []; mode = null; blend = 1; },
    /** 지금 섞인 동작 이름(점검용) */
    names: () => last.map((p) => `${p.a}:${p.w.toFixed(2)}`).join(' '),
    blending: () => blend < 1,
    /** 진짜 커튼 동작이 있나(없으면 걷기를 세워서 대역) */
    hasClimb: () => !!climbUp,
  };
}

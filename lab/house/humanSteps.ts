// 집사 행동 조각(걸음 하나하나): 길 따라 걷기 · 제자리 돌기 · 동작 한 번/잠깐 · 앉기·일어나기 · 기다리기.
// 머리(humanBrain.ts)가 이 조각을 줄 세워(plan) 차례로 돌린다. 끼어들면 지금 조각의 end() 를 부르고 새 줄로 바꿈.
import * as THREE from 'three';
import { HOUSE_HUMAN as H } from '../../shared/rules/house';
import type { HumanBody, Clip, PropKind } from './humanBody';
import type { Nav, V2 } from './humanNav';

export interface Step { name: string; start?(): void; tick(dt: number): boolean; end?(): void }

/** 몸 자리(뿌리)·방향·빠르기 — 조각들이 함께 고침 */
export interface Mover { pos: THREE.Vector3; yaw: number; v: number; pose: 'stand' | 'sit' | 'crouch' }

export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const yawTo = (from: V2, to: V2) => Math.atan2(to.x - from.x, to.z - from.z);
const D2R = Math.PI / 180;

export function makeSteps(body: HumanBody, nav: Nav, m: Mover) {
  const walkClip = (kind: string): Clip => (kind === 'carry' ? 'Walk_Carry_Loop' : 'Walk_Loop');
  const clipSpeed = (kind: string) => (kind === 'carry' ? H.clip.carrySpeed : H.clip.walkSpeed);

  /** 걸음 동작을 지금 빠르기에 맞춤. 멈춰 있으면 서 있기 */
  function gait(kind: string, turning: number) {
    if (m.v > 0.04 || turning > 0.2) {
      body.play(walkClip(kind), { fade: 0.3 });
      const r = m.v / clipSpeed(kind);
      body.setRate(Math.max(r, turning > 0.2 ? 0.55 : H.move.minRate));
    } else body.play(kind === 'carry' ? 'Walk_Carry_Loop' : 'Idle_Loop', { fade: 0.35, rate: kind === 'carry' ? 0.0001 : 1 });
  }

  /** 제자리에서 yaw 쪽으로 몸 돌리기(한 프레임). 남은 각(라디안) */
  function turnStep(yaw: number, dt: number, rate: number = H.move.turn) {
    const d = wrap(yaw - m.yaw), s = rate * D2R * dt;
    m.yaw += Math.max(-s, Math.min(s, d));
    return Math.abs(wrap(yaw - m.yaw));
  }

  /** 길 따라 걷기. to 가 함수면 쫓기(길을 자주 다시 찾음). final = 길 끝에서 곧장 들어갈 자리(소파 앞 등 막힌 칸) */
  function go(to: V2 | (() => V2), o: { speed?: keyof typeof H.speed; final?: V2; face?: number; stop?: number; kind?: 'walk' | 'carry'; onTick?: (dt: number) => boolean } = {}): Step {
    let pts: V2[] = [], i = 0, again = 0, done = false;
    const speed = H.speed[o.speed ?? 'walk'], kind = o.kind ?? (o.speed === 'carry' ? 'carry' : 'walk');
    const goal = () => (typeof to === 'function' ? to() : to);
    const plan = () => {
      const g = goal();
      pts = nav.path({ x: m.pos.x, z: m.pos.z }, g) ?? [g];
      if (o.final) pts.push(o.final);
      i = 0;
    };
    return {
      name: 'go',
      start: plan,
      tick(dt) {
        if (o.onTick?.(dt)) return true;
        if (typeof to === 'function' && (again -= dt) <= 0) { again = H.nav.repath; plan(); }
        const end = pts[pts.length - 1];
        if (!done) {
          while (i < pts.length - 1 && Math.hypot(pts[i].x - m.pos.x, pts[i].z - m.pos.z) < 0.18) i++;
          const tg = pts[i];
          let left = Math.hypot(tg.x - m.pos.x, tg.z - m.pos.z);
          for (let k = i; k < pts.length - 1; k++) left += Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].z - pts[k].z);
          const stop = o.stop ?? 0.04;
          if (left <= stop + 0.015) done = true;
          else {
            const want = yawTo(m.pos, tg), dy = Math.abs(wrap(want - m.yaw));
            turnStep(want, dt, H.move.turn * (m.v < 0.2 ? 0.8 : 1));
            let cap = speed * THREE.MathUtils.clamp(1 - (dy - H.move.turnSlow * D2R) / 1.2, 0.12, 1);
            cap = Math.min(cap, Math.sqrt(2 * H.move.decel * Math.max(0, left - stop)));
            m.v = m.v < cap ? Math.min(cap, m.v + H.move.accel * dt) : Math.max(cap, m.v - H.move.decel * dt);
            const s = Math.min(m.v * dt, Math.max(0, left - stop));
            if (left < 0.25 && i === pts.length - 1) {
              // 끝 가까이: 바라보는 쪽이 아니라 목표로 곧장(빙글빙글 맴돌지 않게)
              const d = Math.hypot(tg.x - m.pos.x, tg.z - m.pos.z) || 1;
              m.pos.x += (tg.x - m.pos.x) / d * s; m.pos.z += (tg.z - m.pos.z) / d * s;
            } else { m.pos.x += Math.sin(m.yaw) * s; m.pos.z += Math.cos(m.yaw) * s; }
            gait(kind, dy);
            return false;
          }
        }
        m.v = Math.max(0, m.v - H.move.decel * 2 * dt);
        const face = o.face ?? (typeof to === 'function' ? yawTo(m.pos, goal()) : undefined);
        const rest = face === undefined ? 0 : turnStep(face, dt);
        gait(kind, rest);
        if (rest < 0.05 && m.v < 0.05) { void end; return true; }
        return false;
      },
    };
  }

  function turn(yaw: number | (() => number)): Step {
    return {
      name: 'turn',
      tick(dt) {
        const rest = turnStep(typeof yaw === 'function' ? yaw() : yaw, dt);
        gait('walk', rest);
        return rest < 0.05;
      },
    };
  }

  /** 동작 한 번(loop 아니면 끝까지) 또는 secs 동안. at = 동작 시간(초)에 부를 일 */
  function anim(clip: Clip, o: { secs?: number; rate?: number; fade?: number; from?: number; prop?: PropKind; at?: { t: number; fn: () => void }[]; each?: (t: number, dt: number) => boolean | void; end?: () => void } = {}): Step {
    let t = 0;
    const fired = new Set<number>();
    const rate = o.rate ?? 1;
    return {
      name: clip,
      start() { m.v = 0; body.play(clip, { fade: o.fade ?? 0.3, rate, from: o.from, loop: o.secs !== undefined ? true : undefined }); if (o.prop) body.setProp(o.prop); },
      tick(dt) {
        t += dt;
        const ct = (o.from ?? 0) + t * rate;
        o.at?.forEach((e, k) => { if (!fired.has(k) && ct >= e.t) { fired.add(k); e.fn(); } });
        if (o.each?.(ct, dt)) return true;
        if (o.secs !== undefined) return t >= o.secs;
        return ct >= body.dur(clip) - 0.25 * rate; // 끝나기 직전에 다음으로 넘겨 부드럽게
      },
      end() { if (o.prop) body.setProp('none'); o.end?.(); },
    };
  }

  /** 소파에 앉기: 엉덩이가 뒤로 가는 만큼 뿌리를 뒤로 밀어 디딘 발이 제자리(동작 = 제자리판) */
  function sitDown(): Step {
    const st = new THREE.Vector3();
    return anim('Sitting_Enter', {
      fade: 0.25, at: [{ t: 0.0, fn: () => { st.copy(m.pos); m.pose = 'sit'; body.lift(H.clip.seatDrop); } }],
      each: (ct) => { const k = THREE.MathUtils.smoothstep(ct / body.dur('Sitting_Enter'), 0.05, 0.85); m.pos.set(st.x - Math.sin(m.yaw) * H.clip.sitSlide * k, 0, st.z - Math.cos(m.yaw) * H.clip.sitSlide * k); },
    });
  }
  function standUp(): Step {
    const st = new THREE.Vector3();
    return anim('Sitting_Exit', {
      fade: 0.2, at: [{ t: 0.0, fn: () => { st.copy(m.pos); body.setProp('none'); } }, { t: 0.45, fn: () => { body.lift(0); m.pose = 'stand'; } }],
      each: (ct) => { const k = THREE.MathUtils.smoothstep(ct / body.dur('Sitting_Exit'), 0.1, 0.9); m.pos.set(st.x + Math.sin(m.yaw) * H.clip.sitSlide * k, 0, st.z + Math.cos(m.yaw) * H.clip.sitSlide * k); },
    });
  }
  /** 쭈그린 자세에서 일어나기 */
  function rise(): Step {
    return { name: 'rise', start() { body.lean(0); body.play('Idle_Loop', { fade: 0.5 }); m.pose = 'stand'; }, tick: () => true };
  }
  function wait(secs: number, each?: (dt: number) => boolean | void): Step {
    let t = 0;
    return { name: 'wait', tick(dt) { t += dt; return !!each?.(dt) || t >= secs; } };
  }
  const call = (fn: () => void): Step => ({ name: 'call', tick() { fn(); return true; } });

  return { go, turn, anim, sitDown, standUp, rise, wait, call, turnStep, gait };
}
export type Steps = ReturnType<typeof makeSteps>;

// 2인용 준비(구조만): 사람이 아빠를 조작할 때의 '머리'. AI 머리(humanBrain) 대신 입력(HumanInput)으로 같은 몸(humanBody·humanSteps)을 움직인다.
// 실제 2인용(네트워크)은 아직 없음. 시험장에서 T 로 바꿔 IJKL 로 걸어 보고, M 으로 잡기, , 로 줍기.
import * as THREE from 'three';
import { HOUSE_HUMAN as H } from '../../shared/rules/house';
import type { HumanBody } from './humanBody';
import type { Nav } from './humanNav';
import { makeSteps, wrap, type Mover, type Step } from './humanSteps';
import type { HumanWorld } from './humanBrain';

/** 사람 입력: 이동 방향(세계 x·z, 길이 0~1) · 빠르게 · 잡기 · 줍기(누른 순간 true) */
export interface HumanInput { x: number; z: number; run: boolean; grab: boolean; pick: boolean }

export function createPilot(body: HumanBody, nav: Nav, world: HumanWorld, m: Mover) {
  const S = makeSteps(body, nav, m);
  let act: Step | null = null;
  const input: HumanInput = { x: 0, z: 0, run: false, grab: false, pick: false };

  /** 허리 숙여 손 뻗기(잡기·줍기 공통): 손이 가장 낮은 때 hit() */
  function bend(target: THREE.Vector3 | null, hit: () => void): Step {
    let done = false;
    return S.anim('Farm_Harvest', {
      from: H.clip.harvestT - 0.75, rate: 1.9, fade: 0.15,
      each: (ct) => {
        const w = target ? THREE.MathUtils.clamp(1 - Math.abs(ct - H.clip.harvestT) / 0.45, 0, 1) : 0;
        if (target) { body.reach('L', target, m.pos.clone().setY(0.6), w); body.reach('R', target, m.pos.clone().setY(0.6), w); }
        if (!done && ct >= H.clip.harvestT) { done = true; hit(); }
      },
      end: () => { body.reach('L', null); body.reach('R', null); },
    });
  }

  function update(dt: number) {
    if (act) {
      if (act.tick(dt)) { act.end?.(); act = null; }
      return;
    }
    if (input.grab) {
      input.grab = false;
      const c = world.catPos();
      const near = Math.hypot(c.x - m.pos.x, c.z - m.pos.z) < H.grab.start + 0.2 ? c.clone() : null;
      act = bend(near, () => {
        if (near && !world.catHidden() && Math.hypot(world.catPos().x - near.x, world.catPos().z - near.z) < H.grab.radius) world.onCaught();
      });
      act.start?.();
      return;
    }
    if (input.pick) {
      input.pick = false;
      const p = world.propsDown().sort((a, b) => a.pos.distanceTo(m.pos) - b.pos.distanceTo(m.pos))[0];
      const ok = p && p.pos.distanceTo(m.pos) < 0.8;
      act = bend(ok ? p.pos : null, () => { if (ok) world.restoreProp(p.id); });
      act.start?.();
      return;
    }
    // 걷기: 가려는 쪽으로 돌며 나아감(AI 와 같은 걸음 동작·발 맞춤)
    const len = Math.min(1, Math.hypot(input.x, input.z));
    const want = len > 0.1 ? (input.run ? H.speed.chase : H.speed.walk) * len : 0;
    let turning = 0;
    if (len > 0.1) {
      const yaw = Math.atan2(input.x, input.z);
      turning = Math.abs(wrap(yaw - m.yaw));
      S.turnStep(yaw, dt);
    }
    m.v = m.v < want ? Math.min(want, m.v + H.move.accel * dt) : Math.max(want, m.v - H.move.decel * dt);
    const nx = m.pos.x + Math.sin(m.yaw) * m.v * dt, nz = m.pos.z + Math.cos(m.yaw) * m.v * dt;
    if (nav.free({ x: nx, z: nz })) { m.pos.x = nx; m.pos.z = nz; } else m.v = 0; // 가구·벽에 막힘
    S.gait('walk', turning);
    body.lookAt(null);
  }
  return { input, update, reset() { act?.end?.(); act = null; m.v = 0; } };
}
export type Pilot = ReturnType<typeof createPilot>;

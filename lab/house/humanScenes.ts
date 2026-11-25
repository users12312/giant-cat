// 집사(아빠)의 긴 장면들: 안아서 방석에 · 안전장치(깨지는 물건을 높은 곳으로) · 소파 앉기(빈 자리 고르기·자리 물건 치우기)
//  · 항복 giveUp(머리 감싸기 → 비틀비틀 → 털썩 → 팔 늘어뜨림, 밖에서만 부름) · 저녁 마무리 eveningCuddle(고양이 안고 TV).
// (안전장치 = 깨지는 물건을 벽 쪽 바닥에 내려놓기, 사장님 11-20)
// 머리(humanBrain)가 ctx 를 넘겨 부르고, 돌려받은 걸음 줄(Step[])을 setPlan 으로 돌린다.
import * as THREE from 'three';
import { HOUSE_HUMAN as H } from '../../shared/rules/house';
import type { HumanBody } from './humanBody';
import type { Nav, V2 } from './humanNav';
import { yawTo, type Mover, type Step, type Steps } from './humanSteps';
import type { React } from './humanReact';
import type { IconKind } from './humanIcons';
import type { HumanWorld } from './humanBrain';

export interface Ctx {
  // (humanStage 도 이 Ctx 를 씀)
  body: HumanBody; nav: Nav; world: HumanWorld; S: Steps; Rx: React; m: Mover; cat: THREE.Vector3;
  icon(k: IconKind, secs?: number): void;
}

const v2 = (p: THREE.Vector3): V2 => ({ x: p.x, z: p.z });
const TV = new THREE.Vector3(0.2, 1.25, -2.35);

export function makeScenes(c: Ctx) {
  const { body, nav, world, S, Rx, m } = c;
  const tmp = new THREE.Vector3();
  const fwd = () => new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw));
  const left = () => new THREE.Vector3(Math.cos(m.yaw), 0, -Math.sin(m.yaw));

  function nearFree(p: THREE.Vector3): V2 {
    for (let r = 0.3; r < 1.5; r += 0.1) for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const q = { x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r };
      if (nav.free(q)) return q;
    }
    return v2(p);
  }
  /** 물건 앞 dist 만큼 떨어진 빈 자리 */
  function standBy(p: THREE.Vector3, dist: number): V2 {
    const d = yawTo(v2(p), v2(m.pos));
    const st = { x: p.x + Math.sin(d) * dist, z: p.z + Math.cos(d) * dist };
    return nav.free(st) ? st : nearFree(p);
  }
  /** 가슴께로 안기(두 손을 가슴 앞으로) */
  function hug(w: number, t: number) {
    const f = fwd(), sd = left();
    const p = m.pos.clone().addScaledVector(f, 0.22).setY(1.1 + Math.sin(t * 3) * 0.015);
    body.reach('L', p.clone().addScaledVector(sd, 0.06), m.pos.clone().addScaledVector(sd, 0.45).setY(0.85), w);
    body.reach('R', p.clone().addScaledVector(sd, -0.06), m.pos.clone().addScaledVector(sd, -0.45).setY(0.85), w);
  }
  const unreach = () => S.call(() => { body.reach('L', null); body.reach('R', null); });
  /** 허리 숙여 고양이를 받쳐 들고 일어남 */
  const lift = (): Step => S.anim('Farm_Harvest', { from: H.clip.harvestT, rate: 0.9, fade: 0.15, at: [{ t: H.clip.harvestT + 0.02, fn: () => world.holdCat!(body.held) }], each: (ct) => ct > 2.1 });

  /** 잡은 뒤: 들어 올려 품에 안고 살랑(♥) → 방석으로 데려가 내려놓음(onCaught) → 작은 한숨 */
  function carryCat(after: () => void, heavy = false, pre?: Step[]): Step[] {
    c.icon('heart', 3.2);
    let t = 0;
    // heavy(1단계 고양이): 들어 올리며 허리가 뒤로 확 젖혀지고 한 번 휘청 → 천천히 나름
    const steps: Step[] = [...(pre ?? [lift()]), S.anim('Walk_Carry_Loop', {
      secs: heavy ? 2.4 : 2.0, rate: 0.0001, fade: 0.45,
      each: (_c, dt) => {
        t += dt; hug(Math.min(1, t / 0.5), t);
        if (heavy) {
          body.lean(H.stage.heavyLean * Math.min(1, t / 0.35) + Math.sin(t * 7) * 3 * Math.max(0, 1 - t / 1.6));
          if (t > 0.35 && t < 0.9) { const s = Math.sin((t - 0.35) / 0.55 * Math.PI) * 0.35; m.pos.x += Math.cos(m.yaw) * s * dt; m.pos.z -= Math.sin(m.yaw) * s * dt; } // 옆으로 비틀
          if (Math.abs(t - 0.4) < dt) { c.icon('shock', 1.0); body.sigh(); }
        } else body.lean(-4 + Math.sin(t * 3) * 3);
        body.lookAt(body.held.getWorldPosition(tmp), 0.9);
      },
      end: () => body.lean(0),
    })];
    const bed = world.bed?.();
    if (bed) {
      steps.push(S.go(standBy(bed, H.clip.harvestReach), { speed: heavy ? 'heavy' : 'carry', kind: 'carry', stop: 0.03, onTick: (dt) => { t += dt; hug(1, t); if (heavy) body.lean(H.stage.heavyLean * 0.7); body.lookAt(body.held.getWorldPosition(tmp), 0.6); return false; } }),
        S.turn(() => yawTo(m.pos, v2(bed))), unreach());
    }
    steps.push(
      S.anim('Farm_Harvest', { rate: 1.1, fade: 0.3, at: [{ t: H.clip.harvestT, fn: () => { world.holdCat!(null); world.onCaught(); } }] }),
      S.anim('Idle_Loop', { secs: 1.1, fade: 0.4, at: [{ t: 0.1, fn: () => body.sigh() }] }),
      S.call(after),
    );
    return steps;
  }

  /** '안 돼' 손짓: 고양이 쪽으로 손바닥을 내밀어 흔듦(걷는 동안) */
  function noNo() {
    let t = 0;
    return (dt: number) => {
      t += dt;
      const sh = body.bones.upR.getWorldPosition(new THREE.Vector3());
      const to = tmp.copy(c.cat).sub(sh).setY(0).normalize();
      const sd = new THREE.Vector3(-to.z, 0, to.x);
      body.reach('R', sh.clone().addScaledVector(to, 0.5).addScaledVector(sd, Math.sin(t * 14) * 0.07).setY(sh.y + 0.05), sh.clone().addScaledVector(sd, 0.3).setY(sh.y - 0.4), 0.85);
      body.lookAt(c.cat, 1);
      return false;
    };
  }
  /** 안전장치: 남은 깨지는 물건 하나를 집어(아기 안전장치처럼) 벽 쪽 바닥에 조심스레 내려놓음(떨어질 곳이 없게) → 고양이 보며 고개 젓기 */
  function secure(item: { id: string; pos: THREE.Vector3 }, after: () => void): Step[] {
    c.icon('see', 1.4);
    const pos = item.pos.clone();
    const safe = world.safeSpot?.() ?? new THREE.Vector3(...H.safety.spot);
    const carry = !!world.carryProp;
    const reachTo = (p: THREE.Vector3, k: number) => (ct: number) => {
      const w = THREE.MathUtils.clamp(1 - Math.abs(ct - H.clip.tableT) / 0.35, 0, 1) * k;
      body.reach('L', p.clone().addScaledVector(left(), 0.06), m.pos.clone().addScaledVector(left(), 0.5).setY(0.9), w);
      body.reach('R', p.clone().addScaledVector(left(), -0.06), m.pos.clone().addScaledVector(left(), -0.5).setY(0.9), w);
    };
    return [
      S.go(standBy(pos, H.clip.tableReach), { speed: 'hurry', stop: 0.03, onTick: noNo() }),
      unreach(),
      S.turn(() => yawTo(m.pos, v2(pos))),
      S.anim('PickUp_Table', { rate: 1.0, fade: 0.2, each: reachTo(pos, 0.8), at: [{ t: H.clip.tableT, fn: () => { if (carry) world.carryProp!(item.id, body.held); } }] }),
      unreach(),
      S.go(standBy(safe, H.clip.harvestReach), { speed: carry ? 'carry' : 'walk', stop: 0.03 }),
      S.turn(() => yawTo(m.pos, v2(safe))),
      // 허리 숙여 벽 쪽 바닥에 조심스레 내려놓음(천천히, 손이 바닥까지)
      S.anim('Farm_Harvest', {
        rate: 0.85, fade: 0.3,
        each: (ct) => {
          const w = THREE.MathUtils.clamp(1 - Math.abs(ct - H.clip.harvestT) / 0.5, 0, 1);
          body.reach('L', safe.clone().addScaledVector(left(), 0.06).setY(safe.y + 0.06), m.pos.clone().setY(0.9), w * 0.85);
          body.reach('R', safe.clone().addScaledVector(left(), -0.06).setY(safe.y + 0.06), m.pos.clone().setY(0.9), w * 0.85);
          body.lookAt(safe, 0.9);
        },
        at: [{ t: H.clip.harvestT, fn: () => { if (carry) world.carryProp!(item.id, null); world.moveProp?.(item.id, safe); } }],
      }),
      unreach(),
      S.anim('Idle_No_Loop', { secs: 1.3, fade: 0.3, each: () => { body.lookAt(c.cat, 0.8); } }),
      S.call(after),
    ];
  }

  /** 소파 자리: 비어 있는 칸(앉는 면 위 물건 없음)을 고름. 다 차 있으면 가운데 칸 + 그 물건 */
  function seat(): { x: number; item: { id: string; pos: THREE.Vector3 } | null } {
    const all = world.props?.().filter((p) => !p.down && p.pos.y > 0.3 && p.pos.y < 0.95 && p.pos.z > 1.35 && p.pos.z < 2.25) ?? [];
    for (const x of H.sofa.seats) {
      if (!all.some((p) => Math.abs(p.pos.x - x) < H.sofa.half)) return { x, item: null };
    }
    const x = H.sofa.seats[0];
    return { x, item: all.find((p) => Math.abs(p.pos.x - x) < H.sofa.half) ?? null };
  }
  /** 소파에 가서 앉기까지(앉을 자리에 물건이 있으면 집어 팔걸이 위로 치움) */
  function sitOnSofa(o: { speed?: 'walk' | 'carry' | 'weary'; onTick?: (dt: number) => boolean } = {}): Step[] {
    const s = seat();
    const approach = { x: s.x, z: H.sofa.approach }, final = { x: s.x, z: H.sofa.final };
    const steps: Step[] = [S.go(approach, { speed: o.speed ?? 'walk', face: Math.PI, onTick: o.onTick })];
    if (s.item && world.moveProp) {
      const it = s.item;
      steps.push(S.anim('PickUp_Table', {
        rate: 1.0, fade: 0.25,
        each: (ct) => { const w = THREE.MathUtils.clamp(1 - Math.abs(ct - H.clip.tableT) / 0.35, 0, 1); body.reach('R', it.pos, m.pos.clone().addScaledVector(left(), -0.5).setY(0.8), w); },
        at: [{ t: H.clip.tableT, fn: () => world.moveProp!(it.id, new THREE.Vector3(...H.sofa.arm)) }],
      }), unreach());
    }
    steps.push(S.go(approach, { final, speed: o.speed === 'carry' ? 'carry' : 'walk', face: Math.PI, stop: 0.02 }), S.sitDown());
    return steps;
  }

  /** 항복(밖에서 부름: 엉망 게이지 가득): 깜짝 → 머리 감싸기 → 비틀비틀 소파로 → 털썩 → 팔 늘어뜨림(onGiveUp) */
  function giveUp(): Step[] {
    c.icon('shock', 1.8);
    let t = 0;
    const stagger = (dt: number) => {
      t += dt;
      body.lean(10 + Math.sin(t * 3.2) * 7);
      body.lookAt(m.pos.clone().addScaledVector(fwd(), 1.5).addScaledVector(left(), Math.sin(t * 2.3) * 0.8).setY(0.6), 0.8);
      return false;
    };
    const g = H.giveUp;
    return [
      Rx.headHold(m.pos.clone().addScaledVector(fwd(), 1).setY(0.3)),
      S.call(() => c.icon('giveup', 3)),
      S.go({ x: g.at.x + 0.3, z: H.sofa.approach }, { speed: 'weary', face: Math.PI, onTick: stagger }),
      S.call(() => body.lean(0)),
      ...Rx.flop(1e9, { onLie: () => { world.onGiveUp?.(); c.icon('sleep', 1e9); }, dangle: true }),
    ];
  }

  /** 저녁 마무리: 고양이를 안아 소파에 앉아 무릎에 두고 쓰다듬으며 TV 를 봄(끝나지 않음) */
  function eveningCuddle(catPos: THREE.Vector3): Step[] {
    const hold = !!world.holdCat;
    const at = catPos.clone();
    let t = 0;
    const steps: Step[] = [];
    if (hold) {
      steps.push(S.go(standBy(at, H.clip.harvestReach), { speed: 'walk', stop: 0.03 }), S.turn(() => yawTo(m.pos, v2(at))),
        S.anim('Farm_Harvest', { rate: 1.1, fade: 0.3, each: (ct) => ct >= H.clip.harvestT - 0.05 }), lift(), S.call(() => c.icon('heart', 2.5)));
    }
    steps.push(...sitOnSofa({ speed: hold ? 'carry' : 'walk', onTick: hold ? (dt) => { t += dt; hug(1, t); return false; } : undefined }));
    if (hold) steps.splice(steps.length - 1, 0, unreach(), S.call(() => body.holdAt(new THREE.Vector3(...H.evening.lap))));
    steps.push(S.anim('Sitting_Idle_Loop', {
      secs: 1e9, fade: 0.4,
      each: (_c, dt) => {
        t += dt;
        const lap = body.held.getWorldPosition(tmp).clone();
        const stroke = Math.sin(t * 2.2) * 0.07;
        // 오른손으로 등을 쓰다듬고, 왼손은 고양이 옆을 받침. 고개는 TV, 가끔 무릎을 내려다봄
        body.reach('R', lap.clone().addScaledVector(left(), stroke).setY(lap.y + 0.08), m.pos.clone().addScaledVector(left(), -0.5).setY(0.55), hold ? 0.9 : 0);
        body.reach('L', lap.clone().addScaledVector(left(), 0.12).setY(lap.y + 0.02), m.pos.clone().addScaledVector(left(), 0.5).setY(0.5), hold ? 0.7 : 0);
        const glance = Math.sin(t * 0.45) > 0.75;
        body.lookAt(glance ? lap : TV, 0.85);
        if (!hold) body.lookAt(glance ? at : TV, 0.85);
      },
    }));
    return steps;
  }

  let hugT = 0;
  return { nearFree, standBy, carryCat, secure, sitOnSofa, giveUp, eveningCuddle, hugNow: () => { hugT += 1 / 60; hug(1, hugT); } };
}
export type Scenes = ReturnType<typeof makeScenes>;

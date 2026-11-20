// 집사의 웃긴 반응(얼굴 없이 몸짓으로, 과장된 박자 = 예비 동작 → 동작 → 여운). 동작 묶음에 없는 몸짓은
// 있는 동작 위에 뼈를 코드로 더해 만든다(상체 숙임·젖힘 lean, 팔 뻗기 reach, 고개 lookAt, 한숨 sigh).
//  흠칫(봤을 때) · 휘청(떨어진 물건에 발이 걸림) · 머리 감싸기(엉망을 봄) · 헛손질 뒤 허탈 · 쓰다듬기 · 소파에 털썩 드러눕기
import * as THREE from 'three';
import { HOUSE_HUMAN as H } from '../../shared/rules/house';
import type { HumanBody } from './humanBody';
import type { Mover, Step, Steps } from './humanSteps';

const ease = (x: number) => x * x * (3 - 2 * x);
/** 0~1 구간 k 에서 a→b 로 */
const seg = (t: number, a: number, b: number) => ease(THREE.MathUtils.clamp((t - a) / (b - a), 0, 1));

export function makeReact(body: HumanBody, S: Steps, m: Mover) {
  const side = () => new THREE.Vector3(Math.cos(m.yaw), 0, -Math.sin(m.yaw)); // 몸 왼쪽
  const fwd = () => new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw));

  /** 흠칫: 뒤로 살짝 젖혔다가(0.15) 앞으로 숙이며 노려봄 */
  function flinch(target: THREE.Vector3, secs: number, onTick?: (dt: number) => void): Step {
    let t = 0;
    return S.anim('Idle_Loop', {
      secs, fade: 0.12,
      each: (_c, dt) => {
        t += dt; onTick?.(dt);
        body.lean(-12 * (1 - seg(t, 0.12, 0.3)) + 10 * seg(t, 0.2, secs));
        body.lookAt(target, 1);
      },
    });
  }

  /** 휘청: 발이 걸려 앞으로 고꾸라질 뻔 → 두 팔 휘저음 → 바로 섬 */
  function stumble(): Step {
    let t = 0;
    const T = 0.95;
    return S.anim('Idle_Loop', {
      secs: T, fade: 0.08,
      each: (_c, dt) => {
        t += dt;
        // 앞으로 쏠림(남은 빠르기로 조금 더 감) → 버팀
        const v = Math.max(0, 0.9 * (1 - t / 0.35));
        m.pos.addScaledVector(fwd(), v * dt);
        body.lean(26 * seg(t, 0, 0.18) * (1 - seg(t, 0.45, T)));
        const flail = Math.sin(t * 22) * 0.12 * (1 - seg(t, 0.5, T));
        const s = side(), f = fwd(), up = m.pos.clone().setY(1.25);
        const w = 1 - seg(t, 0.6, T);
        body.reach('L', up.clone().addScaledVector(s, 0.55).addScaledVector(f, 0.2).setY(1.2 + flail), up.clone().addScaledVector(s, 0.5).setY(0.9), w);
        body.reach('R', up.clone().addScaledVector(s, -0.55).addScaledVector(f, 0.2).setY(1.2 - flail), up.clone().addScaledVector(s, -0.5).setY(0.9), w);
      },
      end: () => { body.lean(0); body.reach('L', null); body.reach('R', null); },
    });
  }

  /** 머리 감싸기: 두 손으로 머리 옆을 잡고 뒤로 젖힘 → 좌우로 고개 흔들며 숙임 */
  function headHold(at: THREE.Vector3): Step {
    let t = 0;
    const T = 1.9;
    return S.anim('Idle_Loop', {
      secs: T, fade: 0.2,
      each: (_c, dt) => {
        t += dt;
        const hp = body.headPos(new THREE.Vector3()), s = side(), f = fwd();
        const w = seg(t, 0.05, 0.35) * (1 - seg(t, T - 0.35, T));
        body.reach('L', hp.clone().addScaledVector(s, 0.11).addScaledVector(f, 0.02).setY(hp.y + 0.08), hp.clone().addScaledVector(s, 0.5).addScaledVector(f, 0.15).setY(hp.y - 0.05), w);
        body.reach('R', hp.clone().addScaledVector(s, -0.11).addScaledVector(f, 0.02).setY(hp.y + 0.08), hp.clone().addScaledVector(s, -0.5).addScaledVector(f, 0.15).setY(hp.y - 0.05), w);
        body.lean(-14 * seg(t, 0, 0.3) * (1 - seg(t, 0.55, 0.9)) + 12 * seg(t, 0.7, 1.1) * (1 - seg(t, T - 0.3, T)));
        const sway = Math.sin(t * 9) * 0.5 * seg(t, 0.7, 0.9) * (1 - seg(t, 1.5, T));
        body.lookAt(at.clone().addScaledVector(s, sway), 0.9);
      },
      end: () => { body.lean(0); body.reach('L', null); body.reach('R', null); body.lookAt(null); },
    });
  }

  /** 헛손질 뒤: 숙인 채 굳음(여운) → 천천히 일어나며 고개 젓기 */
  function whiff(): Step[] {
    let t = 0;
    return [
      S.anim('Farm_Harvest', { secs: 0.45, rate: 0.0001, from: H.clip.harvestT, fade: 0.1, each: (_c, dt) => { t += dt; body.lean(10 * seg(t, 0, 0.2)); } }),
      S.anim('Idle_No_Loop', { secs: 1.1, fade: 0.45, rate: 1.4, at: [{ t: 0.05, fn: () => body.lean(0) }] }),
    ];
  }

  /** 쓰다듬기: 쭈그려 앉아 오른손으로 고양이 등을 쓸어 줌 */
  function pet(cat: () => THREE.Vector3, secs = 2.4): Step[] {
    let t = 0;
    return [
      S.call(() => { m.pose = 'crouch'; }),
      S.anim('Crouch_Idle_Loop', {
        secs, fade: 0.4,
        each: (_c, dt) => {
          t += dt;
          const c = cat(), f = fwd();
          const stroke = Math.sin(t * 5.5) * 0.06;
          const w = seg(t, 0.35, 0.7) * (1 - seg(t, secs - 0.4, secs));
          body.reach('R', c.clone().addScaledVector(f, stroke).setY(c.y + 0.1 + Math.abs(stroke) * 0.3), m.pos.clone().addScaledVector(side(), -0.5).setY(0.5), w);
          body.lean(12 * w);
          body.lookAt(c, 0.9);
        },
        end: () => { body.reach('R', null); body.lean(0); body.lookAt(null); },
      }),
      S.rise(),
    ];
  }

  /** 소파에 털썩 드러눕기(엉망이 심해 포기): 앉듯이 → 소파 길이 방향으로 누움(LayToIdle 첫 자세) → 쉬었다가 일어남(LayToIdle 그대로) */
  function flop(rest: number, o: { onLie?: () => void; dangle?: boolean } = {}): Step[] {
    const L = H.giveUp;
    const st = new THREE.Vector3();
    let t = 0, y0 = 0, told = false;
    return [
      S.anim('Sitting_Enter', { rate: 1.7, fade: 0.15, at: [{ t: 0, fn: () => { m.pose = 'sit'; body.lift(H.clip.seatDrop); } }] }),
      S.anim('LayToIdle', {
        secs: rest, rate: 0.0001, fade: 0.55,
        at: [{ t: 0, fn: () => { st.copy(m.pos); y0 = m.yaw; body.lift(L.lift); } }],
        each: (_c, dt) => {
          t += dt;
          if (!told && t > 0.7) { told = true; o.onLie?.(); } // 털썩 닿은 뒤
          if (o.dangle) {
            // 소파 앞쪽 팔은 바닥으로 축 늘어뜨리고, 다른 손은 이마 위에(지쳤다)
            const w = seg(t, 0.5, 1.1);
            const hp = body.headPos(new THREE.Vector3());
            const sh = body.bones.upR.getWorldPosition(new THREE.Vector3()), shL = body.bones.upL.getWorldPosition(new THREE.Vector3());
            const front = sh.z < shL.z ? 'R' : 'L', back = front === 'R' ? 'L' : 'R';
            const fs = front === 'R' ? sh : shL;
            body.reach(front, new THREE.Vector3(fs.x + 0.05, 0.12 + Math.sin(t * 0.8) * 0.02, H.sofa.edge - 0.06), new THREE.Vector3(fs.x, 0.6, fs.z - 0.3), w);
            const toHead = new THREE.Vector3(-Math.sin(m.yaw), 0, -Math.cos(m.yaw)); // 누운 몸에서 머리 쪽
            body.reach(back, hp.clone().addScaledVector(toHead, 0.1).add(new THREE.Vector3(0, 0.1, 0)), hp.clone().addScaledVector(toHead, -0.25).add(new THREE.Vector3(0, 0.3, 0.25)), w * 0.9);
          }
          const k = seg(t, 0, 0.5);
          m.pos.set(THREE.MathUtils.lerp(st.x, L.at.x, k), 0, THREE.MathUtils.lerp(st.z, L.at.z, k));
          m.yaw = y0 + (THREE.MathUtils.euclideanModulo(L.yaw - y0 + Math.PI, Math.PI * 2) - Math.PI) * k;
          // 숨 쉬듯 가슴만 조금
          body.lean(-3 + Math.sin(t * 1.6) * 2);
        },
        end: () => { body.reach('L', null); body.reach('R', null); },
      }),
      S.anim('LayToIdle', {
        fade: 0.25, at: [{ t: 0, fn: () => { st.copy(m.pos); y0 = m.yaw; } }, { t: 0.35, fn: () => body.lift(0) }],
        // 일어나며 소파 앞으로 내려섬(소파 위에 서지 않게)
        each: (ct) => {
          const k = seg(ct / body.dur('LayToIdle'), 0.1, 0.75);
          m.pos.set(THREE.MathUtils.lerp(st.x, L.up.x, k), 0, THREE.MathUtils.lerp(st.z, L.up.z, k));
          m.yaw = y0 + (THREE.MathUtils.euclideanModulo(Math.PI - y0 + Math.PI, Math.PI * 2) - Math.PI) * k;
        },
      }),
      S.call(() => { body.lean(0); m.pose = 'stand'; }),
    ];
  }

  return { flinch, stumble, headHold, whiff, pet, flop };
}
export type React = ReturnType<typeof makeReact>;

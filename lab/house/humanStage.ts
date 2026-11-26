// 고양이 단계별 아빠 몸짓(docs/집고양이-계획.md v4 2장: 부술수록 커지는 아기 고양이). 얼굴 없이 몸으로만, 과장된 박자.
//  0 아기(0.4배): 안아서 방석에(humanScenes.carryCat) · 1 고양이(0.8): 무거워 허리가 뒤로 젖혀지고 휘청, 느리게 나름
//  2 큰 고양이(1.6): 들어 보려다 '끙' 하고 포기 → 고개 젓기 → 두 팔로 막으며 뒷걸음 · 다가오면 뒷걸음
//  3 거대 고양이(3.0): 기겁(뒤로 넘어질 듯) → 주방 조리대 뒤·구석으로 도망가 웅크려 떨기. 엔딩은 flee(끝없이)
// 커질 때 보고 있으면 깜짝(startle). 숫자 = HOUSE_HUMAN.stage.
import * as THREE from 'three';
import { HOUSE_HUMAN as H } from '../../shared/rules/house';
import type { V2 } from './humanNav';
import { yawTo, type Step } from './humanSteps';
import type { Ctx } from './humanScenes';

const ease = (x: number) => x * x * (3 - 2 * x);
const bump = (t: number, a: number, b: number, c: number) => (t < a ? 0 : t < b ? ease((t - a) / (b - a)) : t < c ? 1 - ease((t - b) / (c - b)) : 0);

export function makeStage(c: Ctx, nearFree: (p: THREE.Vector3) => V2) {
  const { body, nav, world, S, m } = c;
  const cat = c.cat;
  const fwd = () => new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw));
  const left = () => new THREE.Vector3(Math.cos(m.yaw), 0, -Math.sin(m.yaw));
  const k = () => H.stage.size[Math.max(0, Math.min(3, Math.round(world.catStage?.() ?? 0)))] / H.stage.size[0];

  /** 깜짝: 뒤로 젖히며 두 팔을 번쩍 → 한두 걸음 물러섬. big = 기겁(더 크게, 더 멀리) */
  function startle(secs = 0.9, big = false): Step {
    let t = 0;
    return S.anim('Idle_Loop', {
      secs, fade: 0.08,
      each: (_c, dt) => {
        t += dt;
        const w = bump(t, 0, 0.12, secs);
        body.lean(-(big ? 28 : 15) * w);
        const hp = body.headPos(new THREE.Vector3()), s = left();
        body.reach('L', hp.clone().addScaledVector(s, 0.32).setY(hp.y + 0.22), hp.clone().addScaledVector(s, 0.5).setY(hp.y - 0.3), w);
        body.reach('R', hp.clone().addScaledVector(s, -0.32).setY(hp.y + 0.22), hp.clone().addScaledVector(s, -0.5).setY(hp.y - 0.3), w);
        if (t < 0.45) { const back = (big ? 0.9 : 0.4) * (1 - t / 0.45); const f = fwd(); m.pos.x -= f.x * back * dt; m.pos.z -= f.z * back * dt; }
        body.lookAt(cat, 1);
      },
      end: () => { body.lean(0); body.reach('L', null); body.reach('R', null); },
    });
  }

  /** 뒷걸음: 고양이를 보며 dist 만큼 뒤로(걷기 동작을 거꾸로 틂) + 두 손바닥을 내밀어 '안 돼' */
  function backoff(dist: number): Step {
    let left_ = dist, t = 0;
    return {
      name: 'backoff',
      start() { body.play('Walk_Loop', { fade: 0.25 }); },
      tick(dt) {
        t += dt;
        S.turnStep(yawTo(m.pos, { x: cat.x, z: cat.z }), dt);
        const v = H.speed.back, f = fwd();
        const nx = m.pos.x - f.x * v * dt, nz = m.pos.z - f.z * v * dt;
        if (!nav.free({ x: nx, z: nz })) return true; // 벽·가구에 닿으면 멈춤
        m.pos.x = nx; m.pos.z = nz; m.v = 0; left_ -= v * dt;
        body.setRate(-v / H.clip.walkSpeed);
        const sh = body.bones.spine3.getWorldPosition(new THREE.Vector3()), s = left();
        const wag = Math.sin(t * 12) * 0.05;
        body.reach('L', sh.clone().addScaledVector(f, 0.42).addScaledVector(s, 0.16 + wag).setY(sh.y + 0.05), sh.clone().addScaledVector(s, 0.5).setY(sh.y - 0.35), 0.9);
        body.reach('R', sh.clone().addScaledVector(f, 0.42).addScaledVector(s, -0.16 + wag).setY(sh.y + 0.05), sh.clone().addScaledVector(s, -0.5).setY(sh.y - 0.35), 0.9);
        body.lookAt(cat, 1);
        return left_ <= 0;
      },
      end() { body.reach('L', null); body.reach('R', null); body.play('Idle_Loop', { fade: 0.35 }); },
    };
  }

  /** 큰 고양이: 숙여 두 손을 대 보고 → 끙(떨며 버팀, 한숨) → 포기, 고개 젓기 → 막으며 뒷걸음 */
  function tryLift(): Step[] {
    let t = 0;
    const hands = (w: number) => {
      const s = left(), r = 0.1 * k();
      body.reach('L', cat.clone().addScaledVector(s, r).setY(cat.y + 0.08 * k()), m.pos.clone().addScaledVector(s, 0.6).setY(0.6), w);
      body.reach('R', cat.clone().addScaledVector(s, -r).setY(cat.y + 0.08 * k()), m.pos.clone().addScaledVector(s, -0.6).setY(0.6), w);
    };
    return [
      S.anim('Farm_Harvest', { rate: 1.3, from: Math.max(0, H.clip.harvestT - 0.9), fade: 0.2, each: (ct) => { hands(THREE.MathUtils.clamp(1 - (H.clip.harvestT - ct) / 0.4, 0, 1)); body.lookAt(cat, 1); return ct >= H.clip.harvestT; } }),
      S.anim('Farm_Harvest', {
        secs: 1.2, rate: 0.0001, from: H.clip.harvestT, fade: 0.05,
        at: [{ t: H.clip.harvestT, fn: () => { c.icon('angry', 1.6); body.sigh(); } }],
        each: (_c, dt) => { t += dt; hands(1); body.lean(-8 * Math.min(1, t / 0.3) + Math.sin(t * 34) * 2.2); },
        end: () => { body.lean(0); body.reach('L', null); body.reach('R', null); },
      }),
      S.anim('Idle_No_Loop', { secs: 1.2, fade: 0.5, each: () => { body.lookAt(cat, 0.7); } }),
      backoff(c.tune?.backStep ?? H.stage.backStep),
    ];
  }

  /** 거대 고양이: 기겁 → 고양이에서 먼 숨는 자리로 서둘러(돌아보며) → 웅크려 떨며 봄. forever = 엔딩(일어나지 않음) */
  function flee(forever: boolean): Step[] {
    const spots = H.stage.hide.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const far = spots.sort((a, b) => b.distanceTo(cat) - a.distanceTo(cat))[0];
    const at = nav.free({ x: far.x, z: far.z }) ? { x: far.x, z: far.z } : nearFree(far);
    let t = 0;
    c.icon('shock', 2.2);
    return [
      startle(1.0, true),
      S.go(at, { speed: 'flee', stop: 0.03, onTick: () => { body.lookAt(cat, 0.7); body.lean(12); return false; } }),
      S.turn(() => yawTo(m.pos, { x: cat.x, z: cat.z })),
      S.call(() => { m.pose = 'crouch'; c.icon('shock', 1.5); }),
      S.anim('Crouch_Idle_Loop', {
        secs: forever ? 1e9 : H.stage.hideSecs, fade: 0.35,
        each: (_c, dt) => {
          t += dt;
          body.lean(14 + Math.sin(t * 26) * 1.6); // 웅크려 덜덜
          const hp = body.headPos(new THREE.Vector3()), s = left(), f = fwd();
          body.reach('L', hp.clone().addScaledVector(f, 0.12).addScaledVector(s, 0.1).setY(hp.y - 0.12), hp.clone().addScaledVector(s, 0.4).setY(hp.y - 0.5), 0.8);
          body.reach('R', hp.clone().addScaledVector(f, 0.12).addScaledVector(s, -0.1).setY(hp.y - 0.12), hp.clone().addScaledVector(s, -0.4).setY(hp.y - 0.5), 0.8);
          body.lookAt(cat, 0.9);
        },
        end: () => { body.lean(0); body.reach('L', null); body.reach('R', null); },
      }),
      S.rise(),
    ];
  }
  return { startle, backoff, tryLift, flee };
}
export type StageScenes = ReturnType<typeof makeStage>;

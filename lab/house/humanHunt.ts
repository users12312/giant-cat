// 숨은 고양이 찾기(11-26 ⑤, 실제 고양이 숨는 곳 조사 docs/기록/조사-고양이-숨는곳.md):
//  높은 곳(발 높이 > hunt.reach) = 멈춰 올려다보며 기다림 → 의자로 닿는 높이면 식탁 의자를 들고 와 딛고 올라 잡으려 함 / 더 높으면(냉장고·책장 위) 고개 젓고 포기
//  막힌 곳(상자·바구니) = 어디 숨었는지 모름: 마지막 본 자리에서 가까운 숨을 곳을 하나씩 쭈그려 들여다봄(시간이 걸림) → 찾으면 꺼냄
//  좁은 틈·밑·커튼 뒤 = 쭈그려 손을 넣어 보지만 못 꺼냄(humanBrain.peek)
// 경계도(alert): 잡을수록·큰 소리일수록 오르고, 조용하거나 숨어 있으면 천천히 내려감 → 더 멀리서 듣고 더 빨리 반응 · 잡은 뒤 치워 넣는 물건 수. 숫자 HOUSE_HUMAN.hunt·alert
import * as THREE from 'three';
import { HOUSE_HUMAN as H } from '../../shared/rules/house';
import { HIDES } from './catHouseWorld';
import { yawTo, type Step } from './humanSteps';
import type { V2 } from './humanNav';
import type { Ctx } from './humanScenes';
import type { HideRect } from './humanWorld';

const U = H.hunt, A = H.alert;
const v2 = (p: THREE.Vector3): V2 => ({ x: p.x, z: p.z });

/** 경계도 0~1 */
export function makeAlert() {
  let a = 0, quietT = 99;
  return {
    get value() { return a; },
    /** 0 초록 · 1 노랑 · 2 빨강 */
    get level() { return a >= A.levels[1] ? 2 : a >= A.levels[0] ? 1 : 0; },
    caught() { a = Math.min(1, a + A.catch); quietT = 0; },
    noise(loud: number) { if (loud >= A.loudFrom) { a = Math.min(1, a + A.loud * loud); quietT = 0; } },
    update(dt: number, hidden: boolean) { quietT += dt; if (quietT > A.quiet) a = Math.max(0, a - dt * (hidden ? A.decayHidden : A.decay)); },
    hearMul: () => 1 + A.hear * a, reactMul: () => 1 - A.react * a, seeMul: () => 1 + A.see * a,
    set(v: number) { a = THREE.MathUtils.clamp(v, 0, 1); },
  };
}
export type Alert = ReturnType<typeof makeAlert>;

export interface HuntHooks {
  now(): number;
  /** 다시 쫓기(고양이가 내려옴) · 숨음 → 찾기 · 포기 뒤(치우기 또는 일과) · 잡음(높은 곳: 의자 위에서) · 상자에서 꺼내기 · 좁은 틈 들여다보기 */
  chase(): void; search(): void; after(): void; caughtHigh(): void; grab(): void; peek(): void;
  setPlan(mood: 'search' | 'chair' | 'stow', steps: Step[]): void;
  /** 물건 앞 dist 만큼 떨어진 빈 자리(humanScenes.standBy) */
  standBy(p: THREE.Vector3, dist: number): V2;
}

export function makeHunt(c: Ctx, k: HuntHooks) {
  const { body, nav, world, S, m } = c;
  const anchor = new THREE.Object3D(); // 의자 드는 자리(몸 앞, 바닥 가운데)
  anchor.position.set(U.hold[0], U.hold[1], U.hold[2]);
  body.root.add(anchor);
  const tmp = new THREE.Vector3(), side = new THREE.Vector3();
  let giveT = -99;
  const left = () => side.set(Math.cos(m.yaw), 0, -Math.sin(m.yaw));
  const high = () => c.cat.y > U.reach;
  const hands = () => body.bones.handL.getWorldPosition(new THREE.Vector3()).add(body.bones.handR.getWorldPosition(tmp)).multiplyScalar(0.5);

  /** p 에 가장 가까운 집사가 설 수 있는 바닥 */
  function freeNear(p: THREE.Vector3): V2 {
    for (let r = 0; r < 1.6; r += 0.08) for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
      const q = { x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r };
      if (nav.free(q)) return q;
    }
    return v2(p);
  }
  const reachBoth = (to: THREE.Vector3, w: number, spread = 0.08) => {
    const sd = left();
    body.reach('L', to.clone().addScaledVector(sd, spread), m.pos.clone().addScaledVector(sd, 0.6).setY(m.pos.y + 0.7), w);
    body.reach('R', to.clone().addScaledVector(sd, -spread), m.pos.clone().addScaledVector(sd, -0.6).setY(m.pos.y + 0.7), w);
  };
  const unreach = () => S.call(() => { body.reach('L', null); body.reach('R', null); body.lean(0); });
  /** 의자에서 내려섬(뿌리 높이 → 0, 뒤로 한 발) */
  function stepDown(o: { each?: (dt: number) => void } = {}): Step {
    let y0 = 0, x0 = 0, z0 = 0, t = 0;
    return S.anim('Idle_Loop', {
      secs: U.climb, fade: 0.25,
      each: (_c, dt) => {
        if (t === 0) { y0 = m.pos.y; x0 = m.pos.x; z0 = m.pos.z; }
        t += dt; const u = THREE.MathUtils.smoothstep(t / U.climb, 0, 1), back = 0.3 * u;
        m.pos.set(x0 - Math.sin(m.yaw) * back, y0 * (1 - u) + Math.sin(u * Math.PI) * 0.04, z0 - Math.cos(m.yaw) * back);
        o.each?.(dt);
      },
      end: () => { m.pos.y = 0; },
    });
  }

  /** 높은 곳 고양이: 멈춰 올려다보며 기다림 → 의자 또는 포기 */
  function lookUp(): Step[] {
    c.icon('see', 1.6);
    m.v = 0;
    const spot = c.cat.clone();
    let lost = 0;
    return [
      S.turn(() => yawTo(m.pos, v2(c.cat))),
      S.anim('Idle_Loop', {
        secs: U.lookUp, fade: 0.3,
        each: (_c, dt) => {
          body.lookAt(c.cat, 1); body.lean(-7); // 고개를 젖혀 올려다봄
          if (!high() && !world.catHidden()) { body.lean(0); k.chase(); return true; } // 내려옴 → 다시 쫓기
          lost = world.catHidden() ? lost + dt : 0;
          if (lost > 1.2) { body.lean(0); k.search(); return true; }
          return false;
        },
        end: () => body.lean(0),
      }),
      S.call(() => decide(spot)),
    ];
  }
  function decide(spot: THREE.Vector3) {
    const at = c.cat.clone();
    const stand = freeNear(at);
    const far = Math.hypot(stand.x - at.x, stand.z - at.z);
    const chair = at.y <= U.chairTop && far <= U.chairReach ? pickChair() : null;
    if (!chair || at.distanceTo(spot) > U.moved) { k.setPlan('search', giveUpHigh()); return; }
    k.setPlan('chair', fetchChair(chair, stand));
  }
  /** 가장 가까운 서 있는 의자 */
  function pickChair() {
    const list = world.chairs?.() ?? [];
    return list.slice().sort((a, b) => a.pos.distanceTo(m.pos) - b.pos.distanceTo(m.pos))[0] ?? null;
  }
  function giveUpHigh(): Step[] {
    giveT = k.now();
    c.icon('giveup', 2.0);
    return [
      S.anim('Idle_No_Loop', { secs: 1.5, fade: 0.35, at: [{ t: 0.3, fn: () => body.sigh() }], each: () => { body.lookAt(c.cat, 0.9); } }),
      S.call(() => body.lookAt(null)),
      S.call(k.after),
    ];
  }
  /** 식탁 의자를 들고 와서 딛고 올라 잡으려 함(고양이가 그새 옮기면 그 자리에 두고 그만둠) */
  function fetchChair(ch: { id: string; pos: THREE.Vector3 }, stand: V2): Step[] {
    c.icon('see', 1.4);
    const spot = c.cat.clone();
    const gone = () => world.catHidden() || c.cat.distanceTo(spot) > U.moved || !high();
    let carrying = false;
    const putDown = (at: V2) => { if (carrying) { carrying = false; drop = null; world.moveProp?.(ch.id, new THREE.Vector3(at.x, 0, at.z)); } };
    const chairHands = (w: number) => { anchor.getWorldPosition(tmp); reachBoth(tmp.clone().setY(tmp.y + U.seat), w, 0.21); };
    const quit = (): Step[] => [S.call(() => putDown(v2(m.pos.clone().addScaledVector(new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw)), 0.45)))), unreach(), ...giveUpHigh()];
    const dir = () => new THREE.Vector3(spot.x - stand.x, 0, spot.z - stand.z).normalize();
    const seatAt = (): V2 => ({ x: stand.x + dir().x * 0.25, z: stand.z + dir().z * 0.25 }); // 의자 = 선 자리에서 고양이 쪽으로 한 뼘
    const from = { x: 0, z: 0 };
    return [
      S.go(k.standBy(ch.pos, 0.55), { speed: 'hurry', stop: 0.04 }),
      S.turn(() => yawTo(m.pos, v2(ch.pos))),
      S.anim('PickUp_Table', {
        rate: 1.3, fade: 0.2,
        each: (ct) => { const w = THREE.MathUtils.clamp(1 - Math.abs(ct - H.clip.tableT) / 0.35, 0, 1); reachBoth(ch.pos.clone().setY(U.seat + 0.02), w, 0.21); },
        at: [{ t: H.clip.tableT, fn: () => { carrying = true; world.carryProp?.(ch.id, anchor); drop = () => putDown(v2(m.pos)); } }],
      }),
      S.go(stand, {
        speed: 'carry', kind: 'carry', stop: 0.03,
        onTick: () => { chairHands(0.9); body.lookAt(c.cat, 0.7); if (gone()) { k.setPlan('search', quit()); return true; } return false; },
      }),
      S.turn(() => yawTo(m.pos, v2(spot))),
      S.anim('Farm_Harvest', { // 의자를 발 앞에 내려놓음
        rate: 1.5, from: 0.35, fade: 0.25,
        each: (ct) => { chairHands(THREE.MathUtils.clamp((H.clip.harvestT - ct) / 0.3, 0, 1)); return ct > H.clip.harvestT + 0.15; },
        at: [{ t: H.clip.harvestT - 0.05, fn: () => putDown(seatAt()) }],
      }),
      unreach(),
      S.call(() => { if (gone()) k.setPlan('search', quit()); else { from.x = m.pos.x; from.z = m.pos.z; } }),
      // 의자에 올라섬
      S.anim('Idle_Loop', {
        secs: U.climb, fade: 0.25,
        each: (ct) => {
          const u = THREE.MathUtils.smoothstep(ct / U.climb, 0, 1), to = seatAt();
          m.pos.set(from.x + (to.x - from.x) * u, U.seat * u + Math.sin(u * Math.PI) * 0.06, from.z + (to.z - from.z) * u);
          body.lookAt(c.cat, 1);
        },
        end: () => { m.pos.y = U.seat; },
      }),
      // 두 손을 뻗어 잡으려 함
      S.anim('PickUp_Table', {
        rate: 1.1, fade: 0.2,
        each: (ct, dt) => {
          S.turnStep(yawTo(m.pos, v2(c.cat)), dt, 120);
          const w = THREE.MathUtils.clamp(1 - Math.abs(ct - H.clip.tableT - 0.1) / 0.45, 0, 1);
          reachBoth(c.cat.clone().setY(c.cat.y + 0.08), w, 0.07);
          body.lookAt(c.cat, 1); body.lean(-4);
          if (ct >= H.clip.tableT + 0.1) {
            const hp = hands();
            if (!world.catHidden() && Math.hypot(hp.x - c.cat.x, hp.z - c.cat.z) < H.grab.radius && Math.abs(hp.y - c.cat.y) < 0.45) { k.caughtHigh(); return true; }
          }
          return false;
        },
        end: () => { body.lean(0); },
      }),
      unreach(),
      // 못 잡음: 내려서서 포기
      stepDown(),
      ...giveUpHigh(),
    ];
  }

  /** 막힌 곳을 뒤짐: 마지막 본 자리(from)에서 가까운 숨을 곳을 하나씩 쭈그려 들여다봄 → 찾으면 상자·바구니는 꺼냄, 틈·밑은 들여다보기(못 꺼냄) */
  function searchSpots(from: THREE.Vector3): Step[] {
    const list = (c.hides ?? (HIDES as readonly HideRect[])).map((h) => ({ h, c: new THREE.Vector3((h.x0 + h.x1) / 2, 0, (h.z0 + h.z1) / 2) }))
      .filter((s) => s.c.distanceTo(tmp.set(from.x, 0, from.z)) < U.radius)
      .sort((a, b) => a.c.distanceTo(from) - b.c.distanceTo(from)).slice(0, U.spots);
    const steps: Step[] = [];
    for (const s of list) {
      let to: V2 = v2(s.c);
      steps.push(
        S.call(() => { to = k.standBy(s.c, 0.5); }),
        S.go(() => to, { speed: 'walk', stop: 0.05 }),
        S.turn(() => yawTo(m.pos, v2(s.c))),
        S.call(() => { m.pose = 'crouch'; body.lean(20); body.lookAt(s.c, 1); c.icon('hear', 1.2); }),
        S.anim('Crouch_Idle_Loop', {
          secs: U.check, fade: 0.4,
          each: () => {
            body.lookAt(s.c, 1);
            const now = world.catHide?.();
            if (now?.name === s.h.name) { body.lean(0); m.pose = 'stand'; if (now.kind === 'box') k.grab(); else k.peek(); return true; }
            return false;
          },
        }),
        S.rise(),
      );
    }
    steps.push(S.call(() => { c.icon('giveup', 1.8); }), S.anim('Idle_No_Loop', { secs: 1.3, fade: 0.4 }), S.call(k.after));
    return steps;
  }

  /** 잡은 뒤: 잡은 자리(at) 근처 물건 n 개를 하나씩 집어 가까운 닫힌 수납장(거실장·하부장·키큰장)에 넣음 — 한 판 동안 칠 것이 줄어듦 */
  function stowNear(at: THREE.Vector3, n: number): Step[] {
    const list = (world.props?.() ?? []).filter((p) => !p.big && !p.down && p.pos.y > 0.2 && Math.hypot(p.pos.x - at.x, p.pos.z - at.z) < A.near)
      .sort((a, b) => (Number(!!b.fragile) - Number(!!a.fragile)) || a.pos.distanceTo(at) - b.pos.distanceTo(at)).slice(0, n);
    if (!list.length || !world.stowProp) return [];
    c.icon('see', 1.4);
    const steps: Step[] = [];
    for (const it of list) {
      const pos = it.pos.clone(), low = pos.y < 0.35;
      const st = A.stow.slice().sort((a, b) => Math.hypot(a[0] - pos.x, a[1] - pos.z) - Math.hypot(b[0] - pos.x, b[1] - pos.z))[0];
      const face = st[2] * Math.PI / 180;
      let to: V2 = v2(pos);
      steps.push(
        S.call(() => { to = k.standBy(pos, low ? H.clip.harvestReach : H.clip.tableReach); }),
        S.go(() => to, { speed: 'walk', stop: 0.03 }),
        S.turn(() => yawTo(m.pos, v2(pos))),
        S.anim(low ? 'Farm_Harvest' : 'PickUp_Table', {
          rate: low ? 1.3 : 1.1, fade: 0.25,
          each: (ct) => { const t0 = low ? H.clip.harvestT : H.clip.tableT; reachBoth(pos.clone().setY(pos.y + 0.04), THREE.MathUtils.clamp(1 - Math.abs(ct - t0) / 0.35, 0, 1) * 0.85, 0.06); body.lookAt(pos, 0.8); },
          at: [{ t: low ? H.clip.harvestT : H.clip.tableT, fn: () => { world.carryProp?.(it.id, body.held); drop = () => world.carryProp?.(it.id, null); } }],
        }),
        unreach(),
        S.go({ x: st[0], z: st[1] }, { speed: 'carry', stop: 0.03 }),
        S.turn(face),
        S.anim('Farm_Harvest', { // 쭈그려 수납장 안에 넣음
          rate: 1.25, fade: 0.3,
          each: (ct) => { const w = THREE.MathUtils.clamp(1 - Math.abs(ct - H.clip.harvestT) / 0.45, 0, 1) * 0.7; tmp.set(m.pos.x + Math.sin(face) * 0.4, 0.22, m.pos.z + Math.cos(face) * 0.4); reachBoth(tmp, w, 0.07); },
          at: [{ t: H.clip.harvestT, fn: () => { drop = null; world.stowProp!(it.id); } }],
        }),
        unreach(),
      );
    }
    steps.push(S.anim('Idle_No_Loop', { secs: 1.1, fade: 0.3, each: () => { body.lookAt(c.cat, 0.7); } }));
    return steps;
  }
  let drop: (() => void) | null = null; // 들고 있던 것(의자·물건)을 하던 일이 끊기면 내려놓음

  return {
    lookUp, searchSpots, stepDown, stowNear, anchor,
    /** 하던 일이 끊김(setPlan): 들고 있던 의자는 그 자리에, 물건은 제자리로 */
    drop() { const f = drop; drop = null; f?.(); },
    /** 높은 곳에서 포기한 지 얼마 안 됨(그새 높은 고양이를 다시 쫓지 않음) */
    cooling: () => high() && k.now() - giveT < U.again,
    high,
  };
}
export type Hunt = ReturnType<typeof makeHunt>;

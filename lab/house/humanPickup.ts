// 아빠가 고양이를 집어 들고 안고 내려놓는 몸짓(11-26 ⑤-4). 수의사 안내대로: 다가가 무릎·엉덩이를 굽혀 쭈그리고(허리만 숙이지 않음) →
// 한 손은 앞다리 바로 뒤 가슴 밑, 다른 손은 엉덩이(뒷다리) 밑 → 몸 쪽으로 당기며 일어나 가슴께에 붙여 안음(고양이는 몸을 가로질러, 다리는 늘어짐) → 내려놓을 땐 다시 쭈그림.
// 손 자리 = 고양이 배 밑 받침점(world.catHoldPoints, lab/catmove/catHeld.ts) · 안는 자리 = 가슴 뼈 앞(손바닥이 아니라 이 점에 고양이를 붙임 → 손과 고양이가 안 떨어짐).
import * as THREE from 'three';
import { HOUSE_HUMAN as H } from '../../shared/rules/house';
import { catScale } from '../../shared/houseScale';
import type { Step } from './humanSteps';
import type { Ctx } from './humanScenes';

const P = H.pickup;

export function makePickup(c: Ctx) {
  const { body, world, S, m } = c;
  const v = () => new THREE.Vector3();
  const cur = v(), from = v(), tmp = v(), off = v(), inv = new THREE.Matrix4(), L = v(), F = v();
  const fwd = () => F.set(Math.sin(m.yaw), 0, Math.cos(m.yaw));
  const left = () => L.set(Math.cos(m.yaw), 0, -Math.sin(m.yaw));
  /** 안는 자리(세계): 가슴 뼈 앞, 조금 아래 */
  function cradle(out: THREE.Vector3, t = 0) {
    body.bones.spine3.getWorldPosition(out);
    return out.addScaledVector(fwd(), P.front + P.frontK * catScale()).setY(out.y - P.below + Math.sin(t * 3) * 0.012);
  }
  /** 고양이를 붙이는 자리(held)를 이 세계 점으로. 고양이가 버둥거리면(world.catWriggle) 팔째 흔들림(뿌리치기, HOUSE_HUMAN.wriggle.shake) */
  function holdHere(p: THREE.Vector3) {
    body.root.updateMatrixWorld(); inv.copy(body.root.matrixWorld).invert(); tmp.copy(p);
    const a = (world.catWriggle?.() ?? 0) * H.wriggle.shake, t = performance.now() / 1000;
    if (a > 1e-4) tmp.addScaledVector(left(), Math.sin(t * 19) * a).addScaledVector(fwd(), Math.sin(t * 13 + 1) * a * 0.5).setY(tmp.y + Math.sin(t * 23 + 2) * a * 0.6);
    body.holdAt(tmp.applyMatrix4(inv));
  }
  /** 손바닥이 target 에 오게(손목 뼈 목표 = target - 지금 손바닥과 손목 차이) */
  function palm(side: 'L' | 'R', target: THREE.Vector3, w: number) {
    const hand = side === 'L' ? body.bones.handL : body.bones.handR, pm = side === 'L' ? body.bones.palmL : body.bones.palmR;
    pm.getWorldPosition(off).sub(hand.getWorldPosition(tmp));
    const sd = left().clone().multiplyScalar(side === 'L' ? 1 : -1);
    const pole = m.pos.clone().addScaledVector(sd, 0.55).addScaledVector(fwd(), 0.1).setY(m.pos.y + 0.55); // 팔꿈치는 옆·아래로
    body.reach(side, target.clone().sub(off).setY(target.y - off.y - P.palm), pole, w);
  }
  /** 두 손을 고양이 배 밑 받침점으로(아빠 왼쪽에 있는 받침점 = 왼손) */
  function hands(w: number) {
    const pts = world.catHoldPoints?.();
    if (!pts) return;
    const [a, b] = pts, l = left();
    const aL = (a.x - m.pos.x) * l.x + (a.z - m.pos.z) * l.z > (b.x - m.pos.x) * l.x + (b.z - m.pos.z) * l.z;
    palm('L', aL ? a : b, w); palm('R', aL ? b : a, w);
  }
  /** 지금 어깨에서 팔이 닿는 가장 낮은 높이(이보다 낮은 고양이는 손이 못 받침 → 고양이를 이 높이까지 떠받쳐 올림) */
  const reachY = () => (body.bones.upL.getWorldPosition(tmp).y + body.bones.upR.getWorldPosition(off).y) / 2 - P.arm;
  const midPts = (out: THREE.Vector3) => { const pts = world.catHoldPoints?.(); return pts ? out.copy(pts[0]).add(pts[1]).multiplyScalar(0.5) : out.copy(c.cat); };

  /** 쭈그려 앉으며 두 손을 고양이 배 밑으로(잡기 시도). at 초에 hit() — true 면 잡음(이 걸음 끝) */
  function reachDown(hit: () => boolean): Step {
    let fired = false;
    return S.anim('Crouch_Idle_Loop', {
      secs: P.reachSecs, fade: P.squat,
      each: (ct, dt) => {
        S.turnStep(Math.atan2(c.cat.x - m.pos.x, c.cat.z - m.pos.z), dt, H.move.turn * 1.2);
        const d = Math.hypot(c.cat.x - m.pos.x, c.cat.z - m.pos.z);
        const R = c.tune?.pickReach ?? P.reach;
        if (ct < P.hitT && d > R) { const s = Math.min(P.step * dt, d - R); m.pos.x += Math.sin(m.yaw) * s; m.pos.z += Math.cos(m.yaw) * s; } // 한두 걸음 다가가며 앉음
        hands(THREE.MathUtils.smoothstep(ct, 0.05, P.hitT));
        body.lean(P.bend * THREE.MathUtils.smoothstep(ct, 0, P.hitT));
        body.lookAt(c.cat, 1);
        if (!fired && ct >= P.hitT) { fired = true; if (hit()) return true; }
        return false;
      },
      end: () => { body.reach('L', null); body.reach('R', null); body.lean(0); },
    });
  }
  /** 잡은 뒤 들어 올림: 쭈그린 채 손을 받쳐 붙임 → 몸 쪽으로 당기며 일어나 가슴께로(무거우면 느리게) */
  function lift(heavy = false, low = true): Step[] {
    const up = heavy ? P.liftHeavy : P.lift;
    return [
      S.anim(low ? 'Crouch_Idle_Loop' : 'Idle_Loop', { // 바닥이면 쭈그린 채 · 탁자 높이면 허리 숙인 채 받침
        secs: P.settle, fade: low ? 0.1 : 0.25,
        at: [{ t: 0, fn: () => { midPts(cur); holdHere(cur); world.holdCat!(body.held); } }],
        each: () => { cur.y += (Math.max(cur.y, reachY()) - cur.y) * 0.1; holdHere(cur); hands(1); body.lookAt(cur, 0.9); body.lean(low ? P.bend : 16); }, // 두 손이 배 밑을 받쳐 살짝 떠올림
      }),
      S.anim('Idle_Loop', {
        secs: up, fade: up * 0.85, // 쭈그림 → 섬(천천히 섞여 무릎을 펴며 일어남)
        at: [{ t: 0, fn: () => from.copy(cur) }],
        each: (ct) => {
          const u = ct / up, uh = THREE.MathUtils.smoothstep(u, 0, 0.55), uv = THREE.MathUtils.smoothstep(u, 0.1, 1);
          cradle(tmp);
          cur.set(from.x + (tmp.x - from.x) * uh, Math.max(from.y + (tmp.y - from.y) * uv, reachY()), from.z + (tmp.z - from.z) * uh); // 먼저 몸 쪽으로 당기고 일어남(팔이 닿는 높이 밑으로는 안 처짐)
          holdHere(cur); hands(1); body.lookAt(cur, 0.8);
          body.lean(heavy ? H.stage.heavyLean * uv : P.bend * (1 - uv)); // 일어나며 상체를 폄(무거우면 뒤로 젖힘)
        },
      }),
    ];
  }
  /** 안고 있는 동안(걸을 때·서 있을 때 매 화면): 안는 자리를 가슴께로 부드럽게 따라감 */
  function carry(w: number, t: number) {
    cradle(tmp, t);
    if (cur.lengthSq() === 0) cur.copy(tmp);
    cur.lerp(tmp, 1 - Math.exp(-P.follow / 60));
    holdHere(cur); hands(w);
  }
  /** 받침 자리(세계 점)에 쭈그려 내려놓음 → release() */
  function putDown(at: THREE.Vector3, release: () => void): Step {
    let start = false;
    return S.anim('Crouch_Idle_Loop', {
      secs: P.downSecs, fade: P.squat,
      at: [{ t: P.downSecs - 0.12, fn: () => { body.holdAt(null); release(); } }],
      each: (ct) => {
        if (!start) { start = true; from.copy(cur); }
        const u = THREE.MathUtils.smoothstep(ct / (P.downSecs - 0.15), 0, 1);
        const pts = world.catHoldPoints?.(), lift = pts ? (pts[0].y + pts[1].y) / 2 - c.cat.y : 0.05; // 배 밑 높이(받침점 - 발)
        cur.set(from.x + (at.x - from.x) * u, Math.max(from.y + (at.y + lift - from.y) * u, reachY()), from.z + (at.z - from.z) * u);
        if (ct < P.downSecs - 0.12) { holdHere(cur); hands(1); }
        body.lean(P.bend * u);
        body.lookAt(cur, 0.8);
      },
      end: () => { body.reach('L', null); body.reach('R', null); body.lean(0); },
    });
  }
  /** 높은 곳(의자 위)에서 잡음: 지금 고양이 자리에서 바로 붙임 */
  function attach() { midPts(cur); holdHere(cur); world.holdCat!(body.held); }
  return { reachDown, lift, carry, putDown, attach, hands, cradle };
}
export type Pickup = ReturnType<typeof makePickup>;

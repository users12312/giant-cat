// 집사 머리(상태): 일과 → 소리 들음(?) → 살피러 감 → 고양이 봄(!) → (반응 0.4초) → 쫓기 → 팔 뻗어 잡기 → onCaught → '어휴'(💢)
//  → 떨어진 물건 하나씩 허리 숙여 주워 제자리에(restoreProp) → 일과. 고양이가 숨으면(catHidden) 쭈그려 들여다보다 포기(…).
// 공정하게: 쫓는 빠르기 < 고양이 뛰기 · 보고 바로 안 뛰고 반응 시간 · 잡기 판정 넉넉 · 잡은 뒤 잠깐 못 봄. 숫자 = HOUSE_HUMAN.
// 웃긴 몸짓(humanReact): 흠칫 · 허둥지둥 쫓기 · 헛손질 뒤 허탈 · 물건에 걸려 휘청 · 엉망 보고 머리 감싸기 · 치우며 한숨 ·
// 가끔 쓰다듬기(onPet 있을 때) · 바닥에 물건이 많으면 지친 한숨. 항복(소파에 드러눕기)은 밖에서 giveUp() 으로만.
// 사장님(11-20): "아기와 아빠처럼" — 집사는 적이 아니라 사고뭉치를 돌보는 다정하지만 지친 아빠. 잡으면 혼내지 않고 안아 올려
// 쓰다듬고 방석에 내려놓음(holdCat 있을 때) · 안전장치: 깨지는 물건 곁에 고양이가 오래 있거나 하나가 깨지면 남은 것을 벽 쪽 바닥으로.
// 긴 장면은 humanScenes(안기·안전장치·소파 앉기·항복·저녁). 2인용 준비: 이 머리 대신 humanPilot(입력)이 같은 몸을 움직일 수 있음.
import * as THREE from 'three';
import { HOUSE_HUMAN as H } from '../../shared/rules/house';
import type { HumanBody } from './humanBody';
import { blocked, type Nav, type V2 } from './humanNav';
import { makeSteps, wrap, yawTo, type Mover, type Step } from './humanSteps';
import type { IconKind } from './humanIcons';
import { routineTask, SPOTS } from './humanRoutine';
import { makeScenes } from './humanScenes';
import { makeStage } from './humanStage';
import { makeReact } from './humanReact';
import { makeHunt, makeAlert } from './humanHunt';

export interface HumanWorld {
  catPos(): THREE.Vector3;
  catHidden(): boolean;
  /** (있으면) 지금 숨은 곳 이름·종류(catHouseWorld HIDES: narrow 좁은 틈 · under 밑 · box 막힌 곳 · behind 커튼 뒤) — 종류마다 아빠 반응이 다름 */
  catHide?(): { name: string; kind: 'narrow' | 'under' | 'box' | 'behind' } | null;
  /** (있으면) 고양이 크기 단계 0 아기 · 1 고양이 · 2 큰 고양이 · 3 거대 고양이(판 도중 커짐, lab/house/catGrow.ts) — 단계별 반응용 */
  catStage?(): number;
  /** (있으면) 4단계 고양이가 현관문에 닿으면 부름(끝 장면 직전) */
  onReachDoor?(cb: () => void): void;
  propsDown(): { id: string; pos: THREE.Vector3; home?: THREE.Vector3 }[];
  restoreProp(id: string): void;
  onNoise(cb: (pos: THREE.Vector3, loud: number) => void): void;
  onCaught(): void;
  /** (있으면) 나르는 동안 물건을 손 자리에 붙임 / null 이면 뗌. 없으면 줍는 순간 제자리로 */
  carryProp?(id: string, hand: THREE.Object3D | null): void;
  /** (있으면) 잡았을 때 가끔 혼내지 않고 쓰다듬음: 이때 부름(고양이를 잠깐 그 자리에 붙잡아 둠). 끝나면 onCaught */
  onPet?(): void;
  /** (있으면) 항복 장면에서 소파에 털썩 드러누운 순간(고양이 승리). giveUp() 을 불렀을 때만 */
  onGiveUp?(): void;
  /** (있으면) 잡은 고양이를 안아 듦: 고양이를 이 손 자리(두 손 가운데)에 붙임 / null 이면 내려놓음. 내려놓은 뒤 onCaught */
  holdCat?(hand: THREE.Object3D | null, pose?: 'carry' | 'lap'): void;
  /** (있으면) 안긴·안길 고양이 배 밑 받침점 둘(앞 = 가슴 밑 · 뒤 = 엉덩이 밑, 세계): 아빠 두 손이 여기에(humanPickup) */
  catHoldPoints?(): readonly [THREE.Vector3, THREE.Vector3] | null;
  /** (있으면) 안긴 고양이 버둥 세기 0~1(뿌리치기 lab/catmove/catWriggle.ts): 아빠 팔이 같이 흔들림 */
  catWriggle?(): number;
  /** (있으면) 고양이 방석 자리: 안아서 여기로 데려가 내려놓음 */
  bed?(): THREE.Vector3;
  /** (있으면) 모든 물건(서 있는 것 포함). fragile = 깨지는 것, down = 떨어짐. 안전장치·소파 빈자리 고르기에 씀 */
  props?(): { id: string; pos: THREE.Vector3; fragile?: boolean; down?: boolean; big?: boolean }[];
  /** (있으면) 서 있는 식탁 의자(높은 곳 고양이를 잡으러 들고 감, humanHunt) */
  chairs?(): { id: string; pos: THREE.Vector3 }[];
  /** (있으면) 들고 있던 물건을 닫힌 수납장에 치워 넣음(한 판 동안 사라짐 — 잡힌 뒤 손해) */
  stowProp?(id: string): void;
  /** (있으면) 물건을 이 자리(세계 좌표, 바닥 면 기준)로 옮겨 놓음: 안전장치(벽 쪽 바닥) · 소파 자리 물건을 팔걸이로 */
  moveProp?(id: string, pos: THREE.Vector3): void;
  /** (있으면) 안전장치로 물건을 내려놓을 바닥 자리(벽 쪽). 없으면 HOUSE_HUMAN.safety.spot */
  safeSpot?(): THREE.Vector3;
}

export type Mood = 'routine' | 'hear' | 'investigate' | 'spot' | 'chase' | 'grab' | 'sigh' | 'cleanup' | 'search' | 'peek' | 'giveup' | 'pet' | 'flop' | 'guard' | 'evening' | 'surprise' | 'block' | 'backoff' | 'flee' | 'lookup' | 'chair' | 'stow' | 'escaped';

export function createBrain(body: HumanBody, nav: Nav, world: HumanWorld, icon: (k: IconKind, secs?: number) => void) {
  const m: Mover = { pos: body.root.position, yaw: body.root.rotation.y, v: 0, pose: 'stand' };
  const S = makeSteps(body, nav, m);
  const Rx = makeReact(body, S, m);
  const tripped = new Set<string>();
  let targetId = '', tiredT = -99, final = false, safetyUsed = 0, linger = 0;
  let mood: Mood = 'routine', plan: Step[] = [], step: Step | null = null, now = 0;
  let seeMeter = 0, seen = false, lastSeen = new THREE.Vector3(), lastSeenT = -99, caughtT = -99, missT = -99;
  let naughtyT = -99, downCount = 0; // 마지막으로 물건이 떨어진 때(아빠는 말썽 직후에만 쫓음)
  let onPhone = false, routineIdx = 0;
  const noises: { pos: THREE.Vector3; loud: number }[] = [];
  world.onNoise((pos, loud) => noises.push({ pos: pos.clone(), loud }));
  const cat = new THREE.Vector3(), eye = new THREE.Vector3(), tmp = new THREE.Vector3();
  const Sc = makeScenes({ body, nav, world, S, Rx, m, cat, icon });
  const nearFree = Sc.nearFree;
  const St = makeStage({ body, nav, world, S, Rx, m, cat, icon }, nearFree);
  const stage = () => Math.max(0, Math.min(3, Math.round(world.catStage?.() ?? 0)));
  const alert = makeAlert();
  const Hu = makeHunt({ body, nav, world, S, Rx, m, cat, icon }, {
    now: () => now, chase: () => chase(), search: () => search(), after: () => afterLook(), peek: () => peek(), grab: () => grab(),
    caughtHigh: () => caught(true), setPlan: (md, st) => setPlan(md, st), standBy: (p, d) => Sc.standBy(p, d),
  });
  let catchAt = new THREE.Vector3();
  let prevStage = stage(), backT = -99, fleeT = -99, liftT = -99;

  function setPlan(next: Mood, steps: Step[]) {
    step?.end?.(); step = null;
    body.lookAt(null); body.reach('L', null); body.reach('R', null); body.lean(0); body.setProp('none');
    onPhone = false;
    Hu.drop(); // 들고 있던 의자·물건
    const pre: Step[] = [];
    if (m.pos.y > 0.01 && next !== 'pet') pre.push(Hu.stepDown()); // 의자 위에서 끊김: 먼저 내려섬
    if (m.pose === 'sit') pre.push(S.standUp());
    if (m.pose === 'crouch') pre.push(S.rise());
    mood = next; plan = [...pre, ...steps];
  }
  const v2 = (p: THREE.Vector3): V2 => ({ x: p.x, z: p.z });
  const lookStep = (p: () => THREE.Vector3, w = 1): Step => S.call(() => body.lookAt(p(), w));

  // ---------- 일과 ----------
  function startRoutine() {
    const t = routineTask(routineIdx++, S, body, { setPhone: (v) => { onPhone = v; }, sitOnSofa: () => Sc.sitOnSofa() });
    setPlan('routine', t);
  }

  // ---------- 소리 ----------
  function hear(pos: THREE.Vector3, felt: number) {
    if (stage() >= 3 && felt >= H.hear.hurry) { flee(); return; } // 거대 고양이의 와르르: 기겁해서 숨음
    if (stage() === 2 && felt >= H.hear.hurry) { // 큰 고양이: 머리부터 감싸고 보러 감
      icon('shock', 1.6);
      const at = pos.clone();
      setPlan('hear', [Rx.headHold(at), S.call(() => hear2(at, felt))]);
      return;
    }
    hear2(pos, felt);
  }
  function hear2(pos: THREE.Vector3, felt: number) {
    icon('hear', 1.8);
    const hurry = felt >= H.hear.hurry;
    const target = pos.clone();
    setPlan('hear', [
      lookStep(() => target, 1),
      S.wait(H.hear.react * alert.reactMul()),
      S.turn(() => yawTo(m.pos, v2(target))),
      S.call(() => { mood = 'investigate'; }),
      S.go(v2(target), { speed: hurry ? 'hurry' : 'walk', stop: 0.75 }),
      ...lookAround(H.look.around),
      S.call(afterLook),
    ]);
  }
  /** 두리번: 왼쪽·오른쪽·아래를 차례로 봄 */
  function lookAround(secs: number): Step[] {
    let t = 0;
    return [S.anim('Idle_Loop', {
      secs, each: (_ct, dt) => {
        t += dt;
        const a = m.yaw + Math.sin(t * (Math.PI * 2 / secs) * 1.2) * 1.15;
        tmp.set(m.pos.x + Math.sin(a) * 2, 0.35 + 0.3 * Math.cos(t * 2.1), m.pos.z + Math.cos(a) * 2);
        body.lookAt(tmp, 1);
      },
      end: () => body.lookAt(null),
    })];
  }
  function afterLook() {
    const down = world.propsDown();
    if (down.length) {
      // 엉망을 봄: 깜짝 → 머리 감싸기 → 치우기(또는 포기)
      // 엉망을 봄: 깜짝 → 한숨 → 머리 감싸기 → 그래도 치움(지친 아빠)
      icon('shock', 1.8);
      setPlan('cleanup', [
        S.anim('Idle_Loop', { secs: 0.9, fade: 0.3, at: [{ t: 0.15, fn: () => body.sigh() }], each: () => { body.lookAt(down[0].pos, 1); } }),
        Rx.headHold(down[0].pos.clone()), S.call(() => startCleanup(false)),
      ]);
      return;
    }
    icon('giveup', 1.4);
    startRoutine();
  }

  // ---------- 봄 → 쫓기 → 잡기 ----------
  function spot() {
    if (stage() >= 3) { flee(); return; }
    icon('see', 1.5);
    m.v = 0;
    setPlan('spot', [
      lookStep(() => cat, 1),
      Rx.flinch(cat, H.sight.react * alert.reactMul() + 0.15, (dt) => { S.turnStep(yawTo(m.pos, v2(cat)), dt, H.move.turn * 1.4); }),
      S.call(chase),
    ]);
  }
  function chase() {
    mood = 'chase';
    plan = [S.go(() => v2(cat), {
      speed: H.stage.chase[stage()], stop: stage() >= 2 ? H.stage.lift * 0.8 : H.stage.grab[stage()] * 0.85, // 방금(0.4초 안) 본 고양이면 발밑으로 사라져도 잡으러 숙임(아빠 키 1.75 m: 눈이 높아 발밑 사각이 넓음)
      onTick: () => {
        body.lookAt(cat, 1);
        body.lean(9); // 허둥지둥: 상체를 앞으로 쏠린 채
        const d = Math.hypot(cat.x - m.pos.x, cat.z - m.pos.z);
        if (world.catHidden()) { if (world.catHide?.()?.kind === 'box') search(); else peek(); return true; } // 상자·바구니: 어디 들어갔나 근처를 뒤짐 / 틈·밑·커튼: 들여다봄
        if (stage() >= 3) { flee(); return true; }
        if (stage() < 2 && Hu.high() && d < H.hunt.under) { setPlan('lookup', Hu.lookUp()); return true; } // 높은 곳: 손이 안 닿음 → 올려다봄
        if (stage() === 2 && d < H.stage.lift) { // 큰 고양이: 들어 보려다 포기(한 번), 그 뒤로는 막으며 뒷걸음만
          caughtT = now;
          if (now - liftT > H.stage.liftAgain) { liftT = now; setPlan('block', [...St.tryLift(), S.call(() => { caughtT = now; startRoutine(); })]); }
          else setPlan('backoff', [St.backoff(H.stage.backStep), S.call(() => { caughtT = now; startRoutine(); })]);
          return true;
        }
        const ahead = Math.abs(wrap(Math.atan2(cat.x - m.pos.x, cat.z - m.pos.z) - m.yaw)) < H.grab.cone * Math.PI / 180;
        if (d < H.stage.grab[stage()] && ahead && now - lastSeenT < 0.4 && now - missT > H.grab.cooldown) { grab(); return true; }
        if (now - lastSeenT > H.sight.lose) { search(); return true; }
        return false;
      },
    })];
    step?.end?.(); step = null;
  }
  /** 잡기: 바닥이면 쭈그려 앉으며 두 손을 배 밑으로(humanPickup.reachDown) · 탁자 높이면 허리 숙여 두 손을 뻗음. 손이 닿으면 잡음, 아니면 헛손질 */
  function grab() {
    mood = 'grab';
    const high = cat.y > H.grab.high;
    const hit = () => {
      const hands = body.bones.palmL.getWorldPosition(new THREE.Vector3()).add(body.bones.palmR.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
      const near = Math.hypot(hands.x - cat.x, hands.z - cat.z) < H.grab.radius && Math.abs(hands.y - cat.y) < 0.6;
      if (near && (!world.catHidden() || world.catHide?.()?.kind === 'box')) { caught(); return true; } // 상자·바구니 속은 꺼냄
      missT = now; return false;
    };
    let done = false;
    const reach = high ? S.anim('PickUp_Table', {
      rate: 1.5, fade: 0.15,
      each: (ct, dt) => {
        S.turnStep(yawTo(m.pos, v2(cat)), dt, H.move.turn * 1.2);
        Sc.pickup.hands(THREE.MathUtils.clamp(1 - Math.abs(ct - H.clip.tableT) / 0.45, 0, 1));
        body.lookAt(cat, 1);
        if (!done && ct >= H.clip.tableT) { done = true; if (hit()) return true; }
        return false;
      },
      end: () => { body.reach('L', null); body.reach('R', null); },
    }) : Sc.pickup.reachDown(hit);
    plan = [reach, S.call(() => {
      if (mood !== 'grab') return;
      icon('angry', 1.3); // 헛손질: 숙인 채 굳었다가 허탈하게 고개 젓기 → 다시 쫓기
      plan = [...Rx.whiff(), S.call(chase)];
    })];
    step?.end?.(); step = null;
  }
  function caught(onChair = false) {
    caughtT = now;
    seeMeter = 0;
    alert.caught();
    catchAt = cat.clone();
    if (world.holdCat) { setPlan('pet', Sc.carryCat(afterCatch, stage() === 1, onChair ? [S.call(() => Sc.pickup.attach()), Hu.stepDown({ each: () => Sc.hugNow() })] : undefined)); return; }
    if (world.onPet && Math.random() < H.react.petChance) {
      // 가끔은 혼내지 않고 쓰다듬기(관계감)
      world.onPet();
      icon('heart', 2.4);
      const at = cat.clone();
      setPlan('pet', [...Rx.pet(() => at), S.call(() => { world.onCaught(); afterCatch(); })]);
      return;
    }
    world.onCaught();
    icon('angry', 2.6);
    setPlan('sigh', [
      S.anim('Idle_FoldArms_Loop', { secs: 1.9, fade: 0.35, at: [{ t: 0.2, fn: () => body.sigh() }] }),
      S.anim('Idle_No_Loop', { secs: 1.5, fade: 0.3 }),
      S.call(afterCatch),
    ]);
  }
  /** 잡은 뒤: 잡은 자리 근처 물건을 경계도만큼(1~3개) 닫힌 수납장에 치워 넣음 → 치우기 또는 일과 */
  function afterCatch() {
    const next = () => { if (world.propsDown().length) startCleanup(false); else startRoutine(); };
    const stow = Hu.stowNear(catchAt, H.alert.secure[alert.level]);
    if (stow.length) setPlan('stow', [...stow, S.call(next)]); else next();
  }

  // ---------- 잃음 → 찾기 → 들여다보기 ----------
  function search() {
    const at = lastSeen.clone();
    setPlan('search', [
      S.go(v2(at), { speed: 'walk', stop: 0.5 }),
      ...lookAround(2.0),
      S.call(() => setPlan('search', Hu.searchSpots(at))), // 근처 숨을 곳을 가까운 순으로 하나씩 들여다봄
    ]);
  }
  function peek() {
    const hide = world.catPos().clone();
    // 숨은 곳 앞 빈 자리(집사 몸 반지름 밖)
    let spot = v2(hide);
    for (let r = 0.5; r < 1.4 && !nav.free(spot); r += 0.1) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const p = { x: hide.x + Math.sin(yawTo(v2(hide), v2(m.pos)) + a) * r, z: hide.z + Math.cos(yawTo(v2(hide), v2(m.pos)) + a) * r };
        if (nav.free(p)) { spot = p; break; }
      }
    }
    icon('hear', 1.6);
    setPlan('peek', [
      S.go(spot, { speed: 'walk', stop: 0.05 }),
      S.turn(() => yawTo(m.pos, v2(hide))),
      S.call(() => { m.pose = 'crouch'; body.lean(18); body.lookAt(hide, 1); }),
      S.anim('Crouch_Idle_Loop', { // 쭈그려 들여다보며 손을 틈에 넣어 봄(안 닿음)
        secs: H.peek.secs, fade: 0.45,
        each: (ct) => {
          if (!world.catHidden()) { body.reach('R', null); body.lean(0); m.pose = 'stand'; spotQuick(); return true; }
          const w = Math.sin(THREE.MathUtils.clamp((ct - 0.6) / H.hunt.reachIn, 0, 1) * Math.PI) * 0.9;
          body.reach('R', tmp.copy(hide).setY(hide.y + 0.06).lerp(m.pos, 0.12), m.pos.clone().setY(0.4), w);
          if (Math.abs(ct - 0.6 - H.hunt.reachIn * 0.5) < 0.02) icon('angry', 1.0);
        },
        end: () => body.reach('R', null),
      }),
      S.rise(),
      S.call(() => { icon('giveup', 1.8); }),
      S.anim('Idle_No_Loop', { secs: 1.4, fade: 0.4 }),
      S.call(() => (world.propsDown().length ? startCleanup(false) : startRoutine())),
    ]);
  }
  /** 들여다보는데 튀어나옴: 반응 짧게 */
  function spotQuick() { lastSeenT = now; lastSeen.copy(world.catPos()); seeMeter = 1; spot(); }

  // ---------- 치우기 ----------
  function startCleanup(fromNoise: boolean) {
    const list = world.propsDown().slice().sort((a, b) => a.pos.distanceTo(m.pos) - b.pos.distanceTo(m.pos));
    if (!list.length) { targetId = ''; startRoutine(); return; }
    const steps: Step[] = [];
    if (list.length >= H.tired.props && now - tiredT > H.tired.every) {
      // 너무 엉망: 팔짱 끼고 한숨 → 고개 젓기 → 그래도 치움(드러눕지는 않음)
      tiredT = now;
      icon('giveup', 2.4);
      steps.push(S.anim('Idle_FoldArms_Loop', { secs: 1.8, fade: 0.35, at: [{ t: 0.2, fn: () => body.sigh() }] }), S.anim('Idle_No_Loop', { secs: 1.0, fade: 0.3 }));
    }
    if (fromNoise) { icon('angry', 1.6); steps.push(S.call(() => body.sigh())); }
    const p = list[0];
    targetId = p.id;
    const pos = p.pos.clone();
    const reach = H.clip.harvestReach;
    const dir = yawTo(v2(pos), v2(m.pos));
    let stand = { x: pos.x + Math.sin(dir) * reach, z: pos.z + Math.cos(dir) * reach };
    if (!nav.free(stand)) stand = v2(pos);
    let picked = false;
    const carry = !!(world.carryProp && p.home);
    steps.push(
      S.go(stand, { speed: 'walk', stop: 0.03 }),
      S.turn(() => yawTo(m.pos, v2(pos))),
      S.anim('Farm_Harvest', {
        rate: 1.25, fade: 0.3,
        at: [{ t: H.clip.harvestT, fn: () => { picked = true; if (carry) world.carryProp!(p.id, body.held); else world.restoreProp(p.id); } },
          { t: H.clip.harvestT + 0.5, fn: () => body.sigh() }], // 주워 일어나며 한숨(어깨 들썩)
        each: (ct) => {
          const w = picked ? Math.max(0, 1 - (ct - H.clip.harvestT) / 0.4) : THREE.MathUtils.clamp(1 - (H.clip.harvestT - ct) / 0.5, 0, 1);
          body.reach('L', pos.clone().add(new THREE.Vector3(Math.cos(m.yaw) * 0.07, 0.05, -Math.sin(m.yaw) * 0.07)), m.pos.clone().setY(0.9), w * 0.8);
          body.reach('R', pos.clone().add(new THREE.Vector3(-Math.cos(m.yaw) * 0.07, 0.05, Math.sin(m.yaw) * 0.07)), m.pos.clone().setY(0.9), w * 0.8);
          body.lookAt(pos, 0.8);
        },
        end: () => { body.reach('L', null); body.reach('R', null); body.lookAt(null); },
      }),
    );
    if (carry) {
      const home = p.home!.clone();
      const d2 = yawTo(v2(home), v2(m.pos));
      let st = { x: home.x + Math.sin(d2) * 0.45, z: home.z + Math.cos(d2) * 0.45 };
      if (!nav.free(st)) st = nearFree(home);
      steps.push(
        S.go(st, { speed: 'carry', stop: 0.03 }),
        S.turn(() => yawTo(m.pos, v2(home))),
        S.anim('PickUp_Table', { rate: 1.1, from: 0.0, at: [{ t: H.clip.tableT, fn: () => { world.carryProp!(p.id, null); world.restoreProp(p.id); } }] }),
      );
    }
    steps.push(S.call(() => startCleanup(false)));
    setPlan('cleanup', steps);
  }
  /** 떨어진 물건 가까이를 걸으면 한 번 휘청 */
  function trip() {
    if (final || m.v < 0.3 || step?.name !== 'go') return;
    for (const p of world.propsDown()) {
      if (p.id === targetId || tripped.has(p.id)) continue;
      if (Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) < H.react.trip) {
        tripped.add(p.id);
        const s = step;
        s.end?.(); step = null;
        plan.unshift(Rx.stumble(), s);
        icon('shock', 1.0);
        return;
      }
    }
  }
  // ---------- 감각 ----------
  function sense(dt: number) {
    cat.copy(world.catPos());
    if (final) return;
    body.headPos(eye);
    const dx = cat.x - eye.x, dz = cat.z - eye.z, d = Math.hypot(dx, dz);
    const chasing = mood === 'chase' || mood === 'grab' || mood === 'spot';
    const hd = body.headDir(tmp);
    const facing = Math.atan2(hd.x, hd.z);
    const half = ((onPhone ? H.sight.phoneFov : H.sight.fov) / 2) * Math.PI / 180;
    const st = stage(), ks = H.stage.size[st] / H.stage.size[0]; // 큰 고양이는 멀리서도·발밑에서도 보임
    const range = H.sight.range * H.stage.sight[st];
    const inCone = chasing ? d < range * 1.2 : d < range && Math.abs(wrap(Math.atan2(dx, dz) - facing)) < half;
    const below = Math.atan2(eye.y - (cat.y + 0.24 * ks), Math.max(d, 1e-3)) * 180 / Math.PI; // 고양이 등까지 내려다보는 각
    const underFeet = below > H.sight.blind && mood !== 'peek' && mood !== 'grab'; // 자기 발밑은 안 보임
    seen = inCone && !underFeet && !world.catHidden() &&
      (!blocked(eye.x, eye.y, eye.z, cat.x, cat.y + 0.12 * ks, cat.z) || !blocked(eye.x, eye.y, eye.z, cat.x, cat.y + 0.24 * ks, cat.z));
    const grace = now - caughtT < H.grab.grace;
    if (seen) {
      lastSeen.copy(cat); lastSeenT = now;
      if (!grace) seeMeter += dt * alert.seeMul() / ((d < H.sight.nearDist ? H.sight.fillNear : H.sight.fillOpen) * (onPhone ? H.sight.phoneMul : 1) * H.stage.fill[st]); // 경계할수록 빨리 알아챔
    } else seeMeter = Math.max(0, seeMeter - dt * H.sight.drain);
    seeMeter = Math.min(seeMeter, 1.2);
    { const n = world.propsDown().length; if (n > downCount) naughtyT = now; downCount = n; }
    for (const id of tripped) if (!world.propsDown().some((p) => p.id === id)) tripped.delete(id); // 치운 물건은 다음에 또 걸릴 수 있음
    if (mood === 'routine' || mood === 'cleanup' || mood === 'investigate' || mood === 'search' || mood === 'hear') alert.update(dt, !!world.catHide?.()); // 조용하거나 숨어 있으면 경계도가 천천히 내려감(안고 가는 중·치우는 중엔 그대로)
    if (now < H.start.calm) { seeMeter = 0; noises.length = 0; return; } // 시작 직후는 일과에 몰두
    const calm = mood === 'routine' || mood === 'hear' || mood === 'investigate' || mood === 'search' || mood === 'cleanup' || mood === 'giveup';
    // 고양이가 커지는 순간을 보면 깜짝(거대해지면 바로 도망)
    if (st > prevStage) {
      prevStage = st;
      if (seen && mood !== 'flee') { if (st >= 3) flee(); else { icon('shock', 1.4); setPlan('surprise', [St.startle(0.9, st >= 2), S.call(startRoutine)]); } return; }
    }
    prevStage = st;
    if (st >= 3 && seen && mood !== 'flee' && now - fleeT > H.stage.again) { flee(); return; } // 거대 고양이를 보면 기겁
    if (st === 2 && calm && seen && d < H.stage.backoff && now - backT > H.stage.again) { // 큰 고양이가 다가오면 뒷걸음
      backT = now; icon('see', 1.2);
      setPlan('backoff', [St.backoff(H.stage.backStep), S.call(startRoutine)]);
      return;
    }
    if ((calm || mood === 'spot' || mood === 'chase') && mood !== 'cleanup' && safetyCheck(dt)) return; // 아빠는 쫓다가도 깨지는 것부터 치움
    if (calm && seeMeter >= 1 && !grace && now - naughtyT < H.sight.naughty && !Hu.cooling()) { spot(); return; } // 말썽 직후에만 쫓음(그냥 돌아다니는 고양이는 안 잡음)
    // 소리
    while (noises.length) {
      const n = noises.shift()!;
      const nd = Math.hypot(n.pos.x - m.pos.x, n.pos.z - m.pos.z);
      const felt = n.loud * H.stage.hear[st] / (1 + (nd / (H.hear.half * alert.hearMul())) ** 2) * (onPhone ? H.hear.phoneMul : 1); // 큰 고양이는 소리도 큼 · 경계할수록 멀리서 들음
      if (felt >= H.hear.min) alert.noise(n.loud); // 큰 말썽 소리 = 경계도 오름
      const canHear = mood === 'routine' || mood === 'investigate' || mood === 'search' || mood === 'giveup' || ((mood === 'cleanup' || mood === 'stow') && felt >= H.hear.hurry);
      if (felt >= H.hear.min && canHear && !grace) hear(n.pos, felt);
    }
  }

  /** 안전장치: 깨지는 물건 곁에 고양이가 오래 있는 걸 봤거나, 이미 하나가 떨어졌으면 남은 것 하나를 높은 곳으로 */
  function safetyCheck(dt: number) {
    if (!world.props || !world.moveProp || safetyUsed >= H.safety.max) return false;
    const all = world.props().filter((p) => p.fragile);
    const up = all.filter((p) => !p.down);
    if (!up.length) return false;
    const near = up.some((p) => Math.hypot(p.pos.x - cat.x, p.pos.z - cat.z) < H.safety.near && Math.abs(p.pos.y - cat.y) < 0.5);
    linger = seen && near ? linger + dt : Math.max(0, linger - dt * 0.5);
    if (linger < H.safety.linger && !all.some((p) => p.down)) return false;
    safetyUsed++; linger = 0;
    const pick = up.slice().sort((a, b) => a.pos.distanceTo(cat) - b.pos.distanceTo(cat))[0];
    setPlan('guard', Sc.secure(pick, startRoutine));
    return true;
  }

  /** 거대 고양이: 기겁하고 숨기(forever = 엔딩) */
  function flee(forever = false) {
    fleeT = now;
    setPlan('flee', [...St.flee(forever), S.call(() => { if (!final) startRoutine(); })]);
  }

  startRoutine();
  return {
    mover: m,
    mood: () => mood,
    stepName: () => step?.name ?? '-',
    seeMeter: () => seeMeter,
    /** 경계도 0~1 · 단계 0 초록 · 1 노랑 · 2 빨강(화면 위 아빠 얼굴) */
    alert: () => alert.value, alertLevel: () => alert.level,
    /** 시험용: 경계도 바꾸기 · 지금 쫓기 시작(말썽 직후로 침) */
    setAlert(v: number) { alert.set(v); },
    testChase() { naughtyT = now; seeMeter = 1.2; lastSeenT = now; lastSeen.copy(world.catPos()); spot(); },
    seen: () => seen,
    onPhone: () => onPhone,
    /** 안고 가던 고양이가 뿌리치고 빠져나감(lab/house/catEscape.ts): 손을 놓고 휘청 → 고개 젓고 한숨 → 치우기·일과(수납장 치우기는 안 함).
     *  경계도 조금 오름 · grace 초 동안 못 보고 못 들음(다시 못 잡음). 안고 가는 중이 아니면 false */
    escape() {
      if (mood !== 'pet' || final) return false;
      body.holdAt(null); seeMeter = 0; caughtT = now - H.grab.grace + H.wriggle.grace; alert.set(alert.value + H.wriggle.alert); icon('shock', 1.3);
      setPlan('escaped', [Rx.stumble(), S.anim('Idle_No_Loop', { secs: 1.3, fade: 0.3, at: [{ t: 0.25, fn: () => body.sigh() }], each: () => { body.lookAt(cat, 0.8); } }),
        S.call(() => { if (world.propsDown().length) startCleanup(false); else startRoutine(); })]);
      return true;
    },
    /** 잡은(또는 빠져나간) 뒤 못 보는 남은 시간(초, 시험용) */
    graceLeft: () => Math.max(0, H.grab.grace - (now - caughtT)),
    /** 시험용: 지금 하던 일을 버리고 일과 n 번으로 */
    forceRoutine(n: number) { routineIdx = n; startRoutine(); },
    /** 시험용: 시작 직후 몰두 시간 건너뛰기 */
    skipCalm() { now = Math.max(now, H.start.calm); },
    /** 항복(엉망 게이지 가득 — 밖에서 부름): 머리 감싸기 → 비틀비틀 소파 → 털썩 → 팔 늘어뜨림 → onGiveUp. 이후 다른 일 안 함 */
    giveUp() { if (final) return; setPlan('flop', Sc.giveUp()); final = true; },
    /** 저녁 마무리(밖에서 부름): 고양이를 안고 소파에서 TV(끝나지 않음) */
    eveningCuddle(catPos: THREE.Vector3) { if (final) return; setPlan('evening', Sc.eveningCuddle(catPos)); final = true; },
    /** 엔딩(거대 고양이): 기겁해서 구석으로 도망가 웅크림(끝나지 않음) */
    flee() { if (final) return; flee(true); final = true; },
    /** 2인용 준비: true 면 이 머리는 쉬고(몸은 humanPilot 이 움직임) */
    paused: false,
    update(dt: number) {
      if (this.paused) return;
      now += dt;
      sense(dt);
      trip();
      if (!step) { step = plan.shift() ?? null; step?.start?.(); }
      const s = step;
      if (s && s.tick(dt) && step === s) { // tick 안에서 새 줄로 바뀌었으면(step 이 바뀜) 이미 끝 처리됨
        s.end?.(); step = null;
        if (!plan.length && !final) {
          if (mood === 'chase' || mood === 'grab') {
            // 길 끝까지 왔는데도 멀면(높은 곳·못 가는 곳) 쫓기 그만: 짜증 → 두리번
            if (Hu.high() && stage() < 2) setPlan('lookup', Hu.lookUp()); // 높은 곳 밑까지 옴: 올려다봄
            else if (Math.hypot(cat.x - m.pos.x, cat.z - m.pos.z) > H.grab.start + 0.35 || now - lastSeenT > 0.4 || stage() >= 2) { icon('angry', 1.4); setPlan('search', [...lookAround(1.6), S.call(afterLook)]); }
            else grab(); // 가구 곁이라 더 못 다가감: 그 자리에서 팔을 뻗어 봄
          } else startRoutine();
        }
      }
      body.root.position.copy(m.pos);
      body.root.rotation.y = m.yaw;
    },
  };
}
export type Brain = ReturnType<typeof createBrain>;
export { SPOTS };

// 집사(얼굴 없는 막는 사람) 한 명 만들기 — 다른 화면(houseMain 등)이 부르는 입구.
//   const human = await createHuman(scene, room, world);  매 프레임 human.update(dt);  끝나면 human.dispose();
// 몸 humanBody(+ humanSteps 걸음·동작) · 머리 humanBrain(+ Routine·React·Scenes) 또는 사람 조작 humanPilot · 길 humanNav · 표시 humanIcons · 손에 드는 것 humanProps · 발소리 humanSfx.
// 밖에서 부르는 것: giveUp() 항복 · eveningCuddle(catPos) 저녁 · setDriver('player') + input 2인용 준비.
// 숫자는 shared/rules/house.ts 의 HOUSE_HUMAN. 시험장 lab/human.html(humanTest.ts).
import * as THREE from 'three';
import type { Room } from './houseRoom';
import { loadHumanBody } from './humanBody';
import { createBrain, type HumanWorld, type HumanCfg } from './humanBrain';
import { createNav } from './humanNav';
import { createIcons, type IconKind } from './humanIcons';
import { contactShadow } from './houseLight';
import { createSteps } from './humanSfx';
import { createPilot, type HumanInput } from './humanPilot';

export type { HumanWorld, Mood, HumanCfg } from './humanBrain';
export type { HumanInput } from './humanPilot';

export async function createHuman(scene: THREE.Scene, room: Room | null, world: HumanWorld, o: { start?: { x: number; z: number; yaw: number }; env?: THREE.Texture; sound?: boolean; cfg?: HumanCfg; feet?: boolean } = {}) {
  void room; // 방 모양은 humanNav.SOLIDS(house_room.py 숫자). 방 객체는 앞으로 빛 탐침 등에 씀
  const body = await loadHumanBody();
  const nav = createNav(o.cfg?.solids, o.cfg?.area); // 시장 = cfg(길·눈 가림 상자·바닥 범위), 거실 = 비움
  const icons = createIcons(scene);
  const st = o.start ?? { x: 0.78, z: 1.0, yaw: Math.PI };
  body.root.position.set(st.x, 0, st.z);
  body.root.rotation.y = st.yaw;
  scene.add(body.root);
  if (o.env) body.root.traverse((x) => { const mm = (x as THREE.Mesh).material as THREE.MeshStandardMaterial; if (mm?.isMeshStandardMaterial) { mm.envMap = o.env!; mm.needsUpdate = true; } });
  // 발밑 접촉 그늘 둘(규칙: 진짜 그림자는 고양이만) · feet: false = 몸 밑 하나만(시장 상인: 그리기 줄이기)
  const feet = o.feet === false ? [] : [contactShadow(0.2, 0.32, 0.42), contactShadow(0.2, 0.32, 0.42)];
  const under = contactShadow(0.62, 0.62, 0.22);
  scene.add(...feet, under);
  const brain = createBrain(body, nav, world, (k, s) => icons.show(k, s), o.cfg);
  function setDriver(d: 'ai' | 'player') { if (d === driver) return; driver = d; brain.paused = d === 'player'; pilot.reset(); }
  const hp = new THREE.Vector3(), fp = new THREE.Vector3();
  const sfx = o.sound === false ? null : createSteps();
  const lifted = [false, false]; // 발이 들렸다가 닿을 때 쿵
  const pilot = createPilot(body, nav, world, brain.mover); // 2인용 준비: 사람이 조작할 때의 머리
  let driver: 'ai' | 'player' = 'ai';
  return {
    root: body.root, body, brain, nav,
    /** 몸 밖 장면 물체(발밑 접촉 그늘) — 장면 숨기기에서 아빠와 같이 남길 때(현관 탈출 houseEscape) */
    extras: [...feet, under] as THREE.Object3D[],
    /** 머리 위 표시(? ! 등)를 띄움 — 시장 상인 소개 장면 등 */
    icon: (k: IconKind, secs?: number) => icons.show(k, secs),
    mood: () => (driver === 'player' ? 'player' : brain.mood()),
    /** 항복(엉망 게이지 가득): 머리 감싸기 → 비틀비틀 소파 → 털썩 드러눕기 → 팔 늘어뜨림 → world.onGiveUp */
    giveUp: () => { setDriver('ai'); brain.giveUp(); },
    /** 저녁 마무리: 고양이(catPos)를 안아 소파에서 TV(holdCat 이 없으면 앉아서 고양이를 봄) */
    eveningCuddle: (catPos: THREE.Vector3) => { setDriver('ai'); brain.eveningCuddle(catPos); },
    /** 엔딩(거대 고양이): 기겁해서 주방 구석으로 도망가 웅크림(끝나지 않음) */
    flee: () => { setDriver('ai'); brain.flee(); },
    /** 2인용 준비: 'player' 면 AI 머리는 쉬고 input 으로 조작 */
    setDriver, driver: () => driver,
    input: pilot.input as HumanInput,
    update(dt: number) {
      if (driver === 'player') { pilot.update(dt); body.root.position.copy(brain.mover.pos); body.root.rotation.y = brain.mover.yaw; }
      else brain.update(dt);
      const c = body.clip();
      body.slipMeter.gate((c === 'Walk_Loop' || c === 'Walk_Carry_Loop') && brain.mover.v > 0.4); // 곧게 걷는 동안만 잼
      body.update(dt);
      icons.update(dt, body.headPos(hp));
      [body.bones.ballL, body.bones.ballR].forEach((b, i) => {
        b.getWorldPosition(fp);
        const s = feet[i], y0 = Math.min(0, body.root.position.y); // 바닥 높이(한 단 낮은 현관·골목이면 그만큼 내림 · 의자 위는 그대로 방바닥)
        fp.y -= y0;
        if (s) {
          s.position.set(fp.x, y0 + 0.004, fp.z);
          s.rotation.z = -body.root.rotation.y;
          (s.material as THREE.MeshBasicMaterial).opacity = 0.42 * THREE.MathUtils.clamp(1 - fp.y / 0.25, 0, 1);
        }
        if (fp.y > 0.06) lifted[i] = true;
        else if (lifted[i] && fp.y < 0.035) {
          lifted[i] = false;
          if (sfx && brain.mover.v > 0.15) sfx.step(fp.distanceTo(world.catPos()), brain.mover.v);
        }
      });
      body.bones.pelvis.getWorldPosition(fp);
      under.position.set(fp.x, Math.min(0, body.root.position.y) + 0.003, fp.z);
    },
    dispose() {
      scene.remove(body.root, ...feet, under);
      body.dispose(); icons.dispose(); sfx?.dispose();
      for (const s of [...feet, under]) { s.geometry.dispose(); (s.material as THREE.Material).dispose(); }
    },
  };
}
export type Human = Awaited<ReturnType<typeof createHuman>>;

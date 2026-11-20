// 집사(얼굴 없는 막는 사람) 한 명 만들기 — 다른 화면(houseMain 등)이 부르는 입구.
//   const human = await createHuman(scene, room, world);  매 프레임 human.update(dt);  끝나면 human.dispose();
// 몸 humanBody · 머리 humanBrain(+ humanSteps·humanRoutine) · 길 humanNav · 머리 위 표시 humanIcons · 손에 드는 것 humanProps.
// 숫자는 shared/rules/house.ts 의 HOUSE_HUMAN. 시험장 lab/human.html(humanTest.ts).
import * as THREE from 'three';
import type { Room } from './houseRoom';
import { loadHumanBody } from './humanBody';
import { createBrain, type HumanWorld } from './humanBrain';
import { createNav } from './humanNav';
import { createIcons } from './humanIcons';
import { contactShadow } from './houseLight';
import { createSteps } from './humanSfx';

export type { HumanWorld, Mood } from './humanBrain';

export async function createHuman(scene: THREE.Scene, room: Room | null, world: HumanWorld, o: { start?: { x: number; z: number; yaw: number }; env?: THREE.Texture; sound?: boolean } = {}) {
  void room; // 방 모양은 humanNav.SOLIDS(house_room.py 숫자). 방 객체는 앞으로 빛 탐침 등에 씀
  const body = await loadHumanBody();
  const nav = createNav();
  const icons = createIcons(scene);
  const st = o.start ?? { x: 0.78, z: 1.0, yaw: Math.PI };
  body.root.position.set(st.x, 0, st.z);
  body.root.rotation.y = st.yaw;
  scene.add(body.root);
  if (o.env) body.root.traverse((x) => { const mm = (x as THREE.Mesh).material as THREE.MeshStandardMaterial; if (mm?.isMeshStandardMaterial) { mm.envMap = o.env!; mm.needsUpdate = true; } });
  // 발밑 접촉 그늘 둘(규칙: 진짜 그림자는 고양이만)
  const feet = [contactShadow(0.2, 0.32, 0.42), contactShadow(0.2, 0.32, 0.42)];
  const under = contactShadow(0.62, 0.62, 0.22);
  scene.add(...feet, under);
  const brain = createBrain(body, nav, world, (k, s) => icons.show(k, s));
  const hp = new THREE.Vector3(), fp = new THREE.Vector3();
  const sfx = o.sound === false ? null : createSteps();
  const lifted = [false, false]; // 발이 들렸다가 닿을 때 쿵
  return {
    root: body.root, body, brain, nav,
    mood: () => brain.mood(),
    update(dt: number) {
      brain.update(dt);
      const c = body.clip();
      body.slipMeter.gate((c === 'Walk_Loop' || c === 'Walk_Carry_Loop') && brain.mover.v > 0.4); // 곧게 걷는 동안만 잼
      body.update(dt);
      icons.update(dt, body.headPos(hp));
      [body.bones.ballL, body.bones.ballR].forEach((b, i) => {
        b.getWorldPosition(fp);
        const s = feet[i];
        s.position.set(fp.x, 0.004, fp.z);
        s.rotation.z = -body.root.rotation.y;
        (s.material as THREE.MeshBasicMaterial).opacity = 0.42 * THREE.MathUtils.clamp(1 - fp.y / 0.25, 0, 1);
        if (fp.y > 0.06) lifted[i] = true;
        else if (lifted[i] && fp.y < 0.035) {
          lifted[i] = false;
          if (sfx && brain.mover.v > 0.15) sfx.step(fp.distanceTo(world.catPos()), brain.mover.v);
        }
      });
      body.bones.pelvis.getWorldPosition(fp);
      under.position.set(fp.x, 0.003, fp.z);
    },
    dispose() {
      scene.remove(body.root, ...feet, under);
      body.dispose(); icons.dispose(); sfx?.dispose();
      for (const s of [...feet, under]) { s.geometry.dispose(); (s.material as THREE.Material).dispose(); }
    },
  };
}
export type Human = Awaited<ReturnType<typeof createHuman>>;

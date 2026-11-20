// 거실 놀이(lab/house.html?play=1): 견본 거실에 내가 조작하는 고양이(lab/catmove/catPlayer.ts) + 물리 물건(catPhysics.ts)을 붙인다.
// 집사 담당과 맞출 연결: HumanWorld(아래). houseMain 이 createCatHouse 를 부르고, 집사 모듈이 생기면 createHuman(house.human, …) 한 줄로 붙인다.
// 잡히면 잠깐 어두워졌다가 고양이 방석(창가 햇볕 자리)에서 다시 시작.
import * as THREE from 'three';
import { createCatPlayer, CatPlayer } from '../catmove/catPlayer';
import { catScale } from '../../shared/houseScale';
import { houseWorld, CAT_BED } from './catHouseWorld';
import { createHousePhysics } from './catPhysics';
import { loadItemModels } from './catItems';
import { createMissions } from './catMission';
import { captureProbe, applyEnv, contactShadow } from './houseLight';
import type { HouseMeta, Room } from './houseRoom';

/** 집사 모듈(lab/house/human*.ts)이 받는 세상: 고양이 자리·숨었나·떨어진 물건·치우기·소리 듣기·잡았음 */
export interface HumanWorld {
  catPos(): THREE.Vector3;
  catHidden(): boolean;
  propsDown(): { id: string; pos: THREE.Vector3; home?: THREE.Vector3 }[];
  restoreProp(id: string): void;
  /** 집사가 들고 가는 동안 손에 붙임 / null = 제자리에 내려놓음 */
  carryProp?(id: string, hand: THREE.Object3D | null): void;
  onNoise(cb: (pos: THREE.Vector3, loud: number) => void): void;
  onCaught(): void;
}

export interface CatHouseOpts {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement;
  meta: HouseMeta; room: Room; catUrl: string; withButler: boolean; touchUi: boolean;
}

export async function createCatHouse(o: CatHouseOpts) {
  const world = houseWorld(o.withButler);
  // 빛 탐침 둘(거실장 쪽·소파 쪽): 움직이는 물건·고양이가 그 자리의 구운 빛을 입음
  const pStand = captureProbe(o.renderer, o.scene, new THREE.Vector3(0.2, 0.55, -1.6));
  const pSofa = captureProbe(o.renderer, o.scene, new THREE.Vector3(-0.3, 0.6, 1.2));
  const pMid = captureProbe(o.renderer, o.scene, new THREE.Vector3(-0.4, 0.25, 0.4));
  const envAt = (_x: number, z: number) => (z < -1.2 ? pStand.env : z > 1.2 ? pSofa.env : pMid.env);

  // 고양이 방석(만든 것, 창가 해 자리): 낮은 둥근 쿠션
  const bed = new THREE.Group();
  const bedMat = new THREE.MeshStandardMaterial({ color: 0xd9c3a3, roughness: 0.95 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(CAT_BED.r - 0.05, 0.05, 10, 36), bedMat);
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.05; rim.scale.z = 0.8;
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(CAT_BED.r - 0.04, CAT_BED.r - 0.02, 0.05, 36), new THREE.MeshStandardMaterial({ color: 0xeee2cf, roughness: 1 }));
  pad.position.y = 0.025;
  bed.add(rim, pad);
  bed.position.set(CAT_BED.x, 0, CAT_BED.z);
  bed.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  applyEnv(bed, pMid.env);
  o.scene.add(bed);
  const bedShadow = contactShadow(0.62, 0.62, 0.45);
  bedShadow.position.set(CAT_BED.x, 0.003, CAT_BED.z);
  o.scene.add(bedShadow);

  // 물건: Blender 로 만든 house-props.glb. 방 GLB 에 구워 둔 머그·리모컨은 숨기고 물리 물건으로 바꿈
  for (const id of ['mug', 'remote']) { const n = o.room.group.getObjectByName(id); if (n) n.visible = false; }
  const models = await loadItemModels();
  let player: CatPlayer | null = null;
  const physics = createHousePhysics({
    scene: o.scene, world, models, envAt,
    rugAt: (x, z) => x > -0.95 && x < 1.45 && z > 0.15 && z < 1.75,
    onImpact: (mat, v, at) => {
      if (!player) return;
      if (mat === 'shatter') { player.sfx.impact('shatter', v); player.emitNoise(at, 0.9, 'shatter'); }
      else player.noiseProp(mat, v, at);
    },
  });

  const yaw0 = Math.atan2(o.meta.cat.face[0], o.meta.cat.face[1]) * 180 / Math.PI;
  player = await createCatPlayer({
    scene: o.scene, camera: o.camera, canvas: o.canvas, world, props: physics, model: o.catUrl, touchUi: o.touchUi,
    start: { x: o.meta.cat.pos[0], z: o.meta.cat.pos[2], yawDeg: yaw0 },
  });
  const p = player;
  applyEnv(p.cat.root, pMid.env, 0.85);
  p.cat.root.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.receiveShadow = true; });
  const start = { x: o.meta.cat.pos[0], z: o.meta.cat.pos[2], yaw: yaw0 };
  const missions = createMissions(p, physics, { x: o.meta.butler.pos[0], z: o.meta.butler.pos[2] },
    () => { physics.restoreAll(); p.reset(start.x, start.z, start.yaw, 0); });
  const blob = contactShadow(0.36 * catScale(), 0.24 * catScale(), 0.5);
  o.scene.add(blob);
  let envNow = pMid.env;

  // ---- 집사 연결 ----
  const noiseCbs: ((pos: THREE.Vector3, loud: number) => void)[] = [];
  p.onNoise((pos, loud) => { for (const f of noiseCbs) f(pos, loud); });
  const fade = document.createElement('div');
  fade.style.cssText = 'position:fixed;inset:0;background:#1d1712;opacity:0;pointer-events:none;transition:opacity .35s;z-index:30';
  document.body.appendChild(fade);
  let caughtBusy = false;
  let humanBox: { box: { x0: number; x1: number; z0: number; z1: number }; root: THREE.Object3D } | null = null;
  const human: HumanWorld = {
    catPos: () => p.catPos(),
    // 커튼 뒤(창가, 걷힌 칸 밖)에 바짝 붙어 있으면 숨은 것
    // 숨음: 창가 커튼 뒤에 바짝 붙음 · 또는 고양이 방석 위(안전한 내 자리 — 잡혀 와서 바로 또 잡히지 않게)
    catHidden: () => {
      const s = p.state;
      if (Math.hypot(s.x - CAT_BED.x, s.z - CAT_BED.z) < CAT_BED.r && s.ground > 0.03) return true;
      return s.x < -2.48 && s.ground < 0.05 && ((s.z > -1.95 && s.z < -0.55) || (s.z > 1.2 && s.z < 2.0));
    },
    propsDown: () => physics.propsDown(),
    restoreProp: (id) => physics.restoreProp(id),
    carryProp: (id, hand) => physics.carryProp(id, hand),
    onNoise: (cb) => { noiseCbs.push(cb); },
    onCaught: () => {
      if (caughtBusy) return;
      caughtBusy = true;
      fade.style.opacity = '1';
      setTimeout(() => {
        p.reset(CAT_BED.x, CAT_BED.z, 60, CAT_BED.h);
        fade.style.opacity = '0';
        caughtBusy = false;
      }, 420);
    },
  };

  return {
    player: p, physics, human, world, missions,
    /** 움직이는 집사를 붙임: 몸 자리를 막힘 상자로(매 화면 옮김) · '몰래' 판정 */
    attachHuman(h: { root: THREE.Object3D; mood(): string }) {
      const box = { name: 'human', x0: 0, x1: 0, z0: 0, z1: 0, y0: 0, y1: 2.34 }; // 천장 바로 밑까지: 사람 위로는 못 뜀
      world.solids.push(box);
      humanBox = { box, root: h.root };
      missions.setSeen(() => ['spot', 'chase', 'grab'].includes(h.mood()));
    },
    /** 시험 도구가 걸음을 직접 돌릴 때 true(화면은 그리기만) */
    manual: false,
    /** 사진용: 이 자리를 가까이서 봄(카메라를 잠깐 넘겨받음). null 이면 고양이 카메라 */
    peek: null as null | { x: number; y: number; z: number; d: number; yaw: number; pitch: number },
    update(dt: number) {
      if (this.manual) p.camUpdate(dt); else p.update(dt);
      missions.update(dt);
      if (humanBox) { // 집사 몸(다리·몸통) 둘레를 막음: 고양이가 사람을 뚫고 지나가지 않게
        const r = 0.17, hp = humanBox.root.position, b = humanBox.box;
        b.x0 = hp.x - r; b.x1 = hp.x + r; b.z0 = hp.z - r; b.z1 = hp.z + r;
      }
      if (this.peek) {
        const k = this.peek, cp = Math.cos(k.pitch);
        o.camera.position.set(k.x - Math.sin(k.yaw) * cp * k.d, k.y + Math.sin(k.pitch) * k.d, k.z - Math.cos(k.yaw) * cp * k.d);
        o.camera.lookAt(k.x, k.y, k.z);
      }
      const s = p.state;
      blob.position.set(s.x, s.ground + 0.003, s.z);
      blob.rotation.z = s.yaw + Math.PI / 2;
      const k = s.mode === 'air' ? Math.max(0.25, 1 - (s.y - s.ground) * 2) : 1;
      blob.scale.setScalar(k);
      const e = envAt(s.x, s.z);
      if (e !== envNow) { envNow = e; applyEnv(p.cat.root, e, 0.85); }
    },
  };
}
export type CatHouse = Awaited<ReturnType<typeof createCatHouse>>;

// 거실 놀이(lab/house.html?play=1): 견본 거실에 내가 조작하는 고양이(lab/catmove/catPlayer.ts) + 물리 물건(catPhysics.ts)을 붙인다.
// 집사 담당과 맞출 연결: HumanWorld(아래). houseMain 이 createCatHouse 를 부르고, 집사 모듈이 생기면 createHuman(house.human, …) 한 줄로 붙인다.
// 잡히면 잠깐 어두워졌다가(또는 안겨 와서) 고양이 방석(창가 햇볕 자리)에서 다시 시작 + 말썽 게이지 조금 깎임(rules houseMission.grow.lose).
// 말썽 게이지(catGrow, 11-26 사장님): 구간을 지나면 자람(아기 → 청소년 → 어른, human.catStage() = 집사 반응용) · 가득 = api.onFull(현관 탈출 장면, 메인 houseMain → houseEscape).
// (옛 4단계 현관문 api.onReachDoor 는 남겨 둠 — 지금 놀이엔 안 씀)
import * as THREE from 'three';
import { createCatPlayer, CatPlayer } from '../catmove/catPlayer';
import { RULES } from '../../shared/rules';
import { catScale } from '../../shared/houseScale';
import { houseWorld, CAT_BED, TRAY, CAT_START, hideAt } from './catHouseWorld';
import { buildHide } from './catHide';
import { createHousePhysics } from './catPhysics';
import { loadItemModels } from './catItems';
import { hideBaked, patchWall } from './catBigRoom';
import { BIG } from './catBigItems';
import { createMissions } from './catMission';
import { createRound, Round } from './catRound';
import { createGrow, Grow, itemRule } from './catGrow';
import { buildShelves } from './catShelf';
import { buildMore } from './catMore';
import { buildChainProps, chainDefs, chainMore } from './catChainProps';
import { createChains, Chains } from './catChain';
import { buildKidsProps, kidsDefs, createKidsAssist } from './catChainKids';
import { buildStudyProps, studyDefs, createStudyAssist } from './catChainStudy';
import { buildBedProps, bedDefs, createBedAssist } from './catChainBed';
import { CASE_FRONT } from './studyWorld';
import { createRooms, Rooms } from './houseRooms';
import { createLod } from './houseLod';
import { createAutoBatch, mergeBlobs } from './houseBatch';
import { createChainFx, ChainFx } from './catChainFx';
import { createMark } from './houseMark';
import { createEat } from './catEat';
import { createEscape } from './catEscape';
import { createTopple } from './catTopple';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { captureProbe, applyEnv, contactShadow, warmShaders } from './houseLight';
import { stamp } from '../../src/ui/stamps';
import type { HouseMeta, Room } from './houseRoom';

/** 집사 모듈(lab/house/human*.ts)이 받는 세상 — 모양은 humanBrain.ts 의 HumanWorld 하나만(여기서 구현) */
import type { HumanWorld } from './humanBrain';
export type { HumanWorld };

export interface CatHouseOpts {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement;
  meta: HouseMeta; room: Room; catUrl: string; withButler: boolean; touchUi: boolean;
  /** 빠른 판(lab/quick): 물건 사건·먹기·잡힘을 알림. 있으면 말썽 게이지로 자라지 않고, 아빠 항복(이김)도 없음 */
  quick?: QuickHooks;
}
export interface QuickHooks { event(kind: 'fall' | 'topple' | 'break' | 'mission', id: string, at: THREE.Vector3): void; ate(pts: number, at: THREE.Vector3): void; caught(): void }

export async function createCatHouse(o: CatHouseOpts) {
  const world = houseWorld(o.withButler);
  // (임시) 큰 물건이 움직이는 몸이 되어 구운 방의 같은 가구(의자·식탁·TV·바구니·캣타워·책장·냉장고 문)를 숨김 — 집 담당이 방에서 빼고 다시 구우면 이 줄을 지움
  const screenMat = (o.room.group.getObjectByName('laptop_screen')?.getObjectsByProperty('isMesh', true)[0] as THREE.Mesh | undefined)?.material as THREE.Material | undefined;
  const bigOn = new URLSearchParams(location.search).get('big') !== '0'; // ?big=0 = 큰 물건 없이(견주기)
  if (bigOn) {
    hideBaked(o.room.group, BIG.flatMap((b) => b.hide ?? []));
    // 벽걸이 TV 자국(아트월, 빛은 위 벽에서) · 책장 뒤 벽(빛은 오른쪽 트인 벽에서) 덮기
    patchWall(o.room.group, { x0: -0.6, x1: 1.0, y0: 0.72, y1: 1.7, z: -2.375, n: 1, from: (x, y) => [x, 1.74 + (1.7 - y) * 0.3] });
    patchWall(o.room.group, { x0: 2.27, x1: 2.73, y0: 0.09, y1: 1.95, z: 2.4, n: -1, from: (x, y) => [2.75 + (2.73 - x) * 0.5, y] });
  }
  await warmShaders(o.renderer, o.scene, o.scene, o.camera); // 빛 탐침이 찍을 재질의 셰이더를 먼저 뒤에서(12-04 최적화, 그림 같음)
  // 빛 탐침 둘(거실장 쪽·소파 쪽): 움직이는 물건·고양이가 그 자리의 구운 빛을 입음
  const pStand = captureProbe(o.renderer, o.scene, new THREE.Vector3(0.2, 0.55, -1.6));
  const pSofa = captureProbe(o.renderer, o.scene, new THREE.Vector3(-0.3, 0.6, 1.2));
  const pMid = captureProbe(o.renderer, o.scene, new THREE.Vector3(-0.4, 0.25, 0.4));
  const pDine = captureProbe(o.renderer, o.scene, new THREE.Vector3(3.6, 0.35, -0.2)); // 식탁 쪽(11-23 LDK)
  const pKit = captureProbe(o.renderer, o.scene, new THREE.Vector3(6.0, 0.6, -0.9)); // 주방(천장등·주방 창)
  let rooms: Rooms | null = null; // 11-27 복도·아이방(houseRooms): 받은 뒤엔 그 방 빛 탐침
  const envAt = (x: number, z: number) => rooms?.envAt(x, z) ?? (x > 5.2 ? pKit.env : x > 2.9 ? pDine.env : z < -1.2 ? pStand.env : z > 1.2 ? pSofa.env : pMid.env);
  // 방 GLB 안의 움직이는 물체(노트북·마우스·로봇청소기 등)도 제자리 빛으로
  for (const m of o.room.dyn) { m.updateWorldMatrix(true, false); const p = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld); if (p.x > 2.9) applyEnv(m, envAt(p.x, p.z)); }

  // 고양이 방석(만든 것, 창가 해 자리): 낮은 둥근 쿠션
  const bed = new THREE.Group();
  const bedMat = new THREE.MeshStandardMaterial({ color: 0xd9c3a3, roughness: 0.95 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(CAT_BED.r - 0.05, 0.05, 10, 36), bedMat);
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.05; rim.scale.z = 0.8;
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(CAT_BED.r - 0.04, CAT_BED.r - 0.02, 0.05, 36), new THREE.MeshStandardMaterial({ color: 0xeee2cf, roughness: 1 }));
  pad.position.y = 0.025;
  bed.add(rim, pad);
  bed.position.set(CAT_BED.x, 0, CAT_BED.z);
  bed.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = false; m.receiveShadow = true; } });
  applyEnv(bed, pMid.env);
  o.scene.add(bed);
  const bedShadow = contactShadow(0.62, 0.62, 0.45);
  bedShadow.position.set(CAT_BED.x, 0.003, CAT_BED.z);
  o.scene.add(bedShadow);
  o.scene.add(makeTray(pMid.env));

  // 물건: Blender 로 만든 house-props.glb. 방 GLB 에 구워 둔 머그·리모컨은 숨기고 물리 물건으로 바꿈
  for (const id of ['mug', 'remote']) { const n = o.room.group.getObjectByName(id); if (n) n.visible = false; }
  const { models, scene: propsScene } = await loadItemModels();
  const shelf = buildShelves(o.scene, propsScene, models, envAt);
  const chainOn = new URLSearchParams(location.search).get('chain') !== '0'; // ?chain=0 = 와르르 장치 없이(견주기)
  const more = buildMore(o.scene, propsScene, models, envAt, chainOn ? chainMore() : []); // 11-26 주방·식탁·거실·선반 물건 더(BatchedMesh) + 와르르 장치의 접시·컵
  const chainP = chainOn ? buildChainProps(o.scene, envAt) : { items: [], flush() {} }; // 11-27 와르르 장치(건조대·상자 탑·공·생수병)
  const kidsP = buildKidsProps(o.scene); // 11-27 아이방·복도 장치(블록 탑·S자 도미노·볼링) — 물건은 처음부터 있고 방은 뒤에서 받음
  let kidsA: ReturnType<typeof createKidsAssist> | null = null;
  const studyP = buildStudyProps(o.scene, propsScene); // 11-28 서재 장치(책장 책 50 · 책상 물건 · 서류 상자) — 방은 뒤에서 받음
  studyP.setEnv(pMid.env);
  let studyA: ReturnType<typeof createStudyAssist> | null = null;
  const bedP = buildBedProps(o.scene, propsScene, models); // 11-28 안방 장치(화분 계단 9 · 화장대 병 7 · 쿠션 산 5) — 방은 뒤에서 받음
  bedP.setEnv(pMid.env);
  let bedA: ReturnType<typeof createBedAssist> | null = null;
  let chains: Chains | null = null, fx: ChainFx | null = null; // fx = 와르르 손맛(흔들기·글씨·소리·멈칫·먼지)
  buildHide(o.scene, propsScene, envAt); // 11-26 ⑤ 숨을 곳 소품(택배 상자·창가 선반)
  const naughtyCbs: (() => void)[] = [];
  let player: CatPlayer | null = null;
  let round: Round | null = null;
  let grow: Grow | null = null;
  let sndT = 0;
  let eat: ReturnType<typeof createEat> | null = null;
  let topple: ReturnType<typeof createTopple> | null = null;
  const physics = createHousePhysics({
    scene: o.scene, world, models, envAt, extra: [...shelf.items, ...more.items, ...chainP.items, ...kidsP.items, ...studyP.items, ...bedP.items],
    rugAt: (x, z) => x > -0.95 && x < 1.45 && z > 0.15 && z < 1.75,
    onImpact: (mat, v, at) => {
      if (!player) return;
      const now = performance.now(); // 와르르 때 소리가 한꺼번에 쏟아지지 않게(초당 약 14번까지)
      sndT = Math.max(sndT, now - 1000); if (sndT > now) return; sndT += 70;
      const e = fx?.tone() ?? { rate: 1, vol: 1 }; // 와르르 덩어리를 따라 음·크기가 오름
      fx?.impact(v, at);
      if (mat === 'shatter') { player.sfx.impact('shatter', v, e.rate, e.vol); player.emitNoise(at, 0.9, 'shatter'); }
      else { player.sfx.impact(mat, v, e.rate, e.vol); player.emitNoise(at, Math.min(1, v / 3), 'prop:' + mat); }
    },
    afterSync: () => { eat?.step(1 / 60); chains?.step(1 / 60); kidsA?.step(1 / 60); studyA?.step(1 / 60); bedA?.step(1 / 60); shelf.flush(); more.flush(); chainP.flush(); kidsP.flush(); studyP.flush(); bedP.flush(); topple?.step(); },
    onEvent: (kind, id, at) => { chains?.event(kind, id); fx?.event(kind, id, at); round?.add(kind, at, id); o.quick?.event(kind, id, at); for (const f of naughtyCbs) f(); },
    needOf: (id) => itemRule(id).need, // 필요 크기(shared/rules/houseMission.ts items) — 더 작으면 붙박이
    onLocked: (id, at) => grow?.locked(id, at),
    props: bigOn ? propsScene : undefined, screenMat, // 큰 물건 모델 · 노트북 화면
  });
  // 와르르 장치(catChain): 끝나고 여럿이 움직였으면 마무리 소리 + 말썽 하나만큼 더(이야기 판)
  if (chainOn) chains = createChains({
    physics, defs: [...chainDefs(), ...kidsDefs(), ...studyDefs(), ...bedDefs()], onPayoff: (g, at) => { player?.sfx.check(); round?.add('mission', at, 'chain'); if (g === '블록·도미노' || g === '복도 볼링') kidsDone = true; if (g === '책장 와르르' || g === '책상 쓸기' || g === '서류 상자 탑') studyDone = true; },
    cat: () => ({ x: player?.state.x ?? 0, z: player?.state.z ?? 0, k: catScale() }),
    quick: () => !!o.quick, onRearm: () => player?.sfx.pop(), // 빠른 판: 끝난 장치를 저절로 다시 세움
  });
  kidsA = createKidsAssist(physics);
  studyA = createStudyAssist(physics, () => { const s = player?.state; return { x: s?.x ?? 0, z: s?.z ?? 0, ground: s?.ground ?? 0, yaw: s?.yaw ?? 0, paw: s?.mode === 'swipe' || !!s?.swat }; });
  bedA = createBedAssist(physics);
  (globalThis as { __studyA?: unknown; __bedA?: unknown }).__studyA = studyA; (globalThis as { __bedA?: unknown }).__bedA = bedA; // 시험 손잡이
  world.solids.push(CASE_FRONT); // 책장 앞: 고양이·카메라만 막음(물리 몸은 없음 — 책이 칸 안에 있음)
  shelf.flush(); more.flush(); chainP.flush(); kidsP.flush(); studyP.flush(); bedP.flush();
  // 복도·아이방: 물리 뒤에 만듦(문 막힘 상자는 고양이·아빠만 보고 물리 몸은 없음) · RULES.rooms.load 초 뒤 받음, 이야기 판은 받자마자 문을 엶(?rooms=0 = 거실만)
  const lod = createLod({ renderer: o.renderer, scene: o.scene, camera: o.camera, skip: [] }); // 멀리 있는 모양 줄이기(세상 5만 삼각형)
  rooms = createRooms({ renderer: o.renderer, scene: o.scene, camera: o.camera, room: o.room, world, lod, toys: kidsP, study: studyP, bed: bedP });
  rooms.onEnv((e) => kidsP.setEnv(e ?? pMid.env));
  rooms.onStudyEnv((e) => studyP.setEnv(e ?? pMid.env));
  rooms.onBedEnv((e) => bedP.setEnv(e ?? pMid.env));
  // 서재(11-28): 복도·아이방 다음 RULES.study.load 초 뒤 받아 둠 · 이야기 판은 아이방 장치가 처음 와르르 끝나거나 게이지·시간(rules study.open)에 문이 열림
  // 안방(11-28): 서재 다음 RULES.bed.load 초 뒤 받아 둠 · 이야기 판은 서재 문이 열린 뒤 서재 장치 첫 와르르·게이지·시간(rules bed.open)에 문이 열림
  let kidsDone = false, studyDone = false, storyT = 0, bedT = 0;
  if (new URLSearchParams(location.search).get('rooms') !== '0') setTimeout(() => void rooms!.load().then(() => { if (!o.quick) rooms!.setOpen(true); setTimeout(() => void rooms!.loadStudy().then(() => setTimeout(() => void rooms!.loadBed(), RULES.bed.load * 1000)), RULES.study.load * 1000); }), RULES.rooms.load * 1000);

  // ---- 넘어뜨리기 손맛(몸으로 밀기·앞발 돕기, 시장과 같이 씀 — catTopple.ts): 물리 한 걸음마다 ----
  topple = createTopple(physics, () => player);

  player = await createCatPlayer({
    scene: o.scene, camera: o.camera, canvas: o.canvas, world, props: physics, model: o.catUrl, touchUi: o.touchUi,
    start: { x: CAT_BED.x, z: CAT_BED.z, yawDeg: CAT_START.yaw, ground: CAT_BED.h }, // 처음엔 내 방석(집사 눈에 안 띄는 안전한 자리)에서
  });
  const p = player;
  lod.skip.push(p.cat.root);
  const batch = createAutoBatch({ scene: o.scene, skip: [p.cat.root, o.room.group] }); // 그리기 호출 줄이기: 질감 없는 물건을 묶어 그림
  batch.build(o.scene);
  for (const c of o.scene.children) lod.add(c, c === o.room.group); // 구운 방은 칸으로 나눔 · 고양이는 그대로
  applyEnv(p.cat.root, pMid.env, 0.85);
  p.cat.root.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.receiveShadow = true; });
  const start = { x: CAT_BED.x, z: CAT_BED.z, yaw: CAT_START.yaw };
  let fullNow = false; // 말썽 가득 → 끝 장면(흔들기·멈칫 안 함)
  fx = createChainFx({ camera: o.camera, canvas: o.canvas, blocked: () => fullNow || !!round?.over || !!api.peek || !!p.held || caughtBusy, dust: (x, y, z, r) => physics.dust(x, y, z, r), boom: (k) => p.sfx.boom(k), scale: () => Math.max(1, catScale() / 0.4) });
  const g = grow = createGrow({ player: p, physics, world, camera: o.camera, scene: o.scene, canvas: o.canvas, paused: () => !!round?.over || !!o.quick, door: false, topFill: true }); // 빠른 판은 판 도중 자라지 않음(크기 = 몸 크기 단계) // 마지막(어른) 구간도 채움 → 'max' = 말썽 가득
  const missions = createMissions(p, physics, { x: o.meta.butler.pos[0], z: o.meta.butler.pos[2] }, () => {}); // 옛 말썽은 판정만(게이지 = 넘어뜨린 물건만, 계획 v4)
  type HumanRef = { root: THREE.Object3D; mood(): string; brain?: { giveUp?: () => void; eveningCuddle?: (cat: THREE.Vector3) => void; forceRoutine?: (n: number) => void; alertLevel?: () => number; escape?: () => boolean } };
  let humanRef: HumanRef | null = null;
  round = createRound({
    player: p,
    mood: () => humanRef?.mood() ?? null,
    alert: () => humanRef?.brain?.alertLevel?.() ?? -1, // 화면 위 아빠 얼굴(경계도)
    giveUp: () => { const g = humanRef?.brain?.giveUp; if (g) { g(); return true; } return false; },
    cuddle: () => { const c = humanRef?.brain?.eveningCuddle; if (c) { c(p.catPos()); return true; } return false; }, // 아빠가 고양이를 안고 소파에서 TV
    grow: g, labelOf: (id) => physics.labelOf(id), massOf: (id) => physics.items().find((i) => i.id === id)?.mass,
    restart: () => restartAll(),
    // 끝 장면: 0.5초 동안 어두워졌다 밝아지며 소파와 아빠를 넓게 잡은 고정 시점으로 끊어 넘김(돌거나 흔들리지 않음)
    cinema: () => {
      fade.style.opacity = '1';
      setTimeout(() => { api.peek = { x: 0.45, y: 0.62, z: 1.75, d: 2.5, yaw: 0, pitch: 0.24 }; fade.style.opacity = '0'; }, 260);
    },
  });
  /** 새 판: 물건·크기·고양이 자리를 처음으로(이야기 [한 판 더] · 빠른 판 [바로 한 판]) */
  function restartAll() {
    physics.restoreAll(); chains?.reset(); kidsA?.reset(); studyA?.reset(); bedA?.reset(); fx?.reset(); fullNow = false; g.reset(); p.hold(null); p.reset(start.x, start.z, start.yaw, CAT_BED.h); missions.reset();
    api.peek = null; // 끝 장면 시점 풀기
    noiseCbs.length = 0; // 옛 집사의 귀를 떼고 새 집사를 만듦
    onRestart?.();
  }
  missions.attach(() => g.stage, () => round!.stats().biggest);
  round.onFull(() => { fullNow = true; fx?.reset(); dispatchEvent(new Event('house-mischief-full')); });
  const mark = createMark(o.scene, physics, () => p.state, topple.focus, () => !p.held && !round?.over && !api.cine, o.camera); // 시작 장면(cine) 동안은 반짝임 없음
  eat = createEat({ player: p, physics, stage: () => g.stage, ate: (pts) => { round?.ate(pts); o.quick?.ate(pts, p.catPos()); } }); // 떨어진 먹을 것 옆에서 F = 먹기 // 왼쪽 위: 다음 크기에서 넘어뜨릴 것 · 가장 큰 것
  // 안전장치(사장님 11-20): 깨지는 물건을 바닥에 내려놓음 — 떨어질 높이가 없으니 고양이가 밀어도 안 깨짐.
  // 자리는 오른쪽 벽 아래 바닥(고양이가 다니는 러그·소파 길에서 조금 떨어진 구석), 여러 개면 벽을 따라 나란히
  // (11-23 LDK: 옛 오른쪽 벽이 트였으므로 식탁 쪽 뒤 벽 아래 — 벽시계 밑)
  // (11-27 뒤 벽 x 2.95~3.85 에 복도 미닫이 문이 생김 → 문 앞은 비우고 문 오른쪽(조리대 전까지)·거실장 왼쪽 화분 옆으로)
  const SAFE = [[3.97, -2.25], [4.17, -2.25], [-1.25, -2.25], [-1.48, -2.25], [4.07, -2.02], [-1.36, -2.02]].map(([x, z]) => new THREE.Vector3(x, 0, z));
  let safeN = 0, wasHeld = false;
  let onRestart: (() => void) | null = null;
  const blob = contactShadow(0.36, 0.24, 0.5); // 배율 1 크기 → 매 화면 지금 배율로 줄임
  o.scene.add(blob);
  mergeBlobs(o.scene, [blob]); // 움직이지 않는 바닥 그늘은 한 번에
  let envNow = pMid.env;

  // ---- 4단계 현관문: 집사에게 알리고, 끝 장면(메인 onReachDoor)이 없으면 지금은 항복 장면으로 이김 ----
  const doorCbs: (() => void)[] = [];
  let doorEnd: (() => void) | null = null;
  g.on((e) => {
    if (e !== 'door') return;
    for (const f of doorCbs) f();
    if (doorEnd) doorEnd(); else round?.forceWin();
  });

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
    catStage: () => g.stage, // 0 아기 · 1 청소년 · 2 어른(RULES.houseSize.stages) = HOUSE_HUMAN.stage 칸 그대로(3 빅캣은 놀이 밖)
    onReachDoor: (cb) => { doorCbs.push(cb); },
    // 숨음: 숨는 곳(catHouseWorld HIDES — 식탁 밑·빨래 바구니·냉장고 옆 틈·택배 상자·소파 옆 틈·소파 끝 구석·커튼 뒤) · 또는 고양이 방석 위(안전한 내 자리 — 잡혀 와서 바로 또 잡히지 않게)
    catHidden: () => {
      const s = p.state;
      if (Math.hypot(s.x - CAT_BED.x, s.z - CAT_BED.z) < CAT_BED.r && s.ground > 0.03) return true;
      return s.mode !== 'climb' && !p.held && !!hideAt(s.x, s.z, s.ground);
    },
    catHide: () => { const s = p.state, h = s.mode !== 'climb' && !p.held ? hideAt(s.x, s.z, s.ground) : null; return h ? { name: h.name, kind: h.kind } : null; },
    propsDown: () => physics.propsDown(),
    restoreProp: (id) => { physics.restoreProp(id); chains?.restored(id); kidsA?.reset(); studyA?.reset(); bedA?.reset(); round?.cleaned(); }, // 장치 물건이면 장치 전체를 다시 세움(재장전)
    carryProp: (id, hand) => physics.carryProp(id, hand),
    // 아빠가 안아 나름: 고양이를 두 손 가운데에 붙임 → 방석에 내려놓음
    // 실제 크기(아기 → 어른)는 모두 안아 듦(11-26 사장님: 아빠는 끝까지 잡을 수 있게)
    holdCat: (hand, pose) => { if (hand) { wasHeld = true; p.hold(hand, pose); } else p.hold(null); },
    catHoldPoints: () => p.holdPoints(), // 배 밑 받침점(아빠 두 손 자리, lab/catmove/catHeld.ts)
    catWriggle: () => (p.held ? p.wriggle.act : 0), // 버둥 세기(아빠 팔이 같이 흔들림)
    bed: () => new THREE.Vector3(CAT_BED.x, CAT_BED.h, CAT_BED.z),
    // 안전장치: 아빠가 깨지는 물건을 벽 쪽 바닥에 내려놓음 / 소파 자리 물건을 옮겨 놓음
    props: () => physics.allProps(),
    moveProp: (id, pos) => physics.secureProp(id, pos),
    chairs: () => physics.items().filter((i) => i.id.startsWith('chair') && !i.toppled && !i.broken).map((i) => ({ id: i.id, pos: new THREE.Vector3(i.x, 0, i.z) })),
    stowProp: (id) => physics.stowProp(id),
    safeSpot: () => SAFE[safeN++ % SAFE.length].clone(),
    onGiveUp: () => { if (!o.quick) round?.forceWin(); }, // 집사 쪽 '스스로 드러눕기'가 빠질 때까지: 드러누우면 가득 찬 것으로
    onNoise: (cb) => { noiseCbs.push(cb); },
    onCaught: () => {
      o.quick?.caught(); // 빠른 판: 판 시간 -5초
      if (wasHeld) { wasHeld = false; p.reset(CAT_BED.x, CAT_BED.z, CAT_START.yaw, CAT_BED.h); round?.lost(RULES.houseMission.grow.lose); return; } // 안겨 와서 방석에 내려짐 + 게이지 조금 깎임
      if (caughtBusy) return;
      caughtBusy = true;
      round?.lost(RULES.houseMission.grow.lose);
      fade.style.opacity = '1';
      setTimeout(() => {
        p.reset(CAT_BED.x, CAT_BED.z, CAT_START.yaw, CAT_BED.h);
        fade.style.opacity = '0';
        caughtBusy = false;
      }, 420);
    },
  };

  // 뿌리치기: 안겨 가는 동안 연타 → 빠져나와 옆으로 뛰어내림(방석에 내려놓는 '잡힘'이 아니므로 wasHeld 를 지움)
  const escape = createEscape({ player: p, world, camera: o.camera, dad: () => humanRef, stage: () => g.stage, over: () => !!round?.over, onFree: () => { wasHeld = false; stamp('h_free'); } });
  const api = {
    player: p, physics, chains, human, world, rooms, missions, round: round!, grow: g, camera: o.camera, eat, escape, scene: o.scene,
    /** 새 판(빠른 판 [바로 한 판]): 이야기 [한 판 더] 와 같은 되돌리기 */
    restart: () => restartAll(),
    /** 물건이 떨어지거나 쓰러지거나 깨질 때마다(시작 안내가 사라짐) */
    onNaughty(fn: () => void) { naughtyCbs.push(fn); },
    /** (옛 4단계) 고양이가 현관문에 닿음 → 끝 장면. 지금 놀이엔 안 씀(door: false) */
    onReachDoor(fn: () => void) { doorEnd = fn; },
    /** 말썽 게이지 가득 = '가득' 신호(현관 탈출 장면을 메인이 붙임, window 'house-mischief-full' 이벤트도 냄) */
    onFull(fn: () => void) { round!.onFull(fn); },
    /** 움직이는 집사를 붙임: 몸 자리를 막힘 상자로(매 화면 옮김) · '몰래' 판정 */
    attachHuman(h: HumanRef) {
      humanRef = h;
      const box = humanBox?.box ?? { name: 'human', x0: 0, x1: 0, z0: 0, z1: 0, y0: 0, y1: 2.34 }; // 천장 바로 밑까지: 사람 위로는 못 뜀
      if (!humanBox) world.solids.push(box as never);
      humanBox = { box, root: h.root };
      missions.setSeen(() => ['spot', 'chase', 'grab'].includes(h.mood()));
    },
    /** [한 판 더] 때 집사를 새로 만들 곳(houseMain 이 넣음: 항복·저녁 장면 뒤에는 집사를 다시 만들어야 함) */
    setOnRestart(fn: () => void) { onRestart = fn; },
    /** 시험 도구가 걸음을 직접 돌릴 때 true(화면은 그리기만) */
    manual: false,
    /** 이야기 시작 장면(houseIntro) 동안 true: 넘어뜨릴 물건 반짝임을 끔 */
    cine: false,
    /** 사진용: 이 자리를 가까이서 봄(카메라를 잠깐 넘겨받음). null 이면 고양이 카메라 */
    peek: null as null | { x: number; y: number; z: number; d: number; yaw: number; pitch: number },
    update(dt: number) {
      const dtReal = dt;
      dt *= fx?.timeScale(dt) ?? 1; // 큰 와르르 순간 잠깐 느리게
      if (!this.manual) g.update(dt); // 커지는 중이면 배율·자리를 먼저 옮기고 조작 걸음(시험 도구는 grow.update 를 직접 부름)
      if (this.manual) p.camUpdate(dt); else p.update(dt);
      const rd = physics.ride(p.state.x, p.state.ground, p.state.z); // 로봇청소기에 올라타 있으면 같이 감
      if (rd && !p.held) { p.state.x += rd.dx; p.state.z += rd.dz; }
      escape.update();
      missions.update(dt);
      round!.update(dt);
      mark.update(dt);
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
      if (s.mode === 'climb') stamp('h_climb'); // 말썽 도장(src/ui/stamps.ts): 벽·커튼 타기 · 식탁 밑 · 택배 상자
      else if (!p.held) { const hd = hideAt(s.x, s.z, s.ground)?.name; if (hd === 'underTable') stamp('h_table'); else if (hd === 'box') stamp('h_box'); }
      blob.position.set(s.x, s.ground + 0.003, s.z);
      blob.rotation.z = s.yaw + Math.PI / 2;
      const ks = catScale(), k = s.mode === 'air' ? Math.max(0.25, 1 - (s.y - s.ground) * 2 / Math.max(1, ks / 0.4)) : 1;
      blob.scale.setScalar(k * ks);
      const e = envAt(s.x, s.z);
      if (e !== envNow) { envNow = e; applyEnv(p.cat.root, e, 0.85); }
      fx?.shake(dtReal); // 카메라 자리가 정해진 뒤 흔들기
      if (!o.quick && rooms?.studyLoaded && !rooms.studyOpen && rooms.state().studyK === 0) { // 이야기 판 서재 문 여는 때
        storyT += dtReal;
        const SO = RULES.study.open;
        if (kidsDone || g.total >= SO.gauge || storyT >= SO.secs) rooms.setStudyOpen(true);
      }
      if (!o.quick && rooms?.bedLoaded && rooms.studyOpen && !rooms.bedOpen && rooms.state().bedK === 0) { // 이야기 판 안방 문 여는 때(서재가 열린 뒤)
        bedT += dtReal;
        const BO = RULES.bed.open;
        if (studyDone || g.total >= BO.gauge || storyT + bedT >= BO.secs) rooms.setBedOpen(true);
      }
      rooms?.update(dtReal); // 문 · 방마다 그리기(카메라 자리가 다 정해진 뒤)
      batch.update(); // 묶어 그리는 물건 자리·보임
      lod.update(); // 멀리 있는 모양 줄이기 · 구운 방 칸 화면 밖 빼기(맨 끝)
    },
  };
  return api;
}
/** 방석 앞 낮은 원목 상(catHouseWorld TRAY): 둥글린 판 + 짧은 다리 넷, 단색 나무(구운 방 협탁과 같은 결) */
function makeTray(env: THREE.Texture) {
  const T = TRAY, top = 0.028, sx = T.x1 - T.x0, sz = T.z1 - T.z0, g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0xc89a6a, roughness: 0.62 });
  const plate = new THREE.Mesh(new RoundedBoxGeometry(sx, top, sz, 3, 0.01), wood);
  plate.position.y = T.h - top / 2;
  g.add(plate);
  const lh = T.h - top, inset = 0.035;
  for (const [ix, iz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.011, lh, 10), wood);
    leg.position.set(ix * (sx / 2 - inset), lh / 2, iz * (sz / 2 - inset));
    g.add(leg);
  }
  g.position.set((T.x0 + T.x1) / 2, 0, (T.z0 + T.z1) / 2);
  g.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = false; m.receiveShadow = true; } });
  applyEnv(g, env);
  const sh = contactShadow(sx * 1.35, sz * 1.2, 0.4);
  sh.position.set((T.x0 + T.x1) / 2, 0.014, (T.z0 + T.z1) / 2);
  const out = new THREE.Group(); out.add(g, sh);
  return out;
}
export type CatHouse = Awaited<ReturnType<typeof createCatHouse>>;

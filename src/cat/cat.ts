// 고양이: 모델 불러오기 + 동작 섞기 + 살아 있는 느낌 층.
// 모델은 '동작 연결표'(ACTION_MAP)로 연결 → 나중에 다른 모델로 바꿔 끼우기 쉬움.
// 새 모델(cat-adult.glb, tools/blender 로 만듦): 동작 이름이 우리 이름과 같음(idle_stand 만 idle 로 연결).
// 뿌리 이동 없음(제자리). walk/run 은 CLIP_SPEED 만큼 앞으로 움직여야 발이 미끄러지지 않음 → speedOf() 사용.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { createTailSpring, TailSpring } from './tailSpring';
import { createLookAt, LookAt } from './lookAt';
import { fixWhiskers } from './whiskers';

/** 우리 쪽 동작 이름 */
export type CatAction =
  | 'idle' | 'idle_sit' | 'loaf' | 'sleep' | 'lie_side_belly'
  | 'stand_to_sit' | 'sit_to_stand' | 'stand_to_lie' | 'lie_to_stand'
  | 'walk' | 'run' | 'eat' | 'groom' | 'groom_lie' | 'kneading' | 'stretch' | 'yawn' | 'paw_tap'
  | 'roll' | 'pounce' | 'shake_off' | 'headbutt'
  | 'jump_takeoff' | 'jump_air' | 'jump_land' | 'paw_swipe'
  | 'walk_stop_a' | 'walk_stop_b' | 'turn_l' | 'turn_r' | 'climb_curtain' | 'climb_hang';

/** 모델 동작 이름과 같으면 우선, 없으면 이 글자가 들어 있는 것 (앞에 있는 것 우선) */
const ACTION_MAP: Record<CatAction, string[]> = {
  idle: ['idle_stand', 'idle stand', 'idle_a', 'idle'],
  idle_sit: ['idle_sit', 'sit'],
  loaf: ['loaf', 'idle lying', 'lying'],
  sleep: ['sleep', 'lie'],
  lie_side_belly: ['lie_side_belly'],
  stand_to_sit: ['stand_to_sit'],
  sit_to_stand: ['sit_to_stand'],
  stand_to_lie: ['stand_to_lie'],
  lie_to_stand: ['lie_to_stand'],
  walk: ['walk'],
  run: ['run', 'gallop'],
  eat: ['eat', 'idle_eating'],
  groom: ['groom_paw', 'lick', 'groom', 'scratch'],
  groom_lie: ['groom_lie'],
  kneading: ['kneading', 'knead'],
  stretch: ['stretch'],
  yawn: ['yawn'],
  paw_tap: ['paw_tap'],
  roll: ['roll'],
  pounce: ['pounce'],
  shake_off: ['shake_off'],
  headbutt: ['headbutt', 'play', 'attack'],
  // 집고양이 동작(tools/blender/clips_house.py): 점프 3단계 + 앞발로 쳐내기. 높이·궤적은 게임이 정함
  jump_takeoff: ['jump_takeoff'],
  jump_air: ['jump_air'],
  jump_land: ['jump_land'],
  paw_swipe: ['paw_swipe'],
  // 걷다 멈추기(걷기 위상 0·0.5 에서 들어감) · 제자리 90도 돌기. 뿌리를 동작만큼 옮겨야 발이 안 미끄러짐(shared/houseMove.ts)
  walk_stop_a: ['walk_stop_a'],
  walk_stop_b: ['walk_stop_b'],
  turn_l: ['turn_l'],
  turn_r: ['turn_r'],
  // 커튼 오르기(몸은 제자리, 디딘 발이 아래로 미끄러짐 → 게임이 뿌리를 올림) · 매달려 쉼
  climb_curtain: ['climb_curtain'],
  climb_hang: ['climb_hang'],
};

/** 한 번만 하는 동작: 끝나면 이어서 할 동작 (null = 앞서 하던 반복 동작으로 돌아감) */
const ONESHOT: Partial<Record<CatAction, CatAction | null>> = {
  stand_to_sit: 'idle_sit', sit_to_stand: 'idle', stand_to_lie: 'loaf', lie_to_stand: 'idle',
  stretch: 'idle', yawn: null, paw_tap: 'idle', roll: 'lie_side_belly', pounce: 'idle', shake_off: 'idle',
  jump_takeoff: 'jump_air', jump_land: 'idle', paw_swipe: 'idle',
  walk_stop_a: 'idle', walk_stop_b: 'idle', turn_l: 'idle', turn_r: 'idle',
};
/** 한 번 하고 마지막 자세로 멈춰 있는 동작(공중: 체공 시간은 게임이 timeScale 로 맞추고 착지 때 jump_land 로 바꿈) */
const HOLD: CatAction[] = ['jump_air'];

/** 제자리 반복 동작의 '모델 단위' 이동 속도(m/s, 모델 원래 크기 기준). tools/blender/clips_b.py 와 같게 */
const CLIP_SPEED: Partial<Record<CatAction, number>> = { walk: 0.60 / (22 / 30), run: 1.10 / (14 / 30) };

export interface Cat {
  root: THREE.Object3D;
  /** 이 모델로 실제 재생 가능한 동작 */
  available: CatAction[];
  play(action: CatAction, fade?: number): void;
  current(): CatAction;
  setLookTarget(p: THREE.Vector3 | null, engaged?: boolean): void;
  setScale(s: number): void;
  /** 모양 키(breath·chubby·fluffy·thin·eyes_closed, 0~1). 없는 모델이면 무시.
   *  'eyes_closed'(또는 'blink')에 값을 주면 자동 눈 깜빡임 대신 그 값으로 고정, 음수를 주면 자동으로 돌아감 */
  setShape(name: string, v: number): void;
  /** 걷기·달리기를 발 미끄러짐 없이 하려면 고양이가 이 속도(세상 단위/초)로 움직여야 함 */
  speedOf(action: CatAction): number;
  /** 동작을 직접 다룰 때(시험장: 시간·무게를 손으로 정해 앞뒤로 넘겨 보기). 없는 동작이면 undefined. 한 모델짜리(createCat)만 있음 */
  actionOf?(action: CatAction): THREE.AnimationAction | undefined;
  update(dt: number): void;
}

export interface CatOptions { url?: string; length?: number }

export async function createCat(opts: CatOptions = {}): Promise<Cat> {
  const url = opts.url ?? '/models/cat-adult.glb';
  // 모델은 gltfpack(meshopt 압축)으로 줄임 → 해제기 연결 (압축 안 된 옛 모델도 그대로 읽힘)
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const model = gltf.scene;
  const root = new THREE.Group();
  root.name = 'cat';

  const inner = new THREE.Group();
  inner.add(model);
  root.add(inner);

  const bones: THREE.Bone[] = [];
  const morphMeshes: THREE.Mesh[] = [];
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      o.castShadow = true; o.frustumCulled = false;
      if (m.morphTargetDictionary) morphMeshes.push(m);
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat && mat.alphaTest > 0) mat.alphaToCoverage = true; // 수염 가장자리 부드럽게
      if (mat && mat.side === THREE.DoubleSide) mat.side = THREE.FrontSide; // Meshy 기본값이 양면인데 몸은 닫힌 모양이라 앞면만: 수염 지운 자리의 깃 안쪽 뒷면이 볼 위 푸른 조각으로 보이던 것 없앰(뒷면 그리기도 아낌)
    }
    if ((o as THREE.Bone).isBone) bones.push(o as THREE.Bone);
  });
  fixWhiskers(model); // 덩어리 수염 → 가는 수염(whiskers.ts)

  // 동작 연결
  const mixer = new THREE.AnimationMixer(model);
  const clips = gltf.animations;
  const actions = new Map<CatAction, THREE.AnimationAction>();
  const nameOf = (c: THREE.AnimationClip) => shortName(c.name).toLowerCase();
  for (const key of Object.keys(ACTION_MAP) as CatAction[]) {
    const pats = ACTION_MAP[key];
    let clip = clips.find((c) => pats.includes(nameOf(c)) && !used(c));
    for (const pat of pats) { if (clip) break; clip = clips.find((c) => nameOf(c).includes(pat) && !used(c)); }
    if (!clip) continue;
    const a = mixer.clipAction(clip);
    if (key in ONESHOT || HOLD.includes(key)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    actions.set(key, a);
  }
  function used(c: THREE.AnimationClip) { for (const a of actions.values()) if (a.getClip() === c) return true; return false; }

  let cur: CatAction = 'idle';
  let lastLoop: CatAction = 'idle';
  let curAction: THREE.AnimationAction | undefined;
  function play(action: CatAction, fade = 0.45) {
    const next = actions.get(action);
    if (!next) return;
    cur = action;
    if (!(action in ONESHOT)) lastLoop = action;
    if (next === curAction && next.isRunning()) return;
    next.reset().setEffectiveWeight(1).fadeIn(fade).play();
    if (curAction && curAction !== next) curAction.fadeOut(fade);
    curAction = next;
  }
  mixer.addEventListener('finished', (e) => {
    const a = (e as unknown as { action: THREE.AnimationAction }).action;
    if (a !== curAction || !(cur in ONESHOT)) return;
    const then = ONESHOT[cur];
    play(then ?? lastLoop, 0.35);
  });
  play('idle', 0);
  mixer.update(0);

  // 크기 맞추기: 동작이 적용된 자세로 재서 몸길이(가장 긴 수평 길이)를 length로
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const size = box.getSize(new THREE.Vector3());
  const k = (opts.length ?? 9) / Math.max(size.x, size.z);
  inner.scale.setScalar(k);
  inner.position.y = -box.min.y * k;

  // 살아 있는 느낌 층 (뼈 이름으로 찾음)
  const find = (...names: string[]) => bones.find((b) => names.some((n) => b.name.toLowerCase().includes(n)));
  const tailBones = bones.filter((b) => /tail/i.test(b.name) && !/_end$/i.test(b.name));
  const tail: TailSpring | null = tailBones.length ? createTailSpring(tailBones) : null;
  const headBone = bones.find((b) => b.name.toLowerCase() === 'head') ?? find('head');
  const look: LookAt | null = headBone ? createLookAt(headBone, find('neck') ?? null) : null;
  // 숨: 모양 키 'breath' 가 있으면 그걸로, 없으면(옛 모델) 몸통 뼈를 살짝 부풀림
  const breath = morphMeshes.map((m) => [m, m.morphTargetDictionary!['breath']] as const).filter(([, i]) => i !== undefined);
  const body = breath.length ? undefined : find('spine', 'body', 'chest');
  let t = 0;
  // 눈: 동작마다 기본 눈꺼풀(잘 땐 감음, 쉴 땐 반쯤) + 가끔 깜빡임/느린 깜빡임
  const eyeMeshes = morphMeshes.map((m) => [m, m.morphTargetDictionary!['eyes_closed']] as const).filter(([, i]) => i !== undefined);
  const EYE_REST: Partial<Record<CatAction, number>> = { sleep: 1, lie_side_belly: 1, loaf: 0.3, groom_lie: 0.55, kneading: 0.5, idle_sit: 0.1, yawn: 0.9 };
  let eyeOverride: number | null = null;
  // 보정 모양 키: 해당 자세 동작이 섞인 비율만큼 켬(식빵·앉기 때 배-허벅지 구김 펴기)
  const FIX: Record<string, CatAction[]> = { loaf_fix: ['loaf', 'groom_lie'], sit_fix: ['idle_sit', 'groom'], sleep_fix: ['sleep'] }; // sleep_fix 는 왕냥만 있음
  const fixMeshes = Object.keys(FIX).map((k) => [k, morphMeshes.map((m) => [m, m.morphTargetDictionary![k]] as const).filter(([, i]) => i !== undefined)] as const);
  let eye = 0, blinkT = 0, blinkLen = 0, nextBlink = 2 + Math.random() * 3;

  return {
    root,
    available: [...actions.keys()],
    play,
    current: () => cur,
    setLookTarget: (p, engaged = false) => look?.setTarget(p, engaged),
    setScale: (s) => root.scale.setScalar(s),
    setShape(name, v) {
      if (name === 'blink' || name === 'eyes_closed') { eyeOverride = v < 0 ? null : v; name = 'eyes_closed'; }
      for (const m of morphMeshes) {
        const i = m.morphTargetDictionary![name];
        if (i !== undefined) m.morphTargetInfluences![i] = v;
      }
    },
    speedOf: (a) => (CLIP_SPEED[a] ?? 0) * k * root.scale.x,
    actionOf: (a) => actions.get(a),
    update(dt) {
      t += dt;
      look?.begin();
      tail?.begin();
      mixer.update(dt);
      const sleeping = cur === 'sleep' || cur === 'loaf' || cur === 'lie_side_belly';
      const b = Math.sin(t * Math.PI * 2 * (sleeping ? 0.25 : 0.45));
      if (breath.length) {
        const v = 0.5 + 0.5 * b * (sleeping ? 1 : 0.7);
        for (const [m, i] of breath) m.morphTargetInfluences![i] = v;
      } else if (body) {
        const s = b * (sleeping ? 0.035 : 0.02);
        body.scale.set(1 + s, 1 + s * 0.6, 1 + s);
      }
      for (const [k, list] of fixMeshes) {
        if (!list.length) continue;
        let w = 0;
        for (const a of FIX[k]) { const act = actions.get(a); if (act?.isRunning()) w += act.getEffectiveWeight(); }
        for (const [m, i] of list) m.morphTargetInfluences![i] = Math.min(1, w);
      }
      if (eyeMeshes.length) {
        let want = eyeOverride ?? (EYE_REST[cur] ?? 0);
        if (eyeOverride === null && want < 1) {
          nextBlink -= dt;
          if (nextBlink <= 0) { blinkLen = Math.random() < 0.3 ? 0.9 : 0.22; blinkT = blinkLen; nextBlink = 3 + Math.random() * 5; }
          if (blinkT > 0) { blinkT -= dt; const p = 1 - blinkT / blinkLen; want = Math.max(want, Math.sin(Math.PI * Math.min(1, p))); }
        }
        eye += (want - eye) * Math.min(1, dt * (blinkT > 0 ? 25 : 4));
        for (const [m, i] of eyeMeshes) m.morphTargetInfluences![i] = eye;
      }
      look?.update(dt);
      tail?.update(dt);
    },
  };
}

function shortName(n: string) { const p = n.split('|'); return p[p.length - 1]; }

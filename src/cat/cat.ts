// 고양이: 모델 불러오기 + 동작 섞기 + 살아 있는 느낌 층.
// 모델은 '동작 연결표'(ACTION_MAP)로 연결 → 나중에 다른 모델로 바꿔 끼우기 쉬움.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createTailSpring, TailSpring } from './tailSpring';
import { createLookAt, LookAt } from './lookAt';

/** 우리 쪽 동작 이름 (계획.md 4-2) */
export type CatAction = 'idle' | 'walk' | 'run' | 'eat' | 'headbutt' | 'loaf' | 'sleep' | 'groom';

/** 모델 동작 이름 안에 이 글자가 들어 있으면 연결 (앞에 있는 것 우선) */
const ACTION_MAP: Record<CatAction, string[]> = {
  idle: ['idle stand', 'idle_a', 'idle'],
  walk: ['walk'],
  run: ['run', 'gallop'],
  eat: ['eat', 'idle_eating'],
  headbutt: ['headbutt', 'play', 'attack'],
  loaf: ['loaf', 'idle lying', 'lying', 'sit'],
  sleep: ['sleep', 'lie'],
  groom: ['lick', 'groom', 'scratch'],
};

export interface Cat {
  root: THREE.Object3D;
  /** 이 모델로 실제 재생 가능한 동작 */
  available: CatAction[];
  play(action: CatAction, fade?: number): void;
  current(): CatAction;
  setLookTarget(p: THREE.Vector3 | null, engaged?: boolean): void;
  setScale(s: number): void;
  update(dt: number): void;
}

export interface CatOptions { url?: string; length?: number }

export async function createCat(opts: CatOptions = {}): Promise<Cat> {
  const url = opts.url ?? '/models/cat-temp.glb';
  const gltf = await new GLTFLoader().loadAsync(url);
  const model = gltf.scene;
  const root = new THREE.Group();
  root.name = 'cat';

  const inner = new THREE.Group();
  inner.add(model);
  root.add(inner);

  const bones: THREE.Bone[] = [];
  model.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.frustumCulled = false; }
    if ((o as THREE.Bone).isBone) bones.push(o as THREE.Bone);
  });

  // 동작 연결
  const mixer = new THREE.AnimationMixer(model);
  const clips = gltf.animations;
  const actions = new Map<CatAction, THREE.AnimationAction>();
  for (const key of Object.keys(ACTION_MAP) as CatAction[]) {
    for (const pat of ACTION_MAP[key]) {
      const clip = clips.find((c) => shortName(c.name).toLowerCase().includes(pat) && !used(c));
      if (clip) { actions.set(key, mixer.clipAction(clip)); break; }
    }
  }
  function used(c: THREE.AnimationClip) { for (const a of actions.values()) if (a.getClip() === c) return true; return false; }

  let cur: CatAction = 'idle';
  let curAction: THREE.AnimationAction | undefined;
  function play(action: CatAction, fade = 0.45) {
    const next = actions.get(action);
    if (!next) return;
    cur = action;
    if (next === curAction) return;
    next.reset().setEffectiveWeight(1).fadeIn(fade).play();
    if (curAction) curAction.fadeOut(fade);
    curAction = next;
  }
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
  const headBone = find('head');
  const look: LookAt | null = headBone ? createLookAt(headBone, find('neck') ?? null) : null;
  const body = find('spine', 'body', 'chest');
  let t = 0;

  return {
    root,
    available: [...actions.keys()],
    play,
    current: () => cur,
    setLookTarget: (p, engaged = false) => look?.setTarget(p, engaged),
    setScale: (s) => root.scale.setScalar(s),
    update(dt) {
      t += dt;
      look?.begin();
      tail?.begin();
      mixer.update(dt);
      // 숨: 몸통 뼈를 아주 살짝 부풀림 (잘 땐 느리고 깊게)
      if (body) {
        const sleeping = cur === 'sleep' || cur === 'loaf';
        const b = Math.sin(t * Math.PI * 2 * (sleeping ? 0.25 : 0.45)) * (sleeping ? 0.035 : 0.02);
        body.scale.set(1 + b, 1 + b * 0.6, 1 + b);
      }
      look?.update(dt);
      tail?.update(dt);
    },
  };
}

function shortName(n: string) { const p = n.split('|'); return p[p.length - 1]; }

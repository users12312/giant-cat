// 집사(아빠)·시장 상인이 같이 쓰는 '세상과 맞닿는 곳' 모양: HumanWorld(고양이·물건·소리를 알려 줌) · Mood · HumanCfg(어느 장소인가).
// 거실은 cfg 없이(humanNav.SOLIDS·일과·숨을 곳 = 거실), 시장(lab/market/merchants.ts)은 cfg 로 길·눈 가림 상자·일과·숨을 곳·숫자(tune)를 바꿔 넘김.
// humanBrain.ts 가 500줄을 넘지 않게 따로 뺐다(11-26).
import type * as THREE from 'three';
import type { Solid } from '../../shared/houseWorld';
import type { HumanBody } from './humanBody';
import type { Steps, Step, Mover } from './humanSteps';
import type { IconKind } from './humanIcons';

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
  /** (있으면) 고양이 방석 자리: 안아서 여기로 데려가 내려놓음(시장 = 입구 쪽) */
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
  /** (있으면, 시장) 지금 잡아도 되나 — false 면 잡지 않고 쫓아내는 손짓(cfg.shoo, 시장 ×3: 상인 둘이 모여야 안아 듦) */
  canGrab?(): boolean;
  /** (있으면, 시장) 고양이를 보고 쫓기 시작함(다른 상인을 부름) */
  onSpot?(): void;
}

export type Mood = 'routine' | 'hear' | 'investigate' | 'spot' | 'chase' | 'grab' | 'sigh' | 'cleanup' | 'search' | 'peek' | 'giveup' | 'pet' | 'flop' | 'guard' | 'evening' | 'surprise' | 'block' | 'backoff' | 'flee' | 'lookup' | 'chair' | 'stow' | 'escaped' | 'shoo' | 'scene';

/** 장소마다 바뀌는 숫자(없으면 HOUSE_HUMAN 그대로): sight 보는 거리 배수 · hearHalf 소리 반 거리(m) · grab 단계별 잡기 시작 거리 ·
 *  lift·backoff·backStep 큰 고양이 들어 보기·뒷걸음 거리 · under 높은 고양이 밑에서 올려다보는 거리 · pickReach 쭈그릴 때 발 → 고양이 거리 */
export interface Tune { sight: number; hearHalf: number; grab: readonly number[]; lift: number; backoff: number; backStep: number; under: number; pickReach: number }

/** 숨을 곳 하나(찾기 humanHunt.searchSpots): 바닥 사각형 */
export interface HideRect { name: string; x0: number; x1: number; z0: number; z1: number }

/** 길(createNav)·눈 가림 상자 · 일과 · 숨을 곳 · 쫓아내는 손짓 · 숫자. 거실은 비움 */
export interface HumanCfg {
  /** 길 막음 + 눈 가림 상자(없으면 거실 humanNav.SOLIDS) */
  solids?: Solid[];
  /** 길 찾는 바닥 범위·칸·몸 반지름(없으면 거실 · HOUSE_HUMAN.nav) */
  area?: { x0: number; x1: number; z0: number; z1: number; cell: number; radius: number };
  /** 숨을 곳 목록(없으면 거실 catHouseWorld HIDES) */
  hides?: readonly HideRect[];
  /** n 번째 일과(없으면 거실 humanRoutine) */
  routine?(n: number, S: Steps, body: HumanBody, o: { setPhone(v: boolean): void }): Step[];
  /** canGrab() 이 false 일 때: 쫓아내는 손짓 걸음 줄(cat = 고양이 자리, 매 화면 고쳐짐) */
  shoo?(c: { body: HumanBody; S: Steps; m: Mover; cat: THREE.Vector3; icon(k: IconKind, secs?: number): void }): Step[];
  tune?: Partial<Tune>;
}

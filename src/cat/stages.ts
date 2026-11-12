// 성장 단계: 크기에서 '어느 모델 + 모양 키 값'인지 계산하는 순수 함수. (docs/기록/계획-v2.md 12장)
// 단계 크기와 숫자는 shared/growth.ts 에만 둔다.
import { GROWTH, stageOfSize } from '../../shared/growth';
import type { CatAction } from './cat';

/** adult = 청년냥 모델(cat-adult.glb), king = 왕냥 모델(cat-king.glb) */
export type CatModel = 'adult' | 'king';

export const MODEL_URL: Record<CatModel, string> = {
  adult: '/models/cat-adult.glb',
  king: '/models/cat-king.glb',
};

/** 가벼운 모델(약 1.5만 삼각형): 먼저 뜨는 용도·고화질 고양이의 그림자 */
export const LOD_URL: Record<CatModel, string> = {
  adult: '/models/cat-adult-lod1.glb',
  king: '/models/cat-king-lod1.glb',
};

/** 왕냥 단계 인덱스 (12배). 그 위 거대냥·하늘냥도 왕냥 모델 */
export const KING_STAGE = 4;
/** 마지막 '하늘 뚫기' 단계 */
export const SKY_STAGE = GROWTH.stageSizes.length - 1;

/** 단계 번호(GROWTH.stageSizes 순서: 1·1.5·3·6·12·40·150배) → 화면에 보이는 이름. 3배·6배는 둘 다 통통냥 */
export const STAGE_NAMES = ['아기냥', '청년냥', '통통냥', '통통냥', '왕냥', '거대냥', '하늘냥'] as const;
/** 단계 번호 → 이름(범위 밖은 맞춰서) */
export function stageName(stage: number): string {
  return STAGE_NAMES[Math.min(Math.max(0, Math.floor(stage) || 0), STAGE_NAMES.length - 1)];
}

/** 왕냥에서 쓰지 않을 동작 (아직 품질 미달) */
export const KING_BANNED: readonly CatAction[] = ['lie_side_belly', 'groom_lie'];

export interface StageLook {
  model: CatModel;
  /** 청년냥 모양 키 값(0~1). 왕냥일 땐 모두 0 */
  thin: number;
  chubby: number;
  fluffy: number;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };

/**
 * 크기(shownSize)로 모델과 모양 키 값을 계산.
 * minStage: 도달한 최고 단계(growth.stageIndex). 한번 올라간 단계는 크기가 줄어도 안 내려감.
 * - 0~1단계: 청년냥 + thin 1배에서 babyThin → 청년 크기에서 0
 * - 2~3단계: 청년냥 + chubby·fluffy 3배 0 → 6배 1
 * - 4단계: 왕냥
 */
export function lookOfSize(size: number, minStage = 0): StageLook {
  const S = GROWTH.stageSizes;
  const stage = Math.max(stageOfSize(size), minStage);
  if (stage >= KING_STAGE) return { model: 'king', thin: 0, chubby: 0, fluffy: 0 };
  const thin = GROWTH.shape.babyThin * (1 - smooth((size - S[0]) / (S[1] - S[0])));
  const fat = smooth((size - S[2]) / (S[3] - S[2]));
  return { model: 'adult', thin, chubby: fat, fluffy: fat };
}

/** 이 모델에서 해도 되는 동작인가 */
export function isAllowed(model: CatModel, action: CatAction): boolean {
  return model !== 'king' || !KING_BANNED.includes(action);
}

/** 동작 목록에서 이 모델이 쓰지 않을 동작을 뺀다 */
export function allowedActions(model: CatModel, list: readonly CatAction[]): CatAction[] {
  return list.filter((a) => isAllowed(model, a));
}

// 화질 등급: high(PC) · mid(폰) · low(느린 폰). 시작 등급은 기기로 정하고, 느리면 내리기만 한다(올리지 않음).
// three.js 를 쓰지 않는 순수 계산. 렌더러에 적용(setPixelRatio·그림자 판 크기 등)은 부르는 쪽이 onChange 에서 한다.

export type Tier = 'high' | 'mid' | 'low';

export interface Quality {
  readonly tier: Tier;
  /** 렌더러를 만들 때 쓸 값(시작 등급 기준, 도중에 안 바뀜) */
  readonly antialias: boolean;
  readonly shadowMapSize: number; // high 2048 · mid 1024 · low 512
  readonly fullCat: boolean; // low 면 고화질 고양이를 받지 않는다
  /** 지금 픽셀 비율(처음 값). adapt 가 바꾸면 onChange 로 알린다 */
  pixelRatio(): number;
  /** 매 프레임 dt(초)를 넣는다. 느리면 픽셀 비율을 단계적으로 내리고, 그래도 느리면 등급을 한 번 내린다(올리지는 않는다) */
  adapt(dt: number): void;
  onChange(fn: (q: Quality) => void): void;
}

// ── 숫자(rules.ts 는 다른 작업 중이라 여기 모음)
/** 등급별 픽셀 비율 상한 */
const PR_CAP: Record<Tier, number> = { high: 2, mid: 1.5, low: 1 };
/** 등급별 그림자 판 크기 */
const SHADOW: Record<Tier, number> = { high: 2048, mid: 1024, low: 512 };
/** 픽셀 비율 하한(기기 값이 이보다 작으면 기기 값) */
const PR_MIN = 1;
/** 한 번에 내리는 픽셀 비율 */
const PR_STEP = 0.25;
/** 느리다고 보는 평균 프레임 시간(ms, 약 45fps 아래) */
const SLOW_MS = 22;
/** 느린 상태가 이만큼(초) 이어지면 한 단계 내린다 */
const SLOW_SEC = 3;
/** 이보다 긴 프레임(초)은 무시(탭을 숨겼다 돌아온 직후 등) */
const SKIP_DT = 0.25;
/** 내린 뒤 쉬는 시간(초) */
const REST_SEC = 2;
/** 시작 직후 쉬는 시간(초): 셰이더 만들기·모델 받기로 처음 몇 프레임이 느림 */
const START_REST = 2;
/** 지수 평균 비율(프레임마다 새 값을 섞는 양) */
const EMA = 0.05;

const DOWN: Record<Tier, Tier> = { high: 'mid', mid: 'low', low: 'low' };

export function createQuality(opts: { pc: boolean; dpr: number; force?: Tier | null }): Quality {
  const fixed = !!opts.force; // 주소로 고정하면 자동 조절 안 함
  const start: Tier = opts.force ?? (opts.pc ? 'high' : 'mid');
  let tier: Tier = start;
  const dpr = opts.dpr > 0 ? opts.dpr : 1;
  const floor = Math.min(PR_MIN, dpr);
  let pr = Math.min(dpr, PR_CAP[tier]);
  let avg = -1; // 프레임 시간 평균(ms), -1 = 아직 없음
  let slowT = 0, restT = START_REST;
  let dropped = false; // 등급을 이미 내렸나
  const fns: ((q: Quality) => void)[] = [];

  const q: Quality = {
    get tier() { return tier; },
    antialias: start !== 'low', // 폰(mid)도 켬: 고양이 수염이 alphaToCoverage 라 MSAA 가 있어야 부드럽다
    get shadowMapSize() { return SHADOW[tier]; },
    get fullCat() { return tier !== 'low'; },
    pixelRatio: () => pr,
    adapt(dt) {
      if (fixed || !(dt > 0) || dt > SKIP_DT) return;
      if (restT > 0) { restT -= dt; if (restT <= 0) avg = -1; return; } // 쉬고 나면 처음부터 다시 잰다
      const ms = dt * 1000;
      avg = avg < 0 ? ms : avg + (ms - avg) * EMA;
      if (avg <= SLOW_MS) { slowT = 0; return; }
      slowT += dt;
      if (slowT < SLOW_SEC) return;
      slowT = 0;
      if (pr > floor + 1e-6) pr = Math.max(floor, pr - PR_STEP);
      else if (!dropped && tier !== 'low') { dropped = true; tier = DOWN[tier]; pr = Math.min(pr, PR_CAP[tier]); } // 등급은 한 번만
      else return; // 더 내릴 것이 없음
      restT = REST_SEC;
      for (const fn of fns) fn(q);
    },
    onChange(fn) { fns.push(fn); },
  };
  return q;
}

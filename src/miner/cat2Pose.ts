// 새 광부 고양이(cat2) 동작 재료: 용수철(출렁임)과 손동작 자세표(곡괭이질·던지기·낚시). 빠르기·세기 숫자는 rules.cat2Anim.
// 자세 채널(8): 오른팔 앞뒤 · 손목(곡괭이 각도) · 몸 앞 기울기 · 늘어남(+)/찌그러짐(-) · 왼팔 앞뒤 · 몸 비틀기 · 오른팔 벌림 · 왼팔 벌림
// 팔 각도는 어깨에서 아래로 늘어진 팔 기준(음수 = 앞으로 듦). 말랑이(blob.ts)와 같은 약속이라 곡괭이 모양(pickLook.ts)이 그대로 맞는다.

export interface Spring { x: number; v: number }
export const spring = (): Spring => ({ x: 0, v: 0 });
/** 목표로 가되 넘쳤다 돌아오며 멈춤(k 단단함, c 멈춤 힘). 큰 dt 는 둘로 나눠 안 터지게 */
export function stepSpring(s: Spring, target: number, k: number, c: number, dt: number) {
  const n = dt > 0.034 ? 2 : 1, h = dt / n;
  for (let i = 0; i < n; i++) { s.v += (k * (target - s.x) - c * s.v) * h; s.x += s.v * h; }
}

export const ease = (x: number) => x * x * (3 - 2 * x);
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export const CH = 8;
export type Pose = number[];
export type Keys = [number, Pose][];
export const REST_MINER: Pose = [-0.35, 0.25, 0, 0, 0, 0, 0.05, 0];
export const REST_BUTLER: Pose = [0, 0, 0, 0, 0, 0, 0, 0];
export const REST_FISH: Pose = [-1.05, 0.3, 0.06, 0, -0.95, 0.12, -0.08, -0.22]; // 두 손을 앞으로 모아 낚싯대 쥠

/** 곡괭이질: 뒤로 크게 젖히며 키가 늘어남 → 앞으로 꾹 내려치며 찌그러짐(이 순간 타격) → 튕김 */
export const SWING: Keys = [
  [0.45, [-3.0, 2.15, -0.24, 0.12, -2.6, 0.2, 0.12, -0.18]],
  [0.62, [-0.55, 2.45, 0.38, -0.18, -0.5, -0.14, 0, 0]],
  [0.76, [-0.85, 2.0, 0.22, -0.04, -0.7, -0.05, 0, 0]],
];
/** 던지기(조공): 뒤로 젖힘 → 앞으로 휙(이 순간 손을 떠남) → 제자리 */
export const TOSS: Keys = [
  [0.42, [0.95, 0, -0.2, 0.05, 0.4, 0.3, 0.1, 0]],
  [0.58, [-2.4, 0, 0.26, -0.08, -0.3, -0.25, 0, 0]],
  [0.75, [-1.9, 0, 0.12, 0, -0.1, -0.1, 0, 0]],
];

/** 자세표 keys 를 k(0~1) 순간으로: from(시작 자세) → 표 → rest(끝 자세)로 부드럽게 */
export function keyPose(keys: Keys, k: number, from: Pose, rest: Pose, out: Pose) {
  let a = 0, pa = from;
  for (const [kk, p] of keys) {
    if (k <= kk) { const u = ease((k - a) / (kk - a)); for (let i = 0; i < CH; i++) out[i] = pa[i] + (p[i] - pa[i]) * u; return; }
    a = kk; pa = p;
  }
  const u = ease((k - a) / (1 - a));
  for (let i = 0; i < CH; i++) out[i] = pa[i] + (rest[i] - pa[i]) * u;
}

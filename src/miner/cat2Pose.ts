// 새 광부 고양이(cat2) 동작 재료: 용수철(출렁임)과 손동작 자세표(곡괭이질·던지기·낚시). 빠르기·세기 숫자는 rules.cat2Anim.
// 자세 채널(8): 오른팔 앞뒤 · 손목(곡괭이 각도) · 몸 앞 기울기 · 늘어남(+)/찌그러짐(-) · 왼팔 앞뒤 · 몸 비틀기 · 오른팔 벌림 · 왼팔 벌림
// 팔 각도는 어깨에서 아래로 늘어진 팔 기준(음수 = 앞으로 듦). 말랑이(blob.ts)와 같은 약속이라 곡괭이 모양(pickLook.ts)이 그대로 맞는다.

export interface Spring { x: number; v: number }
export const spring = (x = 0): Spring => ({ x, v: 0 });
/** 진동수 hz·감쇠비 z 용수철을 목표로 한 걸음. 암시적 식(Allen Chou)이라 폰에서 프레임이 튀어도 터지지 않는다 */
export function sp(s: Spring, target: number, hz: number, z: number, dt: number) {
  const w = 2 * Math.PI * hz, f = 1 + 2 * dt * z * w, hoo = dt * w * w, hhoo = dt * hoo, inv = 1 / (f + hhoo);
  const x = (f * s.x + dt * s.v + hhoo * target) * inv;
  s.v = (s.v + hoo * (target - s.x)) * inv; s.x = x;
}

export const ease = (x: number) => x * x * (3 - 2 * x);
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const clamp01 = (x: number) => clamp(x, 0, 1);
/** 0~1 구간 [a, b] 안에서 0 → 1 (부드럽게) */
export const band = (x: number, a: number, b: number) => ease(clamp01((x - a) / (b - a)));
/** 끝에서 조금 넘쳤다 돌아오는 0 → 1 */
export const backOut = (x: number, k = 1.7) => { const u = x - 1; return 1 + (k + 1) * u * u * u + k * u * u; };
/** 각도 차(-π ~ π) */
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** dt 마다 목표로 지수 따라가기(반응 시간 tau 초) */
export const follow = (x: number, t: number, tau: number, dt: number) => x + (t - x) * (1 - Math.exp(-dt / Math.max(1e-4, tau)));
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);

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

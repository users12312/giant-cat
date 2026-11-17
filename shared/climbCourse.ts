// 오르기 코스(순수 자료, THREE 없음): 발판·고양이 몸 캡슐을 뼈 기준으로 적는다(설계 docs/오르기-설계.md 2·4장).
// 좌표: 거대 고양이(RULES.climb.catSize 배, 서 있는 자세 idle 0초)를 땅 (0,0,0)에 세웠을 때 m 단위. 고양이는 +z 를 봄, +x = 고양이 왼쪽.
// off = 그 뼈의 쉬는 자리(BONE_REST)에서 얼마나 떨어졌나. 화면은 불러올 때 뼈 변환의 역으로 바꿔 뼈에 붙인다(숨쉬기·몸 털기에 같이 움직임).
// 발판 자리는 lab/climb/climbEdit.ts(?game=climb&edit=1)로 고르고 콘솔 JSON 을 여기에 붙인다. 고친 뒤 tools/climb-sim.ts 로 닿는지 확인.
// 길(나선): 1층 왼 앞발·앞다리 → 2층 왼 어깨·옆구리를 따라 뒤로 → 3층 엉덩이를 올라 등 평원을 앞으로 → 4층 방울 목줄·왼 볼 수염 그네 → 5층 머리 위 → 오른 귀끝.
import { RULES } from './rules';
import type { Hold, Cap } from './climbMove';

export type V3 = readonly [number, number, number];
/** tuft 털 뭉치 · ribbon 리본 · yarn 털실 · bell 방울 · collar 목줄 마디 · whisker 수염 그네(흔들림) · rest 쉬는 발판(깃발) · star 귀끝(도착) */
export type HoldKind = 'tuft' | 'ribbon' | 'yarn' | 'bell' | 'collar' | 'whisker' | 'rest' | 'star';
export interface HoldDef {
  kind: HoldKind; layer: number; bone: string; off: V3; r: number;
  /** 그네: 흔들리는 폭(세상 m, 쉬는 자세 기준 방향)과 시작 위상(0~1) */
  swing?: V3; phase?: number;
}
export interface CapDef { a: readonly [string, V3]; b: readonly [string, V3]; r: number; walk?: boolean; face?: boolean }

const H = (kind: HoldKind, layer: number, bone: string, off: V3, r: number, more: Partial<HoldDef> = {}): HoldDef => ({ kind, layer, bone, off, r, ...more });
const SW = (z: number, phase: number): Partial<HoldDef> => ({ swing: [0, 0, z], phase });

/** 쓰는 뼈의 쉬는 자리(46배 서 있는 자세). 고양이 모델·크기를 바꾸면 다시 잰다(lab/climb/climbEdit.ts 가 콘솔에 찍음) */
export const BONE_REST: Record<string, V3> = {
  spine1: [-0.26, 33.27, -14.88], spine2: [0.18, 33.05, -2.89], chest: [0.63, 33.27, 8.66], neck: [1.3, 35.27, 17.99],
  head: [2.41, 40.6, 26.87], ear_R: [-3.08, 49.71, 32.05], upperarm_L: [6.85, 25.72, 20.21], forearm_L: [6.68, 18.02, 13.1],
  paw_L: [6.4, 4.4, 15.32], forearm_R: [-5.07, 18.09, 13.02], paw_R: [-4.94, 4.4, 15.32], tail1: [-0.04, 34.38, -23.76],
  tail3: [7.77, 28.58, -31.13], thigh_L: [5.96, 28.38, -19.32], shin_L: [6.27, 19.44, -16.51], foot_L: [6.49, 9.28, -21.32],
  shin_R: [-7.47, 19.08, -18.33], foot_R: [-8.04, 9.29, -22.65],
};

/** 고양이 몸(보이지 않는 캡슐 12개, 털 겉면보다 조금 안쪽): 나를 밀어내고 카메라도 밀어냄. walk = 등·머리 꼭대기·앞발 윗면은 설 수 있음 · face = 카메라를 더 멀리 */
export const CAPS: readonly CapDef[] = [
  { a: ['spine1', [0, -2.67, 1.88]], b: ['spine2', [-0.08, -2.65, -3.11]], r: 11, walk: true }, // 등 뒤(엉덩이)
  { a: ['spine2', [0, -4.05, -3.11]], b: ['chest', [0, -4.47, 1.34]], r: 10.3, walk: true }, // 등 앞
  { a: ['chest', [0.27, -5.77, 5.34]], b: ['neck', [-0.1, -3.77, 3.01]], r: 8.5 }, // 가슴
  { a: ['neck', [0, -0.27, 0.01]], b: ['head', [-0.41, -0.1, -2.37]], r: 5.2 }, // 목
  { a: ['head', [-0.91, 3.4, 1.63]], b: ['head', [-0.71, 1.9, 4.63]], r: 9, walk: true, face: true }, // 머리
  { a: ['forearm_L', [0.12, -0.02, 0.5]], b: ['paw_L', [0.1, 1.1, -0.72]], r: 2.9 }, // 왼 앞다리
  { a: ['forearm_R', [0.07, -0.09, 0.58]], b: ['paw_R', [0.04, 1.1, -0.72]], r: 2.9 }, // 오른 앞다리
  { a: ['paw_L', [0, -2.2, 2.08]], b: ['paw_L', [0, -2.2, 3.28]], r: 2.4, walk: true }, // 왼 앞발
  { a: ['paw_R', [0.14, -2.2, 2.08]], b: ['paw_R', [0.14, -2.2, 3.28]], r: 2.4, walk: true }, // 오른 앞발
  { a: ['shin_L', [0.13, -0.44, -0.99]], b: ['foot_L', [0.11, -6.28, 1.32]], r: 3 }, // 왼 뒷다리
  { a: ['shin_R', [0.07, -0.08, 0.03]], b: ['foot_R', [-0.16, -6.29, 2.15]], r: 3 }, // 오른 뒷다리
  { a: ['tail1', [0, 0, 0]], b: ['tail3', [0, 0, 0]], r: 2.6 }, // 꼬리 뿌리
];

/** 발판(오르는 순서). 끝 주석 = 번호 · 쉬는 자세 세상 자리 */
export const HOLDS: readonly HoldDef[] = [
  // 1층 마을: 앞발바닥 → 앞다리 (처음 셋은 크고 가깝게)
  H('yarn', 1, 'paw_L', [3.4, -2.9, 10.18], 2), // 0 [9.8, 1.5, 25.5]
  H('tuft', 1, 'paw_L', [1.2, -1.4, 6.27], 2), // 1 [7.6, 3, 21.59]
  H('tuft', 1, 'forearm_L', [-2.12, -13.42, 5.53], 1.9), // 2 [4.56, 4.6, 18.63]
  H('ribbon', 1, 'forearm_L', [2.14, -11.82, 4.28], 1.7), // 3 [8.82, 6.2, 17.38]
  H('tuft', 1, 'forearm_L', [-1.68, -10.22, 5.09], 1.6), // 4 [5, 7.8, 18.19]
  H('tuft', 1, 'forearm_L', [2.65, -8.62, 3.75], 1.6), // 5 [9.33, 9.4, 16.85]
  H('tuft', 1, 'forearm_L', [-0.68, -7.02, 5.1], 1.5), // 6 [6, 11, 18.19]
  H('rest', 1, 'forearm_L', [4.1, -5.42, 2.75], 2.2), // 7 [10.78, 12.6, 15.84]
  // 2층 지붕: 어깨 옆 → 옆구리를 따라 뒤로
  H('tuft', 2, 'forearm_L', [4.94, -3.82, -1.6], 1.5), // 8 [11.62, 14.2, 11.5]
  H('tuft', 2, 'upperarm_L', [4.21, -9.92, -4.87], 1.4), // 9 [11.05, 15.8, 15.34]
  H('ribbon', 2, 'upperarm_L', [5.37, -8.32, -9.41], 1.4), // 10 [12.21, 17.4, 10.8]
  H('tuft', 2, 'upperarm_L', [5.31, -6.72, -5.61], 1.4), // 11 [12.16, 19, 14.6]
  H('rest', 2, 'chest', [12.1, -12.67, 1.34], 2), // 12 [12.73, 20.6, 10]
  H('tuft', 2, 'spine2', [10.1, -11.25, 8.49], 1.3), // 13 [10.28, 21.8, 5.6]
  H('yarn', 2, 'spine2', [9.76, -10.25, 4.09], 1.3), // 14 [9.95, 22.8, 1.2]
  H('tuft', 2, 'spine2', [10.31, -9.25, -0.51], 1.3), // 15 [10.5, 23.8, -3.4]
  H('ribbon', 2, 'spine1', [13.03, -8.37, 6.88], 1.3), // 16 [12.77, 24.9, -8]
  H('tuft', 2, 'spine1', [13.14, -7.17, 2.48], 1.3), // 17 [12.88, 26.1, -12.4]
  H('tuft', 2, 'thigh_L', [6.4, -1.08, 2.72], 1.3), // 18 [12.36, 27.3, -16.6]
  // 3층 구름: 엉덩이(첫 몸 털기) → 등 평원을 앞으로
  H('rest', 3, 'thigh_L', [4.84, 0.22, -1.65], 2.1), // 19 [10.79, 28.6, -20.97]
  H('tuft', 3, 'thigh_L', [6.11, 1.62, 2.32], 1.25), // 20 [12.07, 30, -17]
  H('tuft', 3, 'thigh_L', [4.26, 3.02, -0.34], 1.2), // 21 [10.21, 31.4, -19.66]
  H('ribbon', 3, 'spine1', [11.62, -0.47, -1.52], 1.2), // 22 [11.36, 32.8, -16.4]
  H('tuft', 3, 'spine1', [9.27, 0.93, -4.22], 1.2), // 23 [9, 34.2, -19.1]
  H('tuft', 3, 'spine1', [10.08, 2.33, -1.12], 1.2), // 24 [9.81, 35.6, -16]
  H('yarn', 3, 'spine1', [7.8, 3.73, -3.87], 1.2), // 25 [7.54, 37, -18.75]
  H('tuft', 3, 'spine1', [8.13, 5.13, -0.52], 1.2), // 26 [7.87, 38.4, -15.4]
  H('tuft', 3, 'spine1', [5.06, 6.54, -2.62], 1.2), // 27 [4.8, 39.81, -17.5]
  H('rest', 3, 'spine1', [2.76, 8.14, 0.88], 2.2), // 28 [2.5, 41.41, -14]
  H('yarn', 3, 'spine2', [0.82, 8.29, -3.11], 1.2), // 29 [1, 41.34, -6]
  H('yarn', 3, 'spine2', [-1.18, 6.75, 4.89], 1.2), // 30 [-1, 39.8, 2]
  H('yarn', 3, 'chest', [0.87, 6.35, -0.16], 1.2), // 31 [1.5, 39.62, 8.5]
  H('tuft', 3, 'chest', [1.37, 6.75, 4.34], 1.2), // 32 [2, 40.02, 13]
  // 4층 하늘: 방울 목줄 → 왼 볼 수염 그네 → 머리 옆
  H('collar', 4, 'neck', [0.21, 6.11, -1.19], 1.4), // 33 [1.5, 41.38, 16.8]
  H('collar', 4, 'neck', [4.51, 6.62, 0.21], 1.3), // 34 [5.8, 41.89, 18.2]
  H('collar', 4, 'neck', [6.71, 6.93, 2.51], 1.3), // 35 [8, 42.2, 20.5]
  H('collar', 4, 'neck', [9.9, 6.33, 5.41], 1.3), // 36 [11.2, 41.6, 23.4]
  H('bell', 4, 'head', [10.73, 2.4, -0.27], 1.2), // 37 [13.14, 43, 26.6]
  H('whisker', 4, 'head', [12.63, 3.8, 3.53], 1.1, SW(1.1, 0)), // 38 [15.03, 44.4, 30.4]
  H('whisker', 4, 'head', [11.68, 5.2, -0.07], 1.1, SW(1.1, 0.25)), // 39 [14.08, 45.8, 26.8]
  H('rest', 4, 'head', [10.43, 6.8, 3.73], 1.8), // 40 [12.84, 47.4, 30.6]
  H('tuft', 4, 'head', [9.39, 8.4, 0.63], 1), // 41 [11.79, 49, 27.5]
  H('tuft', 4, 'head', [7.76, 9.8, 4.13], 1), // 42 [10.16, 50.4, 31]
  H('tuft', 4, 'head', [6.6, 11.09, 0.13], 1), // 43 [9, 51.69, 27]
  // 5층 우주: 머리 위(마지막 몸 털기) → 오른 귀끝
  H('rest', 5, 'head', [2.4, 12.65, 1.63], 2), // 44 [4.8, 53.25, 28.5]
  H('tuft', 5, 'head', [-1.4, 13.8, 3.13], 1), // 45 [1, 54.4, 30]
  H('tuft', 5, 'ear_R', [0.48, 5.89, -0.65], 0.95), // 46 [-2.6, 55.6, 31.4]
  H('tuft', 5, 'ear_R', [-2.22, 7.09, 0.95], 0.9), // 47 [-5.3, 56.8, 33]
  H('star', 5, 'ear_R', [-3.42, 8.89, 2.45], 1), // 48 [-6.5, 58.6, 34.5]
];

/** 처음 서는 곳(앞발 앞 풀밭)과 바라보는 각(atan2(x, z): 고양이 앞발 쪽) */
export const START: V3 = [12.5, 0, 30];
export const START_FACE = Math.atan2(9.8 - 12.5, 25.5 - 30);
export const GOAL = HOLDS.length - 1;
/** 쉬는 발판(깃발) 번호. 떨어지면 마지막으로 밟은 깃발로 */
export const RESTS: readonly number[] = HOLDS.map((h, i) => (h.kind === 'rest' ? i : -1)).filter((i) => i >= 0);
/** 몸 털기 구역(층 경계 쉬는 발판 근처): 마지막으로 밟은 발판 번호가 from~to 사이일 때만.
 * 3층 첫 깃발(엉덩이) ~ 다음 깃발 바로 앞 · 5층 첫 깃발(머리 위) ~ 귀끝 바로 앞 */
export const SHAKE_ZONES: readonly { from: number; to: number }[] = [3, 5].map((L) => {
  const from = HOLDS.findIndex((h) => h.layer === L && h.kind === 'rest');
  const next = HOLDS.findIndex((h, i) => i > from && h.kind === 'rest');
  return { from, to: L === 5 || next < 0 ? GOAL - 1 : next - 1 };
});
/** 층 수 */
export const LAYERS = 5;

/** 쉬는 자세 세상 자리(뼈 쉬는 자리 + off) */
export function restOf(bone: string, off: V3): [number, number, number] {
  const b = BONE_REST[bone];
  return [b[0] + off[0], b[1] + off[1], b[2] + off[2]];
}
/** 그네 발판의 흔들림(세상 m, 시각 t 초). 그네가 아니면 0 */
export function swingAt(d: HoldDef, t: number, out: [number, number, number]) {
  if (!d.swing) { out[0] = out[1] = out[2] = 0; return out; }
  const s = Math.sin((t / RULES.climb.course.swingT + (d.phase ?? 0)) * Math.PI * 2);
  out[0] = d.swing[0] * s; out[1] = d.swing[1] * s; out[2] = d.swing[2] * s;
  return out;
}
/** 시각 t 의 그네 속도(m/초) */
export function swingVel(d: HoldDef, t: number, out: [number, number, number]) {
  if (!d.swing) { out[0] = out[1] = out[2] = 0; return out; }
  const w = (Math.PI * 2) / RULES.climb.course.swingT, c = Math.cos((t / RULES.climb.course.swingT + (d.phase ?? 0)) * Math.PI * 2) * w;
  out[0] = d.swing[0] * c; out[1] = d.swing[1] * c; out[2] = d.swing[2] * c;
  return out;
}

/** 뼈 없는 세상(가상 시험용): 쉬는 자세 + 그네 + 숨쉬기(위아래 breath m, 4초) */
export function restWorld(): { holds: Hold[]; caps: Cap[] } {
  const holds = HOLDS.map((d) => { const p = restOf(d.bone, d.off); return { x: p[0], y: p[1], z: p[2], r: d.r, vx: 0, vy: 0, vz: 0 }; });
  const caps = CAPS.map((c) => {
    const a = restOf(c.a[0], c.a[1]), b = restOf(c.b[0], c.b[1]);
    return { ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2], r: c.r, walk: !!c.walk, vx: 0, vy: 0, vz: 0 };
  });
  return { holds, caps };
}
const _s: [number, number, number] = [0, 0, 0], _v: [number, number, number] = [0, 0, 0];
/** 가상 시험: 시각 t 의 발판 자리·속도(쉬는 자세 + 그네 + 숨 흉내). 화면은 진짜 뼈로 계산한다 */
export function simHolds(holds: Hold[], t: number, breath: number) {
  const bw = (Math.PI * 2) / 4;
  HOLDS.forEach((d, i) => {
    const p = restOf(d.bone, d.off), k = Math.min(1, p[1] / 40); // 높을수록 숨에 더 움직임
    swingAt(d, t, _s); swingVel(d, t, _v);
    const h = holds[i];
    h.x = p[0] + _s[0]; h.y = p[1] + _s[1] + Math.sin(t * bw) * breath * k; h.z = p[2] + _s[2];
    h.vx = _v[0]; h.vy = _v[1] + Math.cos(t * bw) * bw * breath * k; h.vz = _v[2];
  });
}

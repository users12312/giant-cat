// 오르기 코스(순수 자료, THREE 없음): 발판·고양이 몸 캡슐을 뼈 기준으로 적는다(설계 docs/오르기-설계.md 2·4장).
// 좌표: 거대 고양이(RULES.climb.catSize 배, 서 있는 자세 idle 0초)를 땅 (0,0,0)에 세웠을 때 m 단위. 고양이는 +z 를 봄, +x = 고양이 왼쪽.
// off = 그 뼈의 쉬는 자리(BONE_REST)에서 얼마나 떨어졌나. 화면은 불러올 때 뼈 변환의 역으로 바꿔 뼈에 붙인다(숨쉬기·몸 털기에 같이 움직임).
// 발판 자리는 lab/climb/climbEdit.ts(?game=climb&edit=1)로 고르고 콘솔 JSON 을 여기에 붙인다. 고친 뒤 tools/climb-sim.ts 로 닿는지 확인.
// 길(나선): 1층 왼 앞발·앞다리 → 2층 왼 어깨·옆구리를 따라 뒤로 → 3층 엉덩이를 올라 등 평원을 앞으로 → 4층 방울 목줄·왼 볼 수염 그네 → 5층 머리 위 → 오른 귀끝.
import { RULES } from './rules';
import type { Hold, Cap } from './climbMove';

export type V3 = readonly [number, number, number];
/** tuft 털 뭉치 · paw 발바닥 방석 · ribbon 리본 · yarn 털실 · cloud 구름 · bell 방울 · collar 목줄 마디 · whisker 수염 그네(흔들림) ·
 * rest 쉬는 발판(깃발) · star 귀끝(도착) · gift 선물 털실(옆길 끝, 밟으면 털실) */
export type HoldKind = 'tuft' | 'paw' | 'ribbon' | 'yarn' | 'cloud' | 'bell' | 'collar' | 'whisker' | 'rest' | 'star' | 'gift';
export interface HoldDef {
  kind: HoldKind; layer: number; bone: string; off: V3; r: number;
  /** 그네·숨 발판: 흔들리는 폭(세상 m, 쉬는 자세 기준 방향)과 시작 위상(0~1) · 한 번 왕복 시간(없으면 RULES.climb.course.swingT) */
  swing?: V3; phase?: number; period?: number;
  /** 옆길(꼭 안 가도 되는 길): from = 뛰어오는 발판의 id. 옆길 발판은 '어디까지 왔나'에 안 셈 */
  id?: string; from?: string;
}
export interface CapDef { a: readonly [string, V3]; b: readonly [string, V3]; r: number; walk?: boolean; face?: boolean }

const H = (kind: HoldKind, layer: number, bone: string, off: V3, r: number, more: Partial<HoldDef> = {}): HoldDef => ({ kind, layer, bone, off, r, ...more });
const SW = (z: number, phase: number): Partial<HoldDef> => ({ swing: [0, 0, z], phase });
/** 숨 발판(가슴·배 털): 숨쉬기 주기에 맞춰 위아래로 크게 오르내림. phase 를 엇갈려 '낮을 때 뛰기' 타이밍 구간을 만든다 */
const BR = (amp: number, phase: number): Partial<HoldDef> => ({ swing: [0, amp, 0], phase, period: RULES.climb.course.breathT });

/** 쓰는 뼈의 쉬는 자리(46배 서 있는 자세). 고양이 모델·크기를 바꾸면 다시 잰다(lab/climb/climbEdit.ts 가 콘솔에 찍음) */
export const BONE_REST: Record<string, V3> = {
  spine1: [-0.26, 33.27, -14.88], spine2: [0.18, 33.05, -2.89], chest: [0.63, 33.27, 8.66], neck: [1.3, 35.27, 17.99],
  head: [2.41, 40.6, 26.87], ear_R: [-3.08, 49.71, 32.05], upperarm_L: [6.85, 25.72, 20.21], forearm_L: [6.68, 18.02, 13.1],
  paw_L: [6.4, 4.4, 15.32], forearm_R: [-5.07, 18.09, 13.02], paw_R: [-4.94, 4.4, 15.32], tail1: [-0.04, 34.38, -23.76],
  tail2: [3.22, 31.56, -27.83], tail3: [7.77, 28.58, -31.13], tail4: [13.67, 27.82, -35.34], tail5: [18.34, 31.52, -40.55],
  ear_L: [8.49, 49.71, 31.5], thigh_L: [5.96, 28.38, -19.32], shin_L: [6.27, 19.44, -16.51], foot_L: [6.49, 9.28, -21.32],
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

/** 세상 자리 p(쉬는 자세)로 적는 발판: off = p - 뼈 쉬는 자리 */
const HW = (kind: HoldKind, layer: number, bone: string, p: V3, r: number, more: Partial<HoldDef> = {}): HoldDef => {
  const b = BONE_REST[bone];
  return H(kind, layer, bone, [+(p[0] - b[0]).toFixed(2), +(p[1] - b[1]).toFixed(2), +(p[2] - b[2]).toFixed(2)], r, more);
};

/** 발판(본길, 오르는 순서). 세상 자리 = 쉬는 자세 */
export const HOLDS: readonly HoldDef[] = [
  // 1층 마을: 앞발바닥 → 앞다리 (처음 셋은 크고 가깝게)
  HW('paw', 1, 'paw_L', [9.8, 1.5, 25.5], 2),
  HW('paw', 1, 'paw_L', [7.6, 3, 21.59], 2),
  HW('tuft', 1, 'forearm_L', [4.56, 4.6, 18.63], 1.9),
  HW('ribbon', 1, 'forearm_L', [8.82, 6.2, 17.38], 1.7),
  HW('rest', 1, 'forearm_L', [5, 7.8, 18.19], 1.8),
  HW('yarn', 1, 'forearm_L', [9.33, 9.4, 16.85], 1.6),
  HW('tuft', 1, 'forearm_L', [6, 11, 18.19], 1.5),
  HW('rest', 1, 'forearm_L', [10.78, 12.6, 15.84], 2.2),
  // 2층 지붕: 어깨 옆 → 숨 발판(가슴 옆, 숨에 맞춰 크게 오르내림: 낮을 때 뛰기) → 옆구리를 따라 뒤로
  HW('tuft', 2, 'forearm_L', [11.62, 14.2, 11.5], 1.5),
  HW('tuft', 2, 'upperarm_L', [11.05, 15.8, 15.34], 1.4),
  HW('ribbon', 2, 'upperarm_L', [12.21, 17.4, 10.8], 1.4),
  HW('tuft', 2, 'upperarm_L', [12.16, 19, 14.6], 1.4),
  HW('rest', 2, 'chest', [12.73, 20.6, 10], 2),
  HW('tuft', 2, 'chest', [11.2, 21.4, 6.5], 1.3, BR(1.0, 0)),
  HW('tuft', 2, 'spine2', [13.2, 21.9, 3.2], 1.3, BR(1.0, 0.5)),
  HW('tuft', 2, 'spine2', [10.9, 22.5, 0.1], 1.3, BR(1.0, 0)),
  HW('tuft', 2, 'spine2', [13, 23.1, -3], 1.3, BR(1.0, 0.5)),
  HW('tuft', 2, 'spine2', [10.8, 23.8, -5.7], 1.3, BR(1.0, 0)),
  HW('ribbon', 2, 'spine1', [12.77, 24.9, -8.9], 1.3),
  HW('yarn', 2, 'spine1', [12.88, 26.1, -12.6], 1.3),
  HW('tuft', 2, 'thigh_L', [12.36, 27.3, -16.6], 1.3),
  // 3층 구름: 엉덩이(첫 몸 털기) → 엉덩이 위 → 흔들리는 꼬리 뿌리(깃발) → 등 평원(구름)을 앞으로
  HW('rest', 3, 'thigh_L', [10.79, 28.6, -20.97], 2.1),
  HW('tuft', 3, 'thigh_L', [12.07, 30, -17], 1.25),
  HW('tuft', 3, 'thigh_L', [10.21, 31.4, -19.66], 1.2),
  HW('ribbon', 3, 'spine1', [11.36, 32.8, -16.4], 1.2),
  HW('tuft', 3, 'spine1', [9, 34.2, -19.1], 1.2),
  HW('rest', 3, 'spine1', [7.5, 35.8, -22], 1.7),
  HW('ribbon', 3, 'tail2', [4.4, 36.8, -26.8], 1.45, { id: 'tail2' }),
  HW('tuft', 3, 'tail1', [1.2, 38.3, -25.6], 1.2),
  HW('rest', 3, 'tail1', [-0.4, 40.4, -23.4], 1.9),
  HW('tuft', 3, 'spine1', [1.2, 42.1, -18.8], 1.2),
  HW('cloud', 3, 'spine1', [2.5, 41.41, -14], 1.5),
  HW('cloud', 3, 'spine2', [3.4, 42.3, -9.8], 1.2),
  HW('cloud', 3, 'spine2', [1, 41.34, -6], 1.3),
  HW('cloud', 3, 'spine2', [-1, 39.8, 2], 1.3),
  HW('cloud', 3, 'chest', [1.5, 39.62, 8.5], 1.3),
  HW('tuft', 3, 'chest', [2, 40.02, 13], 1.2),
  // 4층 하늘: 방울 목줄 → 방울 → 왼 볼 수염 그네 셋 → 머리 옆
  HW('collar', 4, 'neck', [1.5, 41.38, 16.8], 1.4),
  HW('collar', 4, 'neck', [5.8, 41.89, 18.2], 1.3),
  HW('collar', 4, 'neck', [8, 42.2, 20.5], 1.3),
  HW('collar', 4, 'neck', [11.2, 41.6, 23.4], 1.3, { id: 'col4' }),
  HW('bell', 4, 'head', [13.14, 43, 26.6], 1.2),
  HW('whisker', 4, 'head', [15.03, 44.4, 30.4], 1.1, SW(1.1, 0)),
  HW('whisker', 4, 'head', [14.08, 45.8, 26.8], 1.1, SW(1.1, 0.25)),
  HW('whisker', 4, 'head', [15.4, 47.0, 30.2], 1.0, SW(1.2, 0.5)),
  HW('rest', 4, 'head', [12.84, 48.2, 30.6], 1.8),
  HW('tuft', 4, 'head', [11.79, 49.6, 27.5], 1),
  HW('tuft', 4, 'head', [10.16, 50.9, 31], 1),
  HW('bell', 4, 'head', [9, 52.1, 27.2], 1),
  // 5층 우주: 머리 위(마지막 몸 털기) → 왼 귀 → 머리 위를 건너 → 오른 귀끝
  HW('rest', 5, 'head', [4.8, 53.25, 28.5], 2),
  HW('tuft', 5, 'ear_L', [7.4, 54.6, 31.6], 1),
  HW('tuft', 5, 'ear_L', [9.2, 55.9, 33.4], 0.95),
  HW('ribbon', 5, 'head', [6, 56.6, 34.4], 1),
  HW('tuft', 5, 'head', [2.4, 56.2, 33.6], 1),
  HW('tuft', 5, 'head', [0.6, 55.4, 30.4], 1),
  HW('bell', 5, 'head', [-1.6, 54.6, 27.8], 0.95),
  HW('tuft', 5, 'ear_R', [-3.4, 56.0, 30.6], 0.95),
  HW('tuft', 5, 'ear_R', [-5.3, 57.4, 33], 0.9),
  HW('star', 5, 'ear_R', [-6.5, 59.2, 34.5], 1),
];
/** 옆길: 꼬리 끝까지(꼬리가 흔들릴수록 끝이 많이·빨리 움직임) → 꼬리 끝 선물 털실. 떨어지면 꼬리 뿌리 깃발로 */
const TAIL_SIDE: readonly HoldDef[] = [
  HW('tuft', 3, 'tail2', [5.8, 34.6, -29.7], 1.15, { from: 'tail2', id: 's1' }),
  HW('tuft', 3, 'tail3', [8.2, 32.4, -31.4], 1.15, { from: 's1', id: 's2' }),
  HW('tuft', 3, 'tail3', [11.2, 31.4, -33.6], 1.15, { from: 's2', id: 's3' }),
  HW('ribbon', 3, 'tail4', [14, 31.7, -35.8], 1.15, { from: 's3', id: 's4' }),
  HW('tuft', 3, 'tail4', [15.9, 33.4, -38.1], 1.1, { from: 's4', id: 's5' }),
  HW('gift', 3, 'tail5', [17.6, 35.4, -40.4], 1.2, { from: 's5', id: 'gift' }),
];

/** 배달 길(docs/배달-설계.md): 목줄 끝에서 왼 볼 아래를 따라 내려가 고양이 입 앞(턱 밑 발판 'mouth')까지. 처음은 깃발(떨어지면 여기로).
 * 한 칸에 2.3m 이하로 내려감(떨어짐 판정: 마지막에 선 곳보다 fallBelow 넘게 아래). 가슴 뼈에 붙임(하품·먹기로 머리가 움직여도 발판은 그대로) */
const MOUTH_SIDE: readonly HoldDef[] = [
  HW('rest', 4, 'chest', [13.6, 39.4, 27.2], 1.7, { from: 'col4', id: 'm1' }),
  HW('tuft', 4, 'chest', [11.6, 37.1, 32.4], 1.3, { from: 'm1', id: 'm2' }),
  HW('ribbon', 4, 'chest', [10.8, 34.8, 36], 1.3, { from: 'm2', id: 'm3' }),
  HW('paw', 4, 'chest', [4.6, 32.6, 38.6], 2, { from: 'm3', id: 'mouth' }),
];

/** 처음 서는 곳(앞발 앞 풀밭 돌길 마당, 거대 고양이가 한눈에 보이게 조금 떨어짐)과 바라보는 각(atan2(x, z): 고양이 앞발 쪽) */
export const START: V3 = [16, 0, 45];
export const START_FACE = Math.atan2(9.8 - START[0], 25.5 - START[2]);
/** 옆길 발판(본길 뒤에 붙임): 꼬리 옆길(끝의 gift 를 밟으면 털실) + 배달 길(입 앞까지). 떨어지면 마지막 깃발로 */
export const SIDE: readonly HoldDef[] = [...TAIL_SIDE, ...MOUTH_SIDE];
/** 본길 발판 수 · 귀끝 번호(본길 마지막) */
export const MAIN_N = HOLDS.length;
export const GOAL = MAIN_N - 1;
/** 본길 + 옆길(번호 = 본길 뒤로 이어짐). 화면·조종·시험은 이 목록을 쓴다 */
export const ALL: readonly HoldDef[] = [...HOLDS, ...SIDE];
/** 배달 목표: 고양이 입 앞(턱 밑) 발판 번호 · 배달 길 발판 번호들(목줄 끝 다음부터 입 앞까지) */
export const MOUTH = ALL.findIndex((h) => h.id === 'mouth');
export const MOUTH_PATH: readonly number[] = MOUTH_SIDE.map((d) => ALL.indexOf(d));
/** 배달 길이 갈라지는 본길 발판(목줄 끝) */
export const MOUTH_FROM = ALL.findIndex((h) => h.id === 'col4');
/** 옆길 발판인가 */
export const isSide = (i: number) => i >= MAIN_N;
/** 발판 i 로 뛰어오는 발판 번호(본길 = i - 1, 옆길 = from 의 번호, -1 = 시작 풀밭) */
export function fromOf(i: number): number {
  const d = ALL[i];
  if (!d.from) return i - 1;
  const j = ALL.findIndex((h) => h.id === d.from);
  if (j < 0) throw new Error('옆길 from 없음 ' + d.from);
  return j;
}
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
  const s = Math.sin((t / (d.period ?? RULES.climb.course.swingT) + (d.phase ?? 0)) * Math.PI * 2);
  out[0] = d.swing[0] * s; out[1] = d.swing[1] * s; out[2] = d.swing[2] * s;
  return out;
}
/** 시각 t 의 그네 속도(m/초) */
export function swingVel(d: HoldDef, t: number, out: [number, number, number]) {
  if (!d.swing) { out[0] = out[1] = out[2] = 0; return out; }
  const T = d.period ?? RULES.climb.course.swingT, w = (Math.PI * 2) / T, c = Math.cos((t / T + (d.phase ?? 0)) * Math.PI * 2) * w;
  out[0] = d.swing[0] * c; out[1] = d.swing[1] * c; out[2] = d.swing[2] * c;
  return out;
}

/** 꼬리 흔들기: 꼬리 뿌리(tail1) 둘레로 세로축 회전 각(라디안). 화면은 꼬리 뼈를 이 각만큼 돌리고(climbCat), 시험은 꼬리 뼈 발판을 같은 각만큼 돌린다 */
export const tailAngle = (t: number) => RULES.climb.course.tailAmp * Math.sin((t / RULES.climb.course.tailT) * Math.PI * 2);
const tailRate = (t: number) => RULES.climb.course.tailAmp * Math.cos((t / RULES.climb.course.tailT) * Math.PI * 2) * (Math.PI * 2) / RULES.climb.course.tailT;
export const isTail = (bone: string) => bone.startsWith('tail');
/** 쉬는 자리 p 를 꼬리 뿌리 둘레로 각 a 만큼 돌림(세로축) */
function tailTurn(p: [number, number, number], a: number) {
  const o = BONE_REST.tail1, dx = p[0] - o[0], dz = p[2] - o[2], c = Math.cos(a), s = Math.sin(a);
  p[0] = o[0] + dx * c + dz * s; p[2] = o[2] - dx * s + dz * c;
  return p;
}

/** 뼈 없는 세상(가상 시험용): 쉬는 자세 + 그네 + 숨쉬기(위아래 breath m, 4초) */
export function restWorld(): { holds: Hold[]; caps: Cap[] } {
  const holds = ALL.map((d) => { const p = restOf(d.bone, d.off); return { x: p[0], y: p[1], z: p[2], r: d.r, vx: 0, vy: 0, vz: 0 }; });
  const caps = CAPS.map((c) => {
    const a = restOf(c.a[0], c.a[1]), b = restOf(c.b[0], c.b[1]);
    return { ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2], r: c.r, walk: !!c.walk, vx: 0, vy: 0, vz: 0 };
  });
  return { holds, caps };
}
const _s: [number, number, number] = [0, 0, 0], _v: [number, number, number] = [0, 0, 0];
/** 가상 시험: 시각 t 의 발판 자리·속도(쉬는 자세 + 그네 + 숨 흉내). 화면은 진짜 뼈로 계산한다 */
export function simHolds(holds: Hold[], t: number, breath: number) {
  const bw = (Math.PI * 2) / RULES.climb.course.breathT;
  ALL.forEach((d, i) => {
    const p = restOf(d.bone, d.off), k = Math.min(1, p[1] / 40); // 높을수록 숨에 더 움직임
    swingAt(d, t, _s); swingVel(d, t, _v);
    let tvx = 0, tvz = 0;
    if (isTail(d.bone)) { // 꼬리: 뿌리 둘레 회전 + 그 속도(ω × r)
      const o = BONE_REST.tail1; tailTurn(p, tailAngle(t));
      const w = tailRate(t); tvx = w * (p[2] - o[2]); tvz = -w * (p[0] - o[0]);
    }
    const h = holds[i];
    h.x = p[0] + _s[0]; h.y = p[1] + _s[1] + Math.sin(t * bw) * breath * k; h.z = p[2] + _s[2];
    h.vx = _v[0] + tvx; h.vy = _v[1] + Math.cos(t * bw) * bw * breath * k; h.vz = _v[2] + tvz;
  });
}
/** 가상 시험: 꼬리 캡슐도 같은 각으로 돌림(쉬는 자리 caps0 기준) */
export function simCaps(caps: Cap[], caps0: readonly Cap[], t: number) {
  const a = tailAngle(t), q: [number, number, number] = [0, 0, 0];
  CAPS.forEach((c, i) => {
    if (!isTail(c.a[0]) && !isTail(c.b[0])) return;
    const c0 = caps0[i], C = caps[i];
    if (isTail(c.a[0])) { q[0] = c0.ax; q[1] = c0.ay; q[2] = c0.az; tailTurn(q, a); C.ax = q[0]; C.az = q[2]; }
    if (isTail(c.b[0])) { q[0] = c0.bx; q[1] = c0.by; q[2] = c0.bz; tailTurn(q, a); C.bx = q[0]; C.bz = q[2]; }
  });
}

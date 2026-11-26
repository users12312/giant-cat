// 집고양이 크기 배율 적용: RULES.house 를 고양이 배율 k 에 맞춰 바꾼 '쓰는 값' HR(같은 모양, 제자리에서 고쳐 씀 → 판 도중 바꿔도 모두가 새 값을 읽음).
// 조작·점프·앞발·카메라·물리·점검은 모두 RULES.house 대신 HR 을 읽는다(숫자를 모듈 맨 위에 복사해 두지 말 것: 커질 때 안 바뀜).
//   몸 크기 값(모델 단위·캡슐·턱·가장자리·점프 여유·앞발 거리) = 원래 × k
//   속도·가속·도는 빠르기·뜨는 높이·카메라·점프 닿는 곳 = RULES.houseSize.stages 표를 배율의 로그로 사이 값(0.4 아래는 1단계 값 × k/0.4)
//   점프·앞발·돌기 동작 빠르기 = × quick(1/√k, 작은 몸은 재빠름)
// 처음 배율: 주소 ?scale= 또는 ?stage=0~3, 없으면 RULES.houseSize.scale. 판 도중: setCatScale(k) (lab/house/catGrow.ts 가 커질 때 부름)
import { RULES } from './rules';
import type { SizeStage } from './rules/houseSize';

type W<T> = T extends number ? number : T extends string ? string : T extends readonly (infer U)[] ? W<U>[] : T extends object ? { -readonly [K in keyof T]: W<T[K]> } : T;
type DeepMutable<T> = W<T>;
const BASE = RULES.house, S = RULES.houseSize;
let ST: readonly SizeStage[] = S.stages, KMAX = 3.2, WALL = true; // 단계 표(거실 기본 · 시장은 useStages 로 바꿈) · 벽 타기 되나

type Extra = { cam: { fov: number; fovTall: number; near: number; tallDist: number; tallHeight: number; wide: number }; jump: { rate: number }; air: { jump: number; fwd: number; leap: number; climb: number; accel: number; runFrom: number; hard: number; walk: number } };
export const HR = JSON.parse(JSON.stringify(BASE)) as DeepMutable<typeof BASE> & Extra;
HR.air = { jump: 0, fwd: 0, leap: 0, climb: 0, accel: 0, runFrom: 0, hard: 0, walk: 0 };
let k = 1;
export const catScale = () => k;
/** 작은 몸 동작 빠르기 배수 */
export const quick = () => Math.min(S.quick[1], Math.max(S.quick[0], 1 / Math.sqrt(k)));
/** 배율 k 의 크기 단계(0~3): 그 단계 배율 이상이면 그 단계 */
/** 지금 쓰는 단계 표 */
export const stages = () => ST;
/** 단계 표 바꾸기(시장 lab/market: 어른 한 칸) · kmax = 배율 상한 · wall = 벽 타기(시장은 끔: 높이 길은 점프로만). 부른 뒤 setCatScale 로 처음 크기를 다시 정함 */
export function useStages(st: readonly SizeStage[], kmax = 3.2, wall = true) { ST = st; KMAX = kmax; WALL = wall; }
/** 지금 장소에서 벽·가구 옆면에 붙어 오를 수 있나(거실 = 됨 · 시장 = 안 됨) */
export const wallClimb = () => WALL;
export const stageOf = (v: number) => { let i = 0; for (let n = 0; n < ST.length; n++) if (v >= ST[n].scale - 1e-3) i = n; return i; };

/** 단계 표에서 배율 v 의 값(로그로 사이 값). 0.4 아래는 1단계 값(작은 쪽은 lin(k/0.4) 를 곱함) */
function table(v: number) {
  const t0 = ST[0], tl = ST[ST.length - 1];
  if (v <= t0.scale) return { a: t0, b: t0, u: 0, lin: v / t0.scale };
  if (v >= tl.scale) return { a: tl, b: tl, u: 0, lin: 1 };
  let i = 0; while (i < ST.length - 2 && v > ST[i + 1].scale) i++;
  const a = ST[i], b = ST[i + 1];
  return { a, b, u: Math.log(v / a.scale) / Math.log(b.scale / a.scale), lin: 1 };
}
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

export function setCatScale(v: number) {
  k = Math.min(KMAX, Math.max(0.2, v || 1));
  const b = BASE, m = HR.move, j = HR.jump, p = HR.paw, c = HR.cam, q = quick();
  const { a, b: n, u, lin } = table(k);
  const f = (key: 'walk' | 'run' | 'acc' | 'turn' | 'jump' | 'fwd' | 'climb' | 'maxUp' | 'reach') => mix(a[key], n[key], u);
  const sp = f('run') * lin / S.stages[0].run; // 1단계 뛰기 대비 빠르기(공중 조작·웅크림 없는 속도에 씀)
  HR.unit = b.unit * k;
  m.radius = b.move.radius * k; m.half = b.move.half * k; m.height = b.move.height * k; m.edge = b.move.edge * k;
  m.stepUp = m.height / 3; // 몸높이 1/3 이하 턱(책·쿠션 가장자리·러그·방석)은 저절로 넘어감
  m.walk = f('walk') * lin; m.run = f('run') * lin;
  const acc = f('acc') * lin;
  m.accel = S.accel * acc; m.runAccel = S.runAccel * acc; m.decel = S.decel * acc;
  m.turnWalk = b.move.turnWalk * f('turn'); m.turnRun = b.move.turnRun * f('turn');
  m.turnRate = b.move.turnRate * q;
  for (const key of ['minUp', 'inset', 'downEdge', 'downOut', 'edgeLead', 'hop', 'hopFwd'] as const) j[key] = b.jump[key] * k;
  // 꼭대기 여유(clear·downClear)는 그대로: 작은 몸이 제 키의 몇 배를 만화처럼 높이 뜀(가장자리에 발이 안 걸림)
  j.maxUp = f('maxUp'); j.reach = f('reach');
  j.rate = q;
  p.reach = [b.paw.reach[0] * k, b.paw.reach[1] * k]; p.height = b.paw.height * k; p.maxIk = b.paw.maxIk * k;
  p.push = b.paw.push * Math.sqrt(k); p.up = b.paw.up * Math.sqrt(k); p.rate = b.paw.rate * q;
  HR.air.jump = f('jump') * lin; HR.air.fwd = f('fwd') * lin; HR.air.leap = S.air.leap * sp; HR.air.climb = f('climb') * lin; HR.air.accel = S.air.accel * sp; HR.air.runFrom = S.air.runFrom * sp;
  HR.air.walk = mix(a.glide ?? a.walk, n.glide ?? n.walk, u) * lin; // Shift 없이 공중에서 낼 수 있는 수평 빠르기(걷기를 늦춰도 점프 거리는 그대로)
  HR.air.hard = S.air.hard * Math.sqrt(Math.max(1, k / S.at)); // 큰 몸은 조리대 높이에서 내려와도 웅크리지 않게
  const ca = a.cam, cb = n.cam, cu = (key: keyof typeof ca) => mix(ca[key], cb[key], u);
  c.dist = cu('dist') * lin; c.min = cu('min') * lin; c.max = cu('max') * lin; c.height = cu('height') * lin; c.pad = cu('pad') * lin;
  c.pitch = cu('pitch'); c.fov = cu('fov'); c.fovTall = cu('fovTall'); c.near = cu('near') * lin; c.tallDist = cu('tallDist'); c.tallHeight = cu('tallHeight'); c.wide = cu('wide');
}

export type { SizeStage };
const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
const fromUrl = q?.get('scale'), stageUrl = q?.get('stage');
setCatScale(fromUrl ? Number(fromUrl) : stageUrl ? ST[Math.min(ST.length - 1, Math.max(0, Number(stageUrl) | 0))].scale : S.scale);

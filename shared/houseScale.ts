// 집고양이 크기 배율 적용: RULES.house 를 고양이 배율 k 에 맞춰 바꾼 '쓰는 값' HR(같은 모양, 제자리에서 고쳐 씀).
// 조작·점프·앞발·카메라·물리·점검은 모두 RULES.house 대신 HR 을 읽는다. 배율은 처음에 한 번(주소 ?scale= 또는 RULES.houseSize.scale).
//   몸 크기 값(모델 단위·캡슐·턱·가장자리·점프 여유·앞발 거리) = 원래 × k
//   속도·가속·카메라 = RULES.houseSize 값 × (k / at)   (k ≥ 0.9 면 RULES.house 값 그대로)
//   점프·앞발·돌기 동작 빠르기 = × quick(1/√k, 작은 몸은 재빠름). 가구 높이 관련(최대 높이·닿는 거리)은 그대로 = 만화처럼 높이 뜀
import { RULES } from './rules';

type W<T> = T extends number ? number : T extends string ? string : T extends readonly (infer U)[] ? W<U>[] : T extends object ? { -readonly [K in keyof T]: W<T[K]> } : T;
type DeepMutable<T> = W<T>;
const BASE = RULES.house, S = RULES.houseSize;

export const HR = JSON.parse(JSON.stringify(BASE)) as DeepMutable<typeof BASE> & { cam: { fov: number; fovTall: number; near: number; tallDist: number; tallHeight: number }; jump: { rate: number } };
let k = 1;
export const catScale = () => k;
/** 작은 몸 동작 빠르기 배수 */
export const quick = () => Math.min(2, 1 / Math.sqrt(k));

export function setCatScale(v: number) {
  k = Math.min(1.2, Math.max(0.2, v || 1));
  const b = BASE, m = HR.move, j = HR.jump, p = HR.paw, c = HR.cam, q = quick(), small = k < 0.9, r = k / S.at;
  HR.unit = b.unit * k;
  m.radius = b.move.radius * k; m.half = b.move.half * k; m.height = b.move.height * k; m.stepUp = b.move.stepUp * k; m.edge = b.move.edge * k;
  m.walk = small ? S.walk * r : b.move.walk; m.run = small ? S.run * r : b.move.run;
  m.accel = small ? S.accel * r : b.move.accel; m.runAccel = small ? S.runAccel * r : b.move.runAccel; m.decel = small ? S.decel * r : b.move.decel;
  m.turnWalk = b.move.turnWalk * (small ? S.turn : 1); m.turnRun = b.move.turnRun * (small ? S.turn : 1);
  m.turnRate = b.move.turnRate * q;
  m.stepUp = m.height / 3; // 몸높이 1/3 이하 턱(책·쿠션 가장자리·러그·방석)은 저절로 넘어감
  for (const key of ['minUp', 'inset', 'downEdge', 'downOut', 'edgeLead', 'hop', 'hopFwd'] as const) j[key] = b.jump[key] * k;
  // 꼭대기 여유(clear·downClear)는 그대로: 작은 몸이 제 키의 몇 배를 만화처럼 높이 뜀(가장자리에 발이 안 걸림)
  j.rate = q;
  p.reach = [b.paw.reach[0] * k, b.paw.reach[1] * k]; p.height = b.paw.height * k; p.maxIk = b.paw.maxIk * k;
  p.push = b.paw.push * Math.sqrt(k); p.up = b.paw.up * Math.sqrt(k); p.rate = b.paw.rate * q;
  if (small) {
    c.dist = S.cam.dist * r; c.min = S.cam.min * r; c.max = S.cam.max * r; c.height = S.cam.height * r; c.pitch = S.cam.pitch; c.pad = S.cam.pad * r;
    c.fov = S.cam.fov; c.fovTall = S.cam.fovTall; c.near = S.cam.near; c.tallDist = S.cam.tallDist; c.tallHeight = S.cam.tallHeight;
  } else {
    Object.assign(c, JSON.parse(JSON.stringify(b.cam)), { fov: 50, fovTall: 64, near: 0.03, tallDist: 1, tallHeight: 1 });
  }
}

const fromUrl = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('scale') : null;
setCatScale(fromUrl ? Number(fromUrl) : S.scale);

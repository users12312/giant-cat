// 오르기 가상 시험(화면 없음): 로봇이 게임과 같은 조종 식(shared/climbMove.ts)으로 발판 i → i+1 을 하나씩 뛰어 보며 모두 닿는지 본다.
// 뛰는 자리(점프 거리)·누르는 시간을 여러 가지로 해 보고, 된 가짓수 = 봐주는 정도(적으면 빡빡). 숨쉬기(위아래 ±breath m)와 그네도 위상을 바꿔 가며.
// 마지막에 처음부터 귀끝까지 이어서 한 번 오르기(가장 잘 된 방법으로) → 걸린 시간.
// 사용(저장소 맨 위 폴더에서): npx esbuild tools/climb-sim.ts --bundle --platform=node --format=esm --outfile=<임시>/climb-sim.mjs && node <임시>/climb-sim.mjs [숨 m=0.4]
// 간식 배달: 세 가지로 돌린다 — 간식 0개 · 기본 간식 5개(무게 = 점프 낮아짐) · 5개 + 고양이 통통함 최대(발판·몸 캡슐이 밀려남, shared/climbFat.ts).
// 실패한 발판이 하나라도 있으면 끝 코드 1. 인자: [숨 m=0.4] [all|0|5|fat]
import { RULES } from '../shared/rules';
import { newMover, stepMover, FLOOR, NONE, CAP0, jumpSpeed, type Mover, type ClimbWorld, type MoveInput } from '../shared/climbMove';
import { ALL as HOLDS, START, restWorld, simHolds, simCaps, GOAL, fromOf, isSide } from '../shared/climbCourse';
import { loadOf, type SnackKind } from '../shared/climbSnack';
import { FAT_HOLD, FAT_CAP } from '../shared/climbFat';

const M = RULES.climb.move, DT = 1 / M.hz;
const breath = Number(process.argv[2] ?? 0.4);
const only = process.argv[3] ?? 'all';
const base = restWorld();
const world: ClimbWorld = { holds: base.holds.map((h) => ({ ...h })), caps: base.caps.map((c) => ({ ...c })), floorY: 0 };
let LOAD = 0, FAT = 0;
const sim = (t: number, br: number) => {
  simHolds(world.holds, t, br); simCaps(world.caps, base.caps, t);
  if (FAT > 0) {
    world.holds.forEach((h, i) => { const f = FAT_HOLD[i]; h.x += f[0] * FAT; h.y += f[1] * FAT; h.z += f[2] * FAT; });
    world.caps.forEach((c, i) => { c.r = base.caps[i].r + FAT_CAP[i] * FAT; });
  } else world.caps.forEach((c, i) => { c.r = base.caps[i].r; });
};
if (FAT_HOLD.length !== HOLDS.length || FAT_CAP.length !== base.caps.length) { console.log('통통함 표(shared/climbFat.ts)가 코스와 안 맞음 — 다시 재기'); process.exit(1); }

interface Plan { jumpAt: number; press: number } // 목표 가장자리까지 jumpAt m 남았을 때 뜀 · 누르는 시간(초, 99 = 끝까지)
const PLANS: Plan[] = [];
for (let j = -0.5; j <= 5.01; j += 0.25) for (const p of [0.06, 0.12, 0.2, 0.3, 99]) PLANS.push({ jumpAt: j, press: p });

/** 발판 from(또는 바닥 시작)에 서서 to 로 가 보기. 시각 t0 부터. 성공하면 걸린 초, 아니면 -1 */
function attempt(from: number, to: number, plan: Plan, t0: number, br = breath): number {
  let t = t0;
  sim(t, br);
  const F = from >= 0 ? world.holds[from] : null, T0 = world.holds[to];
  // 서는 자리: 출발 발판에서 목표 반대쪽 가장자리 쪽(달릴 거리 확보) — 처음엔 가운데
  const m: Mover = F ? newMover(F.x, F.y, F.z) : newMover(START[0], 0, START[2]);
  m.load = LOAD;
  m.ground = F ? from : FLOOR;
  if (F) { const dx = F.x - T0.x, dz = F.z - T0.z, d = Math.hypot(dx, dz) || 1; m.x = F.x + (dx / d) * F.r * 0.5; m.z = F.z + (dz / d) * F.r * 0.5; }
  let jumped = false, pressT = 0, hops = 0;
  for (let k = 0; k < 60 * 6; k++) {
    t += DT; sim(t, br);
    const T = world.holds[to], dx = T.x - m.x, dz = T.z - m.z, d = Math.hypot(dx, dz);
    const edge = d - T.r;
    const inp: MoveInput = { x: d > 0.05 ? dx / d : 0, z: d > 0.05 ? dz / d : 0, jump: false, grip: false };
    if (!jumped && m.ground !== NONE) {
      const needUp = T.y - m.y;
      if (needUp > M.stepUp - 0.05 || edge > 0.3) { if (edge <= plan.jumpAt) { inp.jump = true; jumped = true; pressT = 0; } }
    } else if (jumped && pressT < plan.press) { inp.jump = true; pressT += DT; }
    if (m.ground !== NONE && d < T.r * 0.3) { inp.x = 0; inp.z = 0; }
    // 공중: 목표 위에 오면 속도를 죽임(사람이 하듯)
    if (m.ground === NONE && d < T.r * 0.6) { inp.x = 0; inp.z = 0; }
    const ev = stepMover(m, inp, world, DT);
    if (ev.landed || m.ground !== NONE) {
      if (m.ground === to) return t - t0;
      if (jumped && m.ground <= CAP0 && hops < 3) { jumped = false; hops++; continue; } // 설 수 있는 몸(등·머리)에 내려앉음 → 걸어서 이어 감
      if (jumped && m.ground !== from && !(m.ground === NONE)) return -1; // 다른 데 내려앉음
      if (jumped && ev.landed) return -1;
    }
    if (m.y < (F ? F.y : 0) - 3) return -1;
  }
  return -1;
}

const WAITS = [0, 0.6, 1.2, 1.8, 2.4];
interface Row { from: number; to: number; dy: number; gap: number; ok: number; okBreath: number; best: Plan | null; time: number }

function runCase(name: string, snacks: number, fat: number, verbose: boolean): boolean {
LOAD = loadOf(Array.from({ length: snacks }, (): SnackKind => 'basic')); FAT = fat;
const ALLW: number[] = [];
let waitSum = 0;
const rows: Row[] = [];
let fails = 0, tight = 0;
for (let to = 0; to < HOLDS.length; to++) {
  const from = fromOf(to);
  sim(0, 0);
  const A = from >= 0 ? world.holds[from] : { x: START[0], y: 0, z: START[2], r: 0 }, B = world.holds[to];
  const dy = B.y - A.y, gap = Math.hypot(B.x - A.x, B.z - A.z) - A.r - B.r;
  // 숨 없이 고정
  let ok = 0, best: Plan | null = null, bestT = 1e9;
  for (const p of PLANS) {
    const tt = attempt(from, to, p, 0, 0);
    if (tt >= 0) { ok++; if (tt < bestT) { bestT = tt; best = p; } }
  }
  // 숨·그네 위상 8가지에서 가장 좋은 방법이 되는지 + 아무 방법이라도 되는지
  let okB = 0;
  for (let ph = 0; ph < 8; ph++) {
    let any = false;
    for (const wait of WAITS) { // 숨·그네 발판: 사람처럼 알맞은 때까지 기다렸다 뜀(서 있는 동안은 발판이 태워 감)
      const t0 = ph * 0.5 + wait;
      if (best && attempt(from, to, best, t0) >= 0) any = true;
      else for (const p of PLANS) if (attempt(from, to, p, t0) >= 0) { any = true; break; }
      if (any) { waitSum += wait; break; }
    }
    if (any) okB++;
  }
  rows.push({ from, to, dy, gap, ok, okBreath: okB, best, time: bestT });
  ALLW[to] = 0;
  if (ok === 0 || okB < 8) fails++;
  else if (ok < 12) tight++;
}
// 발판 위에 가만히 서 있을 수 있나(몸 캡슐 안에 묻히지 않았나)
let buried = 0;
sim(0, 0);
world.holds.forEach((H, i) => {
  const m = newMover(H.x, H.y, H.z); m.ground = i; m.load = LOAD; H.vx = H.vy = H.vz = 0;
  for (let k = 0; k < 30; k++) stepMover(m, { x: 0, z: 0, jump: false, grip: false }, world, DT);
  if (m.ground !== i || Math.hypot(m.x - H.x, m.z - H.z) > 0.15) { buried++; console.log(`발판 ${i}(${HOLDS[i].kind}) 위에 못 섬: 몸에 밀림(${m.x.toFixed(1)}, ${m.y.toFixed(1)}, ${m.z.toFixed(1)}) 서 있는 곳 ${m.ground}`); }
});
if (buried) fails += buried;

// 이어서 한 번 오르기(가장 잘 된 방법, 숨 켬)
let total = 0, chainOk = true;
for (const r of rows) {
  if (isSide(r.to)) continue; // 옆길은 이어 오르기에서 뺌
  if (!r.best) { chainOk = false; break; }
  let tt = attempt(r.from, r.to, r.best, total);
  for (const p of PLANS) { if (tt >= 0) break; tt = attempt(r.from, r.to, p, total); } // 그 순간 숨 위상에 맞는 다른 방법
  if (tt < 0) { chainOk = false; console.log(`이어 오르기 실패: ${r.from} → ${r.to}`); break; }
  total += tt + 0.35; // 내려앉은 뒤 다음 점프까지 사람 반응
  if (tt >= 0 && ALLW[r.to]) total += ALLW[r.to];
}

const pad = (s: string | number, n: number) => String(s).padStart(n);
const jv = jumpSpeed(LOAD);
console.log(`\n── ${name}: 숨 ±${breath}m · 방법 ${PLANS.length}가지 · 짐 무게 ${LOAD.toFixed(2)} · 통통함 ${fat} · 최고 점프 ${(jv * jv / (2 * M.gravity)).toFixed(2)}m`);
if (verbose) console.log(' 번호  층 종류      높이차  틈    된방법 숨8  판정');
for (const r of rows) {
  if (!verbose && r.ok >= 12 && r.okBreath === 8) continue; // 짧게: 빡빡·실패만
  const h = HOLDS[r.to];
  const verdict = r.ok === 0 ? '못 닿음' : r.okBreath < 8 ? '숨에 따라 실패' : r.ok < 12 ? '빡빡' : r.ok < 30 ? '보통' : '쉬움';
  console.log(`${pad(r.from, 3)}→${pad(r.to, 2)}${isSide(r.to) ? '*' : ' '}${h.layer}  ${h.kind.padEnd(8)} ${pad(r.dy.toFixed(2), 6)} ${pad(r.gap.toFixed(2), 6)}  ${pad(r.ok, 4)}   ${r.okBreath}/8  ${verdict}`);
}
const perLayer = [1, 2, 3, 4, 5].map((L) => rows.filter((r) => !isSide(r.to) && HOLDS[r.to].layer === L).length);
console.log(`층별 발판: ${perLayer.join(' · ')} (본길 ${GOAL + 1} + 옆길 ${HOLDS.length - GOAL - 1}, * = 옆길) · 빡빡 ${tight} · 실패 ${fails}`);
// 깃발 사이 높이(쉬는 발판 간격, 목표 8m 안팎)
const restYs = [0, ...HOLDS.map((h, i) => (h.kind === 'rest' && !isSide(i) ? world.holds[i].y : -1)).filter((y) => y >= 0), world.holds[GOAL].y];
console.log(`깃발 높이: ${restYs.map((y) => y.toFixed(1)).join(' → ')} · 가장 큰 간격 ${Math.max(...restYs.slice(1).map((y, i) => y - restYs[i])).toFixed(1)}m`);
console.log(chainOk ? `처음부터 귀끝까지 이어 오르기: 됨, 약 ${total.toFixed(0)}초(실수 없이)` : '이어 오르기: 실패');
void waitSum;
return fails === 0 && chainOk;
}

const CASES: [string, string, number, number][] = [['0', '간식 0개', 0, 0], ['5', '기본 간식 5개', RULES.climb.snack.max, 0], ['fat', '간식 5개 + 통통함 최대', RULES.climb.snack.max, 1]];
let allOk = true;
for (const [key, name, n, f] of CASES) if (only === 'all' || only === key) allOk = runCase(name, n, f, key === '0' || only !== 'all') && allOk;
console.log(allOk ? '\n모든 경우 실패 0' : '\n실패 있음');
process.exit(allOk ? 0 : 1);

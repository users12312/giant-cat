// 꼬리 뺏기 가상 시합(화면 없음): AI 끼리 N 판을 빨리 돌려 주황 승률·평균 점수·한 판 뺏기 횟수 등을 잰다. 판 계산은 게임과 같은 shared/tailTag.ts + lab/tail/tailAi.ts.
// 막힘은 lab/tail/blockers.json(게임 맵에서 뽑은 둥근 막힘, 게임 주소 ?game=tail&stats=1 에서 __tail.blockers 로 뽑음).
// 사용(저장소 맨 위 폴더에서): npx esbuild tools/tail-sim.ts --bundle --platform=node --format=esm --outfile=<임시>/tail-sim.mjs && node <임시>/tail-sim.mjs [판 수=200] [전체 인원=24]
import { readFileSync } from 'node:fs';
import { RULES } from '../shared/rules';
import { makeRng } from '../shared/aiBrain';
import { newWorld, stepWorld, catSizeOf, tagResult } from '../shared/tailTag';
import { createTailAi } from '../lab/tail/tailAi';
import { makeCollide, type Circle } from '../lab/tail/tailMap';

const games = Number(process.argv[2] ?? 200), people = Number(process.argv[3] ?? 24);
let blockers: Circle[] = [];
try { blockers = JSON.parse(readFileSync('lab/tail/blockers.json', 'utf8')); } catch { console.log('(blockers.json 없음: 막힘 없이)'); }

const R = RULES.tailTag, DT = 1 / 30;
let orangeWin = 0, blueWin = 0, draw = 0;
const sum = { s0: 0, s1: 0, steals: 0, own: 0, carried: 0, gold: 0, delivers: 0, goldDone: 0, paws: 0, pawHits: 0, drops: 0, misses: 0, lunges: 0, jumps: 0, maxSize: 0 };
const firstDeliver: number[] = [], steals10: number[] = [];
let idleMax = 0, stuck = 0;
for (let g = 0; g < games; g++) {
  const rand = makeRng(1000 + g);
  const w = newWorld(people, -1);
  const size = (t: 0 | 1) => catSizeOf(w.score[t]);
  const collide = makeCollide(blockers, size);
  const ai = createTailAi(w, blockers, rand);
  let first = -1, t = 0;
  const still = new Map<number, { x: number; z: number; t: number }>();
  const bin = new Array(10).fill(0);
  while (w.left > 0) {
    ai.update(DT); stepWorld(w, DT, collide); t += DT;
    for (const e of w.events) {
      if (e.k === 'steal') { sum.steals++; sum[e.what]++; bin[Math.min(9, Math.floor(t / 9))]++; }
      else if (e.k === 'deliver') { sum.delivers += e.n; if (e.gold) sum.goldDone++; if (first < 0) first = t; }
      else if (e.k === 'paw') { sum.paws++; sum.pawHits += e.hit.length; }
      else if (e.k === 'drop') sum.drops += e.n;
      else if (e.k === 'miss') sum.misses++;
      else if (e.k === 'lunge') sum.lunges++;
      else if (e.k === 'jump') sum.jumps++;
    }
    w.events.length = 0;
    for (const p of w.players) { // 끼임: 5초 넘게 1m 안에 머문 AI(지키기는 빼고 셈 어렵다 → 최대값만 봄)
      const s = still.get(p.id);
      if (!s || Math.hypot(p.x - s.x, p.z - s.z) > 1) still.set(p.id, { x: p.x, z: p.z, t });
      else idleMax = Math.max(idleMax, t - s.t);
    }
  }
  for (const s of still.values()) if (t - s.t > 15) stuck++;
  const r = tagResult(w);
  if (r.win === 0) orangeWin++; else if (r.win === 1) blueWin++; else draw++;
  sum.s0 += w.score[0]; sum.s1 += w.score[1];
  sum.maxSize = Math.max(sum.maxSize, size(0), size(1));
  firstDeliver.push(first);
  bin.forEach((v, i) => { steals10[i] = (steals10[i] ?? 0) + v; });
}
const avg = (v: number) => (v / games).toFixed(1);
const fd = firstDeliver.filter((v) => v >= 0).sort((a, b) => a - b);
console.log(`판 ${games} · 인원 ${people}(팀당 ${Math.round(people / 2)}) · ${R.roundSec}초`);
console.log(`승: 주황 ${(orangeWin / games * 100).toFixed(1)}% · 파랑 ${(blueWin / games * 100).toFixed(1)}% · 비김 ${(draw / games * 100).toFixed(1)}%`);
console.log(`평균 점수: 주황 ${avg(sum.s0)} · 파랑 ${avg(sum.s1)} → 고양이 약 ${catSizeOf(sum.s0 / games).toFixed(1)}배 · 최대 ${sum.maxSize.toFixed(1)}배`);
console.log(`한 판: 뺏기 ${avg(sum.steals)}(내 꼬리 ${avg(sum.own)} · 든 꼬리 ${avg(sum.carried)} · 황금 ${avg(sum.gold)}) · 덮치기 ${avg(sum.lunges)}(빗나감 ${avg(sum.misses)}) · 점프 ${avg(sum.jumps)}`);
console.log(`한 판: 갖다 준 꼬리 ${avg(sum.delivers)} · 황금 넘김 ${(sum.goldDone / games * 100).toFixed(0)}% · 앞발 톡 ${avg(sum.paws)}(맞은 ${avg(sum.pawHits)}) · 떨어진 꼬리 ${avg(sum.drops)}`);
console.log(`첫 넘김 시각(초): 가운데 ${fd[Math.floor(fd.length / 2)]?.toFixed(1)} · 늦은 10% ${fd[Math.floor(fd.length * 0.9)]?.toFixed(1)}`);
console.log(`9초 구간별 뺏기(판 평균): ${steals10.map((v) => (v / games).toFixed(1)).join(' ')}`);
console.log(`가장 오래 1m 안에 머문 AI: ${idleMax.toFixed(1)}초 · 판 끝에 15초↑ 멈춰 있던 AI 합 ${stuck}`);

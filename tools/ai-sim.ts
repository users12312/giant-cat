// AI 플레이어 가상 시험(서버·네트워크 없음, 컴퓨터 안에서 시계를 빨리 돌림): 실제 BotCrowd 두 무리(주황·파랑)를 가짜 방에 붙여 몇 분치를 돌리고 요약을 낸다.
// 한 맵 대결: 두 무리가 광석 배열 하나를 같이 쓴다(서버 room.ts 와 같음). 끼임 검사 = 40초 넘게 한 번도 안 움직인 AI.
// 사용: server/node_modules/.bin/esbuild tools/ai-sim.ts --bundle --platform=node --format=esm --outfile=<임시>/ai-sim.mjs && node <임시>/ai-sim.mjs [분] [팀인원]
import { BotCrowd } from '../server/src/roomBots';
import { newOres } from '../server/src/roomTeam';
import { zoneOf, WALK } from '../shared/mapPoints';
import type { ServerMsg } from '../shared/protocol';

const minutes = Number(process.argv[2] ?? 20), per = Number(process.argv[3] ?? 5);
let vt = Date.UTC(2026, 10, 6, 3, 0, 0); // 가짜 시계(ms)
const queue: { at: number; fn: () => void }[] = [];
(globalThis as any).Date.now = () => vt;
(globalThis as any).setTimeout = (fn: () => void, ms: number) => { const h = { at: vt + ms, fn }; queue.push(h); return h; };
(globalThis as any).clearTimeout = (h: { at: number }) => { const i = queue.indexOf(h as never); if (i >= 0) queue.splice(i, 1); };

const ores = newOres(); // 방에 하나
const count: Record<string, number> = {};
const pos = new Map<number, { x: number; z: number; t: number; moved: number }>();
let maxSpeed = 0, bad = 0, outside = 0, inBackyard = 0;
const seen = new Set<number>();
const churu: [number, number] = [0, 0];
const fedBy: [number, number] = [0, 0]; // 'fed' 알림 수(보낸 AI 의 팀별)
const teamOf = new Map<number, 0 | 1>();
let stuckMax = 0;

const mk = (team: 0 | 1) => new BotCrowd({
  team,
  broadcast: (m: ServerMsg) => {
    count[m.t] = (count[m.t] ?? 0) + 1;
    if (m.t === 'join') { seen.add(m.m.n); teamOf.set(m.m.n, m.m.team); }
    if (m.t === 'fed') fedBy[teamOf.get(m.n) ?? 0]++;
  },
  ores, catSize: () => 1.3, playing: () => true,
  addChuru: (n) => { churu[team] += n; },
  usedNumbers: () => new Set<number>(),
  humans: () => [{ x: 0, z: -22 }], schedulePos: () => {},
  remainSec: () => 300, lead: () => 1,
}, 7 + team, 900 + team * 50);
const crowds = [mk(0), mk(1)];

for (const c of crowds) { c.setTarget(per); c.touch(vt); }
const end = vt + minutes * 60_000;
let nextRows = vt;
while (queue.length && vt < end) {
  queue.sort((a, b) => a.at - b.at);
  const h = queue.shift()!;
  vt = h.at; h.fn();
  for (const c of crowds) c.touch(vt); // 사람이 계속 움직이는 중
  if (vt < nextRows) continue;
  nextRows = vt + 200;
  for (const c of crowds) for (const r of c.takeRows()) {
    const [n, x10, z10] = r.row, x = x10 / 10, z = z10 / 10;
    if (!Number.isFinite(x) || !Number.isFinite(z)) bad++;
    if (zoneOf(x, z) === null) outside++;
    if (Math.abs(x) > WALK.maxX) inBackyard++; // 걷는 땅 밖(냥님 뒷마당) — 0 이어야
    const p = pos.get(n);
    let moved = p?.moved ?? vt;
    if (p) {
      const d = Math.hypot(x - p.x, z - p.z), v = d / Math.max(0.05, (vt - p.t) / 1000);
      if (v < 60) maxSpeed = Math.max(maxSpeed, v);
      if (d > 0.5) moved = vt;
    }
    pos.set(n, { x, z, t: vt, moved });
  }
  for (const p of pos.values()) stuckMax = Math.max(stuckMax, vt - p.moved);
}
const stuck = [...pos.entries()].filter(([, p]) => vt - p.moved > 40_000).map(([n, p]) => `${n}@(${p.x},${p.z})`);
console.log(`가상 ${minutes}분 · 팀마다 AI ${per}명`, {
  메시지: count, 나타난_AI: [...seen].sort(), 최고속도_mps: Math.round(maxSpeed * 10) / 10, 이상한_좌표: bad, 맵_밖: outside, 뒷마당: inBackyard,
  팀별_조공_츄르: churu, 팀별_fed_알림: fedBy, 깨진_광석상태: ores.filter((o) => o.back > 0).length,
  가장_오래_멈춤_초: Math.round(stuckMax / 1000), 끼인_AI_40초: stuck,
});

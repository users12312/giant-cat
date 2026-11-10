// AI 플레이어 가상 시험(서버·네트워크 없음, 컴퓨터 안에서 시계를 빨리 돌림): 실제 BotCrowd 를 가짜 방에 붙여 몇 분치를 돌리고 요약을 낸다.
// 사용: server/node_modules/.bin/esbuild tools/ai-sim.ts --bundle --platform=node --format=esm --outfile=<임시>/ai-sim.mjs && node <임시>/ai-sim.mjs [분]
import { BotCrowd, type OreState } from '../server/src/roomBots';
import { MAP_POINTS, zoneOf } from '../shared/mapPoints';
import { RULES } from '../shared/rules';
import type { ServerMsg } from '../shared/protocol';

const minutes = Number(process.argv[2] ?? 20);
let vt = Date.UTC(2026, 10, 6, 3, 0, 0); // 가짜 시계(ms)
const queue: { at: number; fn: () => void }[] = [];
(globalThis as any).Date.now = () => vt;
(globalThis as any).setTimeout = (fn: () => void, ms: number) => { const h = { at: vt + ms, fn }; queue.push(h); return h; };
(globalThis as any).clearTimeout = (h: { at: number }) => { const i = queue.indexOf(h as never); if (i >= 0) queue.splice(i, 1); };

const ores: OreState[] = MAP_POINTS.ores.map((t) => ({ hp: RULES.town.ore.hp[t], back: 0 }));
const count: Record<string, number> = {};
const pos = new Map<number, { x: number; z: number; t: number }>();
let maxSpeed = 0, bad = 0, pending = 0, outside = 0;
const seen = new Set<number>();

const crowd = new BotCrowd({
  broadcast: (m: ServerMsg) => {
    count[m.t] = (count[m.t] ?? 0) + 1;
    if (m.t === 'join') seen.add(m.m.n);
  },
  ores, catSize: () => 1.3, playing: () => true,
  addChuru: (n) => { pending += n; },
  usedNumbers: () => new Set<number>(), usedColors: () => new Set<number>(),
  humans: () => [{ x: 0, z: -22 }], schedulePos: () => {},
  remainSec: () => 300, lead: () => 1,
}, 7);

crowd.setTarget(5);
crowd.touch(vt);
const end = vt + minutes * 60_000;
let nextRows = vt;
while (queue.length && vt < end) {
  queue.sort((a, b) => a.at - b.at);
  const h = queue.shift()!;
  vt = h.at; h.fn();
  crowd.touch(vt); // 사람이 계속 움직이는 중
  if (vt >= nextRows) {
    nextRows = vt + 200;
    for (const r of crowd.takeRows()) {
      const [n, x10, z10] = r.row, x = x10 / 10, z = z10 / 10;
      if (!Number.isFinite(x) || !Number.isFinite(z)) bad++;
      if (zoneOf(x, z) === null) outside++;
      const p = pos.get(n);
      if (p) { const v = Math.hypot(x - p.x, z - p.z) / Math.max(0.05, (vt - p.t) / 1000); if (v < 60) maxSpeed = Math.max(maxSpeed, v); }
      pos.set(n, { x, z, t: vt });
    }
  }
}
console.log(`가상 ${minutes}분`, { 메시지: count, 나타난_AI: [...seen].sort(), 최고속도_mps: Math.round(maxSpeed * 10) / 10, 이상한_좌표: bad, 맵_밖: outside, 냥님에_반영된_츄르: Math.round(pending), 깨진_광석상태: ores.filter((o) => o.back > 0).length });

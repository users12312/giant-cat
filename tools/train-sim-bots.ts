// tools/train-sim.ts 의 ⑤: 실제 BotCrowd(서버 AI 무리)를 가짜 방·가짜 시계로 돌려 광산 건널목에서의 움직임을 센다(ai-sim.ts 와 같은 틀).
import { BotCrowd, type OreState } from '../server/src/roomBots';
import { MAP_POINTS } from '../shared/mapPoints';
import { RULES } from '../shared/rules';
import { CROSSINGS, trainMoveOk, periodT } from '../shared/train';
import type { ServerMsg } from '../shared/protocol';

export async function runBots(minutes: number) {
  let vt = Date.UTC(2026, 10, 6, 3, 0, 0); // 가짜 시계(ms)
  const queue: { at: number; fn: () => void }[] = [];
  (globalThis as any).Date.now = () => vt;
  (globalThis as any).setTimeout = (fn: () => void, ms: number) => { const h = { at: vt + ms, fn }; queue.push(h); return h; };
  (globalThis as any).clearTimeout = (h: { at: number }) => { const i = queue.indexOf(h as never); if (i >= 0) queue.splice(i, 1); };

  const ores: OreState[] = MAP_POINTS.ores.map((t) => ({ hp: RULES.town.ore.hp[t], back: 0 }));
  let ore = 0, churu = 0;
  const crowd = new BotCrowd({
    broadcast: (m: ServerMsg) => { if (m.t === 'ore') ore++; },
    ores, catSize: () => 1.3, playing: () => true,
    addChuru: (n) => { churu += n; },
    usedNumbers: () => new Set<number>(), usedColors: () => new Set<number>(),
    humans: () => [{ x: 0, z: -22 }], schedulePos: () => {},
    remainSec: () => 300, lead: () => 1,
  }, 7);
  crowd.setTarget(5);
  crowd.touch(vt);

  const c = CROSSINGS[1], W = RULES.train.west, look = RULES.train.botLookSec;
  const pos = new Map<number, { x: number; z: number; t: number }>();
  let violations = 0, crossings = 0;
  const waited = new Set<string>();
  const end = vt + minutes * 60_000;
  let nextRows = vt;
  while (queue.length && vt < end) {
    queue.sort((a, b) => a.at - b.at);
    const h = queue.shift()!;
    vt = h.at; h.fn();
    crowd.touch(vt);
    if (vt < nextRows) continue;
    nextRows = vt + 200;
    for (const r of crowd.takeRows()) {
      const [n, x10, z10] = r.row, x = x10 / 10, z = z10 / 10, p = pos.get(n);
      if (p) {
        if (!trainMoveOk(p.x, p.z, x, z, vt)) violations++;
        if ((p.x > W) !== (x > W) && Math.abs(z - c.z) < c.w / 2 + 1) crossings++;
      }
      pos.set(n, { x, z, t: vt });
    }
    const t = periodT(vt);
    if (t >= c.from - look && t <= c.wallTo) {
      for (const [n, p] of pos) {
        const d = Math.abs(p.x - W);
        if (d > 2.8 && d < 4.2 && Math.abs(p.z - c.z) < c.w / 2 + 1) waited.add(`${n}:${Math.floor(vt / (RULES.train.periodSec * 1000))}`);
      }
    }
  }
  return { violations, crossings, waits: waited.size, ore, churu: Math.round(churu) };
}

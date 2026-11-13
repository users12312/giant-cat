// 혼자 모드 NPC 가 광산 건널목에서 기다렸다가 건너는지(개발 서버 필요). 사용: node tools/train-npc.mjs [npc 수=40] [초=36]
// 기차 시계를 광산 건널목 경보 몇 초 전으로 당겨 열고(?train=), 0.1초마다 NPC 자리를 읽어 선로(x = rules.train.west)를 넘는 순간을 센다.
// 광산 건널목 시각표는 tools/train-sim.ts 첫 줄 출력과 같아야 한다(rules.train 을 바꾸면 아래 두 값도 바꿈).
import { chromium } from 'playwright-core';
const WEST = -26, MINE_Z = 17.6, HALF_W = 4; // 서쪽 변 x · 광산 건널목 가운데 z · 뚫린 폭 절반
const WALL = [36.16, 43.23], BOT = [33.32, 43.23]; // 광산 건널목: 벽(차단기 70%↑) · AI 가 안 들어가는 때
const [npc = '40', sec = '36'] = process.argv.slice(2);
const base = process.env.BASE || 'http://localhost:5180';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 800, height: 600 } })).newPage();
await page.goto(`${base}/game.html?stats=1&guide=0&clean&npc=${npc}&train=24`, { waitUntil: 'load' });
await page.waitForFunction(() => { try { return window.__dbg.trainNow > 0 && window.__dbg.npcs.length > 0; } catch { return false; } }, null, { timeout: 60000 }); // 기차·NPC 가 만들어질 때까지
let prev = null, crossings = 0, wallCross = 0, after = 0;
const held = new Set(), heldIn = new Set();
const t0 = Date.now();
while (Date.now() - t0 < Number(sec) * 1000) {
  const s = await page.evaluate(() => ({ now: window.__dbg.trainNow, n: window.__dbg.npcs }));
  const t = ((s.now / 1000) % 120 + 120) % 120;
  s.n.forEach((p, i) => {
    if (p.held) { held.add(i); if (t >= BOT[0] - 0.2 && t <= BOT[1] + 0.2) heldIn.add(i); }
    const q = prev?.[i];
    if (q && (q.x > WEST) !== (p.x > WEST) && Math.abs(p.z - MINE_Z) < HALF_W + 1) {
      crossings++;
      if (t > WALL[0] + 0.1 && t < WALL[1] - 0.1) wallCross++;
      if (t > WALL[1]) after++;
    }
  });
  prev = s.n;
  await page.waitForTimeout(100);
}
await browser.close();
console.log({ 건넘: crossings, 벽일때_건넘: wallCross, 벽_풀린_뒤_건넘: after, 기다린_NPC: held.size, 경보_때_기다린_NPC: heldIn.size });
process.exit(wallCross === 0 && heldIn.size > 0 && after > 0 ? 0 : 1);

// 거실 놀이 + 집사 전체 흐름 시험(실제 시간): 화분을 쳐서 떨어뜨림(소리) → 집사가 보러 옴 → 들킴 → 쫓김 → 잡힘 → 방석에서 다시 → 집사가 치움.
// 집사 기분(mood) 바뀌는 순간마다 사진·기록. 사용: BASE=http://localhost:5182 node tools/house-flow-test.mjs [phone|pc] [VIDEO=1]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const kind = process.argv[2] ?? 'phone';
const desktop = kind === 'pc';
const [VW, VH] = desktop ? [1600, 900] : [390, 844];
const base = process.env.BASE || 'http://localhost:5182';
mkdirSync('shots/houseplay/flow', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({
  viewport: { width: VW, height: VH }, deviceScaleFactor: desktop ? 1 : 2, isMobile: !desktop, hasTouch: !desktop,
  ...(process.env.VIDEO ? { recordVideo: { dir: 'shots/houseplay/video', size: { width: VW, height: VH } } } : {}),
});
const page = await ctx.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
await page.goto(`${base}/lab/house.html?play=1&stats=1&fs=0`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__house && window.__human, null, { timeout: 90000 }).catch((e) => { console.log(logs.join('\n')); throw e; });
const deg = (d) => ({ mx: Math.sin(d * Math.PI / 180), mz: Math.cos(d * Math.PI / 180) });
const snapState = () => page.evaluate(() => {
  const h = window.__house, u = window.__human, s = h.player.state, p = u.root.position;
  return { mood: u.mood(), cat: `${s.mode} ${s.x.toFixed(2)},${s.z.toFixed(2)} y${s.ground.toFixed(2)}`, human: `${p.x.toFixed(2)},${p.z.toFixed(2)}`,
    down: h.physics.propsDown().map((d) => d.id).join(','), missions: h.missions.done().join(',') };
});
console.log('처음', JSON.stringify(await snapState()));
await page.evaluate(() => window.__house.player.reset(0.1, -1.25, 180, 0));
// 걷는 걸음 수: 11-26 걷기를 0.8 → 0.45 m/s(아기)로 늦춤 → 같은 자리(화분 옆)에 서게 70 → 100 · 40 → 71
await page.evaluate((d) => window.__house.player.script([
  { n: 20 }, { n: 1, jump: true, jumpHeld: true, ...d.f }, { n: 31, jumpHeld: true, ...d.f }, { n: 60 }, { n: 100, ...d.e }, { n: 25 }, { n: 1, paw: true }, { n: 100 },
  { n: 71, ...d.s }, { n: 1, jump: true, jumpHeld: true, ...d.s }, { n: 31, jumpHeld: true, ...d.s }, { n: 50 }, { n: 200 },
]), { e: deg(90), s: deg(0), f: deg(180) });
let last = '', n = 0;
const t0 = Date.now();
while (Date.now() - t0 < 45000) {
  const st = await snapState();
  if (st.mood !== last) {
    console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', JSON.stringify(st));
    last = st.mood;
    await page.screenshot({ path: `shots/houseplay/flow/${kind}-${String(++n).padStart(2, '0')}-${st.mood}.png` });
  }
  await page.waitForTimeout(250);
}
console.log('끝', JSON.stringify(await snapState()));
if (logs.length) console.log('콘솔:\n' + logs.slice(0, 15).join('\n'));
const v = page.video();
await ctx.close();
if (v) console.log('영상', await v.path());
await browser.close();

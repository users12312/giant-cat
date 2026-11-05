// 조작 시험: 가짜 바위·교환소를 세우고 톡/꾹/밥주기까지 눌러 보며 스크린샷. 사용: node tools/play-test.mjs
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('console', (m) => { if (!m.text().includes('[vite]')) console.log(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('http://localhost:5180/' + (process.argv[2] ?? ''), { waitUntil: 'load' });
await page.waitForTimeout(2500);
const shot = (n) => page.screenshot({ path: `shots/play${process.argv[3] ?? ''}-${n}.png` });
await shot('0-start');
const at = async (obj) => page.evaluate((k) => {
  const b = window.__bigcat; let best = null, bd = 1e9;
  for (const p of b.world.pickables.filter((x) => x.kind === k)) {
    const wp = p.object.getWorldPosition(p.object.position.clone());
    const v = wp.project(b.gfx.camera);
    const x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight;
    const d = Math.hypot(x - 195, y - 600);
    if (v.z < 1 && d < bd) { bd = d; best = { x, y }; }
  }
  return best;
}, obj);
let r = await at('rock'); console.log('rock at', r);
await page.touchscreen.tap(r.x, r.y);
await page.waitForTimeout(1500); await shot('1-walking-to-rock');
await page.waitForTimeout(2500);
r = await at('rock');
await page.touchscreen.tap(r.x, r.y); await page.waitForTimeout(150); await shot('2-hit');
for (let i = 0; i < 4; i++) { await page.touchscreen.tap(r.x, r.y); await page.waitForTimeout(300); }
await shot('3-stones');
console.log(await page.evaluate(() => JSON.stringify(window.__bigcat.game.state.get())));
await page.evaluate(() => { const b = window.__bigcat; const T = b.gfx.camera.position.constructor; b.game.me.walkTo(b.world.frames.shop.localToWorld(new T(0, 0, 9)), 0.05); });
await page.waitForTimeout(14000);
await page.evaluate(() => { const b = window.__bigcat, m = b.game.me; const s = b.world.frames.shop.getWorldPosition(m.dir.clone()); m.fwd.copy(s).addScaledVector(m.dir, -s.dot(m.dir)).normalize(); });
await page.waitForTimeout(3500); await shot('3b-near-shop');
await page.touchscreen.tap(195, 500);
await page.waitForTimeout(5000); await shot('4-shop');
await page.tap('.card button'); await page.waitForTimeout(400); await shot('5-bought');
await page.tap('.sheet .x'); await page.waitForTimeout(600);
// 멀리서 밥 주기 → 던지지 않고 고양이 쪽으로 걸어가야 함
const st = () => page.evaluate(() => window.__bigcat.game.state.get());
const before = await st();
await page.tap('.btn.feed'); await page.waitForTimeout(600); await shot('6-far-feed-walks');
const far = await st();
console.log('멀리서 눌렀을 때 밥 준 횟수', far.feeds, '(0 이어야 함), 남은 밥', far.food, '/ 츄르', far.churu);
if (far.feeds !== before.feeds || far.food + far.churu !== before.food + before.churu) { console.log('FAIL: 멀리서 밥이 나갔음'); process.exitCode = 1; }
// 고양이 앞까지 순간이동해 두면 도착 즉시 자동으로 준다
await page.evaluate(() => { const b = window.__bigcat, me = b.game.me; me.dir.set(0.12, 1, 0.12).normalize(); });
await page.waitForTimeout(3500); await shot('7-eat');
const near = await st();
console.log('가까이서 밥 준 횟수', near.feeds);
if (near.feeds !== before.feeds + 1) { console.log('FAIL: 가까이 가도 밥을 안 줌'); process.exitCode = 1; }
await page.tap('.hud-bottom .btn:last-child'); await page.waitForTimeout(2500); await shot('8-catview');
console.log(await page.evaluate(() => JSON.stringify(window.__bigcat.game.state.get())));
await browser.close();

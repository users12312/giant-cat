// 고양이 동작 여러 개를 차례로 재생하며 폰 화면 영상 녹화.
// 사용: node tools/cat-reel.mjs <이름> <동작,동작,...> [동작당 초] [주소 추가 쿼리]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [name = 'reel', acts = 'idle,walk', per = '3', extra = ''] = process.argv.slice(2);
mkdirSync('shots/video', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  recordVideo: { dir: 'shots/video', size: { width: 390, height: 844 } } });
const page = await ctx.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push(e.message));
await page.goto(`http://localhost:5180/lab/cat.html?${extra}`, { waitUntil: 'load' });
await page.waitForFunction(() => (window).__lab, null, { timeout: 20000 });
for (const [i, a] of acts.split(',').entries()) {
  await page.evaluate((x) => (window).__lab.setAct(x), a);
  await page.waitForTimeout(Number(per) * 1000);
  await page.screenshot({ path: `shots/${name}_${i}_${a}.png` });
}
const v = page.video();
await ctx.close();
console.log('video:', await v.path());
await browser.close();
for (const l of logs) console.log('[pageerror]', l);

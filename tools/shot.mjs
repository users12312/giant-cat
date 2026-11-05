// 폰 세로 화면(390x844) 스크린샷·영상. 사용: node tools/shot.mjs <주소경로> <이름> [영상초] [대기ms]
// 예: node tools/shot.mjs / home   |  node tools/shot.mjs /lab/cat.html catlab 8
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [path = '/', name = 'shot', videoSec = '0', waitMs = '2500'] = process.argv.slice(2);
const [VW, VH] = (process.env.VP || '390x844').split('x').map(Number);
const desktop = process.env.DESKTOP === '1';
const base = process.env.BASE || 'http://localhost:5180';
mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({
  viewport: { width: VW, height: VH }, deviceScaleFactor: desktop ? 1 : 2, isMobile: !desktop, hasTouch: !desktop,
  ...(Number(videoSec) > 0 ? { recordVideo: { dir: 'shots/video', size: { width: VW, height: VH } } } : {}),
});
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(base + path, { waitUntil: 'load' });
await page.waitForTimeout(Number(waitMs));
await page.screenshot({ path: `shots/${name}.png` });
if (Number(videoSec) > 0) await page.waitForTimeout(Number(videoSec) * 1000);
const video = page.video();
await ctx.close();
if (video) console.log('video:', await video.path());
await browser.close();
console.log(`shots/${name}.png`);
for (const l of logs.filter((l) => !l.includes('[vite]'))) console.log(l);

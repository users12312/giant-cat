// 거실 놀이 움직임 영상(실제 시간 대본): 8자 달리기 → 급정거 → 제자리 돌기 → 다시 출발 → 점프 착지 후 달리기.
// 사용: BASE=http://localhost:5182 node tools/house-move-video.mjs phone|pc → shots/houseplay/video/move-<phone|pc>.webm
import { chromium } from 'playwright-core';
import { mkdirSync, readdirSync, renameSync, statSync } from 'node:fs';
const kind = process.argv[2] ?? 'phone';
const desktop = kind === 'pc';
const [VW, VH] = desktop ? [1600, 900] : [390, 844];
const base = process.env.BASE || 'http://localhost:5182';
const dir = 'shots/houseplay/video';
mkdirSync(dir, { recursive: true });
const before = new Set(readdirSync(dir));
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: desktop ? 1 : 2, isMobile: !desktop, hasTouch: !desktop, recordVideo: { dir, size: { width: VW, height: VH } } });
const page = await ctx.newPage();
await page.goto(`${base}/lab/house.html?play=1&butler=0`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
const deg = (d, run = true) => ({ mx: Math.sin(d * Math.PI / 180), mz: Math.cos(d * Math.PI / 180), run });
await page.evaluate(() => window.__house.player.reset(0.2, 0.2, 90, 0.012));
await page.waitForTimeout(900);
const s = [];
for (let i = 0; i < 60; i++) s.push({ n: 3, ...deg(90 + i * 6) });   // 오른쪽 한 바퀴
for (let i = 0; i < 60; i++) s.push({ n: 3, ...deg(90 - i * 6) });   // 왼쪽 한 바퀴(8자)
s.push({ n: 60 });                                                    // 급정거
s.push({ n: 60, ...deg(270, false) });                                // 뒤돌아(제자리 돌기) 출발
s.push({ n: 40, ...deg(270) }, { n: 1, ...deg(270), jump: true }, { n: 70, ...deg(270) }, { n: 60 }); // 달리다 점프 → 착지 후 달리기 → 멈춤
await page.evaluate((sc) => window.__house.player.script(sc), s);
while (await page.evaluate(() => window.__house.player.scriptLeft()) > 0) await page.waitForTimeout(200);
await page.waitForTimeout(600);
await ctx.close(); await browser.close();
const made = readdirSync(dir).filter((f) => !before.has(f) && f.endsWith('.webm')).sort((a, b) => statSync(`${dir}/${b}`).mtimeMs - statSync(`${dir}/${a}`).mtimeMs);
if (made[0]) { renameSync(`${dir}/${made[0]}`, `${dir}/move-${kind}.webm`); console.log(`${dir}/move-${kind}.webm`); }

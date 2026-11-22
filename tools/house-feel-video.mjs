// 거실 놀이 손맛 영상(실제 시간 대본): 달리다 바로 소파로 점프 → 앉는 면을 달려 가장자리에서 떨어짐 → 착지에서 바로 달리기 →
// 거실장으로 달려 점프 → 위에서 걸어 나가 떨어짐 → 콩 점프. 사용: BASE=http://localhost:5182 node tools/house-feel-video.mjs phone|pc
// 결과: shots/houseplay/video/feel-<phone|pc>.webm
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
const deg = (d) => ({ mx: Math.sin(d * Math.PI / 180), mz: Math.cos(d * Math.PI / 180) });
await page.evaluate(() => window.__house.player.reset(0.05, 0.55, 0, 0.012));
await page.waitForTimeout(900);
await page.evaluate((s) => window.__house.player.script(s), [
  { n: 22, ...deg(0), run: true }, { n: 1, ...deg(0), run: true, jump: true }, { n: 30, ...deg(0), run: true }, // 달리다 소파로
  { n: 30, ...deg(90), run: true }, { n: 40, ...deg(180), run: true },                                         // 앉는 면을 달려 앞으로 떨어짐
  { n: 25, ...deg(200), run: true }, { n: 1, ...deg(200), run: true, jump: true, jumpHeld: false }, { n: 30, ...deg(200), run: true }, // 착지에서 바로 달림 · 톡 점프
  { n: 40, ...deg(180), run: true }, { n: 1, ...deg(180), run: true, jump: true }, { n: 45 },                  // 거실장으로 달려 점프
  { n: 25, ...deg(270) }, { n: 40, ...deg(0) }, { n: 50 },                                                     // 위에서 걸어 나가 떨어짐
  { n: 1, jump: true }, { n: 60 },                                                                            // 꾹 콩 점프
]);
while (await page.evaluate(() => window.__house.player.scriptLeft()) > 0) await page.waitForTimeout(200);
await page.waitForTimeout(700);
await ctx.close();
await browser.close();
const made = readdirSync(dir).filter((f) => !before.has(f) && f.endsWith('.webm')).sort((a, b) => statSync(`${dir}/${b}`).mtimeMs - statSync(`${dir}/${a}`).mtimeMs);
if (made[0]) { renameSync(`${dir}/${made[0]}`, `${dir}/feel-${kind}.webm`); console.log(`${dir}/feel-${kind}.webm`); }

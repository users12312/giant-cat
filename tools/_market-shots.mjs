// 시장 사진 여러 장(PC 1600x900 기본). 사용: node tools/_market-shots.mjs <접두어> [spot,spot...] [extra query]
// PHONE=1 이면 390x844. HOUSE=1 이면 거실 같은 구도도 한 장(house-<접두어>.png)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [pre = 'v2', spots = 'entry,fish,plaza,high,grain,dock', extra = ''] = process.argv.slice(2);
const phone = process.env.PHONE === '1';
const [VW, VH] = phone ? [390, 844] : [1600, 900];
const base = process.env.BASE || 'http://localhost:5180';
mkdirSync('shots/market', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
for (const s of spots.split(',')) {
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (/market|error|Error/.test(m.text())) logs.push(m.text()); });
  page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
  await page.goto(`${base}/lab/market.html?spot=${s}&ui=0${extra}`, { waitUntil: 'load' });
  for (let i = 0; i < 60 && !logs.some((l) => l.startsWith('[market]')); i++) await page.waitForTimeout(500);
  await page.waitForTimeout(1500);
  const out = `shots/market/${pre}-${phone ? 'phone-' : ''}${s}.png`;
  await page.screenshot({ path: out });
  console.log(out, logs.join(' | ').slice(0, 600));
  await page.close();
}
if (process.env.HOUSE === '1') {
  const page = await ctx.newPage();
  await page.goto(`${base}/lab/house.html?play=1&ui=0`, { waitUntil: 'load' });
  await page.waitForTimeout(9000);
  await page.screenshot({ path: `shots/market/house-${pre}.png` });
  await page.close();
}
await browser.close();

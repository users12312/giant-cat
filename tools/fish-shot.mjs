// 낚시 장면 사진(혼자 모드): 나루 끝에 서서 [낚시] → 찌 기다림 → 입질 '당기기!' → 물고기가 튀어 오른 순간을 차례로 찍는다.
// 사용: BASE=http://localhost:5181 node tools/fish-shot.mjs <이름 앞말> [phone|pc]   → shots/fish/<앞말>-1-spot.png …
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [pre = 'f', kind = 'phone'] = process.argv.slice(2);
const pc = kind === 'pc', base = process.env.BASE || 'http://localhost:5181';
const only = (process.env.ONLY || '').split(',').filter(Boolean); // 찍을 장면만(spot,wait,bite,leap)
mkdirSync('shots/fish', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: pc ? { width: 1600, height: 900 } : { width: 390, height: 844 }, deviceScaleFactor: pc ? 1 : 2, isMobile: !pc, hasTouch: !pc });
const page = await ctx.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') logs.push(`[error] ${m.text()}`); });
await page.goto(`${base}/game.html?hour=13&guide=0&at=-10,41.2&yaw=${process.env.YAW ?? 3.4}${pc ? '&device=pc' : ''}`, { waitUntil: 'load' });
await page.waitForTimeout(4000);
const shot = async (n) => { if (!only.length || only.includes(n)) await page.screenshot({ path: `shots/fish/${pre}-${n}.png` }); };
const press = () => (pc ? page.keyboard.press('f') : page.tap('#act', { force: true })); // force: 통통 뛰는 단추라 '멈출 때까지' 기다리지 않게
await shot('spot');
await press();
await page.waitForTimeout(1700);
await shot('wait');
await page.waitForSelector(pc ? '#keychip.hot' : '#act.hot', { timeout: 9000 });
await page.waitForTimeout(150);
await shot('bite');
await press();
await page.waitForTimeout(Number(process.env.LEAP ?? 380));
await shot('leap');
await page.waitForTimeout(1500);
await ctx.close(); await browser.close();
console.log('done', logs.slice(0, 8).join('\n'));

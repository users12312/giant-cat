// temp: full-page screenshots. usage: node tools/_fullshot.mjs <path> <name> [desktop]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [path = '/', name = 'full', mode = 'phone'] = process.argv.slice(2);
const desktop = mode === 'desktop';
const base = process.env.BASE || 'http://localhost:5180';
mkdirSync('shots/site', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: desktop ? { width: 1440, height: 900 } : { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: !desktop, hasTouch: !desktop });
const page = await ctx.newPage();
await page.goto(base + path, { waitUntil: 'load' });
await page.waitForTimeout(1200);
// force lazy images
await page.evaluate(async () => { document.querySelectorAll('img[loading=lazy]').forEach((i) => { i.loading = 'eager'; }); for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } window.scrollTo(0, 0); });
await page.waitForTimeout(800);
await page.screenshot({ path: `shots/site/${name}.png`, fullPage: true });
await browser.close();
console.log(`shots/site/${name}.png`);

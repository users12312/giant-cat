// 글 사이트 페이지를 폰(390×844)·PC(1600×900)로 한꺼번에 찍는다(페이지 전체 길이).
// 사용: npm run build → node node_modules/vite/bin/vite.js preview --port 5190 --strictPort (따로 띄움)
//       → node tools/site-shot.mjs <저장 폴더> [주소 …]   예: node tools/site-shot.mjs shots/site/after / /guide/
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const [dir = 'shots/site/now', ...only] = process.argv.slice(2);
const base = process.env.BASE || 'http://localhost:5190';
const PAGES = only.length ? only : ['/', '/guide/', '/guide/house-start/', '/notes/', '/notes/cat-knock-things/', '/about/', '/contact/', '/privacy/', '/terms/', '/updates/', '/credits.html', '/404.html'];
const name = (p) => (p === '/' ? 'home' : p.replace(/^\/|\/$/g, '').replace(/[/.]/g, '-'));
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
for (const [tag, vp, mobile] of [['phone', { width: 390, height: 844 }, true], ['pc', { width: 1600, height: 900 }, false]]) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  for (const p of PAGES) {
    await page.goto(base + p, { waitUntil: 'load' });
    // 늦게 불러오는 그림까지 보이게 끝까지 내렸다 올라온다
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 150)); } scrollTo(0, 0); });
    await page.waitForTimeout(1200);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    await page.screenshot({ path: `${dir}/${name(p)}-${tag}.png`, fullPage: true });
    console.log(`${dir}/${name(p)}-${tag}.png${wide ? '  ← 옆으로 넘침' : ''}`);
  }
  await ctx.close();
}
await browser.close();

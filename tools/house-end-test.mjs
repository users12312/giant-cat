// 거실 놀이 끝 장면 시험: win = 게이지 가득(아빠 항복) / lose = 하루 끝(아빠 품에서 TV) → 결과 카드 → [한 판 더]. 사용: node tools/house-end-test.mjs win|lose (개발 서버 5182, 다른 포트는 BASE=http://localhost:5185)
import { chromium } from 'playwright-core';
const base = process.env.BASE || 'http://localhost:5182';
const which = process.argv[2] ?? 'win';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(base + '/lab/house.html?play=1', { waitUntil: 'load' });
await page.waitForFunction(() => window.__house && window.__human, null, { timeout: 90000 });
await page.waitForTimeout(1500);
if (which === 'win') await page.evaluate(() => window.__house.round.forceWin());
else await page.evaluate(() => window.__house.round.skipTo(359));
for (let i = 1; i <= 4; i++) {
  await page.waitForTimeout(2500);
  const m = await page.evaluate(() => window.__human.mood() + ' ' + JSON.stringify(window.__house.round.stats()));
  console.log(i, m);
  await page.screenshot({ path: `shots/houseplay/end-${which}-${i}.png` });
}
await page.click('.hr-card button').catch(() => console.log('no button'));
await page.waitForTimeout(2500);
console.log('again', await page.evaluate(() => (window.__human?.mood?.() ?? 'none') + ' ' + JSON.stringify(window.__house.round.stats())));
console.log(errs.join('\n') || 'no errors');
await browser.close();

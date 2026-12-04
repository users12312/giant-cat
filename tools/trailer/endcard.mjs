// 끝 카드 글자판(투명 PNG): trailer/work/endcard-<wide|tall>.png — edit.mjs 가 흐린 게임 화면 위에 얹음
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { KINDS, OUT } from './lib.mjs';
const browser = await chromium.launch({ channel: 'chrome' });
for (const [kind, K] of Object.entries(KINDS)) {
  const page = await browser.newPage({ viewport: { width: K.w, height: K.h }, deviceScaleFactor: K.dpr });
  await page.goto(pathToFileURL(resolve('tools/trailer/endcard.html')).href);
  if (kind === 'tall') await page.evaluate(() => { const s = document.body.style; s.setProperty('--fs', '118px'); s.setProperty('--us', '30px'); s.setProperty('--ss', '22px'); });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const ok = await page.evaluate(() => document.fonts.check("150px Jua", '나랑놀아'));
  await page.screenshot({ path: `${OUT}/endcard-${kind}.png`, omitBackground: true });
  console.log(kind, '주아 글꼴', ok);
  await page.close();
}
await browser.close();

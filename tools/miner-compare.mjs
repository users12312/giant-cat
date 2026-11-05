// 그림 여러 장을 같은 높이로 나란히 붙여 한 장으로 저장(참고그림 비교용).
// 사용: node tools/miner-compare.mjs <저장경로.png> "이름|그림경로|x,y,w,h(잘라낼 칸, 생략 가능)" ...
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const [out, ...items] = process.argv.slice(2);
const H = Number(process.env.H || 600);
const list = items.map((s) => {
  const [label, file, crop] = s.split('|');
  return { label, src: 'data:image/png;base64,' + readFileSync(file).toString('base64'), crop: crop ? crop.split(',').map(Number) : null };
});
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
const size = await page.evaluate(async ({ list, H }) => {
  const imgs = await Promise.all(list.map((it) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = it.src; })));
  const rects = list.map((it, k) => it.crop ?? [0, 0, imgs[k].width, imgs[k].height]);
  const ws = rects.map((r) => Math.round((r[2] / r[3]) * H));
  const c = document.createElement('canvas'); c.width = ws.reduce((a, b) => a + b + 8, 0); c.height = H + 28;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  let px = 0;
  imgs.forEach((im, k) => {
    const r = rects[k]; x.drawImage(im, r[0], r[1], r[2], r[3], px, 28, ws[k], H);
    x.fillStyle = '#222'; x.font = '18px sans-serif'; x.fillText(list[k].label, px + 6, 20); px += ws[k] + 8;
  });
  document.body.style.margin = '0'; document.body.appendChild(c);
  return { w: c.width, h: c.height };
}, { list, H });
await page.setViewportSize({ width: size.w, height: size.h });
await page.locator('canvas').screenshot({ path: out });
await browser.close();
console.log(out);

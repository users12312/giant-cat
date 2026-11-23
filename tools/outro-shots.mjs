// 끝 장면(lab/house.html?play=1&outro=1 → 고양이 3배) 사진·영상: 방묘문 → 현관문 열림·빛 → 문턱 → 거대한 골목. 사진 shots/outro/<phone|pc>-<초>s.png, 영상 shots/outro/video/<phone|pc>-outro.webm
// 사용: BASE=http://localhost:5182 node tools/outro-shots.mjs [phone|pc] [video]   · 사진 때마다 삼각형·그리기(stats) 기록
import { chromium } from 'playwright-core';
import { mkdirSync, renameSync } from 'node:fs';
const kind = process.argv[2] ?? 'phone', video = process.argv[3] === 'video';
const desktop = kind === 'pc';
const [VW, VH] = desktop ? [1600, 900] : [390, 844];
const base = process.env.BASE || 'http://localhost:5182';
mkdirSync('shots/outro/video', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({
  viewport: { width: VW, height: VH }, deviceScaleFactor: desktop ? 1 : 2, isMobile: !desktop, hasTouch: !desktop,
  ...(video ? { recordVideo: { dir: 'shots/outro/video', size: { width: VW, height: VH } } } : {}),
});
const page = await ctx.newPage();
const errs = [], logs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { const t = m.text(); if (t.includes('[outro]') || t.includes('[house]')) logs.push(t); });
await page.goto(`${base}/lab/house.html?play=1&outro=1&butler=0&ui=0&stats=1`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__outro, null, { timeout: 90000 });
const t0 = Date.now();
const res = await page.evaluate(() => fetch('/models/alley.glb', { method: 'HEAD' }).then((r) => r.headers.get('content-length')));
for (const sec of video ? [] : [0.4, 1.6, 2.6, 3.4, 4.2, 5.5, 8.0]) {
  const wait = sec * 1000 - (Date.now() - t0);
  if (wait > 0) await page.waitForTimeout(wait);
  await page.screenshot({ path: `shots/outro/${kind}-${String(sec).padStart(4, '0')}s.png` });
  const st = await page.evaluate(() => { const s = window.__house.player.state; return `${s.mode} ${s.x.toFixed(2)},${s.z.toFixed(2)} · ` + document.getElementById('info')?.textContent; });
  console.log('사진', sec + 's', st);
}
await page.evaluate(() => window.__outro.done);
console.log('끝남(onDone) 걸린 시간', ((Date.now() - t0) / 1000).toFixed(1) + 's', '· alley.glb', res, 'B');
// 끝 카드(아빠 항복 장면 없이) → [한 판 더] → 집으로 되돌아옴(골목 숨김·카메라·크기 단계)
await page.waitForTimeout(1500);
if (!video) await page.screenshot({ path: `shots/outro/${kind}-card.png` });
console.log('카드', await page.evaluate(() => [document.querySelector('.hr-card.on h2')?.textContent, JSON.stringify(window.__house.round.stats())]));
await page.click('.hr-card button');
await page.waitForTimeout(2500);
if (!video) await page.screenshot({ path: `shots/outro/${kind}-again.png` });
console.log('한 판 더', await page.evaluate(() => { const h = window.__house; let sc = h.player.cat.root; while (sc.parent) sc = sc.parent;
  const alley = sc.getObjectByName('alley'), house = sc.getObjectByName('house'); const s = h.player.state;
  return JSON.stringify({ alley: !!alley, houseVisible: house?.visible, manual: h.manual, peek: !!h.peek, stage: h.grow.stage, over: h.round.stats().over, cat: [s.x.toFixed(2), s.z.toFixed(2)] }); }));
const v = page.video();
await ctx.close();
if (v) { const p = await v.path(); renameSync(p, `shots/outro/video/${kind}-outro.webm`); console.log('영상', `shots/outro/video/${kind}-outro.webm`); }
console.log(logs.slice(-4).join('\n'));
console.log(errs.join('\n') || 'no errors');
await browser.close();

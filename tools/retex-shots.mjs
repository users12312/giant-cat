// 그림(텍스처) 다시 압축 전·후 같은 시점 사진(12-04 최적화): 두 서버(A = 예전 파일, B = 바꾼 파일)를 같은 카메라로 찍어 다른 픽셀 몫을 잼.
//  잡음 기준: A 를 두 번 찍어 A-A 도 잼(고양이 숨김·집사 없음·물리 물건은 처음 자리라 거의 0 이어야 함).
//  사용: A=http://localhost:5294 B=http://localhost:5295 node tools/retex-shots.mjs [pc|phone|both] → shots/retex/
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const A = process.env.A || 'http://localhost:5294', B = process.env.B || 'http://localhost:5295';
const which = process.argv[2] ?? 'both';
const OUT = 'shots/retex';
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// lod-shots 시점 + 바닥·러그·소파 천을 가까이(고양이 눈높이)
const VIEWS = { wide: { x: 3.2, y: 0.5, z: 0.2, d: 4.2, yaw: 198, pitch: 29 }, sofa: { x: 0.3, y: 0.5, z: 1.2, d: 3.4, yaw: 20, pitch: 18 }, kitchen: { x: 5.6, y: 0.9, z: -1.2, d: 3.2, yaw: 230, pitch: 20 }, cups: { x: 4.05, y: 0.4, z: 0.05, d: 1.7, yaw: 160, pitch: 16 },
  rug: { x: -0.2, y: 0.05, z: 0.4, d: 0.9, yaw: 200, pitch: 22 }, floor: { x: 2.0, y: 0.05, z: -0.5, d: 0.8, yaw: 120, pitch: 25 }, sofaNear: { x: -0.4, y: 0.4, z: 1.4, d: 0.9, yaw: 10, pitch: 12 }, plant: { x: -2.2, y: 0.5, z: -1.6, d: 1.3, yaw: 230, pitch: 10 } };

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
async function shoot(base, kind, tag) {
  const phone = kind === 'phone';
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage();
  await page.goto(`${base}/lab/house.html?play=1&fs=0&story=0&butler=0&rooms=0&ui=0${phone ? '&device=touch' : ''}`);
  await page.waitForFunction(() => window.__house, null, { timeout: 120000 });
  await wait(5000);
  await page.addStyleTag({ content: 'body > *:not(canvas){visibility:hidden !important}' });
  for (const [name, k] of Object.entries(VIEWS)) {
    await page.evaluate((k) => { window.__house.peek = { ...k, yaw: k.yaw * Math.PI / 180, pitch: k.pitch * Math.PI / 180 }; window.__house.player.cat.root.visible = false; }, k);
    await wait(900);
    await page.screenshot({ path: `${OUT}/${kind}-${name}-${tag}.png` });
  }
  await ctx.close();
}
async function diff(page, fa, fb, out) {
  const a = readFileSync(fa).toString('base64'), b = readFileSync(fb).toString('base64');
  const r = await page.evaluate(async ([a, b]) => {
    const load = (s) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = 'data:image/png;base64,' + s; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    const w = ia.width, h = ia.height, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, w, h).data; g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, w, h);
    let n8 = 0, n24 = 0, sum = 0;
    for (let i = 0; i < da.length; i += 4) {
      const d = Math.max(Math.abs(da[i] - db.data[i]), Math.abs(da[i + 1] - db.data[i + 1]), Math.abs(da[i + 2] - db.data[i + 2]));
      sum += d; if (d > 8) n8++;
      if (d > 24) { n24++; db.data[i] = 255; db.data[i + 1] = 0; db.data[i + 2] = 0; } else { db.data[i] = da[i] * 0.35; db.data[i + 1] = da[i + 1] * 0.35; db.data[i + 2] = da[i + 2] * 0.35; }
    }
    g.putImageData(db, 0, 0);
    return { p8: +(n8 * 100 / (w * h)).toFixed(3), p24: +(n24 * 100 / (w * h)).toFixed(3), mean: +(sum / (w * h)).toFixed(2), png: cv.toDataURL('image/png').split(',')[1] };
  }, [a, b]);
  if (out) writeFileSync(out, Buffer.from(r.png, 'base64'));
  return r;
}
let worst = 0;
try {
  for (const kind of which === 'both' ? ['pc', 'phone'] : [which]) {
    await shoot(A, kind, 'a'); await shoot(A, kind, 'a2'); await shoot(B, kind, 'b');
    const page = await (await browser.newContext()).newPage();
    for (const name of Object.keys(VIEWS)) {
      const n = await diff(page, `${OUT}/${kind}-${name}-a.png`, `${OUT}/${kind}-${name}-a2.png`);
      const d = await diff(page, `${OUT}/${kind}-${name}-a.png`, `${OUT}/${kind}-${name}-b.png`, `${OUT}/${kind}-${name}-diff.png`);
      worst = Math.max(worst, d.p8);
      console.log(`${kind} ${name}: 잡음(A-A) ${n.p8}%(>8) · 바꾼 뒤(A-B) ${d.p8}%(>8) ${d.p24}%(>24) 평균 차 ${d.mean}`);
    }
  }
} finally { await browser.close(); }
console.log(`가장 큰 다른 픽셀(>8) ${worst}% — 1% 이하면 통과`);

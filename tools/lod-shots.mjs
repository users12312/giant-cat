// 그리기 줄이기 전·후 같은 시점 사진(11-27): ?lod=0&batch=0(끔) 과 기본(켬)을 같은 카메라로 찍고 다른 픽셀 몫·삼각형·그리기를 적음.
//  다름 그림(diff-*.png)은 바뀐 픽셀을 빨갛게(문턱 thr 이상). 사용: BASE=http://localhost:5282 node tools/lod-shots.mjs [pc|phone|both]
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';

const base = process.env.BASE || 'http://localhost:5282';
const which = process.argv[2] ?? 'both';
const OUT = 'shots/lod';
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const VIEWS = { 시작: null, 넓게: { x: 3.2, y: 0.5, z: 0.2, d: 4.2, yaw: 198, pitch: 29 }, 상자탑: { x: 2.6, y: 0.2, z: -1.4, d: 2.3, yaw: 120, pitch: 26 }, 건조대: { x: 6.7, y: 0.6, z: -1.4, d: 1.7, yaw: 100, pitch: 14 }, 컵줄: { x: 4.05, y: 0.4, z: 0.05, d: 1.7, yaw: 160, pitch: 16 }, 소파: { x: 0.3, y: 0.5, z: 1.2, d: 3.4, yaw: 20, pitch: 18 }, 주방: { x: 5.6, y: 0.9, z: -1.2, d: 3.2, yaw: 230, pitch: 20 } };
const NAMES = { 시작: 'start', 넓게: 'wide', 상자탑: 'boxes', 건조대: 'rack', 컵줄: 'cups', 소파: 'sofa', 주방: 'kitchen' };

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const rows = [];
try {
  for (const kind of which === 'both' ? ['pc', 'phone'] : [which]) {
    const phone = kind === 'phone';
    for (const on of [false, true]) {
      const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
      const page = await ctx.newPage();
      await page.goto(`${base}/lab/house.html?play=1&fs=0&stats=1&butler=0&rooms=0${on ? '' : '&lod=0&batch=0'}${phone ? '&device=touch' : ''}`);
      await page.waitForFunction(() => window.__house, null, { timeout: 120000 });
      await wait(5000);
      await page.evaluate(() => { document.getElementById('info')?.style.setProperty('visibility', 'hidden'); });
      for (const [name, k] of Object.entries(VIEWS)) {
        await page.evaluate((k) => { window.__house.peek = k ? { ...k, yaw: k.yaw * Math.PI / 180, pitch: k.pitch * Math.PI / 180 } : null; window.__house.player.cat.root.visible = false; }, k);
        await wait(900);
        const gl = await page.evaluate(() => { const m = /삼각형 (\d+) · 그리기 (\d+)/.exec(document.getElementById('info')?.textContent ?? ''); return m ? { tris: +m[1], calls: +m[2] } : null; });
        const file = `${OUT}/${kind}-${NAMES[name]}-${on ? 'on' : 'off'}.png`;
        await page.screenshot({ path: file });
        rows.push({ kind, name, on, file, ...gl });
      }
      await ctx.close();
    }
    // 다른 픽셀(채널 차 thr 넘는 몫) — 브라우저 캔버스로 견줌
    const page = await (await browser.newContext()).newPage();
    for (const name of Object.keys(VIEWS)) {
      const a = readFileSync(`${OUT}/${kind}-${NAMES[name]}-off.png`).toString('base64'), b = readFileSync(`${OUT}/${kind}-${NAMES[name]}-on.png`).toString('base64');
      const r = await page.evaluate(async ([a, b]) => {
        const load = (s) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = 'data:image/png;base64,' + s; });
        const [ia, ib] = await Promise.all([load(a), load(b)]);
        const w = ia.width, h = ia.height, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const g = cv.getContext('2d'); g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, w, h).data; g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, w, h);
        let n8 = 0, n24 = 0;
        for (let i = 0; i < da.length; i += 4) {
          const d = Math.max(Math.abs(da[i] - db.data[i]), Math.abs(da[i + 1] - db.data[i + 1]), Math.abs(da[i + 2] - db.data[i + 2]));
          if (d > 8) n8++;
          if (d > 24) { n24++; db.data[i] = 255; db.data[i + 1] = 0; db.data[i + 2] = 0; } else { db.data[i] = da[i] * 0.35; db.data[i + 1] = da[i + 1] * 0.35; db.data[i + 2] = da[i + 2] * 0.35; }
        }
        g.putImageData(db, 0, 0);
        return { p8: +(n8 * 100 / (w * h)).toFixed(3), p24: +(n24 * 100 / (w * h)).toFixed(3), png: cv.toDataURL('image/png').split(',')[1] };
      }, [a, b]);
      const { writeFileSync } = await import('node:fs');
      writeFileSync(`${OUT}/${kind}-${NAMES[name]}-diff.png`, Buffer.from(r.png, 'base64'));
      const off = rows.find((x) => x.kind === kind && x.name === name && !x.on), on = rows.find((x) => x.kind === kind && x.name === name && x.on);
      console.log(`${kind} ${name}: 삼각형 ${off.tris} → ${on.tris} · 그리기 ${off.calls} → ${on.calls} · 다른 픽셀 ${r.p8}%(>8) ${r.p24}%(>24)`);
    }
  }
} finally { await browser.close(); }

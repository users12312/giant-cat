// 꾹 누르기·두 손가락 시험(마우스로): 1.5초 눌러 몇 번 캐는지 센다
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
await page.goto('http://localhost:5180/'); await page.waitForTimeout(2500);
await page.evaluate(async () => {
  const b = window.__bigcat; const T = await import('/node_modules/.vite/deps/three.js'); const sph = await import('/src/core/sphere.ts');
  const m = new T.Mesh(new T.DodecahedronGeometry(0.7), new T.MeshLambertMaterial({ color: 0x888899 }));
  const d = sph.slerpDir(b.game.me.dir, b.game.me.dir.clone().add(b.game.me.fwd).normalize(), 0.07);
  sph.placeOnSurface(m, d, 0.4); b.gfx.scene.add(m); b.world.pickables.push({ object: m, kind: 'rock', id: 'rock-0' });
});
const p = await page.evaluate(() => { const b = window.__bigcat; const r = b.world.pickables.find(x => x.kind === 'rock'); const v = r.object.position.clone().project(b.gfx.camera); return { x: (v.x*.5+.5)*innerWidth, y: (-v.y*.5+.5)*innerHeight }; });
await page.mouse.move(p.x, p.y); await page.mouse.down();
await page.waitForTimeout(4000);
const mid = await page.evaluate(() => window.__bigcat.game.state.get().hits);
await page.mouse.up(); await page.waitForTimeout(800);
console.log('hits while holding 4s (walk ~1.5s):', mid, ' after release:', await page.evaluate(() => window.__bigcat.game.state.get().hits));
await browser.close();

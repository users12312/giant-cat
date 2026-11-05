// 시험 맵 성능 재기: 초당 화면 수(fps)와 한 화면당 그리기 호출 수. 사용: node tools/miner-perf.mjs [npc수=30] [이름]
import { chromium } from 'playwright-core';
const [npc = '30', name = 'map-perf'] = process.argv.slice(2);
const [VW, VH] = (process.env.VP || '390x844').split('x').map(Number);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2 });
await page.addInitScript(() => {
  const w = window; w.__draws = 0;
  for (const P of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype]) {
    for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const o = P[f]; if (o) P[f] = function (...a) { w.__draws++; return o.apply(this, a); };
    }
  }
});
await page.goto(`http://localhost:5180/lab/map.html?npc=${npc}`, { waitUntil: 'load' });
await page.waitForTimeout(3000);
const r = await page.evaluate(() => new Promise((ok) => {
  let n = 0; const t0 = performance.now(); const d0 = window.__draws;
  const f = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else ok({ fps: n / ((performance.now() - t0) / 1000), draws: (window.__draws - d0) / n }); };
  requestAnimationFrame(f);
}));
await page.screenshot({ path: `shots/miner/${name}.png` });
console.log(`npc ${npc}: fps ${r.fps.toFixed(1)}, 화면당 그리기 ${r.draws.toFixed(0)}회`);
await browser.close();

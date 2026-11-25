// 깨지는 모습 사진(⑥): 깨지는 물건을 높은 곳에서 떨어뜨려 바닥에 닿는 순간·흩어진 뒤를 PC 1600×900 으로 → shots/break/shatter-*.png
// 계산 걸음을 직접 돌려(h.manual) 같은 장면을 찍음 + 와르르(12개 한꺼번에, 실제 시간 3초: 프레임 간격·튀는 조각 상한).
// 사용: BASE=http://localhost:5302 TAG=after node tools/house-shatter-shots.mjs [mug3|succulent|plate3|cup4|budvase|wave]  (NOPUSH=1 = 와르르 없이 견줌)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5301';
const tag = process.env.TAG || 'now';
const only = process.argv[2];
mkdirSync('shots/break', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto(`${base}/lab/house.html?play=1&fs=0&butler=0&ui=0`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
const H = (code, ...a) => page.evaluate(([c, a]) => new (Object.getPrototypeOf(async function () {}).constructor)('h', 'a', c)(window.__house, a), [code, a]);
await H('h.manual = true; h.grow.jumpTo(1); h.physics.setStage(1); h.player.reset(-2.6, -1.6, 90, 0); h.player.sim(10);');

// [이름, 물건, 미는 빠르기(x,y,z), 카메라 방향(도), 거리]
const CASES = [
  ['mug3', 'mug3', [0, 1.4, 2.2], 200, 0.75],
  ['succulent', 'succulent', [0, 1.2, 2.4], 200, 0.6],
  ['plate3', 'plate3', [0.3, 1.2, -2.4], 60, 0.8],
  ['cup4', 'cup4', [0, 0.4, -1.4], 20, 0.7],
  ['budvase', 'budvase', [0, 1.6, 2.6], 200, 0.7],
];
for (const [name, id, dv, yaw, d] of CASES) {
  if (only && only !== name) continue;
  // 떨어뜨림 → 깨질 때까지 한 걸음씩
  const r = await H(`const P = h.player, ph = h.physics, it = () => ph.items().find((i) => i.id === a[0]);
    h.peek = null;
    ph.byId(a[0]).push(new h.camera.position.constructor(a[1][0], a[1][1], a[1][2]));
    for (let i = 0; i < 240; i++) { P.sim(1); if (it().broken) break; }
    const t = it(); return { broken: t.broken, x: t.x, y: t.y, z: t.z };`, id, dv);
  console.log(name, JSON.stringify(r));
  const D = Math.PI / 180;
  await H(`h.peek = { x: a[0], y: 0.05, z: a[1], d: a[2], yaw: a[3], pitch: 0.55 };`, r.x, r.z, d, yaw * D);
  for (const [k, n] of [['0hit', 2], ['1mid', 8], ['2late', 30], ['3rest', 240]]) {
    await H('h.player.sim(a[0]);', n);
    await page.waitForTimeout(500);
    const f = `shots/break/shatter-${tag}-${name}-${k}.png`;
    await page.screenshot({ path: f }); console.log('사진', f);
  }
}
// 와르르(성능): 깨지는 작은 물건을 한꺼번에 떨어뜨리고 실제 시간으로 3초 — 프레임 간격·튀는 조각 수(상한 지킴)
if (!only || only === 'wave') {
  await page.waitForTimeout(4000); // 쉴 때 미리 자르기(warm)가 끝나게
  await H('h.peek = { x: 2.2, y: 0.1, z: 0, d: 4.2, yaw: Math.PI, pitch: 0.5 }; h.manual = false;');
  const r = await H(`const ph = h.physics, V = h.camera.position.constructor;
    for (const id of ['mug', 'mug2', 'succulent', 'budvase', 'plate1', 'plate2', 'cup1', 'cup2', 'cup3', 'bowl', 'cup4', 'plant']) { const t = ph.byId(id); if (t && !a[0]) t.push(new V((Math.random() - 0.5) * 2, 2.2, (Math.random() - 0.5) * 4)); }
    const gaps = [], big = []; let maxLive = 0, last = performance.now();
    await new Promise((ok) => { const t0 = last; const f = () => { const n = performance.now(); if (n - last > 30) big.push([Math.round(n - t0), Math.round(n - last)]); gaps.push(n - last); last = n; maxLive = Math.max(maxLive, ph.shatterInfo?.().live ?? 0); if (n - t0 < 3000) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); });
    gaps.sort((a, b) => a - b);
    return { frames: gaps.length, p50: +gaps[gaps.length >> 1].toFixed(1), p95: +gaps[Math.floor(gaps.length * 0.95)].toFixed(1), max: +gaps[gaps.length - 1].toFixed(1), maxLive, info: ph.shatterInfo?.(), broken: ph.brokenCount(), slow: big };`, !!process.env.NOPUSH);
  console.log('와르르', JSON.stringify(r));
}
console.log(errs.join('\n') || 'no errors');
await browser.close();

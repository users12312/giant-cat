// 방 굽기 전·후 같은 시점 사진(docs/아파트-설계.md 7장 3단계 '거실 다시 굽기 전·후 비교').
// 사용: BASE=http://localhost:5280 node tools/room-shots.mjs <앞글자 before|after> [pc|phone]  → shots/rooms/<앞글자>-<시점>.png
// 시점 = 놀이 화면(?play=1, 집사 없이)에서 __house.peek 로 카메라를 고정(보는 점 x·y·z · 거리 d · 방향 yaw · 내려다봄 pitch, three 좌표)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [pre = 'before', dev = 'pc'] = process.argv.slice(2);
const base = process.env.BASE || 'http://localhost:5280';
const pc = dev === 'pc';
const CAMS = {
  door: { x: 3.4, y: 1.0, z: -2.4, d: 3.0, yaw: Math.PI + 0.15, pitch: 0.05 },      // 식탁 쪽에서 뒤 벽 문
  doorlow: { x: 3.4, y: 0.35, z: -2.2, d: 1.6, yaw: Math.PI - 0.35, pitch: 0.1 },  // 고양이 높이로 문간
  living: { x: 1.2, y: 0.8, z: 0.2, d: 3.2, yaw: Math.PI * 0.55, pitch: 0.18 },     // 거실 전체(창 쪽에서)
  dining: { x: 4.3, y: 0.9, z: -0.6, d: 3.4, yaw: -Math.PI * 0.55, pitch: 0.2 },    // 식탁·주방
  tv: { x: 0.2, y: 1.0, z: -2.0, d: 3.2, yaw: Math.PI, pitch: 0.12 },               // 아트월·TV
  ...(process.env.KIDS ? JSON.parse(process.env.KIDS) : {}),
};
mkdirSync('shots/rooms', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(pc ? { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(`${base}/lab/house.html?play=1&butler=0&fs=0&ui=0${process.env.Q || ''}`, { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__house, null, { timeout: 60000 });
await page.waitForTimeout(Number(process.env.WAIT || 2500));
const only = process.env.ONLY ? process.env.ONLY.split(',') : Object.keys(CAMS);
for (const name of only) {
  await page.evaluate((k) => { window.__house.peek = k; window.__house.player.cat.root.visible = false; }, CAMS[name]);
  await page.waitForTimeout(500);
  const f = `shots/rooms/${pre}-${name}${pc ? '' : '-phone'}.png`;
  await page.screenshot({ path: f });
  console.log(f);
}
await browser.close();

// 물건 현실성 점검 사진(12-04, docs/기록/2026-12-04-물건-현실성.md): 방마다 사람 눈높이·고양이 눈높이 시점으로 점수 물건·와르르 장치 자리를 찍음.
// 사용: BASE=http://localhost:5290 node tools/props-shots.mjs <앞글자 before|after> [pc|phone]  → shots/props/<앞글자>-<시점>[-phone].png
//  ONLY=dining,tower 처럼 몇 개만. 시점 = 놀이 화면(?play=1, 집사 없이)에서 __house.peek(보는 점 x·y·z · 거리 d · 방향 yaw(0 = +z 쪽을 봄) · 내려다봄 pitch)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [pre = 'before', dev = 'pc'] = process.argv.slice(2);
const base = process.env.BASE || 'http://localhost:5290';
const pc = dev === 'pc';
const P = Math.PI;
const CAMS = {
  living: { x: 0.1, y: 0.45, z: 1.3, d: 2.6, yaw: P * 0.62, pitch: 0.32 },      // 소파·낮은 상·방석
  tvwall: { x: 0.2, y: 0.5, z: -2.0, d: 2.6, yaw: P, pitch: 0.2 },              // 거실장 위
  shelf: { x: 1.2, y: 1.2, z: 2.3, d: 2.6, yaw: 0, pitch: 0.12 },               // 소파 뒤 긴 벽 선반
  dining: { x: 4.2, y: 0.72, z: -0.7, d: 1.9, yaw: P * 0.92, pitch: 0.5 },      // 식탁 위
  tower: { x: 2.7, y: 0.25, z: -1.5, d: 2.3, yaw: P * 0.8, pitch: 0.3 },        // 에어컨 옆 상자 탑·생수병
  kitchen: { x: 5.6, y: 0.9, z: -1.7, d: 2.3, yaw: P * 0.9, pitch: 0.32 },      // 조리대·건조대
  kids: { x: -1.4, y: 0.3, z: -3.9, d: 2.2, yaw: -P * 0.55, pitch: 0.35 },       // 아이방 책상·도미노
  hall: { x: 3.2, y: 0.25, z: -3.0, d: 2.4, yaw: P * 0.5, pitch: 0.25 },        // 복도 끝 핀
  study: { x: 0.65, y: 0.9, z: -4.0, d: 1.9, yaw: 0, pitch: 0.15 },             // 서재 책장
  studydesk: { x: 1.6, y: 0.75, z: -5.85, d: 1.6, yaw: P, pitch: 0.35 },        // 서재 책상·서류 상자
  bed: { x: 6.1, y: 0.6, z: 5.25, d: 2.0, yaw: 0.5, pitch: 0.3 },              // 안방 침대·화장대
  table: { x: 4.15, y: 0.75, z: -0.3, d: 1.1, yaw: 3.4, pitch: 0.55 },          // 식탁 가까이
  ...(process.env.CAMS ? JSON.parse(process.env.CAMS) : {}),
};
mkdirSync('shots/props', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(pc ? { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(`${base}/lab/house.html?play=1&butler=0&fs=0&ui=0&story=0&intro=0${process.env.Q || ''}`, { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__house, null, { timeout: 90000 });
await page.evaluate(async () => { // 방 셋 다 열어 둠(문 너머 물건까지 보이게)
  const r = window.__house.rooms; if (!r) return;
  await r.load(); await r.loadStudy?.(); r.setStudyOpen?.(true, true); await r.loadBed?.(); r.setBedOpen?.(true, true);
});
await page.waitForTimeout(Number(process.env.WAIT || 3000));
const only = process.env.ONLY ? process.env.ONLY.split(',') : Object.keys(CAMS);
for (const name of only) {
  await page.evaluate((k) => { window.__house.peek = k; window.__house.player.cat.root.visible = false; }, CAMS[name]);
  await page.waitForTimeout(700);
  const f = `shots/props/${pre}-${name}${pc ? '' : '-phone'}.png`;
  await page.screenshot({ path: f });
  console.log(f);
}
await browser.close();

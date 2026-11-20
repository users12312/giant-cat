// 집고양이 놀이 모드 실제 입력 확인: PC 키보드(W·스페이스·D·클릭·끌기·Shift+S)와 폰(조이스틱 끌기·[점프] 단추)을 진짜로 눌러 상태가 바뀌는지 찍음.
// 사용: 개발 서버 5182 를 켜고 node tools/catplay-live.mjs (사진 shots/catplay/live-pc.png · live-phone.png)
import { chromium } from 'playwright-core';
const BASE = process.env.BASE || "http://localhost:5182";
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu'] });
const logs = [];
// PC: 키보드·마우스
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => logs.push('pc ' + e.message));
  await page.goto(`${BASE}/lab/catmove.html?play=1&at=0.6,0.3,180`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__play, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  const st = () => page.evaluate(() => { const s = window.__play.state(); return `${s.mode} x${s.x.toFixed(2)} z${s.z.toFixed(2)} y${s.y.toFixed(2)} yaw${(s.yaw*57.3).toFixed(0)}`; });
  console.log('PC 처음', await st());
  await page.keyboard.down('KeyW'); await page.waitForTimeout(900); console.log('W 0.9초', await st()); await page.keyboard.up('KeyW');
  await page.waitForTimeout(700); console.log('놓음', await st());
  await page.keyboard.press('Space'); await page.waitForTimeout(500); console.log('스페이스', await st());
  await page.waitForTimeout(1500); console.log('착지 뒤', await st());
  await page.keyboard.down('KeyD'); await page.waitForTimeout(1000); await page.keyboard.up('KeyD'); await page.waitForTimeout(900); console.log('D 1초', await st());
  await page.mouse.click(800, 450); await page.waitForTimeout(300); console.log('클릭', await st());
  await page.waitForTimeout(1500);
  await page.mouse.move(800, 450); await page.mouse.down(); await page.mouse.move(1000, 430, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(200); console.log('끌기 뒤(앞발 아님이어야)', await st());
  await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyS'); await page.waitForTimeout(1200); console.log('Shift+S', await st(), await page.evaluate(() => window.__play.state().speed.toFixed(2)));
  await page.keyboard.up('KeyS'); await page.keyboard.up('ShiftLeft');
  await page.screenshot({ path: 'shots/catplay/live-pc.png' });
  await page.close();
}
// 폰: 단추 누르기
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => logs.push('phone ' + e.message));
  await page.goto(`${BASE}/lab/catmove.html?play=1&at=0.6,0.3,180`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__play, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  const st = () => page.evaluate(() => { const s = window.__play.state(); return `${s.mode} x${s.x.toFixed(2)} z${s.z.toFixed(2)} y${s.y.toFixed(2)}`; });
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await touch('touchStart', 90, 650);
  for (let i = 1; i <= 10; i++) { await touch('touchMove', 90, 650 - i * 6); await page.waitForTimeout(30); }
  await page.waitForTimeout(800); console.log('폰 조이스틱 위로', await st());
  await touch('touchEnd');
  await page.waitForTimeout(700);
  const box = await page.locator('.cp-btn.big').boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(450); console.log('폰 점프 단추', await st());
  await page.waitForTimeout(1500); console.log('폰 착지 뒤', await st());
  await page.screenshot({ path: 'shots/catplay/live-phone.png' });
  await ctx.close();
}
await browser.close();
console.log(logs.join('\n') || '오류 없음');

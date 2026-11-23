// 점프 손맛 사진 띠(PC 1600×900, 실제 키보드·실제 시간): W 를 누르고 걷다가 스페이스 톡(0.05초) vs 꾹(0.45초) → 소파 앞.
// 결과: shots/jump/strip-tap.png · strip-hold.png (위→아래 시간 순, 칸마다 누른 뒤 지난 ms). 사용: BASE=http://localhost:5191 node tools/house-jump-strip.mjs
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5182';
mkdirSync('shots/jump', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(`${base}/lab/house.html?play=1&butler=0&fs=0`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
await page.mouse.click(800, 450);
const H = (code, ...a) => page.evaluate(([c, a]) => new Function('h', 'a', c)(window.__house, a), [code, a]);
for (const [tag, holdMs] of [['tap', 50], ['hold', 450]]) {
  await H('h.player.reset(0.05, 0.5, 0, 0); h.player.cam.reset(0.05, 0, 0.5, 0);');
  await page.waitForTimeout(900);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(350);
  const t0 = Date.now(); await page.keyboard.down('Space');
  const shots = []; let up = false;
  while (Date.now() - t0 < 1500) {
    if (!up && Date.now() - t0 >= holdMs) { await page.keyboard.up('Space'); up = true; }
    const y = await H('return +h.player.state.y.toFixed(2)');
    shots.push({ t: Date.now() - t0, y, img: (await page.screenshot({ type: 'jpeg', quality: 70 })).toString('base64') });
  }
  if (!up) await page.keyboard.up('Space');
  await page.keyboard.up('KeyW');
  const pick = shots.filter((_, i) => i % Math.max(1, Math.floor(shots.length / 8)) === 0).slice(0, 8);
  const sheet = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await sheet.setContent(`<body style="margin:0;background:#222;color:#fff;font:20px sans-serif;display:grid;grid-template-columns:repeat(4,400px)">${pick.map((s) => `<div style="position:relative"><img src="data:image/jpeg;base64,${s.img}" style="width:400px;display:block"><b style="position:absolute;left:6px;top:4px;text-shadow:0 0 4px #000">${tag} ${s.t}ms y${s.y}</b></div>`).join('')}</body>`);
  await sheet.screenshot({ path: `shots/jump/strip-${tag}.png`, fullPage: true });
  await sheet.close();
  console.log(tag, '꼭대기 y', Math.max(...shots.map((s) => s.y)), '끝 y', shots.at(-1).y, '사진', shots.length);
}
await browser.close();

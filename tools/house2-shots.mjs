// 넓힌 집(32평 LDK) 확인 사진: ① 위에서 본 평면 ② 고양이 눈높이 주방 ③ 식탁 밑 ④ 냉장고 위에서 내려다봄 ⑤ 캣타워 위 ⑥ 거실(옛 장면 그대로인지) + 숫자(삼각형·그리기·받은 양).
// 사용: BASE=http://localhost:5182 node tools/house2-shots.mjs [phone|pc]   → shots/house2/<phone|pc>-<이름>.png
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const kind = process.argv[2] ?? 'phone';
const desktop = kind === 'pc';
const [VW, VH] = desktop ? [1600, 900] : [390, 844];
const base = process.env.BASE || 'http://localhost:5182';
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
mkdirSync('shots/house2', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: desktop ? 1 : 2, isMobile: !desktop, hasTouch: !desktop });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.text().startsWith('[house]')) console.log(m.text()); });
const want = (n) => !only || only.includes(n);

// 견본 시점(놀이 아님): 평면·집 전체·고양이 눈높이 주방·옛 거실 시점
for (const [n, v] of [['top', 'top'], ['room', 'room'], ['kitchen-view', 'kitchen'], ['living-back', 'back'], ['living-eye', 'eye']]) {
  if (!want(n)) continue;
  await page.goto(`${base}/lab/house.html?view=${v}&ui=0&cat=${v === 'back' || v === 'eye' ? 1 : 0}&butler=${v === 'back' || v === 'eye' ? 1 : 0}`, { waitUntil: 'load' });
  await page.waitForTimeout(4500);
  await page.screenshot({ path: `shots/house2/${kind}-${n}.png` });
  console.log('사진', n);
}

// 놀이 화면: 고양이를 자리에 놓고 고양이 카메라(또는 고정 시점 peek)로
const play = ['kitchen-eye', 'under-table', 'fridge-top', 'tower-top', 'play-living', 'room-long'].filter(want);
if (play.length) {
  await page.goto(`${base}/lab/house.html?play=1&stats=1&ui=0`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__house && window.__human, null, { timeout: 90000 });
  await page.waitForTimeout(2500);
  const H = (code, ...a) => page.evaluate(([c, a]) => new Function('h', 'a', c)(window.__house, a), [code, a]);
  await H('h.manual = true; window.__human?.root && (window.__human.root.visible = true);');
  const shots = {
    // 식탁 옆 바닥에서 주방을 봄: 냉장고·조리대·상부장이 고양이 키의 열 배 넘게
    'kitchen-eye': 'h.peek = null; h.player.reset(3.15, -0.15, 100, 0);',
    'under-table': 'h.peek = null; h.player.reset(4.05, -0.7, 75, 0);',
    'fridge-top': 'h.player.reset(6.45, 1.0, -90, 1.85); h.peek = { x: 5.0, y: 0.2, z: 0.3, d: 2.9, yaw: -2.003, pitch: 0.737 };',
    'tower-top': 'h.player.reset(1.92, 1.97, -60, 1.40); h.peek = { x: 0.3, y: 0.55, z: 0.2, d: 3.0, yaw: -2.36, pitch: 0.48 };',
    'play-living': 'h.peek = null; h.player.reset(-1.9, 0.15, 60, 0.07);',
    // 사람 눈높이(1.3 m)로 거실 끝에서 주방까지 긴 시선(실제 사진 비교용)
    'room-long': 'h.player.reset(1.2, 0.3, 90, 0); h.peek = { x: 6.0, y: 0.9, z: -0.25, d: 7.6, yaw: 1.5708, pitch: 0.053 };',
  };
  for (const n of play) {
    await H(shots[n] + ' for (let i = 0; i < 90; i++) h.update(1 / 60);');
    await page.waitForTimeout(700);
    await page.screenshot({ path: `shots/house2/${kind}-${n}.png` });
    console.log('사진', n, await page.evaluate(() => document.getElementById('info')?.textContent));
  }
}
console.log(errs.join('\n') || 'no errors');
await browser.close();

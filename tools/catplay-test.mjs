// 집고양이 놀이 모드(lab/catmove.html?play=1) 자동 점검: 정해진 장면을 고정 걸음(1/60초)으로 돌리고
// 상태마다 디딘 발 미끄러짐(cm/s)·뚫음·착지 앞발 오차를 표로 낸다. 실패 기준을 넘으면 끝 코드 1.
// 사용: BASE=http://localhost:5182 node tools/catplay-test.mjs [사진 이름 앞글자(주면 장면마다 사진 shots/catplay/)]
//   PC 크기 사진: DESKTOP=1 VP=1600x900 … · 영상: VIDEO=1 (실제 시간 대본 한 바퀴를 shots/catplay/video 에)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const shot = process.argv[2] ?? '';
const [VW, VH] = (process.env.VP || '390x844').split('x').map(Number);
const desktop = process.env.DESKTOP === '1';
const base = process.env.BASE || 'http://localhost:5182';
mkdirSync('shots/catplay', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({
  viewport: { width: VW, height: VH }, deviceScaleFactor: desktop ? 1 : 2, isMobile: !desktop, hasTouch: !desktop,
  ...(process.env.VIDEO ? { recordVideo: { dir: 'shots/catplay/video', size: { width: VW, height: VH } } } : {}),
});
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text()); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto(`${base}/lab/catmove.html?play=1&stats=1`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__play, null, { timeout: 60000, polling: 300 }).catch((e) => { console.log(logs.join('\n')); throw e; });

const P = (fn, ...a) => page.evaluate(([f, a]) => window.__play[f](...a), [fn, a]);
const sim = (n, inp = {}) => P('sim', n, inp);
const deg = (d) => ({ mx: Math.sin(d * Math.PI / 180), mz: Math.cos(d * Math.PI / 180) });
let pic = 0;
async function snap(tag) {
  if (!shot) return;
  await page.waitForTimeout(250);
  const f = `shots/catplay/${shot}-${String(++pic).padStart(2, '0')}-${tag}.png`;
  await page.screenshot({ path: f });
  console.log('사진', f);
}

const results = {};
async function scene(name, fn) {
  await P('meterReset');
  const out = await fn();
  results[name] = { raw: await P('raw'), out };
}

if (process.env.VIDEO) {
  // 실제 시간 한 바퀴: 걸어가 → 식탁 위로 → 컵 치기 → 내려옴 → 뛰기
  await P('reset', 0.6, 0.15, 180);
  await page.waitForTimeout(800);
  await P('script', [
    { n: 50, mz: -1 }, { n: 1, jump: true }, { n: 110 },
    { n: 40, ...deg(-90) }, { n: 1, paw: true }, { n: 150 },
    { n: 50, ...deg(0) }, { n: 1, jump: true }, { n: 90 }, { n: 80, ...deg(0), run: true }, { n: 70 },
  ]);
  while (await P('scriptLeft') > 0) await page.waitForTimeout(250);
  await page.waitForTimeout(800);
  console.log('영상 끝: 컵', JSON.stringify(await P('prop', 'cup1')), '고양이', JSON.stringify(await sim(0)));
} else {
  await scene('걷기→멈춤', async () => {
    await P('reset', -1.2, 1.6, 180);
    await snap('start');
    await sim(100, deg(180)); await snap('walk');
    return sim(90);
  });
  await scene('뛰기→멈춤', async () => {
    await P('reset', -1.2, 1.9, 180);
    await sim(110, { ...deg(180), run: true }); await snap('run');
    return sim(120);
  });
  await scene('제자리 돌기', async () => {
    await P('reset', -0.9, 0.0, 180);
    await sim(40, deg(90)); await snap('turn');
    await sim(60); await sim(30, deg(-90)); await sim(80);
    return sim(1);
  });
  await scene('걸으며 돌기', async () => {
    await P('reset', -0.4, 0.3, 0);
    for (let a = 0; a < 360; a += 6) await sim(6, deg(a));
    return sim(90);
  });
  await scene('식탁 오르기', async () => {
    await P('reset', 0.6, 0.0, 180);
    const r = await sim(1, { jump: true });
    await sim(16); await snap('takeoff');
    await sim(16); await snap('air');
    await sim(80); await snap('on-table');
    return { plan: r.jump, end: await sim(1) };
  });
  await scene('식탁 컵 치기', async () => {
    await P('reset', 0.40, -0.95, -90, 0.75);
    await sim(1, { paw: true }); await sim(24); await snap('swipe');
    await sim(160); await snap('cup-fell');
    return { cup: await P('prop', 'cup1') };
  });
  await scene('식탁 내려오기', async () => {
    await P('reset', 0.6, -1.0, 0, 0.75);
    await sim(70, deg(0));
    const r = await sim(1, { jump: true });
    await sim(30); await snap('down');
    await sim(70);
    return { plan: r.jump, end: await sim(1) };
  });
  await scene('소파 앉는 면·등받이', async () => {
    await P('reset', -1.15, 0.0, -90);
    const a = await sim(1, { jump: true }); await sim(100);
    await sim(30, deg(-90)); await sim(40); // 앉는 면에 옆으로 내려앉음 → 등받이 쪽으로 돌기
    const b = await sim(1, { jump: true }); await sim(30); await snap('sofa-back-air'); await sim(80); await snap('sofa-back');
    return { seat: a.jump, back: b.jump, end: await sim(1) };
  });
  await scene('TV장 오르기', async () => {
    await P('reset', 1.5, 0.0, 90);
    const r = await sim(1, { jump: true }); await sim(110);
    return { plan: r.jump, end: await sim(1) };
  });
  await scene('제자리 콩', async () => {
    await P('reset', -0.6, -0.5, 0);
    const r = await sim(1, { jump: true }); await sim(80);
    return { plan: r.jump };
  });
  await scene('앉기·식빵', async () => {
    await P('reset', -0.6, -0.5, 0);
    await sim(60 * 14); await snap('loaf');
    await sim(60, deg(0));
    return sim(1);
  });
  // 끝: 기본 시점 사진(고양이 눈높이)
  await P('reset', -0.3, 0.4, 146); await sim(5); await snap('view');
}

// ---- 표 ----
const LIM = { slide: 8, pen: 1.5, land: 2.0 }; // cm/s · cm · cm
let bad = 0;
for (const [k, r] of Object.entries(results)) {
  console.log(`\n== ${k}`);
  for (const [m, v] of Object.entries(r.raw.modes)) {
    const flag = (v.p95 * 100 > LIM.slide ? ' !!미끄러짐' : '') + (v.pen * 100 > LIM.pen ? ' !!뚫음' : '');
    if (flag) bad++;
    console.log(`  ${m.padEnd(8)} 미끄러짐 최대 ${(v.max * 100).toFixed(1).padStart(5)} · 95% ${(v.p95 * 100).toFixed(1).padStart(5)} cm/s · 뚫음 ${(v.pen * 100).toFixed(1)} cm${v.penAt ? '(' + v.penAt + ')' : ''}${flag}`);
  }
  for (const l of r.raw.lands) {
    const e = Math.max(...l.front.map(Math.abs)) * 100;
    if (e > LIM.land) bad++;
    console.log(`  착지 낙차 ${l.drop.toFixed(2)} m · 앞발 높이 ${l.front.map((v) => (v * 100).toFixed(1)).join(' / ')} cm · 자리 오차 ${(l.err * 100).toFixed(1)} cm${e > LIM.land ? ' !!착지' : ''}`);
  }
  if (r.out) console.log('  ' + JSON.stringify(r.out));
}
if (logs.length) console.log('\n콘솔:\n' + logs.slice(0, 20).join('\n'));
const v = page.video();
await ctx.close();
if (v) console.log('영상', await v.path());
await browser.close();
console.log(bad ? `\n실패 ${bad}개` : '\n모두 통과');
process.exit(bad ? 1 : 0);

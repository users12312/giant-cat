// 넘어뜨리기 손맛 시험(11-23 사장님 '물건이 안 떨어져'): 처음 하는 사람(방석에서 앞으로 2초 걷고 F 몇 번)이 5초 안에 하나는 떨어뜨림 ·
// 앞발 돕기(낮은 상 옆에서 F 한 번) · 몸으로 밀기(협탁 위 머그) · 못 넘기는 물건(아기 → 의자: 꿈쩍 않음 + '조금만 더 커지면…').
// 처음 5초 프레임(PC 1600×900) → shots/topple/f00.png… + strip.png(한 장에 모음). 사용: BASE=http://localhost:5192 node tools/house-topple-test.mjs
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5192';
mkdirSync('shots/topple', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (name, ok, v) => { if (!ok) fails++; console.log(`${ok ? '통과' : '실패'} · ${name}${v === undefined ? '' : ' → ' + JSON.stringify(v)}`); };
async function open(q = '') {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${base}/lab/house.html?play=1&fs=0${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
  return { ctx, page, errs };
}
// 제자리에서 10 cm 넘게 내려온(떨어진) 작은 물건
const DOWN = `(() => { const h = window.__house, big = new Set(h.physics.items().filter((i) => i.big).map((i) => i.id));
  return h.physics.propsDown().filter((p) => !big.has(p.id) && p.home.y - p.pos.y > 0.1).map((p) => p.id); })()`;

// ---- 1) 처음 하는 사람: 진짜 키보드(W 2초 → F 네 번), 집사 있음 ----
{
  const { ctx, page, errs } = await open();
  await page.waitForTimeout(1200);
  const frames = [];
  const shot = async () => { const f = `shots/topple/f${String(frames.length).padStart(2, '0')}.png`; await page.screenshot({ path: f }); frames.push(f); };
  await shot();
  const t0 = Date.now(); let first = null;
  const look = async () => { const d = await page.evaluate(DOWN); if (d.length && first === null) first = { t: +((Date.now() - t0) / 1000).toFixed(1), ids: d }; };
  await page.keyboard.down('w');
  while (Date.now() - t0 < 2000) { await page.waitForTimeout(380); await shot(); }
  await page.keyboard.up('w');
  for (let i = 0; i < 4 && Date.now() - t0 < 5000; i++) { await page.keyboard.press('f'); await page.waitForTimeout(420); await shot(); await look(); }
  while (Date.now() - t0 < 5000) { await page.waitForTimeout(300); await look(); }
  const st = await page.evaluate(() => window.__house.round.stats());
  check('처음 하는 사람이 5초 안에 하나는 떨어뜨림', !!first && first.t <= 5.2, { first, gauge: st.ratio });
  // 프레임을 한 장으로(2열)
  const imgs = frames.map((f) => 'data:image/png;base64,' + readFileSync(f).toString('base64'));
  const sp = await ctx.newPage(); await sp.setViewportSize({ width: 1600, height: 450 * Math.ceil(imgs.length / 2) });
  await sp.setContent(`<body style="margin:0;display:grid;grid-template-columns:800px 800px">${imgs.map((s) => `<img src="${s}" style="width:800px;height:450px">`).join('')}</body>`);
  await sp.screenshot({ path: 'shots/topple/strip.png', fullPage: true });
  console.log(errs.join('\n') || 'no errors');
  await ctx.close();
}

// ---- 2) 앞발 돕기 · 몸으로 밀기 · 못 넘기는 물건(계산 걸음을 직접 돌림) ----
{
  const { ctx, page, errs } = await open('&butler=0');
  const r = await page.evaluate(() => {
    const h = window.__house, P = h.player, it = (id) => h.physics.items().find((i) => i.id === id);
    h.manual = true;
    const out = {};
    // (가) 낮은 상 옆, 물건이 정면에서 비껴 있어도 F 한 번 → 떨어짐
    P.reset(-1.12, 0.80, 50, 0); P.sim(5);
    const y0 = it('mug2').y; P.sim(1, { paw: true }); P.sim(150);
    out.assist = { mugDrop: +(y0 - it('mug2').y).toFixed(2), broken: it('mug2').broken };
    // (나) 협탁 위를 걸어 머그를 밀어 떨어뜨림
    // 시작 자리를 ±2 cm 옮겨도 늘 떨어져야 함(11-26: 1 cm 차이로 머그가 튕겨 날거나 옆으로 빠지던 것)
    out.bump = { mugY: [] };
    for (const o of [0, -0.02, -0.01, 0.01, 0.02]) {
      h.physics.restoreAll(); P.reset(-1.34 + o, 1.91 + o / 2, 90, 0.505); P.sim(5);
      P.sim(60, { mx: 1, mz: 0 }); P.sim(120); // 협탁 윗면 0.505 + 머그 반 높이 = 0.55 → 0.43 아래면 떨어진 것
      out.bump.mugY.push(+it('mug').y.toFixed(2));
    }
    return out;
  });
  check('앞발 돕기: 비껴 있는 머그도 F 한 번에 떨어짐', r.assist.mugDrop > 0.1, r.assist);
  check('몸으로 밀기: 협탁 위 머그가 밀려 떨어짐(시작 ±2 cm 다섯 번)', r.bump.mugY.every((y) => y < 0.43), r.bump);
  // (다) 실제 화면(PC): 아기가 의자(고양이 크기부터)로 걸어감 → 꿈쩍 않음 + '조금만 더 커지면…' 말풍선이 보임
  await page.evaluate(() => { const h = window.__house; h.manual = false; h.physics.restoreAll(); h.grow.reset(); h.player.reset(3.12, -0.4, 90, 0); });
  await page.waitForTimeout(600);
  const c0 = await page.evaluate(() => window.__house.physics.items().find((i) => i.id === 'chair1'));
  await page.keyboard.down('w'); await page.waitForTimeout(900);
  const say = await page.evaluate(() => { const e = document.querySelector('.hg-say'); const cs = e && getComputedStyle(e); return { on: !!e?.classList.contains('on'), text: e?.textContent, vis: cs ? +cs.opacity : 0 }; });
  await page.screenshot({ path: 'shots/topple/bubble.png' });
  await page.keyboard.up('w');
  const c1 = await page.evaluate(() => window.__house.physics.items().find((i) => i.id === 'chair1'));
  const moved = +Math.hypot(c1.x - c0.x, c1.z - c0.z).toFixed(3);
  check('못 넘기는 의자: 꿈쩍 않음 + 말풍선 보임(PC)', c1.locked && moved < 0.01 && say.on && say.vis > 0.5 && /커지면/.test(say.text), { say, moved, locked: c1.locked });
  console.log(errs.join('\n') || 'no errors');
  await ctx.close();
}
await browser.close();
console.log(fails ? `\n실패 ${fails}개` : '\n모두 통과');
process.exitCode = fails ? 1 : 0;

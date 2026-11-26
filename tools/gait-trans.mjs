// 걸음 이음매 사진 띠(11-26 걸음·뛰기 구분): 서기 → 걷기 → Shift 뛰기 → 손 놓기(멈춤) / 걸으며 90° 돌기 / 뛰며 돌기.
// 고양이 옆(세상 기준 고정 방향)에서 따라가며 5프레임마다 한 칸 + 상태별 디딘 발 미끄러짐·튐(catMeter).
// 결과: shots/gait/<tag>-<pc|phone>-s<단계>-trans-<seq>.png
// 사용: BASE=http://localhost:5291 TAG=after [VP=390x844] [SEQS=go,turn,runturn] node tools/gait-trans.mjs [단계 0 1 2]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5291', tag = process.env.TAG || 'shot';
const [VW, VH] = (process.env.VP || '1600x900').split('x').map(Number);
const phone = VW < VH, dev = phone ? 'phone' : 'pc', EVERY = Number(process.env.EVERY || 5);
const stages = process.argv.slice(2).length ? process.argv.slice(2).map(Number) : [0, 2];
mkdirSync('shots/gait', { recursive: true });
// 입력 대본: [프레임 수, 가는 방향(도, 세상), 뛰기]  (방향 null = 손 놓음). 방향이 [a, b] 면 그 사이를 고르게 돎
const SEQ = {
  go: [[20, null], [70, 90], [60, 90, true], [50, null]],
  turn: [[10, null], [50, 90], [70, [90, 0]], [40, 0], [30, null]],
  runturn: [[10, null], [40, 90, true], [40, [90, 30], true], [20, 30, true], [30, null]],
};
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const st of stages) {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(`${base}/lab/house.html?play=1&butler=0&fs=0&stage=${st}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
  await page.waitForTimeout(4500);
  const H = (code, ...a) => page.evaluate(([c, a]) => new Function('h', 'a', c)(window.__house, a), [code, a]);
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const ks = [0.4, 0.7, 1][st];
  for (const name of (process.env.SEQS || 'go,turn,runturn').split(',')) {
    await H(`h.manual = true; h.player.reset(-2.6, -0.6, 90, 0); h.player.sim(30, {}); h.player.meter.reset();`);
    const shots = [];
    let fr = 0;
    for (const [n, dir, run] of SEQ[name]) {
      for (let i = 0; i < n; i++) {
        let inp = '{}';
        if (dir !== null) { const a = (Array.isArray(dir) ? dir[0] + (dir[1] - dir[0]) * i / n : dir) * Math.PI / 180; inp = `{ mx: ${Math.sin(a)}, mz: ${Math.cos(a)}, run: ${!!run} }`; }
        await H(`h.player.sim(1, ${inp});`);
        if (fr++ % EVERY) continue;
        const info = await H(`const s = h.player.state, ks = a[0];
          h.peek = { x: s.x, y: s.ground + 0.08 * ks / 0.4, z: s.z, d: (a[2] ? 1.05 : 0.75) * ks / 0.4 * (a[1] === 'turn' ? 1.2 : 1), yaw: a[1] === 'turn' ? Math.PI - 0.6 : Math.PI, pitch: a[1] === 'turn' ? 0.5 : 0.1 };
          return { ph: s.walkPhase.toFixed(2), v: s.speed.toFixed(2), m: s.mode, an: h.player.animNames() };`, ks, name, phone);
        await frame();
        const cw = phone ? VW : 800, chh = phone ? Math.round(VW * 0.8) : 450;
        const img = (await page.screenshot({ type: 'jpeg', quality: 80, clip: { x: (VW - cw) / 2, y: (VH - chh) / 2, width: cw, height: chh } })).toString('base64');
        shots.push({ ...info, img, f: fr - 1 });
      }
    }
    const raw = await H(`const r = h.player.meter.raw().modes; const o = {}; for (const k in r) o[k] = [(r[k].p95 * 100).toFixed(1), (r[k].max * 100).toFixed(1), r[k].jerks]; return o;`);
    const cols = 8, tw = phone ? 300 : 320, th = phone ? 240 : 180;
    const sheet = await browser.newPage({ viewport: { width: tw * cols, height: th * Math.ceil(shots.length / cols) } });
    await sheet.setContent(`<body style="margin:0;background:#222;color:#fff;font:12px sans-serif;display:grid;grid-template-columns:repeat(${cols},${tw}px)">${shots.map((s) => `<div style="position:relative"><img src="data:image/jpeg;base64,${s.img}" style="width:${tw}px;height:${th}px;object-fit:cover;display:block"><b style="position:absolute;left:4px;top:3px;text-shadow:0 0 4px #000">f${s.f} ${s.m} ${s.v}m/s ${s.ph}<br><small>${s.an}</small></b></div>`).join('')}</body>`);
    await sheet.screenshot({ path: `shots/gait/${tag}-${dev}-s${st + 1}-trans-${name}.png`, fullPage: true });
    await sheet.close();
    console.log(`${dev} s${st + 1} ${name}: ` + Object.entries(raw).map(([k, v]) => `${k} 미끄러짐 95% ${v[0]}·최대 ${v[1]} cm/s 튐 ${v[2]}`).join(' | '));
  }
  await ctx.close();
}
await browser.close();

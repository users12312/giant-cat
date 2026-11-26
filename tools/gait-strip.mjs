// 걷기·뛰기 한 보폭 사진 띠(11-26 걸음·뛰기 구분): 고양이를 옆(side)·뒤(back)에서 따라가며 한 바퀴를 10칸으로.
// 걸음은 시험 도구가 직접 돌림(__house.manual = 1/60초씩 sim) → 칸 사이가 정확함. 카메라는 peek 로 고양이를 따라감.
// 결과: shots/gait/<tag>-<pc|phone>-s<단계>-<walk|run>-<side|back>.png (칸마다 프레임·위상·속도·섞인 동작) + 미끄러짐 숫자.
// 사용: BASE=http://localhost:5291 TAG=after [VP=390x844] [VIEWS=side,back] [GAITS=walk,run] node tools/gait-strip.mjs [단계 0 1 2]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5291', tag = process.env.TAG || 'shot';
const [VW, VH] = (process.env.VP || '1600x900').split('x').map(Number);
const phone = VW < VH, dev = phone ? 'phone' : 'pc', N = Number(process.env.N || 10);
const stages = process.argv.slice(2).length ? process.argv.slice(2).map(Number) : [0, 1, 2];
mkdirSync('shots/gait', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
// 달릴 길: 방 서쪽 끝에서 동쪽으로(가구 없는 5 m 넘는 줄). x,z,도
const LANE = { x: -2.3, z: -0.4, yaw: 90 };
for (const st of stages) {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(`${base}/lab/house.html?play=1&butler=0&fs=0&stage=${st}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
  await page.waitForTimeout(4500); // 로딩 화면이 걷힐 때까지
  const H = (code, ...a) => page.evaluate(([c, a]) => new Function('h', 'a', c)(window.__house, a), [code, a]);
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  for (const gait of (process.env.GAITS || 'walk,run').split(',')) {
    for (const view of (process.env.VIEWS || 'side,back').split(',')) {
      await H(`h.manual = true; h.player.reset(${LANE.x}, ${LANE.z}, ${LANE.yaw}, 0); h.player.sim(30, {});`);
      const y = LANE.yaw * Math.PI / 180, inp = `{ mx: ${Math.sin(y)}, mz: ${Math.cos(y)}, run: ${gait === 'run'} }`;
      // 다 붙을 때까지(1.2초) → 위상 0 근처까지 더 감
      await H(`h.player.sim(72, ${inp}); let n = 0; while (n++ < 90 && h.player.state.walkPhase > 0.04) h.player.sim(1, ${inp}); h.player.meter.reset();`);
      const per = await H(`const p0 = h.player.state.walkPhase; h.player.sim(1, ${inp}); return ((h.player.state.walkPhase - p0 + 1) % 1);`);
      const fpc = 1 / per; // 한 바퀴 프레임 수(60fps)
      const every = fpc / N;
      const shots = [];
      let done = 0;
      for (let i = 0; i < N; i++) {
        const want = Math.round(i * every);
        if (want > done) { await H(`h.player.sim(${want - done}, ${inp});`); done = want; }
        const info = await H(`const s = h.player.state, k = a[0], ks = a[1], ph = a[2];
          const d = (k === 'side' ? 0.5 : 0.62) * ks / 0.4 * (ph ? 1.5 : 1), yaw = s.yaw + (k === 'side' ? -Math.PI / 2 : 0);
          h.peek = { x: s.x + (k === 'back' ? Math.sin(s.yaw) * 0.04 * ks / 0.4 : 0), y: s.ground + 0.075 * ks / 0.4, z: s.z + (k === 'back' ? Math.cos(s.yaw) * 0.04 * ks / 0.4 : 0), d, yaw, pitch: k === 'side' ? 0.06 : 0.16 };
          return { ph: s.walkPhase.toFixed(2), v: s.speed.toFixed(2), m: s.mode, an: h.player.animNames() };`, view, [0.4, 0.7, 1][st], phone);
        await frame();
        const cw = phone ? VW : 800, chh = phone ? Math.round(VW * 0.8) : 450;
        const img = (await page.screenshot({ type: 'jpeg', quality: 82, clip: { x: (VW - cw) / 2, y: (VH - chh) / 2, width: cw, height: chh } })).toString('base64');
        shots.push({ ...info, img, f: want });
      }
      if (done < 60) await H(`h.player.sim(${60 - done}, ${inp});`); // 미끄러짐은 1초 넘게 잼
      const slip = await H(`const r = h.player.meter.raw().modes.move; return r ? [(r.p95 * 100).toFixed(1), (r.max * 100).toFixed(1)] : ['-', '-'];`);
      const cols = 5, tw = phone ? 390 : 480, th = phone ? 312 : 270;
      const sheet = await browser.newPage({ viewport: { width: tw * cols, height: th * Math.ceil(N / cols) } });
      await sheet.setContent(`<body style="margin:0;background:#222;color:#fff;font:14px sans-serif;display:grid;grid-template-columns:repeat(${cols},${tw}px)">${shots.map((s) => `<div style="position:relative"><img src="data:image/jpeg;base64,${s.img}" style="width:${tw}px;height:${th}px;object-fit:cover;display:block"><b style="position:absolute;left:6px;top:4px;text-shadow:0 0 4px #000">${dev} s${st + 1} ${gait} ${view} f${s.f} 위상${s.ph} ${s.v}m/s<br><small>${s.an}</small></b></div>`).join('')}</body>`);
      await sheet.screenshot({ path: `shots/gait/${tag}-${dev}-s${st + 1}-${gait}-${view}.png`, fullPage: true });
      await sheet.close();
      console.log(`${dev} s${st + 1} ${gait} ${view}: 한 바퀴 ${fpc.toFixed(1)}프레임(${(60 / fpc).toFixed(2)}Hz) · 속도 ${shots.at(-1).v} m/s · 보폭 ${(Number(shots.at(-1).v) * fpc / 60).toFixed(3)} m · 디딘 발 미끄러짐 95% ${slip[0]} 최대 ${slip[1]} cm/s`);
    }
  }
  await ctx.close();
}
await browser.close();

// 걸음·뛰기 사진 띠(PC 1600×900): 고양이를 옆·3/4 앞에서 가까이(화면 폭 약 40%) 보며 걷기·뛰기 한 보폭을 8칸으로.
// 걸음은 시험 도구가 직접 돌림(__house.manual = 1/60초씩 sim) → 칸 사이가 정확함. 카메라는 peek 로 고양이를 따라감.
// 결과: shots/walk/<tag>-s<단계>-<walk|run>-<side|q34|cam>.png (cam = 게임 카메라 그대로) (칸마다 프레임·위상·속도·섞인 동작).
// 사용: BASE=http://localhost:5194 TAG=before node tools/house-walk-strip.mjs [단계 0·1 …]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5194', tag = process.env.TAG || 'shot';
const stages = process.argv.slice(2).length ? process.argv.slice(2).map(Number) : [0, 1];
mkdirSync('shots/walk', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
// 달릴 길: 방 서쪽 끝에서 동쪽으로(가구 없는 5 m 넘는 줄). x,z,도
const LANE = { x: -2.3, z: -0.4, yaw: 90 };
for (const st of stages) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.goto(`${base}/lab/house.html?play=1&butler=0&fs=0&stage=${st}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  const H = (code, ...a) => page.evaluate(([c, a]) => new Function('h', 'a', c)(window.__house, a), [code, a]);
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  for (const gait of ['walk', 'run']) {
    for (const view of (process.env.VIEWS || 'side,q34,cam').split(',')) {
      await H(`h.manual = true; h.player.reset(${LANE.x}, ${LANE.z}, ${LANE.yaw}, 0); h.player.sim(30, {});`);
      const y = LANE.yaw * Math.PI / 180, inp = `{ mx: ${Math.sin(y)}, mz: ${Math.cos(y)}, run: ${gait === 'run'} }`;
      // 다 붙을 때까지(0.75초) → 위상 0 근처까지 더 감
      await H(`h.player.sim(45, ${inp}); let n = 0; while (n++ < 40 && h.player.state.walkPhase > 0.06) h.player.sim(1, ${inp}); h.player.meter.reset();`);
      const per = await H(`const p0 = h.player.state.walkPhase; h.player.sim(1, ${inp}); return ((h.player.state.walkPhase - p0 + 1) % 1);`);
      const fpc = 1 / per; // 한 바퀴 프레임 수(60fps)
      const every = Math.max(1, Math.round(fpc / 8));
      const shots = [];
      for (let i = 0; i < 8; i++) {
        if (i) await H(`h.player.sim(${every}, ${inp});`);
        const info = await H(`const s = h.player.state, k = a[0], ks = a[1];
          const d = { side: 0.5, q34: 0.62 }[k] * ks / 0.4 * (ks < 0.6 ? 1 : 0.95), yaw = s.yaw + (k === 'side' ? -Math.PI / 2 : Math.PI * 0.78);
          if (k === 'cam') { h.peek = null; return { ph: s.walkPhase.toFixed(2), v: s.speed.toFixed(2), m: s.mode, an: h.player.animNames() }; } // 게임 카메라 그대로(뒤에서)
          h.peek = { x: s.x, y: s.ground + 0.07 * ks / 0.4, z: s.z, d, yaw, pitch: k === 'side' ? 0.08 : 0.22 };
          return { ph: s.walkPhase.toFixed(2), v: s.speed.toFixed(2), m: s.mode, an: h.player.animNames() };`, view, [0.4, 0.8, 1.6, 3][st]);
        await frame();
        const img = (await page.screenshot({ type: 'jpeg', quality: 80, clip: view === 'cam' ? { x: 200, y: 112, width: 1200, height: 675 } : { x: 400, y: 225, width: 800, height: 450 } })).toString('base64');
        shots.push({ ...info, img, f: i * every });
      }
      if (every * 8 < 30) await H(`h.player.sim(${30 - every * 8}, ${inp});`); // 미끄러짐은 반 초 넘게 잼
      const slip = await H(`const r = h.player.meter.raw().modes.move; return r ? [(r.p95 * 100).toFixed(1), (r.max * 100).toFixed(1)] : ['-', '-'];`);
      const sheet = await browser.newPage({ viewport: { width: 1920, height: 540 } });
      await sheet.setContent(`<body style="margin:0;background:#222;color:#fff;font:15px sans-serif;display:grid;grid-template-columns:repeat(4,480px)">${shots.map((s) => `<div style="position:relative"><img src="data:image/jpeg;base64,${s.img}" style="width:480px;display:block"><b style="position:absolute;left:6px;top:4px;text-shadow:0 0 4px #000">${tag} s${st + 1} ${gait} f${s.f} 위상${s.ph} ${s.v}m/s<br>${s.an}</b></div>`).join('')}</body>`);
      await sheet.screenshot({ path: `shots/walk/${tag}-s${st + 1}-${gait}-${view}.png`, fullPage: true });
      await sheet.close();
      console.log(`s${st + 1} ${gait} ${view}: 한 바퀴 ${fpc.toFixed(1)}프레임(${(60 / fpc).toFixed(1)}Hz) · 칸 사이 ${every}프레임 · 속도 ${shots.at(-1).v} · 디딘 발 미끄러짐 95% ${slip[0]} 최대 ${slip[1]} cm/s`);
    }
  }
  await page.close();
}
await browser.close();

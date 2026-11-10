// 성능 재기: 정해진 자리·시점 몇 곳에서 한 프레임 걸리는 시간·그리기 호출·삼각형을 잰다(내 컴퓨터 개발 서버 필요).
// 사용: node tools/perf.mjs [phone|pc|both] [이름]      예) node tools/perf.mjs both before
//   결과는 표로 찍고 shots/perf-<이름>.json 에 저장 → 고치기 전·후를 `node tools/perf.mjs diff before after` 로 비교.
// 재는 법: 화면 맞춤(vsync)을 끄고, 그린 뒤 gl.finish() 로 그래픽 카드가 다 그릴 때까지 기다린 시간을 잰다(= CPU 계산 + GPU 그리기).
//   숫자는 이 컴퓨터 기준이라 폰과 다르다. "고치기 전보다 얼마나 줄었나"를 보는 용도.
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const [mode = 'both', name = 'run', other] = process.argv.slice(2);
const base = process.env.BASE || 'http://localhost:5180';
const SEC = Number(process.env.SEC || 4);
// STRESS=6 처럼 주면 픽셀 비율을 그 값으로 억지로 올려 잰다: 이 컴퓨터 그래픽 카드는 빨라서 보통 크기로는 차이가 안 보이기 때문.
// (폰은 화소당 비용이 곧 프레임 시간이다. 고치기 전·후를 같은 STRESS 로 재면 "화소 하나 그리는 값"이 얼마나 줄었는지 보인다)
const STRESS = Number(process.env.STRESS || 0);
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null; // 장면 골라 재기: ONLY=처음자리,냥님앞

if (mode === 'diff') {
  const a = JSON.parse(readFileSync(`shots/perf-${name}.json`, 'utf8')), b = JSON.parse(readFileSync(`shots/perf-${other}.json`, 'utf8'));
  const rows = [];
  for (const k of Object.keys(a)) if (b[k]) {
    const p = (x, y) => `${x} → ${y} (${y - x >= 0 ? '+' : ''}${Math.round(((y - x) / (x || 1)) * 100)}%)`;
    rows.push({ 장면: k, '프레임ms': p(a[k].frameMs, b[k].frameMs), '그리기ms': p(a[k].renderMs, b[k].renderMs), 호출: p(a[k].calls, b[k].calls), 삼각형: p(a[k].tris, b[k].tris) });
  }
  console.table(rows);
  process.exit(0);
}

// 장면: 주소 뒤에 붙는 값. 혼자 모드(NPC 24명)로 잰다
const SCENES = [
  ['처음자리', ''],
  ['광장북쪽', '&at=0,15&yaw=0'],
  ['광장남쪽', '&at=0,10&yaw=3.14'],
  ['광산입구', '&spot=mine'],
  ['굴안', '&at=-62,17.6&yaw=1.57'],
  ['냥님앞', '&at=0,-19&yaw=0'],
  ['왕냥12배', '&size=12&at=0,-8&yaw=0'],
  ['거대40배', '&size=40&at=0,10&yaw=0'],
];
const DEVICES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, q: 'device=touch' },
  pc: { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, q: 'device=pc' },
};

mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
});
const out = {};
for (const dev of mode === 'both' ? ['phone', 'pc'] : [mode]) {
  const d = DEVICES[dev];
  const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.deviceScaleFactor, isMobile: d.isMobile, hasTouch: d.hasTouch });
  for (const [label, qs] of SCENES.filter(([l]) => !ONLY || ONLY.includes(l))) {
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(`${base}/game.html?stats=1&guide=0&${d.q}${process.env.Q ? `&q=${process.env.Q}` : ''}${qs}`, { waitUntil: 'load' });
    await page.waitForFunction(() => !!window.__dbg, null, { timeout: 30000 });
    await page.waitForTimeout(3500); // 모델·먼 풍경 그림이 다 올 때까지
    const r = await page.evaluate(async ([sec, stress]) => {
      const { renderer } = window.__dbg, gl = renderer.getContext();
      if (stress > 0) { renderer.setPixelRatio(stress); renderer.setSize(innerWidth, innerHeight, false); } // 화소 수를 억지로 늘려 화소당 비용(셰이더)이 드러나게
      const orig = renderer.render.bind(renderer);
      let n = 0, calls = 0, tris = 0;
      const renders = [];
      renderer.render = (s, c) => { const t0 = performance.now(); orig(s, c); gl.finish(); renders.push(performance.now() - t0); n++; calls += renderer.info.render.calls; tris += renderer.info.render.triangles; };
      const frames = [];
      let last = performance.now();
      const end = last + sec * 1000;
      await new Promise((done) => { const f = (t) => { frames.push(t - last); last = t; if (t < end) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
      renderer.render = orig;
      frames.shift(); frames.sort((a, b) => a - b); renders.sort((a, b) => a - b);
      // 위아래 10% 를 뺀 평균: 가끔 튀는 프레임(쓰레기 치우기·셰이더 만들기)에 안 흔들리고, 시계 눈금(0.1ms)보다 곱게 나온다
      const mid = (list) => { const k = Math.floor(list.length * 0.1), cut = list.slice(k, list.length - k); return cut.reduce((s, x) => s + x, 0) / Math.max(1, cut.length); };
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        frameMs: mid(frames), p95: frames[Math.floor(frames.length * 0.95)],
        renderMs: mid(renders), calls: calls / Math.max(1, n), tris: tris / Math.max(1, n),
        px: renderer.getPixelRatio(), prog: renderer.info.programs?.length ?? 0, geo: renderer.info.memory.geometries, tex: renderer.info.memory.textures,
        gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '?',
      };
    }, [SEC, STRESS]);
    const round = (x) => Math.round(x * 100) / 100;
    out[`${dev}/${label}`] = { frameMs: round(r.frameMs), p95: round(r.p95), renderMs: round(r.renderMs), calls: Math.round(r.calls), tris: Math.round(r.tris), px: r.px, prog: r.prog, geo: r.geo, tex: r.tex };
    if (!out.gpu) console.log('그래픽:', r.gpu), (out.gpu = r.gpu);
    if (errs.length) console.log(`[${dev}/${label}] 오류:`, errs.slice(0, 3));
    await page.close();
  }
  await ctx.close();
}
await browser.close();
const gpu = out.gpu; delete out.gpu;
console.table(out);
writeFileSync(`shots/perf-${name}.json`, JSON.stringify(out, null, 1));
console.log(`shots/perf-${name}.json (${gpu})`);

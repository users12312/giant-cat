// 넓힌 집 영상: 고양이가 거실 → 식탁 의자 → 식탁 → 조리대 → 냉장고 위까지 막힘없이(사람 입력과 같은 조작 순서, 실제 시간).
// 사용: BASE=http://localhost:5182 node tools/house2-video.mjs [phone|pc] [plan]   → shots/house2/video/<phone|pc>-route.webm
//   plan = 영상 없이 고정 걸음으로 순서마다 자리만 찍음(순서 고칠 때)
import { chromium } from 'playwright-core';
import { mkdirSync, renameSync } from 'node:fs';
const kind = process.argv[2] ?? 'phone', planOnly = process.argv[3] === 'plan';
const desktop = kind === 'pc';
const [VW, VH] = desktop ? [1600, 900] : [390, 844];
const base = process.env.BASE || 'http://localhost:5182';
mkdirSync('shots/house2/video', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({
  viewport: { width: VW, height: VH }, deviceScaleFactor: desktop ? 1 : 2, isMobile: !desktop, hasTouch: !desktop,
  ...(planOnly ? {} : { recordVideo: { dir: 'shots/house2/video', size: { width: VW, height: VH } } }),
});
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('framenavigated', (f) => { if (f === page.mainFrame()) console.log('이동', f.url()); });
await page.goto(`${base}/lab/house.html?play=1&butler=0&ui=0`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
const H = (code, ...a) => page.evaluate(([c, a]) => new Function('h', 'a', c)(window.__house, a), [code, a]);
// 길(점 따라가기): go = 그 자리로 걸어감(run = 달림) · jump = 그 쪽(도)으로 몸을 돌린 뒤 점프, 착지 높이 g 를 기다림.
// 다른 담당이 동작을 고쳐도 영상이 깨지지 않게, 매 화면 고양이 자리를 보고 입력을 정함(사람이 조이스틱으로 하는 것과 같은 입력만 씀)
const route = [
  { wait: 0.6 },
  { go: [3.57, 0.1], run: true },                  // 거실에서 식탁 쪽으로 달림
  { jump: 180, g: 0.45 },                          // 의자 앉는 면
  { jump: 90, g: 0.72 },                           // 식탁
  { go: [4.4, -1.28] },                            // 식탁 위를 조리대 쪽 끝으로(아빠 머그 옆으로)
  { jump: 180, g: 0.9 },                           // 조리대(틈 건너뛰기)
  { go: [6.74, -1.9], run: true }, { go: [6.74, 0.42] },  // 조리대 따라 → 싱크 앞 띠 → 냉장고 앞
  { jump: 0, g: 1.85 },                            // 냉장고 위
  { turn: -95 }, { wait: 1.5 },
];
const drive = `
  const P = h.player, route = a[0], sim = !!a[1];
  return new Promise((done) => {
    let k = 0, t = 0, jumped = false, log = [];
    const ang = (d) => ({ mx: Math.sin(d * Math.PI / 180), mz: Math.cos(d * Math.PI / 180) });
    const wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v));
    function step() {
      const s = P.state, r = route[k];
      if (!r) { done(log); return true; }
      t += 1 / 60;
      let inp = { mx: 0, mz: 0 }, next = false;
      if (r.wait !== undefined) next = t > r.wait;
      else if (r.go) {
        const dx = r.go[0] - s.x, dz = r.go[1] - s.z, d = Math.hypot(dx, dz);
        if (d < 0.05 || t > 8) next = true;
        else { const m = Math.min(1, d / 0.25 + 0.25); inp = { mx: dx / d * m, mz: dz / d * m, run: !!r.run && d > 0.5 }; }
      } else if (r.turn !== undefined || r.jump !== undefined) {
        const want = (r.jump ?? r.turn) * Math.PI / 180, diff = wrap(want - s.yaw);
        if (!jumped && Math.abs(diff) > 0.12 && t < 3) inp = { ...ang(r.jump ?? r.turn), mx: ang(r.jump ?? r.turn).mx * 0.35, mz: ang(r.jump ?? r.turn).mz * 0.35 };
        else if (r.turn !== undefined) next = true;
        else if (!jumped) { inp = { ...ang(r.jump), jump: true }; jumped = true; t = 0; }
        else if (s.mode === 'move' || s.mode === 'stop' || t > 3) { if (Math.abs(s.ground - r.g) < 0.02 || t > 3) next = true; }
      }
      P.sim(1, inp);
      if (next) { log.push(k + ' ' + JSON.stringify(r) + ' → ' + s.mode + ' ' + s.x.toFixed(2) + ',' + s.z.toFixed(2) + ' g' + s.ground.toFixed(2)); k++; t = 0; jumped = false; }
      return false;
    }
    if (sim) { for (let i = 0; i < 60 * 60; i++) if (step()) return; done(log); }
    else { const f = () => { if (!step()) requestAnimationFrame(f); }; requestAnimationFrame(f); }
  });`;
await H('h.player.reset(1.0, 0.0, 90, 0); h.manual = true;');
if (!planOnly) await page.waitForTimeout(1200);
const log = await H(drive, route, planOnly);
console.log(log.join(String.fromCharCode(10)));
console.log('끝', await H('const s = h.player.state; return s.mode + " " + s.x.toFixed(2) + "," + s.z.toFixed(2) + " g" + s.ground.toFixed(2);'));
const video = page.video();
await ctx.close();
if (video) { const p = await video.path(); const out = `shots/house2/video/${kind}-route.webm`; renameSync(p, out); console.log('영상', out); }
console.log(errs.join('\n') || 'no errors');
await browser.close();

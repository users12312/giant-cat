// 아빠가 고양이를 집어 드는 모습 사진 띠(11-26 ⑤-4): 옆에서(아빠 왼쪽) 느린 화면(performance.now 를 늦춤)으로 다가감 → 무릎·허리 굽힘 → 두 손 가슴·배 밑 → 가슴께로 들어 올림 → 안고 걸음.
// 사용: BASE=http://localhost:5197 node tools/house-pickup-strip.mjs [stage 0|1] [느리게 0.2]  → shots/dad/pick-<stage>-NN.png (+ 숫자: 손바닥과 고양이 배 밑 사이 dy·dxz)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5197';
const stage = Number(process.argv[2] ?? 0), slow = Number(process.argv[3] ?? 0.2);
mkdirSync('shots/dad', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.addInitScript(() => { // 느린 화면: 게임 시계(performance.now)만 늦춤
  const pn = performance.now.bind(performance);
  let base = pn(), off = base, k = 1;
  performance.now = () => off + (pn() - base) * k;
  window.__slow = (v) => { off = performance.now(); base = pn(); k = v; };
});
await page.goto(`${base}/lab/house.html?play=1&fs=0&stage=${stage}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__house && window.__human, null, { timeout: 90000 });
await page.waitForTimeout(500);
const E = (code, ...a) => page.evaluate(([c, a]) => new Function('h', 'u', 'a', c)(window.__house, window.__human, a), [code, a]);
await E('u.brain.skipCalm(); h.player.reset(0.6, 0.2, 200, 0.012); u.brain.mover.pos.set(-0.4, 0, 0.9); u.brain.mover.yaw = 2.1; u.brain.testChase();');
// 옆 카메라(아빠 왼쪽에서 아빠·고양이 가운데를 봄) + 숫자
const cam = `const r = u.root, y = r.rotation.y, c = h.player.state, mx = (r.position.x + c.x) / 2, mz = (r.position.z + c.z) / 2;
  h.peek = { x: mx, y: 0.75, z: mz, d: 2.3, yaw: y - Math.PI / 2 - 0.35, pitch: 0.08 };
  const L = u.body.bones.palmL.getWorldPosition(r.position.clone()), R = u.body.bones.palmR.getWorldPosition(r.position.clone()), m = L.clone().add(R).multiplyScalar(0.5);
  const [pf, pb] = h.player.holdPoints(), pm = pf.clone().add(pb).multiplyScalar(0.5);
  // 손바닥 가운데 ↔ 고양이 배 밑 받침점 가운데(m): 위아래 dy(+ = 손이 위) · 옆 dxz
  return { mood: u.mood(), step: u.brain.stepName(), held: h.player.held, catY: +c.y.toFixed(3), dy: +(m.y - pm.y).toFixed(3), dxz: +Math.hypot(m.x - pm.x, m.z - pm.z).toFixed(3), spread: +L.distanceTo(R).toFixed(3) };`;
let k = 0, t0 = 0, started = false;
for (let i = 0; i < 400 && k < 40; i++) {
  const st = await E(cam);
  if (!started && (st.mood === 'grab' || st.mood === 'chase')) { started = true; await page.evaluate((v) => window.__slow(v), slow); t0 = Date.now(); }
  if (started) {
    await page.screenshot({ path: `shots/dad/pick-${stage}-${String(++k).padStart(2, '0')}.png` });
    console.log(k, ((Date.now() - t0) / 1000 * slow).toFixed(2) + 's', JSON.stringify(st));
    if (st.mood === 'pet' && st.step === 'go') break;
  }
  await page.waitForTimeout(started ? 260 : 100);
}
// 방석에 내려놓기: 빨리 감았다가 쭈그리는 순간부터 다시 느리게
await page.evaluate(() => window.__slow(1));
for (let i = 0; i < 200; i++) { const st = await E(cam); if (st.mood === 'pet' && st.step === 'Crouch_Idle_Loop') break; await page.waitForTimeout(50); }
await page.evaluate((v) => window.__slow(v), slow);
for (let i = 0; i < 10; i++) {
  const st = await E(cam);
  await page.screenshot({ path: `shots/dad/pick-${stage}-down${i}.png` });
  console.log('down', i, JSON.stringify(st));
  await page.waitForTimeout(300);
}
if (errs.length) console.log(errs.join('\n'));
await browser.close();

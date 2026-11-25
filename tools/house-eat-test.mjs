// 먹기 시험(11-26 ④, lab/house/catEat.ts): 떨어뜨린 먹을 것 옆에서 F → 앞발 대신 고개 숙여 먹음 · 물건 사라짐 · 크기 게이지 += eat · 아빠 치울 목록에서 빠짐 ·
// 떨어지지 않은 것 옆에선 그냥 앞발 · 새 판이면 돌아옴. 사진(PC 1600×900): 먹는 중 shots/more/eat.png
// 사용: BASE=http://localhost:5195 node tools/house-eat-test.mjs
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5192';
mkdirSync('shots/more', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (name, ok, v) => { if (!ok) fails++; console.log(`${ok ? '통과' : '실패'} · ${name}${v === undefined ? '' : ' → ' + JSON.stringify(v)}`); };
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${base}/lab/house.html?play=1&fs=0&butler=0`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
await page.waitForTimeout(800);

// 떨어뜨리고(옆으로 밀어 바닥에) 그 옆에 고양이를 세움(몸 가운데에서 20 cm, 물건을 바라봄)
const SETUP = `(id, push, side = 1) => { const h = window.__house, P = h.player, V = h.camera.position.constructor, it = () => h.physics.items().find((i) => i.id === id);
  h.physics.byId(id).push(new V(push[0], 0.3, push[1])); P.sim(150);
  const f = it(), l = Math.hypot(push[0], push[1]), dx = push[0] / l, dz = push[1] / l; // 민 쪽(방 쪽)에 서서 물건을 바라봄
  P.reset(f.x + side * dx * 0.2, f.z + side * dz * 0.2, Math.atan2(-side * dx, -side * dz) * 180 / Math.PI, 0); P.sim(5); // side -1 = 굴러가 벽에 닿은 것은 방 쪽에서
  return { y: +f.y.toFixed(2), can: h.eat.canEat() }; }`;
const r = await page.evaluate(async ([SETUP]) => {
  const h = window.__house, P = h.player, it = (id) => h.physics.items().find((i) => i.id === id), setup = eval(SETUP);
  h.manual = true;
  const out = {};
  // (가) 귤: 낮은 상에서 떨어뜨림 → 옆에서 F → 먹음
  out.prep = setup('tangerine', [-0.8, 0], -1);
  const g0 = h.grow.stats().fill;
  let modes = new Set();
  P.sim(1, { paw: true }); for (let i = 0; i < 70; i++) { P.sim(1); modes.add(P.state.mode); }
  out.eat = { eaten: it('tangerine').eaten, gain: +(h.grow.stats().fill - g0).toFixed(2), swiped: modes.has('swipe'), inDown: h.physics.propsDown().some((p) => p.id === 'tangerine') };
  // (나) 생선: 조리대에서 떨어뜨림 → 먹음
  out.prep2 = setup('fish1', [0, 1.6]);
  const g1 = h.grow.stats().fill;
  P.sim(1, { paw: true }); P.sim(70);
  out.fish = { eaten: it('fish1').eaten, gain: +(h.grow.stats().fill - g1).toFixed(2) };
  // (다) 떨어지지 않은 사과(식탁 위)·먹을 것 아닌 것 옆: F = 그냥 앞발
  h.physics.restoreAll(); P.reset(-1.3, 0.97, 90, 0); P.sim(5);
  modes = new Set(); P.sim(1, { paw: true }); for (let i = 0; i < 30; i++) { P.sim(1); modes.add(P.state.mode); }
  out.paw = { swiped: modes.has('swipe'), can: h.eat.canEat() };
  // (라) 새 판: 먹은 것이 돌아옴
  out.back = { tangerine: !it('tangerine').eaten && !it('tangerine').broken, fish: !it('fish1').eaten };
  h.manual = false;
  return out;
}, [SETUP]);
check('귤: 떨어뜨린 뒤 옆에서 F → 먹음(앞발 안 침) · 게이지 +1.5 · 아빠 치울 목록에서 빠짐', r.prep.can === 'tangerine' && r.eat.eaten && !r.eat.swiped && Math.abs(r.eat.gain - 1.5) < 0.01 && !r.eat.inDown, r);
check('생선: 조리대에서 떨어뜨린 뒤 F → 먹음 · 게이지 +3', r.fish.eaten && Math.abs(r.fish.gain - 3) < 0.01, { prep: r.prep2, fish: r.fish });
check('먹을 것이 없으면 F = 그냥 앞발', r.paw.swiped && r.paw.can === null, r.paw);
check('새 판이면 먹은 것이 제자리로', r.back.tangerine && r.back.fish, r.back);
// (마) 진짜 키보드(PC): 조리대 생선을 떨어뜨리고 F → 먹는 중 사진(귤처럼 구르는 것은 자리가 들쭉날쭉이라 생선으로)
const pre = await page.evaluate(([SETUP]) => { const h = window.__house; h.manual = true; h.grow.reset(); h.physics.restoreAll(); const r = eval(SETUP)('fish2', [0, 1.6]); h.manual = false; return { ...r, cat: [h.player.state.x, h.player.state.z, h.player.state.mode] }; }, [SETUP]);
if (process.env.DEBUG) console.log(pre, await page.evaluate(() => { const s = window.__house.player.state; return [s.x, s.z, s.mode, window.__house.eat.canEat()]; }));
await page.waitForTimeout(300);
await page.keyboard.press('f');
await page.evaluate(() => { const h = window.__house, s = h.player.state; h.peek = { x: s.x + Math.sin(s.yaw) * 0.1, y: 0.08, z: s.z + Math.cos(s.yaw) * 0.1, d: 0.75, yaw: s.yaw - Math.PI / 2, pitch: 0.12 }; }); // 옆에서
await page.waitForTimeout(420);
await page.screenshot({ path: 'shots/more/eat.png' });
await page.evaluate(() => { window.__house.peek = null; });
await page.waitForTimeout(900);
const k = await page.evaluate(() => ({ eaten: window.__house.physics.items().find((i) => i.id === 'fish2').eaten, pop: document.querySelector('.hr-pop')?.textContent }));
check('진짜 키보드 F 로 먹음 + 냠!', k.eaten && /냠/.test(k.pop ?? ''), k);
console.log(errs.join('\n') || 'no errors');
await browser.close();
console.log(fails ? `\n실패 ${fails}개` : '\n모두 통과');
process.exitCode = fails ? 1 : 0;

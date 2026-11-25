// 아빠 묶음 시험(11-26 ⑤, 실제 시간): 높은 곳에선 못 잡음(올려다봄·의자·포기) · 좁은 틈은 들여다보기만 · 상자는 근처를 뒤져 찾아냄 ·
// 잡히면 손해(안겨 있는 동안 시계 흐름 · 근처 물건을 닫힌 수납장에 치움 · 경계도 오름) · 경계도가 조용하면 내려감. 사진 shots/dad/<장면>-NN-<기분>.png
// 사용: BASE=http://localhost:5197 node tools/house-dad-test.mjs [fridge|tower|narrow|box|catch|alert|all]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5197';
const which = process.argv[2] ?? 'all';
mkdirSync('shots/dad', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let ok = 0, n = 0;
const check = (name, pass, info) => { n++; if (pass) ok++; console.log(`${pass ? '통과' : '실패'} · ${name}${info ? ' → ' + JSON.stringify(info) : ''}`); };

async function open() {
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${base}/lab/house.html?play=1&fs=0`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__house && window.__human, null, { timeout: 90000 });
  await page.waitForTimeout(500);
  return { page, errs };
}
const E = (page, code, ...a) => page.evaluate(([c, a]) => new Function('h', 'u', 'a', c)(window.__house, window.__human, a), [code, a]);
/** 고양이·아빠를 놓고 '말썽 직후 봄'으로 쫓기 시작 */
const setup = (page, cat, dad) => E(page, `const [c, d] = a; u.brain.skipCalm(); h.player.reset(c[0], c[1], c[2], c[3]); u.brain.mover.pos.set(d[0], 0, d[1]); u.brain.mover.yaw = d[2]; u.brain.testChase();`, cat, dad);
const state = (page) => E(page, `const s = h.player.state, p = u.root.position; return { mood: u.mood(), cat: [+s.x.toFixed(2), +s.z.toFixed(2), +s.ground.toFixed(2)], dad: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)], held: h.player.held, alert: +u.brain.alert().toFixed(2), t: +h.round.stats().t.toFixed(1), stowed: h.physics.items().filter((i) => i.eaten).length };`);
/** secs 초 동안 기분이 바뀔 때마다 사진·기록 */
async function watch(page, name, secs, cam, every = Number(process.env.EVERY || 0)) {
  const moods = [], log = [];
  let last = '', k = 0, nextShot = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < secs * 1000) {
    const st = await state(page);
    log.push(st);
    if (st.mood !== last) {
      moods.push(st.mood); last = st.mood;
      console.log(`  ${((Date.now() - t0) / 1000).toFixed(1)}s ${JSON.stringify(st)}`);
      if (cam) await E(page, cam);
      await page.screenshot({ path: `shots/dad/${name}-${String(++k).padStart(2, '0')}-${st.mood}.png` });
    } else if (every && Date.now() - t0 > nextShot) { if (cam) await E(page, cam); await page.screenshot({ path: `shots/dad/${name}-${String(++k).padStart(2, '0')}-${st.mood}.png` }); }
    if (every && Date.now() - t0 > nextShot) nextShot = Date.now() - t0 + every * 1000;
    await page.waitForTimeout(200);
  }
  return { moods, log, last: log[log.length - 1] };
}

if (which === 'fridge' || which === 'all') { // 냉장고 위(1.85) = 의자로도 안 닿음 → 올려다보다 포기, 못 잡음
  const { page, errs } = await open();
  await setup(page, [6.84, 1.0, 270, 1.85], [5.3, 0.4, Math.PI / 2]);
  const r = await watch(page, 'fridge', 16, 'window.__house.peek = { x: 6.2, y: 1.3, z: 0.6, d: 2.6, yaw: Math.PI / 2 + 0.5, pitch: 0.12 }');
  check('냉장고 위: 올려다봄', r.moods.includes('lookup'), r.moods);
  check('냉장고 위: 못 잡음(안기지 않음)', !r.log.some((s) => s.held) && !r.moods.includes('pet'), r.last);
  if (errs.length) console.log(errs.join('\n'));
  await page.close();
}
if (which === 'tower' || which === 'all') { // 캣타워 꼭대기(1.40) = 의자로 닿음 → 의자를 가지러 감(고양이가 그새 내려가면 그만둠)
  const { page, errs } = await open();
  await setup(page, [1.92, 1.97, 180, 1.40], [1.0, 0.6, 0.6]);
  const r = await watch(page, 'tower', 34, 'window.__house.peek = { x: 1.8, y: 0.9, z: 1.5, d: 3.0, yaw: 0.82, pitch: 0.15 }');
  check('캣타워 꼭대기: 올려다본 뒤 의자를 가지러 감', r.moods.includes('lookup') && r.moods.includes('chair'), r.moods);
  check('의자에 올라섬(아빠 발 높이 0.45)', r.log.some((s) => s.dad[1] > 0.4), r.log.map((s) => s.dad[1]).reduce((a, b) => Math.max(a, b), 0));
  if (errs.length) console.log(errs.join('\n'));
  await page.close();
}
if (which === 'narrow' || which === 'all') { // 소파 끝 구석(협탁 뒤) = 들여다보고 손을 넣어 보지만 못 꺼냄
  const { page, errs } = await open();
  await setup(page, [-1.1, 2.3, 90, 0], [-0.6, 0.9, 0]);
  const r = await watch(page, 'narrow', 16, 'window.__house.peek = { x: -1.0, y: 0.5, z: 1.7, d: 2.4, yaw: -0.6, pitch: 0.3 }');
  check('좁은 틈: 들여다봄', r.moods.includes('peek'), r.moods);
  check('좁은 틈: 못 꺼냄', !r.log.some((s) => s.held), r.last);
  if (errs.length) console.log(errs.join('\n'));
  await page.close();
}
if (which === 'box' || which === 'all') { // 택배 상자 = 어디 숨었는지 몰라 근처를 하나씩 뒤짐 → 찾으면 꺼내 안음
  const { page, errs } = await open();
  await setup(page, [1.70, -2.19, 0, 0.008], [0.4, -0.6, Math.PI / 2]);
  const r = await watch(page, 'box', 30, 'window.__house.peek = { x: 1.5, y: 0.6, z: -1.6, d: 2.8, yaw: -2.5, pitch: 0.25 }');
  check('상자: 근처를 뒤짐(search)', r.moods.includes('search'), r.moods);
  check('상자: 찾아내 안음', r.log.some((s) => s.held), r.last);
  if (errs.length) console.log(errs.join('\n'));
  await page.close();
}
if (which === 'catch' || which === 'all') { // 잡히면 손해: 안겨 있는 동안 시계 흐름 · 경계도 오름 · 근처 물건을 수납장에 치움
  const { page, errs } = await open();
  await setup(page, [3.3, 0.35, 90, 0], [2.2, 1.2, 2.2]);
  const a0 = (await state(page)).alert;
  const r = await watch(page, 'catch', 45, 'window.__house.peek = null');
  const heldT = r.log.filter((s) => s.held).map((s) => s.t);
  check('안겨 있는 동안 하루 시계가 흐름', heldT.length > 2 && heldT[heldT.length - 1] - heldT[0] > 1.5, heldT.length ? [heldT[0], heldT[heldT.length - 1]] : []);
  check('잡히면 경계도 오름', r.log.some((s) => s.alert >= a0 + 0.3), [a0, Math.max(...r.log.map((s) => s.alert))]);
  check('잡은 뒤 근처 물건을 닫힌 수납장에 치움', r.moods.includes('stow') && r.last.stowed >= 1, { moods: r.moods, stowed: r.last.stowed });
  if (errs.length) console.log(errs.join('\n'));
  await page.close();
}
if (which === 'alert' || which === 'all') { // 경계도: 큰 소리에 오르고, 숨어 조용하면 내려감
  const { page, errs } = await open();
  await E(page, 'u.brain.skipCalm(); h.player.reset(-1.9, 0.15, 53, 0.07); u.brain.setAlert(0);');
  await E(page, 'const p = u.root.position.clone(); p.x += 0.8; h.player.emitNoise(p, 0.9, "shatter"); h.player.emitNoise(p, 0.9, "shatter");');
  await page.waitForTimeout(400);
  const up = (await state(page)).alert;
  check('큰 소리(말썽)에 경계도 오름', up > 0.15, up);
  await E(page, 'u.brain.setAlert(0.6); h.player.reset(1.70, -2.19, 0, 0.008);'); // 택배 상자 속 = 숨음·조용
  await page.waitForTimeout(12000);
  const down = (await state(page)).alert;
  check('조용히 숨어 있으면 경계도 내려감', down < 0.45, down);
  await page.screenshot({ path: 'shots/dad/alert-hud.png' });
  if (errs.length) console.log(errs.join('\n'));
  await page.close();
}
console.log(`\n${ok}/${n} 통과`);
await browser.close();

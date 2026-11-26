// 아빠 묶음 시험(11-26 ⑤, 실제 시간): 높은 곳에선 못 잡음(올려다봄·의자·포기) · 좁은 틈은 들여다보기만 · 상자는 근처를 뒤져 찾아냄 ·
// 잡히면 손해(안겨 있는 동안 시계 흐름 · 근처 물건을 닫힌 수납장에 치움 · 경계도 오름) · 경계도가 조용하면 내려감. 사진 shots/dad/<장면>-NN-<기분>.png
// 뿌리치기(wriggle): 안 누르면 그대로 안겨 감 · 스페이스 연타(아기 약 8번)·좌우 번갈아(청소년 약 11번 · 어른 약 14번)면 빠져나와 옆으로 뛰어내림 · 빠져나온 뒤 grace(못 봄·못 들음).
// 11-26 실제 크기: 어른(배율 1.0)도 끝까지 잡힘 — 무거워 허리 젖히며 안고 감
//  사진 shots/wriggle/<pc|phone>-*.png (VP=390x844 면 폰: &device=touch, [점프] 단추를 눌러 연타)
// 사용: BASE=http://localhost:5197 [VP=390x844] node tools/house-dad-test.mjs [fridge|tower|narrow|box|catch|alert|wriggle|all]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5197';
const which = process.argv[2] ?? 'all';
mkdirSync('shots/dad', { recursive: true }); mkdirSync('shots/wriggle', { recursive: true });
const [VW, VH] = (process.env.VP || '1600x900').split('x').map(Number), PHONE = VW < 700, TAG = PHONE ? 'phone' : 'pc';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let ok = 0, n = 0;
const check = (name, pass, info) => { n++; if (pass) ok++; console.log(`${pass ? '통과' : '실패'} · ${name}${info ? ' → ' + JSON.stringify(info) : ''}`); };

async function open() {
  const page = await (await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: PHONE ? 2 : 1 })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${base}/lab/house.html?play=1&fs=0${PHONE ? '&device=touch' : ''}`, { waitUntil: 'load' });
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
if (which === 'wriggle' || which === 'all') { // 뿌리치기
  const wst = (page) => E(page, `const s = h.player.state, p = u.root.position; return { mood: u.mood(), held: h.player.held, mode: s.mode, y: +s.y.toFixed(3), g: +s.ground.toFixed(3), cat: [+s.x.toFixed(2), +s.z.toFixed(2)], dadD: +Math.hypot(s.x - p.x, s.z - p.z).toFixed(2), gauge: +h.escape.gauge.toFixed(2), frees: h.escape.frees, grace: +u.brain.graceLeft().toFixed(1), alert: +u.brain.alert().toFixed(2), stowed: h.physics.items().filter((i) => i.eaten).length };`);
  const waitHeld = async (page, secs = 20) => { const t0 = Date.now(); while (Date.now() - t0 < secs * 1000) { if ((await wst(page)).held) return true; await page.waitForTimeout(100); } return false; };
  const shot = (page, nm) => page.screenshot({ path: `shots/wriggle/${TAG}-${nm}.png` });
  /** 한 번 누르기: 'jump' = 스페이스(폰은 [점프] 단추) · 'L'/'R' = 방향키(조이스틱 좌우와 같은 입력값) */
  const press = async (page, k) => {
    if (k === 'jump' && PHONE) { const b = page.locator('.cp-btn.big'); await b.dispatchEvent('pointerdown'); await page.waitForTimeout(60); await b.dispatchEvent('pointerup'); return; }
    const key = k === 'jump' ? 'Space' : k === 'L' ? 'ArrowLeft' : 'ArrowRight';
    await page.keyboard.down(key); await page.waitForTimeout(70); await page.keyboard.up(key);
  };
  { // 1) 안 누르면: 그대로 안겨 방석까지(빠져나오지 않음)
    const { page, errs } = await open();
    await setup(page, [3.3, 0.35, 90, 0], [2.2, 1.2, 2.2]);
    const got = await waitHeld(page);
    const log = []; const t0 = Date.now();
    while (Date.now() - t0 < 30000) { const st = await wst(page); log.push(st); if (!st.held) break; await page.waitForTimeout(200); }
    await page.waitForTimeout(600); const last = await wst(page);
    const span = log.filter((x) => x.held).length * 0.2;
    check('뿌리치기 · 안 누르면 그대로 안겨 감(빠져나오지 않음, 방석에 내려짐)', got && span > 3 && last.frees === 0 && Math.hypot(last.cat[0] + 1.9, last.cat[1] - 0.15) < 0.45, { span, last });
    if (errs.length) console.log(errs.join('\n'));
    await page.close();
  }
  { // 2) 스페이스 연타(아기): 약 8번이면 빠져나와 옆으로 뛰어내림 → 섬 · 걸어 나감 · grace
    const { page, errs } = await open();
    await setup(page, [3.3, 0.35, 90, 0], [2.2, 1.2, 2.2]);
    const got = await waitHeld(page);
    await page.waitForTimeout(1800); // 들어 올려 안고 걷기 시작할 즈음
    await shot(page, 'held');
    let k = 0; const t0 = Date.now();
    while (k < 16 && (await wst(page)).held) { await press(page, 'jump'); k++; await page.waitForTimeout(110); if (k === 5) await shot(page, 'wriggle'); }
    const secs = (Date.now() - t0) / 1000, a = await wst(page);
    await page.waitForTimeout(150); await shot(page, 'leap');
    await page.waitForTimeout(1300); const b = await wst(page); await shot(page, 'landed');
    check(`뿌리치기 · 스페이스 연타 ${k}번(${secs.toFixed(1)}초)에 빠져나옴(아기 약 8번)`, got && !a.held && a.frees === 1 && k >= 7 && k <= 9 && a.mood === 'escaped', { k, a });
    check('뿌리치기 · 옆으로 뛰어내려 섬(공중 아님 · 땅 높이 · 아빠에게서 떨어짐)', b.mode !== 'air' && Math.abs(b.y - b.g) < 0.02 && b.dadD > 0.3, b);
    check('뿌리치기 · 경계도 조금 오름 · 수납장 치우기 없음', b.alert > 0.34 && b.stowed === 0, b);
    check('뿌리치기 · 빠져나온 뒤 grace(다시 못 잡음)', a.grace > 3, a);
    await E(page, 'const s = h.player.state; h.player.script([{ n: 60, mx: Math.sin(s.yaw), mz: Math.cos(s.yaw) }]);'); // 머리 쪽으로 1초 걸어 봄
    const c0 = b.cat; await page.waitForTimeout(1400); const c1 = (await wst(page)).cat;
    check('뿌리치기 · 내려선 뒤 걸어 나감(벽·가구에 안 낌)', Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) > 0.1, { c0, c1 });
    await E(page, 'const p = u.root.position.clone(); p.x += 0.4; h.player.emitNoise(p, 0.9, "shatter");');
    const moods = []; const t1 = Date.now();
    while (Date.now() - t1 < 1200) { moods.push((await wst(page)).mood); await page.waitForTimeout(150); }
    check('뿌리치기 · grace 동안 큰 소리가 나도 안 쫓음', !moods.some((m) => ['hear', 'spot', 'chase', 'grab', 'pet'].includes(m)), [...new Set(moods)]);
    if (errs.length) console.log(errs.join('\n'));
    await page.close();
  }
  { // 3) 청소년: 좌우 번갈아(약 11번) · 몇 번 누르다 멈추면 게이지가 천천히 줄어듦
    const { page, errs } = await open();
    await E(page, 'h.grow.jumpTo(1);');
    await setup(page, [3.3, 0.35, 90, 0], [2.0, 1.2, 2.2]);
    const got = await waitHeld(page);
    await page.waitForTimeout(1500);
    for (let i = 0; i < 4; i++) { await press(page, i % 2 ? 'R' : 'L'); await page.waitForTimeout(90); }
    const g1 = (await wst(page)).gauge; await page.waitForTimeout(1200); const g2 = (await wst(page)).gauge;
    check('뿌리치기 · 멈추면 게이지가 천천히 줄어듦', g1 > 0.2 && g2 < g1 && g2 > 0, [g1, g2]);
    let k = 0;
    while (k < 30 && (await wst(page)).held) { await press(page, k % 2 ? 'R' : 'L'); k++; await page.waitForTimeout(90); if (k === 8) await shot(page, 'big-wriggle'); }
    await page.waitForTimeout(1300); const a = await wst(page); await shot(page, 'big-landed');
    check(`뿌리치기 · 청소년은 좌우 번갈아 ${k}번에 빠져나옴(아기보다 많이)`, got && !a.held && a.frees === 1 && k >= 9 && k <= 13 && a.mode !== 'air', { k, a });
    if (errs.length) console.log(errs.join('\n'));
    await page.close();
  }
  { // 4) 어른(실제 크기): 아빠가 끝까지 잡아 무겁게 안고 감 · 스페이스 연타 약 14번(가장 많이)
    const { page, errs } = await open();
    await E(page, 'h.grow.jumpTo(2);');
    await setup(page, [3.3, 0.35, 90, 0], [2.2, 1.2, 2.2]);
    const got = await waitHeld(page);
    await page.waitForTimeout(1800);
    await shot(page, 'adult-held');
    const mood = (await wst(page)).mood;
    let k = 0;
    while (k < 24 && (await wst(page)).held) { await press(page, 'jump'); k++; await page.waitForTimeout(110); }
    await page.waitForTimeout(1300); const a = await wst(page); await shot(page, 'adult-landed');
    check('어른: 아빠가 끝까지 잡아 안음(못 잡음·뒷걸음 없음)', got && mood === 'pet', { got, mood });
    check(`뿌리치기 · 어른은 스페이스 연타 ${k}번에 빠져나옴(청소년보다 많이)`, got && !a.held && a.frees === 1 && k >= 12 && k <= 16 && a.mode !== 'air', { k, a });
    if (errs.length) console.log(errs.join('\n'));
    await page.close();
  }
}
console.log(`\n${ok}/${n} 통과`);
await browser.close();

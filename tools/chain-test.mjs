// 와르르 장치 시험(11-27, docs/아파트-설계.md 7장 1단계): 거실 장치 3개(식기 건조대 · 식탁 컵 줄 · 상자 탑 → 공 → 생수병 줄)를 진짜 입력으로 건드려
//  연쇄 크기(움직인 물건 수) · 걸린 초 · 동시에 깨어 있는 몸 · 초당 화면 · 삼각형·그리기 를 재고, 사진 줄을 shots/chain/ 에 남김.
//  + 아빠가 하나 치우면 장치 전체가 다시 세워지나(재장전) · [한 판 더] 되돌리기 · 손맛 기록(window.__chainFx: 덩어리 크기·멈칫).
//  빠른 판은 끝난 장치가 저절로 다시 세워진 횟수(다시세움)도 적음.
//  quick = 빠른 판 60초를 '장치를 아는' 봇이 진짜 입력으로 놀아 와르르 간격(와르르 덩어리 사이 초, 가운데값)을 잼.
// 자리 잡기만 시험 손잡이(player.reset)로 하고, 건드리는 건 진짜 키·터치(PC W·F / 폰 조이스틱·[앞발])로.
// 사용: BASE=http://localhost:5278 node tools/chain-test.mjs [perf|devices|quick|all] [pc|phone|both]
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';

const base = process.env.BASE || 'http://localhost:5278';
const EXTRA = process.env.EXTRA ?? ''; // 주소 뒤에 더 붙일 것(예: &rooms=0 = 거실만)
const mode = process.argv[2] ?? 'all', which = process.argv[3] ?? 'both';
const OUT = 'shots/chain';
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, v) => { if (!ok) fails++; console.log(`${ok ? '통과' : '실패'} · ${name}${v === undefined ? '' : ' → ' + JSON.stringify(v)}`); };
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return +(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2).toFixed(1); };

// 장치마다: 고양이 시작 자리(x, z, 방향 도, 발 높이) · 사진 시점(peek) · 어느 조각이 움직이면 방아쇠
const DEVICES = [
  { group: '상자 탑', part: 'boxes', start: [3.45, -2.1, 270, 0], peek: { x: 2.6, y: 0.2, z: -1.4, d: 2.3, yaw: 120, pitch: 26 } }, // 옆(+x, 문 앞)에서 다가감 — 앞은 병 줄
  { group: '식기 건조대', part: 'rack', start: [6.93, -2.06, 0, 0.9], peek: { x: 6.7, y: 0.6, z: -1.4, d: 1.7, yaw: 100, pitch: 14 } },
  { group: '식탁 컵 줄', part: 'cups', start: [4.5, -0.95, -13, 0.72], peek: { x: 4.05, y: 0.4, z: 0.05, d: 1.7, yaw: 160, pitch: 16 } },
];

function installRec() {
  const w = window;
  const r = { f: [], n: 0, t0: performance.now(), on: false };
  const tick = () => { const now = performance.now(); r.n++; if (now - r.t0 >= 250) { if (r.on) r.f.push(+(r.n * 1000 / (now - r.t0)).toFixed(1)); r.n = 0; r.t0 = now; } requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  r.gl = () => { const m = /삼각형 (\d+) · 그리기 (\d+)/.exec(document.getElementById('info')?.textContent ?? ''); return m ? { tris: +m[1], calls: +m[2] } : null; };
  r.awake = () => w.__house.physics.awakeCount();
  w.__rec = r;
}

async function makePage(browser, phone, url) {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(url, { waitUntil: 'load' });
  const cdp = phone ? await ctx.newCDPSession(page) : null;
  return { ctx, page, errs, cdp };
}
/** 입력: 세상 방향(dx,dz)으로 걷기(PC = WASD 조합 / 폰 = 조이스틱 끌기) · 앞발 · 점프 */
function makeIO(page, phone, cdp) {
  let held = [], touching = false;
  const JX = 90, JY = 640;
  return {
    async dir(dx, dz, run = false) {
      const yaw = await page.evaluate(() => (window.__quick?.phase === 'play' ? window.__house : window.__house).player.cam.heading());
      const f = dx * Math.sin(yaw) + dz * Math.cos(yaw), rr = -dx * Math.cos(yaw) + dz * Math.sin(yaw), l = Math.hypot(f, rr);
      if (!phone) {
        const want = l < 0.01 ? [] : [...(f / l > 0.38 ? ['KeyW'] : f / l < -0.38 ? ['KeyS'] : []), ...(rr / l > 0.38 ? ['KeyD'] : rr / l < -0.38 ? ['KeyA'] : []), ...(run ? ['ShiftLeft'] : [])];
        for (const k of held) if (!want.includes(k)) await page.keyboard.up(k);
        for (const k of want) if (!held.includes(k)) await page.keyboard.down(k);
        held = want;
      } else {
        if (l < 0.01) { if (touching) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); touching = false; } return; }
        const R = run ? 60 : 40, p = { x: JX + rr / l * R, y: JY - f / l * R, id: 1 };
        if (!touching) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: JX, y: JY, id: 1 }] }); touching = true; }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
        this.p = p;
      }
    },
    async paw() {
      if (!phone) { await page.keyboard.press('KeyF'); return; }
      const b = await page.locator('.cp-btn', { hasText: '앞발' }).boundingBox(); if (!b) return;
      const pts = touching && this.p ? [this.p] : [];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [...pts, { x: b.x + b.width / 2, y: b.y + b.height / 2, id: 2 }] });
      await wait(60);
      await this.regrip(pts);
    },
    /** 단추 손가락을 뗀 뒤 조이스틱 손가락을 다시 잡음(CDP touchEnd 는 남은 손가락까지 떼어 버려 걷기가 멈춤 → 봇이 높은 곳 길에서 서 버림) */
    async regrip(pts) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      if (!pts.length) return;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: JX, y: JY, id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pts[0]] });
    },
    async jump(hold = 380) { // 꾹 누른 시간 = 높이(톡 누르면 낮게만 뜀)
      if (!phone) { await page.keyboard.down('Space'); await wait(hold); await page.keyboard.up('Space'); return; }
      const b = await page.locator('.cp-btn', { hasText: '점프' }).boundingBox(); if (!b) return;
      const pts = touching && this.p ? [this.p] : [];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [...pts, { x: b.x + b.width / 2, y: b.y + b.height / 2, id: 3 }] });
      await wait(hold);
      await this.regrip(pts);
    },
  };
}

/** 장치 앞에 고양이를 세우고(시험 손잡이) 진짜 입력으로 걸어가 가까이서 앞발 → 방아쇠까지 걸린 초(못 하면 null) */
async function trigger(page, io, D) {
  const [x, z, yaw, g] = D.start;
  await page.evaluate(([x, z, yaw, g]) => window.__house.player.reset(x, z, yaw, g), [x, z, yaw, g]);
  await wait(700);
  const t0 = Date.now(); let trig = null;
  while (Date.now() - t0 < 7000) {
    const s = await page.evaluate((part) => { const q = window.__chain.info().parts.find((p) => p.name === part); return { st: q.state, at: q.at, p: window.__house.player.state }; }, D.part);
    if (s.st !== 'armed') { trig = (Date.now() - t0) / 1000; break; }
    const yr = yaw * Math.PI / 180;
    await io.dir(Math.sin(yr), Math.cos(yr));
    if (Math.hypot(s.at[0] - s.p.x, s.at[2] - s.p.z) < 0.5) await io.paw(); // 가까이 와서 앞발(멀리서 누르면 제자리 휘두름)
    await wait(220);
  }
  await io.dir(0, 0);
  return trig;
}

// ---------------- 그리기·삼각형: 장치 있음/없음(?chain=0) 견주기 ----------------
const VIEWS = { 시작: null, 넓게: { x: 3.2, y: 0.5, z: 0.2, d: 4.2, yaw: 198, pitch: 29 }, 상자탑: DEVICES[0].peek, 건조대: DEVICES[1].peek, 컵줄: DEVICES[2].peek };
async function runPerf(browser, kind) {
  const phone = kind === 'phone', out = {};
  for (const on of [false, true]) {
    const { ctx, page } = await makePage(browser, phone, `${base}/lab/house.html?play=1&fs=0${EXTRA}&stats=1&butler=0${on ? '' : '&chain=0'}${phone ? '&device=touch' : ''}`);
    await page.waitForFunction(() => window.__house, null, { timeout: 120000 });
    await wait(2500);
    await page.evaluate(installRec);
    for (const [name, k] of Object.entries(VIEWS)) {
      await page.evaluate((k) => { window.__house.peek = k ? { ...k, yaw: k.yaw * Math.PI / 180, pitch: k.pitch * Math.PI / 180 } : null; }, k);
      await wait(700);
      const all = await page.evaluate(() => window.__rec.gl());
      await page.evaluate(() => { window.__house.player.cat.root.visible = false; });
      await wait(700);
      const world = await page.evaluate(() => window.__rec.gl());
      await page.evaluate(() => { window.__house.player.cat.root.visible = true; });
      (out[name] ??= {})[on ? '장치' : '없음'] = `그리기 ${all.calls} · 세상 삼각형 ${world.tris}`;
      if (on) check(`${kind} ${name} 시점: 세상 삼각형 5만 이하 · 그리기 100 이하`, world.tris <= 50000 && all.calls <= 100, { all, world });
    }
    await ctx.close();
  }
  console.table(out);
  return out;
}

// ---------------- 장치 하나씩 ----------------
async function runDevices(browser, kind) {
  const phone = kind === 'phone';
  const { ctx, page, errs, cdp } = await makePage(browser, phone, `${base}/lab/house.html?play=1&fs=0${EXTRA}&stats=1&butler=0${phone ? '&device=touch' : ''}`);
  await page.waitForFunction(() => window.__house && window.__chain, null, { timeout: 120000 });
  await wait(2500);
  await page.evaluate(installRec);
  const io = makeIO(page, phone, cdp);
  const base0 = await page.evaluate(() => { window.__house.peek = { x: 3.2, y: 0.5, z: 0.2, d: 4.2, yaw: Math.PI * 1.1, pitch: 0.5 }; return null; });
  void base0; await wait(600);
  const gl0 = await page.evaluate(() => window.__rec.gl());
  await page.evaluate(() => { window.__house.peek = null; });
  const rows = [];
  for (const D of DEVICES) {
    const trig = await trigger(page, io, D);
    // 무너지는 동안: 시점 고정 사진 줄 + 초당 화면·깨어 있는 몸·그리기
    await page.evaluate((k) => { const r = window.__rec; r.f = []; r.on = true; window.__house.peek = { ...k, yaw: k.yaw * Math.PI / 180, pitch: k.pitch * Math.PI / 180 }; }, D.peek);
    let awakeMax = 0, glMax = { tris: 0, calls: 0 }, shotN = 0;
    const tA = Date.now();
    while (Date.now() - tA < 13000) {
      const s = await page.evaluate((grp) => ({ run: window.__chain.info().runs.find((r) => r.group === grp), aw: window.__rec.awake(), gl: window.__rec.gl() }), D.group);
      awakeMax = Math.max(awakeMax, s.aw);
      if (s.gl) glMax = { tris: Math.max(glMax.tris, s.gl.tris), calls: Math.max(glMax.calls, s.gl.calls) };
      if (shotN < 6 && Date.now() - tA > shotN * 380) await page.screenshot({ path: `${OUT}/${kind}-${D.part}-${shotN++}.png` });
      if (s.run && shotN >= 6) break;
      await wait(120);
    }
    const info = await page.evaluate((grp) => { const r = window.__rec; r.on = false; return { run: window.__chain.info().runs.find((x) => x.group === grp) ?? null, f: r.f, parts: window.__chain.info().parts.filter((p) => p.group === grp) }; }, D.group);
    const fps = info.f.length ? { min: Math.min(...info.f), avg: +(info.f.reduce((a, b) => a + b, 0) / info.f.length).toFixed(1) } : null;
    await page.screenshot({ path: `${OUT}/${kind}-${D.part}-end.png` });
    const row = { 장치: D.group, 방아쇠초: trig, 연쇄: info.run ? `${info.run.moved}/${info.run.total}` : '-', 걸린초: info.run?.dur ?? null, 조각: info.run?.parts.join('→') ?? '-', 깨어있는몸최대: awakeMax, 장치몸최대: info.run?.awakeMax ?? null, fps, 그리기최대: glMax.calls, 삼각형최대: glMax.tris };
    rows.push(row);
    check(`${kind} ${D.group}: 진짜 입력으로 방아쇠 · 연쇄 절반 넘게 · 깨어 있는 몸 30 이하`, trig !== null && info.run && info.run.moved >= info.run.total * 0.5 && (info.run.awakeMax ?? 99) <= 30, row);
    // 아빠가 하나 치움 → 장치 전체 재장전(고양이는 비켜 둠)
    await page.evaluate(() => window.__house.player.reset(-1.9, 0.15, 0, 0.07));
    const re = await page.evaluate((grp) => {
      const c = window.__chain, h = window.__house, mine = c.info().parts.filter((p) => p.group === grp).map((p) => p.name);
      const ids = c.ids(), its = h.physics.items().filter((i) => ids.includes(i.id));
      const moved = its.find((i) => i.toppled || i.broken);
      if (moved) { h.physics.carryProp(moved.id, null); h.human.restoreProp(moved.id); }
      return { id: moved?.id ?? null, states: c.info().parts.filter((p) => mine.includes(p.name)).map((p) => p.state), moved: c.info().parts.filter((p) => mine.includes(p.name)).reduce((a, p) => a + p.moved, 0) };
    }, D.group);
    if (process.env.DBG) for (let i = 0; i < 8; i++) { console.log('re', JSON.stringify(await page.evaluate((grp) => { const c = window.__chain, h = window.__house; const p = c.info().parts.find((q) => q.group === grp); return [p.state, p.moved, c.ids().filter((id) => c.info().parts.some((q) => q.group === grp)).map((id) => h.physics.bodyOf(id)).filter((x) => x && x.body.sleepState === 0).map((x) => [x.id, +x.body.velocity.length().toFixed(2), +x.body.position.x.toFixed(2), +x.body.position.y.toFixed(2), +x.body.position.z.toFixed(2)]).slice(0, 6), h.player.state.x.toFixed(2), h.player.state.z.toFixed(2)]; }, D.group))); await wait(60); }
    await wait(800);
    await page.evaluate((k) => { window.__house.peek = { ...k, yaw: k.yaw * Math.PI / 180, pitch: k.pitch * Math.PI / 180 }; }, D.peek);
    await wait(500);
    await page.screenshot({ path: `${OUT}/${kind}-${D.part}-reset.png` });
    const after = await page.evaluate((grp) => window.__chain.info().parts.filter((p) => p.group === grp).map((p) => ({ s: p.state, m: p.moved })), D.group);
    check(`${kind} ${D.group}: 아빠가 하나 치우면 장치 전체 다시 세움`, re.id && after.every((p) => p.s === 'armed' && p.m === 0), { re, after });
    await page.evaluate(() => { window.__house.peek = null; });
  }
  // 손맛(catChainFx): 큰 와르르마다 '×N 와르르!' 덩어리 기록 · 멈칫(느리게) 한 번
  const fxLog = await page.evaluate(() => window.__chainFx.info().log);
  check(`${kind} 손맛: 와르르 덩어리 3번 넘게 기록 · 가장 큰 덩어리 12개 넘게(사진 시점 동안은 흔들기·멈칫 안 함)`, fxLog.length >= 3 && Math.max(...fxLog.map((x) => x.n)) >= 12, fxLog);
  // 두 번째 판: 다시 무너뜨려도 되나(재장전 뒤 상자 탑 한 번 더)
  const D = DEVICES[0];
  const trig2 = await trigger(page, io, D);
  await page.evaluate((k) => { window.__house.peek = { ...k, yaw: k.yaw * Math.PI / 180, pitch: k.pitch * Math.PI / 180 }; }, D.peek);
  for (let i = 0; i < 4; i++) { await wait(400); await page.screenshot({ path: `${OUT}/${kind}-boxes2-${i}.png` }); }
  // 와르르가 끝나 기록될 때까지(병이 오래 구르면 폰에서 7초를 넘김) 최대 16초 기다림
  for (let i = 0; i < 32 && (await page.evaluate(() => window.__chain.info().runs.filter((r) => r.group === '상자 탑').length)) < 2; i++) await wait(500);
  await page.evaluate(() => { window.__house.peek = null; });
  if (process.env.DBG) console.log('trig2', trig2, JSON.stringify(await page.evaluate(() => [window.__chain.info().parts.slice(2), window.__house.grow.stats?.(), window.__house.player.state.x, window.__house.player.state.z])));
  const again = await page.evaluate(() => window.__chain.info().runs.filter((r) => r.group === '상자 탑'));
  check(`${kind} 재장전 뒤 상자 탑 한 번 더 와르르`, again.length >= 2 && again[1].moved >= 6, again.map((r) => r.moved));
  // [한 판 더] 되돌리기
  const rs = await page.evaluate(async () => { window.__house.restart(); await new Promise((r) => setTimeout(r, 600)); return window.__chain.info().parts.map((p) => p.state + p.moved); });
  check(`${kind} 한 판 새로 → 장치 모두 처음대로`, rs.every((s) => s === 'armed0'), rs);
  check(`${kind} 콘솔 오류 0`, errs.length === 0, errs.slice(0, 4));
  console.table(rows);
  await ctx.close();
  return { gl0, rows };
}

// 장치마다 길(봇): [x, z, 할 일] — go 걸어감 · jump 가까이서 뛰어오름 · paw 가까이서 앞발(장치가 움직일 때까지)
const ROUTES = {
  boxes: [[3.4, -1.95, 'go'], [2.95, -2.12, 'paw']], // 문 앞 쪽에서 옆으로(앞은 병 줄)
  cups: [[3.2, -0.4, 'go'], [3.57, -0.4, 'jump'], [3.95, -0.3, 'jump'], [4.05, -0.16, 'paw']],
  rack: [[6.45, -1.5, 'go'], [6.5, -2.0, 'jump'], [6.93, -2.05, 'go'], [6.93, -1.7, 'paw']],
  books: [[0.6, 1.1, 'go'], [0.6, 1.75, 'jump'], [0.6, 2.18, 'jump'], [0.75, 2.3, 'jump'], [1.6, 2.3, 'paw']], // 소파 → 등받이 → 선반 → 책 줄을 따라 밀기(있던 책 도미노)
};
/** 길 한 칸 따라가기(진짜 입력). 막히면 옆으로 + 점프. 끝까지 못 가면 false */
async function follow(page, io, [x, z, act], part) {
  const t0 = Date.now(), lim = act === 'paw' ? 3500 : 3500; let mk = { t: t0, d: 99 }, side = 0, g0 = null, lastJ = 0, lastP = 0;
  while (Date.now() - t0 < lim) {
    const s = await page.evaluate((n) => { const p = window.__house.player.state; return { x: p.x, z: p.z, g: p.ground, left: window.__quick?.round.left, held: !!window.__house.player.held, st: n ? window.__chain.info().parts.find((q) => q.name === n).state : null }; }, part);
    if (s.left <= 0.2 || s.held) return false;
    if (s.st && s.st !== 'armed') return false; // 장치가 이미 움직임 = 끝
    g0 ??= s.g;
    let dx = x - s.x, dz = z - s.z; const d = Math.hypot(dx, dz);
    if (act === 'go' && d < 0.18) return true;
    if (act === 'jump' && (s.g > g0 + 0.2 || d < 0.12)) return true;
    if (Date.now() - mk.t > 1500) { if (d > mk.d - 0.1) { side = Date.now() + 600; await io.jump(); } mk = { t: Date.now(), d }; }
    if (Date.now() < side) [dx, dz] = [-dz, dx];
    await io.dir(dx, dz, act === 'go' && d > 0.8);
    if (act === 'jump' && d < 0.6 && Date.now() - lastJ > 900) { lastJ = Date.now(); await io.jump(); }
    if (act === 'paw' && d < 0.45 && Date.now() - lastP > 250) { lastP = Date.now(); await io.paw(); }
    if (act === 'paw' && !part && d < 0.2) { await io.paw(); return true; }
    await wait(110);
  }
  return act !== 'jump';
}

// ---------------- 빠른 판 60초: 장치를 아는 봇 ----------------
async function quickRound(browser, kind, rn) {
  const phone = kind === 'phone';
  const { ctx, page, errs, cdp } = await makePage(browser, phone, `${base}/lab/house.html?title=1&fs=0${EXTRA}${phone ? '&device=touch' : ''}`);
  await page.evaluate(() => localStorage.removeItem('bigcat-quick-v1'));
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.qt.on', { timeout: 120000 });
  await wait(1500);
  const b = await page.locator('.qt-quick').boundingBox();
  if (phone) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForFunction(() => window.__quick?.phase === 'play' && window.__house && window.__chain, null, { timeout: 60000 });
  await wait(800);
  const io = makeIO(page, phone, cdp);
  const c0 = await page.evaluate(() => window.__chain.info().clock);
  // 목표 차례: 가까운 장치 방아쇠 자리(아직 선 것) → 없으면 가까운 제자리 물건. 높은 곳은 가까이서 점프
  const T0 = Date.now(); let lastShot = -10, sn = 0;
  const tried = new Map();
  while (Date.now() - T0 < 61000) {
    const st = await page.evaluate(() => {
      const h = window.__house, c = window.__chain, ids = new Set(c.ids()), s = h.player.state;
      const parts = c.info().parts.filter((p) => p.state === 'armed' && p.kind !== 'roll');
      const items = h.physics.items().filter((i) => !i.big && !i.broken && !i.locked && !i.toppled && i.y < 1.3);
      return { s: { x: s.x, z: s.z, y: s.y, g: s.ground }, left: window.__quick?.round.left, phase: window.__quick?.phase,
        dev: [...parts.map((p) => ({ id: p.name, x: p.at[0], y: p.at[1], z: p.at[2], dev: 1 })),
          ...(h.physics.items().filter((i) => /^book\d/.test(i.id) && !i.toppled && !i.broken).length > 15 ? [{ id: 'books', x: 0.6, y: 1.2, z: 1.1, dev: 1 }] : [])], items: items.filter((i) => !ids.has(i.id)).map((i) => ({ id: i.id, x: i.x, y: i.y, z: i.z })) };
    });
    if (st.phase !== 'play' || st.left <= 0.2) break;
    const now = (Date.now() - T0) / 1000;
    const cand = [...st.dev.filter((t) => ROUTES[t.id]), ...st.items].filter((t) => (tried.get(t.id) ?? 0) < now)
      .filter((t) => t.dev || t.y < 0.5).map((t) => ({ t, d: Math.hypot(t.x - st.s.x, t.z - st.s.z) - (t.dev ? 6 : 0) })).sort((a, b) => a.d - b.d)[0]?.t; // 장치 먼저(반짝임이 보이는 큰 것) · 그다음 낮은 물건
    if (!cand) { await io.dir(1, 0, true); await wait(300); continue; }
    tried.set(cand.id, now + (cand.dev ? 20 : 12)); // 장치는 20초에 한 번 노림(빠른 판은 끝난 장치가 저절로 다시 세워짐)
    const route = cand.dev ? ROUTES[cand.id] : [[cand.x, cand.z, 'paw']];
    for (const step of route) { const ok = await follow(page, io, step, cand.dev && cand.id !== 'books' ? cand.id : null); if (process.env.DBG) console.log(now.toFixed(1), cand.id, step.join(','), ok, JSON.stringify(await page.evaluate(() => { const p = window.__house.player.state; return [p.x.toFixed(2), p.z.toFixed(2), p.ground.toFixed(2), p.mode]; }))); if (!ok) break; }
    if (now - lastShot > 10) { lastShot = now; await page.screenshot({ path: `${OUT}/quick-${kind}-r${rn}-${String(sn++).padStart(2, '0')}.png` }); }
  }
  await io.dir(0, 0);
  const info = await page.evaluate(() => ({ c: window.__chain.info(), stats: window.__quick?.round.stats, fx: window.__chainFx?.info().log }));
  if (process.env.DBG) console.log(JSON.stringify(info.c.bursts), c0);
  const bs = info.c.bursts.filter((x) => x.t >= c0).map((x) => ({ ...x, t: +(x.t - c0).toFixed(1) }));
  const gaps = bs.map((x, i) => +(x.t - (i ? bs[i - 1].t : 0)).toFixed(1)); // 판 시작 → 첫 와르르도 간격 하나로
  const tail = +(60 - (bs.length ? bs[bs.length - 1].t : 0)).toFixed(1); // 마지막 와르르 → 판 끝(아무 일 없던 꼬리)
  const res = { 다시세움: info.c.rearms, 손맛최대: Math.max(0, ...(info.fx ?? []).map((x) => x.n)), 멈칫: (info.fx ?? []).filter((x) => x.slow).length, 와르르: bs.length, 처음초: bs[0]?.t ?? null, 간격: gaps, 꼬리: tail, 장치: bs.map((x) => x.groups.join('+') || '낱개').join(' · '), 동전: info.stats?.coins, 사건: info.stats?.events, 오류: errs.length };
  console.log(`${kind} 빠른 판 ${rn + 1}판:`, JSON.stringify(res));
  await ctx.close();
  return res;
}
/** 빠른 판 ROUNDS 판(기본 3)을 새로 열어 봇이 놂 → 모든 판의 와르르 간격 가운데값 */
async function runQuick(browser, kind) {
  const rs = [];
  for (let i = 0; i < Number(process.env.ROUNDS ?? 3); i++) rs.push(await quickRound(browser, kind, i));
  const all = rs.flatMap((r) => r.간격), med = median(all), medTail = median(rs.flatMap((r) => [...r.간격, r.꼬리]));
  const out = { 판: rs.length, 판마다_와르르: rs.map((r) => r.와르르), 간격가운데: med, 꼬리포함_가운데: medTail, 판당_평균간격: +(60 / Math.max(1, rs.reduce((a, r) => a + r.와르르, 0) / rs.length)).toFixed(1), 판들: rs };
  check(`${kind} 빠른 판 와르르 간격 가운데값 15초 이하(${rs.length}판, 마지막 뒤 빈 꼬리까지 셈)`, medTail !== null && medTail <= 15, { 간격: all, med, medTail, 판마다: out.판마다_와르르 });
  check(`${kind} 빠른 판 콘솔 오류 0`, rs.every((r) => !r.오류), rs.map((r) => r.오류));
  return out;
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const out = {};
try {
  for (const kind of which === 'both' ? ['pc', 'phone'] : [which]) {
    if (mode === 'perf' || mode === 'all') out[`perf-${kind}`] = await runPerf(browser, kind);
    if (mode === 'devices' || mode === 'all') out[`devices-${kind}`] = await runDevices(browser, kind);
    if (mode === 'quick' || mode === 'all') out[`quick-${kind}`] = await runQuick(browser, kind);
  }
} finally { await browser.close(); }
writeFileSync(`${OUT}/report.json`, JSON.stringify(out, null, 2));
console.log(fails ? `${fails}개 실패` : '모두 통과');
process.exit(fails ? 1 : 0);

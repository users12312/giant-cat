// 방 늘리기 시험(11-27 1단계 복도 + 아이방 · 11-28 2단계 서재 = tools/room-test-study.mjs, docs/아파트-설계.md 7장).
//  walk  = 진짜 입력(PC WASD / 폰 조이스틱)으로 식탁 옆 → 열린 미닫이 문 → 복도 → 아이방 문 → 아이방 안. 카메라가 벽 속에 안 들어가나 · 방마다 그리기·삼각형 · 초당 화면
//  devices = 장치 셋을 진짜 입력(다가가 앞발)으로: E 블록 탑 → F S자 도미노(연쇄) · G 교구장 공 → 복도 볼링 핀. 연쇄 크기(움직인 물건 수)
//  dad  = 이야기 판(아빠 있음): 볼링 핀을 쓰러뜨리면 아빠가 복도에 들어와 치우고 장치를 다시 세우나
//  quick = 빠른 판 몸 크기 +2: 아이방에서 시작하나
// 자리 잡기만 시험 손잡이(player.reset)로, 움직임·앞발은 진짜 키·터치로. 사진 → shots/rooms/<pc|phone>-<장면>.png
//  서재: swalk(걷기·둘러보기) · sdev(책장 5칸 와르르·책상 쓸기·서류 상자 탑) · sdad(아빠가 책장 다시 세움) · squick(빠른 판 +3) · study = 넷 다
//  안방(11-28, tools/room-test-bed.mjs): bwalk · bdev(화분 계단·화장대 쓸기·머리맡 쿠션) · bdad(아빠가 화분대 다시 세움) · bquick(빠른 판 +4) · bed = 넷 다
// 사용: BASE=http://localhost:5280 node tools/room-test.mjs [walk|devices|dad|quick|study|swalk|sdev|sdad|squick|bed|bwalk|bdev|bdad|bquick|all] [pc|phone|both]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { studyTests } from './room-test-study.mjs';
import { bedTests } from './room-test-bed.mjs';

const base = process.env.BASE || 'http://localhost:5280';
const mode = process.argv[2] ?? 'all', which = process.argv[3] ?? 'both';
const OUT = 'shots/rooms';
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0, passes = 0;
const check = (name, ok, v) => { if (ok) passes++; else fails++; console.log(`${ok ? '통과' : '실패'} · ${name}${v === undefined ? '' : ' → ' + JSON.stringify(v)}`); };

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
/** 입력(chain-test 와 같음): 세상 방향(dx,dz)으로 걷기(PC = WASD 조합 / 폰 = 조이스틱) · 앞발 */
function makeIO(page, phone, cdp) {
  let held = [], touching = false;
  const JX = 90, JY = 640;
  return {
    async dir(dx, dz, run = false) {
      const yaw = await page.evaluate(() => window.__house.player.cam.heading());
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
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: pts });
    },
  };
}
/** 방·카메라·그리기 숫자(한 번 재기) */
const probe = (page) => page.evaluate(() => {
  const h = window.__house, R = h.rooms, cam = h.camera, s = h.player.state;
  const inWall = h.world.solids.some((b) => b.y1 > 0.3 && !b.name?.startsWith('item:') && b.name !== 'human' && cam.position.x > b.x0 && cam.position.x < b.x1 && cam.position.z > b.z0 && cam.position.z < b.z1 && cam.position.y > b.y0 && cam.position.y < b.y1);
  const m = /삼각형 (\d+) · 그리기 (\d+)/.exec(document.getElementById('info')?.textContent ?? '');
  return { cat: [+s.x.toFixed(2), +s.z.toFixed(2)], zone: R.zoneAt(s.x, s.z), camZone: R.zoneAt(cam.position.x, cam.position.z), seen: R.seen(), world: R.worldTris(), tris: m ? +m[1] : null, calls: m ? +m[2] : null, inWall, cam: [+cam.position.x.toFixed(2), +cam.position.y.toFixed(2), +cam.position.z.toFixed(2)] };
});
function installFps(page) {
  return page.evaluate(() => { const r = { f: [], n: 0, t0: performance.now() }; const tick = () => { const now = performance.now(); r.n++; if (now - r.t0 >= 500) { r.f.push(+(r.n * 1000 / (now - r.t0)).toFixed(1)); r.n = 0; r.t0 = now; } requestAnimationFrame(tick); }; requestAnimationFrame(tick); window.__fps = r; });
}
async function waitRooms(page) {
  await page.waitForFunction(() => window.__house?.rooms?.loaded && window.__house.rooms.open, null, { timeout: 60000 });
}

// ---------------- 거실 → 복도 → 아이방 걷기 ----------------
async function runWalk(browser, kind) {
  const phone = kind === 'phone';
  const { ctx, page, errs, cdp } = await makePage(browser, phone, `${base}/lab/house.html?play=1&fs=0&stats=1&butler=0${phone ? '&device=touch' : ''}${process.env.EXTRA ?? ''}`);
  await page.waitForFunction(() => window.__house, null, { timeout: 120000 });
  const tLoad = Date.now();
  await waitRooms(page);
  console.log(`  ${kind}: 방 받고 문 열림까지 ${((Date.now() - tLoad) / 1000).toFixed(1)}초(판 시작 뒤)`);
  await installFps(page);
  const io = makeIO(page, phone, cdp);
  await page.evaluate(() => { const P = window.__house.player; P.reset(3.55, -1.55, 180, 0); P.cam.reset(3.55, 0, -1.55, Math.PI); });
  await wait(800);
  await page.screenshot({ path: `${OUT}/${kind}-walk-0-door.png` });
  const WAY = [[3.42, -2.1], [3.42, -3.0], [1.6, -3.02], [0.15, -3.02], [-0.6, -3.05], [-1.1, -3.1]];
  const log = [];
  let wi = 0, t0 = Date.now(), shot = 1, stuck = 0, last = null;
  while (wi < WAY.length && Date.now() - t0 < 30000) {
    const p = await probe(page);
    log.push(p);
    const [tx, tz] = WAY[wi], dx = tx - p.cat[0], dz = tz - p.cat[1], d = Math.hypot(dx, dz);
    if (d < 0.22) { wi++; if ([2, 4, 6].includes(wi)) await page.screenshot({ path: `${OUT}/${kind}-walk-${shot++}-${p.zone}.png` }); continue; }
    if (last && Math.hypot(p.cat[0] - last[0], p.cat[1] - last[1]) < 0.005) stuck++; else stuck = 0;
    last = p.cat;
    await io.dir(dx / d, dz / d);
    await wait(120);
  }
  await io.dir(0, 0);
  await wait(500);
  const end = await probe(page);
  check(`${kind} 거실 → 복도 → 아이방 걸어 들어감`, end.zone === 'kids', { end: end.cat, 지난점: wi, 걸린초: ((Date.now() - t0) / 1000).toFixed(1) });
  check(`${kind} 걷는 동안 카메라가 벽·가구 속에 안 들어감`, log.every((p) => !p.inWall), log.filter((p) => p.inWall).slice(0, 3));
  const zones = [...new Set(log.map((p) => p.zone))];
  check(`${kind} 거실·복도·아이방을 다 지남`, ['living', 'hall', 'kids'].every((z) => zones.includes(z)), zones);
  // 방마다 그리기: 아이방 안에서 거실 구운 방은 안 그림(문 둘이 다 화면에 들 때만)
  const byZone = {};
  for (const p of log) { const b = (byZone[p.camZone] ??= { n: 0, world: 0, calls: 0, worldMax: 0, callsMax: 0, living: 0 }); b.n++; b.worldMax = Math.max(b.worldMax, p.world); b.callsMax = Math.max(b.callsMax, p.calls ?? 0); b.living += p.seen.living ? 1 : 0; }
  console.table(byZone);
  check(`${kind} 그리는 구운 방 삼각형 5만 이하(걷는 내내)`, log.every((p) => p.world <= 50000), Math.max(...log.map((p) => p.world)));
  check(`${kind} 그리기 100 이하(걷는 내내)`, log.every((p) => (p.calls ?? 0) <= 100), Math.max(...log.map((p) => p.calls ?? 0)));
  // 아이방 안 둘러보기(카메라 네 방향) — 벽 속 · 그리기
  const look = [];
  for (const [i, yaw] of [0, Math.PI / 2, Math.PI, -Math.PI / 2].entries()) {
    await page.evaluate((y) => { const s = window.__house.player.state; window.__house.player.cam.reset(s.x, 0, s.z, y); }, yaw);
    await wait(900);
    const p = await probe(page); look.push(p);
    await page.screenshot({ path: `${OUT}/${kind}-kids-look${i}.png` });
  }
  check(`${kind} 아이방 둘러보기: 카메라가 벽 속에 안 들어감`, look.every((p) => !p.inWall), look.map((p) => p.cam));
  check(`${kind} 아이방 둘러보기: 삼각형 5만 · 그리기 100 이하`, look.every((p) => p.world <= 50000 && (p.calls ?? 0) <= 100), look.map((p) => [p.world, p.calls, p.seen]));
  const fps = await page.evaluate(() => window.__fps.f);
  const med = [...fps].sort((a, b) => a - b)[fps.length >> 1];
  console.log(`  ${kind} 초당 화면(0.5초마다): 가운데 ${med} · 가장 낮음 ${Math.min(...fps)}`);
  check(`${kind} 오류 없음`, errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ---------------- 장치: E → F · G ----------------
const KIDS_DEV = [
  { name: 'E 블록 탑 → F 도미노', part: 'blocks1', group: '블록·도미노', start: [-1.84, -3.9, -90, 0.45], aim: [-2.08, -3.78], shot: { x: -1.6, y: 0.2, z: -3.9, d: 1.9, yaw: -Math.PI / 2 - 0.5, pitch: 0.42 } },
  { name: 'G 볼링', part: 'bowlBall', group: '복도 볼링', start: [-1.9, -2.68, 90, 0.62], aim: [-1.42, -2.7], shot: { x: 2.6, y: 0.25, z: -3.0, d: 2.6, yaw: Math.PI / 2 + 0.2, pitch: 0.25 } },
];
async function runDevices(browser, kind) {
  const phone = kind === 'phone';
  const { ctx, page, errs, cdp } = await makePage(browser, phone, `${base}/lab/house.html?play=1&fs=0&stats=1&butler=0${phone ? '&device=touch' : ''}${process.env.EXTRA ?? ''}`);
  await page.waitForFunction(() => window.__house && window.__chain, null, { timeout: 120000 });
  await waitRooms(page);
  const io = makeIO(page, phone, cdp);
  for (const D of KIDS_DEV) {
    const [x, z, yaw, g] = D.start;
    await page.evaluate(([x, z, yaw, g]) => { const P = window.__house.player; P.reset(x, z, yaw, g); P.cam.reset(x, g, z, yaw * Math.PI / 180); }, [x, z, yaw, g]);
    await wait(700);
    const t0 = Date.now(); let trig = null;
    while (Date.now() - t0 < 8000) {
      const s = await page.evaluate((part) => { const q = window.__chain.info().parts.find((p) => p.name === part); return { st: q.state, p: window.__house.player.state }; }, D.part);
      if (s.st !== 'armed') { trig = (Date.now() - t0) / 1000; break; }
      const dx = D.aim[0] - s.p.x, dz = D.aim[1] - s.p.z, d = Math.hypot(dx, dz);
      await io.dir(dx / d, dz / d);
      if (d < 0.35) await io.paw();
      await wait(200);
    }
    await io.dir(0, 0);
    check(`${kind} ${D.name}: 다가가 앞발로 건드림`, trig !== null, trig);
    await page.evaluate((k) => { window.__house.peek = k; }, D.shot);
    for (let i = 0; i < 4; i++) { await wait(900); await page.screenshot({ path: `${OUT}/${kind}-dev-${D.part}-${i}.png` }); }
    await wait(5000);
    const info = await page.evaluate((g) => { const I = window.__chain.info(); return { runs: I.runs.filter((r) => r.group === g), parts: I.parts.filter((p) => p.group === g).map((p) => [p.name, p.moved, p.n, p.state]) }; }, D.group);
    const moved = info.parts.reduce((a, p) => a + p[1], 0), total = info.parts.reduce((a, p) => a + p[2], 0);
    console.log(`  ${D.name}:`, JSON.stringify(info.parts));
    if (D.part === 'blocks1') {
      const dom = info.parts.filter((p) => p[0].startsWith('domino')).reduce((a, p) => a + p[1], 0);
      check(`${kind} ${D.name}: 연쇄 크기(블록·도미노 움직인 수 ≥ 30, 도미노 ≥ 18)`, moved >= 30 && dom >= 18, { moved, dom, total });
    } else {
      const pins = info.parts.find((p) => p[0] === 'pins');
      check(`${kind} ${D.name}: 공이 복도 끝까지 굴러 핀 ≥ 7`, pins && pins[1] >= 7, { pins, total });
    }
    await page.evaluate(() => { window.__house.peek = null; window.__house.restart(); });
    await wait(800);
  }
  check(`${kind} 오류 없음`, errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ---------------- 아빠: 복도에 들어와 치우고 다시 세움 ----------------
async function runDad(browser, kind) {
  const { ctx, page, errs } = await makePage(browser, false, `${base}/lab/house.html?play=1&fs=0&stats=1`);
  await page.waitForFunction(() => window.__house && window.__human, null, { timeout: 120000 });
  await waitRooms(page);
  await wait(7000); // 아빠는 시작하고 8초 동안 일과에 몰두(rules house start.calm)
  // 고양이는 거실 방석에 두고, 볼링 핀을 쓰러뜨림(공을 핀 쪽으로 굴림 — 장치 방아쇠는 위 devices 시험이 진짜 입력으로 봄)
  await page.evaluate(() => { const Ph = window.__house.physics; for (let i = 1; i <= 10; i++) { const p = Ph.byId('pin' + i); p?.push({ x: 1.2, y: 0.4, z: (i % 3 - 1) * 0.6 }); } });
  await wait(2500);
  const down0 = await page.evaluate(() => window.__chain.info().parts.find((p) => p.name === 'pins').moved);
  check(`${kind} 핀이 쓰러짐(시작)`, down0 >= 7, down0);
  // 아빠가 소리를 듣고 오게: 핀 자리에서 큰 소리
  for (let i = 0; i < 3; i++) { await page.evaluate(() => { const P = window.__house.player; P.emitNoise(new window.__house.camera.position.constructor(3.4, 0.1, -1.9), 1, 'shatter'); }); await wait(1500); } // 문 앞(거실 쪽) 소리 → 와서 둘러보면 복도의 쓰러진 핀이 보임
  const t0 = Date.now(); let inHall = false, minZ = 9, back = null, shotN = 0; const moods = [];
  while (Date.now() - t0 < 90000) {
    const s = await page.evaluate(() => { const r = window.__human.root.position; const pins = window.__chain.info().parts.find((p) => p.name === 'pins'); return { x: +r.x.toFixed(2), z: +r.z.toFixed(2), mood: window.__human.mood(), moved: pins.moved, st: pins.state }; });
    minZ = Math.min(minZ, s.z);
    if (s.z < -2.55) {
      if (!inHall) { inHall = true; await page.evaluate((r) => { window.__house.peek = { x: 3.6, y: 0.9, z: -3.0, d: 2.6, yaw: Math.PI / 2 + 0.15, pitch: 0.2 }; }, s); }
      if (shotN < 3 && (Date.now() - t0) % 3 < 3) { await page.screenshot({ path: `${OUT}/${kind}-dad-${shotN++}.png` }); }
    }
    if (moods.at(-1) !== s.mood) moods.push(s.mood);
    if (s.moved === 0 && s.st === 'armed') { back = (Date.now() - t0) / 1000; break; }
    await wait(1000);
  }
  check(`${kind} 아빠가 복도에 들어옴`, inHall, { minZ, moods });
  check(`${kind} 아빠가 치워 핀이 다시 섬(장치 재장전)`, back !== null, back);
  await page.evaluate(() => { window.__house.peek = null; });
  check(`${kind} 오류 없음`, errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ---------------- 빠른 판 +2 = 아이방 시작 ----------------
async function runQuick(browser, kind) {
  const phone = kind === 'phone';
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  await ctx.addInitScript(() => { try { localStorage.setItem('bigcat-quick-v1', JSON.stringify({ v: 1, coins: 0, lv: { paw: 0, shock: 0, size: 2 }, pity: { paw: 0, shock: 0, size: 0 }, best: 0, last: 0, rounds: 1, firstDone: true })); } catch { /* */ } });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${base}/lab/house.html?quick=1&fs=0&stats=1${phone ? '&device=touch' : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__quick?.phase === 'play' && window.__house, null, { timeout: 120000 });
  await wait(4000);
  const s = await page.evaluate(() => { const h = window.__house, p = h.player.state; return { lv: window.__quick.save().lv, zone: h.rooms.zoneAt(p.x, p.z), open: h.rooms.open, at: [+p.x.toFixed(2), +p.z.toFixed(2)] }; });
  await page.screenshot({ path: `${OUT}/${kind}-quick-kids.png` });
  check(`${kind} 빠른 판 +2: 아이방에서 시작 · 문 열림`, s.zone === 'kids' && s.open, s);
  check(`${kind} 오류 없음`, errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

const ST = studyTests({ base, OUT, wait, check, makePage, makeIO, probe, installFps, waitRooms });
const BT = bedTests({ base, OUT, wait, check, makePage, makeIO, probe, installFps });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const kinds = which === 'both' ? ['pc', 'phone'] : [which];
for (const k of kinds) {
  if (mode === 'walk' || mode === 'all') await runWalk(browser, k);
  if (mode === 'devices' || mode === 'all') await runDevices(browser, k);
  if (mode === 'quick' || mode === 'all') await runQuick(browser, k);
  const st = mode === 'study' || mode === 'all';
  if (st || mode === 'swalk') await ST.walk(browser, k);
  if (st || mode === 'sdev') await ST.devices(browser, k);
  if (st || mode === 'squick') await ST.quick(browser, k);
  const bd = mode === 'bed' || mode === 'all';
  if (bd || mode === 'bwalk') await BT.walk(browser, k);
  if (bd || mode === 'bdev') await BT.devices(browser, k);
  if (bd || mode === 'bquick') await BT.quick(browser, k);
}
if ((mode === 'dad' || mode === 'all')) await runDad(browser, 'pc');
if (mode === 'sdad' || mode === 'study' || mode === 'all') await ST.dad(browser, 'pc');
if (mode === 'bdad' || mode === 'bed' || mode === 'all') await BT.dad(browser, 'pc');
await browser.close();
console.log(`\n통과 ${passes} · 실패 ${fails}`);
process.exit(fails ? 1 : 0);

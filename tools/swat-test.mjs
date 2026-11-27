// 뛰면서 앞발 · 두 번째 점프 = 벽 타고 오르기 시험(11-27 사장님 '뛰어다니면서도 앞발로 쳐서 날아가게 · 두 번 점프는 벽타기로').
//  거실(이야기 판 house.html?play=1): A 바닥에서 낮은 상(스툴) 옆을 달리며 앞발 → 머그가 날아감(멈추지 않음) · B 식탁 위를 달리며 앞발 → 접시·컵이 식탁 밖으로 ·
//   C 책장 앞에서 점프 → 공중에서 한 번 더 → 앞발 번갈아 오르고 책장 위(1.85)에 올라섬 · D 빈 방 벽(천장까지)은 오르다 놓고 바닥으로 · E 벽 없는 곳 두 번째 누름 = 아무 일 없음 ·
//   F 진짜 입력(PC 키보드 W+Shift+F·스페이스 두 번 / 폰 조이스틱 터치 + [앞발]·[점프] 두 번)
//  빠른 판(?title=1 → [빠른 판]): 같은 앞발·벽 타기 · 시장(lab/market.html): 좌판 옆을 달리며 앞발 · 천막 기둥 옆면 벽 타기
//  숫자는 고정 걸음(1/60초, manual + sim), 진짜 입력은 실제 시간. 사진 → shots/swat/<pc|phone>-<장면>-NN.png
// 사용: BASE=http://localhost:5276 node tools/swat-test.mjs [pc|phone|all]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5276';
const which = process.argv[2] ?? 'all';
const OUT = 'shots/swat';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let fails = 0, passes = 0;
const check = (name, ok, v) => { if (ok) passes++; else fails++; console.log(`${ok ? '통과' : '실패'} · ${name}${v === undefined ? '' : ' → ' + JSON.stringify(v)}`); };

// 페이지 안 도우미: h = 거실(__house) 또는 시장(__market) — player·physics·manual 이 같음
const HELP = `
  const P = h.player, Ph = h.physics, sim = (n, inp) => { for (let i = 0; i < n; i++) P.sim(1, inp ?? {}); };
  const it = (id) => Ph.items().find((x) => x.id === id);
  window.__t = {
    st() { const s = P.state; return { mode: s.mode, x: +s.x.toFixed(2), y: +s.y.toFixed(3), z: +s.z.toFixed(2), g: +s.ground.toFixed(3), sp: +s.speed.toFixed(2), run: !!s.climb?.run }; },
    /** 달리며 앞발: 시작 자리·방향(도)·입력 방향·앞발 누를 때(cond 식) → 맞은 물건이 어디로 갔나 */
    swat(a) {
      h.manual = true; Ph.restoreAll?.(); P.reset(a.x, a.z, a.yaw, a.g); sim(10);
      const d = { mx: Math.sin(a.dir * Math.PI / 180), mz: Math.cos(a.dir * Math.PI / 180), run: true };
      const f = new Function('s', 'return ' + a.when);
      let pressed = -1, id = null, i0 = null, peak = -1, minSp = 99, swatSteps = 0, modes = new Set();
      for (let i = 0; i < 160; i++) {
        const press = pressed < 0 && f(P.state);
        if (press) pressed = i;
        P.sim(1, { ...d, paw: press });
        const s = P.state;
        if (s.swat) { swatSteps++; modes.add(s.mode); minSp = Math.min(minSp, s.speed); if (s.swat.id && !id) { id = s.swat.id; const o = it(id); i0 = { x: o.x, y: o.y, z: o.z }; } }
        if (id) { const o = it(id); if (o) peak = Math.max(peak, o.y - i0.y); }
        if (pressed >= 0 && i - pressed > 40) break;
      }
      sim(90);
      const o = id ? it(id) : null;
      return { pressed, id, swatSteps, modes: [...modes], minSp: +minSp.toFixed(2), moved: o ? +Math.hypot(o.x - i0.x, o.z - i0.z).toFixed(2) : 0, peak: +peak.toFixed(3), y0: i0 ? +i0.y.toFixed(2) : 0, y1: o ? +o.y.toFixed(2) : 0, broken: o ? o.broken : null, cat: this.st() };
    },
    /** 점프 → 공중(내려오기 시작 전) 한 번 더 → 벽 타고 오름. hold = 두 번째 누른 뒤에도 면 쪽으로 누름 */
    scramble(a) {
      h.manual = true; P.reset(a.x, a.z, a.yaw, a.g); sim(12);
      const d = { mx: Math.sin(a.yaw * Math.PI / 180), mz: Math.cos(a.yaw * Math.PI / 180) };
      P.sim(1, { ...d, jump: true, jumpHeld: true });
      let i = 0;
      for (; i < 80; i++) { P.sim(1, { ...d, jumpHeld: i < 18 }); const s = P.state; if (s.mode === 'air' && s.air && s.air.vy < a.vy) break; }
      const y1 = P.state.y;
      P.sim(1, { ...d, jump: true, jumpHeld: true });
      const m2 = P.state.mode, run = !!P.state.climb?.run;
      let top = y1, modes = [m2], runSeen = run;
      for (let k = 0; k < 220; k++) { P.sim(1, a.hold ? d : {}); const s = P.state; top = Math.max(top, s.y); runSeen ||= !!s.climb?.run; if (modes[modes.length - 1] !== s.mode) modes.push(s.mode); if (k > 30 && (s.mode === 'move' || s.mode === 'land') && modes.length > 2) break; }
      sim(30);
      return { y1: +y1.toFixed(2), m2, run: runSeen, top: +top.toFixed(2), gain: +(top - y1).toFixed(2), modes, cat: this.st() };
    },
  };`;

async function shots(page, tag, code, n, every) {
  // 고정 걸음을 every 씩 나눠 돌리며 사진(맞는 순간·오르는 순간 장면 모음)
  for (let i = 0; i < n; i++) {
    await page.evaluate(([c, e]) => new Function('h', 'e', c)(window.__house ?? window.__market, e), [code, every]);
    await page.waitForTimeout(90);
    await page.screenshot({ path: `${OUT}/${tag}-${String(i + 1).padStart(2, '0')}.png` });
  }
}

for (const kind of which === 'all' ? ['pc', 'phone'] : [which]) {
  const phone = kind === 'phone';
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const T = (code, ...a) => page.evaluate(([c, a]) => new Function('h', 't', 'a', c)(window.__house ?? window.__market, window.__t, a), [code, a]);
  const cdp = phone ? await ctx.newCDPSession(page) : null;
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
  const btn = async (label) => { const b = await page.locator('.cp-btn', { hasText: label }).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

  /** 거실·빠른 판 공통 시험 */
  async function houseSuite(where) {
    await T(HELP);
    // A 바닥: 낮은 상 옆을 달리며 앞발(상은 왼쪽)
    const A = await T('return t.swat(a[0])', { x: -1.13, z: -0.5, yaw: 0, g: 0, dir: 0, when: 's.z > 0.42' });
    check(`${where} A 바닥을 달리며 앞발 → 상 위 물건이 날아감 · 멈추지 않음`, A.id && A.moved > 0.25 && A.peak > 0.02 && A.y1 < A.y0 - 0.08 && A.modes.every((m) => m === 'move') && A.minSp > 0.8, A);
    // B 식탁 위: +x 로 달리며 앞발(접시·머그가 양옆)
    const B = await T('return t.swat(a[0])', { x: 3.92, z: -1.05, yaw: 90, g: 0.72, dir: 90, when: 's.x > 4.02' });
    check(`${where} B 식탁 위를 달리며 앞발 → 물건이 식탁 밖으로`, B.id && B.moved > 0.25 && B.y1 < 0.5 && B.modes.every((m) => m === 'move'), B);
    // C 책장(위 1.85): 점프 → 한 번 더 → 올라섬
    const C = await T('return t.scramble(a[0])', { x: 2.5, z: 1.55, yaw: 0, g: 0, vy: 0.4, hold: true });
    check(`${where} C 책장 앞 두 번째 점프 → 벽 타고 후다닥 → 책장 위(1.85)`, C.run && C.gain > 0.3 && Math.abs(C.cat.g - 1.85) < 0.03, C);
    // D 빈 방 벽(천장까지): 오르다 놓고 바닥으로
    const D = await T('return t.scramble(a[0])', { x: 2.9, z: -1.9, yaw: 180, g: 0, vy: 0.4, hold: false });
    check(`${where} D 빈 벽 두 번째 점프 → 오르다 놓고 바닥으로(공중 매달림 없음)`, D.run && D.gain > 0.35 && D.modes.includes('air') && D.cat.g < 0.02, D);
    // E 벽 없는 곳: 두 번째 누름 = 아무 일 없음
    const E = await T('return t.scramble(a[0])', { x: 1.0, z: 0.3, yaw: 0, g: 0, vy: 0.4, hold: false });
    check(`${where} E 벽 없는 곳 두 번째 점프 = 아무 일 없음(공중 두 번 뛰기 없음)`, E.m2 === 'air' && !E.run && E.gain < 0.05, E);
    return { A, B, C };
  }

  // ===== 이야기 판 거실 =====
  await page.goto(`${base}/lab/house.html?play=1&butler=0&fs=0${phone ? '&device=touch' : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__house, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  await houseSuite(`${kind} 거실`);
  // 사진: 상 옆 달리며 앞발 / 식탁 위 앞발 / 책장 오르기 (pre 걸음은 사진 없이 → every 걸음마다 한 장)
  const film = async (tag, setup, step, pre, n, every) => {
    await T(`h.manual = true; h.physics.restoreAll?.(); window.__n = 0; window.__pw = 0; window.__j2 = 0; ${setup}; window.__step = () => { const P = h.player, n = window.__n++; ${step} }; for (let i = 0; i < ${pre}; i++) window.__step();`);
    await shots(page, tag, 'for (let i = 0; i < e; i++) window.__step();', n, every);
  };
  await film(`${kind}-a-tray`, 'h.player.reset(-1.13, -0.5, 0, 0); h.player.cam.reset(-1.13, 0, -0.5, Math.PI - 0.5); h.player.cam.zoom(0.8)',
    "P.sim(1, n < 10 ? {} : { mz: 1, run: true, paw: P.state.z > 0.42 && !window.__pw && (window.__pw = 1) });", 40, 18, 2);
  await film(`${kind}-b-table`, 'h.player.reset(3.92, -1.05, 90, 0.72); h.player.cam.reset(3.92, 0.72, -1.05, Math.PI + 0.5); h.player.cam.zoom(0.85)',
    "P.sim(1, n < 10 ? {} : { mx: 1, run: true, paw: P.state.x > 4.02 && !window.__pw && (window.__pw = 1) });", 14, 18, 2);
  await film(`${kind}-c-bookcase`, 'h.player.reset(2.5, 1.45, 0, 0); h.player.cam.reset(2.5, 0, 1.45, 0.3)',
    "P.sim(1, n < 12 ? {} : { mz: 1, jump: n === 12 || (P.state.mode === 'air' && P.state.air.vy < 0.4 && !window.__j2 && (window.__j2 = 1)), jumpHeld: n < 30 });", 26, 18, 2);

  // F 진짜 입력: 달리며 앞발(상 옆) · 책장 두 번 점프
  await T('window.__n = 0; window.__j2 = 0; h.manual = false; h.physics.restoreAll?.(); h.player.reset(-1.13, -0.6, 0, 0);');
  await page.waitForTimeout(700);
  const tray0 = await T("return h.physics.items().filter((i) => ['mug2', 'tangerine', 'book'].includes(i.id)).map((i) => ({ id: i.id, x: i.x, z: i.z }))");
  const J = [90, phone ? 640 : 0];
  if (!phone) { await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW'); }
  else { await touch('touchStart', [J]); for (let k = 1; k <= 6; k++) { await touch('touchMove', [[J[0], J[1] - k * 15]]); await page.waitForTimeout(20); } }
  let fz = -1, swatSeen = false, minSp = 99;
  for (let i = 0; i < 200; i++) {
    const s = await T('const s = h.player.state; return { z: s.z, sw: !!s.swat, sp: s.speed, mode: s.mode }');
    if (s.sw) { swatSeen = true; minSp = Math.min(minSp, s.sp); }
    if (fz < 0 && s.z > 0.3) {
      fz = s.z;
      if (!phone) await page.keyboard.press('KeyF');
      else { const b = await btn('앞발'); await touch('touchStart', [[J[0], J[1] - 90], b]); await page.waitForTimeout(50); await touch('touchEnd', []); await touch('touchStart', [[J[0], J[1]]]); await touch('touchMove', [[J[0], J[1] - 90]]); }
    }
    if (s.z > 1.6) break;
    await page.waitForTimeout(16);
  }
  if (!phone) { await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft'); } else await touch('touchEnd', []);
  await page.waitForTimeout(1500);
  const tray1 = await T("return h.physics.items().filter((i) => ['mug2', 'tangerine', 'book'].includes(i.id)).map((i) => ({ id: i.id, x: i.x, y: i.y, z: i.z }))");
  const movedReal = Math.max(...tray1.map((b) => { const a = tray0.find((x) => x.id === b.id); return Math.hypot(b.x - a.x, b.z - a.z); }));
  check(`${kind} F 진짜 입력(${phone ? '조이스틱 + [앞발]' : 'W+Shift+F'})으로 달리며 앞발 → 상 위 물건이 날아감`, swatSeen && movedReal > 0.2 && minSp > 0.5, { swatSeen, moved: +movedReal.toFixed(2), minSp: +minSp.toFixed(2), at: +fz.toFixed(2) });
  await page.screenshot({ path: `${OUT}/${kind}-f-real-swat.png` });
  // 책장: 점프 → 공중에서 한 번 더 — 청소년·어른 크기로 고정(앞 장면에서 부순 양에 따라 크기가 달라지지 않게)
  //  어른(몸길이 0.32 m)은 책장 윗면(깊이 0.3 m)보다 길어 옆으로 돌아서 올라섬(11-27 고침: 전엔 1.14 m 에서 멈춤)
  for (const [stage, name] of [[1, '청소년'], [2, '어른']]) {
    if (stage === 2) { // 고정 걸음으로도 한 번(점프 → 한 번 더 → 올라섬)
      await T('h.grow.jumpTo(2); h.manual = true;');
      const CA = await T('return t.scramble(a[0])', { x: 2.5, z: 1.55, yaw: 0, g: 0, vy: 0.4, hold: true });
      check(`${kind} C 어른 크기 책장 앞 두 번째 점프 → 책장 위(1.85)`, CA.run && Math.abs(CA.cat.g - 1.85) < 0.03, CA);
      await T('h.manual = false;');
    }
    await T(`h.grow.jumpTo(${stage}); h.player.reset(2.5, 1.5, 0, 0); h.player.cam.reset(2.5, 0, 1.5, 0);`);
    // 벽 타기는 화면마다 봄(어른은 위 끝이 가까워 두세 화면 만에 올라섬 — 띄엄띄엄 물으면 놓침)
    await T("window.__climbSeen = false; const f = () => { if (h.player.state.mode === 'climb') window.__climbSeen = true; if (!window.__climbStop) requestAnimationFrame(f); }; window.__climbStop = false; requestAnimationFrame(f);");
    await page.waitForTimeout(600);
    if (!phone) {
      await page.keyboard.down('KeyW'); await page.keyboard.down('Space'); await page.waitForTimeout(260); await page.keyboard.up('Space');
      await page.waitForTimeout(90); await page.keyboard.press('Space');
    } else {
      const b = await btn('점프');
      await touch('touchStart', [[J[0], J[1]]]); await touch('touchMove', [[J[0], J[1] - 40]]);
      await touch('touchStart', [[J[0], J[1] - 40], b]); await page.waitForTimeout(260); await touch('touchEnd', []); await touch('touchStart', [[J[0], J[1]]]); await touch('touchMove', [[J[0], J[1] - 40]]);
      await page.waitForTimeout(90); await touch('touchStart', [[J[0], J[1] - 40], b]); await page.waitForTimeout(60); await touch('touchEnd', []); await touch('touchStart', [[J[0], J[1]]]); await touch('touchMove', [[J[0], J[1] - 40]]);
    }
    let sawClimb = false;
    for (let i = 0; i < 60; i++) { const m = await T('return h.player.state.mode'); sawClimb = await T('return window.__climbSeen'); if (sawClimb && m !== 'climb' && m !== 'air') break; await page.waitForTimeout(25); }
    await T('window.__climbStop = true;');
    if (!phone) await page.keyboard.up('KeyW'); else await touch('touchEnd', []);
    await page.waitForTimeout(900);
    const realC = await T('return t.st()');
    check(`${kind} F ${name} 크기 진짜 입력(${phone ? '[점프] 두 번' : '스페이스 두 번'}) → 책장 벽 타고 책장 위`, sawClimb && Math.abs(realC.g - 1.85) < 0.03, { sawClimb, ...realC });
    await page.screenshot({ path: `${OUT}/${kind}-f-real-bookcase${stage === 2 ? '-adult' : ''}.png` });
  }

  if (process.env.ONLY === 'house') { await ctx.close(); continue; } // 사진만 빨리 다시 볼 때
  // ===== 빠른 판 =====
  await page.goto(`${base}/lab/house.html?title=1&fs=0${phone ? '&device=touch' : ''}`, { waitUntil: 'load' });
  await page.waitForSelector('.qt.on', { timeout: 120000 });
  await page.waitForTimeout(1500);
  { const b = await page.locator('.qt-quick').boundingBox(); if (phone) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); }
  await page.waitForFunction(() => window.__quick?.phase === 'play' && window.__house, null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await houseSuite(`${kind} 빠른 판`);
  await T('h.manual = false;');

  // ===== 시장(어른) =====
  if (!phone) {
    await page.goto(`${base}/lab/market.html?fs=0&bigcat=0`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__market, null, { timeout: 120000 });
    await page.waitForTimeout(1500);
    await T(HELP.replace('const P = h.player', 'h.sim = h.sim; const P = h.player'));
    const MS = await T('return t.swat(a[0])', { x: 9.05, z: -11.1, yaw: 180, g: 0.91, dir: 180, when: 's.z < -11.75' });
    check(`${kind} 시장 얼음 좌판 위를 달리며 앞발 → 생선이 좌판 밖으로`, MS.id && MS.moved > 0.2 && MS.y1 < 0.6 && MS.modes.every((m) => m === 'move'), MS);
    const MC = await T('return t.scramble(a[0])', { x: 7.5, z: -9.6, yaw: 180, g: 0, vy: 0.4, hold: false });
    check(`${kind} 시장(벽 타기 꺼진 곳) 두 번째 점프 → 칸막이 벽 타고 후다닥 → 놓고 내려옴`, MC.run && MC.gain > 0.4 && MC.cat.g < 0.02, MC);
    await page.screenshot({ path: `${OUT}/${kind}-market.png` });
  }
  check(`${kind} 콘솔 오류 0`, errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}
console.log(`\n${passes} 통과 · ${fails} 실패`);
await browser.close();
process.exit(fails ? 1 : 0);

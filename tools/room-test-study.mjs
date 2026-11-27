// 방 늘리기 2단계 시험(11-28): 서재. tools/room-test.mjs 가 부름(같은 입력·숫자 재기 도구를 넘겨받음).
//  swalk = 진짜 입력으로 복도 → 서재 문 → 서재 안, 둘러보기(카메라 벽 속 · 세상 삼각형 · 그리기)
//  sdev  = 장치 셋: I 책장 위 앞발 → 5칸 와르르(깨어 있는 몸 ≤ 30) · J 책상 쓸기 · K 서류 상자 탑
//  sdad  = 이야기 판(아빠 있음): 책장 책을 쏟으면 아빠가 서재에 와서 치우고 책장을 다시 세우나
//  squick = 빠른 판 몸 크기 +3: 서재에서 시작
export function studyTests(T) {
  const { base, OUT, wait, check, makePage, makeIO, probe, installFps, waitRooms } = T;
  async function openStudy(page) {
    await waitRooms(page);
    await page.evaluate(async () => { await window.__house.rooms.loadStudy(); window.__house.rooms.setStudyOpen(true, true); });
  }
  const url = (phone, butler = false) => `${base}/lab/house.html?play=1&fs=0&stats=1${butler ? '' : '&butler=0'}${phone ? '&device=touch' : ''}${process.env.EXTRA ?? ''}`;

  async function walk(browser, kind) {
    const phone = kind === 'phone';
    const { ctx, page, errs, cdp } = await makePage(browser, phone, url(phone));
    await page.waitForFunction(() => window.__house, null, { timeout: 120000 });
    await openStudy(page);
    await installFps(page);
    const io = makeIO(page, phone, cdp);
    await page.evaluate(() => { const P = window.__house.player; P.reset(3.4, -3.0, -90, 0); P.cam.reset(3.4, 0, -3.0, -Math.PI / 2); });
    await wait(900);
    await page.screenshot({ path: `${OUT}/${kind}-study-0-hall.png` });
    const WAY = [[1.72, -3.05], [1.72, -3.9], [1.2, -4.5], [0.6, -4.65]];
    const log = [];
    let wi = 0, shot = 1;
    const t0 = Date.now();
    while (wi < WAY.length && Date.now() - t0 < 30000) {
      const p = await probe(page); log.push(p);
      const [tx, tz] = WAY[wi], dx = tx - p.cat[0], dz = tz - p.cat[1], d = Math.hypot(dx, dz);
      if (d < 0.2) { wi++; if (wi === 2 || wi === 4) await page.screenshot({ path: `${OUT}/${kind}-study-${shot++}-${p.zone}.png` }); continue; }
      await io.dir(dx / d, dz / d); await wait(120);
    }
    await io.dir(0, 0); await wait(500);
    const end = await probe(page);
    check(`${kind} 복도 → 서재 문 → 서재 걸어 들어감`, end.zone === 'study', { end: end.cat, 지난점: wi });
    check(`${kind} 걷는 동안 카메라가 벽·가구 속에 안 들어감`, log.every((p) => !p.inWall), log.filter((p) => p.inWall).slice(0, 3).map((p) => p.cam));
    check(`${kind} 걷는 내내 구운 방 삼각형 5만 · 그리기 100 이하`, log.every((p) => p.world <= 50000 && (p.calls ?? 0) <= 100), [Math.max(...log.map((p) => p.world)), Math.max(...log.map((p) => p.calls ?? 0))]);
    const look = [];
    for (const [i, yaw] of [0, Math.PI / 2, Math.PI, -Math.PI / 2].entries()) {
      await page.evaluate((y) => { const s = window.__house.player.state; window.__house.player.cam.reset(s.x, 0, s.z, y); }, yaw);
      await wait(900);
      look.push(await probe(page));
      await page.screenshot({ path: `${OUT}/${kind}-study-look${i}.png` });
    }
    console.table(look.map((p) => ({ cam: p.cam.join(','), world: p.world, calls: p.calls, seen: Object.entries(p.seen).filter(([, v]) => v).map(([k]) => k).join(' ') })));
    check(`${kind} 서재 둘러보기: 카메라가 벽 속에 안 들어감`, look.every((p) => !p.inWall), look.map((p) => p.cam));
    check(`${kind} 서재 둘러보기: 삼각형 5만 · 그리기 100 이하`, look.every((p) => p.world <= 50000 && (p.calls ?? 0) <= 100), look.map((p) => [p.world, p.calls]));
    const fps = await page.evaluate(() => window.__fps.f), med = [...fps].sort((a, b) => a - b)[fps.length >> 1];
    console.log(`  ${kind} 초당 화면: 가운데 ${med} · 가장 낮음 ${Math.min(...fps)}`);
    check(`${kind} 오류 없음`, errs.length === 0, errs.slice(0, 3));
    await ctx.close();
  }

  const DEV = [
    { name: 'I 책장 위 앞발 → 5칸 와르르', part: 'case1', group: '책장 와르르', start: [0.3, -3.82, 180, 2.02], aim: null, shot: { x: 0.65, y: 0.9, z: -3.9, d: 2.0, yaw: 0, pitch: 0.12 }, need: 35 },
    { name: 'J 책상 쓸기', part: 'desk', group: '책상 쓸기', start: [1.12, -5.78, 0, 0.74], aim: null, shot: { x: 1.4, y: 0.6, z: -5.6, d: 1.8, yaw: Math.PI - 0.4, pitch: 0.3 }, need: 5 },
    { name: 'K 서류 상자 탑', part: 'files', group: '서류 상자 탑', start: [2.1, -5.0, 135, 0], aim: [2.7, -5.7], shot: { x: 2.5, y: 0.4, z: -5.4, d: 1.8, yaw: -2.4, pitch: 0.3 }, need: 4 },
  ];
  async function devices(browser, kind) {
    const phone = kind === 'phone';
    const { ctx, page, errs, cdp } = await makePage(browser, phone, url(phone));
    await page.waitForFunction(() => window.__house && window.__chain, null, { timeout: 120000 });
    await openStudy(page);
    const io = makeIO(page, phone, cdp);
    for (const D of DEV) {
      const [x, z, yaw, g] = D.start;
      await page.evaluate(([x, z, yaw, g]) => { const P = window.__house.player; P.reset(x, z, yaw, g); P.cam.reset(x, g, z, yaw * Math.PI / 180); }, [x, z, yaw, g]);
      await wait(900);
      const t0 = Date.now(); let trig = null, awake = 0, calls = 0, world = 0;
      while (Date.now() - t0 < 8000) {
        const s = await page.evaluate((part) => { const q = window.__chain.info().parts.find((p) => p.name === part); return { st: q.state, p: window.__house.player.state }; }, D.part);
        if (s.st !== 'armed') { trig = (Date.now() - t0) / 1000; break; }
        if (D.aim) { const dx = D.aim[0] - s.p.x, dz = D.aim[1] - s.p.z, d = Math.hypot(dx, dz); await io.dir(dx / d, dz / d); if (d < 0.4) await io.paw(); }
        else await io.paw();
        await wait(250);
      }
      await io.dir(0, 0);
      check(`${kind} ${D.name}: 진짜 앞발로 시작`, trig !== null, trig);
      await page.evaluate((k) => { window.__house.peek = k; }, D.shot);
      for (let i = 0; i < 14; i++) {
        await wait(500);
        const n = await page.evaluate(() => { const m = /삼각형 (\d+) · 그리기 (\d+)/.exec(document.getElementById('info')?.textContent ?? ''); return [window.__house.physics.awakeCount(), m ? +m[2] : 0, window.__house.rooms.worldTris()]; });
        awake = Math.max(awake, n[0]); calls = Math.max(calls, n[1]); world = Math.max(world, n[2]);
        if (i % 3 === 0 && i < 12) await page.screenshot({ path: `${OUT}/${kind}-sdev-${D.part}-${i / 3}.png` });
      }
      await wait(3000);
      const info = await page.evaluate((g) => { const I = window.__chain.info(); return { parts: I.parts.filter((p) => p.group === g).map((p) => [p.name, p.moved, p.n, p.state, p.awakeMax]) }; }, D.group);
      const moved = info.parts.reduce((a, p) => a + p[1], 0);
      console.log(`  ${D.name}:`, JSON.stringify(info.parts), '깨어 있는 몸 최대', awake, '그리기 최대', calls, '세상 삼각형 최대', world);
      check(`${kind} ${D.name}: 연쇄 크기(움직인 물건 ≥ ${D.need})`, moved >= D.need, moved);
      if (D.part === 'case1') {
        check(`${kind} ${D.name}: 5칸 다 무너짐(칸마다 ≥ 5)`, info.parts.every((p) => p[1] >= 5), info.parts.map((p) => p[1]));
        check(`${kind} ${D.name}: 깨어 있는 몸 ≤ 30`, awake <= 30, awake);
      }
      check(`${kind} ${D.name}: 와르르 동안 그리기 ≤ 100 · 세상 ≤ 5만`, calls <= 100 && world <= 50000, [calls, world]);
      await page.evaluate(() => { window.__house.peek = null; window.__house.restart(); });
      await wait(1000);
    }
    check(`${kind} 오류 없음`, errs.length === 0, errs.slice(0, 3));
    await ctx.close();
  }

  async function dad(browser, kind) {
    const { ctx, page, errs } = await makePage(browser, false, url(false, true));
    await page.waitForFunction(() => window.__house && window.__human, null, { timeout: 120000 });
    await openStudy(page);
    await wait(7000);
    await page.evaluate(() => { const Ph = window.__house.physics; for (let i = 1; i <= 50; i += 2) Ph.byId('sbook' + i)?.push({ x: 0.3, y: 0.2, z: -1.2 }); });
    await wait(3000);
    const down0 = await page.evaluate(() => window.__chain.info().parts.filter((p) => p.group === '책장 와르르').reduce((a, p) => a + p.moved, 0));
    check(`${kind} 책장 책이 쏟아짐(시작)`, down0 >= 15, down0);
    for (let i = 0; i < 3; i++) { await page.evaluate(() => { window.__house.player.emitNoise(new window.__house.camera.position.constructor(1.7, 0.1, -3.3), 1, 'shatter'); }); await wait(1500); }
    const t0 = Date.now(); let inStudy = false, back = null, shotN = 0; const moods = [];
    while (Date.now() - t0 < 120000) {
      const s = await page.evaluate(() => { const r = window.__human.root.position; const ps = window.__chain.info().parts.filter((p) => p.group === '책장 와르르'); return { x: +r.x.toFixed(2), z: +r.z.toFixed(2), mood: window.__human.mood(), moved: ps.reduce((a, p) => a + p.moved, 0), armed: ps.every((p) => p.state === 'armed') }; });
      if (s.z < -3.7) {
        if (!inStudy) { inStudy = true; await page.evaluate(() => { window.__house.peek = { x: 0.9, y: 0.9, z: -4.3, d: 2.4, yaw: -0.5, pitch: 0.25 }; }); }
        if (shotN < 3) await page.screenshot({ path: `${OUT}/${kind}-sdad-${shotN++}.png` });
      }
      if (moods.at(-1) !== s.mood) moods.push(s.mood);
      if (s.moved === 0 && s.armed) { back = (Date.now() - t0) / 1000; break; }
      await wait(1000);
    }
    check(`${kind} 아빠가 서재에 들어옴`, inStudy, moods);
    check(`${kind} 아빠가 치워 책장이 다시 섬(장치 재장전)`, back !== null, back);
    await page.evaluate(() => { window.__house.peek = null; });
    check(`${kind} 오류 없음`, errs.length === 0, errs.slice(0, 3));
    await ctx.close();
  }

  async function quick(browser, kind) {
    const phone = kind === 'phone';
    const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
    await ctx.addInitScript(() => { try { localStorage.setItem('bigcat-quick-v1', JSON.stringify({ v: 1, coins: 0, lv: { paw: 0, shock: 0, size: 3 }, pity: { paw: 0, shock: 0, size: 0 }, best: 0, last: 0, rounds: 1, firstDone: true })); } catch { /* */ } });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(`${base}/lab/house.html?quick=1&fs=0&stats=1${phone ? '&device=touch' : ''}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__quick?.phase === 'play' && window.__house, null, { timeout: 120000 });
    await wait(4000);
    const s = await page.evaluate(() => { const h = window.__house, p = h.player.state; return { zone: h.rooms.zoneAt(p.x, p.z), open: h.rooms.studyOpen, at: [+p.x.toFixed(2), +p.z.toFixed(2)] }; });
    await page.screenshot({ path: `${OUT}/${kind}-quick-study.png` });
    check(`${kind} 빠른 판 +3: 서재에서 시작 · 서재 문 열림`, s.zone === 'study' && s.open, s);
    check(`${kind} 오류 없음`, errs.length === 0, errs.slice(0, 3));
    await ctx.close();
  }
  return { walk, devices, dad, quick };
}

// 방 늘리기 3단계 시험(11-28): 안방. tools/room-test.mjs 가 부름(같은 입력·숫자 재기 도구를 넘겨받음).
//  bwalk = 진짜 입력으로 식탁 옆 → 안방 문 → 안방 안, 둘러보기(카메라 벽 속 · 세상 삼각형 · 그리기) + 문 앞 거실에서 안방 보기
//  bdev  = 장치 셋: N 화분 계단(맨 위 칸 앞발 → 3칸 차례로 · 깨지면 흙) · L 화장대 쓸기 · O 머리맡 쿠션 줄
//  bdad  = 이야기 판(아빠 있음): 화분을 쏟으면 아빠가 안방에 와서 치우고 화분대를 다시 세우나
//  bquick = 빠른 판 몸 크기 +4: 안방에서 시작
export function bedTests(T) {
  const { base, OUT, wait, check, makePage, makeIO, probe, installFps } = T;
  async function openBed(page) {
    await page.evaluate(async () => { const r = window.__house.rooms; await r.load(); await r.loadBed(); r.setBedOpen(true, true); });
  }
  const url = (phone, butler = false) => `${base}/lab/house.html?play=1&fs=0&stats=1${butler ? '' : '&butler=0'}${phone ? '&device=touch' : ''}${process.env.EXTRA ?? ''}`;
  const budget = (log) => log.every((p) => p.world <= 50000 && (p.calls ?? 0) <= 100);
  const worst = (log) => [Math.max(...log.map((p) => p.world)), Math.max(...log.map((p) => p.calls ?? 0))];

  async function walk(browser, kind) {
    const phone = kind === 'phone';
    const { ctx, page, errs, cdp } = await makePage(browser, phone, url(phone));
    await page.waitForFunction(() => window.__house, null, { timeout: 120000 });
    await openBed(page);
    await installFps(page);
    const io = makeIO(page, phone, cdp);
    await page.evaluate(() => { const P = window.__house.player; P.reset(5.6, 0.9, 0, 0); P.cam.reset(5.6, 0, 0.9, 0); });
    await wait(900);
    await page.screenshot({ path: `${OUT}/${kind}-bed-0-living.png` });
    const WAY = [[6.05, 1.9], [6.05, 2.9], [6.1, 3.4], [5.0, 3.6], [5.0, 4.6]];
    const log = [];
    let wi = 0, shot = 1;
    const t0 = Date.now();
    while (wi < WAY.length && Date.now() - t0 < 30000) {
      const p = await probe(page); log.push(p);
      const [tx, tz] = WAY[wi], dx = tx - p.cat[0], dz = tz - p.cat[1], d = Math.hypot(dx, dz);
      if (d < 0.2) { wi++; if (wi === 2 || wi === 5) await page.screenshot({ path: `${OUT}/${kind}-bed-${shot++}-${p.zone}.png` }); continue; }
      await io.dir(dx / d, dz / d); await wait(120);
    }
    await io.dir(0, 0); await wait(500);
    const end = await probe(page);
    check(`${kind} 거실 → 안방 문 → 안방 걸어 들어감`, end.zone === 'bed', { end: end.cat, 지난점: wi });
    check(`${kind} 걷는 동안 카메라가 벽·가구 속에 안 들어감`, log.every((p) => !p.inWall), log.filter((p) => p.inWall).slice(0, 3).map((p) => p.cam));
    check(`${kind} 걷는 내내 구운 방 삼각형 5만 · 그리기 100 이하`, budget(log), worst(log));
    const look = [];
    for (const [i, yaw] of [0, Math.PI / 2, Math.PI, -Math.PI / 2].entries()) {
      await page.evaluate((y) => { const s = window.__house.player.state; window.__house.player.cam.reset(s.x, 0, s.z, y); }, yaw);
      await wait(900);
      look.push(await probe(page));
      await page.screenshot({ path: `${OUT}/${kind}-bed-look${i}.png` });
    }
    // 거실 쪽에서 문 너머 안방 보기(문틈 그림 판이 아니라 진짜 방을 그리나)
    await page.evaluate(() => { const P = window.__house.player; P.reset(6.0, 1.3, 0, 0); P.cam.reset(6.0, 0, 1.3, 0); });
    await wait(1200);
    const fromLiving = await probe(page);
    look.push(fromLiving);
    await page.screenshot({ path: `${OUT}/${kind}-bed-from-living.png` });
    console.table(look.map((p) => ({ cam: p.cam.join(','), world: p.world, calls: p.calls, seen: Object.entries(p.seen).filter(([, v]) => v).map(([k]) => k).join(' ') })));
    check(`${kind} 안방 둘러보기: 카메라가 벽 속에 안 들어감`, look.every((p) => !p.inWall), look.map((p) => p.cam));
    check(`${kind} 안방 둘러보기·거실에서 보기: 삼각형 5만 · 그리기 100 이하`, budget(look), look.map((p) => [p.world, p.calls]));
    check(`${kind} 거실에서 열린 문 너머 안방을 진짜로 그림`, fromLiving.seen.bed, fromLiving.seen);
    const fps = await page.evaluate(() => window.__fps.f), med = [...fps].sort((a, b) => a - b)[fps.length >> 1];
    console.log(`  ${kind} 초당 화면: 가운데 ${med} · 가장 낮음 ${Math.min(...fps)}`);
    check(`${kind} 오류 없음`, errs.length === 0, errs.slice(0, 3));
    await ctx.close();
  }

  const DEV = [
    { name: 'N 화분 계단 맨 위 앞발 → 3칸', part: 'stand1', group: '화분 계단', start: [7.18, 3.45, 180, 0.8], aim: null, shot: { x: 6.85, y: 0.5, z: 3.2, d: 1.5, yaw: 2.43, pitch: 0.2 }, need: 7 },
    { name: 'L 화장대 쓸기', part: 'vanity', group: '화장대 쓸기', start: [5.0, 5.7, 180, 0.74], aim: null, shot: { x: 5.05, y: 0.7, z: 5.5, d: 1.4, yaw: -0.7, pitch: 0.3 }, need: 4 },
    { name: 'O 머리맡 쿠션 줄', part: 'cushions', group: '머리맡 쿠션', start: [6.55, 4.85, -60, 0.5], aim: [6.2, 5.15], shot: { x: 6.1, y: 0.6, z: 4.9, d: 1.5, yaw: 0.64, pitch: 0.3 }, need: 3 },
  ];
  async function devices(browser, kind) {
    const phone = kind === 'phone';
    const { ctx, page, errs, cdp } = await makePage(browser, phone, url(phone));
    await page.waitForFunction(() => window.__house && window.__chain, null, { timeout: 120000 });
    await openBed(page);
    const io = makeIO(page, phone, cdp);
    for (const D of DEV) {
      const [x, z, yaw, g] = D.start;
      await page.evaluate(([x, z, yaw, g]) => { const P = window.__house.player; P.reset(x, z, yaw, g); P.cam.reset(x, g, z, yaw * Math.PI / 180); }, [x, z, yaw, g]);
      await wait(900);
      const t0 = Date.now(); let trig = null, awake = 0, calls = 0, world = 0;
      while (Date.now() - t0 < 8000) {
        const s = await page.evaluate((part) => { const q = window.__chain.info().parts.find((p) => p.name === part); return { st: q.state, p: window.__house.player.state }; }, D.part);
        if (s.st !== 'armed') { trig = (Date.now() - t0) / 1000; break; }
        if (D.aim) { const dx = D.aim[0] - s.p.x, dz = D.aim[1] - s.p.z, d = Math.hypot(dx, dz); await io.dir(dx / d, dz / d); if (d < 0.45) await io.paw(); }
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
        if (i % 3 === 0 && i < 12) await page.screenshot({ path: `${OUT}/${kind}-bdev-${D.part}-${i / 3}.png` });
      }
      await wait(2500);
      const info = await page.evaluate((g) => { const I = window.__chain.info(); return { parts: I.parts.filter((p) => p.group === g).map((p) => [p.name, p.moved, p.n, p.state, p.awakeMax]), bed: window.__bedA.info() }; }, D.group);
      const moved = info.parts.reduce((a, p) => a + p[1], 0);
      console.log(`  ${D.name}:`, JSON.stringify(info), '깨어 있는 몸 최대', awake, '그리기 최대', calls, '세상 삼각형 최대', world);
      check(`${kind} ${D.name}: 연쇄 크기(움직인 물건 ≥ ${D.need})`, moved >= D.need, moved);
      if (D.part === 'stand1') {
        check(`${kind} ${D.name}: 3칸 다 쏟아짐(칸마다 ≥ 2)`, info.bed.down.every((n) => n >= 2), info.bed.down);
        const broke = await page.evaluate(() => ['bsucc1', 'bsucc2', 'bsucc3', 'bsucc4', 'bpot1', 'bpot2', 'bpot3', 'bpot4', 'bpot5'].filter((id) => window.__house.physics.bodyOf(id)?.broken).length);
        check(`${kind} ${D.name}: 화분이 깨짐(바닥에서 · 흙)`, broke >= 1, broke);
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
    await openBed(page);
    await wait(7000);
    await page.evaluate(() => { const Ph = window.__house.physics; for (const id of ['bsucc1', 'bsucc2', 'bsucc3']) Ph.byId(id)?.push({ x: -1.0, y: 0.2, z: 0 }); });
    await wait(4000);
    const down0 = await page.evaluate(() => window.__bedA.info().down.reduce((a, n) => a + n, 0));
    check(`${kind} 화분이 쏟아짐(시작)`, down0 >= 4, down0);
    const noise = () => page.evaluate(() => { window.__house.player.emitNoise(new window.__house.camera.position.constructor(6.2, 0.1, 3.2), 1, 'shatter'); });
    for (let i = 0; i < 3; i++) { await noise(); await wait(1500); }
    const t0 = Date.now(); let inBed = false, back = null, shotN = 0, lastNoise = Date.now(); const moods = [];
    while (Date.now() - t0 < 150000) {
      if (!inBed && moods.at(-1) === 'routine' && Date.now() - lastNoise > 6000) { await noise(); lastNoise = Date.now(); } // 아빠가 다른 일(높은 곳으로 치우기)을 하느라 못 들었으면 다시
      const s = await page.evaluate(() => { const r = window.__human.root.position; const ps = window.__chain.info().parts.filter((p) => p.group === '화분 계단'); return { x: +r.x.toFixed(2), z: +r.z.toFixed(2), mood: window.__human.mood(), moved: ps.reduce((a, p) => a + p.moved, 0), armed: ps.every((p) => p.state === 'armed') }; });
      if (s.z > 2.6 && s.x > 4.7) {
        if (!inBed) { inBed = true; await page.evaluate(() => { window.__house.peek = { x: 6.2, y: 0.8, z: 3.1, d: 1.75, yaw: 2.6, pitch: 0.25 }; }); }
        if (shotN < 3) await page.screenshot({ path: `${OUT}/${kind}-bdad-${shotN++}.png` });
      }
      if (moods.at(-1) !== s.mood) moods.push(s.mood);
      if (s.moved === 0 && s.armed) { back = (Date.now() - t0) / 1000; break; }
      await wait(1000);
    }
    check(`${kind} 아빠가 안방에 들어옴`, inBed, moods);
    check(`${kind} 아빠가 치워 화분대가 다시 섬(장치 재장전)`, back !== null, back);
    await page.evaluate(() => { window.__house.peek = null; });
    check(`${kind} 오류 없음`, errs.length === 0, errs.slice(0, 3));
    await ctx.close();
  }

  async function quick(browser, kind) {
    const phone = kind === 'phone';
    const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
    await ctx.addInitScript(() => { try { localStorage.setItem('bigcat-quick-v1', JSON.stringify({ v: 1, coins: 0, lv: { paw: 0, shock: 0, size: 4 }, pity: { paw: 0, shock: 0, size: 0 }, best: 0, last: 0, rounds: 1, firstDone: true })); } catch { /* */ } });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(`${base}/lab/house.html?quick=1&fs=0&stats=1${phone ? '&device=touch' : ''}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__quick?.phase === 'play' && window.__house, null, { timeout: 120000 });
    await wait(4000);
    const s = await page.evaluate(() => { const h = window.__house, p = h.player.state; return { zone: h.rooms.zoneAt(p.x, p.z), open: h.rooms.bedOpen, at: [+p.x.toFixed(2), +p.z.toFixed(2)] }; });
    await page.screenshot({ path: `${OUT}/${kind}-quick-bed.png` });
    check(`${kind} 빠른 판 +4: 안방에서 시작 · 안방 문 열림`, s.zone === 'bed' && s.open, s);
    check(`${kind} 오류 없음`, errs.length === 0, errs.slice(0, 3));
    await ctx.close();
  }
  return { walk, devices, dad, quick };
}

// 말썽 게이지로 자라기 시험(11-26 실제 크기: 아기 0.4 → 청소년 0.7 → 어른 1.0, lab/house/catGrow.ts): 단계마다 숫자(배율·걷기/뛰기·점프로 닿는 높이·카메라 높이) ·
// 끼임(가구에 박힘·갇힘) · 좁은 곳에서 커지기(식탁 밑·바구니·선반…) · 커지는 순간 튐 · 못 넘기는 물건(빅캣용은 어른도 붙박이·말풍선 없음) · 말썽 가득 → 현관 탈출 → 이김.
// 사진(단계마다 폰 390×844·PC 1600×900) → shots/grow/, 커지는 순간 영상(폰·PC) → shots/grow/video/.
// 사용: BASE=http://localhost:5185 node tools/house-grow-test.mjs [num|shots|video|all]   (기본 all, 숫자는 고정 걸음 1/60초·집사 없이)
import { chromium } from 'playwright-core';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5182';
const what = process.argv[2] ?? 'all';
mkdirSync('shots/grow/video', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (name, ok, v) => { if (!ok) fails++; console.log(`${ok ? '통과' : '실패'} · ${name}${v === undefined ? '' : ' → ' + (typeof v === 'string' ? v : JSON.stringify(v))}`); };

async function open(kind, opts = {}) {
  const desktop = kind === 'pc', vp = kind === 'small' ? { width: 700, height: 500 } : desktop ? { width: 1600, height: 900 } : { width: 390, height: 844 };
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: kind === 'phone' ? 2 : 1, isMobile: kind === 'phone', hasTouch: kind === 'phone', ...opts });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`${base}/lab/house.html?play=1${opts.butler ? '' : '&butler=0'}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
  const H = (code, ...a) => page.evaluate(([c, a]) => new Function('h', 'a', c)(window.__house, a), [code, a]);
  return { ctx, page, errs, H };
}

// ---- 1) 숫자 ----
if (what === 'num' || what === 'all') {
  const { ctx, page, errs, H } = await open('small');
  await H(`h.manual = true;
    const P = h.player, G = h.grow;
    window.__t = {
      // 고정 걸음: 커지기(grow.update) → 조작 한 걸음
      step(n, inp = {}) { for (let i = 0; i < n; i++) { G.update(1 / 60); P.sim(1, i === 0 ? inp : { ...inp, jump: false, paw: false }); } },
      st() { const s = P.state; return { mode: s.mode, x: +s.x.toFixed(2), z: +s.z.toFixed(2), g: +s.ground.toFixed(3) }; },
      deg(d, run = false) { return { mx: Math.sin(d * Math.PI / 180), mz: Math.cos(d * Math.PI / 180), run }; },
    };
    window.__cam = () => ({ x: h.camera.position.x, y: h.camera.position.y, z: h.camera.position.z });`);
  const T = (code, ...a) => H(`const t = window.__t, P = h.player, G = h.grow; ${code}`, ...a);
  const rows = [];
  for (const stg of [0, 1, 2]) {
    await T('G.jumpTo(a[0]);', stg);
    const info = await T('P.reset(2.2, 0, 90, 0); P.cam.reset(2.2, 0, 0, Math.PI / 2); for (let i = 0; i < 150; i++) P.camUpdate(1 / 60); return G.info();'); // 카메라 높이 = 식탁 쪽을 보는 기본 자리에서
    // 점프로 닿는 높이: 바닥에서 거실장(0.40)·소파(0.42)·의자(0.45)·식탁(0.72)·조리대(0.90)·냉장고(1.85)
    const targets = [['거실장', 0.40, 0.1, -1.3, 180], ['소파', 0.42, 0.05, 0.85, 0], ['의자', 0.45, 3.57, 0.15, 180], ['식탁', 0.72, 4.15, 0.35, 180], ['조리대', 0.9, 5.6, -1.2, 180], ['냉장고', 1.85, 6.0, 1.0, 90]];
    const reach = [];
    for (const [name, y, x, z, yaw] of targets) {
      const r = await T('P.reset(a[0], a[1], a[2], 0); const d = t.deg(a[2]); t.step(5); t.step(15, d); t.step(1, { ...d, jump: true, jumpHeld: true }); t.step(30, { ...d, jumpHeld: true }); t.step(120); return t.st();', x, z, yaw); // 사람처럼: 그쪽으로 걸어가며 끝까지 꾹 + 공중에서 그쪽 누름
      if (r.g > y - 0.02 && r.g < y + 0.1) reach.push(name + ' ' + y); // 위 물건(사운드바 등)에 내려도 닿은 것
    }
    const hop = await T('P.reset(2.6, 0.5, 90, 0); t.step(20); let top = 0; t.step(1, { jump: true, jumpHeld: true }); for (let i = 0; i < 90; i++) { t.step(1, { jumpHeld: i < 50 }); top = Math.max(top, P.state.y); } return +top.toFixed(2);');
    // 카메라: 여러 자리에서 위·아래로 끝까지 돌려 봄 → 가장 높은 카메라(천장 2.35 m 아래여야)·고양이와 가장 가까운 거리
    const cam = await T(`let maxY = 0, minD = 9;
      for (const [x, z, g, yaw] of [[0.6, 0.6, 0, 200], [2.6, 0.4, 0, 90], [5.6, -0.4, 0, 90], [0.3, 1.7, 0.42, 90], [-0.2, -2.18, 0.4, 90]]) {
        P.reset(x, z, yaw, g); P.cam.reset(x, g, z, yaw * Math.PI / 180);
        for (const dy of [0, 4000, -8000]) { P.cam.rotate(0, dy); for (let i = 0; i < 90; i++) { P.camUpdate(1 / 60); const c = h.player.cam; }
          const cp = window.__cam(); maxY = Math.max(maxY, cp.y); minD = Math.min(minD, Math.hypot(cp.x - x, cp.y - g, cp.z - z)); }
      }
      return { maxY: +maxY.toFixed(3), minD: +minD.toFixed(2) };`);
    // 끼임: 20초 아무렇게나 돌아다님(0.7초마다 방향, 가끔 뛰기·점프) → 가구에 박힌 걸음 · 1.4초 넘게 못 움직인 횟수
    const stuck = await T(`let seed = 7 + a[0]; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      P.reset(1.0, 0.2, 0, 0); let over = 0, run3 = 0, maxOver = 0, trapped = 0, lastX = P.state.x, lastZ = P.state.z, win = 0, mv = 0, d = 0, run = false;
      for (let i = 0; i < 1200; i++) {
        if (i % 42 === 0) { d = rnd() * 360; run = rnd() < 0.5; }
        t.step(1, { ...t.deg(d, run), jump: rnd() < 0.01 });
        const o = G.overlap(); run3 = o > 0.01 ? run3 + 1 : 0; if (run3 === 30) over++; maxOver = Math.max(maxOver, o); // 끼임 = 1 cm 넘게 0.5초 넘게 박혀 있음(큰 몸이 좁은 데서 돌 때 잠깐 스치는 것은 maxOver 로 따로 봄)
        if (P.state.mode === 'move') mv++; // 갇힘 = 1.4초 내내 걷기 상태로 누르는데 1 cm 도 못 감(제자리 돌기·점프는 뺌)
        if (++win >= 84) { if (Math.hypot(P.state.x - lastX, P.state.z - lastZ) < 0.01 && mv >= 80) trapped++; lastX = P.state.x; lastZ = P.state.z; win = 0; mv = 0; }
      }
      return { over, maxOver: +(maxOver * 100).toFixed(1), trapped };`, stg);
    rows.push({ stage: stg, ...info, reach: reach.join('·'), hop, cam, stuck });
    check(`${stg + 1}단계 ${info.k}배 카메라 천장 아래`, cam.maxY < 2.345, cam);
    check(`${stg + 1}단계 끼임 0`, stuck.over === 0 && stuck.trapped === 0, stuck);
  }
  console.table(rows.map((r) => ({ 단계: r.stage + 1, 배율: r.k, 걷기: r.walk, 뛰기: r.run, 점프높이: r.jump, 닿는곳: r.reach, 카메라거리: r.camDist, 카메라높이: r.camY, 최고카메라: r.cam.maxY, 끼임: r.stuck.over, 갇힘: r.stuck.trapped })));

  // 좁은 곳에서 커지기: 앞 단계로 그 자리에 둠 → 게이지 가득 → 3초 안에 커지나(제자리·미끄러져)·기다리나(넓은 곳으로 걸어 나가면 커지나) · 그 뒤 박힘 0
  // [이름, 앞 단계, x, z, 방향, 높이, 나갈 곳 x·z(기다리면 그쪽으로 걸어 나감)]
  const spots = [['식탁 밑', 1, 4.15, -0.75, 90, 0, 4.15, 0.6], ['식탁 밑(아기)', 0, 4.15, -0.75, 90, 0, 4.15, 0.6], ['빨래 바구니 안', 0, 4.42, 2.17, 90, 0.15, 4.4, 1.2], ['빨래 바구니 안(청소년)', 1, 4.42, 2.17, 90, 0.15, 4.4, 1.2],
    ['냉장고 옆 틈', 0, 7.0, 1.54, 90, 0, 6.0, 1.5], ['소파 앉는 면', 1, 0.3, 1.7, 90, 0.42, 0.3, 0.6], ['벽 선반', 0, 1.0, 2.3, 90, 1.2, 1, 0], ['거실장 위', 1, 0.1, -2.18, 90, 0.4, 0.1, -1], ['방석', 1, -1.9, 0.15, 60, 0.07, -1, 0.2],
    ['캣타워 꼭대기', 1, 1.92, 1.97, 90, 1.4, 1.5, 0.8], ['커튼 옆 구석', 1, -2.5, -1.2, 0, 0, -1.5, -0.5]];
  for (const [name, from, x, z, yaw, g, ex, ez] of spots) {
    const r = await T(`G.jumpTo(a[0]); P.reset(a[1], a[2], a[3], a[4]); t.step(5); const x0 = P.state.x, z0 = P.state.z; G.fillUp();
      let n = 0; while (n < 120 && G.stage === a[0]) { t.step(1); n++; }
      let how = G.stage > a[0] ? (Math.hypot(P.state.x - x0, P.state.z - z0) > 0.01 ? '미끄러져 커짐' : '제자리 커짐') : '기다림';
      if (G.stage === a[0]) { // 넓은 곳(방 가운데)으로 걸어 나감
        for (let i = 0; i < 360 && G.stage === a[0]; i++) { const dx = a[5] - P.state.x, dz = a[6] - P.state.z, l = Math.hypot(dx, dz) || 1; t.step(1, l > 0.05 ? { mx: dx / l, mz: dz / l } : {}); }
        how += G.stage > a[0] ? ' → 나와서 커짐' : ' → 못 커짐';
      }
      t.step(30); return { how, over: +(G.overlap() * 100).toFixed(1), at: t.st(), stage: G.stage };`, from, x, z, yaw, g, ex, ez);
    check(`좁은 곳 ${name}(${from + 1}→${from + 2}단계)`, r.stage === from + 1 && r.over === 0, r);
  }

  // 커지는 순간 튐: 한 걸음마다 몸 자리·카메라 자리 변화(cm) · 몸통 뼈 튐(meter) — 단계마다
  for (const from of [0, 1]) {
    const r = await T(`G.jumpTo(a[0]); P.reset(2.2, 0, 90, 0); P.cam.reset(2.2, 0, 0, Math.PI / 2); t.step(60); P.meter.reset(); P.meter.forget();
      const c0 = window.__cam(); let pc = { ...c0 }, pr = { x: P.state.x, y: P.state.y, z: P.state.z }, maxR = 0, maxC = 0, steps = 0;
      G.fillUp();
      for (let i = 0; i < 70; i++) { t.step(1); P.camUpdate(1 / 60); const c = window.__cam(), s = P.state;
        maxC = Math.max(maxC, Math.hypot(c.x - pc.x, c.y - pc.y, c.z - pc.z)); maxR = Math.max(maxR, Math.hypot(s.x - pr.x, s.y - pr.y, s.z - pr.z)); pc = c; pr = { x: s.x, y: s.y, z: s.z }; if (G.growing) steps++; }
      let jerks = 0; for (const v of Object.values(P.meter.raw().modes)) jerks += v.jerks;
      return { stage: G.stage, frames: steps, rootCm: +(maxR * 100).toFixed(2), camCm: +(maxC * 100).toFixed(2), jerks };`, from);
    check(`커지는 순간 ${from + 1}→${from + 2}단계 튐 0`, r.stage === from + 1 && r.jerks === 0 && r.rootCm < 1 && r.camCm < 8, r);
  }

  // 못 넘기는 물건(쿠션 = 청소년 단계부터): 아기는 앞발로 쳐도 꿈쩍 않음 → 청소년이 되면 밀림
  const lockA = await T(`G.jumpTo(0); h.physics.restoreAll(); G.jumpTo(0); P.reset(-0.45, 1.5, 0, 0.42); t.step(5); const c = h.physics.items().find((i) => i.id === 'cushion');
    t.step(1, { paw: true }); t.step(120); const c2 = h.physics.items().find((i) => i.id === 'cushion');
    return { moved: +Math.hypot(c2.x - c.x, c2.z - c.z).toFixed(3), locks: h.physics.lockState().filter((l) => l.locked).length };`);
  check('아기: 쿠션 꿈쩍 않음 · 붙박이 물건 있음', lockA.moved < 0.005 && lockA.locks > 0, lockA);
  const lockB = await T(`G.jumpTo(1); const L = h.physics.lockState(); return { locks: L.filter((l) => l.locked && l.need <= 1).length, bigger: L.filter((l) => l.locked).length };`); // 큰 물건(TV·책장…)은 더 커야 풀림
  check('청소년: 붙박이 풀림(청소년 크기 물건)', lockB.locks === 0, lockB);
  const lockC = await T(`G.jumpTo(2); const L = h.physics.lockState(); return { locks: L.filter((l) => l.locked && l.need <= 2).length, big: L.filter((l) => l.locked).map((l) => l.id) };`);
  check('어른: 어른 크기까지 풀림 · 빅캣용(식탁·책장·냉장고 문)만 붙박이', lockC.locks === 0 && lockC.big.length > 0 && lockC.big.every((id) => /table|bookcase|fridgeDoor/.test(id)), lockC);
  const bub = await T(`G.jumpTo(2); const tb = h.physics.items().find((i) => i.id === 'table'); const V = h.camera.position.constructor; G.locked('table', new V(tb.x, 0.7, tb.z)); return document.querySelector('.hg-say').classList.contains('on');`);
  check('어른: 빅캣용 물건은 \'조금만 더 커지면…\' 말풍선 없음(놀이에선 더 안 큼)', bub === false, bub);
  // 말썽 가득 → 현관 탈출 장면(아빠가 문을 엶 — 집사 없는 판은 문만 열림 → 고양이가 뛰어나감, 시계 멈춤) → 끝나면 이김(시장으로 넘어가거나 ?market=0 이면 카드)
  const full = await T(`h.physics.restoreAll(); G.jumpTo(2); P.reset(2.2, 0.3, 90, 0); t.step(10); h.manual = false; for (let i = 0; i < 40 && !G.maxed; i++) h.round.add('break', undefined, 'mug3'); return { ...G.stats(), over: h.round.stats().over };`);
  for (let i = 0; i < 60 && (await page.evaluate(() => window.__house.round.stats().over)) !== 'win'; i++) await page.waitForTimeout(500); // 탈출 장면 약 7초(실제 시간)
  full.over = await page.evaluate(() => window.__house.round.stats().over);
  full.escape = await page.evaluate(() => window.__escape?.info() ?? null);
  check('어른 말썽 가득 → 현관 탈출 장면(문 열림·고양이 문 밖) → 이김', full.maxed && full.escape && full.escape.doorA > 1.5 && full.escape.outro?.outside && full.over === 'win', full);
  console.log(errs.join('\n') || 'no errors');
  await ctx.close();
}

// ---- 2) 사진: 단계마다 폰·PC(집사 있음) ----
if (what === 'shots' || what === 'all') {
  for (const kind of ['phone', 'pc']) {
    const { ctx, page, errs, H } = await open(kind, { butler: true });
    await page.waitForFunction(() => window.__human, null, { timeout: 90000 });
    await H('h.manual = true');
    for (const stg of [0, 1, 2]) {
      for (const [tag, x, z, yaw] of [['dining', 2.2, 0.0, 90], ['living', -0.2, 0.3, 270]]) {
        await H('h.grow.jumpTo(a[0]); h.player.reset(a[1], a[2], a[3], 0); h.player.cam.reset(a[1], 0, a[2], a[3] * Math.PI / 180); h.player.sim(20);', stg, x, z, yaw);
        await page.waitForTimeout(1800);
        const f = `shots/grow/stage${stg + 1}-${tag}-${kind}.png`;
        await page.screenshot({ path: f }); console.log('사진', f);
      }
    }
    console.log(kind, errs.join('\n') || 'no errors');
    await ctx.close();
  }
}

// ---- 3) 영상: 커지는 순간(아기 → 청소년 → 어른 → 말썽 가득 → 현관 탈출) ----
if (what === 'video' || what === 'all') {
  for (const kind of ['phone', 'pc']) {
    const size = kind === 'pc' ? { width: 1600, height: 900 } : { width: 390, height: 844 };
    const { ctx, page, errs, H } = await open(kind, { recordVideo: { dir: 'shots/grow/video/tmp', size } });
    await H('h.grow.jumpTo(0); h.player.reset(1.6, 0.0, 90, 0); h.player.cam.reset(1.6, 0, 0.0, Math.PI / 2);');
    await page.waitForTimeout(1500);
    for (let i = 0; i < 2; i++) {
      await H('h.grow.fillUp()');
      await page.waitForTimeout(2200);
      await H('h.player.script([{ n: 40, mx: 1, mz: 0 }, { n: 30 }])');
      await page.waitForTimeout(1300);
    }
    await H('h.grow.fillUp()');
    await page.waitForTimeout(9000);
    const v = page.video();
    await ctx.close();
    const to = `shots/grow/video/grow-${kind}.webm`;
    rmSync(to, { force: true }); renameSync(await v.path(), to);
    console.log('영상', to, errs.join('\n') || 'no errors');
  }
  rmSync('shots/grow/video/tmp', { recursive: true, force: true });
}
await browser.close();
console.log(fails ? `\n실패 ${fails}개` : '\n모두 통과');
process.exitCode = fails ? 1 : 0;

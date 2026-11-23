// 큰 물건·부수기 시험(계획 v4 B, lab/house/catBig.ts · catBigItems.ts): 단계마다 넘어뜨릴 수 있는/없는 것 · 큰 가구 넘어짐(진짜 앞발 포함) ·
// 쓰러진 뒤 막힘 없음(고양이가 돌아다녀도 갇히지 않음, 아빠에게 알릴 자리) · 깨어 있는 물체·그리기 · 판 한 번 흐름(처음 하는 사람 흉내)으로 단계 도달 시각.
// 사진(폰 390×844·PC 1600×900) → shots/break/, 거대 고양이가 TV·책장을 넘어뜨리는 영상 → shots/break/video/.
// 사용: BASE=http://localhost:5186 node tools/house-break-test.mjs [num|pace|shots|video|all]   (기본 all)
import { chromium } from 'playwright-core';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5186';
const what = process.argv[2] ?? 'all';
mkdirSync('shots/break/video', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (name, ok, v) => { if (!ok) fails++; console.log(`${ok ? '통과' : '실패'} · ${name}${v === undefined ? '' : ' → ' + (typeof v === 'string' ? v : JSON.stringify(v))}`); };

async function open(kind, opts = {}) {
  const desktop = kind === 'pc', vp = kind === 'small' ? { width: 700, height: 500 } : desktop ? { width: 1600, height: 900 } : { width: 390, height: 844 };
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: kind === 'phone' ? 2 : 1, isMobile: kind === 'phone', hasTouch: kind === 'phone', ...opts });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`${base}/lab/house.html?play=1&fs=0${opts.butler ? '' : '&butler=0'}${opts.q ?? ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
  const H = (code, ...a) => page.evaluate(([c, a]) => new (Object.getPrototypeOf(async function () {}).constructor)('h', 'a', c)(window.__house, a), [code, a]);
  await H(`window.__b = {
    V: h.camera.position.constructor,
    it: (id) => h.physics.items().find((i) => i.id === id),
    big: () => h.physics.items().filter((i) => i.big),
    hit(id, dx, dz) { const t = h.physics.byId(id); const s = Math.hypot(dx, dz) || 1, k = 2.4 / s; t.push(new this.V(dx * k, 0.3, dz * k)); },
  };`);
  return { ctx, page, errs, H };
}
const B = 'const b = window.__b, P = h.player, G = h.grow;';
const NEED = { chair1: 1, chair2: 1, chair3: 1, chair4: 1, laptop: 1, basket: 1, robot: 1, tv: 2, lamp: 2, catTower: 2, table: 3, bookcase: 3, fridgeDoor: 3 };
// 큰 물건마다 칠 자리(고양이 x·z·방향)와 미는 쪽 — 진짜 판에서 고양이가 서는 쪽(방 쪽)
const AT = { chair1: [3.0, -0.4, 90, 1, 0], chair2: [3.0, -1.1, 90, 1, 0], chair3: [5.5, -0.4, 270, -1, 0], chair4: [5.4, -1.1, 270, -1, 0], laptop: [4.27, 0.2, 180, 0, -1],
  basket: [4.42, 1.2, 0, 0, 1], robot: [5.3, 1.3, 0, 0, 1], tv: [0.2, -1.3, 180, 0, -1], lamp: [-1.75, 1.2, 0, 0, 1], catTower: [2.0, 0.9, 0, 0, 1],
  table: [4.15, 0.7, 180, 0, -1], bookcase: [2.6, 1.0, 0, 0, 1], fridgeDoor: [5.6, 0.8, 90, 1, 0] };

// ---- 1) 숫자: 단계별 붙박이 · 넘어짐 · 진짜 앞발 · 막힘 없음 · 깨어 있는 물체 ----
if (what === 'num' || what === 'all') {
  const { ctx, errs, H } = await open('small');
  await H('h.manual = true');
  // (가) 단계마다 붙박이(필요 크기보다 작으면 꿈쩍 않음)
  for (const stg of [0, 1, 2, 3]) {
    const r = await H(`${B} G.jumpTo(a[0]); return b.big().map((i) => [i.id, i.locked]);`, stg);
    const wrong = r.filter(([id, l]) => l !== (NEED[id] > stg)).map(([id]) => id);
    check(`${stg + 1}단계 붙박이 표(넘길 수 있는 것 ${r.filter(([, l]) => !l).length}개)`, wrong.length === 0, wrong.join(',') || r.filter(([, l]) => !l).map(([id]) => id).join('·'));
  }
  // (나) 물건마다: 한 단계 작을 땐 쳐도 꿈쩍 않음 → 그 단계면 넘어감(쳐야 하는 만큼)
  const rows = [];
  for (const id of Object.keys(NEED)) {
    const [x, z, yaw, dx, dz] = AT[id];
    const r = await H(`${B} const id = a[0], need = a[1];
      const home = () => { const o = b.it(id); return [o.x, o.y, o.z]; };
      G.jumpTo(Math.max(0, need - 1)); h.physics.restoreAll(); P.reset(a[2], a[3], a[4], 0); P.sim(5);
      const h0 = home(); b.hit(id, a[5], a[6]); P.sim(150); const h1 = home();
      const small = need === 0 ? 0 : Math.hypot(h1[0] - h0[0], h1[1] - h0[1], h1[2] - h0[2]);
      G.jumpTo(need); h.physics.restoreAll(); P.reset(a[2], a[3], a[4], 0); P.sim(5);
      const t0 = performance.now(); let n = 0;
      for (; n < 4 && !b.it(id).toppled; n++) { b.hit(id, a[5], a[6]); P.sim(90); }
      P.sim(120);
      const o = b.it(id);
      return { small: +small.toFixed(3), hits: n, toppled: o.toppled, cracked: o.cracked, up: o.up, moved: +Math.hypot(o.x - h0[0], o.z - h0[2]).toFixed(2), awake: h.physics.awakeCount() };`, id, NEED[id], x, z, yaw, dx, dz);
    rows.push({ id, ...r });
    check(`${id}: ${NEED[id]}단계 전엔 꿈쩍 않음 · ${NEED[id] + 1}단계에 넘어감`, r.small < 0.005 && r.toppled, r);
  }
  const tv = rows.find((r) => r.id === 'tv'), lt = rows.find((r) => r.id === 'laptop');
  check('TV·노트북 화면이 깨짐(미리 쪼갠 조각)', tv.cracked && lt.cracked, { tv: tv.cracked, laptop: lt.cracked });
  // (다) 진짜 앞발(조작 그대로): 고양이 → 의자 / 큰 고양이(거실장 위) → TV / 거대 고양이 → 책장(두 번) · 냉장고 문
  for (const [name, stg, id, x, z, yaw, g, n] of [['고양이가 의자', 1, 'chair1', 3.25, -0.12, 135, 0, 2], ['큰 고양이가 거실장 위에서 TV', 2, 'tv', 0.85, -2.17, 270, 0.4, 2], ['거대 고양이가 책장', 3, 'bookcase', 2.85, 1.25, 330, 0, 4], ['거대 고양이가 냉장고 문', 3, 'fridgeDoor', 5.7, 1.1, 90, 0, 2]]) {
    const r = await H(`${B} G.jumpTo(a[0]); h.physics.restoreAll(); P.reset(a[2], a[3], a[4], a[5]); P.sim(20); let paws = 0;
      for (; paws < a[6] && !b.it(a[1]).toppled; paws++) { P.sim(1, { paw: true }); P.sim(200); }
      const o = b.it(a[1]); return { paws, toppled: o.toppled, cracked: o.cracked, up: o.up, cat: [+P.state.x.toFixed(2), +P.state.z.toFixed(2)] };`, stg, id, x, z, yaw, g, n);
    check(`진짜 앞발: ${name}`, r.toppled, r);
  }
  // (라) 막힘 없음: 거대 고양이가 큰 것을 다 넘어뜨린 뒤 20초 아무렇게나 돌아다님 → 박힘·갇힘 0 · 아빠에게 알릴 쓰러진 자리
  const stuck = await H(`${B} G.jumpTo(3); h.physics.restoreAll();
    for (const id of ['tv', 'lamp', 'catTower', 'bookcase', 'table', 'chair1', 'chair2', 'chair3', 'chair4', 'basket']) { const o = b.it(id); P.reset(1.0, 0.0, 0, 0); for (let k = 0; k < 3 && !b.it(id).toppled; k++) { b.hit(id, 1.0 - o.x || 0.01, 0.0 - o.z || 0.01); b.hit(id, o.x - 1.0, o.z - 0.0); P.sim(60); } }
    P.sim(240);
    const down = b.big().filter((i) => i.toppled).map((i) => i.id);
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let over = 0, trapped = 0, run3 = 0, maxOver = 0;
    for (const [sx, sz] of [[1.0, 0.0], [3.0, 1.2], [5.5, -0.2], [0.0, -1.2]]) {
      P.reset(sx, sz, 0, 0); let lastX = P.state.x, lastZ = P.state.z, win = 0, mv = 0, d = 0, run = false;
      for (let i = 0; i < 1200; i++) {
        if (i % 42 === 0) { d = rnd() * 360; run = rnd() < 0.5; }
        G.update(1 / 60); P.sim(1, { mx: Math.sin(d * Math.PI / 180), mz: Math.cos(d * Math.PI / 180), run, jump: rnd() < 0.01 });
        const o = G.overlap(); run3 = o > 0.01 ? run3 + 1 : 0; if (run3 === 30) over++; if (i > 30) maxOver = Math.max(maxOver, o); // 시작 자리가 쓰러진 가구 위면 처음 몇 걸음은 밀려 나옴
        if (P.state.mode === 'move') mv++;
        if (++win >= 84) { if (Math.hypot(P.state.x - lastX, P.state.z - lastZ) < 0.01 && mv >= 80) trapped++; lastX = P.state.x; lastZ = P.state.z; win = 0; mv = 0; }
      }
    }
    return { down: down.join(','), over, trapped, maxOver: +(maxOver * 100).toFixed(1), fallen: h.physics.fallen().map((f) => f.id + '@' + f.x0.toFixed(1) + '~' + f.x1.toFixed(1) + ',' + f.z0.toFixed(1) + '~' + f.z1.toFixed(1) + ' h' + f.y1.toFixed(2)).join(' ') };`);
  check('쓰러진 큰 가구 사이 20초×4 돌아다님: 박힘·갇힘 0', stuck.over === 0 && stuck.trapped === 0, stuck);
  // (마) 넘어지는 자리에 고양이가 있어도: 쓰러진 뒤 고양이가 빠져나옴(겹친 상자는 비켜 줌)
  const under = await H(`${B} G.jumpTo(3); h.physics.restoreAll(); P.reset(2.5, 1.5, 0, 0); P.sim(5); b.hit('bookcase', 0, 1); P.sim(60); b.hit('bookcase', 0, 1); P.sim(200);
    const o0 = +G.overlap().toFixed(3); for (let i = 0; i < 200; i++) P.sim(1, { mx: 0, mz: -1 }); return { bookcase: b.it('bookcase').toppled, overlapAfter: o0, escaped: [+P.state.x.toFixed(2), +P.state.z.toFixed(2)], over: +G.overlap().toFixed(3) };`);
  check('책장이 고양이 쪽으로 쓰러져도 갇히지 않음(방 쪽으로 걸어 나옴)', under.bookcase && under.over < 0.01 && under.escaped[1] < 1.0, under);
  // (바) 깨어 있는 물체: 선반 와르르 + 큰 가구 셋이 한꺼번에
  const aw = await H(`${B} G.jumpTo(3); h.physics.restoreAll(); P.reset(1.0, 1.4, 0, 0.0); P.sim(5);
    for (const t of h.physics.items().filter((i) => /^book\\d|^frame|^candle/.test(i.id)).slice(0, 12)) h.physics.byId(t.id)?.push(new b.V(0, 0.2, -1.5));
    b.hit('tv', 0, 1); b.hit('lamp', 1, -1); b.hit('table', 0, 1); let mx = 0, all = 0; for (let i = 0; i < 180; i++) { P.sim(1); mx = Math.max(mx, h.physics.awakeCount()); }
    return { maxAwake: mx, cap: ${'RULES_CAP'} };`.replace('RULES_CAP', '26'));
  check('깨어 있는 물체(큰 가구 빼고 상한 26 아래로 재움)', aw.maxAwake <= 26 + 13, aw);
  console.table(rows);
  console.log(errs.join('\n') || 'no errors');
  await ctx.close();
}

// ---- 2) 판 한 번 흐름: 처음 하는 사람 흉내(가까운 것부터, 이동·조준·헤맴 시간을 더함, 진짜 물리로 넘어짐·깨짐·게이지) → 단계 도달 시각 ----
if (what === 'pace' || what === 'all') {
  const { ctx, errs, H } = await open('small');
  await H('h.manual = true');
  const runs = [];
  for (const seed of [3, 7, 19, 31]) {
    const r = await H(`${B} const ST = [1.9, 2.4, 2.9, 3.4], RR = (await import('/shared/rules.ts')).RULES.houseMission;
      document.querySelector('.hr-card button')?.click(); // 한 판 더(지난 판이 끝났으면 게이지가 안 참)
      h.physics.restoreAll(); G.reset(); P.reset(-1.9, 0.15, 60, 0.07); P.sim(5);
      let seed = a[0]; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      let t = 0, x = -1.9, z = 0.15, y = 0.07, acts = 0, misses = 0; const at = [0, null, null, null]; const tried = new Map(), log = [];
      const need = (id) => { const T = RR.items; return (T[id] ?? T['shelf:' + id.replace(/\\d+$/, '')] ?? { need: 0 }).need; };
      while (G.stage < 3 && t < 420) {
        const s = G.stage;
        const list = h.physics.items().filter((i) => !i.broken && !i.toppled && need(i.id) <= s && (tried.get(i.id) ?? 0) < 2 && !(i.big && i.locked));
        if (!list.length) break;
        // 처음 하는 사람: 가까운 것부터(약간 무작위), 높은 데 있으면 점프 시간
        list.sort((p, q) => (Math.hypot(p.x - x, p.z - z) + Math.abs(p.y - y) * 2 + rnd() * 1.2) - (Math.hypot(q.x - x, q.z - z) + Math.abs(q.y - y) * 2 + rnd() * 1.2));
        const o = list[0];
        tried.set(o.id, (tried.get(o.id) ?? 0) + 1);
        const dist = Math.hypot(o.x - x, o.z - z), sp = ST[s] * 0.5;
        let cost = dist / sp * 1.4 + (Math.abs(o.y - y) > 0.15 ? 1.4 : 0) + 1.6 + 1.5; // 걷기·뛰기 섞음(최고 빠르기의 절반, 돌아감 1.4배) + 점프 + 겨누고 치기 + 둘러봄
        if (rnd() < 0.3) { cost += 2.0; misses++; } // 헛손질 한 번 더
        if (rnd() < 0.12) cost += 3.0; // 아직 못 넘기는 큰 것을 쳐 봄('조금만 더 커지면…')
        t += cost * a[2]; // 아빠가 잡아 방석으로 데려가는 시간 몫
        // 실제로 밈(물건 쪽으로: 받침 가운데에서 바깥쪽, 큰 것은 방 쪽에서)
        const away = o.big ? [o.x - 2.3, o.z - 0] : [o.x - x, o.z - z];
        const l = Math.hypot(away[0], away[1]) || 1;
        P.reset(Math.min(7.0, Math.max(-2.4, o.x - away[0] / l * 0.6)), Math.min(2.1, Math.max(-2.1, o.z - away[1] / l * 0.6)), 0, 0);
        const before = G.stage;
        h.physics.byId(o.id)?.push(new b.V(away[0] / l * 2.2, 0.35, away[1] / l * 2.2));
        if (o.big && (RR.items[o.id]?.hits ?? 1) > 1) { P.sim(50); h.physics.byId(o.id)?.push(new b.V(away[0] / l * 2.2, 0.35, away[1] / l * 2.2)); t += 1.5; }
        for (let k = 0; k < 120; k++) { G.update(1 / 60); P.sim(1); }
        x = o.x; z = o.z; y = Math.max(0, o.y); acts++;
        if (G.stage > before) { at[G.stage] = +t.toFixed(0); t += 0.6; }
      }
      return { at, acts, misses, end: +t.toFixed(0), stage: G.stage };`, seed, null, 1.15).catch((e) => ({ err: e.message }));
    runs.push(r);
  }
  for (const r of runs) console.log('판', JSON.stringify(r));
  // 흉내 판은 무작위(밀 쪽·헛손질)라 판마다 다름 → 가운데값으로 봄. 흉내는 사람보다 빠름(어디에 뭐가 있는지 앎·잡히는 시간은 1.15배로만) → 흉내 3분 반~5분 반 ≈ 사람 5~6분
  const med = (k) => { const v = runs.map((r) => r.at?.[k] ?? 999).sort((a, b) => a - b); return (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2; };
  const ok = med(1) <= 60 && med(3) >= 210 && med(3) <= 330 && runs.every((r) => r.at?.[3] && r.at[3] <= 360);
  check(`단계 도달 시각(흉내 넷, 가운데값): 첫 쑥 ${med(1)}초(60 안) · 큰 고양이 ${med(2)}초 · 거대 ${med(3)}초(210~330) · 모두 6분 안`, ok, runs.map((r) => r.at));
  console.log(errs.join('\n') || 'no errors');
  await ctx.close();
}

// ---- 3) 사진: 폰·PC(집사 있음) — 단계별 목록 판 · 큰 가구 넘어뜨린 뒤 ----
if (what === 'shots' || what === 'all') {
  for (const kind of ['phone', 'pc']) {
    const { ctx, page, errs, H } = await open(kind, { butler: true });
    await page.waitForFunction(() => window.__human, null, { timeout: 90000 }).catch(() => {});
    await H('h.manual = true');
    const shots = [
      ['1-baby-dining', 0, 2.6, 0.2, 90, ''],
      ['2-cat-chairs', 1, 2.9, -0.4, 90, `b.hit('chair1', 1, 0.3); b.hit('chair2', 1, -0.2); h.player.sim(150);`],
      ['3-big-tv', 2, 0.35, -0.7, 180, `b.hit('tv', 0, 1); h.player.sim(200);`],
      ['4-giant-wreck', 3, 2.2, -0.3, 60, `b.hit('lamp', 1, -1); b.hit('catTower', 0, -1); h.player.sim(60); b.hit('catTower', 0, -1); h.player.sim(100); b.hit('bookcase', 0, -1); h.player.sim(60); b.hit('bookcase', 0, -1); h.player.sim(240);`],
      ['5-giant-kitchen', 3, 4.9, 0.9, 120, `b.hit('table', 0, -1); b.hit('fridgeDoor', 0, 1); h.player.sim(200);`],
    ];
    for (const [tag, stg, x, z, yaw, code] of shots) {
      await H(`${B} G.jumpTo(a[0]); P.reset(a[1], a[2], a[3], 0); P.cam.reset(a[1], 0, a[2], a[3] * Math.PI / 180); ${code} P.sim(20);`, stg, x, z, yaw);
      await page.waitForTimeout(1800);
      const f = `shots/break/${tag}-${kind}.png`;
      await page.screenshot({ path: f }); console.log('사진', f);
    }
    const perf = await page.evaluate(() => document.getElementById('info')?.textContent);
    console.log(kind, '정보', perf, errs.join('\n') || 'no errors');
    await ctx.close();
  }
}

// ---- 4) 영상: 거대 고양이가 TV·책장을 넘어뜨림(진짜 앞발, 폰·PC) ----
if (what === 'video' || what === 'all') {
  for (const kind of ['phone', 'pc']) {
    const size = kind === 'pc' ? { width: 1600, height: 900 } : { width: 390, height: 844 };
    const { ctx, page, errs, H } = await open(kind, { recordVideo: { dir: 'shots/break/video/tmp', size } });
    await H(`${B} G.jumpTo(3); P.reset(0.2, -0.9, 180, 0); P.cam.reset(0.2, 0, -0.9, Math.PI);`);
    await page.waitForTimeout(1500);
    await H('h.player.script([{ n: 25, mx: 0, mz: -1 }, { n: 20 }, { n: 1, paw: true }, { n: 150 }])'); // TV 앞으로 다가가 앞발
    await page.waitForTimeout(4200);
    await H(`${B} P.reset(2.85, 1.25, 330, 0); P.cam.reset(2.85, 0, 1.25, 310 * Math.PI / 180);`);
    await page.waitForTimeout(1200);
    await H('h.player.script([{ n: 10 }, { n: 1, paw: true }, { n: 200 }, { n: 1, paw: true }, { n: 220 }, { n: 60, mx: 0.6, mz: -0.8 }])'); // 책장: 두 번 쳐서 넘어뜨림(한 번은 흔들림)
    await page.waitForTimeout(9000);
    const st = await H(`${B} return ['tv', 'bookcase'].map((id) => id + (b.it(id).toppled ? ' 넘어짐' : ' 그대로') + (b.it(id).cracked ? '·깨짐' : ''));`);
    const v = page.video();
    await ctx.close();
    const to = `shots/break/video/giant-${kind}.webm`;
    rmSync(to, { force: true }); renameSync(await v.path(), to);
    console.log('영상', to, st.join(' · '), errs.join('\n') || 'no errors');
  }
  rmSync('shots/break/video/tmp', { recursive: true, force: true });
}
await browser.close();
console.log(fails ? `\n실패 ${fails}개` : '\n모두 통과');
process.exitCode = fails ? 1 : 0;

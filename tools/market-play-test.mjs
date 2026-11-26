// 시장 1차 판 놀이 시험(lab/market.html, lab/market/marketPlay.ts): 높이 길 3개를 실제 점프로 한 칸씩 오르기 · 처음 10초 와르르 · ×5 되기(좁은 곳 포함) ·
// 끼임 없음(×3·×5 아무렇게나 20초) · 끝 장면(천창 아래 → 지붕 위 → 결과 카드) · 카드(이름 D·할 일 A) · 성능(PC: 초당 화면·그리기·깨어 있는 물체) · 콘솔 오류 0.
// 사진(PC 1600×900 · 폰 390×844) → shots/market-play/.  숫자는 고정 걸음 1/60초(api.manual = true · api.sim), 끝 장면·성능·사진은 실제 시간.
// 상인(npc: 말썽 뒤 쫓음·혼자면 손짓·둘이면 안아 듦·뿌리치기·잡히면 입구+게이지·숨으면/높은 곳 포기·×5 못 잡음·소개 장면·길찾기) · 거실 → 시장 넘어가기(flow).
// 사용: BASE=http://localhost:5231 node tools/market-play-test.mjs [num|npc|flow|perf|shots|all]   (기본 all · 주소에 ?fs=0 을 붙임)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5231';
const what = process.argv[2] ?? 'all';
const OUT = 'shots/market-play';
mkdirSync(OUT, { recursive: true }); mkdirSync('shots/market-npc', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let fails = 0;
const allErrs = [];
const check = (name, ok, v) => { if (!ok) fails++; console.log(`${ok ? '통과' : '실패'} · ${name}${v === undefined ? '' : ' → ' + (typeof v === 'string' ? v : JSON.stringify(v))}`); };

async function open(kind) {
  const phone = kind === 'phone', vp = phone ? { width: 390, height: 844 } : kind === 'small' ? { width: 800, height: 500 } : { width: 1600, height: 900 };
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`${base}/lab/market.html?fs=0${phone ? '&device=touch' : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__market, null, { timeout: 120000 });
  const M = (code, ...a) => page.evaluate(([c, a]) => new Function('m', 'a', `return (async () => { ${c} })()`)(window.__market, a), [code, a]);
  return { ctx, page, errs, M };
}
// 시험 쪽 도우미(페이지 안): 고정 걸음 · 상태 · 방향(도: 0 = +z 남, 180 = 북) · 한 칸 점프(그쪽으로 뛰고 공중에서 그 점을 겨눔)
const HELP = `
  m.manual = true;
  const P = m.player, G = m.grow;
  window.__t = {
    st() { const s = P.state; return { mode: s.mode, x: +s.x.toFixed(2), z: +s.z.toFixed(2), g: +s.ground.toFixed(2) }; },
    deg(d, run = false) { return { mx: Math.sin(d * Math.PI / 180), mz: Math.cos(d * Math.PI / 180), run }; },
    hop(a, b, w, hold) {
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      P.reset(a[0], a[1], Math.atan2(dx, dz) * 180 / Math.PI, a[2]); m.sim(20);
      const d = { mx: dx / l, mz: dz / l };
      if (w) m.sim(w, d);
      const aim = () => { const ex = b[0] - P.state.x, ez = b[1] - P.state.z, el = Math.hypot(ex, ez), k = el < 0.08 ? 0 : Math.min(1, el / 0.4); return { mx: ex / (el || 1) * k, mz: ez / (el || 1) * k }; };
      m.sim(1, { ...d, jump: true, jumpHeld: true });
      for (let i = 0; i < 100; i++) { m.sim(1, { ...aim(), jumpHeld: i < hold }); if (i > 5 && P.state.mode !== 'air' && P.state.mode !== 'takeoff') break; }
      m.sim(30);
      return this.st();
    },
    roam(seed, n) {
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      let over = 0, run3 = 0, maxOver = 0, trapped = 0, lastX = P.state.x, lastZ = P.state.z, win = 0, mv = 0, d = 0, run = false;
      for (let i = 0; i < n; i++) {
        if (i % 42 === 0) { d = rnd() * 360; run = rnd() < 0.5; }
        m.sim(1, { ...this.deg(d, run), jump: rnd() < 0.01 });
        const o = G.overlap(); run3 = o > 0.01 ? run3 + 1 : 0; if (run3 === 30) over++; maxOver = Math.max(maxOver, o);
        if (P.state.mode === 'move') mv++;
        if (++win >= 84) { if (Math.hypot(P.state.x - lastX, P.state.z - lastZ) < 0.01 && mv >= 80) trapped++; lastX = P.state.x; lastZ = P.state.z; win = 0; mv = 0; }
      }
      return { over, maxOver: +(maxOver * 100).toFixed(1), trapped };
    },
  };`;

if (what === 'num' || what === 'all') {
  const { ctx, page, errs, M } = await open('small');
  // ---- 카드: 이름 카드(D) 바로 · 할 일 카드(A) 크게 → 구석 작게 ----
  const c0 = await M('return m.round.cards();');
  await page.waitForTimeout(2900);
  const c1 = await M('return m.round.cards();');
  check('이름 카드(시장) 처음에 보임 → 사라짐', c0.name && !c1.name, { c0, c1 });
  check('할 일 카드: 크게 뜬 뒤 구석으로 작아짐', c1.todo && c1.small, c1);
  await M(HELP);
  const T = (code, ...a) => M(`const t = window.__t, P = m.player, G = m.grow; ${code}`, ...a);

  // ---- 높이 길 3개: 한 칸씩 실제 점프(점프 단추 꾹 + 방향). [자리 x, z, 발 높이] → 다음 칸. 실패면 걸어서 뛰는 거리·누르는 길이를 바꿔 다시 ----
  const PATHS = {
    '서쪽(생선)': [[[11.2, -12.4, 0], [9.45, -12.4, 0.91]], [[9.45, -12.4, 0.91], [9.95, -12.4, 2.22]], [[9.95, -13.4, 2.22], [10.9, -14.2, 4.0]]],
    '가운데(곡물)': [[[12.5, -18.9, 0], [13.35, -18.8, 0.43]], [[13.35, -18.8, 0.43], [13.0, -19.4, 2.22]], [[13.05, -18.75, 2.22], [13.62, -19.6, 3.0]]],
    '동쪽(그릇)': [[[21.6, -1.9, 0], [23.45, -2.0, 0.85]], [[23.45, -2.0, 0.85], [23.0, -2.0, 2.22]], [[22.95, -1.0, 2.22], [23.66, -1.9, 3.0]]],
  };
  const names = { 0: '바닥', 0.43: '쌀자루', 0.85: '좌판', 0.91: '얼음 좌판', 2.22: '천막', 3.0: '간판', 4.0: '광장 철골 보' };
  for (const [name, hops] of Object.entries(PATHS)) {
    const got = [];
    let ok = true;
    for (const [a, b] of hops) {
      let r = null;
      for (const w of [0, 8, 14, 22]) for (const hold of [30, 12]) {
        if (r) break;
        const s = await T('return t.hop(a[0], a[1], a[2], a[3]);', a, b, w, hold);
        if (Math.abs(s.g - b[2]) < 0.15) r = s;
      }
      if (!r) ok = false;
      got.push(`${names[a[2]] ?? a[2]} ${a[2]} → ${names[b[2]] ?? b[2]} ${b[2]}(한 칸 ${(b[2] - a[2]).toFixed(2)} m) ${r ? '오름' : '못 오름'}`);
    }
    check(`높이 길 ${name}`, ok, got.join(' · '));
  }

  // ---- 처음 10초: 입구에서 정면 왼쪽 과일 상자 탑으로 걸어가 밀고 앞발 → 와르르 ----
  await T('m.physics.restoreAll(); G.jumpTo(0); P.reset(11.0, -3.4, 180, 0); m.round.skipTo(0);');
  const ten = await T(`let tt = 0, first = -1; const go = (n, inp) => { for (let i = 0; i < n; i++) { m.sim(1, i === 0 ? inp : { ...inp, jump: false, paw: false }); m.round.update(1 / 60); tt += 1 / 60; if (first < 0 && m.physics.propsDown().length) first = tt; } };
    go(20, {}); go(60, t.deg(215)); go(40, t.deg(250)); go(1, { paw: true }); go(90, {}); go(60, t.deg(200)); go(1, { paw: true }); go(90, {}); go(120, t.deg(180, true));
    return { first: +first.toFixed(1), t: +tt.toFixed(1), down: m.physics.propsDown().length, best: m.round.stats().best, ratio: m.round.stats().ratio, awake: m.physics.awakeCount() };`);
  check('처음 10초 안에 와르르(물건 셋 넘게 떨어짐, 연쇄)', ten.first >= 0 && ten.first < 10 && ten.down >= 3 && ten.best >= 3, ten);

  // ---- ×3 끼임: 아무렇게나 20초(세 곳에서) ----
  for (const [x, z] of [[11.5, -4], [22, -12], [14, -16.4]]) {
    const r = await T('m.physics.restoreAll(); G.jumpTo(0); P.reset(a[0], a[1], 180, 0); return t.roam(7 + Math.round(a[0]), 1200);', x, z);
    check(`×3 끼임 0 (${x}, ${z})`, r.over === 0 && r.trapped === 0, r);
  }

  // ---- ×5 되기: 게이지 가득 → 커짐(넓은 곳은 바로, 좁은 곳은 미끄러지거나 넓은 데로 나와서) → 박힘 0 ----
  const g5 = await T('m.physics.restoreAll(); G.jumpTo(0); P.reset(11.5, -4, 180, 0); m.sim(10); G.fillUp(); let n = 0; while (G.stage < 1 && n < 300) { m.sim(1); n++; } m.sim(30); return { secs: +(n / 60).toFixed(2), ...G.stats(), info: G.info(), over: G.overlap() };');
  check('×5 되기(큰길): 1초 안에 쑥 · 배율 5 · 박힘 0', g5.stage === 1 && g5.k === 5 && g5.secs < 1 && g5.over === 0, { secs: g5.secs, k: g5.k, jump: g5.info.jump, walk: g5.info.walk, cam: g5.info.camDist, over: g5.over });
  // 좁은 곳: [이름, x, z, 방향, 발 높이, 나갈 곳]
  const tight = [['과일 가게 안', 7.6, -1.65, 90, 0, [11.5, -1.65]], ['점포 틈(0.9 m)', 5.8, -3.45, 90, 0, [11.5, -3.45]], ['천막 위', 9.95, -12.4, 0, 2.22, [11.5, -12.4]],
    ['얼음 좌판 위', 9.45, -12.4, 0, 0.91, [11.5, -12.4]], ['곡물 가게 안', 15.2, -19.6, 90, 0, [11.5, -19.6]], ['뒷골목(서)', 1.5, -10, 0, 0, [1.5, -16.4]]];
  for (const [name, x, z, yaw, g, out] of tight) {
    const r = await T(`m.physics.restoreAll(); G.jumpTo(0); P.reset(a[0], a[1], a[2], a[3]); m.sim(20); G.fillUp(); let n = 0; while (G.stage < 1 && n < 180) { m.sim(1); n++; }
      let how = G.stage >= 1 ? (Math.hypot(P.state.x - a[0], P.state.z - a[1]) > 0.05 ? '미끄러져 커짐' : '제자리 커짐') : '';
      if (G.stage < 1) { for (let i = 0; i < 480 && G.stage < 1; i++) { const dx = a[4][0] - P.state.x, dz = a[4][1] - P.state.z, l = Math.hypot(dx, dz) || 1; m.sim(1, l > 0.2 ? { mx: dx / l, mz: dz / l } : {}); } how = G.stage >= 1 ? '기다림 → 나와서 커짐' : '못 커짐'; }
      m.sim(30); let ov = 0; for (let i = 0; i < 60; i++) { m.sim(1); ov = Math.max(ov, G.overlap()); }
      return { how, over: +(ov * 100).toFixed(1), at: t.st(), stage: G.stage };`, x, z, yaw, g, out);
    check(`좁은 곳에서 ×5: ${name}`, r.stage === 1 && r.over < 1, r);
  }
  // ×5 끼임
  for (const [x, z] of [[11.5, -4], [22, -12], [14, -16.4]]) {
    const r = await T('m.physics.restoreAll(); G.jumpTo(1); P.reset(a[0], a[1], 180, 0); return t.roam(11 + Math.round(a[0]), 1200);', x, z);
    check(`×5 끼임 0 (${x}, ${z})`, r.over === 0 && r.trapped === 0, r);
  }
  // 먹기: 생선 토막을 좌판에서 떨어뜨림 → 그 앞에서 F(앞발 단추) → 고개 숙여 먹음 → 게이지 + 할 일 칸 1(생선)
  const eat = await T(`m.physics.restoreAll(); G.jumpTo(0); const V = m.player.cat.root.position.constructor; const r0 = m.round.stats().ratio;
    const f = m.physics.items().find((i) => i.id === 'fishchunk0'); m.physics.byId('fishchunk0').push(new V(2.2, 0.8, 0)); m.sim(150);
    const g = m.physics.items().find((i) => i.id === 'fishchunk0');
    P.reset(g.x + 1.05, g.z, -90, 0); m.sim(30); const can = m.eat.canEat(); m.sim(1, { paw: true }); m.sim(80);
    const s = m.round.stats(); return { from: [+f.x.toFixed(2), +f.y.toFixed(2)], to: [+g.x.toFixed(2), +g.y.toFixed(2)], can, ate: s.ate, fish: s.done[0], eaten: m.physics.items().find((i) => i.id === 'fishchunk0').eaten, gain: +(s.ratio - r0).toFixed(3) };`);
  check('먹기: 떨어진 생선 토막 앞에서 F → 먹음(게이지 + 할 일 칸 1)', eat.ate >= 1 && eat.eaten && eat.fish && eat.gain > 0, eat);
  // 깨어 있는 물체 상한: 물건 60개를 한꺼번에 살짝 밀어 깨움 → 한 걸음 뒤 상한(rules houseMarket.maxAwake) 이하로 재움
  const cap = await T(`G.jumpTo(0); m.physics.restoreAll(); const ids = m.physics.items().map((i) => i.id).slice(0, 60); const V = m.player.cat.root.position.constructor;
    for (const id of ids) m.physics.byId(id)?.push(new V(0.05, 0.02, 0.05)); m.sim(2); const a = m.physics.awakeCount(); m.sim(240); return { woke: ids.length, after: a, later: m.physics.awakeCount() };`);
  check('깨어 있는 물리 물체 상한 26(60개를 깨워도)', cap.after <= 26 && cap.later <= 26, cap);
  // ×5 붙박이 풀림: 손수레·쌀자루·상자 벽은 ×3 에서 꿈쩍 않음 → ×5 에서 밀림
  const lock = await T('G.jumpTo(0); const l3 = m.physics.lockState().filter((i) => i.locked).length; G.jumpTo(1); const l5 = m.physics.lockState().filter((i) => i.locked).length; return { l3, l5 };');
  check('×3 = 손수레·쌀자루·상자 벽 붙박이(15) · ×5 = 풀림', lock.l3 === 15 && lock.l5 === 0, lock);

  // ---- 끝 장면(실제 시간): ×5 가득 → 천창 아래 → 쑥 + 위로 솟음 + 카메라 지붕 위 → 결과 카드 ----
  await T('m.physics.restoreAll(); G.jumpTo(1); m.round.skipTo(100); m.sim(5); G.fillUp(); P.reset(13.2, -13.0, 0, 0); P.cam.reset(13.2, 0, -13.0, 0); m.manual = false;');
  await page.waitForTimeout(500);
  const hint = await M('return m.round.cards().hint && !m.end.active;');
  // 걸어서 천창 아래 빛 고리로(남쪽 = +z): 실제 입력 대본
  await M('m.player.script([{ n: 70, mz: 1 }]);');
  await page.waitForTimeout(2200);
  const e1 = await M('return m.end.info();');
  await page.waitForTimeout(4200);
  const e2 = await M('return { end: m.end.info(), over: m.round.over, cards: m.round.cards() };');
  check('×5 가득: 위 띠 "광장 천창 아래로" 보임', hint === true, hint);
  check('천창 아래 빛 고리로 걸어가면 끝 장면 시작', e1.on, e1);
  check('끝 장면: 천창 유리·틀 사라짐 · 지붕 위로 솟음(몸 4 m 넘게) · 카메라 지붕 위 · 결과 카드', e2.end.glassHidden && e2.end.y > 4 && e2.end.cam > 6.5 && e2.over === 'win' && e2.cards.card, e2);
  await page.screenshot({ path: `${OUT}/num-end.png` });
  // 한 판 더 → 되돌림
  await page.click('.mk-card button');
  await page.waitForTimeout(600);
  const back = await M('return { end: m.end.info(), over: m.round.over, stage: m.grow.stage, x: +m.player.state.x.toFixed(2) };');
  check('[한 판 더]: 끝 장면 되돌림 · ×3 · 입구에서', !back.end.on && !back.end.glassHidden && back.over === null && back.stage === 0 && Math.abs(back.x - 11.0) < 0.3, back);
  check('콘솔 오류 0(숫자 시험)', errs.length === 0, errs.slice(0, 5));
  allErrs.push(...errs);
  await ctx.close();
}

// ---- 상인 3명(lab/market/merchants.ts — 거실 아빠 코드 그대로): 고정 걸음(상인도 같이: m.npcSim) ----
if (what === 'npc' || what === 'all') {
  const { ctx, page, errs, M } = await open('small');
  // 장치 C(실제 시간): 시작 몇 초 뒤 생선 상인이 고양이를 보고 손짓 한 번(잡지 않음) + 한 줄 안내
  const seenMoods = new Set();
  let intro = false;
  for (let i = 0; i < 56 && !intro; i++) { await page.waitForTimeout(250); const r = await M('return { d: m.npc.introDone, f: m.npc.byId("fish").h.mood() };'); intro = r.d; seenMoods.add(r.f); }
  await page.waitForTimeout(1200);
  const intro2 = await M('return { fish: m.npc.byId("fish").h.mood(), held: m.player.held, caught: m.round.stats().caught };');
  check('장치 C: 처음 14초 안에 생선 상인이 손짓(소개) · 잡지 않음', intro && !intro2.held && intro2.caught === 0, { intro, moods: [...seenMoods], after: intro2 });
  await M(HELP);
  await M(`m.npcSim = true; const N = m.npc; const V = m.player.cat.root.position.constructor;
    window.__n = {
      B: (id) => N.byId(id).h.brain,
      reset() { m.physics.restoreAll(); m.grow.jumpTo(0); N.reset(); for (const x of N.list) x.h.brain.skipCalm(); },
      put(id, x, z, yaw) { const b = this.B(id); b.mover.pos.set(x, 0, z); b.mover.yaw = yaw * Math.PI / 180; b.mover.v = 0; },
      run(n, stop, inp) { const moods = {}; let air = 0; for (let i = 0; i < n; i++) { m.sim(1, inp ? inp(i) : {}); if (m.player.state.mode === 'air') air++; for (const x of N.list) (moods[x.def.id] ??= new Set()).add(x.h.mood()); if (stop && stop()) break; }
        const out = {}; for (const k in moods) out[k] = [...moods[k]]; return { moods: out, air, holder: N.holder(), held: m.player.held, caught: N.caughtCount, at: [+m.player.state.x.toFixed(2), +m.player.state.z.toFixed(2)] }; },
    };`);
  const NN = (code, ...a) => M(`const n = window.__n, N = m.npc, P = m.player, G = m.grow, V = P.cat.root.position.constructor; ${code}`, ...a);
  // 1) 가만히 있는 고양이는 안 쫓음 → 물건이 떨어진 뒤(말썽) 본 고양이를 쫓음
  const q1 = await NN('n.reset(); n.put("patrol", 11.6, -26.6, 0); P.reset(11.6, -12.2, 270, 0); return n.run(180);');
  const q2 = await NN('m.physics.byId("fishchunk0").push(new V(2.2, 0.8, 0)); return n.run(360, () => ["chase", "shoo", "grab"].includes(n.B("fish").mood()) && false);');
  check('상인: 가만히 있는 고양이는 안 쫓음', !q1.moods.fish.some((x) => ['spot', 'chase'].includes(x)), q1.moods.fish);
  check('상인: 말썽(물건 떨어짐) 뒤 본 고양이를 쫓음', q2.moods.fish.includes('spot') && q2.moods.fish.includes('chase'), q2.moods.fish);
  check('×3 혼자서는 못 안음 → 쫓아내는 손짓(가까우면 고양이가 놀라 튐)', q2.moods.fish.includes('shoo') && !q2.held && q2.caught === 0, { fish: q2.moods.fish, air: q2.air });
  // 2) 둘이 모이면 안아 듦 → 뿌리치기(연타)
  const q3 = await NN('n.reset(); P.reset(11.8, -12.0, 270, 0); n.put("fish", 10.4, -12.6, 60); n.put("patrol", 13.2, -11.4, -120); m.sim(10); n.B("fish").testChase(); n.B("patrol").testChase(); return n.run(900, () => P.held);');
  check('×3 상인 둘이 모이면 안아 듦', q3.held && !!q3.holder, q3);
  // 뿌리치기는 실제 키(스페이스 연타) · 실제 시간
  const f0 = await NN('m.npcSim = false; m.manual = false; return N.escape.frees;');
  let fr = 0;
  for (let i = 0; i < 40 && !fr; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(90); fr = await NN('return N.escape.frees - a[0];', f0); }
  await page.waitForTimeout(1200);
  const q4 = await NN('const r = { frees: N.escape.frees - a[0], held: P.held, mode: P.state.mode, holder: N.holder(), hm: N.list.map((x) => x.h.mood()) }; m.manual = true; m.npcSim = true; return r;', f0);
  check('안겨 가는 동안 연타 → 뿌리치고 빠져나옴', q4.frees === 1 && !q4.held, q4);
  // 3) 잡히면 입구 쪽으로 옮겨짐 + 게이지 깎임(뿌리치지 않음)
  const q5 = await NN('n.reset(); G.add(60); const r0 = m.round.stats().ratio; P.reset(11.8, -12.0, 270, 0); n.put("fish", 10.4, -12.6, 60); n.put("patrol", 13.2, -11.4, -120); m.sim(10); n.B("fish").testChase(); n.B("patrol").testChase(); const r = n.run(2400, () => N.caughtCount > 0); return { ...r, r0 };');
  await page.waitForTimeout(800); // 어두워졌다 입구에서(실제 시간 0.42초)
  const q5b = await NN('return { at: [+P.state.x.toFixed(2), +P.state.z.toFixed(2)], ratio: m.round.stats().ratio, caught: m.round.stats().caught };');
  check('잡히면 입구로 옮겨짐 + 크기 게이지 조금 깎임', q5.caught === 1 && Math.hypot(q5b.at[0] - 11.0, q5b.at[1] + 3.4) < 0.3 && q5b.ratio < q5.r0 && q5b.caught === 1, { q5, q5b });
  // 4) 숨으면(점포 틈) 들여다보다 포기 · 높은 곳(천막 위)은 올려다보다 포기
  const q6 = await NN('n.reset(); P.reset(6.0, -3.45, 90, 0); n.put("patrol", 10.4, -3.6, -90); n.put("fish", 10.4, -6.0, -90); m.sim(5); n.B("patrol").testChase(); return n.run(900);');
  check('점포 틈에 숨으면 들여다보다 포기(못 잡음)', q6.moods.patrol.includes('peek') && !q6.held && q6.caught === 0 && !['chase', 'peek'].includes(await NN('return n.B("patrol").mood();')), q6.moods.patrol);
  const q7 = await NN('n.reset(); P.reset(9.95, -12.4, 0, 2.22); n.put("fish", 10.6, -11.2, -90); m.sim(5); n.B("fish").testChase(); return n.run(900);');
  check('천막 위(2.2 m)는 올려다보다 포기(사다리 없음)', q7.moods.fish.includes('lookup') && !q7.held, q7.moods.fish);
  // 5) ×5: 못 잡음 — 들어 보다 포기·막으며 뒷걸음
  const q8 = await NN('n.reset(); G.jumpTo(1); P.reset(12.0, -12.0, 270, 0); n.put("fish", 10.0, -12.4, 80); n.put("patrol", 14.2, -11.6, -100); m.sim(10); n.B("fish").testChase(); n.B("patrol").testChase(); return n.run(900);');
  check('×5 에선 못 잡음(들어 보다 포기 · 뒷걸음)', !q8.held && q8.caught === 0 && [...q8.moods.fish, ...q8.moods.patrol].some((x) => x === 'block' || x === 'backoff'), q8.moods);
  // 6) 길찾기: 시장 끝에서 끝까지(0.3 m 칸 A*, 힙)
  const q9 = await NN('const nav = N.byId("patrol").h.nav; const t0 = performance.now(); let ok = 0; for (let i = 0; i < 20; i++) { if (nav.path({ x: 11.6, z: -1.5 }, { x: 22 + (i % 3), z: -27 }) ) ok++; } return { ms: +((performance.now() - t0) / 20).toFixed(2), ok, cells: nav.nx * nav.nz };');
  check('상인 길찾기: 시장 끝→끝 한 번 8 ms 아래', q9.ok === 20 && q9.ms < 8, q9);
  await NN('n.reset(); P.reset(11.0, -3.4, 180, 0); m.npcSim = false;');
  check('콘솔 오류 0(상인)', errs.length === 0, errs.slice(0, 5));
  allErrs.push(...errs);
  await ctx.close();
}

// ---- 거실 → 시장 넘어가기(실제 시간): 거실 끝 장면(?outro=1) → 골목 줄어듦·물러남 → 어두워짐 → 같은 화면에 시장 ----
if (what === 'flow' || what === 'all') {
  for (const kind of ['pc', 'phone']) {
  const phone = kind === 'phone';
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`${base}/lab/house.html?play=1&outro=1&fs=0${phone ? '&device=touch' : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__toMarket?.phase === 'pull', null, { timeout: 120000 });
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `shots/market-npc/${kind}-flow-1-shrink.png` });
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `shots/market-npc/${kind}-flow-2-apartment.png` });
  await page.waitForFunction(() => window.__toMarket?.phase === 'done' && window.__market, null, { timeout: 90000 });
  const r = await page.evaluate(() => ({ phase: window.__toMarket.phase, ms: window.__toMarket.ms, house: window.__house.round.stats().over, from: window.__market.round.stats().from, npc: window.__market.npc?.list.length, cards: window.__market.round.cards(), houseHud: document.querySelectorAll('.hr-top,.hr-card').length }));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `shots/market-npc/${kind}-flow-3-market.png` });
  check(`${kind} 거실 끝 장면 → 시장 시작(거실 이김 · 거실 결과 넘김 · 상인 3 · 밝아질 때 이름 카드 · 거실 글자 치움)`, r.phase === 'done' && r.house === 'win' && r.from && r.npc === 3 && r.cards.name && r.houseHud === 0, r);
  await page.waitForTimeout(2500);
  check(`${kind} 콘솔 오류 0(넘어가기)`, errs.length === 0, errs.slice(0, 5));
  allErrs.push(...errs);
  await ctx.close();
  }
}

// ---- 상인 사진(PC 1600×900 · 폰 390×844) → shots/market-npc/ ----
if (what === 'npcshots' || what === 'all') {
  for (const kind of ['pc', 'phone']) {
    const { ctx, page, errs, M } = await open(kind);
    const shot = (n) => page.screenshot({ path: `shots/market-npc/${kind}-${n}.png` });
    for (let i = 0; i < 60 && !(await M('return m.npc.introDone;')); i++) await page.waitForTimeout(250);
    await page.waitForTimeout(500);
    await shot('1-intro'); // 장치 C: 생선 상인 손짓 + 한 줄 안내
    // 생선 상인 앞모습(앞치마): 고양이를 상인 앞 큰길에 두고 카메라는 고양이 뒤
    await M('m.manual = true; const b = m.npc.byId("fish").h.brain; b.mover.pos.set(10.1, 0, -13.3); b.mover.yaw = Math.PI / 2; b.perform([b.steps.wait(6)]); m.player.reset(12.6, -13.1, 270, 0); m.player.cam.reset(12.6, 0, -13.1, -Math.PI / 2); m.player.sim(5); m.npcSim = true;');
    await page.waitForTimeout(1500);
    await M('m.sim(30);');
    await page.waitForTimeout(400);
    await shot('2-fish-front');
    // 둘이 모여 안아 듦(고정 걸음으로 안을 때까지 → 실제 시간 1.2초)
    await M(`m.physics.restoreAll(); m.grow.jumpTo(0); m.npc.reset(); for (const x of m.npc.list) x.h.brain.skipCalm(); const B = (id) => m.npc.byId(id).h.brain;
      m.player.reset(11.8, -12.0, 270, 0); B('fish').mover.pos.set(10.4, 0, -12.6); B('patrol').mover.pos.set(13.2, 0, -11.4); m.sim(10); B('fish').testChase(); B('patrol').testChase();
      for (let i = 0; i < 900 && !m.player.held; i++) m.sim(1); for (let i = 0; i < 70; i++) m.sim(1); m.npcSim = false; m.manual = false;`);
    await page.waitForTimeout(900);
    await shot('3-held');
    await page.waitForTimeout(2600);
    await shot('4-carry');
    // ×5: 막으며 뒷걸음
    await M(`m.manual = true; m.npcSim = true; m.physics.restoreAll(); m.npc.reset(); m.player.hold(null); m.grow.jumpTo(1); for (const x of m.npc.list) x.h.brain.skipCalm(); const B = (id) => m.npc.byId(id).h.brain;
      m.player.reset(12.4, -12.0, 270, 0); m.player.cam.reset(12.4, 0, -12.0, -Math.PI / 2 + 0.5); B('fish').mover.pos.set(10.0, 0, -12.6); m.sim(10); B('fish').testChase(); for (let i = 0; i < 260; i++) m.sim(1); m.npcSim = false; m.manual = false;`);
    await page.waitForTimeout(700);
    await shot('5-x5-block');
    check(`상인 사진 ${kind} 콘솔 오류 0`, errs.length === 0, errs.slice(0, 5));
    allErrs.push(...errs);
    await ctx.close();
  }
}

if (what === 'perf' || what === 'all') {
  const { ctx, page, errs, M } = await open('pc');
  await page.waitForTimeout(3000);
  // 실제 시간 6초: 큰길을 뛰며 과일 상자 탑을 밀고 앞발(와르르) → 초당 화면 · 그리기 최대 · 깨어 있는 물체 최대
  const perf = await M(`const R = window.__marketR; m.player.script([{ n: 50, mx: -0.55, mz: -0.83 }, { n: 1, paw: true }, { n: 60 }, { n: 80, mz: -1, run: true }, { n: 60, mx: 0.3, mz: -1, run: true }, { n: 1, paw: true }, { n: 60 }]);
    let frames = 0, calls = 0, tris = 0, awake = 0; const t0 = performance.now();
    await new Promise((res) => { const f = () => { frames++; calls = Math.max(calls, R.info.render.calls); tris = Math.max(tris, R.info.render.triangles); awake = Math.max(awake, m.physics.awakeCount()); if (performance.now() - t0 < 6000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    return { fps: +(frames / ((performance.now() - t0) / 1000)).toFixed(1), calls, tris, awake, down: m.physics.propsDown().length };`);
  check('PC 1600×900: 초당 55 화면 넘게', perf.fps >= 55, perf);
  check('그리기 100 이하', perf.calls <= 100, perf.calls);
  check('깨어 있는 물리 물체 상한(26) 근처 이하', perf.awake <= 30, perf.awake);
  check('콘솔 오류 0(성능)', errs.length === 0, errs.slice(0, 5));
  allErrs.push(...errs);
  await ctx.close();
}

if (what === 'shots' || what === 'all') {
  for (const kind of ['pc', 'phone']) {
    const { ctx, page, errs, M } = await open(kind);
    await page.waitForTimeout(1300);
    await page.screenshot({ path: `${OUT}/${kind}-1-start.png` }); // 할 일 카드 크게
    await page.waitForTimeout(2200);
    await M('m.player.script([{ n: 50, mx: -0.55, mz: -0.83 }, { n: 1, paw: true }, { n: 40 }]);');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/${kind}-2-topple.png` });
    await M('m.player.reset(9.95, -11.6, 180, 2.22); m.player.cam.reset(9.95, 2.22, -11.6, Math.PI);');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/${kind}-3-awning.png` });
    await M('m.player.reset(10.9, -14.2, 90, 4.0); m.player.cam.reset(10.9, 4.0, -14.2, Math.PI / 2);');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/${kind}-4-beam.png` });
    await M('m.physics.restoreAll(); m.player.reset(12, -6, 180, 0); m.grow.fillUp();');
    await page.waitForTimeout(3600); // 쑥 + 상자 벽 비추기(2초) 뒤
    await M('m.player.cam.reset(12, 0, -6, Math.PI);');
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/${kind}-5-x5.png` });
    await M('m.grow.fillUp(); m.player.reset(13.2, -9.6, 180, 0);');
    await page.waitForTimeout(3300);
    await page.screenshot({ path: `${OUT}/${kind}-6-end.png` });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${OUT}/${kind}-7-card.png` });
    check(`사진 ${kind} 콘솔 오류 0`, errs.length === 0, errs.slice(0, 5));
    allErrs.push(...errs);
    await ctx.close();
  }
}

await browser.close();
console.log(fails ? `${fails}개 실패` : '모두 통과', allErrs.length ? `(콘솔 오류 ${allErrs.length})` : '');
process.exit(fails ? 1 : 0);

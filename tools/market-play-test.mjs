// 시장 1차 판 놀이 시험(lab/market.html, lab/market/marketPlay.ts — 11-26 실제 크기: 어른 고양이 배율 1.0 한 단계 · 말썽 게이지): 높이 길 3개를 실제 점프로 한 칸씩
// (실제 고양이 점프 1.5 m + 앞발 걸기로 안 되는 1.78 m 칸은 '못 오름'이 맞음 — 중간 발판 제안) · 처음 10초 와르르 · 좁은 곳 끼임 0 · 아무렇게나 20초 끼임 0 ·
// 말썽 가득 → 'market-mischief-full' 신호 → 끝 장면(지금은 천창 아래 → 지붕 위 → 결과 카드) · 카드(이름 D·할 일 A) · 성능(PC: 초당 화면·그리기·세상 삼각형·깨어 있는 물체) · 콘솔 오류 0.
// 사진(PC 1600×900 · 폰 390×844) → shots/market-play/.  숫자는 고정 걸음 1/60초(api.manual = true · api.sim), 끝 장면·성능·사진은 실제 시간.
// 상인(npc: 말썽 뒤 쫓음·혼자서도 안아 듦(실제 크기)·뿌리치기(어른 14번)·잡히면 입구+게이지·숨으면/높은 곳 포기·어른도 끝까지 잡음·소개 장면·길찾기) · 거실 → 시장(flow: 현관 탈출 → 골목 → 시장).
// 사용: BASE=http://localhost:5231 node tools/market-play-test.mjs [num|npc|flow|perf|shots|npcshots|toolshots|all]   (기본 all · 주소에 ?fs=0 을 붙임)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5231';
const what = process.argv[2] ?? 'all';
const OUT = 'shots/market-play';
// 손 도구 시험·사진 자리: [상인, 상인 x, z, yaw, 고양이 x, z, 카메라 옆 돌림(라디안), 사진 찍을 고정 걸음들]
const TOOL_SET = [
  ['fish', 10.1, -13.3, -90, 11.45, -12.7, 0.45, [72, 90, 102, 150]],
  ['tteok', 12.7, -25.8, 90, 11.3, -25.2, -0.45, [60, 70, 80, 150]],
  ['patrol', 15.2, -11.5, 0, 15.0, -10.1, 0.45, [50, 60, 72, 150]],
];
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
  await page.goto(`${base}/lab/market.html?fs=0&bigcat=0${phone ? '&device=touch' : ''}`, { waitUntil: 'load' }); // bigcat=0: 말썽 가득 = 예전 천창 끝(빅캣 20초는 tools/bigcat-test.mjs)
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

  // ---- 높이 길 3개: 한 칸씩 실제 점프(점프 단추 꾹 + 방향). [자리 x, z, 발 높이] → 다음 칸 · 실제 크기에서 오를 수 있어야 하나(ok). 실패면 걸어서 뛰는 거리·누르는 길이를 바꿔 다시 ----
  //  실제 고양이 점프 1.5 m(서 있는 키 0.3 m × 5) + 앞발 걸기 0.18 m = 약 1.68 m 까지. 1.78·1.79 m 칸은 못 오름이 맞음(보고서: 중간 발판 제안) ·
  //  바닥 → 좌판은 약 1 m 앞에서 뜀(옛 ×3 은 1.8 m 앞에서도 닿았음 — 몸이 작아 멀리 못 뜀)
  const PATHS = {
    '서쪽(생선)': [[[10.5, -12.4, 0], [9.45, -12.4, 0.91], true], [[9.45, -12.4, 0.91], [9.95, -12.4, 2.22], true], [[9.95, -13.4, 2.22], [10.9, -14.2, 4.0], false]],
    // 가운데: 앞 쌀자루(0.43) → 바로 옆 네 단 쌀자루 더미(0.83, 구운 상자) 서쪽 끝에서 → 천막(한 칸 1.39 m). 11-26: 0.43 → 천막 1.79 m 는 못 오르지만 이 더미로 돌아가면 됨(새 발판 필요 없음)
    '가운데(곡물)': [[[12.5, -18.9, 0], [13.35, -18.8, 0.43], true], [[13.35, -18.8, 0.43], [13.9, -18.85, 0.83], true], [[13.9, -18.85, 0.83], [13.0, -19.4, 2.22], true], [[13.05, -18.75, 2.22], [13.62, -19.6, 3.0], true]],
    '동쪽(그릇)': [[[22.5, -1.9, 0], [23.45, -2.0, 0.85], true], [[23.45, -2.0, 0.85], [23.0, -2.0, 2.22], true], [[22.95, -1.0, 2.22], [23.66, -1.9, 3.0], true]],
  };
  const names = { 0: '바닥', 0.43: '쌀자루', 0.83: '쌀자루 더미', 0.85: '좌판', 0.91: '얼음 좌판', 2.22: '천막', 3.0: '간판', 4.0: '광장 철골 보' };
  for (const [name, hops] of Object.entries(PATHS)) {
    const got = [];
    let ok = true;
    for (const [a, b, want] of hops) {
      let r = null;
      for (const w of [0, 8, 14, 22]) for (const hold of [30, 12]) {
        if (r) break;
        const s = await T('return t.hop(a[0], a[1], a[2], a[3]);', a, b, w, hold);
        if (Math.abs(s.g - b[2]) < 0.15) r = s;
      }
      if (!!r !== want) ok = false;
      got.push(`${names[a[2]] ?? a[2]} ${a[2]} → ${names[b[2]] ?? b[2]} ${b[2]}(한 칸 ${(b[2] - a[2]).toFixed(2)} m) ${r ? '오름' : '못 오름'}${!!r !== want ? '(뜻밖)' : ''}`);
    }
    check(`높이 길 ${name}(실제 크기 어른)`, ok, got.join(' · '));
  }

  // ---- 처음 10초: 입구에서 정면 왼쪽 과일 상자 탑으로 걸어가 밀고 앞발 → 와르르 ----
  await T('m.physics.restoreAll(); G.jumpTo(0); P.reset(11.0, -3.4, 180, 0); m.round.skipTo(0);');
  const ten = await T(`let tt = 0, first = -1; const go = (n, inp) => { for (let i = 0; i < n; i++) { m.sim(1, i === 0 ? inp : { ...inp, jump: false, paw: false }); m.round.update(1 / 60); tt += 1 / 60; if (first < 0 && m.physics.propsDown().length) first = tt; } };
    go(20, {}); go(80, t.deg(215)); go(53, t.deg(250)); go(1, { paw: true }); go(90, {}); go(80, t.deg(200)); go(1, { paw: true }); go(90, {}); go(120, t.deg(180, true)); // 어른 걷기 1.06 m/s(옛 ×3 1.4) → 걷는 시간 1.32배
    return { first: +first.toFixed(1), t: +tt.toFixed(1), down: m.physics.propsDown().length, best: m.round.stats().best, ratio: m.round.stats().ratio, awake: m.physics.awakeCount() };`);
  check('처음 10초 안에 와르르(물건 셋 넘게 떨어짐, 연쇄)', ten.first >= 0 && ten.first < 10 && ten.down >= 3 && ten.best >= 3, ten);

  // ---- 어른 끼임: 아무렇게나 20초(여섯 곳에서 — 큰길·옆길·가로길·서·동 뒷골목·북쪽) ----
  for (const [x, z] of [[11.5, -4], [22, -12], [14, -16.4], [1.5, -10], [32, -10], [17, -26]]) {
    const r = await T('m.physics.restoreAll(); G.jumpTo(0); P.reset(a[0], a[1], 180, 0); return t.roam(7 + Math.round(a[0] + a[1]), 1200);', x, z);
    check(`어른 끼임 0 (${x}, ${z})`, r.over === 0 && r.trapped === 0, r);
  }

  // ---- 좁은 곳(가게 안·점포 틈·천막 위·얼음 좌판 위·곡물 가게 안·뒷골목): 어른이 그 자리에서 박히지 않고 걸어 나옴 ----
  const tight = [['과일 가게 안', 7.6, -1.65, 90, 0, [11.5, -1.65]], ['점포 틈(0.9 m)', 5.8, -3.45, 90, 0, [11.5, -3.45]], ['천막 위', 9.95, -12.4, 0, 2.22, [11.5, -12.4]],
    ['얼음 좌판 위', 9.45, -12.4, 0, 0.91, [11.5, -12.4]], ['곡물 가게 안', 15.2, -19.6, 90, 0, [11.5, -19.6]], ['뒷골목(서)', 1.5, -10, 0, 0, [1.5, -16.4]]];
  for (const [name, x, z, yaw, g, out] of tight) {
    const r = await T(`m.physics.restoreAll(); G.jumpTo(0); P.reset(a[0], a[1], a[2], a[3]); m.sim(20); let ov = G.overlap();
      let i = 0, px = P.state.x, pz = P.state.z, hold = 0; for (; i < 480; i++) { const dx = a[4][0] - P.state.x, dz = a[4][1] - P.state.z, l = Math.hypot(dx, dz) || 1; if (l < 0.6) break;
        const stuck = i % 30 === 29 && Math.hypot(P.state.x - px, P.state.z - pz) < 0.1; if (i % 30 === 29) { px = P.state.x; pz = P.state.z; } // 막히면(쌀자루 등) 사람처럼 점프로 넘음
        if (stuck) hold = 30; m.sim(1, { mx: dx / l, mz: dz / l, jump: stuck, jumpHeld: hold-- > 0 }); ov = Math.max(ov, P.state.mode === 'air' ? 0 : G.overlap()); }
      return { secs: +(i / 60).toFixed(1), out: i < 480, over: +(ov * 100).toFixed(1), at: t.st() };`, x, z, yaw, g, out);
    check(`좁은 곳 어른: ${name} → 박힘 없이 나옴`, r.out && r.over < 1, r);
  }
  // 먹기: 생선 토막을 좌판에서 떨어뜨림 → 그 앞에서 F(앞발 단추) → 고개 숙여 먹음 → 게이지 + 할 일 칸 1(생선)
  const eat = await T(`m.physics.restoreAll(); G.jumpTo(0); const V = m.player.cat.root.position.constructor; const r0 = m.round.stats().ratio;
    const f = m.physics.items().find((i) => i.id === 'fishchunk0'); m.physics.byId('fishchunk0').push(new V(3.0, 0.8, 0)); m.sim(150); // 어른 앞발 세기쯤(옛 ×3 2.2 는 생선 상자 위에 걸림)
    const g = m.physics.items().find((i) => i.id === 'fishchunk0');
    P.reset(g.x + 0.3, g.z, -90, 0); m.sim(30); const can = m.eat.canEat(); m.sim(1, { paw: true }); m.sim(120); // 어른: 생선 바로 앞(옛 ×3 는 1.05 m 떨어져서)
    const s = m.round.stats(); return { from: [+f.x.toFixed(2), +f.y.toFixed(2)], to: [+g.x.toFixed(2), +g.y.toFixed(2)], can, ate: s.ate, fish: s.done[0], eaten: m.physics.items().find((i) => i.id === 'fishchunk0').eaten, gain: +(s.ratio - r0).toFixed(3) };`);
  check('먹기: 떨어진 생선 토막 앞에서 F → 먹음(게이지 + 할 일 칸 1)', eat.ate >= 1 && eat.eaten && eat.fish && eat.gain > 0, eat);
  // 깨어 있는 물체 상한: 물건 60개를 한꺼번에 살짝 밀어 깨움 → 한 걸음 뒤 상한(rules houseMarket.maxAwake) 이하로 재움
  const cap = await T(`G.jumpTo(0); m.physics.restoreAll(); const ids = m.physics.items().map((i) => i.id).slice(0, 60); const V = m.player.cat.root.position.constructor;
    for (const id of ids) m.physics.byId(id)?.push(new V(0.05, 0.02, 0.05)); m.sim(2); const a = m.physics.awakeCount(); m.sim(240); return { woke: ids.length, after: a, later: m.physics.awakeCount() };`);
  check('깨어 있는 물리 물체 상한 26(60개를 깨워도)', cap.after <= 26 && cap.later <= 26, cap);
  // 붙박이: 손수레(24 kg)·쌀자루(20 kg)·상자 벽은 실제 크기 고양이가 못 밂(빅캣용) · 말풍선 없음
  const lock = await T('G.jumpTo(0); const L = m.physics.lockState().filter((i) => i.locked); const V = m.player.cat.root.position.constructor; G.locked(L[0].id, new V(12, 0.5, -10)); return { n: L.length, ids: [...new Set(L.map((i) => i.id.replace(/\\d+$/, "")))], say: document.querySelector(".hg-say").classList.contains("on") };');
  check('어른 = 손수레·쌀자루·상자 벽 붙박이(15) · \'더 커지면\' 말풍선 없음', lock.n === 15 && !lock.say, lock);

  // ---- 끝(실제 시간): 말썽 가득 → 'market-mischief-full' 신호 → (기본) 천창 아래 → 쑥 + 위로 솟음 + 카메라 지붕 위 → 결과 카드 ----
  await M('window.__sig = 0; addEventListener("market-mischief-full", () => window.__sig++);');
  await T('m.physics.restoreAll(); G.jumpTo(0); m.round.skipTo(100); m.sim(5); G.fillUp(); P.reset(13.2, -13.0, 0, 0); P.cam.reset(13.2, 0, -13.0, 0); m.manual = false;');
  await page.waitForTimeout(500);
  const hint = await M('return { hint: m.round.cards().hint && !m.end.active, sig: window.__sig, sky: m.skyOn, maxed: m.grow.maxed };');
  // 걸어서 천창 아래 빛 고리로(남쪽 = +z): 실제 입력 대본
  await M('m.player.script([{ n: 120, mz: 1 }]);');
  await page.waitForTimeout(2600);
  const e1 = await M('return m.end.info();');
  await page.waitForTimeout(4600);
  await M('window.__ending.skip();'); // 11-26 엔딩이 길어짐(한 바퀴·올려다봄·잠·꿈): 누르기 건너뛰기와 같게 → 지붕 위에서 바로 결과 카드
  await page.waitForTimeout(300);
  const e2 = await M('return { end: m.end.info(), over: m.round.over, cards: m.round.cards() };');
  check('말썽 가득: 신호 한 번 · (기본) 천창 끝 켜짐 · 위 띠 "광장 천창 아래로" 보임', hint.hint && hint.sig === 1 && hint.sky && hint.maxed, hint);
  check('천창 아래 빛 고리로 걸어가면 끝 장면 시작', e1.on, e1);
  check('끝 장면: 천창 유리·틀 사라짐 · 지붕 위로 솟음(몸 4 m 넘게) · 카메라 지붕 위 · 결과 카드', e2.end.glassHidden && e2.end.y > 4 && e2.end.cam > 6.5 && e2.over === 'win' && e2.cards.card, e2);
  await page.screenshot({ path: `${OUT}/num-end.png` });
  // 한 판 더 → 되돌림
  await page.click('.mk-card button');
  await page.waitForTimeout(600);
  const back = await M('return { end: m.end.info(), over: m.round.over, stage: m.grow.stage, x: +m.player.state.x.toFixed(2) };');
  check('[한 판 더]: 끝 장면 되돌림 · 어른 · 입구에서', !back.end.on && !back.end.glassHidden && back.over === null && back.stage === 0 && Math.abs(back.x - 11.0) < 0.3, back);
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
      reset() { m.physics.restoreAll(); m.grow.jumpTo(0); m.player.hold(null); N.reset(); for (const x of N.list) x.h.brain.skipCalm(); },
      put(id, x, z, yaw) { const b = this.B(id); b.mover.pos.set(x, 0, z); b.mover.yaw = yaw * Math.PI / 180; b.mover.v = 0; },
      run(n, stop, inp) { const moods = {}; let air = 0; for (let i = 0; i < n; i++) { m.sim(1, inp ? inp(i) : {}); if (m.player.state.mode === 'air') air++; for (const x of N.list) (moods[x.def.id] ??= new Set()).add(x.h.mood()); if (stop && stop()) break; }
        const out = {}; for (const k in moods) out[k] = [...moods[k]]; return { moods: out, air, holder: N.holder(), held: m.player.held, caught: N.caughtCount, at: [+m.player.state.x.toFixed(2), +m.player.state.z.toFixed(2)] }; },
    };`);
  const NN = (code, ...a) => M(`const n = window.__n, N = m.npc, P = m.player, G = m.grow, V = P.cat.root.position.constructor; ${code}`, ...a);
  // 0) 손 도구로 쫓아내기(11-26, merchantTools): 생선 물바가지 · 떡 부채 · 순찰 빗자루 — 고양이가 놀라 물러남(잡지 않음) · 끼지 않고 바로 다시 걸음
  for (const [id, mx, mz, myaw, cx, cz] of TOOL_SET) {
    const r = await NN(`n.reset(); for (const x of ['fish', 'tteok', 'patrol']) if (x !== a[0]) n.put(x, ...(x === 'patrol' ? [22.0, -12.0, 0] : x === 'fish' ? [10.1, -13.3, -90] : [12.7, -25.8, 90]));
      n.put(a[0], a[1], a[2], a[3]); P.reset(a[4], a[5], Math.atan2(a[1] - a[4], a[2] - a[5]) * 180 / Math.PI, 0); m.sim(4);
      const s0 = N.toolInfo().startled, x0 = P.state.x, z0 = P.state.z; N.testShoo(a[0]);
      const r1 = n.run(200); const s1 = N.toolInfo(); const away = Math.hypot(P.state.x - a[1], P.state.z - a[2]) - Math.hypot(x0 - a[1], z0 - a[2]);
      let ov = 0; const x1 = P.state.x, z1 = P.state.z, ex = x1 - a[1], ez = z1 - a[2], el = Math.hypot(ex, ez) || 1; for (let i = 0; i < 70; i++) { m.sim(1, { mx: ex / el, mz: ez / el }); ov = Math.max(ov, G.overlap()); }
      return { startled: s1.startled - s0, away: +away.toFixed(2), mode: P.state.mode, moved: +Math.hypot(P.state.x - x1, P.state.z - z1).toFixed(2), ov: +(ov * 100).toFixed(1), held: r1.held, moods: r1.moods[a[0]], fx: s1.fx, kind: s1.list.find((x) => x.id === a[0]).kind };`, id, mx, mz, myaw, cx, cz);
    check(`도구 쫓아내기 ${id}(${r.kind}): 놀라 물러남 · 잡지 않음 · 끼지 않고 다시 걸음`, r.startled === 1 && r.away > 0.4 && !r.held && r.mode !== 'air' && r.moved > 0.2 && r.ov < 1 && (id !== 'fish' || r.fx.wets > 0), r);
  }
  // 쫓지 않을 때: 생선 좌판 앞에서 서성이면(말썽 없음) 도구로 쫓아냄 · 같은 상인은 cool 초에 한 번(가두지 않음) · 쫓기(spot/chase)로 번지지 않음
  const cs = await NN(`n.reset(); n.put('patrol', 22.0, -12.0, 0); n.put('tteok', 12.7, -25.8, 90); window.__market.npc.byId('fish').h.brain.forceRoutine(0); P.reset(9.3, -12.7, 90, 0.91); m.sim(3);
    const t0 = N.toolInfo().startled; let near = 0; for (let k = 0; k < 10; k++) { const r = n.run(60, null, () => { const dx = 9.35 - P.state.x, dz = -12.8 - P.state.z, l = Math.hypot(dx, dz); return l > 0.15 ? { mx: dx / l * 0.5, mz: dz / l * 0.5 } : {}; }); }
    const ti = N.toolInfo(); return { startled: ti.startled - t0, shoos: ti.list.find((x) => x.id === 'fish').shoos, fishMood: n.B('fish').mood() };`);
  check('쫓지 않을 때도 좌판 앞에서 서성이면 물바가지로 쫓아냄 · 10초에 2번 이하(가두지 않음)', cs.shoos >= 1 && cs.shoos <= 2 && cs.startled >= 1, cs);
  const dr = await NN('N.dropTools(); m.sim(30); const a1 = N.toolInfo().list.every((x) => x.dropped); n.reset(); m.sim(2); return { a1, a2: N.toolInfo().list.every((x) => !x.dropped) };');
  check('빅캣용 dropTools: 도구 떨어뜨림 → [한 판 더] reset 에 되돌림', dr.a1 && dr.a2, dr);
  // 1) 가만히 있는 고양이는 안 쫓음 → 물건이 떨어진 뒤(말썽) 본 고양이를 쫓음
  const q1 = await NN('n.reset(); n.put("patrol", 11.6, -26.6, 0); P.reset(11.6, -12.2, 270, 0); return n.run(180);');
  const q2 = await NN('m.physics.byId("fishchunk0").push(new V(2.2, 0.8, 0)); return n.run(360, () => ["chase", "shoo", "grab"].includes(n.B("fish").mood()) && false);');
  check('상인: 가만히 있는 고양이는 안 쫓음', !q1.moods.fish.some((x) => ['spot', 'chase'].includes(x)), q1.moods.fish);
  check('상인: 말썽(물건 떨어짐) 뒤 본 고양이를 쫓음', q2.moods.fish.includes('spot') && q2.moods.fish.includes('chase'), q2.moods.fish);
  const q2b = await NN('n.put("patrol", 11.6, -26.6, 0); n.put("tteok", 12.7, -25.8, 90); P.reset(11.8, -12.4, 270, 0); n.put("fish", 10.4, -12.6, 60); m.sim(5); n.B("fish").testChase(); return n.run(900, () => P.held);');
  check('실제 크기: 상인 혼자서도 안아 듦(손짓으로 쫓기만 하지 않음)', q2b.held && q2b.holder === 'fish' && !q2b.moods.fish.includes('shoo'), { fish: q2b.moods.fish, holder: q2b.holder });
  // 2) 둘이 모이면 안아 듦 → 뿌리치기(연타)
  const q3 = await NN('n.reset(); P.reset(11.8, -12.0, 270, 0); n.put("fish", 10.4, -12.6, 60); n.put("patrol", 13.2, -11.4, -120); m.sim(10); n.B("fish").testChase(); n.B("patrol").testChase(); return n.run(900, () => P.held);');
  check('상인 둘이 쫓아도 안아 듦(한 명이)', q3.held && !!q3.holder, q3);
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
  check('잡히면 입구로 옮겨짐 + 말썽 게이지 조금 깎임', q5.caught === 1 && Math.hypot(q5b.at[0] - 11.0, q5b.at[1] + 3.4) < 0.3 && q5b.ratio < q5.r0 && q5b.caught === 1, { q5, q5b });
  // 4) 숨으면(점포 틈) 들여다보다 포기 · 높은 곳(천막 위)은 올려다보다 포기
  const q6 = await NN('n.reset(); P.reset(6.0, -3.45, 90, 0); n.put("patrol", 10.4, -3.6, -90); n.put("fish", 10.4, -6.0, -90); m.sim(5); n.B("patrol").testChase(); return n.run(900);');
  check('점포 틈에 숨으면 들여다보다 포기(못 잡음)', q6.moods.patrol.includes('peek') && !q6.held && q6.caught === 0 && !['chase', 'peek'].includes(await NN('return n.B("patrol").mood();')), q6.moods.patrol);
  const q7 = await NN('n.reset(); P.reset(9.95, -12.4, 0, 2.22); n.put("fish", 10.6, -11.2, -90); m.sim(5); n.B("fish").testChase(); return n.run(900);');
  check('천막 위(2.2 m)는 올려다보다 포기(사다리 없음)', q7.moods.fish.includes('lookup') && !q7.held, q7.moods.fish);
  // 5) 어른(실제 크기)도 끝까지 잡음 — '들어 보다 포기·뒷걸음'(옛 ×5) 반응은 안 나옴
  const q8 = await NN('n.reset(); P.reset(12.0, -12.0, 270, 0); n.put("fish", 10.0, -12.4, 80); n.put("patrol", 14.2, -11.6, -100); m.sim(10); n.B("fish").testChase(); n.B("patrol").testChase(); return n.run(900, () => P.held);');
  check('어른도 끝까지 잡음(포기·뒷걸음 없음)', q8.held && ![...q8.moods.fish, ...q8.moods.patrol].some((x) => x === 'block' || x === 'backoff'), q8.moods);
  // 6) 길찾기: 시장 끝에서 끝까지(0.3 m 칸 A*, 힙)
  const q9 = await NN('const nav = N.byId("patrol").h.nav; const t0 = performance.now(); let ok = 0; for (let i = 0; i < 20; i++) { if (nav.path({ x: 11.6, z: -1.5 }, { x: 22 + (i % 3), z: -27 }) ) ok++; } return { ms: +((performance.now() - t0) / 20).toFixed(2), ok, cells: nav.nx * nav.nz };');
  check('상인 길찾기: 시장 끝→끝 한 번 8 ms 아래', q9.ok === 20 && q9.ms < 8, q9);
  await NN('n.reset(); P.reset(11.0, -3.4, 180, 0); m.npcSim = false;');
  check('콘솔 오류 0(상인)', errs.length === 0, errs.slice(0, 5));
  allErrs.push(...errs);
  await ctx.close();
}

// ---- 거실 → 시장 넘어가기(실제 시간): 현관 탈출 장면(?escape=1 — 어른으로 열고 바로) → 실제 크기 골목 → 고양이가 골목으로 뛰어감·카메라 오름 → 어두워짐 → 같은 화면에 시장 ----
if (what === 'flow' || what === 'all') {
  for (const kind of ['pc', 'phone']) {
  const phone = kind === 'phone';
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`${base}/lab/house.html?play=1&escape=1&fs=0${phone ? '&device=touch' : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__escape?.state.phase === 'run', null, { timeout: 120000 });
  await page.screenshot({ path: `shots/market-npc/${kind}-flow-1-escape.png` });
  await page.waitForFunction(() => window.__toMarket?.phase === 'pull', null, { timeout: 60000 });
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `shots/market-npc/${kind}-flow-2-alley.png` });
  await page.waitForFunction(() => window.__toMarket?.phase === 'done' && window.__market, null, { timeout: 90000 });
  const r = await page.evaluate(() => ({ phase: window.__toMarket.phase, ms: window.__toMarket.ms, house: window.__house.round.stats().over, from: window.__market.round.stats().from, npc: window.__market.npc?.list.length, cards: window.__market.round.cards(), houseHud: document.querySelectorAll('.hr-top,.hr-card').length }));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `shots/market-npc/${kind}-flow-3-market.png` });
  check(`${kind} 현관 탈출 → 시장 시작(거실 이김 · 거실 결과 넘김 · 상인 3 · 밝아질 때 이름 카드 · 거실 글자 치움)`, r.phase === 'done' && r.house === 'win' && r.from && r.npc === 3 && r.cards.name && r.houseHud === 0, r);
  await page.waitForTimeout(2500);
  check(`${kind} 콘솔 오류 0(넘어가기)`, errs.length === 0, errs.slice(0, 5));
  allErrs.push(...errs);
  await ctx.close();
  }
}

// ---- 손 도구 사진(PC 1600×900 · 폰 390×844) → shots/market-tools/: 평소 쥔 모습 · 쫓아내는 가운데 · 뒤(물 자국·물러난 고양이) ----
if (what === 'toolshots') {
  mkdirSync('shots/market-tools', { recursive: true });
  for (const kind of (process.env.KIND ? [process.env.KIND] : ['pc', 'phone'])) {
    const { ctx, page, errs, M } = await open(kind);
    const shot = (n) => page.screenshot({ path: `shots/market-tools/${kind}-${n}.png` });
    for (let i = 0; i < 60 && !(await M('return m.npc.introDone;')); i++) await page.waitForTimeout(250);
    await page.waitForTimeout(2500);
    for (const [id, mx, mz, myaw, cx, cz, side, frames] of TOOL_SET) {
      if (process.env.TOOL && process.env.TOOL !== id) continue;
      await M(`m.manual = true; m.npcSim = true; const N = m.npc, P = m.player, B = (x) => N.byId(x).h.brain; m.physics.restoreAll(); m.grow.jumpTo(0); N.reset(); for (const x of N.list) x.h.brain.skipCalm();
        const put = (x, px, pz, yw) => { const b = B(x); b.mover.pos.set(px, 0, pz); b.mover.yaw = yw * Math.PI / 180; b.mover.v = 0; b.perform([b.steps.wait(0.2)]); };
        for (const x of ['fish', 'tteok', 'patrol']) if (x !== a[0]) put(x, ...(x === 'patrol' ? [22.0, -12.0, 0] : x === 'fish' ? [10.1, -13.3, -90] : [12.7, -25.8, 90]));
        put(a[0], a[1], a[2], a[3]);
        const fy = Math.atan2(a[1] - a[4], a[2] - a[5]); P.reset(a[4], a[5], fy * 180 / Math.PI, 0); P.cam.reset(a[4], 0, a[5], fy + a[6]); m.sim(40);`, id, mx, mz, myaw, cx, cz, side);
      await page.waitForTimeout(500);
      await shot(`${id}-0-idle`);
      await M('m.npc.testShoo(a[0]);', id);
      let done = 0;
      for (const [k, f] of (process.env.DENSE ? Array.from({ length: 16 }, (_, i) => 24 + i * 6) : frames).entries()) { await M('m.sim(a[0]);', f - done); done = f; await page.waitForTimeout(250); await shot(`${id}-${k + 1}`); }
    }
    await M('m.npcSim = false; m.manual = false;');
    check(`도구 사진 ${kind} 콘솔 오류 0`, errs.length === 0, errs.slice(0, 5));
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
    // 생선 상인이 어른 고양이를 쫓음
    await M(`m.manual = true; m.npcSim = true; m.physics.restoreAll(); m.npc.reset(); m.player.hold(null); m.grow.jumpTo(0); for (const x of m.npc.list) x.h.brain.skipCalm(); const B = (id) => m.npc.byId(id).h.brain;
      m.player.reset(12.4, -12.0, 270, 0); m.player.cam.reset(12.4, 0, -12.0, -Math.PI / 2 + 0.5); B('fish').mover.pos.set(10.0, 0, -12.6); m.sim(10); B('fish').testChase(); for (let i = 0; i < 260; i++) m.sim(1); m.npcSim = false; m.manual = false;`);
    await page.waitForTimeout(700);
    await shot('5-chase');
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
  // 세상 삼각형 = 고양이(와 그 그림자)를 한 화면 숨기고 잰 값(고양이 예산은 따로)
  const tw = await M(`const R = window.__marketR, fr = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const at = {};
    for (const [x, z, yaw] of [[11.0, -3.4, 180], [11.9, -12.6, 250], [12.5, -18.9, 180], [22, -12, 0], [14.5, -10.5, 90]]) { m.player.reset(x, z, yaw, 0); m.player.cam.reset(x, 0, z, yaw * Math.PI / 180); await new Promise((r) => setTimeout(r, 600));
      m.player.cat.root.visible = false; await fr(); at[x + ',' + z] = R.info.render.triangles; m.player.cat.root.visible = true; }
    return { worst: Math.max(...Object.values(at)), at };`);
  check('세상 삼각형(고양이 빼고) 5만 이하(상인 보이는 자리 포함)', tw.worst <= 50000, tw);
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
    await M('m.physics.restoreAll(); m.player.reset(12, -6, 180, 0); m.player.cam.reset(12, 0, -6, Math.PI); m.grow.fillUp();');
    await page.waitForTimeout(1500); // 말썽 가득 → '천창 아래로' 띠 · 빛 고리
    await page.screenshot({ path: `${OUT}/${kind}-5-full.png` });
    await M('m.player.reset(13.2, -9.6, 180, 0);');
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

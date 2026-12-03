// 실제 크기 + 말썽 게이지 한 판 통째 시험(11-26 사장님 방향 바꿈, 실제 시간): 거실 시작(아기) → 말썽을 채워 청소년 → 어른(실제 크기 배율 1.0) → 가득 →
//  현관 탈출 장면(아빠가 쓰레기 봉투 들고 현관문을 엶 → 문 밖으로 → 고양이가 뛰어나감 → 실제 크기 골목) → 시장 넘어가기 → 시장(어른 고양이·상인 3) →
//  시장 말썽 가득('market-mischief-full' 신호) → 빅캣 20초(ff24ce5 부터 기본, 천창 끝 장면은 빅캣이 끝난 뒤) → 결과 카드(몸길이 아기 → 어른 → 빅캣). 콘솔 오류 0.
// 사진(PC 1600×900 · 폰 390×844) → shots/realsize/<pc|phone>-NN-*.png
// 사용: BASE=http://localhost:5251 node tools/realsize-flow-test.mjs [pc|phone|all]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5251';
const which = process.argv[2] ?? 'all';
const OUT = 'shots/realsize';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (name, ok, v) => { if (!ok) fails++; console.log(`${ok ? '통과' : '실패'} · ${name}${v === undefined ? '' : ' → ' + (typeof v === 'string' ? v : JSON.stringify(v))}`); };

for (const kind of which === 'all' ? ['pc', 'phone'] : [which]) {
  const phone = kind === 'phone';
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  let n = 0;
  const shot = (tag) => page.screenshot({ path: `${OUT}/${kind}-${String(++n).padStart(2, '0')}-${tag}.png` });
  const H = (code, ...a) => page.evaluate(([c, a]) => new Function('h', 'u', 'a', c)(window.__house, window.__human, a), [code, a]);
  await page.goto(`${base}/lab/house.html?play=1&fs=0${phone ? '&device=touch' : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__house && window.__human, null, { timeout: 120000 });
  await page.evaluate(() => { window.__sig = { house: 0, market: 0 }; addEventListener('house-mischief-full', () => window.__sig.house++); addEventListener('market-mischief-full', () => window.__sig.market++); });
  await page.waitForTimeout(1500);
  // ---- 1) 거실 처음: 말썽 게이지 · 아기(0.4) ----
  const hud0 = await H(`const t = document.querySelector('.hr-top'); return { text: t.textContent, ticks: t.querySelectorAll('.hr-bar u').length, k: h.grow.stats().k, name: h.grow.name(), tip: document.querySelector('.ht-tip')?.textContent ?? '' };`);
  check(`${kind} 거실 HUD = '말썽' 게이지 · 눈금 2(청소년·어른) · 아기 0.4배 · 안내 문구`, /말썽/.test(hud0.text) && !/크기/.test(hud0.text) && hud0.ticks === 2 && hud0.k === 0.4 && /말썽 게이지/.test(hud0.tip), hud0);
  await shot('house-baby');
  // ---- 2) 말썽으로 자람: 깨기 점수를 실제 경로(round.add)로 넣음 → 구간을 지날 때마다 서 있으면 쑥 ----
  const grown = [];
  for (const want of [1, 2]) {
    for (let i = 0; i < 60 && (await H('return h.grow.stage')) < want; i++) { await H('if (!h.grow.pending) h.round.add("break", undefined, "mug3");'); await page.waitForTimeout(120); }
    await page.waitForTimeout(900);
    grown.push(await H('return { stage: h.grow.stage, k: h.grow.stats().k, name: h.grow.name(), total: h.grow.total }'));
  }
  check(`${kind} 말썽 구간을 지나면 자람: 청소년 0.7 → 어른 1.0(실제 크기)`, grown[0].stage === 1 && grown[0].k === 0.7 && grown[1].stage === 2 && grown[1].k === 1, grown);
  await H('const P = h.player; P.reset(2.2, 0.3, 90, 0); P.cam.reset(2.2, 0, 0.3, Math.PI / 2);');
  await page.waitForTimeout(1400);
  await shot('house-adult');
  // 잡히면 게이지가 조금 깎임(아빠는 어른도 안아 듦)
  await H('h.round.add("break", undefined, "mug3"); h.round.add("break", undefined, "mug3");'); await page.waitForTimeout(300);
  const lose = await H('const r0 = h.grow.total; h.human.holdCat(null); h.human.onCaught(); return { r0, caught: h.round.stats().caught };');
  await page.waitForTimeout(700);
  const lose2 = await H('return { r1: h.grow.total, stage: h.grow.stage }');
  check(`${kind} 잡히면 말썽 게이지 조금 깎임(단계 그대로)`, lose2.r1 < lose.r0 && lose2.stage === 2 && lose.caught === 1, { ...lose, ...lose2 });
  // ---- 3) 가득 → 현관 탈출 ----
  for (let i = 0; i < 80 && !(await H('return h.grow.maxed')); i++) { await H('h.round.add("break", undefined, "mug3");'); await page.waitForTimeout(60); }
  const full = await H('return { maxed: h.grow.maxed, total: h.grow.total, sig: window.__sig.house, frozen: true }');
  check(`${kind} 거실 말썽 가득 → 'house-mischief-full' 신호`, full.maxed && full.total === 1 && full.sig === 1, full);
  await page.waitForFunction(() => window.__escape?.state.phase === 'dad', null, { timeout: 15000 });
  await page.waitForTimeout(700);
  await shot('escape-1-dad-bag');
  await page.waitForFunction(() => (window.__escape?.info().doorA ?? 0) > 1.2, null, { timeout: 15000 });
  await shot('escape-2-door-open');
  await page.waitForFunction(() => ['run', 'out', 'done'].includes(window.__escape?.state.phase), null, { timeout: 15000 });
  await page.waitForTimeout(500);
  await shot('escape-3-cat-runs');
  const t0 = await H('return h.round.stats().t');
  await page.waitForFunction(() => ['out', 'done'].includes(window.__escape?.state.phase), null, { timeout: 15000 });
  await page.waitForTimeout(700);
  await shot('escape-4-alley');
  const esc = await page.evaluate(() => ({ ...window.__escape.info(), dad: [+window.__human.root.position.x.toFixed(2), +window.__human.root.position.y.toFixed(2), +window.__human.root.position.z.toFixed(2)] }));
  const t1 = await H('return h.round.stats().t');
  check(`${kind} 탈출: 아빠가 문을 엶 · 문 밖(골목)으로 · 고양이가 문턱을 넘음 · 시계 멈춤`, esc.doorA > 1.5 && esc.dadOut && esc.dad[2] > 4.5 && esc.outro.outside && esc.outro.cat[1] > 4.3 && t1 === t0, esc);
  // ---- 4) 시장으로 넘어가기 ----
  await page.waitForFunction(() => window.__toMarket?.phase === 'pull', null, { timeout: 20000 });
  await page.waitForTimeout(1100);
  await shot('tomarket-1-pull');
  await page.waitForFunction(() => window.__toMarket?.phase === 'done' && window.__market, null, { timeout: 90000 });
  await page.waitForTimeout(600);
  await shot('tomarket-2-market-entrance');
  // 12-03 이야기 자막('시장은 너무 넓고, 나는 너무 작아요.' — 자막 동안 고양이·상인 머리·시계가 멈춤): 끝날 때까지 기다림(?story=0 이면 바로)
  const said = await page.evaluate(() => window.__story?.info().text ?? '');
  await page.waitForFunction(() => !window.__market.holding, null, { timeout: 20000 });
  check(`${kind} 시장 첫 화면 이야기 자막 뒤 조작이 돌아옴`, !(await page.evaluate(() => window.__market.holding)), said);
  const M = (code, ...a) => page.evaluate(([c, a]) => new Function('m', 'a', c)(window.__market, a), [code, a]);
  const mk0 = await M(`const t = document.querySelector('.mk-top'); return { text: t.textContent, k: m.grow.stats().k, stages: m.grow.stats().stage, from: m.round.stats().from, npc: m.npc?.list.length, house: document.querySelectorAll('.hr-top,.hr-card').length, cards: m.round.cards() };`);
  check(`${kind} 시장 시작: 어른 1.0배 · '말썽' 게이지 · 상인 3 · 거실 결과 넘김 · 거실 글자 치움`, mk0.k === 1 && /말썽/.test(mk0.text) && mk0.npc === 3 && mk0.from && mk0.house === 0, mk0);
  // 시장 어른 고양이와 상인(생선 상인 앞 큰길)
  await M('m.manual = true; const b = m.npc.byId("fish").h.brain; b.mover.pos.set(10.1, 0, -13.3); b.mover.yaw = Math.PI / 2; b.perform([b.steps.wait(8)]); m.player.reset(11.9, -12.6, 250, 0); m.player.cam.reset(11.9, 0, -12.6, -Math.PI / 2 - 0.35); m.player.sim(5); m.npcSim = true;');
  await page.waitForTimeout(1200);
  await M('m.sim(20); m.npcSim = false; m.manual = false;');
  await page.waitForTimeout(500);
  await shot('market-adult-merchant');
  const tris = await page.evaluate(async () => { const R = window.__marketR, P = window.__market.player, all = R.info.render.triangles, calls = R.info.render.calls; P.cat.root.visible = false;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const world = R.info.render.triangles; P.cat.root.visible = true; return { all, calls, world, lod: window.__market.npc.info().map((x) => x.far) }; });
  check(`${kind} 시장 그리기 100 이하 · 세상 삼각형(고양이 빼고) 5만 이하(상인 가까이)`, tris.calls <= 100 && tris.world <= 50000, tris);
  // ---- 5) 시장 말썽 가득 → 신호 → 빅캣 시작(기본. ?bigcat=0 이면 바로 천창) ----
  for (let i = 0; i < 120 && !(await M('return m.grow.maxed')); i++) { await M('m.round.add("break", undefined, "bowls1");'); await page.waitForTimeout(40); }
  const mfull = await M('return { maxed: m.grow.maxed, total: m.grow.total, sig: window.__sig.market, sky: m.skyOn, big: window.__bigcat ? window.__bigcat.phase : null }');
  check(`${kind} 시장 말썽 가득 → 'market-mischief-full' 신호 → 빅캣 시작(천창은 아직)`, mfull.maxed && mfull.sig === 1 && !!mfull.big && mfull.big !== 'idle' && !mfull.sky, mfull);
  await M('m.player.reset(13.2, -9.6, 180, 0); m.player.cam.reset(13.2, 0, -9.6, Math.PI);');
  await page.waitForFunction(() => window.__market.end.info().on, null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(2600);
  await shot('market-end');
  await page.waitForFunction(() => window.__market.round.over === 'win', null, { timeout: 70000 }) // 11-26 엔딩 약 30초(한 바퀴·잠·거실 꿈).catch(() => {});
  await page.waitForTimeout(800);
  await shot('market-card');
  const card = await page.evaluate(() => ({ over: window.__market.round.over, lens: [...document.querySelectorAll('.mk-len span')].map((e) => e.textContent), len: [...document.querySelectorAll('.mk-len em')].map((e) => e.textContent), rows: [...document.querySelectorAll('.mk-card td')].map((e) => e.textContent).slice(0, 6) }));
  check(`${kind} 빅캣 → 천창 끝 장면 → 결과 카드(몸길이 아기 → 어른 → 빅캣)`, card.over === 'win' && card.lens.join() === '아기,어른,빅캣', card);
  check(`${kind} 콘솔 오류 0`, errs.length === 0, errs.slice(0, 5));
  await ctx.close();
}
await browser.close();
console.log(fails ? `${fails}개 실패` : '모두 통과');
process.exit(fails ? 1 : 0);
